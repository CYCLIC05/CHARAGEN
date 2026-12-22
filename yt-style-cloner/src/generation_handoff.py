"""Muse generation handoff loop — Samuel is the bridge.

Samuel's division of labour (2026-12-21): his AI (OpenCode/Copilot in
Antigravity, MCP-connected) breaks videos into frames; Muse in chat
generates the character sheets, environments, objects/props and
lighting variants (day, night, snow, rain, ...). Muse is not exposed
inside Antigravity/OpenCode and the MCP server does not generate
images, so the loop is file-based and one command each way:

  1. OpenCode: ingest + export_generation_pack  -> <id>-generation-pack.zip
  2. Samuel uploads that zip to Muse in chat.
  3. Muse returns <id>-generated-panels.zip (exact panel filenames
     from GENERATE_ME.md inside the pack + VERIFICATION_NOTES.md).
  4. OpenCode: import_generated_panels -> panels saved/stitched,
     missing/extra/renamed reported, verification pending-review
     (never auto-passed), then verify + build_asset_library + rigs.

Free/local only; no keys. Exact reproduction is for videos Samuel
owns or has permission to use.
"""
from __future__ import annotations

import difflib
import io
import json
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from common import (PROJECT_ROOT, PipelineError, load_settings, read_json,
                    stitch_character_sheet, stitch_grid, write_json)
from config.schemas import (EXACTNESS_RULE, FACE_FEATURES_RULE,
                            SchemaError, todo_fields,
                            validate_master_sheet)
from sheet_set import (MAX_REGENERATIONS, PASS_SCORE, VERIFICATION_CHECKS,
                       build_sheet_manifest, init_verification_log,
                       summarise_log, write_agent_task,
                       write_sheet_prompts)

