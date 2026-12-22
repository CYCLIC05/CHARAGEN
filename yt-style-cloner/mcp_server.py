#!/usr/bin/env python3
"""MCP server for yt-style-cloner — the PRIMARY, zero-cost integration.

    python mcp_server.py        # stdio transport
    python main.py mcp          # same

Model Context Protocol over stdio, Python stdlib only (no mcp SDK to
install, nothing paid, no API keys). An MCP host agent — Antigravity
free tier, Claude Code, Cursor, any MCP client — calls these tools to
run the algorithm locally (yt-dlp/ffmpeg/Pillow), while the HOST agent
does the seeing and image generation itself. That is the whole point:
Samuel works with free tools, so the default path costs nothing.

Protocol: newline-delimited JSON-RPC 2.0 on stdin/stdout.
initialize, notifications/initialized, ping, tools/list, tools/call.
Logs go to stderr ONLY — stdout is the protocol channel.

Exact reproduction is for videos Samuel owns or has permission to use.
"""
from __future__ import annotations

import base64
import io
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from common import PipelineError, load_stage, read_json, write_json  # noqa: E402
from config.schemas import (EXACTNESS_RULE, FACE_FEATURES_RULE,  # noqa: E402
                            SchemaError, validate_master_sheet)
import asset_library  # noqa: E402
import generation_handoff  # noqa: E402
import shot_planner  # noqa: E402
import webapp  # noqa: E402  (reuse prepare/detail/zip helpers)
import youtube_input  # noqa: E402
from report import build_report  # noqa: E402
from sheet_set import record_verification  # noqa: E402

generate_mod = load_stage("03_generate_sheets.py")

SERVER_NAME = "yt-style-cloner"
SERVER_VERSION = webapp.APP_VERSION
DEFAULT_PROTOCOL = "2024-11-05"
MAX_KEYFRAME_IMAGES = 6

EXACT = (f"TOP RULE: {EXACTNESS_RULE} Face rule: {FACE_FEATURES_RULE}.")


def log(*args):
    print("[mcp]", *args, file=sys.stderr, flush=True)


# ------------------------------------------------------------------- tools

def _summary_from_prepare(result: dict) -> dict:
    ingest = result.get("ingest") or {}
    return {
        "workspace_id": result.get("video_id"),
        "title": ingest.get("title"),
        "channel": ingest.get("channel"),
        "scenes_detected": ingest.get("scenes_detected"),
        "keyframes": [Path(k["keyframe"]).name
                      for k in ingest.get("keyframes", [])],
        "clusters": [{"label": c["label"],
                      "keyframes": [Path(k).name for k in c["keyframes"]],
                      "palette": c.get("palette", [])}
                     for c in ingest.get("clusters", [])],
        "palette": ingest.get("dominant_hex_palette", []),
        "sheets": (result.get("generate") or {}).get("sheets", []),
        "next_step": ("Call get_keyframes to SEE the frames, identify "
                      "characters/environments/props/logo, then save_spec "
                      "with the filled master_sheet.json. " + EXACT),
    }


def tool_ingest_youtube(args: dict) -> dict:
    source = str(args.get("input") or args.get("url") or "").strip()
    if not source:
        raise PipelineError("input is required: YouTube video URL, "
                            "channel @handle, or channel name.")
    count = int(args.get("count") or 1)
    tab = args.get("tab") or None
    parsed = youtube_input.parse_youtube_input(source)
    if parsed["kind"] == "video":
        return _summary_from_prepare(
            webapp.prepare(parsed["url"], log=log))
    resolved = youtube_input.resolve_input(source, count=count, tab=tab)
    channel = resolved.get("channel") or {}
    results = []
    for video in resolved["videos"]:
        results.append(_summary_from_prepare(webapp.prepare(
            video["url"], video_id=video["video_id"],
            title=video.get("title"), channel=channel.get("channel"),
            log=log)))
    return {"channel": channel.get("channel"),
            "candidates": channel.get("candidates", [])[:5],
            "workspaces": results,
            "workspace_id": results[-1]["workspace_id"] if results else None}


def tool_ingest_file(args: dict) -> dict:
    path = str(args.get("path") or "").strip()
    if not path:
        raise PipelineError("path is required: local video/image/frame folder.")
    if not Path(path).exists():
        raise PipelineError(f"File not found: {path}")
    return _summary_from_prepare(webapp.prepare(
        path, video_id=args.get("workspace_id") or args.get("video_id"),
        log=log))


