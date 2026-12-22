"""Stage 3 — build the full sheet set and render every prompt.

Sheet set (Samuel's screenshot canvas): character sheet per recurring
character (hero, turnaround x4, expressions x4, signature detail, palette
bar), environment sheet per location (empty plate + angles), lighting
sheet, props sheet, branding sheet when a logo is present. Character and
environment mediums route independently (2D/3D/hybrid).

Providers:
  none    (default, no keys): renders full-sheet + per-panel prompts,
          writes sheet_manifest.json + verification_log.json +
          agent_task.md + report.html, stitches any panels already saved
          at the expected paths, and builds a keyframe contact sheet.
          In Antigravity the agent generates panels itself — see
          .agents/skills/youtube-style-cloner/SKILL.md.
  comfyui / openai: optional adapters that generate the character and
          environment full sheets directly (keys from env only).
Nothing here fakes a generated sheet: missing panels are reported.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PipelineError, load_prompt, load_settings, read_json,
                    render_prompt, require_env, stitch_character_sheet,
                    stitch_grid, unfilled_placeholders, workspace_for)
from sheet_set import (build_sheet_manifest, init_verification_log,
                       write_agent_task, write_sheet_prompts)
from config.schemas import SchemaError, todo_fields, validate_master_sheet


def load_sheet(base: Path):
    path = base / "02_metadata" / "master_sheet.json"
    if not path.exists():
        raise PipelineError(f"No master_sheet.json at {path} — run stage 2 (analyze) first.")
    return validate_master_sheet(read_json(path))


def render_sheet_prompts(base: Path) -> dict:
    """Build the sheet manifest and write every prompt file.

    2D/3D/hybrid routing: character and environment mediums independent.
    """
    sheet = load_sheet(base)
    manifest = build_sheet_manifest(sheet, base)
    written = write_sheet_prompts(manifest, base)
    prompts = {entry["sheet_id"]: entry["full_sheet_prompt"]
               for entry in manifest["sheets"]}
    # v1 aliases so older commands/docs keep working.
    first_character = next((e for e in manifest["sheets"]
                            if e["kind"] == "character"), None)
    first_environment = next((e for e in manifest["sheets"]
                              if e["kind"] == "environment"), None)
    if first_character:
        prompts["character_sheet"] = first_character["full_sheet_prompt"]
        written["prompt_paths"]["character_sheet"] = \
            written["prompt_paths"][first_character["sheet_id"]]
    if first_environment:
        prompts["environment_plate"] = first_environment["full_sheet_prompt"]
        written["prompt_paths"]["environment_plate"] = \
            written["prompt_paths"][first_environment["sheet_id"]]
    return {"sheet": sheet, "manifest": manifest, "prompts": prompts,
            "prompt_paths": written["prompt_paths"],
            "manifest_path": written["manifest_path"],
            "character_branch": sheet.character_branch,
            "environment_branch": sheet.environment_branch,
            "hybrid": sheet.is_hybrid, "todo_fields": todo_fields(sheet)}


def stitch_existing_panels(base: Path, manifest: dict,
                           palette: list[str]) -> dict:
    """Stitch panels the agent/user already saved at expected paths.

    Character sheets use the screenshot layout; other sheets a grid.
    Returns {sheet_id: path} plus missing panel ids per sheet.
    """
    images, missing = {}, {}
    for entry in manifest["sheets"]:
        present, absent = {}, []
        for panel in entry["panels"]:
            path = base / panel["expected_image"]
            if path.exists():
                present[panel["panel_id"]] = path
            else:
                absent.append(panel["panel_id"])
        missing[entry["sheet_id"]] = absent
        if not present:
            continue
        out = base / entry["output_image"]
        if entry["kind"] == "character":
            stitch_character_sheet(present, out, palette_hexes=palette)
        else:
            stitch_grid(list(present.values()), out, cell=(640, 640))
        images[entry["sheet_id"]] = str(out)
    return {"images": images, "missing_panels": missing}


def generate_openai(prompt: str, reference: Path, out_path: Path,
                    model: str, size: str) -> Path:
    import requests

    key = require_env("OPENAI_API_KEY", purpose="OpenAI image generation")
    with open(reference, "rb") as fh:
        response = requests.post(
            "https://api.openai.com/v1/images/edits",
            headers={"Authorization": f"Bearer {key}"},
            files={"image[]": (reference.name, fh, "image/jpeg")},
            data={"model": model, "prompt": prompt, "size": size},
            timeout=300)
    if response.status_code != 200:
        raise PipelineError(f"OpenAI image API error {response.status_code}: "
                            f"{response.text[:500]}")
    try:
        b64 = response.json()["data"][0]["b64_json"]
    except (KeyError, IndexError, TypeError):
        raise PipelineError(f"Unexpected OpenAI image response: {response.text[:500]}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(base64.b64decode(b64))
    return out_path


def generate_comfyui(prompt: str, out_path: Path, workflow_path: str,
                     timeout_s: int) -> Path:
    import requests

    base_url = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
    if not workflow_path:
        raise PipelineError(
            "ComfyUI generation needs your own API-format workflow: export one "
            "from ComfyUI (Save (API Format)), put {{PROMPT}} where the prompt "
            "text goes, and set generation.comfyui_workflow in config/settings.yaml.")
    workflow_file = Path(workflow_path)
    if not workflow_file.is_absolute():
        from common import PROJECT_ROOT
        workflow_file = PROJECT_ROOT / workflow_path
    if not workflow_file.exists():
        raise PipelineError(f"ComfyUI workflow file not found: {workflow_file}")
    workflow = json.loads(workflow_file.read_text(encoding="utf-8")
                          .replace("{{PROMPT}}", json.dumps(prompt)[1:-1]))
    try:
        queued = requests.post(f"{base_url}/prompt", json={"prompt": workflow},
                               timeout=30)
    except requests.RequestException as exc:
        raise PipelineError(f"Cannot reach ComfyUI at {base_url} ({exc}). "
                            "Start ComfyUI first, or set COMFYUI_URL.")
    if queued.status_code != 200:
        raise PipelineError(f"ComfyUI rejected the workflow: {queued.text[:500]}")
    prompt_id = queued.json()["prompt_id"]
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        history = requests.get(f"{base_url}/history/{prompt_id}", timeout=30).json()
        entry = history.get(prompt_id)
        if entry:
            for node in (entry.get("outputs") or {}).values():
                for image in node.get("images", []):
                    params = {"filename": image["filename"],
                              "subfolder": image.get("subfolder", ""),
                              "type": image.get("type", "output")}
                    blob = requests.get(f"{base_url}/view", params=params, timeout=60)
                    if blob.status_code == 200:
                        out_path.parent.mkdir(parents=True, exist_ok=True)
                        out_path.write_bytes(blob.content)
                        return out_path
            raise PipelineError("ComfyUI finished but produced no image output.")
        time.sleep(3)
    raise PipelineError(f"ComfyUI did not finish within {timeout_s}s (prompt {prompt_id}).")


def generate(video_id: str, provider: str = "none",
             settings: dict | None = None, panels: list[str] | None = None) -> dict:
    settings = settings or load_settings()
    cfg = settings.get("generation") or {}
    base = workspace_for(video_id, settings)
    rendered = render_sheet_prompts(base)
    manifest = rendered["manifest"]
    log = init_verification_log(base, manifest)
    palette = rendered["sheet"].lighting_spec.get("dominant_hex_palette", [])
    result = {"workspace": str(base), "provider": provider,
              "character_branch": rendered["character_branch"],
              "environment_branch": rendered["environment_branch"],
              "hybrid": rendered["hybrid"], "todo_fields": rendered["todo_fields"],
              "prompt_paths": rendered["prompt_paths"],
              "manifest_path": rendered["manifest_path"],
              "sheets": [e["sheet_id"] for e in manifest["sheets"]],
              "verification_summary": log["summary"], "images": {}}
    unfilled = {name: unfilled_placeholders(text)
                for name, text in rendered["prompts"].items()}
    result["unfilled_placeholders"] = {k: v for k, v in unfilled.items() if v}

    keyframes = sorted((base / "01_raw_frames").glob("keyframe_*.jpg"))
    if keyframes:
        contact = stitch_grid(keyframes,
                              base / "03_reference_sheets" / "keyframe_contact_sheet.png",
                              cell=(384, 384))
        result["images"]["keyframe_contact_sheet"] = str(contact)

    stitched = stitch_existing_panels(base, manifest, palette)
    result["images"].update(stitched["images"])
    result["missing_panels"] = stitched["missing_panels"]

    if panels:
        grid = stitch_grid(panels, base / "03_reference_sheets" / "char_sheet.png")
        result["images"]["char_sheet"] = str(grid)

    if provider != "none":
        if not keyframes:
            raise PipelineError("No keyframes to use as reference — run stage 1 first.")
        targets = {}
        for entry in manifest["sheets"]:
            if entry["kind"] in ("character", "environment"):
                targets[entry["sheet_id"]] = Path(entry["output_image"]).name
        for sheet_id, filename in targets.items():
            out_path = base / "03_reference_sheets" / filename
            prompt = rendered["prompts"][sheet_id]
            if provider == "openai":
                generate_openai(prompt, keyframes[0], out_path,
                                cfg.get("openai_image_model", "gpt-image-1"),
                                cfg.get("image_size", "1024x1024"))
            elif provider == "comfyui":
                generate_comfyui(prompt, out_path, cfg.get("comfyui_workflow", ""),
                                 int(cfg.get("comfyui_timeout_s", 600)))
            else:
                raise PipelineError(f"Unknown provider {provider!r} (none|comfyui|openai)")
            result["images"][sheet_id] = str(out_path)
    else:
        missing_total = sum(len(v) for v in result["missing_panels"].values())
        result["next_step"] = (
            "No image provider selected — this is the Antigravity-agent "
            "flow: follow agent_task.md / the youtube-style-cloner skill. "
            f"{missing_total} panel(s) still to generate at the expected "
            "paths in sheet_manifest.json, each from its prompt + source "
            "keyframe, then verify every panel against the source "
            "(face-features rule) and log it with verify-log. "
            "Or use --provider openai / comfyui for full sheets.")

    result["agent_task"] = str(write_agent_task(base, manifest=manifest))
    from report import build_report
    result["report"] = str(build_report(video_id, settings=settings))
    return result


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Stage 3: render prompts / generate sheets")
    parser.add_argument("video_id")
    parser.add_argument("--provider", default="none", choices=["none", "comfyui", "openai"])
    parser.add_argument("--panels", nargs="+", help="panel images to stitch into char_sheet.png")
    args = parser.parse_args(argv)
    try:
        result = generate(args.video_id, args.provider, panels=args.panels)
    except (PipelineError, SchemaError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"Routing: character={result['character_branch']} "
          f"environment={result['environment_branch']} hybrid={result['hybrid']}")
    print("Sheets: " + ", ".join(result["sheets"]))
    summary = result["verification_summary"]
    print(f"Verification: {summary['pass']} pass / {summary['fail']} fail / "
          f"{summary['pending']} pending of {summary['total']} panels")
    print(f"Report: {result['report']}")
    for name, path in result["prompt_paths"].items():
        print(f"  prompt[{name}]: {path}")
    for name, path in result["images"].items():
        print(f"  image[{name}]: {path}")
    if result["todo_fields"]:
        print("WARNING: master_sheet still has TODO fields: "
              + ", ".join(result["todo_fields"]))
    if result.get("next_step"):
        print(result["next_step"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
