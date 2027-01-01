"""No licensed music, live account, network service or real desktop needed."""

import json
import tempfile
import threading
import unittest
import wave
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import ProxyHandler, Request, build_opener

import numpy as np

from local404 import audio, moves
from local404.library import Library, recommend
from local404.rehearsal import fit
from local404.server import Host, byte_range


def fixture(path):
    # In-memory seeded noise, deliberately not a recording.
    raw = np.random.default_rng(7).integers(-3000, 3000, 44000, dtype=np.int16)
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, 11025, 0, "NONE", "NONE"))
        wav.writeframes(raw.tobytes())


class Showcase(unittest.TestCase):
    def test_readme_has_only_silent_stage_frames(self):
        from PIL import Image

        path = Path(__file__).resolve().parents[1] / "docs" / "homecoming.gif"
        with Image.open(path) as animation:
            self.assertEqual(animation.format, "GIF")
            self.assertEqual(animation.size, (900, 168))
            self.assertEqual(animation.info["loop"], 0)
            self.assertEqual(animation.n_frames, 160)
            duration = 0
            for i in range(animation.n_frames):
                animation.seek(i)
                animation.load()
                self.assertNotIn("comment", animation.info)
                duration += animation.info["duration"]
            self.assertEqual(duration, 8000)
        self.assertTrue(path.read_bytes().endswith(b";"))


class LocalMusic(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)
        self.lib = Library(self.home / "data")
        self.file = self.home / "local.wav"
        fixture(self.file)
        self.lib.scan([self.file], False)

    def test_tags_vectors_and_incremental_scan(self):
        (t,) = self.lib.songs()
        self.assertEqual(t["title"], "local")
        self.assertNotIn(str(self.home), json.dumps(t))
        self.assertIn(t["sound"], audio.BANDS)
        self.assertEqual(len(t["vec"]), 12)
        with patch.object(audio, "sample", side_effect=AssertionError) as read:
            self.lib.scan([self.home, self.file], False)
            read.assert_not_called()
        self.assertEqual(self.lib.songs(), [t])

    def test_hidden_missing_readded_and_votes(self):
        self.lib.feedback(1, "like")
        self.lib.feedback(1, "play")
        self.file.unlink()
        self.lib.scan(background=False)
        self.assertEqual(self.lib.songs(), [])
        with self.assertRaises(FileNotFoundError):
            self.lib.locate(1)
        fixture(self.file)
        self.lib.scan(background=False)
        t = self.lib.songs()[0]
        self.assertEqual((t["liked"], t["plays"]), (1, 1))
        self.lib.feedback(1, "pass")
        self.assertFalse(self.lib.songs()[0]["liked"])
        self.assertEqual(recommend(self.lib.songs(), None), [])
        self.assertTrue(self.file.exists())
        self.lib.feedback(1, "undo")
        self.assertEqual(len(recommend(self.lib.songs(), None)), 1)

    def test_silent_and_bad(self):
        self.assertIsNone(audio.features(np.zeros(12000)))
        (self.home / "bad.mp3").write_bytes(b"nope")
        self.lib.scan([self.home], False)
        self.assertEqual(self.lib.skipped, 1)
        self.assertEqual(len(self.lib.songs()), 1)

    def test_neighbours_exclusions_and_discovery(self):
        tracks = [
            dict(self.lib.songs()[0], id=i, vec=[v], genre="Other", artist=str(i))
            for i, v in enumerate((0, 0.01, 0.42, 0.97))
        ]
        self.assertEqual(recommend(tracks, 0)[0]["id"], 1)
        self.assertEqual(recommend(tracks, 0, surprise=True)[0]["id"], 3)
        tracks[2]["passed"] = 1
        self.assertEqual([x["id"] for x in recommend(tracks, 0, [1])], [3])

    def test_preferences_are_local(self):
        self.lib.store("moves", [{"steps": [34]}])
        self.assertEqual(Library(self.home / "data").state()["moves"][0]["steps"], [34])
        self.assertEqual(Library(self.home / "second").state(), {})

    def test_range_and_origin(self):
        h = Host(self.lib)
        worker = threading.Thread(target=h.serve_forever, daemon=True)
        worker.start()
        self.addCleanup(h.server_close)
        self.addCleanup(h.shutdown)
        get = build_opener(ProxyHandler({})).open
        with get(
            Request(h.url + "audio/1", headers={"Range": "bytes=5-29"})
        ) as response:
            self.assertEqual(response.status, 206)
            self.assertEqual(response.read(), self.file.read_bytes()[5:30])
        for loc, code in [
            ("audio/2", 404),
            ("../library.sqlite3", 404),
            ("audio/1", 416),
        ]:
            with self.assertRaises(HTTPError) as ex:
                get(Request(h.url + loc, headers={"Range": "bytes=9900000-"}))
            with ex.exception as error:
                self.assertEqual(error.code, code)
        with self.assertRaises(HTTPError) as ex:
            get(
                Request(
                    h.url + "rate", b"{}", headers={"Origin": "https://example.org"}
                )
            )
        with ex.exception as error:
            self.assertEqual(error.code, 403)
        with get(
            Request(
                h.url + "rate",
                b'{"id":1,"action":"like"}',
                headers={"Origin": h.origin, "X-Local404": "1"},
            )
        ) as r:
            self.assertEqual(r.status, 200)
        self.assertEqual(self.lib.songs()[0]["liked"], 1)
        with self.assertRaises(HTTPError) as ex:
            get(h.origin + "/songs")
        ex.exception.close()

    def test_partial_reads(self):
        self.assertEqual(byte_range("bytes=-20", 30), (10, 30))
        self.assertEqual(byte_range("bytes=2-", 10), (2, 10))
        for spec in ["bytes=-", "bytes=-0", "bytes=1-2,4-5", "bytes=3-0"]:
            with self.assertRaises(ValueError):
                byte_range(spec, 20)