def tool_list_workspaces(args: dict) -> dict:
    return {"workspaces": webapp.list_workspaces()}


def _detail(workspace_id: str, include_prompts: bool = True) -> dict:
    detail = webapp.workspace_detail(workspace_id)
    # Manifest panels duplicate prompt text; drop it there to save tokens.
    manifest = detail.get("manifest")
    if manifest:
        for sheet in manifest.get("sheets", []):
            for panel in sheet.get("panels", []):
                panel.pop("prompt", None)
            sheet.pop("full_sheet_prompt", None)
    if not include_prompts:
        detail["prompts"] = {}
    detail["workspace_id"] = workspace_id
    return detail


def tool_get_workspace(args: dict) -> dict:
    return _detail(_require_id(args),
                   include_prompts=bool(args.get("include_prompts", True)))


def _require_id(args: dict) -> str:
    workspace_id = str(args.get("workspace_id") or args.get("video_id")
                       or "").strip()
    if not workspace_id:
        raise PipelineError("workspace_id is required.")
    return workspace_id


def tool_get_keyframes(args: dict) -> list[dict]:
    """Text summary + MCP image content blocks (base64 JPEG, downscaled),
    so the host agent can actually SEE the frames. Bounded count."""
    workspace_id = _require_id(args)
    detail = _detail(workspace_id, include_prompts=False)
    base = webapp.safe_workspace(workspace_id)
    names = args.get("keyframes") or detail["keyframes"]
    max_images = max(0, min(int(args.get("max_images")
                                or MAX_KEYFRAME_IMAGES), 12))
    from PIL import Image
    content = [{"type": "text", "text": json.dumps({
        "workspace_id": workspace_id,
        "keyframes": detail["keyframes"],
        "clusters": (detail.get("ingest") or {}).get("clusters", []),
        "palette": (detail.get("ingest") or {}).get(
            "dominant_hex_palette", []),
        "contact_sheet": detail.get("contact_sheet"),
        "note": ("Images below are the first "
                 f"{min(len(names), max_images)} keyframes, downscaled. "
                 "Identify every recurring character, environment, prop "
                 "and logo. " + EXACT),
    }, indent=2)}]
    for rel in names[:max_images]:
        path = webapp.safe_join(base, rel)
        if not path.is_file():
            continue
        img = Image.open(path).convert("RGB")
        img.thumbnail((512, 512))
        buffer = io.BytesIO()
        img.save(buffer, format="JPEG", quality=82)
        content.append({"type": "image",
                        "data": base64.b64encode(buffer.getvalue()).decode(),
                        "mimeType": "image/jpeg"})
    return content


def tool_get_spec(args: dict) -> dict:
    workspace_id = _require_id(args)
    detail = _detail(workspace_id, include_prompts=False)
    if detail["spec"] is None:
        raise PipelineError("No master_sheet.json yet — ingest first.")
    return {"workspace_id": workspace_id, "spec": detail["spec"]}


def _has_todo(spec) -> bool:
    return "TODO" in json.dumps(spec or {})


def tool_save_spec(args: dict) -> dict:
    workspace_id = _require_id(args)
    spec = args.get("spec")
    if not isinstance(spec, dict):
        raise PipelineError("spec object is required (the filled "
                            "master_sheet.json).")
    sheet = validate_master_sheet(spec)  # SchemaError -> tool error
    base = webapp.safe_workspace(workspace_id, create=True)
    path = base / "02_metadata" / "master_sheet.json"
    if path.exists() and not args.get("force"):
        existing = read_json(path)
        # Never silently overwrite a hand/agent-filled spec. Filling a
        # TODO template is fine; replacing real content needs force=true.
        if not _has_todo(existing) and existing != sheet.to_dict():
            raise PipelineError(
                "master_sheet.json already contains a filled spec and "
                "differs from what you sent. Refusing to overwrite hand "
                "edits silently — re-send with force=true if replacing "
                "it is intended.")
    write_json(path, sheet.to_dict())
    generated = generate_mod.generate(workspace_id, "none")
    return {"ok": True, "workspace_id": workspace_id,
            "hybrid": sheet.is_hybrid, "sheets": generated["sheets"],
            "missing_panels": generated["missing_panels"],
            "verification": generated["verification_summary"],
            "next_step": ("Call render_prompts / get_sheet_manifest, "
                          "generate the HERO panel first, verify it, lock "
                          "it as identity anchor, then the rest. " + EXACT)}


