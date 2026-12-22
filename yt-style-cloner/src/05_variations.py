"""Stage 5 — controlled variations: new action/camera, locked style.

Renders one prompt per variation from prompts/04_variation_builder.txt into
04_variations/ (plus a JSON manifest). With --provider openai|comfyui it also
generates each variation image using the character sheet as reference;
without a provider you get ready-to-paste prompts, nothing faked.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PipelineError, load_prompt, load_settings, load_stage,
                    render_prompt, workspace_for, write_json)
from config.schemas import SchemaError

generate_sheets = load_stage("03_generate_sheets.py")


def slugify(text: str, limit: int = 40) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return (slug[:limit].strip("-") or "variation")


def variations(video_id: str, actions: list[str], camera: str = "eye-level medium shot",
               provider: str = "none", settings: dict | None = None) -> dict:
    if not actions:
        raise PipelineError("Give at least one --action, e.g. --action 'running, laughing'.")
    settings = settings or load_settings()
    cfg = settings.get("generation") or {}
    base = workspace_for(video_id, settings)
    sheet = generate_sheets.load_sheet(base)
    data = sheet.to_dict()
    template = load_prompt("04_variation_builder.txt")
    out_dir = base / "04_variations"

    entries = []
    for i, action in enumerate(actions):
        prompt = render_prompt(template, data, extra={
            "new_action_and_expression": action,
            "new_camera_angle": camera})
        stem = f"variation_{i:02d}_{slugify(action)}"
        prompt_path = out_dir / f"{stem}_prompt.txt"
        prompt_path.write_text(prompt + "\n", encoding="utf-8")
        entry = {"action": action, "camera": camera,
                 "prompt_path": str(prompt_path), "image_path": None}
        if provider != "none":
            reference = base / "03_reference_sheets" / "char_sheet.png"
            if not reference.exists():
                frames = sorted((base / "01_raw_frames").glob("keyframe_*.jpg"))
                if not frames:
                    raise PipelineError("No character sheet or keyframe to anchor "
                                        "variations — run stages 1 and 3 first.")
                reference = frames[0]
            image_path = out_dir / f"{stem}.png"
            if provider == "openai":
                generate_sheets.generate_openai(
                    prompt, reference, image_path,
                    cfg.get("openai_image_model", "gpt-image-1"),
                    cfg.get("image_size", "1024x1024"))
            elif provider == "comfyui":
                generate_sheets.generate_comfyui(
                    prompt, image_path, cfg.get("comfyui_workflow", ""),
                    int(cfg.get("comfyui_timeout_s", 600)))
            else:
                raise PipelineError(f"Unknown provider {provider!r} (none|comfyui|openai)")
            entry["image_path"] = str(image_path)
        entries.append(entry)

    manifest = {"video_id": video_id, "provider": provider,
                "hybrid": sheet.is_hybrid, "variations": entries}
    write_json(out_dir / "variations_manifest.json", manifest)
    return manifest


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Stage 5: controlled variations")
    parser.add_argument("video_id")
    parser.add_argument("--action", action="append", required=True,
                        help="new action/expression; repeat for more variations")
    parser.add_argument("--camera", default="eye-level medium shot")
    parser.add_argument("--provider", default="none",
                        choices=["none", "comfyui", "openai"])
    args = parser.parse_args(argv)
    try:
        manifest = variations(args.video_id, args.action, args.camera, args.provider)
    except (PipelineError, SchemaError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    for entry in manifest["variations"]:
        print(f"  {entry['action']!r} -> {entry['image_path'] or entry['prompt_path']}")
    if args.provider == "none":
        print("Prompts only (no provider). Paste each prompt with your character "
              "sheet + environment plate into your image tool, or re-run with "
              "--provider openai|comfyui.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
