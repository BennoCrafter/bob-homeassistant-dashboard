"""Dashboard server (stdlib only): serves the page, stores the settings panel's values in DATA and
runs the alarm clock (alarm.py).

Dashboards: each in DATA/dashboards/<name>/ with its own settings, password, alarm and backgrounds,
served under /<name>/ (the server strips the prefix, so the page's relative URLs just work). / opens
the only one, the remembered one or a chooser; with none, the panel's setup screen.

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
import shutil
import threading
import time
from http.cookies import SimpleCookie
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from alarm import TICK, Alarm, read_config

ROOT = Path(__file__).resolve().parent.parent  # the project: the page files
MAX_SETTINGS = 512 * 1024
MAX_IMAGE = 10 * 1024 * 1024
IMAGE_TYPES = {"image/webp": ".webp", "image/jpeg": ".jpg", "image/png": ".png"}
BACKGROUND_NAME = re.compile(r"^[a-f0-9]{16}\.(webp|jpg|png)$")
DASHBOARD_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")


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


class Dashboards:
    """Every dashboard's Store and Alarm, opened on first use."""

    def __init__(self, data: Path, make_alarm):
        self.data = data
        self.make_alarm = make_alarm  # (folder) -> Alarm
        self.lock = threading.Lock()
        self.open = {}  # name -> (Store, Alarm)
        self.migrate()

    def migrate(self) -> None:
        """The default dashboard once lived in DATA itself: it moves to DATA/dashboards/zuhause."""
        new = self.folder("zuhause")
        if not any((self.data / f).exists() for f in ("settings.json", "alarm.json")) or new.exists():
            return  # nothing to move, or never over a zuhause made since (the old files stay put)
        new.mkdir(parents=True)
        for file in ("settings.json", "alarm.json", "backgrounds"):
            if (self.data / file).exists():
                os.rename(self.data / file, new / file)

    def folder(self, name: str) -> Path:
        return self.data / "dashboards" / name

    def names(self) -> list[str]:
        folders = (self.data / "dashboards").glob("*")
        return sorted(f.name for f in folders if f.is_dir() and DASHBOARD_NAME.match(f.name))

    def get(self, name: str):
        """(Store, Alarm) of that dashboard, or None if there's none of that name."""
        with self.lock:
            if name not in self.open:
                if not (DASHBOARD_NAME.match(name) and self.folder(name).is_dir()):
                    return None
                self.open[name] = (Store(self.folder(name)), self.make_alarm(self.folder(name)))
            return self.open[name]

    def check_new(self, name) -> None:
        # Not a name the page's own files or routes use, or /assets/ would turn into a dashboard
        if not isinstance(name, str) or not DASHBOARD_NAME.match(name) or name in ("api", "settings"):
            raise ValueError("name: lowercase letters, digits and -, up to 32")
        if (ROOT / name).exists() or name in self.names():
            raise ValueError("name taken")

    def create(self, name: str, source: str | None) -> None:
        """A full copy of `source` (settings, backgrounds, alarm switched off), or an empty one (None)."""
        self.check_new(name)
        if source is not None and source not in self.names():
            raise ValueError("no dashboard to copy of that name")
        new = self.folder(name)
        new.mkdir(parents=True)
        if source is None:
            return
        old = self.folder(source)
        for file in ("settings.json", "alarm.json"):
            if (old / file).exists():
                shutil.copy(old / file, new / file)
        if (old / "backgrounds").is_dir():
            shutil.copytree(old / "backgrounds", new / "backgrounds")
        self.get(name)[1].update({"on": False})  # two alarms on one speaker would ring together

    def rename(self, name: str, new_name: str) -> None:
        self.check_new(new_name)
        with self.lock:
            store, alarm = self.open.pop(name)
            alarm.stop()
            os.rename(self.folder(name), self.folder(new_name))

    def delete(self, name: str) -> None:
        with self.lock:
            store, alarm = self.open.pop(name)
            alarm.stop()
            shutil.rmtree(self.folder(name))

    def run_alarms(self) -> None:
        while True:
            for name in self.names():
                try:
                    if found := self.get(name):
                        found[1].tick()
                except Exception as error:  # keep ringing tomorrow, whatever went wrong today
                    print(f"alarm ({name}): {error}")
            time.sleep(TICK)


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
    dashboards: Dashboards
    # Per request, set by route():
    name = None
    prefix = ""  # "/bedroom" or "/settings/bedroom", or "" outside any dashboard
    panel = False  # under /settings/<name>/
    store: Store | None = None  # None outside any dashboard: the page's files, the chooser
    alarm: Alarm | None = None
    cookie = None  # a Set-Cookie value to send

    def route(self) -> bool:
        """Points store and alarm at a dashboard: /bedroom/... is its page, /settings/bedroom/... its panel
        (the prefix is stripped, so their relative URLs just work); any other path belongs to no
        dashboard. False if it answered itself (a redirect, the chooser, a 404)."""
        path, _, search = self.path.partition("?")
        search = f"?{search}" if search else ""
        parts = path.split("/")[1:]  # "/settings/bedroom/api/x" -> ["settings", "bedroom", "api", "x"]
        if parts[0] == "settings" and parts[1:] in ([], [""]):  # /settings, /settings/: which panel?
            return self.choose("/settings/{}/", search)
        if path == "/":
            return self.choose("/{}/", search)
        depth = 2 if parts[0] == "settings" else 1
        name = parts[depth - 1]
        found = self.dashboards.get(name) if DASHBOARD_NAME.match(name) else None
        if not found and depth == 2 and name == "default":  # an old bookmark: it's a named one now
            return self.redirect(f"/settings/{search}")
        if not found and depth == 2:
            self.send_error(404)
            return False
        if found:
            if len(parts) == depth:  # /bedroom: its relative links need /bedroom/
                self.redirect(f"{path}/{search}")
                return False
            if depth == 1 and parts[1:] == ["settings"]:  # where its panel used to be
                self.redirect(f"/settings/{name}/{search}")
                return False
            self.name, self.panel = name, depth == 2
            self.prefix = "/" + "/".join(parts[:depth])
            self.path = "/" + "/".join(parts[depth:]) + search
            self.store, self.alarm = found
        return True

    def end_headers(self):
        if self.cookie:
            self.send_header("Set-Cookie", self.cookie)
        if self.path.split("?")[0].endswith(".html"):  # the pages: always fresh, their scripts carry a ?v=
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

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

    def redirect(self, location: str):
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def check_auth(self) -> bool:
        if authorized(self.headers.get("Authorization"), self.store.load().get("PANEL_PASSWORD") or ""):
            return True
        self.send_response(401)
        realm = f"Dashboard settings ({self.name})"
        self.send_header("WWW-Authenticate", f'Basic realm="{realm}"')
        self.send_header("Content-Length", "0")
        self.end_headers()
        return False

    def check_write(self) -> bool:
        if self.headers.get("X-Dashboard") != "1":
            self.send_json({"error": "missing X-Dashboard header"}, 403)
            return False
        return self.check_auth()

    def read_json(self, limit: int):
        """The body as a JSON object, or None after answering an error."""
        body = self.read_body(limit)
        if body is None:
            return None
        try:
            value = json.loads(body)
        except ValueError:
            return self.send_json({"error": "not JSON"}, 400)
        if not isinstance(value, dict):
            return self.send_json({"error": "expected an object"}, 400)
        return value

    def choose(self, page: str, search: str) -> None:
        """At bare / (page "/{}/") or /settings/: ?dashboard=, else this browser's last dashboard (a
        cookie), else the only one; with several the chooser (choose.html), with none its setup screen."""
        names = self.dashboards.names()
        wanted = (parse_qs(search[1:]).get("dashboard") or [None])[0]
        if not wanted and page == "/{}/":
            cookie = SimpleCookie(self.headers.get("Cookie") or "").get("dashboard")
            wanted = cookie and cookie.value
        if wanted not in names and len(names) == 1:
            wanted = names[0]
        if wanted in names:
            return self.redirect(page.format(wanted) + search)
        if not names and page == "/{}/":
            return self.redirect("/settings/")
        self.send_body((ROOT / "choose.html").read_bytes(), "text/html; charset=utf-8")

    def read_body(self, limit: int) -> bytes | None:
        length = int(self.headers.get("Content-Length") or 0)
        if length > limit:
            self.send_json({"error": "too large"}, 413)
            return None
        return self.rfile.read(length)

    # ---------- routes ----------
    def do_GET(self):
        if not self.route():
            return
        # Normalised first, or /data/backgrounds/../settings.json would pass the checks below
        path = posixpath.normpath(unquote(self.path.split("?")[0]))
        if self.panel and path in ("/", "/index.html", "/settings.html"):
            if not self.check_auth():
                return
            self.path = "/settings.html"
        elif path in ("/", "/index.html") and self.prefix:
            if "preview=1" not in self.path:  # remembered, so bare / opens it next time
                self.cookie = f"dashboard={self.name}; Path=/; Max-Age=315360000; SameSite=Lax"
        elif path == "/settings.html":
            return self.redirect("/settings")
        if path == "/api/dashboards":  # open: the chooser lists them, as / always did
            return self.send_json({"names": self.dashboards.names(), "current": self.name})
        if self.store is None and (path == "/index.html" or path.startswith(("/api/", "/data/"))):
            return self.send_error(404)  # the page or its data outside any dashboard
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
        if not self.route():
            return
        path = self.path.split("?")[0]
        if self.store is None:  # outside any dashboard: only the very first one, from the setup screen
            if path != "/api/dashboards" or self.dashboards.names() or self.headers.get("X-Dashboard") != "1":
                return self.send_error(403 if path == "/api/dashboards" else 404)
            if (body := self.read_json(4096)) is None:
                return
            try:
                self.dashboards.create(body.get("name"), None)
            except ValueError as error:
                return self.send_json({"error": str(error)}, 400)
            return self.send_json({"url": f"/settings/{body['name']}/"})
        if path in ("/api/dashboards", "/api/dashboards/rename"):
            # New: a copy of body["from"] (this one if left out, none if null). Rename: this one. A copy
            # carries its source's password, so copying one you can't open gives you nothing.
            if not self.check_write() or (body := self.read_json(4096)) is None:
                return
            try:
                if path.endswith("/rename"):
                    self.dashboards.rename(self.name, body.get("name"))
                else:
                    self.dashboards.create(body.get("name"), body.get("from", self.name))
            except ValueError as error:
                return self.send_json({"error": str(error)}, 400)
            return self.send_json({"url": f"/settings/{body['name']}/"})
        if path == "/api/settings":
            if not self.check_write() or (values := self.read_json(MAX_SETTINGS)) is None:
                return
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
        if not self.route():
            return
        if self.store is None:
            return self.send_error(404)
        path = self.path.split("?")[0]
        if path == "/api/dashboards":  # this one
            if not self.check_write():
                return
            try:
                self.dashboards.delete(self.name)
            except ValueError as error:
                return self.send_json({"error": str(error)}, 400)
            return self.send_json({"url": "/settings"})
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


def make_server(port: int, data: Path, make_alarm=None) -> ThreadingHTTPServer:
    make_alarm = make_alarm or (lambda folder: Alarm(folder, lambda: read_config(folder)))
    dashboards = Dashboards(data, make_alarm)
    handler = type("BoundHandler", (Handler,), {"dashboards": dashboards})
    httpd = ThreadingHTTPServer(("", port), partial(handler, directory=str(ROOT)))
    httpd.dashboards = dashboards
    return httpd


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--port", type=int, default=8004)
    parser.add_argument("--data", type=Path, default=ROOT / "data")
    args = parser.parse_args()
    print(f"Dashboard on http://localhost:{args.port}/ (settings: /settings)")
    httpd = make_server(args.port, args.data)
    threading.Thread(target=httpd.dashboards.run_alarms, daemon=True).start()
    httpd.serve_forever()