def tool_render_prompts(args: dict) -> dict:
    workspace_id = _require_id(args)
    generated = generate_mod.generate(workspace_id, "none")
    detail = _detail(workspace_id, include_prompts=True)
    return {"workspace_id": workspace_id, "sheets": generated["sheets"],
            "missing_panels": generated["missing_panels"],
            "prompts": detail["prompts"],
            "exactness_rule": EXACTNESS_RULE,
            "face_features_rule": FACE_FEATURES_RULE}


def tool_get_sheet_manifest(args: dict) -> dict:
    workspace_id = _require_id(args)
    detail = _detail(workspace_id, include_prompts=False)
    if not detail["manifest"]:
        raise PipelineError("No sheet manifest yet — save_spec first.")
    return {"workspace_id": workspace_id, "manifest": detail["manifest"]}


def tool_save_panel(args: dict) -> dict:
    workspace_id = _require_id(args)
    sheet_id = str(args.get("sheet_id") or "")
    panel_id = str(args.get("panel_id") or "")
    data: bytes | None = None
    if args.get("image_base64"):
        raw = str(args["image_base64"]).strip()
        if raw.startswith("data:"):
            raw = raw.split(",", 1)[-1]
        try:
            data = base64.b64decode(raw, validate=True)
        except Exception as exc:
            raise PipelineError(f"image_base64 is not valid base64: {exc}")
    elif args.get("source_path"):
        source = Path(str(args["source_path"]))
        if not source.is_file():
            raise PipelineError(f"source_path not found: {source}")
        data = source.read_bytes()
    if not data:
        raise PipelineError("Give image_base64 or source_path for the panel.")
    base = webapp.safe_workspace(workspace_id, create=True)
    saved = generation_handoff.save_panel_bytes(
        base, sheet_id, panel_id, data)
    result = {"ok": True, "workspace_id": workspace_id, "panel": saved}
    if args.get("auto_stitch", True):
        generated = generate_mod.generate(workspace_id, "none")
        result["images"] = generated["images"]
        result["missing_panels"] = generated["missing_panels"]
    result["next_step"] = ("Compare this panel side-by-side with its "
                           "source keyframe and record verify_record. "
                           + EXACT)
    return result


def tool_export_generation_pack(args: dict) -> dict:
    """Muse generation handoff, step 1: lean zip Samuel uploads to
    Muse in chat (his OpenCode/Copilot breaks frames but cannot
    generate images; Muse generates sheets/environments/objects/
    lighting variants)."""
    return generation_handoff.export_generation_pack(
        _require_id(args), dest_path=args.get("dest_path"),
        max_keyframes=int(args.get("max_keyframes") or 24))


def tool_import_generated_panels(args: dict) -> dict:
    """Muse generation handoff, step 4: import Muse's return zip/
    folder, validate exact panel filenames, stitch, report missing/
    extra/renamed, land panels pending-review (never auto-pass)."""
    source = (args.get("zip_path") or args.get("path")
              or args.get("folder") or args.get("source_path"))
    if not source:
        raise PipelineError("zip_path is required: Muse's "
                            "*-generated-panels.zip (or its folder).")
    return generation_handoff.import_generated_panels(
        _require_id(args), source)


def tool_stitch_sheets(args: dict) -> dict:
    workspace_id = _require_id(args)
    generated = generate_mod.generate(workspace_id, "none")
    return {"ok": True, "workspace_id": workspace_id,
            "sheets": generated["sheets"], "images": generated["images"],
            "missing_panels": generated["missing_panels"],
            "verification": generated["verification_summary"]}


def tool_verify_record(args: dict) -> dict:
    workspace_id = _require_id(args)
    base = webapp.safe_workspace(workspace_id)
    log_data = record_verification(
        base, str(args.get("sheet_id") or args.get("sheet") or ""),
        str(args.get("panel_id") or args.get("panel") or ""),
        str(args.get("status") or ""),
        correction_note=str(args.get("correction") or ""),
        checks=args.get("checks") or None,
        scores=args.get("scores") or None)
    build_report(workspace_id)
    return {"ok": True, "workspace_id": workspace_id,
            "summary": log_data["summary"], "panels": log_data["panels"]}


