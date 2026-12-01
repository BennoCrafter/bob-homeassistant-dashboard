"""Dashboard server (stdlib only): serves the page, stores the settings panel's values in DATA and
runs the alarm clock (alarm.py).

Auth: PANEL_PASSWORD via HTTP Basic (empty = none); /api/alarm is open, the kiosk sets it. Writes
also need the header X-Dashboard: 1, which a form on another site can't send (CSRF).
"""

import argparse
import base64
import hmac
import json
import os
import posixpath
import re
import secrets
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

from alarm import Alarm, read_config

ROOT = Path(__file__).resolve().parent.parent  # the project: the page files
MAX_SETTINGS = 512 * 1024
MAX_IMAGE = 10 * 1024 * 1024
IMAGE_TYPES = {"image/webp": ".webp", "image/jpeg": ".jpg", "image/png": ".png"}
BACKGROUND_NAME = re.compile(r"^[a-f0-9]{16}\.(webp|jpg|png)$")


class Store:
    def __init__(self, data: Path):
        self.data = data
        self.backgrounds = data / "backgrounds"
        self.backgrounds.mkdir(parents=True, exist_ok=True)
        self.file = data / "settings.json"

    def load(self) -> dict:
        try:
            values = json.loads(self.file.read_text("utf-8"))
        except (FileNotFoundError, ValueError):
            return {}
        return values if isinstance(values, dict) else {}

    def save(self, values: dict) -> None:
        tmp = self.file.with_suffix(".tmp")
        tmp.write_text(json.dumps(values, ensure_ascii=False, indent=2), "utf-8")
        os.replace(tmp, self.file)  # atomic: a crash never leaves half a file

    def version(self) -> str:
        try:
            return str(self.file.stat().st_mtime_ns)
        except FileNotFoundError:
            return "0"

    def add_background(self, body: bytes, content_type: str) -> str:
        name = secrets.token_hex(8) + IMAGE_TYPES[content_type]
        (self.backgrounds / name).write_bytes(body)
        return name


def authorized(header: str | None, password: str) -> bool:
    if not password:
        return True
    if not header or not header.startswith("Basic "):
        return False
    try:
        _, _, given = base64.b64decode(header[6:]).decode("utf-8").partition(":")
    except ValueError:
        return False
    return hmac.compare_digest(given.encode(), password.encode())


