"""Frontend/API tests: real HTTP server on an ephemeral port, stdlib only."""
import io
import json
import os
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tests"))

import webapp  # noqa: E402
from test_v2 import HYBRID_SHEET, _hybrid_frame  # noqa: E402


def http(base, path, method="GET", body=None, headers=None):
    req = urllib.request.Request(base + path, method=method, data=body,
                                 headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return res.status, res.read(), res.headers
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), exc.headers


def http_json(base, path, method="GET", payload=None):
    body = json.dumps(payload).encode() if payload is not None else None
    headers = {"Content-Type": "application/json"} if body else {}
    status, raw, _ = http(base, path, method, body, headers)
    return status, json.loads(raw or b"{}")


class WebAppTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls._prev_env = os.environ.get("YT_STYLE_CLONER_WORKSPACE_DIR")
        os.environ["YT_STYLE_CLONER_WORKSPACE_DIR"] = str(cls.tmp / "workspace")
        (cls.tmp / "workspace").mkdir(parents=True)
        cls.server = webapp.make_server("127.0.0.1", 0)
        cls.port = cls.server.server_address[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever,
                                      daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        if cls._prev_env is None:
            os.environ.pop("YT_STYLE_CLONER_WORKSPACE_DIR", None)
        else:
            os.environ["YT_STYLE_CLONER_WORKSPACE_DIR"] = cls._prev_env

    def test_homepage_and_health(self):
        status, body, _ = http(self.base, "/")
        self.assertEqual(status, 200)
        text = body.decode()
        self.assertIn("YouTube Style Cloner", text)
        self.assertIn("mustache, hair, glasses", text)
        self.assertIn("/static/app.js", text)
        status, data = http_json(self.base, "/api/health")
        self.assertEqual((status, data["ok"]), (200, True))
        status, body, _ = http(self.base, "/static/app.js")
        self.assertEqual(status, 200)
        self.assertIn("verify", body.decode())

    def test_upload_to_verified_zip_flow(self):
        # Upload a synthetic hybrid frame image through the API.
        frame = _hybrid_frame(self.tmp / "officer.png", (135, 206, 235),
                              (70, 110, 160), (29, 53, 87))
        status, raw, _ = http(self.base, "/api/upload?name=officer.png",
                              "POST", frame.read_bytes())
        self.assertEqual(status, 200, raw)
        job_id = json.loads(raw)["job_id"]
        deadline = time.time() + 60
        while time.time() < deadline:
            status, job = http_json(self.base, f"/api/jobs/{job_id}")
            if job["status"] in ("done", "error"):
                break
            time.sleep(0.2)
        self.assertEqual(job["status"], "done", job.get("error"))
        video_id = job["result"]["video_id"]
        self.assertEqual(video_id, "officer")

        status, listing = http_json(self.base, "/api/workspaces")
        self.assertEqual(status, 200)
        self.assertIn("officer",
                      [w["video_id"] for w in listing["workspaces"]])

        status, detail = http_json(self.base, "/api/workspaces/officer")
        self.assertEqual(status, 200)
        self.assertTrue(detail["keyframes"])
        self.assertTrue(detail["spec"])          # template spec
        self.assertTrue(detail["agent_task"])
        self.assertIn("EXACT REPRODUCTION", detail["agent_task"])

        # Keyframe file serving + traversal protection.
        status, body, _ = http(
            self.base, "/api/workspaces/officer/file?path=" +
            detail["keyframes"][0])
        self.assertEqual(status, 200)
        self.assertGreater(len(body), 100)
        status, _body, _ = http(
            self.base, "/api/workspaces/officer/file?path=../../main.py")
        self.assertIn(status, (400, 403, 404))

        # Save a valid hybrid spec -> prompts for every sheet type.
        status, result = http_json(self.base, "/api/workspaces/officer/spec",
                                   "POST", {"spec": HYBRID_SHEET})
        self.assertEqual(status, 200, result)
        self.assertTrue(result["hybrid"])
        self.assertIn("character_the-officer", result["sheets"])
        self.assertIn("branding", result["sheets"])

        # Invalid spec is rejected with schema errors.
        status, result = http_json(self.base, "/api/workspaces/officer/spec",
                                   "POST", {"spec": {"character_medium": ""}})
        self.assertEqual(status, 400)
        self.assertIn("character_medium", result["error"])

        status, detail = http_json(self.base, "/api/workspaces/officer")
        self.assertTrue(detail["prompts"])
        self.assertTrue(any("EXACT REPRODUCTION" in text
                            for text in detail["prompts"].values()))

        # Upload every character panel (keyframe copies; stitch wiring
        # test only), then stitch + verify + zip.
        manifest = detail["manifest"]
        character = next(s for s in manifest["sheets"]
                         if s["kind"] == "character")
        panel_bytes = frame.read_bytes()
        for panel in character["panels"]:
            status, raw, _ = http(
                self.base,
                f"/api/workspaces/officer/panels/{character['sheet_id']}/"
                f"{panel['panel_id']}?name=panel.png",
                "POST", panel_bytes)
            self.assertEqual(status, 200, raw)
        status, result = http_json(self.base,
                                   "/api/workspaces/officer/generate",
                                   "POST", {})
        self.assertEqual(status, 200, result)
        self.assertIn("character_the-officer", result["images"])

        status, result = http_json(
            self.base, "/api/workspaces/officer/verify", "POST",
            {"sheet": "character_the-officer", "panel": "hero",
             "status": "pass",
             "scores": {"face_features": 5, "proportions": 5, "outfit": 5,
                        "palette": 4, "line_shading": 5, "medium": 5}})
        self.assertEqual(status, 200, result)
        self.assertEqual(result["summary"]["pass"], 1)

        status, body, headers = http(self.base, "/api/workspaces/officer/zip")
        self.assertEqual(status, 200)
        names = zipfile.ZipFile(io.BytesIO(body)).namelist()
        self.assertTrue(any(n.endswith("report.html") for n in names))
        self.assertTrue(any(n.endswith("master_sheet.json") for n in names))
        self.assertTrue(any("character_the-officer_sheet.png" in n
                            for n in names))
        self.assertFalse(any("00_source" in n for n in names))

    def test_upload_type_limit_and_bad_workspace(self):
        status, raw, _ = http(self.base, "/api/upload?name=evil.exe",
                              "POST", b"MZ")
        self.assertEqual(status, 400)
        self.assertIn("Unsupported", raw.decode())
        status, _data = http_json(self.base, "/api/workspaces/..%2F..%2Fetc")
        self.assertIn(status, (400, 404))


if __name__ == "__main__":
    unittest.main()
