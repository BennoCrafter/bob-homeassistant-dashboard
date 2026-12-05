"""python3 -m unittest discover server/tests"""

import base64
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))  # server/
import server  # noqa: E402


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.data = Path(tempfile.mkdtemp())
        self.httpd = server.make_server(0, self.data)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.first("home")  # most tests use /home/

    def first(self, name):
        return self.request("POST", "/api/dashboards", json.dumps({"name": name}).encode())

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def request(self, method, path, body=None, headers=None, password=None):
        headers = {"X-Dashboard": "1", **(headers or {})}
        if password is not None:
            headers["Authorization"] = "Basic " + base64.b64encode(f"x:{password}".encode()).decode()
        req = urllib.request.Request(self.base + path, data=body, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req) as res:
                return res.status, res.read()
        except urllib.error.HTTPError as e:
            with e:
                return e.code, e.read()

    def save(self, values, password=None):
        return self.request("POST", "/home/api/settings", json.dumps(values).encode(), password=password)

    def test_alarm_is_open_but_needs_the_header(self):
        self.save({"PANEL_PASSWORD": "pw"}, password="")
        status, body = self.request("POST", "/home/api/alarm", json.dumps({"time": "06:30", "on": True}).encode())
        self.assertEqual((status, json.loads(body)["time"]), (200, "06:30"))
        self.assertEqual(self.request("POST", "/home/api/alarm", b"{}", headers={"X-Dashboard": ""})[0], 403)
        self.assertEqual(self.request("POST", "/home/api/alarm", json.dumps({"time": "6"}).encode())[0], 400)
        status, body = self.request("GET", "/home/api/alarm")
        self.assertEqual((status, json.loads(body)["on"], json.loads(body)["ringing"]), (200, True, False))
        self.assertEqual(self.request("GET", "/server/alarm.py")[0], 404)
        self.assertEqual(self.request("GET", "/config.js")[0], 404)

    def test_save_and_load(self):
        self.assertEqual(self.save({"LOCATION": "Berlin"})[0], 200)
        status, body = self.request("GET", "/home/api/settings")
        self.assertEqual(json.loads(body), {"LOCATION": "Berlin"})
        status, body = self.request("GET", "/home/api/settings.js")
        self.assertIn(b'var SAVED_SETTINGS = {"LOCATION": "Berlin"}', body)

    def test_version_changes_on_save(self):
        before = self.request("GET", "/home/api/version")[1]
        self.save({"A": 1})
        self.assertNotEqual(self.request("GET", "/home/api/version")[1], before)

    def test_password(self):
        self.save({"PANEL_PASSWORD": "pw"})
        self.assertEqual(self.request("GET", "/home/api/settings")[0], 401)
        self.assertEqual(self.request("GET", "/home/api/settings", password="wrong")[0], 401)
        self.assertEqual(self.request("GET", "/home/api/settings", password="pw")[0], 200)
        self.assertEqual(self.save({"x": 1})[0], 401)
        self.assertEqual(self.request("GET", "/settings/home/")[0], 401)
        self.assertEqual(self.request("GET", "/settings")[0], 401)  # the only one: its panel
        self.assertEqual(self.request("GET", "/home/api/settings.js")[0], 200)  # the kiosk needs no password

    def test_writes_need_header(self):
        status, _ = self.request("POST", "/home/api/settings", b"{}", headers={"X-Dashboard": ""})
        self.assertEqual(status, 403)

    def test_rejects_non_object(self):
        self.assertEqual(self.request("POST", "/home/api/settings", b"[1]")[0], 400)
        self.assertEqual(self.request("POST", "/home/api/settings", b"nope")[0], 400)

    def test_background_upload_and_delete(self):
        status, body = self.request("POST", "/home/api/backgrounds", b"RIFF....WEBP", {"Content-Type": "image/webp"})
        self.assertEqual(status, 200)
        url = json.loads(body)["url"]
        self.assertEqual(self.request("GET", "/home/" + url), (200, b"RIFF....WEBP"))
        self.assertEqual(self.request("DELETE", "/home/api/" + url.split("/", 1)[1])[0], 200)
        self.assertEqual(self.request("GET", "/home/" + url)[0], 404)

    def test_upload_type_checked(self):
        self.assertEqual(self.request("POST", "/home/api/backgrounds", b"x", {"Content-Type": "text/html"})[0], 415)

    def test_data_folder_not_served(self):
        self.save({"TOKEN": "secret"})
        for path in (
            "/data/dashboards/home/settings.json",
            "/home/data/settings.json",
            "/home/data/backgrounds/../settings.json",
            "/home/data/backgrounds/%2e%2e/settings.json",
        ):
            self.assertEqual(self.request("GET", path)[0], 404, path)
        self.assertEqual(self.request("DELETE", "/home/api/backgrounds/..%2fsettings.json")[0], 400)

    def test_serves_page(self):
        status, body = self.request("GET", "/")  # the only one: redirected to it
        self.assertEqual(status, 200)
        self.assertIn(b"<html", body)
        self.assertEqual(self.request("GET", "/index.html")[0], 404)
        self.assertEqual(self.request("GET", "/api/settings.js")[0], 404)

    def test_first_dashboard(self):
        self.assertEqual(self.first("second")[0], 403)  # only while there's none
        self.assertEqual(self.request("DELETE", "/home/api/dashboards")[0], 200)
        self.assertEqual(json.loads(self.request("GET", "/api/dashboards")[1])["names"], [])
        self.assertIn(b"choose.js", self.request("GET", "/")[1])  # / -> /settings/: the setup screen
        self.assertEqual(self.first("Bad Name")[0], 400)
        self.assertEqual(self.first("kitchen")[0], 200)

    def test_old_default_moves_to_zuhause(self):
        data = Path(tempfile.mkdtemp())
        (data / "settings.json").write_text('{"LOCATION": "Old"}')
        (data / "backgrounds").mkdir()
        (data / "backgrounds" / "a.webp").write_bytes(b"x")
        dashboards = server.Dashboards(data, lambda folder: None)
        self.assertEqual(dashboards.names(), ["zuhause"])
        self.assertEqual(dashboards.get("zuhause")[0].load(), {"LOCATION": "Old"})
        self.assertTrue((data / "dashboards/zuhause/backgrounds/a.webp").exists())

    def test_dashboards(self):
        self.save({"LOCATION": "Home", "PANEL_PASSWORD": "pw"}, password="")
        self.request("POST", "/home/api/alarm", json.dumps({"on": True}).encode())
        new = lambda name: self.request("POST", "/home/api/dashboards", json.dumps({"name": name}).encode(), password="pw")
        self.assertEqual(new("bedroom")[0], 200)
        for taken in ("bedroom", "assets", "api", "settings", "Bad Name"):
            self.assertEqual(new(taken)[0], 400, taken)
        # A full copy (password too), but its own: changes stay there
        self.assertEqual(self.request("GET", "/bedroom/api/settings")[0], 401)
        status, body = self.request("GET", "/bedroom/api/settings", password="pw")
        self.assertEqual(json.loads(body)["LOCATION"], "Home")
        self.assertFalse(json.loads(self.request("GET", "/bedroom/api/alarm")[1])["on"])  # copied switched off
        self.request("POST", "/bedroom/api/settings", json.dumps({"LOCATION": "Bed"}).encode(), password="pw")
        self.assertIn(b'"Home"', self.request("GET", "/home/api/settings.js")[1])
        self.assertIn(b'"Bed"', self.request("GET", "/bedroom/api/settings.js")[1])
        self.assertEqual(self.request("GET", "/bedroom/assets/style.css")[0], 200)
        self.assertEqual(self.request("GET", "/data/dashboards/bedroom/settings.json")[0], 404)

    def test_picking_a_dashboard(self):
        self.request("POST", "/home/api/dashboards", json.dumps({"name": "kitchen"}).encode())
        opener = urllib.request.build_opener(NoRedirect)
        def get(path, cookie=""):
            try:
                return opener.open(urllib.request.Request(self.base + path, headers={"Cookie": cookie}))
            except urllib.error.HTTPError as e:
                return e
        self.assertIn(b"choose.js", get("/").read())  # several: the chooser
        self.assertIn(b"choose.js", get("/settings").read())
        self.assertEqual(get("/settings?dashboard=kitchen").headers["Location"], "/settings/kitchen/?dashboard=kitchen")
        self.assertEqual(get("/settings/kitchen").headers["Location"], "/settings/kitchen/")
        self.assertEqual(get("/kitchen/settings").headers["Location"], "/settings/kitchen/")  # its old address
        self.assertIn(b"panel/panel.js", get("/settings/kitchen/").read())
        self.assertEqual(get("/settings/kitchen/panel/panel.js").status, 200)
        self.assertEqual(get("/settings/nope/").status, 404)
        self.assertEqual(get("/settings/default/").headers["Location"], "/settings/")
        self.assertEqual(get("/?dashboard=kitchen&view=x").headers["Location"], "/kitchen/?dashboard=kitchen&view=x")
        self.assertEqual(get("/kitchen").headers["Location"], "/kitchen/")
        cookie = get("/kitchen/").headers["Set-Cookie"].split(";")[0]
        self.assertEqual(get("/", cookie).headers["Location"], "/kitchen/")  # remembered
        self.assertIn(b"choose.js", get("/", "dashboard=gone").read())

    def test_new_dashboard_empty_or_copy_of_another(self):
        self.save({"LOCATION": "Home"})
        post = lambda path, body: self.request("POST", path, json.dumps(body).encode())
        self.assertEqual(post("/home/api/dashboards", {"name": "a", "from": None})[0], 200)
        self.assertEqual(json.loads(self.request("GET", "/a/api/settings")[1]), {})  # empty: onboarding
        self.assertEqual(post("/a/api/dashboards", {"name": "b", "from": "home"})[0], 200)
        self.assertEqual(json.loads(self.request("GET", "/b/api/settings")[1])["LOCATION"], "Home")
        self.assertEqual(post("/home/api/dashboards", {"name": "c", "from": "nope"})[0], 400)

    def test_rename_and_delete(self):
        self.assertEqual(self.request("POST", "/home/api/dashboards/rename", json.dumps({"name": "b"}).encode())[0], 200)
        self.assertEqual(self.request("GET", "/home/api/settings.js")[0], 404)
        self.assertEqual(self.request("DELETE", "/b/api/dashboards")[0], 200)
        self.assertEqual(self.request("GET", "/b/")[0], 404)
        self.assertEqual(self.request("DELETE", "/api/dashboards")[0], 404)  # outside any dashboard


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


if __name__ == "__main__":
    unittest.main()
