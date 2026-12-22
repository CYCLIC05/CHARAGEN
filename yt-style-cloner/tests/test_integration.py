"""Integration tests: MCP server (primary, free), REST /api/v1
(secondary), palette + clustering bug fixes, clients, OpenAPI."""
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tests"))
sys.path.insert(0, str(ROOT / "clients" / "python"))

import webapp  # noqa: E402
from common import load_stage  # noqa: E402
from config.schemas import validate_master_sheet  # noqa: E402
from sheet_set import build_sheet_manifest, character_palette  # noqa: E402
from test_v2 import HYBRID_SHEET, _hybrid_frame  # noqa: E402

ingest_mod = load_stage("01_ingest.py")


def http(base, path, method="GET", body=None, headers=None):
    req = urllib.request.Request(base + path, method=method, data=body,
                                 headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return res.status, res.read(), res.headers
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), exc.headers


def http_json(base, path, method="GET", payload=None, headers=None):
    body = json.dumps(payload).encode() if payload is not None else None
    hdrs = {"Content-Type": "application/json"} if body else {}
    hdrs.update(headers or {})
    status, raw, resp_headers = http(base, path, method, body, hdrs)
    return status, json.loads(raw or b"{}"), resp_headers


class BugFixTests(unittest.TestCase):
    def test_palette_bar_uses_character_colours_not_scene(self):
        entry = HYBRID_SHEET["characters"][0]
        palette = character_palette(entry)
        self.assertIn("#1D3557", palette)       # navy uniform
        self.assertIn("#FFFFFF", palette)       # face
        self.assertNotIn("#87CEEB", palette)    # sky (scene)
        self.assertNotIn("#8B5E34", palette)    # deck wood (scene)
        manifest = build_sheet_manifest(
            validate_master_sheet(HYBRID_SHEET), ROOT)
        character = next(s for s in manifest["sheets"]
                         if s["kind"] == "character")
        self.assertEqual(character["character_palette"], palette)
        palette_panel = next(p for p in character["panels"]
                             if p["panel_id"] == "palette_bar")
        self.assertIn("#1D3557", palette_panel["prompt"])
        self.assertNotIn("#87CEEB", palette_panel["prompt"])
        self.assertIn("#1D3557", character["full_sheet_prompt"])
        self.assertNotIn("#87CEEB", character["full_sheet_prompt"])

    def test_clustering_does_not_over_split(self):
        tmp = Path(tempfile.mkdtemp())
        # Same location returning with lighting shifts + one other
        # location: old first-match@0.72 split returns like these.
        frames = []
        variants = [((135, 206, 235), (70, 110, 160)),
                    ((120, 190, 220), (65, 100, 150)),
                    ((150, 215, 240), (75, 118, 168)),
                    ((15, 20, 60), (40, 35, 80)),
                    ((20, 26, 68), (44, 38, 86)),
                    ((128, 198, 228), (68, 106, 156))]
        for i, (sky, deck) in enumerate(variants):
            path = _hybrid_frame(tmp / f"f{i}.png", sky, deck, (29, 53, 87))
            frames.append({"keyframe": str(path), "scene": i})
        clusters = ingest_mod.cluster_keyframes(frames)  # default threshold
        self.assertEqual(len(clusters), 2,
                         [(c["label"], c["scenes"]) for c in clusters])
        by_scene = {kf["scene"]: kf["cluster"] for kf in frames}
        self.assertEqual(by_scene[0], by_scene[5])   # location A reunited
        self.assertNotEqual(by_scene[0], by_scene[3])