def tool_verify_status(args: dict) -> dict:
    workspace_id = _require_id(args)
    detail = _detail(workspace_id, include_prompts=False)
    verification = detail["verification"] or {}
    return {"workspace_id": workspace_id,
            "summary": verification.get("summary"),
            "panels": verification.get("panels", [])}


def tool_build_report(args: dict) -> dict:
    workspace_id = _require_id(args)
    path = build_report(workspace_id)
    return {"ok": True, "workspace_id": workspace_id,
            "report_path": str(path),
            "report_relative": "report.html"}


def tool_export_workspace_zip(args: dict) -> dict:
    workspace_id = _require_id(args)
    data = webapp.workspace_zip_bytes(workspace_id)
    if args.get("dest_path"):
        dest = Path(str(args["dest_path"]))
    else:
        dest = webapp.workspace_root() / "_exports" / f"{workspace_id}.zip"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return {"ok": True, "workspace_id": workspace_id,
            "zip_path": str(dest), "bytes": len(data)}


# ------------------------------------------------- asset library + rigs
# Final phase: sheets -> verify -> register assets -> rigs -> library ->
# animation picks from the library (plan_shot), never regenerating
# identity. Same library folder whichever host agent (Antigravity
# native agent for vision/image generation, OpenCode for coding/rigging)
# touches it, so assets stay consistent.

def _library_dir(args):
    return args.get("library_dir") or None


def tool_build_asset_library(args: dict) -> dict:
    workspace_id = _require_id(args)
    result = asset_library.build_library(
        workspace_id, library_dir=_library_dir(args),
        make_rigs=bool(args.get("make_rigs", True)))
    result["next_step"] = (
        "Library built with rig2d/rig3d packages. Generate missing rig "
        "parts from rig2d/prompts (transparent PNG, exact style, face "
        "features locked) and save_asset_part them; then plan_shot picks "
        "verified assets for animation. " + EXACT)
    return result


def tool_list_assets(args: dict) -> dict:
    return asset_library.list_assets(library_dir=_library_dir(args),
                                     asset_type=args.get("type"))


def tool_search_assets(args: dict) -> dict:
    return asset_library.search_assets(
        args.get("query") or "", library_dir=_library_dir(args),
        asset_type=args.get("type"), tag=args.get("tag"),
        medium=args.get("medium"))


def tool_get_asset(args: dict) -> dict:
    ref = str(args.get("asset") or args.get("asset_id") or "")
    if not ref:
        raise PipelineError("asset (asset_id or name) is required.")
    return asset_library.get_asset(ref, library_dir=_library_dir(args))


def tool_make_rig2d(args: dict) -> dict:
    ref = str(args.get("asset") or args.get("asset_id") or "")
    if not ref:
        raise PipelineError("asset (character asset_id or name) is required.")
    return asset_library.make_rig(ref, "rig2d",
                                  library_dir=_library_dir(args))


def tool_make_rig3d(args: dict) -> dict:
    ref = str(args.get("asset") or args.get("asset_id") or "")
    if not ref:
        raise PipelineError("asset (character asset_id or name) is required.")
    return asset_library.make_rig(ref, "rig3d",
                                  library_dir=_library_dir(args))


def tool_save_asset_part(args: dict) -> dict:
    ref = str(args.get("asset") or args.get("asset_id") or "")
    slot = str(args.get("slot") or "")
    if not ref or not slot:
        raise PipelineError("asset and slot are required (slot names are "
                            "in rig2d/rig.json, environment.json, prop.json).")
    data = None
    if args.get("image_base64"):
        raw = str(args["image_base64"]).strip()
        if raw.startswith("data:"):
            raw = raw.split(",", 1)[-1]
        try:
            data = base64.b64decode(raw, validate=True)
        except Exception as exc:
            raise PipelineError(f"image_base64 is not valid base64: {exc}")
    return asset_library.save_asset_part(
        ref, slot, data=data, source_path=args.get("source_path"),
        library_dir=_library_dir(args))


def tool_plan_shot(args: dict) -> dict:
    shot = args.get("shot")
    if not isinstance(shot, dict):
        shot = {k: args[k] for k in
                ("shot_id", "action", "camera", "characters",
                 "environment", "props", "lighting") if k in args}
    return shot_planner.plan_shot(
        shot, library_dir=_library_dir(args),
        allow_unverified=bool(args.get("allow_unverified", False)))