MAX_PANEL_BYTES = 25 * 1024 * 1024
MAX_IMPORT_FILES = 500
MAX_IMPORT_BYTES = 300 * 1024 * 1024
IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp")
WORKSPACE_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,80}$")
_ID_RE = re.compile(r"^[A-Za-z0-9._-]+$")
RECOGNISED_DOCS = {
    "verification_notes.md", "verification_notes.txt",
    "verification_notes.json", "master_sheet.json", "generate_me.md",
    "generation_pack.json", "return_manifest.json", "readme.md",
    "agent_task.md",
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def resolve_workspace(workspace_id: str, workspace_base=None) -> Path:
    """Workspace folder for an id (traversal-safe), or an explicit base
    (tests / alternate roots)."""
    if workspace_base:
        base = Path(workspace_base)
        if not base.is_dir():
            raise PipelineError(f"Workspace not found: {base} — ingest first.")
        return base
    workspace_id = str(workspace_id or "").strip()
    if not WORKSPACE_ID_RE.match(workspace_id) or workspace_id in (".", ".."):
        raise PipelineError(f"Invalid workspace id: {workspace_id!r}")
    settings = load_settings()
    rel = (settings.get("output") or {}).get("workspace_dir", "workspace")
    root = (PROJECT_ROOT / rel).resolve()
    base = (root / workspace_id).resolve()
    if root not in base.parents:
        raise PipelineError("Workspace path escapes the workspace root.")
    if not base.is_dir():
        raise PipelineError(
            f"Workspace not found: {workspace_id} — ingest the video "
            "first (ingest_youtube / ingest_file).")
    return base


def _load_spec(base: Path):
    path = base / "02_metadata" / "master_sheet.json"
    if not path.is_file():
        return None, None, []
    data = read_json(path)
    sheet = validate_master_sheet(data)
    return sheet, data, todo_fields(sheet)


def refresh_manifest(base: Path):
    """Rebuild manifest/prompts/verification log from the current spec.

    Returns (sheet, manifest, spec_data, todo_fields). Falls back to an
    existing sheet_manifest.json when there is no spec yet.
    """
    sheet, spec_data, todos = _load_spec(base)
    if sheet is not None:
        manifest = build_sheet_manifest(sheet, base)
        write_sheet_prompts(manifest, base)
        init_verification_log(base, manifest)
        return sheet, manifest, spec_data, todos
    manifest_path = base / "03_reference_sheets" / "sheet_manifest.json"
    if manifest_path.is_file():
        manifest = read_json(manifest_path)
        init_verification_log(base, manifest)
        return None, manifest, None, ["master_sheet.json missing"]
    raise PipelineError(
        "No master_sheet.json or sheet manifest in this workspace — "
        "ingest first so a template spec + agent_task.md exist.")


def find_panel_file(base: Path, expected_rel: str) -> Path | None:
    candidate = Path(base) / expected_rel
    if candidate.is_file():
        return candidate
    stem = candidate.with_suffix("")
    for ext in IMAGE_EXTS:
        alt = stem.with_suffix(ext)
        if alt.is_file():
            return alt
    return None


def save_panel_bytes(base: Path, sheet_id: str, panel_id: str, data: bytes,
                     normalize_png: bool = False) -> str:
    """The save_panel logic, shared by MCP save_panel and panel import.

    Validates ids + image bytes, traversal-safe destination under
    03_reference_sheets/panels/<sheet>/<panel>.<ext>. With
    normalize_png (handoff import) any accepted format is stored as the
    exact expected .png so stitching/manifest paths always resolve.
    Returns the workspace-relative path.
    """
    if not _ID_RE.match(sheet_id or "") or not _ID_RE.match(panel_id or ""):
        raise PipelineError("sheet_id and panel_id are required "
                            "(from get_sheet_manifest).")
    if not data:
        raise PipelineError("Panel image is empty.")
    if len(data) > MAX_PANEL_BYTES:
        raise PipelineError(f"Panel too large ({len(data)} bytes).")
    from PIL import Image
    try:
        img = Image.open(io.BytesIO(data))
        img.verify()
        fmt = (img.format or "PNG").lower()
    except Exception as exc:
        raise PipelineError(f"Panel is not a readable image: {exc}")
    ext = {"jpeg": ".jpg", "jpg": ".jpg", "png": ".png",
           "webp": ".webp"}.get(fmt)
    if not ext:
        raise PipelineError(f"Unsupported panel image format: {fmt}")
    base = Path(base).resolve()
    folder = (base / "03_reference_sheets" / "panels" / sheet_id).resolve()
    if base not in folder.parents:
        raise PipelineError("Panel path escapes the workspace.")
    folder.mkdir(parents=True, exist_ok=True)
    if normalize_png:
        img = Image.open(io.BytesIO(data))
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "transparency" in img.info else "RGB")
        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        data, ext = buffer.getvalue(), ".png"
    dest = folder / f"{panel_id}{ext}"
    dest.write_bytes(data)
    # Remove stale copies in other formats so nothing ambiguous remains.
    for other in IMAGE_EXTS:
        stale = folder / f"{panel_id}{other}"
        if stale != dest and stale.is_file():
            stale.unlink()
    return dest.relative_to(base).as_posix()


def stitch_sheets(base: Path, manifest: dict, palette: list) -> dict:
    """Stitch whatever panels exist (character layout / grid)."""
    images, missing = {}, {}
    for entry in manifest.get("sheets", []):
        present, absent = {}, []
        for panel in entry.get("panels", []):
            found = find_panel_file(base, panel["expected_image"])
            if found:
                present[panel["panel_id"]] = found
            else:
                absent.append(panel["panel_id"])
        missing[entry["sheet_id"]] = absent
        if not present:
            continue
        out = Path(base) / entry["output_image"]
        out.parent.mkdir(parents=True, exist_ok=True)
        if entry.get("kind") == "character":
            stitch_character_sheet(present, out, palette_hexes=palette)
        else:
            stitch_grid(list(present.values()), out, cell=(640, 640))
        images[entry["sheet_id"]] = out.relative_to(base).as_posix()
    return {"images": images, "missing_panels": missing}


def _resized_jpeg(path: Path, max_dim: int, quality: int = 85) -> bytes:
    from PIL import Image
    img = Image.open(path).convert("RGB")
    img.thumbnail((max_dim, max_dim))
    buffer = io.BytesIO()
    img.save(buffer, format="JPEG", quality=quality)
    return buffer.getvalue()


def _sample(paths: list[Path], cap: int) -> list[Path]:
    if len(paths) <= cap:
        return paths
    step = len(paths) / cap
    return [paths[int(i * step)] for i in range(cap)]