class Handler(SimpleHTTPRequestHandler):
    store: Store
    alarm: Alarm

    # ---------- helpers ----------
    def send_json(self, value, status=200):
        self.send_body(json.dumps(value).encode(), "application/json", status)

    def send_body(self, body: bytes, content_type: str, status=200):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def check_auth(self) -> bool:
        if authorized(self.headers.get("Authorization"), self.store.load().get("PANEL_PASSWORD") or ""):
            return True
        self.send_response(401)
        self.send_header("WWW-Authenticate", 'Basic realm="Dashboard settings"')
        self.send_header("Content-Length", "0")
        self.end_headers()
        return False

    def check_write(self) -> bool:
        if self.headers.get("X-Dashboard") != "1":
            self.send_json({"error": "missing X-Dashboard header"}, 403)
            return False
        return self.check_auth()

    def read_body(self, limit: int) -> bytes | None:
        length = int(self.headers.get("Content-Length") or 0)
        if length > limit:
            self.send_json({"error": "too large"}, 413)
            return None
        return self.rfile.read(length)

    # ---------- routes ----------
    def do_GET(self):
        # Normalised first, or /data/backgrounds/../settings.json would pass the checks below
        path = posixpath.normpath(unquote(self.path.split("?")[0]))
        if path == "/api/settings.js":
            values = json.dumps(self.store.load(), ensure_ascii=False).replace("</", "<\\/")
            script = f"var SAVED_SETTINGS = {values};\nvar SETTINGS_VERSION = {json.dumps(self.store.version())};\n"
            return self.send_body(script.encode(), "text/javascript; charset=utf-8")
        if path == "/api/version":
            return self.send_body(self.store.version().encode(), "text/plain")
        if path == "/api/settings":
            return self.check_auth() and self.send_json(self.store.load())
        if path == "/api/alarm":
            return self.send_json(self.alarm.status())
        if self.path.split("?")[0] == "/settings/":  # its relative links need /settings
            self.send_response(301)
            self.send_header("Location", "/settings")
            self.send_header("Content-Length", "0")
            return self.end_headers()
        if path in ("/settings", "/settings.html"):
            if not self.check_auth():
                return
            self.path = "/settings.html"
        # Only the page's own files: not the data folder (bar the images), the server, git, or an old
        # config.js left over from before the panel, which may still hold a token
        top = path.lstrip("/").split("/")[0]
        if top in (".git", "server", "data", "config.js") and not path.startswith("/data/backgrounds/"):
            return self.send_error(404)
        if path.startswith("/data/backgrounds/"):
            self.directory = str(self.store.data.parent)
            self.path = "/" + self.store.data.name + path[len("/data") :]
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/settings":
            if not self.check_write():
                return
            body = self.read_body(MAX_SETTINGS)
            if body is None:
                return
            try:
                values = json.loads(body)
            except ValueError:
                return self.send_json({"error": "not JSON"}, 400)
            if not isinstance(values, dict):
                return self.send_json({"error": "expected an object"}, 400)
            self.store.save(values)
            return self.send_json({"version": self.store.version()})
        if path in ("/api/alarm", "/api/alarm/stop", "/api/alarm/snooze"):
            if self.headers.get("X-Dashboard") != "1":
                return self.send_json({"error": "missing X-Dashboard header"}, 403)
            if path.endswith("/stop"):
                return self.send_json(self.alarm.stop())
            if path.endswith("/snooze"):
                return self.send_json(self.alarm.snooze())
            body = self.read_body(4096)
            if body is None:
                return
            try:
                changes = json.loads(body)
                if not isinstance(changes, dict):
                    raise ValueError("expected an object")
                return self.send_json(self.alarm.update(changes))
            except ValueError as error:
                return self.send_json({"error": str(error)}, 400)
        if path == "/api/backgrounds":
            if not self.check_write():
                return
            content_type = self.headers.get("Content-Type", "")
            if content_type not in IMAGE_TYPES:
                return self.send_json({"error": "webp, jpeg or png only"}, 415)
            body = self.read_body(MAX_IMAGE)
            if body is None:
                return
            name = self.store.add_background(body, content_type)
            return self.send_json({"url": f"data/backgrounds/{name}"})
        self.send_error(404)

    def do_DELETE(self):
        path = self.path.split("?")[0]
        if not path.startswith("/api/backgrounds/"):
            return self.send_error(404)
        if not self.check_write():
            return
        name = path.rsplit("/", 1)[1]
        if not BACKGROUND_NAME.match(name):  # no ../ or other files
            return self.send_json({"error": "bad name"}, 400)
        (self.store.backgrounds / name).unlink(missing_ok=True)
        self.send_json({})

    def log_message(self, format, *args):
        pass  # quiet: the kiosk polls /api/version every 10s


def make_server(port: int, data: Path, alarm: Alarm | None = None) -> ThreadingHTTPServer:
    store = Store(data)
    alarm = alarm or Alarm(data, lambda: read_config(data))
    handler = type("BoundHandler", (Handler,), {"store": store, "alarm": alarm})
    httpd = ThreadingHTTPServer(("", port), partial(handler, directory=str(ROOT)))
    httpd.alarm = alarm
    return httpd


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--port", type=int, default=8004)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    print(f"Dashboard on http://localhost:{args.port}/ (settings: /settings)")
    httpd = make_server(args.port, args.data)
    threading.Thread(target=httpd.alarm.run_forever, daemon=True).start()
    httpd.serve_forever()
