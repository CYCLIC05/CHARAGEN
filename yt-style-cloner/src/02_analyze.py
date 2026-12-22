"""Stage 2 — build master_sheet.json from keyframes.

Modes:
  manual  (default, no keys): writes a fill-in template prefilled with the
          extracted palette. Edit it by hand, or paste the keyframes +
          prompts/01_vlm_analyzer.txt to any vision model / agent (e.g.
          Muse) and save the JSON it returns.
  gemini / openai: calls the VLM API with structured-JSON instructions.
          Keys come from environment variables only.
  validate: check an existing master_sheet.json against the schema.
"""
from __future__ import annotations

import argparse
import base64
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PipelineError, load_prompt, load_settings, read_json,
                    require_env, workspace_for, write_json)
from config.schemas import SchemaError, template_sheet, todo_fields, validate_master_sheet


def keyframe_paths(base: Path, limit: int) -> list[Path]:
    frames = sorted((base / "01_raw_frames").glob("keyframe_*.jpg"))
    if not frames:
        raise PipelineError(
            f"No keyframes in {base / '01_raw_frames'} — run stage 1 (ingest) first.")
    # Sharpest first if an ingest report exists, then restore scene order.
    report_path = base / "02_metadata" / "ingest_report.json"
    if report_path.exists():
        report = read_json(report_path)
        ranked = sorted(report.get("keyframes", []),
                        key=lambda k: k.get("sharpness", 0), reverse=True)[:limit]
        chosen = {Path(k["keyframe"]).name for k in ranked}
        frames = [f for f in frames if f.name in chosen]
    return frames[:limit]


def _extract_json(text: str) -> dict:
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise PipelineError(f"VLM did not return JSON. Raw reply starts: {text[:300]!r}")
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError as exc:
        raise PipelineError(f"VLM returned invalid JSON ({exc}). Raw reply starts: {text[:300]!r}")


def analyze_gemini(frames: list[Path], model: str) -> dict:
    import requests

    key = require_env("GEMINI_API_KEY", "GOOGLE_API_KEY", purpose="Gemini VLM analysis")
    parts = [{"text": load_prompt("01_vlm_analyzer.txt")}]
    for frame in frames:
        parts.append({"inline_data": {
            "mime_type": "image/jpeg",
            "data": base64.b64encode(frame.read_bytes()).decode()}})
    url = (f"https://generativelanguage.googleapis.com/v1beta/models/"
           f"{model}:generateContent")
    response = requests.post(
        url, headers={"x-goog-api-key": key, "Content-Type": "application/json"},
        json={"contents": [{"parts": parts}],
              "generationConfig": {"responseMimeType": "application/json"}},
        timeout=180)
    if response.status_code != 200:
        raise PipelineError(f"Gemini API error {response.status_code}: {response.text[:500]}")
    try:
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError):
        raise PipelineError(f"Unexpected Gemini response shape: {response.text[:500]}")
    return _extract_json(text)


def analyze_openai(frames: list[Path], model: str) -> dict:
    import requests

    key = require_env("OPENAI_API_KEY", purpose="OpenAI VLM analysis")
    content = [{"type": "text", "text": load_prompt("01_vlm_analyzer.txt")}]
    for frame in frames:
        b64 = base64.b64encode(frame.read_bytes()).decode()
        content.append({"type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{b64}"}})
    response = requests.post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        json={"model": model,
              "messages": [{"role": "user", "content": content}],
              "response_format": {"type": "json_object"}},
        timeout=180)
    if response.status_code != 200:
        raise PipelineError(f"OpenAI API error {response.status_code}: {response.text[:500]}")
    try:
        text = response.json()["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise PipelineError(f"Unexpected OpenAI response shape: {response.text[:500]}")
    return _extract_json(text)


def analyze(video_id: str, provider: str = "manual",
            settings: dict | None = None, force: bool = False) -> dict:
    settings = settings or load_settings()
    cfg = settings.get("analysis") or {}
    base = workspace_for(video_id, settings)
    sheet_path = base / "02_metadata" / "master_sheet.json"

    if provider == "validate":
        if not sheet_path.exists():
            raise PipelineError(f"No master_sheet.json at {sheet_path} yet.")
        sheet = validate_master_sheet(read_json(sheet_path))
        return {"path": str(sheet_path), "sheet": sheet.to_dict(),
                "todo_fields": todo_fields(sheet), "hybrid": sheet.is_hybrid}

    if sheet_path.exists() and not force:
        raise PipelineError(
            f"{sheet_path} already exists — refusing to overwrite your edits. "
            "Pass --force to regenerate it.")

    if provider == "manual":
        palette = None
        lut = base / "03_reference_sheets" / "lighting_lut.json"
        if lut.exists():
            palette = read_json(lut).get("dominant_hex_palette")
        data = template_sheet(palette)
        write_json(sheet_path, data)
        return {"path": str(sheet_path), "sheet": data,
                "todo_fields": todo_fields(validate_master_sheet(data)),
                "next_step": ("Fill in every TODO field (by hand, or give the "
                              "keyframes + prompts/01_vlm_analyzer.txt to a vision "
                              "model/agent and save its JSON here), set the two "
                              "medium fields, then run: analyze --provider validate")}

    frames = keyframe_paths(base, int(cfg.get("max_frames_to_vlm", 5)))
    if provider == "gemini":
        data = analyze_gemini(frames, cfg.get("gemini_model", "gemini-2.5-pro"))
    elif provider == "openai":
        data = analyze_openai(frames, cfg.get("openai_model", "gpt-4o"))
    else:
        raise PipelineError(f"Unknown provider {provider!r} (manual|gemini|openai|validate)")
    sheet = validate_master_sheet(data)  # strict: bad VLM output fails loudly
    write_json(sheet_path, sheet.to_dict())
    return {"path": str(sheet_path), "sheet": sheet.to_dict(),
            "todo_fields": todo_fields(sheet), "hybrid": sheet.is_hybrid,
            "frames_sent": [str(f) for f in frames]}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Stage 2: keyframes -> master_sheet.json")
    parser.add_argument("video_id")
    parser.add_argument("--provider", default="manual",
                        choices=["manual", "gemini", "openai", "validate"])
    parser.add_argument("--force", action="store_true", help="overwrite existing sheet")
    args = parser.parse_args(argv)
    try:
        result = analyze(args.video_id, args.provider, force=args.force)
    except (PipelineError, SchemaError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"master_sheet.json: {result['path']}")
    if result.get("todo_fields"):
        print(f"Still TODO ({len(result['todo_fields'])}): "
              + ", ".join(result["todo_fields"]))
    else:
        print("Schema valid, no TODO fields.")
    if result.get("next_step"):
        print(result["next_step"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