def _panel_rows(manifest: dict) -> list[dict]:
    rows = []
    for sheet in manifest.get("sheets", []):
        for panel in sheet.get("panels", []):
            rows.append({
                "sheet_id": sheet["sheet_id"], "kind": sheet.get("kind"),
                "subject": sheet.get("subject"),
                "panel_id": panel["panel_id"], "label": panel.get("label"),
                "return_path": (f"panels/{sheet['sheet_id']}/"
                                f"{panel['panel_id']}.png"),
                "expected_image": panel["expected_image"],
                "prompt_path": (f"prompts/{sheet['sheet_id']}/"
                                f"{panel['panel_id']}_prompt.txt"),
                "source_keyframes": panel.get("source_keyframes")
                                    or sheet.get("source_keyframes") or [],
                "identity_anchor": panel.get("identity_anchor"),
                "lighting_variant": panel.get("lighting_variant"),
                "generate_order": panel.get("generate_order"),
            })
    return rows


def _generate_me(workspace_id: str, manifest: dict, rows: list[dict],
                 spec_status: str, palette: list,
                 keyframe_names: list[str]) -> str:
    variants = manifest.get("lighting_variants") or []
    lines = [
        "# GENERATE_ME — for Muse (in chat), from Samuel",
        "",
        "Samuel's AI in Antigravity (OpenCode/Copilot, MCP-connected) "
        "broke a video into frames. It cannot generate images, and you "
        "are not exposed inside it — so **you, Muse, are the image "
        "generator** for this pack. Samuel carries the files between "
        "the two sides. Generate every panel below, then return ONE "
        f"zip named `{workspace_id}-generated-panels.zip` (return format "
        "at the bottom). Do not return loose images with invented "
        "filenames — the importer validates exact names.",
        "",
        f"- Workspace: `{workspace_id}`",
        f"- Spec status: {spec_status}",
        f"- Character medium: {manifest.get('character_medium')} · "
        f"environment medium: {manifest.get('environment_medium')} · "
        f"hybrid: {manifest.get('hybrid')}",
        f"- Lighting/weather variants: {', '.join(variants)}",
        f"- Palette: {' '.join(palette) if palette else '(see spec)'}",
        f"- Keyframes in this pack: {', '.join(keyframe_names) or '(none)'}",
        "",
        "## What's in this pack",
        "",
        "- `keyframes/` — contact sheet + individual source keyframes "
        "(your locked design reference; look at every one)",
        "- `master_sheet.json` — the spec (characters, environments, "
        "objects/props, lighting, branding)",
        "- `sheet_manifest.json` + `prompts/` — every sheet/panel and "
        "its exact generation prompt",
        "- `palette.json` — scene palette + per-character palettes",
        "- `agent_task.md` — the original per-video packet",
        "- `existing_panels/` — panels already generated, if any "
        "(identity anchors to match, do not regenerate unless told)",
        "",
        "## Top rules (non-negotiable)",
        "",
        f"1. **{EXACTNESS_RULE}**",
        f"2. **Face rule: {FACE_FEATURES_RULE}** — identical mustache, "
        "hair, glasses, hat, eyes and skin tone in every panel; only "
        "mouth, brows and eyelids may change between expressions.",
        "3. **Character medium and environment medium are separate.** "
        "A flat stick character stays flat inside a 3D environment; "
        "voxel stays voxel; clay stays clay. No medium conversion, no "
        "beautifying, no proportion changes, no outfit simplification.",
        "4. **Hero first.** For each character generate the `hero` "
        "panel first, verify it against the source keyframes, lock it "
        "as the identity anchor, and use BOTH the source keyframes AND "
        "the verified hero as references for every other panel of that "
        "character.",
        "5. **Lighting/weather variants** (`lighting_day`, "
        "`lighting_night`, `lighting_snow`, `lighting_rain`, and "
        "sunset/golden-hour when listed): same environment geometry, "
        "composition, camera, props, materials and style as the empty "
        "plate — change ONLY the lighting/weather. No characters in "
        "environment or lighting panels.",
        "6. Palette bars use the **character's own colours** (outfit, "
        "face, signature detail), never scene colours like sky/wood.",
        "7. Exact reproduction is for videos Samuel owns or has "
        "permission to use.",
        "",
    ]
    if "TODO" in spec_status or "missing" in spec_status:
        lines += [
            "## First: the spec is a template — fill it from the frames",
            "",
            "`master_sheet.json` still has TODO fields. Look at every "
            "keyframe, identify every recurring character, environment, "
            "object/prop and any logo, and complete the spec exactly as "
            "seen (proportions in head-units, face features, outfit hex "
            "colours, rendering traits, mediums routed independently). "
            "Include the completed `master_sheet.json` in your return "
            "zip. **Keep every sheet_id/panel_id and return filename "
            "below exactly as listed** even if you discover better "
            "character/location names — put the real names in the spec, "
            "not in filenames, or the importer will report them as "
            "renamed.",
            "",
        ]
    lines += [
        "## Panels to generate (exact return filenames)",
        "",
        "Generate each panel from its prompt file + the listed source "
        "keyframe(s) as reference. One image per panel, PNG.",
        "",
        "| # | Sheet | Panel | Return filename | Prompt | Source keyframes |",
        "|---|---|---|---|---|---|",
    ]
    for i, row in enumerate(rows, 1):
        lines.append(
            f"| {i} | {row['sheet_id']} | {row['panel_id']} "
            f"({row['label']}) | `{row['return_path']}` | "
            f"`{row['prompt_path']}` | "
            f"{', '.join(row['source_keyframes']) or '—'} |")
    lines += [
        "",
        "## Verify every panel and report scores",
        "",
        "Compare each generated panel side-by-side with its source "
        "keyframe and score every check 0–5 (5 = indistinguishable "
        "from the source): "
        + ", ".join(VERIFICATION_CHECKS)
        + f". A panel passes only when **every** check scores "
        f">= {PASS_SCORE}. If a panel drifts, regenerate ONLY that "
        "panel with a correction naming the exact drift (e.g. "
        "\"mustache missing, proportions stretched, badge simplified\") "
        f"— up to {MAX_REGENERATIONS} regenerations. Still failing "
        "after that: keep the best attempt, flag it **NOT EXACT** in "
        "your notes, never silently accept drift and never claim a "
        "pass you did not check.",
        "",
        "## Return format (exactly this)",
        "",
        f"One zip named `{workspace_id}-generated-panels.zip` containing:",
        "",
        "```text",
        "panels/<sheet_id>/<panel_id>.png   <- every panel above, exact names",
        "VERIFICATION_NOTES.md              <- per-panel scores + verdicts",
        "master_sheet.json                  <- only if you filled/changed it",
        "```",
        "",
        "`VERIFICATION_NOTES.md` must contain one row per panel: "
        "sheet_id, panel_id, the score for every check ("
        + ", ".join(VERIFICATION_CHECKS)
        + "), verdict (pass / fail / NOT EXACT), attempts, and the "
        "correction note for anything regenerated or flagged. Panels "
        "only — do not include full stitched sheets, the source video, "
        "or extra images; the importer reports extra/renamed files "
        "instead of guessing. Imported panels land as "
        "**pending-review**: your scores are recorded in the notes, "
        "and Samuel's side records the final verdict with "
        "`verify_record` — nothing is auto-passed.",
        "",
        "In your chat reply to Samuel, summarise: panels generated, "
        "panels regenerated, anything NOT EXACT or missing, and attach "
        "the return zip.",
        "",
    ]
    return "\n".join(lines)