class Dance(unittest.TestCase):
    def setUp(self):
        self.move = dict(v=1, name="Disco Stu", steps=[0, 59, 48], parent=10)

    def test_local_rehearsal(self):
        self.assertEqual(fit([[1, 1, 1]] * 40), [])
        rows = [[1, 2, 1]] * 19 + [[9, 4, 4]] * 33 + [[1, 2, 1]] * 24 + [[9, 4, 4]] * 20
        self.assertEqual(fit(rows), [[1.9, 5.2], [7.6, 9.6]])

    def test_download_and_exchange_use_the_same_repository(self):
        readme = (Path(__file__).resolve().parents[1] / "README.md").read_text("utf-8")
        home = f"https://github.com/{moves.REPO}"
        self.assertIn(f"({home}/archive/refs/heads/main.zip)", readme)
        self.assertIn(f"({home}/issues)", readme)
        self.assertEqual(moves.COMMUNITY, home + "/issues")
        self.assertEqual(urlsplit(moves.INDEX).path, f"/repos/{moves.REPO}/issues")
        self.assertTrue(moves.compose(self.move).startswith(home + "/issues/new?"))

    def test_coded_remix(self):
        self.assertEqual(moves.decode(moves.encode(self.move)), self.move)
        url = moves.compose(self.move)
        self.assertTrue(url.startswith(moves.COMMUNITY + "/new?"))
        params = parse_qs(urlsplit(url).query)
        self.assertIn("Remix of #10", params["body"][0])
        entry = dict(
            number=234,
            title=params["title"][0],
            body=params["body"][0],
            user={"login": "groover"},
        )
        rows = moves.read_posts(
            [entry, dict(entry, pull_request={}), dict(entry, body="<script>"), None]
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["move"], self.move)
        self.assertEqual(rows[0]["author"], "groover")

    def test_schema(self):
        for change in [
            dict(v=True),
            dict(name="@no"),
            dict(steps=[]),
            dict(steps=[False]),
            dict(steps=[60]),
            dict(steps=[1] * 9),
            dict(parent=-4),
            dict(url="any"),
            dict(name="<tag>"),
        ]:
            with self.assertRaises(ValueError):
                moves.encode(dict(self.move, **change))
        for text in ["404-DANCE:{}", "404-DANCE:%%%", "not a code"]:
            with self.assertRaises(ValueError):
                moves.decode(text)

    def test_model_training(self):
        samples = [[42, moves.context("rock", 120, 0.9), 1]] * 12
        rng = np.random.default_rng(22)
        frequent = sum(
            42 in moves.train(samples, "rock", 120, 0.9, rng) for _ in range(100)
        )
        self.assertGreater(frequent, 60)
        self.assertEqual(len(set(moves.train([], "groove", 103, 0.5, rng))), 4)

    @patch("local404.moves.urlopen")
    def test_guest_coach_limited_inputs_and_outputs(self, call):
        reply = call.return_value.__enter__.return_value
        reply.read.return_value = b'{"response":"{\\"steps\\":[0,1,2,3]}"}'
        self.assertEqual(moves.local_model("demo", "rock", [0, 12]), [0, 1, 2, 3])
        request = call.call_args.args[0]
        self.assertEqual(request.full_url, "http://127.0.0.1:11434/api/generate")
        self.assertNotIn("artist", request.data.decode())
        reply.read.return_value = b'{"response":"{\\"steps\\":[60]}"}'
        with self.assertRaises(ValueError):
            moves.local_model("demo", "rock", [1])
