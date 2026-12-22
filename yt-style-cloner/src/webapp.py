"""Local web frontend + versioned JSON API (stdlib only, works offline).

Integration API: the same server is the sidecar Samuel's own
Creatorize-inspired app calls on localhost. Legacy /api/* routes keep
working for the bundled frontend; /api/v1/* is the documented contract
for external apps (see INTEGRATION.md and openapi.json). Muse the
personal agent has no embeddable API — what integrates is this local
service plus the user's own model access (env keys / Antigravity agent
/ Meta Model API from the app side).

    python main.py serve            # http://127.0.0.1:8765
    python app.py                   # same

Muse cannot connect directly into Samuel's Antigravity; this app plus
the .agents skill is the bridge: Samuel runs/tests it here or in
Antigravity, the Antigravity agent (or Muse, when Samuel sends a
video/link) fills the spec and generates panels between frontend steps.

Security: binds localhost by default, file serving is limited to a
workspace directory (path-traversal safe), uploads are size/type limited.
"""
from __future__ import annotations

import hmac
import io
import json
import mimetypes
import os
import re
import shutil
import sys
import threading
import traceback
import uuid
import zipfile
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PROJECT_ROOT, PipelineError, load_settings, load_stage,  # noqa: E402
                    read_json, slugify, workspace_for, write_json)
from config.schemas import SchemaError, validate_master_sheet  # noqa: E402
import youtube_input  # noqa: E402
from report import build_report  # noqa: E402
from sheet_set import record_verification  # noqa: E402

ingest_mod = load_stage("01_ingest.py")
analyze_mod = load_stage("02_analyze.py")
generate_mod = load_stage("03_generate_sheets.py")

FRONTEND_DIR = PROJECT_ROOT / "frontend"
MAX_JSON_BYTES = 2 * 1024 * 1024
MAX_UPLOAD_BYTES = 300 * 1024 * 1024       # video/image source upload
MAX_PANEL_BYTES = 25 * 1024 * 1024         # generated panel image
SOURCE_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v",
               ".png", ".jpg", ".jpeg", ".webp", ".bmp"}
PANEL_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
WORKSPACE_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,80}$")

JOBS: dict[str, dict] = {}
JOBS_LOCK = threading.Lock()

API_VERSION = "1"
APP_VERSION = "2.3.0"
# Optional bearer auth: set YT_CLONER_API_TOKEN in the environment to
# require `Authorization: Bearer <token>` on every /api/* route except
# health/openapi. Off by default for local development. The token is
# read per-request from the environment only — never from files.
API_TOKEN_ENV = "YT_CLONER_API_TOKEN"
# Extra allowed CORS origins (comma-separated exact origins). Localhost
# origins are always allowed so Electron/Tauri/web dev apps can call in.
CORS_ORIGINS_ENV = "YT_CLONER_CORS_ORIGINS"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def _env_present(*names: str) -> bool:
    """Presence only — key VALUES are never read into responses/logs."""
    return any(os.environ.get(name, "").strip() for name in names)


def capabilities() -> dict:
    """Health/version payload: tools + provider configuration (booleans)."""
    return {
        "ok": True,
        "app": "yt-style-cloner",
        "version": APP_VERSION,
        "api_version": API_VERSION,
        "auth_required": _env_present(API_TOKEN_ENV),
        "tools": {
            "ffmpeg": bool(shutil.which("ffmpeg")),
            "ffprobe": bool(shutil.which("ffprobe")),
            "yt_dlp": bool(shutil.which("yt-dlp")) or _module_present("yt_dlp"),
            "python": sys.version.split()[0],
        },
        "providers": {
            "manual_agent": {"configured": True, "kind": "vision+image",
                             "note": "Antigravity agent / your app's agent "
                                     "fills the spec and generates panels; "
                                     "no keys needed."},
            "gemini": {"configured": _env_present("GEMINI_API_KEY",
                                                  "GOOGLE_API_KEY"),
                       "kind": "vision", "env": "GEMINI_API_KEY"},
            "openai": {"configured": _env_present("OPENAI_API_KEY"),
                       "kind": "vision+image", "env": "OPENAI_API_KEY"},
            "comfyui": {"configured": _env_present("COMFYUI_URL"),
                        "kind": "image", "env": "COMFYUI_URL"},
            "meta_model": {"configured": _env_present("META_MODEL_API_KEY",
                                                      "META_API_KEY"),
                           "kind": "vision (external)",
                           "implemented": False,
                           "note": "Meta Model API (dev.meta.ai, Muse "
                                   "Wonder) is called from YOUR app as an "
                                   "analysis provider; this sidecar does "
                                   "not call it. Muse the personal agent "
                                   "has no embeddable API."},
        },
        "features": ["youtube_url", "channel_handle", "channel_name",
                     "upload", "keyframes", "location_clusters", "spec",
                     "prompts", "panels", "stitch", "verification",
                     "report", "zip"],
    }