MESSAGE_TO_CLAUDE = (
    "Muse, this zip is a generation pack from my yt-style-cloner. "
    "My AI in Antigravity broke the video into frames; you generate "
    "the images. Read GENERATE_ME.md inside, look at every keyframe, "
    "and generate all the character sheets, environments, "
    "objects/props and lighting variants (day, night, snow, rain) "
    "exactly as they were in the video — every expression keeps the "
    "face features (mustache, hair, glasses), hero panel first as "
    "identity anchor. Return one zip of panels with the exact "
    "filenames listed, plus VERIFICATION_NOTES.md with your "
    "per-panel scores. Flag anything NOT EXACT instead of silently "
    "accepting drift.")

STEP1_PROMPT = (
    "Use the yt-style-cloner MCP tools. Ingest this video/channel: "
    "<paste video URL, channel @handle, or channel name>. Look at "
    "the keyframes if your model can see images and fill/save the "
    "spec (save_spec); if you cannot see them, say so plainly and "
    "leave the template. Then call export_generation_pack for the "
    "workspace and tell me the exact zip path, workspace_id, panel "
    "count and lighting variants. Stop there — Muse in chat "
    "generates the images, I carry the zip to it.")

STEP4_PROMPT = (
    "Use the yt-style-cloner MCP tools. I have Muse's return zip at "
    "<paste path to *-generated-panels.zip> for workspace "
    "<workspace_id>. Call import_generated_panels, then report "
    "exactly: imported panels, missing panels, extra/renamed files, "
    "duplicates or rejected images, and the verification summary. "
    "Panels land pending-review — do not auto-pass them. Read "
    "VERIFICATION_NOTES.md from the return and record each verdict "
    "with verify_record using Muse's scores, regenerating nothing "
    "yourself. Then build_asset_library, make the rigs, build the "
    "report, and show me report.html and the asset list. Animation "
    "picks from the library with plan_shot — never regenerate "
    "identity.")


