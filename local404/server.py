"""Small, loopback-only transport between the Python library and the stage."""

import json
import mimetypes
import re
import secrets
import webbrowser
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import audio, moves
from .library import recommend

STATIC = Path(__file__).with_name("static")


def byte_range(header, size):
    if not header:
        return 0, size
    matched = re.fullmatch(r"bytes=(\d*)-(\d*)", header)
    if not matched or not any(matched.groups()):
        raise ValueError
    a, b = matched.groups()
    if not a:
        start, end = max(0, size - int(b)), size
    else:
        start, end = int(a), min(size, int(b) + 1 if b else size)
    if not 0 <= start < end <= size:
        raise ValueError
    return start, end


@lru_cache(maxsize=32)
def art(filename, stamp):
    try:
        return audio.cover(filename)
    except Exception:
        return None


class Host(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, lib, model=None):
        super().__init__(("127.0.0.1", 0), Handler)
        self.lib = lib
        self.model = model
        self.pick_folder = None
        self.authority = "127.0.0.1:" + str(self.server_port)
        self.origin = "http://" + self.authority
        self.prefix = "/" + secrets.token_urlsafe(24) + "/"
        self.url = self.origin + self.prefix

    def action(self, path, data):
        lib = self.lib
        if path == "open":
            if not self.pick_folder:
                raise ValueError(
                    "Use a folder path on the command line or launch in desktop mode."
                )
            if lib.busy:
                raise ValueError("Let this scan finish first.")
            folder = self.pick_folder()
            if folder:
                lib.scan([folder])
            return lib.status()
        if path == "scan":
            lib.scan()
            return lib.status()
        if path == "save":
            lib.store(data["key"], data["value"])
        elif path == "rate":
            lib.feedback(int(data["id"]), data["action"])
        elif path == "picks":
            return recommend(
                lib.songs(),
                data.get("seed"),
                data.get("exclude", []),
                data.get("surprise", False),
            )
        elif path == "rehearse":
            return lib.rehearse(int(data["id"]))
        elif path == "train":
            style = data["style"]
            examples = lib.state().get("coach", [])
            steps = moves.train(examples, style, data["tempo"], data["energy"])
            if data.get("model"):
                steps = moves.local_model(self.model, style, steps)
            return dict(steps=steps, n=len(examples))
        elif path == "encode":
            return dict(code=moves.encode(data))
        elif path == "decode":
            return moves.decode(data["code"].strip())
        elif path == "community":
            return moves.feed()
        elif path == "share":
            if not webbrowser.open(moves.compose(data)):
                raise ValueError("Couldn't open GitHub. Try Copy code.")
        elif path == "thread":
            n = data["number"]
            if type(n) is not int or not 0 <= n < 10**9:
                raise ValueError("Invalid discussion.")
            if not webbrowser.open(moves.COMMUNITY + ("/" + str(n) if n else "")):
                raise ValueError("No external browser available.")
        else:
            raise ValueError("Unknown action")
        return {}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def route(self):
        h = self.server
        if self.headers.get("Host") != h.authority or not self.path.startswith(
            h.prefix
        ):
            return None
        if self.headers.get("Origin", h.origin) != h.origin:
            return None
        return self.path[len(h.prefix) :].split("?", 1)[0]

    def headers_for(self, code, mime, length):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'",
        )

    def reply(self, payload, mime="application/json", code=200):
        if not isinstance(payload, bytes):
            payload = json.dumps(payload, allow_nan=False).encode()
        self.headers_for(code, mime, len(payload))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(payload)

    def do_POST(self):
        try:
            path = self.route()
            if (
                not path
                or self.headers.get("X-Local404") != "1"
                or self.headers.get("Origin") != self.server.origin
            ):
                return self.reply({}, code=403)
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024 * 1024:
                return self.reply({}, code=413)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError("Expected an object")
            self.reply(self.server.action(path, data))
        except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
            return
        except (ValueError, IndexError, KeyError, TypeError, RecursionError) as exc:
            self.reply(
                dict(
                    error=str(exc)[:150]
                    if isinstance(exc, ValueError)
                    else "Invalid request."
                ),
                code=400,
            )
        except Exception:
            self.reply(
                dict(
                    error="Couldn't reach the board or local service. Your music still works offline."
                ),
                code=503,
            )

    def stream(self, path):
        with path.open("rb") as source:
            size = source.seek(0, 2)
            header = self.headers.get("Range")
            try:
                start, end = byte_range(header, size)
            except ValueError:
                self.headers_for(416, "text/plain", 0)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
            self.headers_for(
                206 if header else 200,
                mimetypes.guess_type(path.name)[0] or "application/octet-stream",
                end - start,
            )
            self.send_header("Accept-Ranges", "bytes")
            if header:
                self.send_header("Content-Range", f"bytes {start}-{end - 1}/{size}")
            self.end_headers()
            if self.command == "HEAD":
                return
            source.seek(start)
            remain = end - start
            while remain:
                part = source.read(min(128 * 1024, remain))
                if not part:
                    break
                self.wfile.write(part)
                remain -= len(part)

    def do_GET(self):
        try:
            path = self.route()
            h = self.server
            if path is None:
                return self.reply({}, code=404)
            if not path:
                path = "index.html"
            if re.fullmatch(r"[a-z0-9-]+\.(css|js|html|svg)", path):
                mime = {
                    ".css": "text/css",
                    ".js": "text/javascript",
                    ".html": "text/html; charset=utf-8",
                    ".svg": "image/svg+xml",
                }
                return self.reply((STATIC / path).read_bytes(), mime[Path(path).suffix])
            if path == "boot":
                return self.reply(
                    dict(
                        prefs=h.lib.state(),
                        model=bool(h.model),
                        picker=bool(h.pick_folder),
                    )
                )
            if path == "songs":
                return self.reply(dict(status=h.lib.status(), songs=h.lib.songs()))
            if path == "status":
                return self.reply(h.lib.status())
            match = re.fullmatch(r"(audio|art)/(\d{1,16})", path)
            if match:
                p = h.lib.locate(int(match[2]))
                if match[1] == "audio":
                    return self.stream(p)
                pic = art(p, p.stat().st_mtime_ns)
                if pic:
                    return self.reply(pic, "image/jpeg")
                return self.reply((STATIC / "sleeve.svg").read_bytes(), "image/svg+xml")
            self.reply({}, code=404)
        except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
            return
        except OSError:
            self.reply({}, code=404)

    do_HEAD = do_GET