class ApiV1Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls._prev = {k: os.environ.get(k) for k in
                     ("YT_STYLE_CLONER_WORKSPACE_DIR",
                      "YT_CLONER_API_TOKEN", "GEMINI_API_KEY")}
        os.environ["YT_STYLE_CLONER_WORKSPACE_DIR"] = str(cls.tmp / "workspace")
        (cls.tmp / "workspace").mkdir(parents=True)
        os.environ.pop("YT_CLONER_API_TOKEN", None)
        cls.server = webapp.make_server("127.0.0.1", 0)
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"
        cls.thread = threading.Thread(target=cls.server.serve_forever,
                                      daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        for key, value in cls._prev.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value

    def test_health_capabilities_never_leak_keys(self):
        os.environ["GEMINI_API_KEY"] = "fake-secret-value-for-test"
        try:
            status, raw, _ = http(self.base, "/api/v1/health")
            self.assertEqual(status, 200)
            self.assertNotIn(b"fake-secret-value-for-test", raw)
            data = json.loads(raw)
            self.assertEqual(data["api_version"], "1")
            self.assertIn("ffmpeg", data["tools"])
            self.assertTrue(data["providers"]["gemini"]["configured"])
            self.assertFalse(data["providers"]["meta_model"]["implemented"])
        finally:
            os.environ.pop("GEMINI_API_KEY", None)
        # Legacy health shape preserved for the bundled frontend.
        status, data, _ = http_json(self.base, "/api/health")
        self.assertEqual((status, data["ok"], data["version"]), (200, True, 2))

    def test_v1_error_shape_and_openapi(self):
        status, data, _ = http_json(self.base, "/api/v1/workspaces/nope")
        self.assertEqual(status, 404)
        self.assertEqual(data["error"]["code"], "not_found")
        self.assertIn("message", data["error"])
        status, data, _ = http_json(self.base, "/api/workspaces/nope")
        self.assertIsInstance(data["error"], str)  # legacy shape
        status, spec, _ = http_json(self.base, "/api/v1/openapi.json")
        self.assertEqual(status, 200)
        self.assertTrue(spec["openapi"].startswith("3."))
        for path in ("/api/v1/health", "/api/v1/jobs",
                     "/api/v1/jobs/{job_id}",
                     "/api/v1/workspaces/{workspace_id}/spec",
                     "/api/v1/workspaces/{workspace_id}/verify",
                     "/api/v1/workspaces/{workspace_id}/zip"):
            self.assertIn(path, spec["paths"])
        on_disk = json.loads((ROOT / "openapi.json").read_text())
        self.assertEqual(on_disk["paths"].keys(), spec["paths"].keys())

    def test_cors_localhost_only_and_auth_toggle(self):
        status, _raw, headers = http(
            self.base, "/api/v1/health",
            headers={"Origin": "http://localhost:5173"})
        self.assertEqual(headers.get("Access-Control-Allow-Origin"),
                         "http://localhost:5173")
        status, _raw, headers = http(
            self.base, "/api/v1/health",
            headers={"Origin": "https://evil.example.com"})
        self.assertIsNone(headers.get("Access-Control-Allow-Origin"))
        status, _raw, headers = http(
            self.base, "/api/v1/jobs", method="OPTIONS",
            headers={"Origin": "http://127.0.0.1:3000"})
        self.assertEqual(status, 204)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"),
                         "http://127.0.0.1:3000")

        os.environ["YT_CLONER_API_TOKEN"] = "test-token"
        try:
            status, data, _ = http_json(self.base, "/api/v1/workspaces")
            self.assertEqual(status, 401)
            self.assertEqual(data["error"]["code"], "unauthorized")
            status, data, _ = http_json(
                self.base, "/api/v1/workspaces",
                headers={"Authorization": "Bearer wrong"})
            self.assertEqual(status, 401)
            status, data, _ = http_json(
                self.base, "/api/v1/workspaces",
                headers={"Authorization": "Bearer test-token"})
            self.assertEqual(status, 200)
            status, _data, _ = http_json(self.base, "/api/v1/health")
            self.assertEqual(status, 200)  # health stays public
        finally:
            os.environ.pop("YT_CLONER_API_TOKEN", None)
        status, _data, _ = http_json(self.base, "/api/v1/workspaces")
        self.assertEqual(status, 200)  # auth off by default

    def test_v1_job_flow_and_gaps(self):
        frame = _hybrid_frame(self.tmp / "officer.png", (135, 206, 235),
                              (70, 110, 160), (29, 53, 87))
        status, raw, _ = http(self.base, "/api/v1/jobs/upload?name=officer.png",
                              "POST", frame.read_bytes())
        self.assertEqual(status, 202, raw)
        created = json.loads(raw)
        self.assertEqual(created["workspace_id"], "officer")
        deadline = time.time() + 60
        while time.time() < deadline:
            status, job, _ = http_json(
                self.base, f"/api/v1/jobs/{created['job_id']}")
            if job["status"] in ("done", "error"):
                break
            time.sleep(0.2)
        self.assertEqual(job["status"], "done", job.get("error"))
        self.assertEqual(job["stage"], "done")
        self.assertEqual(job["workspace_id"], "officer")
        self.assertTrue(job["log"])

        status, data, _ = http_json(self.base, "/api/v1/workspaces/officer/spec")
        self.assertEqual(status, 200)
        self.assertTrue(data["spec"])
        status, data, _ = http_json(
            self.base, "/api/v1/workspaces/officer/spec", "POST",
            {"spec": {"character_medium": ""}})
        self.assertEqual(status, 400)
        self.assertEqual(data["error"]["code"], "validation_error")
        status, data, _ = http_json(
            self.base, "/api/v1/workspaces/officer/spec", "POST",
            {"spec": HYBRID_SHEET})
        self.assertEqual(status, 200, data)
        status, data, _ = http_json(
            self.base, "/api/v1/workspaces/officer/stitch", "POST", {})
        self.assertEqual(status, 200, data)
        status, data, _ = http_json(
            self.base, "/api/v1/workspaces/officer/verification")
        self.assertEqual(status, 200)
        self.assertIn("summary", data["verification"])
        status, raw, headers = http(
            self.base, "/api/v1/workspaces/officer/report")
        self.assertEqual(status, 200)
        self.assertIn(b"officer", raw.lower())
        status, data, _ = http_json(
            self.base, "/api/v1/workspaces/officer/report?format=json")
        self.assertEqual(data["report"], "report.html")
        status, data, _ = http_json(
            self.base, "/api/v1/workspaces/officer/analyze", "POST",
            {"provider": "validate"})
        self.assertEqual(status, 200, data)
        self.assertTrue(data["hybrid"])