def tool_export_asset_pack(args: dict) -> dict:
    dest = args.get("dest_path") or str(
        asset_library.library_root(_library_dir(args)).parent
        / "asset_pack.zip")
    return asset_library.export_pack(dest, refs=args.get("assets"),
                                     library_dir=_library_dir(args))


def tool_import_asset_pack(args: dict) -> dict:
    if not args.get("zip_path"):
        raise PipelineError("zip_path is required.")
    return asset_library.import_pack(args["zip_path"],
                                     library_dir=_library_dir(args))


def _schema(properties: dict, required: list[str] | None = None) -> dict:
    return {"type": "object", "properties": properties,
            "required": required or [], "additionalProperties": False}


_STR = {"type": "string"}
_WS = {"workspace_id": {**_STR, "description": "Workspace/video id from ingest"}}
TOOLS = [
    {"name": "ingest_youtube",
     "description": ("Download a YouTube video (URL, channel @handle, or "
                     "channel name; latest video for a channel) with free "
                     "yt-dlp, extract sharpest keyframes per scene, "
                     "cluster by recurring location, extract palette, and "
                     "write the template spec + prompts. Returns "
                     "workspace_id. Then call get_keyframes and SEE them. "
                     "If YouTube bot-checks yt-dlp ('sign in to confirm "
                     "you're not a bot') it auto-retries with alternative "
                     "player clients, then with cookies if "
                     "YT_CLONER_COOKIES_FROM_BROWSER is set in the MCP "
                     "environment; the error explains the fix — relay it "
                     "to Samuel, never ask him for cookie values. "
                     + EXACT),
     "inputSchema": _schema({
         "input": {**_STR, "description": "Video URL, channel URL/@handle, or channel name"},
         "count": {"type": "integer", "default": 1},
         "tab": {"type": "string", "enum": ["videos", "shorts", "streams"]}},
         ["input"]),
     "handler": tool_ingest_youtube},
    {"name": "ingest_file",
     "description": ("Ingest a local video/image/frame folder (free, "
                     "ffmpeg): keyframes, clusters, palette, template "
                     "spec + prompts. Returns workspace_id."),
     "inputSchema": _schema({
         "path": {**_STR, "description": "Local file or folder path"},
         "workspace_id": _STR}, ["path"]),
     "handler": tool_ingest_file},
    {"name": "list_workspaces",
     "description": "List existing workspaces with keyframe/sheet counts.",
     "inputSchema": _schema({}), "handler": tool_list_workspaces},
    {"name": "get_workspace",
     "description": ("Full workspace detail: ingest/clusters/palette, "
                     "spec, sheet manifest, prompts, keyframes, sheets, "
                     "panels, verification, agent_task."),
     "inputSchema": _schema({**_WS,
                             "include_prompts": {"type": "boolean",
                                                 "default": True}},
                            ["workspace_id"]),
     "handler": tool_get_workspace},
    {"name": "get_keyframes",
     "description": ("SEE the source: returns keyframe metadata plus MCP "
                     "image content blocks (base64 JPEG, downscaled, "
                     f"max {MAX_KEYFRAME_IMAGES} by default) and the "
                     "contact-sheet path. Identify every recurring "
                     "character/environment/prop/logo from these. " + EXACT),
     "inputSchema": _schema({**_WS,
                             "keyframes": {"type": "array",
                                           "items": _STR},
                             "max_images": {"type": "integer",
                                            "default": MAX_KEYFRAME_IMAGES}},
                            ["workspace_id"]),
     "handler": tool_get_keyframes},
    {"name": "get_spec",
     "description": "Get the current master_sheet.json spec.",
     "inputSchema": _schema(_WS, ["workspace_id"]),
     "handler": tool_get_spec},
    {"name": "save_spec",
     "description": ("Save the filled master_sheet.json you wrote from "
                     "seeing the keyframes. Validated against the schema; "
                     "validation errors are returned. Refuses to "
                     "overwrite a filled spec unless force=true. "
                     "Re-renders prompts + sheet manifest. " + EXACT),
     "inputSchema": _schema({**_WS, "spec": {"type": "object"},
                             "force": {"type": "boolean", "default": False}},
                            ["workspace_id", "spec"]),
     "handler": tool_save_spec},
    {"name": "render_prompts",
     "description": ("Render every sheet/panel prompt from the spec and "
                     "return them with the exactness rules. Generate the "
                     "HERO panel first, verify, lock as identity anchor."),
     "inputSchema": _schema(_WS, ["workspace_id"]),
     "handler": tool_render_prompts},
    {"name": "get_sheet_manifest",
     "description": ("Sheets and panels to produce: ids, expected image "
                     "paths, source keyframes, identity anchors, "
                     "character palettes."),
     "inputSchema": _schema(_WS, ["workspace_id"]),
     "handler": tool_get_sheet_manifest},
    {"name": "save_panel",
     "description": ("Save one generated panel image (base64 or local "
                     "path) to its expected path and auto-stitch sheets. "
                     "Path-traversal safe. Then verify it against the "
                     "source keyframe. " + EXACT),
     "inputSchema": _schema({**_WS, "sheet_id": _STR, "panel_id": _STR,
                             "image_base64": _STR, "source_path": _STR,
                             "auto_stitch": {"type": "boolean",
                                             "default": True}},
                            ["workspace_id", "sheet_id", "panel_id"]),
     "handler": tool_save_panel},
    {"name": "stitch_sheets",
     "description": "Stitch supplied panels into finished sheets + report.",
     "inputSchema": _schema(_WS, ["workspace_id"]),
     "handler": tool_stitch_sheets},
    {"name": "verify_record",
     "description": ("Record the scored source-comparison verdict for one "
                     "panel. Score each check 0-5 (face_features, "
                     "proportions, outfit, palette, line_shading, medium, "
                     "source_comparison); pass only if all >=4. On fail, "
                     "give a correction naming the drift and regenerate "
                     "only that panel (max 3, then NOT EXACT). " + EXACT),
     "inputSchema": _schema({**_WS, "sheet_id": _STR, "panel_id": _STR,
                             "status": {"type": "string",
                                        "enum": ["pass", "fail", "pending"]},
                             "scores": {"type": "object",
                                        "additionalProperties":
                                            {"type": "number"}},
                             "correction": _STR},
                            ["workspace_id", "sheet_id", "panel_id",
                             "status"]),
     "handler": tool_verify_record},
    {"name": "verify_status",
     "description": "Verification summary + per-panel scores/status.",
     "inputSchema": _schema(_WS, ["workspace_id"]),
     "handler": tool_verify_status},
    {"name": "build_report",
     "description": "Rebuild report.html (source keyframes beside sheets).",
     "inputSchema": _schema(_WS, ["workspace_id"]),
     "handler": tool_build_report},
    {"name": "export_workspace_zip",
     "description": "Zip the workspace (source video excluded) to a path.",
     "inputSchema": _schema({**_WS, "dest_path": _STR}, ["workspace_id"]),
     "handler": tool_export_workspace_zip},
    {"name": "build_asset_library",
     "description": ("FINAL PHASE: register every verified sheet in a "
                     "workspace as a versioned library asset (character/"
                     "environment/lighting/prop/branding) with identity "
                     "anchor, palette, medium routing and verification "
                     "status, and build rig2d + rig3d packages, "
                     "environment layers and prop attach points. "
                     "Animation then picks from the library instead of "
                     "regenerating. " + EXACT),
     "inputSchema": _schema({**_WS, "library_dir": _STR,
                             "make_rigs": {"type": "boolean",
                                           "default": True}},
                            ["workspace_id"]),
     "handler": tool_build_asset_library},
    {"name": "list_assets",
     "description": "List asset-library assets (optionally by type).",
     "inputSchema": _schema({"type": _STR, "library_dir": _STR}),
     "handler": tool_list_assets},
    {"name": "search_assets",
     "description": ("Search the asset library by name/id/tag text, "
                     "type, tag, or medium."),
     "inputSchema": _schema({"query": _STR, "type": _STR, "tag": _STR,
                             "medium": _STR, "library_dir": _STR}),
     "handler": tool_search_assets},
    {"name": "get_asset",
     "description": ("Full asset record: spec, palette, identity anchor, "
                     "panels, verification, rigs, folder."),
     "inputSchema": _schema({"asset": _STR, "library_dir": _STR},
                            ["asset"]),
     "handler": tool_get_asset},
    {"name": "make_rig2d",
     "description": ("(Re)build a character asset's 2D FK rig: bones, "
                     "pivots, layered part slots + generation prompts, "
                     "expression/mouth slots, starter poses, pose "
                     "previews. Generate parts yourself and "
                     "save_asset_part them. " + EXACT),
     "inputSchema": _schema({"asset": _STR, "library_dir": _STR},
                            ["asset"]),
     "handler": tool_make_rig2d},
    {"name": "make_rig3d",
     "description": ("(Re)build a character asset's 3D rig package: "
                     "skeleton scaled from spec proportions, IK chains, "
                     "facial anchors (eyes/mustache/glasses/hat), "
                     "turnaround refs, and a free-Blender script that "
                     "builds armature + ref planes + optional blockout "
                     "and exports .blend/.glb. Modelling the exact mesh "
                     "is the agent/artist step; the package keeps it "
                     "consistent."),
     "inputSchema": _schema({"asset": _STR, "library_dir": _STR},
                            ["asset"]),
     "handler": tool_make_rig3d},
    {"name": "save_asset_part",
     "description": ("Save a generated rig part / expression face / "
                     "mouth shape / environment layer / prop variant "
                     "(base64 or local path) into an asset. Slots: "
                     "head, torso_outfit, upper_arm.R, signature_prop, "
                     "expression_happy, mouth_open, layer_background, "
                     "variant_held, ... Re-renders pose previews. "
                     + EXACT),
     "inputSchema": _schema({"asset": _STR, "slot": _STR,
                             "image_base64": _STR, "source_path": _STR,
                             "library_dir": _STR},
                            ["asset", "slot"]),
     "handler": tool_save_asset_part},
    {"name": "plan_shot",
     "description": ("Plan an animation shot by PICKING assets from the "
                     "library: {shot_id, action, camera, characters: "
                     "[{asset, pose, expression, position}], "
                     "environment, props: [{asset, attach_to, variant}]}. "
                     "Fails loudly on missing/unverified assets instead "
                     "of regenerating identity; allow_unverified=true "
                     "plans anyway flagged NOT EXACT. Emits shot "
                     "manifest + prompt locking identity anchors, "
                     "palette, medium routing (flat stays flat in 3D), "
                     "rig pose and environment layers. " + EXACT),
     "inputSchema": _schema({
         "shot": {"type": "object"}, "shot_id": _STR, "action": _STR,
         "camera": _STR,
         "characters": {"type": "array", "items": {"type": "object"}},
         "environment": _STR,
         "props": {"type": "array", "items": {"type": "object"}},
         "lighting": _STR,
         "allow_unverified": {"type": "boolean", "default": False},
         "library_dir": _STR}),
     "handler": tool_plan_shot},
    {"name": "export_asset_pack",
     "description": "Export library assets (or named ones) as a zip pack.",
     "inputSchema": _schema({"dest_path": _STR,
                             "assets": {"type": "array", "items": _STR},
                             "library_dir": _STR}),
     "handler": tool_export_asset_pack},
    {"name": "import_asset_pack",
     "description": "Import an asset pack zip into the library.",
     "inputSchema": _schema({"zip_path": _STR, "library_dir": _STR},
                            ["zip_path"]),
     "handler": tool_import_asset_pack},
    {"name": "export_generation_pack",
     "description": ("CLAUDE GENERATION HANDOFF step 1: zip everything "
                     "Muse in chat needs to generate the images "
                     "(Samuel's OpenCode/Copilot breaks videos into "
                     "frames but cannot generate; Muse generates "
                     "character sheets, environments, objects/props "
                     "and lighting variants day/night/snow/rain). Lean "
                     "pack: resized keyframes + contact sheet, spec "
                     "(filled or template), agent_task, manifest + "
                     "prompts, palette, GENERATE_ME.md with exact "
                     "return filenames. Source video excluded. Samuel "
                     "uploads the zip to Muse; Muse returns a panels "
                     "zip for import_generated_panels. " + EXACT),
     "inputSchema": _schema({**_WS, "dest_path": _STR,
                             "max_keyframes": {"type": "integer",
                                               "default": 24}},
                            ["workspace_id"]),
     "handler": tool_export_generation_pack},
    {"name": "import_generated_panels",
     "description": ("CLAUDE GENERATION HANDOFF step 4: import "
                     "Muse's return zip/folder of generated panels. "
                     "Validates exact filenames against the manifest, "
                     "saves via save_panel logic, stitches sheets, "
                     "reports missing / extra-or-renamed / duplicate / "
                     "rejected files clearly, saves Muse's "
                     "VERIFICATION_NOTES.md, and lands panels as "
                     "pending-review — NEVER auto-passed; record final "
                     "verdicts with verify_record from Muse's scores. "
                     + EXACT),
     "inputSchema": _schema({**_WS, "zip_path": _STR, "path": _STR,
                             "folder": _STR},
                            ["workspace_id", "zip_path"]),
     "handler": tool_import_generated_panels},
]
TOOL_BY_NAME = {tool["name"]: tool for tool in TOOLS}