def _module_present(name: str) -> bool:
    import importlib.util
    try:
        return importlib.util.find_spec(name) is not None
    except Exception:
        return False


def openapi_spec() -> dict:
    path = PROJECT_ROOT / "openapi.json"
    if path.exists():
        return read_json(path)
    return {"openapi": "3.0.3", "info": {"title": "yt-style-cloner",
                                        "version": APP_VERSION}, "paths": {}}



def workspace_root(settings: dict | None = None) -> Path:
    settings = settings or load_settings()
    rel = (settings.get("output") or {}).get("workspace_dir", "workspace")
    return (PROJECT_ROOT / rel).resolve()


def safe_workspace(video_id: str, settings: dict | None = None,
                   create: bool = False) -> Path:
    if not WORKSPACE_ID_RE.match(video_id or "") or video_id in (".", ".."):
        raise PipelineError(f"Invalid workspace id: {video_id!r}")
    if create:
        return workspace_for(video_id, settings)
    root = workspace_root(settings)
    base = (root / video_id).resolve()
    if root not in base.parents and base != root:
        raise PipelineError("Workspace path escapes the workspace root.")
    return base


def safe_join(base: Path, relative: str) -> Path:
    """Resolve relative inside base or raise (path-traversal safe)."""
    candidate = (base / unquote(relative)).resolve()
    base_resolved = base.resolve()
    if candidate != base_resolved and base_resolved not in candidate.parents:
        raise PipelineError(f"Path escapes workspace: {relative!r}")
    return candidate


def list_workspaces(settings: dict | None = None) -> list[dict]:
    root = workspace_root(settings)
    out = []
    if not root.exists():
        return out
    for child in sorted(root.iterdir()):
        if not child.is_dir() or child.name.startswith("_"):
            continue
        entry = {"video_id": child.name, "title": None, "channel": None,
                 "keyframes": 0, "clusters": 0, "has_spec": False,
                 "sheets": [], "verification": None}
        report_path = child / "02_metadata" / "ingest_report.json"
        if report_path.exists():
            try:
                report = read_json(report_path)
                entry.update(title=report.get("title"),
                             channel=report.get("channel"),
                             keyframes=len(report.get("keyframes", [])),
                             clusters=len(report.get("clusters", [])),
                             palette=report.get("dominant_hex_palette", []))
            except Exception:
                pass
        entry["has_spec"] = (child / "02_metadata" / "master_sheet.json").exists()
        manifest_path = child / "03_reference_sheets" / "sheet_manifest.json"
        if manifest_path.exists():
            try:
                entry["sheets"] = [s["sheet_id"] for s in
                                   read_json(manifest_path).get("sheets", [])]
            except Exception:
                pass
        log_path = child / "02_metadata" / "verification_log.json"
        if log_path.exists():
            try:
                entry["verification"] = read_json(log_path).get("summary")
            except Exception:
                pass
        out.append(entry)
    return out