class ClientTests(unittest.TestCase):
    def test_python_client_request_construction(self):
        from yt_cloner_client import YtClonerClient, YtClonerError
        captured = {}

        class FakeResponse(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *args):
                self.close()

        def fake_opener(request):
            captured["url"] = request.full_url
            captured["method"] = request.get_method()
            captured["headers"] = dict(request.header_items())
            captured["body"] = request.data
            return FakeResponse(json.dumps(
                {"job_id": "abc", "status": "running"}).encode())

        client = YtClonerClient("http://127.0.0.1:8765", token="tok",
                                opener=fake_opener)
        created = client.create_job_from_youtube("https://youtu.be/x")
        self.assertEqual(created["job_id"], "abc")
        self.assertEqual(captured["url"],
                         "http://127.0.0.1:8765/api/v1/jobs")
        self.assertEqual(captured["method"], "POST")
        self.assertEqual(captured["headers"].get("Authorization"),
                         "Bearer tok")
        self.assertEqual(json.loads(captured["body"])["input"],
                         "https://youtu.be/x")

        def failing_opener(request):
            raise urllib.error.HTTPError(
                request.full_url, 401, "Unauthorized", {},
                io.BytesIO(json.dumps({"error": {
                    "code": "unauthorized",
                    "message": "Missing token"}}).encode()))

        client = YtClonerClient(opener=failing_opener)
        with self.assertRaises(YtClonerError) as ctx:
            client.list_workspaces()
        self.assertEqual(ctx.exception.code, "unauthorized")

    def test_javascript_client_surface(self):
        text = (ROOT / "clients" / "javascript"
                / "yt-cloner-client.ts").read_text()
        for needle in ("class YtClonerClient", "/api/v1", "Authorization",
                       "createJobFromYoutube", "waitForJob", "saveSpec",
                       "uploadPanel", "verify", "downloadZip",
                       "YtClonerError"):
            self.assertIn(needle, text)


