"""One cache per listener. Audio stays where the listener put it."""

import json
import sqlite3
import threading
from contextlib import closing
from pathlib import Path

import numpy as np

from . import audio


class Library:
    def __init__(self, home):
        home.mkdir(parents=True, exist_ok=True)
        self.path = home / "library.sqlite3"
        self.lock = threading.Lock()
        self.busy = False
        self.skipped = 0
        self.missing = 0
        self.revision = 0
        self.error = ""
        self.stop = threading.Event()
        with closing(self.connect()) as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS roots(path TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS tracks(
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    path TEXT UNIQUE, stamp TEXT, tags TEXT, features TEXT,
                    available INTEGER DEFAULT 1, liked INTEGER DEFAULT 0,
                    passed INTEGER DEFAULT 0, plays INTEGER DEFAULT 0);
                CREATE TABLE IF NOT EXISTS prefs(k TEXT PRIMARY KEY, v TEXT);
            """)

    def connect(self):
        db = sqlite3.connect(self.path, timeout=10, isolation_level=None)
        db.row_factory = sqlite3.Row
        return db

    def state(self):
        with closing(self.connect()) as db:
            return {
                r["k"]: json.loads(r["v"]) for r in db.execute("SELECT k,v FROM prefs")
            }

    def store(self, key, value):
        if key not in ("player", "stage", "moves", "coach", "following"):
            raise ValueError("Unknown preference")
        with closing(self.connect()) as db:
            db.execute(
                "INSERT OR REPLACE INTO prefs VALUES (?,?)",
                (key, json.dumps(value, allow_nan=False)),
            )

    def feedback(self, sid, action):
        commands = {
            "like": "liked=1,passed=0",
            "unlike": "liked=0",
            "pass": "passed=1,liked=0",
            "undo": "passed=0",
            "play": "plays=plays+1",
        }
        if action not in commands:
            raise ValueError("Unknown reaction")
        with closing(self.connect()) as db:
            if not db.execute(
                "UPDATE tracks SET " + commands[action] + " WHERE id=? AND available=1",
                (sid,),
            ).rowcount:
                raise ValueError("Track unavailable")

    def locate(self, sid):
        with closing(self.connect()) as db:
            found = db.execute(
                "SELECT path FROM tracks WHERE id=? AND available=1", (sid,)
            ).fetchone()
            if found:
                p = Path(found[0])
                if (
                    p.is_file()
                    and p.resolve() == p
                    and any(
                        p.is_relative_to(root[0])
                        for root in db.execute("SELECT path FROM roots")
                    )
                ):
                    return p
        raise FileNotFoundError

    def songs(self):
        with closing(self.connect()) as db:
            return [
                dict(
                    **json.loads(r["tags"]),
                    **json.loads(r["features"] or "{}"),
                    id=r["id"],
                    liked=r["liked"],
                    passed=r["passed"],
                    plays=r["plays"],
                )
                for r in db.execute(
                    "SELECT * FROM tracks WHERE available=1 ORDER BY id"
                )
            ]

    def status(self):
        return dict(
            busy=self.busy,
            skipped=self.skipped,
            missing=self.missing,
            revision=self.revision,
            error=self.error,
        )

    def rehearse(self, sid):
        from .rehearsal import rehearse

        if self.busy:
            raise ValueError("Finish scanning before rehearsal.")
        p = self.locate(sid)
        with closing(self.connect()) as db:
            row = db.execute(
                "SELECT features,stamp FROM tracks WHERE id=?", (sid,)
            ).fetchone()
            info = json.loads(row["features"] or "{}")
            spans = rehearse(p)
            info["sections"] = spans
            if not db.execute(
                "UPDATE tracks SET features=? WHERE id=? AND stamp=?",
                (json.dumps(info), sid, row["stamp"]),
            ).rowcount:
                raise ValueError("The track changed. Rescan and rehearse again.")
            self.revision += 1
            return {"sections": spans}

    def scan(self, folders=(), background=True):
        with self.lock:
            if self.busy:
                raise ValueError(
                    "Already indexing. Add the next folder when the scan finishes."
                )
            roots = [Path(p).expanduser().resolve(strict=True) for p in folders]
            if any(
                not p.is_dir() and not (p.is_file() and p.suffix.lower() in audio.TYPES)
                for p in roots
            ):
                raise ValueError("Choose a music folder or supported audio file")
            with closing(self.connect()) as db:
                db.executemany(
                    "INSERT OR IGNORE INTO roots VALUES (?)", [(str(p),) for p in roots]
                )
            self.busy = True
        if background:
            threading.Thread(target=self._index, daemon=True).start()
        else:
            self._index()

    def _index(self):
        self.skipped = self.missing = 0
        self.error = ""
        try:
            with closing(self.connect()) as db:
                todo = []
                seen = set()
                for (folder,) in db.execute("SELECT path FROM roots"):
                    root = Path(folder)
                    if not root.exists() or root.resolve() != root:
                        self.missing += 1
                        continue
                    for p in [root] if root.is_file() else root.rglob("*"):
                        if self.stop.is_set():
                            return
                        if p.suffix.lower() not in audio.TYPES or str(p) in seen:
                            continue
                        try:
                            if not p.is_file() or p.resolve() != p:
                                continue
                            stat = p.stat()
                            stamp = f"{stat.st_mtime_ns}-{stat.st_size}"
                            hit = db.execute(
                                "SELECT stamp,features,available,tags FROM tracks WHERE path=?",
                                (str(p),),
                            ).fetchone()
                            if hit and hit["stamp"] == stamp:
                                seen.add(str(p))
                                if not hit["available"]:
                                    db.execute(
                                        "UPDATE tracks SET available=1 WHERE path=?",
                                        (str(p),),
                                    )
                                if not hit["features"]:
                                    todo.append(
                                        (p, json.loads(hit["tags"])["duration"])
                                    )
                                continue
                            tags = audio.metadata(p)
                        except Exception:
                            self.skipped += 1
                            continue
                        db.execute(
                            """INSERT INTO tracks(path,stamp,tags) VALUES(?,?,?)
                                     ON CONFLICT(path) DO UPDATE SET tags=excluded.tags,stamp=excluded.stamp,
                                     available=1,features=NULL""",
                            (str(p), stamp, json.dumps(tags)),
                        )
                        seen.add(str(p))
                        self.revision += 1
                        todo.append((p, tags["duration"]))
                gone = [
                    (sid,)
                    for sid, name in db.execute(
                        "SELECT id,path FROM tracks WHERE available=1"
                    )
                    if name not in seen
                ]
                db.executemany("UPDATE tracks SET available=0 WHERE id=?", gone)
                self.revision += 1
                for p, length in todo:
                    if self.stop.is_set():
                        return
                    try:
                        info = audio.features(audio.sample(p, length)) or {}
                        db.execute(
                            "UPDATE tracks SET features=? WHERE path=?",
                            (json.dumps(info, allow_nan=False), str(p)),
                        )
                        self.revision += 1
                    except Exception:
                        self.skipped += 1
        except Exception:
            self.error = "Scan interrupted. Check the folder and try Rescan."
        finally:
            self.busy = False


def recommend(songs, seed, exclude=(), surprise=False, limit=12):
    """Blend audio neighbours, tags, positive/negative examples and artist variety."""
    by_id = {t["id"]: t for t in songs}
    anchor = by_id.get(seed, {})
    avoid = set(exclude) | {seed}
    vectors = {t["id"]: np.array(t["vec"]) for t in songs if t.get("vec")}

    def centroid(key):
        group = [vectors[t["id"]] for t in songs if t[key] and t["id"] in vectors]
        return np.mean(group, axis=0) if group else None

    like, passed = centroid("liked"), centroid("passed")

    def near(x, y):
        return (
            float(np.exp(-2.8 * np.linalg.norm(x - y)))
            if x is not None and y is not None
            else 0
        )

    ranked = []
    for track in songs:
        sid = track["id"]
        if sid in avoid or track["passed"]:
            continue
        v = vectors.get(sid)
        match = near(v, vectors.get(seed))
        genre = track["genre"] == anchor.get("genre") and track["genre"] != "Untagged"
        artist = (
            track["artist"] == anchor.get("artist")
            and track["artist"] != "Unknown artist"
        )
        taste = 0.48 * near(v, like) - 0.54 * near(v, passed)
        score = match + 0.15 * genre + 0.09 * artist + taste + 0.1 * track["liked"]
        if surprise:
            score = taste + 0.28 * bool(v is not None) - 0.48 * match - 0.15 * artist
        score -= 0.035 * min(track["plays"], 10)
        why = (
            "Further from this sound"
            if surprise and v is not None and seed in vectors
            else "Similar sound"
            if match > 0.35
            else "Close to your likes"
            if taste > 0.12
            else "Same genre"
            if genre
            else "Same artist"
            if artist
            else track.get("sound", "In your collection")
        )
        ranked.append((score, sid, track["artist"], why))
    chosen = []
    counts = {}
    for _ in range(min(limit, len(ranked))):
        row = max(ranked, key=lambda r: r[0] - 0.32 * counts.get(r[2], 0))
        ranked.remove(row)
        _, sid, artist, why = row
        chosen.append(dict(id=sid, why=why))
        counts[artist] = counts.get(artist, 0) + 1
    return chosen