def workspace_detail(video_id: str, settings: dict | None = None) -> dict:
    base = safe_workspace(video_id, settings)
    if not base.exists():
        raise PipelineError(f"Workspace not found: {video_id}")

    def load(rel):
        path = base / rel
        if not path.exists():
            return None
        try:
            return read_json(path)
        except Exception:
            return None

    def rel_files(pattern):
        return sorted(p.relative_to(base).as_posix()
                      for p in base.glob(pattern) if p.is_file())

    prompts = {}
    for path in sorted(base.glob("03_reference_sheets/prompts/**/*.txt")):
        prompts[path.relative_to(base).as_posix()] = path.read_text(
            encoding="utf-8", errors="replace")
    agent_task = base / "agent_task.md"
    return {
        "video_id": video_id,
        "ingest": load("02_metadata/ingest_report.json"),
        "spec": load("02_metadata/master_sheet.json"),
        "manifest": load("03_reference_sheets/sheet_manifest.json"),
        "verification": load("02_metadata/verification_log.json"),
        "keyframes": rel_files("01_raw_frames/keyframe_*.jpg"),
        "crops": rel_files("01_raw_frames/crops/*.jpg"),
        "sheets": rel_files("03_reference_sheets/*_sheet.png"),
        "panels": rel_files("03_reference_sheets/panels/**/*.png")
                  + rel_files("03_reference_sheets/panels/**/*.jpg"),
        "palette_swatches": ("03_reference_sheets/palette_swatches.png"
                             if (base / "03_reference_sheets"
                                 / "palette_swatches.png").exists() else None),
        "contact_sheet": ("03_reference_sheets/keyframe_contact_sheet.png"
                          if (base / "03_reference_sheets"
                              / "keyframe_contact_sheet.png").exists() else None),
        "prompts": prompts,
        "agent_task": agent_task.read_text(encoding="utf-8", errors="replace")
                      if agent_task.exists() else None,
        "report": "report.html" if (base / "report.html").exists() else None,
    }


def prepare(source: str, video_id: str | None = None, title=None,
            channel=None, log=print) -> dict:
    """Ingest -> template spec (kept if present) -> generate -> report."""
    log(f"Ingesting {source} ...")
    report = ingest_mod.ingest(source, video_id=video_id, title=title,
                               channel=channel)
    vid = report["video_id"]
    log(f"Scenes {report['scenes_detected']}, keyframes "
        f"{len(report['keyframes'])}, location clusters "
        f"{len(report.get('clusters', []))}, palette "
        f"{' '.join(report['dominant_hex_palette'])}")
    sheet_path = Path(report["workspace"]) / "02_metadata" / "master_sheet.json"
    if sheet_path.exists():
        result = analyze_mod.analyze(vid, "validate")
        log("Existing master_sheet.json kept.")
    else:
        result = analyze_mod.analyze(vid, "manual")
        log("Template master_sheet.json written — fill it in the editor "
            "or let the Antigravity agent / Muse fill it from keyframes.")
    if result.get("todo_fields"):
        log(f"TODO spec fields: {len(result['todo_fields'])}")
    generated = generate_mod.generate(vid, "none")
    log("Sheets: " + ", ".join(generated["sheets"]))
    summary = generated["verification_summary"]
    log(f"Verification: {summary['pass']} pass / {summary['fail']} fail / "
        f"{summary.get('not_exact', 0)} not-exact / {summary['pending']} "
        f"pending of {summary['total']} panels")
    log(f"Report: {generated['report']}")
    return {"video_id": vid, "ingest": report, "generate": {
        k: generated[k] for k in ("sheets", "verification_summary",
                                  "missing_panels", "report")}}


_STAGE_HINTS = (("Ingesting", "ingest"), ("Scenes ", "ingest"),
                ("Channel:", "resolve"), ("Selected:", "resolve"),
                ("master_sheet", "analyze"), ("TODO spec", "analyze"),
                ("Sheets:", "generate"), ("Verification:", "verify"),
                ("Report:", "report"), ("Done.", "done"))


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def start_job(kind: str, fn, workspace_id: str | None = None) -> str:
    """Job model for integrators: id, kind, status (running|done|error),
    stage, progress log lines, workspace_id once known, result, error."""
    job_id = uuid.uuid4().hex[:12]
    job = {"id": job_id, "kind": kind, "status": "running",
           "stage": "queued", "workspace_id": workspace_id,
           "video_id": workspace_id, "log": [], "result": None,
           "error": None, "created_at": _now_iso(),
           "updated_at": _now_iso()}
    with JOBS_LOCK:
        JOBS[job_id] = job

    def log(message):
        message = str(message)
        with JOBS_LOCK:
            job["log"].append(message)
            job["updated_at"] = _now_iso()
            for prefix, stage in _STAGE_HINTS:
                if message.startswith(prefix):
                    job["stage"] = stage
                    break

    def run():
        try:
            with JOBS_LOCK:
                job["stage"] = "running"
            job["result"] = fn(log)
            result = job["result"] or {}
            vid = result.get("video_id") or result.get("workspace_id")
            with JOBS_LOCK:
                if vid:
                    job["workspace_id"] = vid
                    job["video_id"] = vid
                job["status"] = "done"
                job["stage"] = "done"
                job["updated_at"] = _now_iso()
            log("Done.")
        except Exception as exc:  # surfaced to the UI, never swallowed
            with JOBS_LOCK:
                job["status"] = "error"
                job["stage"] = "error"
                job["error"] = str(exc)
                job["updated_at"] = _now_iso()
            log(f"ERROR: {exc}")
            traceback.print_exc()

    threading.Thread(target=run, daemon=True).start()
    return job_id