def export_generation_pack(workspace_id: str, dest_path=None,
                           workspace_base=None, max_keyframes: int = 24,
                           max_crops: int = 12) -> dict:
    """Zip everything Muse in chat needs to generate the panels.

    Lean by design: resized keyframes + contact sheet, spec (filled or
    template), agent_task, manifest + prompts, palette, existing
    panels as anchors, GENERATE_ME.md. Source video is never included.
    """
    base = resolve_workspace(workspace_id, workspace_base)
    workspace_id = str(workspace_id or base.name)
    sheet, manifest, spec_data, todos = refresh_manifest(base)
    rows = _panel_rows(manifest)
    ingest = {}
    ingest_path = base / "02_metadata" / "ingest_report.json"
    if ingest_path.is_file():
        try:
            ingest = read_json(ingest_path)
        except Exception:
            ingest = {}
    palette = list(ingest.get("dominant_hex_palette") or
                   (sheet.lighting_spec.get("dominant_hex_palette")
                    if sheet else []) or [])
    spec_status = ("template with TODO fields: " + ", ".join(todos[:8])
                   if todos else "filled spec")
    if spec_data is None:
        spec_status = "master_sheet.json missing — template needed"
    agent_task = write_agent_task(base, manifest=manifest)

    keyframe_paths = _sample(
        sorted((base / "01_raw_frames").glob("keyframe_*.*")),
        max(1, int(max_keyframes)))
    keyframe_paths = [p for p in keyframe_paths
                      if p.suffix.lower() in IMAGE_EXTS]
    crop_paths = _sample(
        sorted((base / "01_raw_frames" / "crops").glob("*.*")),
        max(0, int(max_crops)))
    crop_paths = [p for p in crop_paths if p.suffix.lower() in IMAGE_EXTS]

    if dest_path:
        dest = Path(dest_path)
    else:
        dest = (base.parent / "_exports"
                / f"{workspace_id}-generation-pack.zip")
    dest.parent.mkdir(parents=True, exist_ok=True)

    included, existing_panels = [], []
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as zf:
        def add(name: str, data: bytes):
            zf.writestr(name, data)
            included.append(name)

        add("GENERATE_ME.md", _generate_me(
            workspace_id, manifest, rows, spec_status, palette,
            [p.name for p in keyframe_paths]).encode())
        add("generation_pack.json", json.dumps({
            "version": 1, "kind": "claude_generation_pack",
            "workspace_id": workspace_id, "exported_at": _now(),
            "spec_status": spec_status, "todo_fields": todos,
            "palette": palette,
            "lighting_variants": manifest.get("lighting_variants"),
            "character_medium": manifest.get("character_medium"),
            "environment_medium": manifest.get("environment_medium"),
            "hybrid": manifest.get("hybrid"),
            "panels": rows,
            "return_zip_name": f"{workspace_id}-generated-panels.zip",
            "return_format": "panels/<sheet_id>/<panel_id>.png + "
                             "VERIFICATION_NOTES.md (+ master_sheet.json "
                             "only if filled/changed)",
            "message_to_claude": MESSAGE_TO_CLAUDE,
        }, indent=2).encode())
        if spec_data is not None:
            add("master_sheet.json",
                json.dumps(spec_data, indent=2).encode())
        add("sheet_manifest.json", json.dumps(manifest, indent=2).encode())
        if agent_task.is_file():
            add("agent_task.md", agent_task.read_bytes())
        if ingest:
            add("ingest_report.json", json.dumps({
                k: ingest.get(k) for k in
                ("title", "channel", "source", "scenes_detected",
                 "dominant_hex_palette", "clusters")}, indent=2,
                default=str).encode())
        add("palette.json", json.dumps({
            "scene_palette": palette,
            "character_palettes": {
                s["sheet_id"]: s.get("character_palette")
                for s in manifest.get("sheets", [])
                if s.get("kind") == "character"},
            "lighting_variants": manifest.get("lighting_variants"),
        }, indent=2).encode())
        swatches = base / "03_reference_sheets" / "palette_swatches.png"
        if swatches.is_file():
            add("palette_swatches.png", swatches.read_bytes())
        # Prompts: full sheet + per panel, exactly as rendered.
        for sheet_row in manifest.get("sheets", []):
            add(f"prompts/{sheet_row['sheet_id']}/full_sheet_prompt.txt",
                (sheet_row.get("full_sheet_prompt") or "").encode())
            for panel in sheet_row.get("panels", []):
                add(f"prompts/{sheet_row['sheet_id']}/"
                    f"{panel['panel_id']}_prompt.txt",
                    (panel.get("prompt") or "").encode())
        # Keyframes: contact sheet (built if missing) + individual,
        # resized so the pack stays upload-friendly.
        contact = base / "03_reference_sheets" / "keyframe_contact_sheet.png"
        if not contact.is_file() and keyframe_paths:
            contact.parent.mkdir(parents=True, exist_ok=True)
            stitch_grid(keyframe_paths, contact, cell=(384, 384))
        if contact.is_file():
            add("keyframes/contact_sheet.jpg",
                _resized_jpeg(contact, 1600, quality=82))
        for path in keyframe_paths:
            add(f"keyframes/{path.stem}.jpg", _resized_jpeg(path, 1024))
        for path in crop_paths:
            add(f"keyframes/crops/{path.stem}.jpg",
                _resized_jpeg(path, 512))
        # Existing panels as identity anchors (resized copies).
        for row in rows:
            found = find_panel_file(base, row["expected_image"])
            if found:
                add(f"existing_panels/{row['sheet_id']}/"
                    f"{row['panel_id']}.jpg", _resized_jpeg(found, 1024))
                existing_panels.append(row["return_path"])
        add("VERIFICATION_NOTES_TEMPLATE.md", (
            "# Verification notes — copy to VERIFICATION_NOTES.md\n\n"
            "| sheet_id | panel_id | "
            + " | ".join(VERIFICATION_CHECKS)
            + " | verdict | attempts | correction note |\n"
            "|---|---|" + "---|" * (len(VERIFICATION_CHECKS) + 3) + "\n"
            + "\n".join(
                f"| {r['sheet_id']} | {r['panel_id']} | "
                + " | ".join([""] * len(VERIFICATION_CHECKS))
                + " |  |  |  |" for r in rows)
            + "\n").encode())

    return {
        "ok": True, "workspace_id": workspace_id,
        "zip_path": str(dest), "bytes": dest.stat().st_size,
        "panel_count": len(rows), "panels": rows,
        "sheets": [s["sheet_id"] for s in manifest.get("sheets", [])],
        "lighting_variants": manifest.get("lighting_variants"),
        "spec_status": spec_status, "todo_fields": todos,
        "keyframes_included": [p.name for p in keyframe_paths],
        "existing_panels": existing_panels,
        "files_included": included,
        "source_video_included": False,
        "message_to_claude": MESSAGE_TO_CLAUDE,
        "next_step": ("Samuel: upload this zip to Muse in chat with "
                      "message_to_claude. Muse returns "
                      f"{workspace_id}-generated-panels.zip; then "
                      "import_generated_panels. " + EXACTNESS_RULE),
    }