def public_tools() -> list[dict]:
    return [{k: tool[k] for k in ("name", "description", "inputSchema")}
            for tool in TOOLS]


# ------------------------------------------------------------- JSON-RPC

def _result(request_id, result) -> dict:
    return {"jsonrpc": "2.0", "id": request_id, "result": result}


def _error(request_id, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": request_id,
            "error": {"code": code, "message": message}}


def handle(message: dict) -> dict | None:
    """One JSON-RPC message -> response dict, or None for notifications."""
    method = message.get("method", "")
    request_id = message.get("id")
    params = message.get("params") or {}
    if method.startswith("notifications/"):
        return None
    if method == "initialize":
        return _result(request_id, {
            "protocolVersion": params.get("protocolVersion")
                               or DEFAULT_PROTOCOL,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            "instructions": (
                "Free local algorithm for YouTube style sheets. Flow: "
                "ingest_youtube/ingest_file -> get_keyframes (SEE them) "
                "-> save_spec -> render_prompts -> generate panels "
                "yourself (hero first, identity anchor) -> save_panel -> "
                "verify_record per panel -> build_report -> "
                "build_asset_library (assets + rig2d/rig3d) -> "
                "plan_shot picks verified assets for animation. If "
                "you cannot generate images (OpenCode/Copilot), use "
                "the Muse generation handoff instead: "
                "export_generation_pack -> Samuel uploads the zip to "
                "Muse in chat -> Muse returns panels -> "
                "import_generated_panels (pending-review, never "
                "auto-pass). " + EXACT),
        })
    if method == "ping":
        return _result(request_id, {})
    if method == "tools/list":
        return _result(request_id, {"tools": public_tools()})
    if method == "tools/call":
        name = params.get("name", "")
        arguments = params.get("arguments") or {}
        tool = TOOL_BY_NAME.get(name)
        if tool is None:
            return _error(request_id, -32602, f"Unknown tool: {name!r}. "
                          f"Known: {', '.join(TOOL_BY_NAME)}")
        if not isinstance(arguments, dict):
            return _error(request_id, -32602,
                          "tools/call arguments must be an object.")
        try:
            output = tool["handler"](arguments)
        except (PipelineError, SchemaError) as exc:
            return _result(request_id, {
                "content": [{"type": "text", "text": f"Error: {exc}"}],
                "isError": True})
        except Exception as exc:  # never crash the protocol loop
            log("tool error", name, repr(exc))
            return _result(request_id, {
                "content": [{"type": "text",
                             "text": f"Error in {name}: {exc}"}],
                "isError": True})
        if isinstance(output, list):  # pre-built content blocks (images)
            content = output
        else:
            content = [{"type": "text",
                        "text": json.dumps(output, indent=2, default=str)}]
        return _result(request_id, {"content": content, "isError": False})
    return _error(request_id, -32601, f"Method not found: {method}")


def serve(stdin=None, stdout=None) -> int:
    stdin = stdin or sys.stdin
    stdout = stdout or sys.stdout
    log(f"{SERVER_NAME} {SERVER_VERSION} MCP stdio server ready "
        f"({len(TOOLS)} tools, free/local, no keys)")
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        try:
            message = json.loads(line)
        except json.JSONDecodeError as exc:
            response = _error(None, -32700, f"Parse error: {exc}")
            stdout.write(json.dumps(response) + "\n")
            stdout.flush()
            continue
        messages = message if isinstance(message, list) else [message]
        for item in messages:
            if not isinstance(item, dict):
                response = _error(None, -32600, "Invalid Request")
            else:
                response = handle(item)
            if response is not None:
                try:
                    stdout.write(json.dumps(response) + "\n")
                    stdout.flush()
                except BrokenPipeError:
                    return 0
    return 0


if __name__ == "__main__":
    raise SystemExit(serve())