class McpServerTests(unittest.TestCase):
    def run_mcp(self, messages, workspace_dir):
        env = dict(os.environ)
        env["YT_STYLE_CLONER_WORKSPACE_DIR"] = str(workspace_dir)
        proc = subprocess.run(
            [sys.executable, str(ROOT / "mcp_server.py")],
            input="\n".join(json.dumps(m) for m in messages) + "\n",
            capture_output=True, text=True, timeout=120, env=env,
            cwd=str(ROOT))
        self.assertEqual(proc.returncode, 0, proc.stderr)
        responses = [json.loads(line) for line in proc.stdout.splitlines()
                     if line.strip()]
        return responses, proc.stderr

    def test_handshake_tools_and_real_calls(self):
        tmp = Path(tempfile.mkdtemp())
        workspace = tmp / "workspace"
        workspace.mkdir()
        frame = _hybrid_frame(tmp / "officer.png", (135, 206, 235),
                              (70, 110, 160), (29, 53, 87))
        messages = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize",
             "params": {"protocolVersion": "2024-11-05",
                        "capabilities": {},
                        "clientInfo": {"name": "test", "version": "0"}}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "ping"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 4, "method": "tools/call",
             "params": {"name": "ingest_file",
                        "arguments": {"path": str(frame),
                                      "workspace_id": "officer"}}},
            {"jsonrpc": "2.0", "id": 5, "method": "tools/call",
             "params": {"name": "get_keyframes",
                        "arguments": {"workspace_id": "officer"}}},
            {"jsonrpc": "2.0", "id": 6, "method": "tools/call",
             "params": {"name": "list_workspaces", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 7, "method": "tools/call",
             "params": {"name": "no_such_tool", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 8, "method": "tools/call",
             "params": {"name": "get_workspace",
                        "arguments": {"workspace_id": "missing-ws"}}},
            {"jsonrpc": "2.0", "id": 9, "method": "bogus/method"},
        ]
        responses, stderr = self.run_mcp(messages, workspace)
        by_id = {r["id"]: r for r in responses}
        self.assertEqual(len(responses), 9)  # notification got no reply
        init = by_id[1]["result"]
        self.assertEqual(init["serverInfo"]["name"], "yt-style-cloner")
        self.assertIn("tools", init["capabilities"])
        self.assertEqual(by_id[2]["result"], {})
        tools = by_id[3]["result"]["tools"]
        names = [t["name"] for t in tools]
        for expected in ("ingest_youtube", "ingest_file", "list_workspaces",
                         "get_workspace", "get_keyframes", "get_spec",
                         "save_spec", "render_prompts", "get_sheet_manifest",
                         "save_panel", "stitch_sheets", "verify_record",
                         "verify_status", "build_report",
                         "export_workspace_zip"):
            self.assertIn(expected, names)
        for tool in tools:
            self.assertTrue(tool["description"])
            self.assertEqual(tool["inputSchema"]["type"], "object")
        ingest = json.loads(by_id[4]["result"]["content"][0]["text"])
        self.assertEqual(ingest["workspace_id"], "officer")
        self.assertTrue(ingest["keyframes"])
        content = by_id[5]["result"]["content"]
        images = [c for c in content if c["type"] == "image"]
        self.assertTrue(images, "get_keyframes must return image blocks")
        self.assertEqual(images[0]["mimeType"], "image/jpeg")
        self.assertGreater(len(images[0]["data"]), 100)
        listing = json.loads(by_id[6]["result"]["content"][0]["text"])
        self.assertIn("officer",
                      [w["video_id"] for w in listing["workspaces"]])
        self.assertEqual(by_id[7]["error"]["code"], -32602)   # unknown tool
        self.assertTrue(by_id[8]["result"]["isError"])        # bad workspace
        self.assertEqual(by_id[9]["error"]["code"], -32601)   # unknown method
        self.assertIn("[mcp]", stderr)  # logs on stderr, not stdout


if __name__ == "__main__":
    unittest.main()