def _read_import_entries(source: Path) -> tuple[dict, list[dict]]:
    """{relative_posix_path: bytes} from a zip or folder + rejected list."""
    entries: dict[str, bytes] = {}
    rejected = []
    total = 0

    def accept(name: str, data: bytes):
        nonlocal total
        rel = name.replace("\\", "/").lstrip("/")
        parts = [p for p in rel.split("/") if p not in ("", ".")]
        if not parts or ".." in parts:
            rejected.append({"file": name, "reason": "unsafe path"})
            return
        rel = "/".join(parts)
        # Strip one wrapper folder (e.g. <id>-generated-panels/panels/...)
        if len(parts) > 2 and parts[1] in ("panels",) :
            rel = "/".join(parts[1:])
        if rel in entries:
            rejected.append({"file": name,
                             "reason": "duplicate entry in return"})
            return
        total += len(data)
        if len(entries) >= MAX_IMPORT_FILES or total > MAX_IMPORT_BYTES:
            rejected.append({"file": name, "reason": "import size cap"})
            return
        entries[rel] = data

    if source.is_dir():
        for path in sorted(source.rglob("*")):
            if path.is_file():
                accept(path.relative_to(source).as_posix(),
                       path.read_bytes())
    elif source.is_file() and source.suffix.lower() == ".zip":
        with zipfile.ZipFile(source) as zf:
            for info in zf.infolist():
                if not info.is_dir():
                    accept(info.filename, zf.read(info.filename))
    else:
        raise PipelineError(
            f"Import source not found or not a zip/folder: {source}")
    return entries, rejected