def workspace_zip_bytes(video_id: str, settings: dict | None = None) -> bytes:
    base = safe_workspace(video_id, settings)
    if not base.exists():
        raise PipelineError(f"Workspace not found: {video_id}")
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(base.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(base)
            if rel.parts[0] in ("00_source", "_candidates") or \
                    "__pycache__" in rel.parts:
                continue
            archive.write(path, f"{video_id}/{rel.as_posix()}")
    return buffer.getvalue()


class Handler(BaseHTTPRequestHandler):
    server_version = f"yt-style-cloner/{APP_VERSION}"
    _v1 = False

    # ------------------------------------------------------------ helpers
    def log_message(self, fmt, *args):  # keep terminal readable
        sys.stderr.write(f"[web] {fmt % args}\n")

    def _allowed_origin(self) -> str | None:
        origin = self.headers.get("Origin", "").strip()
        if not origin:
            return None
        extra = {o.strip() for o in
                 os.environ.get(CORS_ORIGINS_ENV, "").split(",") if o.strip()}
        if origin in extra:
            return origin
        host = urlparse(origin).hostname or ""
        return origin if host in LOCAL_HOSTS else None

    def _add_cors(self):
        origin = self._allowed_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods",
                             "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers",
                             "Authorization, Content-Type")
            self.send_header("Access-Control-Max-Age", "600")

    def do_OPTIONS(self):
        # CORS preflight never carries Authorization; answer before auth.
        self.send_response(204)
        self._add_cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _route(self, path: str) -> str | None:
        """Normalise /api/v1/* onto the /api/* handlers and enforce the
        optional bearer token. Returns the internal path, or None when
        an auth error has already been sent."""
        self._v1 = path == "/api/v1" or path.startswith("/api/v1/")
        if self._v1:
            path = "/api" + path[len("/api/v1"):]
        token = os.environ.get(API_TOKEN_ENV, "").strip()
        public = path in ("/api/health", "/api/version", "/api/openapi.json")
        if token and path.startswith("/api/") and not public:
            header = self.headers.get("Authorization", "")
            supplied = header[7:].strip() if header.startswith("Bearer ") else ""
            if not hmac.compare_digest(supplied, token):
                self.send_error_json(
                    "Missing or invalid bearer token. Set the same "
                    f"{API_TOKEN_ENV} value in your app and send it as "
                    "'Authorization: Bearer <token>'.",
                    401, code="unauthorized")
                return None
        return path

    def send_json(self, payload, status=200):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self._add_cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, message, status=400, code=None):
        if getattr(self, "_v1", False):
            # Documented v1 error shape: {"error": {"code", "message"}}
            code = code or {400: "bad_request", 401: "unauthorized",
                            403: "forbidden", 404: "not_found"}.get(
                                status, "internal_error")
            return self.send_json(
                {"error": {"code": code, "message": str(message)}},
                status=status)
        # Legacy shape the bundled frontend already handles.
        return self.send_json({"error": str(message)}, status=status)

    def read_body(self, limit: int) -> bytes:
        length = int(self.headers.get("Content-Length") or 0)
        if length > limit:
            raise PipelineError(
                f"Upload too large: {length} bytes (limit {limit}).")
        return self.rfile.read(length) if length else b""

    def read_json_body(self) -> dict:
        body = self.read_body(MAX_JSON_BYTES)
        if not body:
            return {}
        try:
            data = json.loads(body)
        except json.JSONDecodeError as exc:
            raise PipelineError(f"Invalid JSON body: {exc}")
        if not isinstance(data, dict):
            raise PipelineError("JSON body must be an object.")
        return data

    # --------------------------------------------------------------- GET
    def do_GET(self):
        parsed = urlparse(self.path)
        path, query = parsed.path, parse_qs(parsed.query)
        path = self._route(path)
        if path is None:
            return
        try:
            if path in ("/", "/index.html"):
                return self.serve_frontend("index.html", "text/html")
            if path.startswith("/static/"):
                name = Path(path).name
                ctype = mimetypes.guess_type(name)[0] or "text/plain"
                return self.serve_frontend(name, ctype)
            if path in ("/api/health", "/api/version"):
                if self._v1 or path == "/api/version":
                    return self.send_json(capabilities())
                return self.send_json({"ok": True, "app": "yt-style-cloner",
                                       "version": 2,
                                       "api_version": API_VERSION})
            if path == "/api/openapi.json":
                return self.send_json(openapi_spec())
            if path == "/api/workspaces":
                return self.send_json({"workspaces": list_workspaces()})
            if path.startswith("/api/jobs/"):
                job_id = path.rsplit("/", 1)[-1]
                with JOBS_LOCK:
                    job = JOBS.get(job_id)
                    snapshot = dict(job) if job else None
                if not snapshot:
                    return self.send_error_json("Job not found", 404)
                snapshot["log"] = list(snapshot.get("log", []))
                return self.send_json(snapshot)
            match = re.match(r"^/api/workspaces/([^/]+)$", path)
            if match:
                return self.send_json(workspace_detail(match.group(1)))
            match = re.match(r"^/api/workspaces/([^/]+)/spec$", path)
            if match:
                detail = workspace_detail(match.group(1))
                if detail["spec"] is None:
                    return self.send_error_json(
                        "No master_sheet.json yet — run a job first.", 404)
                return self.send_json({"video_id": match.group(1),
                                       "workspace_id": match.group(1),
                                       "spec": detail["spec"]})
            match = re.match(r"^/api/workspaces/([^/]+)/verification$", path)
            if match:
                detail = workspace_detail(match.group(1))
                return self.send_json({
                    "video_id": match.group(1),
                    "verification": detail["verification"]})
            match = re.match(r"^/api/workspaces/([^/]+)/report$", path)
            if match:
                video_id = match.group(1)
                safe_workspace(video_id)
                build_report(video_id)
                if (query.get("format") or [""])[0] == "json":
                    return self.send_json({
                        "video_id": video_id, "report": "report.html",
                        "url": f"/api/v1/workspaces/{video_id}/file"
                               "?path=report.html"})
                return self.serve_workspace_file(video_id, "report.html")
            match = re.match(r"^/api/workspaces/([^/]+)/file$", path)
            if match:
                return self.serve_workspace_file(
                    match.group(1), (query.get("path") or [""])[0])
            match = re.match(r"^/api/workspaces/([^/]+)/zip$", path)
            if match:
                data = workspace_zip_bytes(match.group(1))
                self.send_response(200)
                self._add_cors()
                self.send_header("Content-Type", "application/zip")
                self.send_header(
                    "Content-Disposition",
                    f'attachment; filename="{match.group(1)}.zip"')
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            return self.send_error_json(f"Not found: {path}", 404)
        except PipelineError as exc:
            status = 404 if "not found" in str(exc).lower() else 400
            return self.send_error_json(exc, status)
        except Exception as exc:
            traceback.print_exc()
            return self.send_error_json(exc, 500)

    def serve_frontend(self, name: str, content_type: str):
        path = FRONTEND_DIR / Path(name).name
        if not path.exists():
            return self.send_error_json(f"Frontend file missing: {name}", 404)
        body = path.read_bytes()
        self.send_response(200)
        self._add_cors()
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def serve_workspace_file(self, video_id: str, relative: str):
        if not relative:
            return self.send_error_json("Missing ?path=", 400)
        base = safe_workspace(video_id)
        try:
            path = safe_join(base, relative)
        except PipelineError as exc:
            return self.send_error_json(exc, 403)
        if not path.is_file():
            return self.send_error_json(f"File not found: {relative}", 404)
        body = path.read_bytes()
        ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        self.send_response(200)
        self._add_cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # -------------------------------------------------------------- POST
    def do_POST(self):
        parsed = urlparse(self.path)
        path, query = parsed.path, parse_qs(parsed.query)
        path = self._route(path)
        if path is None:
            return
        try:
            if path == "/api/youtube/resolve":
                data = self.read_json_body()
                resolved = youtube_input.resolve_input(
                    str(data.get("input", "")),
                    count=int(data.get("count") or 1),
                    tab=data.get("tab") or None)
                return self.send_json(resolved)

            if path in ("/api/run", "/api/jobs"):
                data = self.read_json_body()
                source_input = str(data.get("input") or data.get("source")
                                   or data.get("url") or "").strip()
                if not source_input:
                    raise PipelineError("Give a YouTube URL, channel "
                                        "@handle/name, or upload a file.")
                count = int(data.get("count") or 1)
                tab = data.get("tab") or None

                def job(log):
                    parsed_input = youtube_input.parse_youtube_input(source_input)
                    if parsed_input["kind"] == "video":
                        return prepare(parsed_input["url"], log=log)
                    resolved = youtube_input.resolve_input(
                        source_input, count=count, tab=tab)
                    channel = resolved.get("channel") or {}
                    if channel.get("channel"):
                        log(f"Channel: {channel['channel']} "
                            f"({channel.get('channel_url')})")
                    for cand in (channel.get("candidates") or [])[:5]:
                        log(f"  candidate: {cand.get('channel')} "
                            f"{cand.get('handle') or ''}")
                    results = []
                    for video in resolved["videos"]:
                        log(f"Selected: {video.get('title') or video['video_id']} "
                            f"{video['url']}")
                        results.append(prepare(
                            video["url"], video_id=video["video_id"],
                            title=video.get("title"),
                            channel=channel.get("channel"), log=log))
                    return {"videos": results,
                            "video_id": results[-1]["video_id"] if results else None}

                job_id = start_job("youtube", job)
                status = 202 if path == "/api/jobs" else 200
                return self.send_json(
                    {"job_id": job_id, "id": job_id, "status": "running",
                     "poll": f"/api/v1/jobs/{job_id}"}, status=status)

            if path in ("/api/upload", "/api/jobs/upload"):
                name = Path((query.get("name") or ["upload.mp4"])[0]).name
                ext = Path(name).suffix.lower()
                if ext not in SOURCE_EXTS:
                    raise PipelineError(
                        f"Unsupported file type {ext!r}. Upload a video "
                        f"({', '.join(sorted(SOURCE_EXTS))}).")
                body = self.read_body(MAX_UPLOAD_BYTES)
                if not body:
                    raise PipelineError("Empty upload.")
                uploads = workspace_root() / "_uploads"
                uploads.mkdir(parents=True, exist_ok=True)
                dest = uploads / f"{uuid.uuid4().hex[:8]}_{slugify(Path(name).stem)}{ext}"
                dest.write_bytes(body)
                video_id = slugify(Path(name).stem)

                def job(log):
                    return prepare(str(dest), video_id=video_id, log=log)

                job_id = start_job("upload", job, workspace_id=video_id)
                status = 202 if path == "/api/jobs/upload" else 200
                return self.send_json(
                    {"job_id": job_id, "id": job_id, "status": "running",
                     "video_id": video_id, "workspace_id": video_id,
                     "poll": f"/api/v1/jobs/{job_id}"}, status=status)

            match = re.match(r"^/api/workspaces/([^/]+)/spec$", path)
            if match:
                video_id = match.group(1)
                data = self.read_json_body()
                spec = data.get("spec", data)
                sheet = validate_master_sheet(spec)  # SchemaError -> 400
                base = safe_workspace(video_id, create=True)
                write_json(base / "02_metadata" / "master_sheet.json",
                           sheet.to_dict())
                generated = generate_mod.generate(video_id, "none")
                return self.send_json({
                    "ok": True, "hybrid": sheet.is_hybrid,
                    "sheets": generated["sheets"],
                    "verification": generated["verification_summary"]})

            match = re.match(
                r"^/api/workspaces/([^/]+)/(generate|stitch)$", path)
            if match:
                data = self.read_json_body()
                provider = str(data.get("provider") or "none")
                if provider not in ("none", "openai", "comfyui"):
                    raise PipelineError(
                        "provider must be none|openai|comfyui "
                        "(none = prompts + stitch panels you supply).")
                generated = generate_mod.generate(match.group(1), provider)
                return self.send_json({
                    "ok": True, "sheets": generated["sheets"],
                    "images": generated["images"],
                    "missing_panels": generated["missing_panels"],
                    "verification": generated["verification_summary"]})

            match = re.match(r"^/api/workspaces/([^/]+)/analyze$", path)
            if match:
                data = self.read_json_body()
                provider = str(data.get("provider") or "manual")
                if provider not in ("manual", "validate", "gemini", "openai"):
                    raise PipelineError(
                        "provider must be manual|validate|gemini|openai.")
                result = analyze_mod.analyze(
                    match.group(1), provider,
                    force=bool(data.get("force")))
                return self.send_json({
                    "ok": True, "video_id": match.group(1),
                    "hybrid": result.get("hybrid"),
                    "todo_fields": result.get("todo_fields", []),
                    "spec": result.get("sheet")})

            match = re.match(
                r"^/api/workspaces/([^/]+)/panels/([^/]+)/([^/]+)$", path)
            if match:
                video_id, sheet_id, panel_id = match.groups()
                if not re.match(r"^[A-Za-z0-9._-]+$", sheet_id) or \
                        not re.match(r"^[A-Za-z0-9._-]+$", panel_id):
                    raise PipelineError("Invalid sheet/panel id.")
                name = Path((query.get("name") or ["panel.png"])[0]).name
                ext = Path(name).suffix.lower()
                if ext not in PANEL_EXTS:
                    raise PipelineError(
                        f"Panel must be an image ({', '.join(sorted(PANEL_EXTS))}).")
                body = self.read_body(MAX_PANEL_BYTES)
                if not body:
                    raise PipelineError("Empty panel upload.")
                base = safe_workspace(video_id, create=True)
                dest = safe_join(
                    base, f"03_reference_sheets/panels/{sheet_id}/{panel_id}{ext}")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(body)
                generated = generate_mod.generate(video_id, "none")
                return self.send_json({
                    "ok": True,
                    "panel": dest.relative_to(base).as_posix(),
                    "images": generated["images"],
                    "missing_panels": generated["missing_panels"]})

            match = re.match(r"^/api/workspaces/([^/]+)/verify$", path)
            if match:
                video_id = match.group(1)
                data = self.read_json_body()
                base = safe_workspace(video_id)
                log = record_verification(
                    base, str(data.get("sheet", "")), str(data.get("panel", "")),
                    str(data.get("status", "")),
                    correction_note=str(data.get("correction") or ""),
                    candidate=data.get("candidate"),
                    checks=data.get("checks") or None,
                    scores=data.get("scores") or None)
                build_report(video_id)
                return self.send_json({"ok": True, "summary": log["summary"],
                                       "panels": log["panels"]})

            return self.send_error_json(f"Not found: {path}", 404)
        except SchemaError as exc:
            return self.send_error_json(exc, 400, code="validation_error")
        except PipelineError as exc:
            status = 404 if "not found" in str(exc).lower() else 400
            return self.send_error_json(exc, status)
        except Exception as exc:
            traceback.print_exc()
            return self.send_error_json(exc, 500)


def make_server(host: str = "127.0.0.1", port: int = 8765) -> ThreadingHTTPServer:
    return ThreadingHTTPServer((host, port), Handler)


def serve(host: str = "127.0.0.1", port: int = 8765) -> int:
    server = make_server(host, port)
    print(f"yt-style-cloner frontend: http://{host}:{port}")
    print(f"Integration API: http://{host}:{port}/api/v1/health "
          f"(OpenAPI: /api/v1/openapi.json, guide: INTEGRATION.md)")
    print("Bearer auth: " + ("ON (YT_CLONER_API_TOKEN set)"
                             if _env_present(API_TOKEN_ENV)
                             else "off (local dev)"))
    print("Paste a YouTube link/channel or upload a video. Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    return 0
