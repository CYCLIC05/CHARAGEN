"""yt_cloner_client.py — stdlib-only Python client for the local
integration API (secondary path; MCP is primary and free — see
../../INTEGRATION.md). No dependencies beyond the standard library.
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request


class YtClonerError(RuntimeError):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


class YtClonerClient:
    def __init__(self, base_url: str = "http://127.0.0.1:8765",
                 token: str | None = None, opener=None):
        self.base_url = base_url.rstrip("/")
        # Token only if the sidecar runs with YT_CLONER_API_TOKEN set.
        # Read from your app's environment — never hard-code it.
        self.token = token if token is not None else os.environ.get(
            "YT_CLONER_API_TOKEN") or None
        self._opener = opener or urllib.request.urlopen

    def _request(self, method: str, path: str, body=None,
                 raw: bytes | None = None):
        headers = {}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        data = raw
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode()
        request = urllib.request.Request(
            f"{self.base_url}/api/v1{path}", data=data,
            headers=headers, method=method)
        try:
            with self._opener(request) as response:
                payload = response.read()
        except urllib.error.HTTPError as exc:
            payload = exc.read()
            code, message = "http_error", f"HTTP {exc.code}"
            try:
                error = json.loads(payload).get("error", {})
                if isinstance(error, dict):
                    code = error.get("code", code)
                    message = error.get("message", message)
                elif isinstance(error, str):
                    message = error
            except Exception:
                pass
            raise YtClonerError(exc.code, code, message) from exc
        return json.loads(payload) if payload else {}

    # ------------------------------------------------------------- flow
    def health(self):
        return self._request("GET", "/health")

    def resolve_youtube(self, input: str, count: int = 1, tab=None):
        return self._request("POST", "/youtube/resolve",
                             {"input": input, "count": count, "tab": tab})

    def create_job_from_youtube(self, input: str, count: int = 1,
                                tab=None):
        return self._request("POST", "/jobs",
                             {"input": input, "count": count, "tab": tab})

    def create_job_from_upload(self, name: str, data: bytes):
        query = urllib.parse.urlencode({"name": name})
        return self._request("POST", f"/jobs/upload?{query}", raw=data)

    def get_job(self, job_id: str):
        return self._request(
            "GET", f"/jobs/{urllib.parse.quote(job_id, safe='')}")

    def wait_for_job(self, job_id: str, interval_s: float = 1.0,
                     timeout_s: float = 1800, on_log=None):
        deadline = time.time() + timeout_s
        seen = 0
        while True:
            job = self.get_job(job_id)
            if on_log and len(job.get("log", [])) > seen:
                on_log(job["log"][seen:], job)
                seen = len(job["log"])
            if job["status"] == "done":
                return job
            if job["status"] == "error":
                raise YtClonerError(500, "job_failed",
                                    job.get("error") or "Job failed")
            if time.time() > deadline:
                raise YtClonerError(408, "job_timeout",
                                    f"Job {job_id} timed out")
            time.sleep(interval_s)

    def list_workspaces(self):
        return self._request("GET", "/workspaces")

    def get_workspace(self, workspace_id: str):
        return self._request(
            "GET", f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}")

    def get_spec(self, workspace_id: str):
        return self._request(
            "GET",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}/spec")

    def save_spec(self, workspace_id: str, spec: dict):
        return self._request(
            "POST",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}/spec",
            {"spec": spec})

    def analyze(self, workspace_id: str, provider: str = "manual",
                force: bool = False):
        return self._request(
            "POST",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}/analyze",
            {"provider": provider, "force": force})

    def generate(self, workspace_id: str, provider: str = "none"):
        return self._request(
            "POST",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}/generate",
            {"provider": provider})

    def stitch(self, workspace_id: str):
        return self._request(
            "POST",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}/stitch",
            {})

    def upload_panel(self, workspace_id: str, sheet_id: str,
                     panel_id: str, name: str, data: bytes):
        query = urllib.parse.urlencode({"name": name})
        return self._request(
            "POST",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}"
            f"/panels/{urllib.parse.quote(sheet_id, safe='')}"
            f"/{urllib.parse.quote(panel_id, safe='')}?{query}",
            raw=data)

    def verify(self, workspace_id: str, sheet: str, panel: str,
               status: str, scores: dict | None = None,
               correction: str | None = None):
        return self._request(
            "POST",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}/verify",
            {"sheet": sheet, "panel": panel, "status": status,
             "scores": scores, "correction": correction})

    def get_verification(self, workspace_id: str):
        return self._request(
            "GET",
            f"/workspaces/{urllib.parse.quote(workspace_id, safe='')}"
            "/verification")

    def file_url(self, workspace_id: str, relative_path: str) -> str:
        query = urllib.parse.urlencode({"path": relative_path})
        return (f"{self.base_url}/api/v1/workspaces/"
                f"{urllib.parse.quote(workspace_id, safe='')}/file?{query}")

    def zip_url(self, workspace_id: str) -> str:
        return (f"{self.base_url}/api/v1/workspaces/"
                f"{urllib.parse.quote(workspace_id, safe='')}/zip")

    def download_zip(self, workspace_id: str) -> bytes:
        headers = {}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        request = urllib.request.Request(self.zip_url(workspace_id),
                                         headers=headers)
        with self._opener(request) as response:
            return response.read()


if __name__ == "__main__":
    # Usage — the full flow your app drives:
    client = YtClonerClient()
    print(client.health())
    created = client.create_job_from_youtube("https://youtube.com/shorts/…")
    job = client.wait_for_job(created["job_id"],
                              on_log=lambda lines, j: print(*lines, sep="\n"))
    workspace = client.get_workspace(job["workspace_id"])
    print("keyframes:", workspace["keyframes"])
    # Your vision model fills workspace["spec"]; your image model (or
    # the user) produces panels from workspace["prompts"]:
    # client.save_spec(job["workspace_id"], filled_spec)
    # client.upload_panel(job["workspace_id"], "character_the-officer",
    #                     "hero", "hero.png", panel_bytes)
    # client.verify(job["workspace_id"], "character_the-officer", "hero",
    #               "pass", {"face_features": 5, "proportions": 5,
    #                        "outfit": 5, "palette": 4,
    #                        "line_shading": 5, "medium": 5})
    # zip_bytes = client.download_zip(job["workspace_id"])