def _match_panel(rel: str, rows: list[dict]) -> dict | None:
    """Exact return-path variants only — no guessing renamed files."""
    for row in rows:
        candidates = {
            row["return_path"],
            row["expected_image"],
            f"{row['sheet_id']}/{row['panel_id']}.png",
            f"{row['sheet_id']}__{row['panel_id']}.png",
            f"{row['sheet_id']}--{row['panel_id']}.png",
        }
        stem = rel.rsplit(".", 1)[0]
        if rel in candidates or stem in {c.rsplit(".", 1)[0]
                                         for c in candidates}:
            if Path(rel).suffix.lower() in IMAGE_EXTS:
                return row
    return None


def _suggestion(rel: str, rows: list[dict]) -> str | None:
    stem = Path(rel).stem.lower()
    for row in rows:
        if row["panel_id"].lower() in stem or \
                row["sheet_id"].lower() in stem:
            return row["return_path"]
    close = difflib.get_close_matches(
        rel, [r["return_path"] for r in rows], n=1, cutoff=0.55)
    return close[0] if close else None


def import_generated_panels(workspace_id: str, source_path,
                            workspace_base=None) -> dict:
    """Import Muse's return zip/folder of generated panels.

    Validates filenames against the manifest, saves each panel through
    the shared save_panel logic (normalized to the expected .png),
    stitches sheets, and reports missing / extra-or-renamed /
    duplicate / rejected files instead of failing silently or
    guessing. Imported panels become verification status
    "pending_review" — never auto-passed; scores live in Muse's
    VERIFICATION_NOTES.md and the final verdict is recorded with
    verify_record on Samuel's side.
    """
    base = resolve_workspace(workspace_id, workspace_base)
    workspace_id = str(workspace_id or base.name)
    source = Path(str(source_path or ""))
    if not str(source_path or "").strip():
        raise PipelineError("zip_path (or folder path) is required: "
                            "Muse's *-generated-panels.zip return.")
    sheet, manifest, spec_data, todos = refresh_manifest(base)
    rows = _panel_rows(manifest)
    entries, rejected = _read_import_entries(source)

    notes_texts, returned_spec, spec_report = [], None, None
    imported, extra, duplicates = [], [], []
    seen_panels: dict[tuple, str] = {}
    for rel in sorted(entries):
        data = entries[rel]
        name = Path(rel).name.lower()
        if name in RECOGNISED_DOCS or rel.lower().endswith(
                ("verification_notes.md", "verification_notes.txt")):
            if name.startswith("verification_notes"):
                notes_texts.append((rel, data.decode("utf-8",
                                                     errors="replace")))
            elif name == "master_sheet.json":
                try:
                    returned_spec = json.loads(data.decode("utf-8"))
                except Exception as exc:
                    rejected.append({"file": rel,
                                     "reason": f"invalid JSON: {exc}"})
            continue
        if Path(rel).suffix.lower() not in IMAGE_EXTS:
            extra.append({"file": rel, "reason": "not a panel image",
                          "suggestion": None})
            continue
        row = _match_panel(rel, rows)
        if row is None:
            extra.append({"file": rel,
                          "reason": "extra or renamed — filename does "
                                    "not match any manifest panel",
                          "suggestion": _suggestion(rel, rows)})
            continue
        key = (row["sheet_id"], row["panel_id"])
        if key in seen_panels:
            duplicates.append({"file": rel, "panel": row["return_path"],
                               "kept": seen_panels[key]})
            continue
        try:
            saved = save_panel_bytes(base, row["sheet_id"],
                                     row["panel_id"], data,
                                     normalize_png=True)
        except PipelineError as exc:
            rejected.append({"file": rel, "reason": str(exc)})
            continue
        seen_panels[key] = rel
        imported.append({**row, "imported_from": rel, "saved_to": saved})

    # Returned spec: only adopt when it fills a template (or matches)
    # AND keeps the same sheet ids the panels were named for.
    if returned_spec is not None:
        try:
            new_sheet = validate_master_sheet(returned_spec)
            new_manifest = build_sheet_manifest(new_sheet, base)
            same_ids = ([s["sheet_id"] for s in new_manifest["sheets"]]
                        == [s["sheet_id"] for s in manifest["sheets"]])
            if todos and not todo_fields(new_sheet) and same_ids:
                write_json(base / "02_metadata" / "master_sheet.json",
                           new_sheet.to_dict())
                sheet, manifest, spec_data, todos = refresh_manifest(base)
                rows = _panel_rows(manifest)
                spec_report = {"imported": True,
                               "note": "filled spec adopted; sheet ids "
                                       "unchanged"}
            elif returned_spec == spec_data:
                spec_report = {"imported": False,
                               "note": "returned spec identical to current"}
            else:
                spec_report = {
                    "imported": False,
                    "note": "returned spec NOT adopted (current spec "
                            "already filled, or sheet ids would change "
                            "and orphan panel filenames) — review it "
                            "manually, never overwritten silently"}
        except SchemaError as exc:
            spec_report = {"imported": False,
                           "note": f"returned spec invalid: {exc}"}

    # Verification: imported panels -> pending_review, never auto-pass.
    log = init_verification_log(base, manifest)
    imported_keys = {(r["sheet_id"], r["panel_id"]) for r in imported}
    for entry in log.get("panels", []):
        if (entry["sheet_id"], entry["panel_id"]) in imported_keys:
            entry["status"] = "pending_review"
            entry["checks"] = {n: "pending" for n in VERIFICATION_CHECKS}
            entry["scores"] = {n: None for n in VERIFICATION_CHECKS}
            entry["score_average"] = None
            entry["candidate"] = next(
                r["saved_to"] for r in imported
                if r["sheet_id"] == entry["sheet_id"]
                and r["panel_id"] == entry["panel_id"])
            entry["correction_note"] = (
                "Imported from Muse generation handoff — pending "
                "review. Scores/verdict in VERIFICATION_NOTES.md; "
                "record the final verdict with verify_record.")
            entry["updated_at"] = _now()
    log["summary"] = summarise_log(log)
    write_json(base / "02_metadata" / "verification_log.json", log)

    notes_path = None
    if notes_texts:
        notes_path = base / "02_metadata" / "claude_verification_notes.md"
        notes_path.write_text(
            "\n\n".join(f"<!-- from {name} -->\n{text}"
                        for name, text in notes_texts), encoding="utf-8")

    palette = list((sheet.lighting_spec.get("dominant_hex_palette")
                    if sheet else []) or [])
    stitched = stitch_sheets(base, manifest, palette)
    report_path = None
    if not workspace_base:
        from report import build_report
        report_path = str(build_report(workspace_id))

    missing_from_return = [r["return_path"] for r in rows
                           if (r["sheet_id"], r["panel_id"])
                           not in imported_keys]
    still_missing = [f"{sheet_id}/{panel_id}"
                     for sheet_id, panels
                     in stitched["missing_panels"].items()
                     for panel_id in panels]
    return {
        "ok": True, "workspace_id": workspace_id,
        "source": str(source),
        "imported": imported, "imported_count": len(imported),
        "missing_from_return": missing_from_return,
        "still_missing_after_import": still_missing,
        "extra_or_renamed": extra, "duplicates": duplicates,
        "rejected": rejected,
        "verification_notes": (str(notes_path) if notes_path else None),
        "spec": spec_report,
        "verification_status": "pending_review",
        "verification_summary": log["summary"],
        "stitched_sheets": stitched["images"],
        "report_path": report_path,
        "next_step": ("Record each verdict with verify_record using "
                      "Muse's scores in VERIFICATION_NOTES.md "
                      "(pending-review is NOT a pass), regenerate or "
                      "flag NOT EXACT anything drifting, then "
                      "build_asset_library + rigs. " + EXACTNESS_RULE),
    }
