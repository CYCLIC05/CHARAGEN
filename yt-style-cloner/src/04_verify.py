"""Stage 4 — verification: per-panel source comparison + similarity metrics.

The required check is the agent/human source comparison logged per panel
in 02_metadata/verification_log.json (see sheet_set.py; CLI:
`main.py verify-log <id> record|status`). Rule: every expression keeps
the face features (mustache, hair, glasses). This module's numeric
metrics support that check; they never replace it.

Similarity metrics, honestly labelled:

Metrics, honestly labelled:
  histogram (default, no extra deps): colour-histogram intersection, 0..1.
    A local sanity proxy for palette/mood drift — NOT identity verification.
  clip: CLIP image embeddings, if torch + transformers are installed.
  arcface: InsightFace face embeddings, if insightface is installed.
Asking for clip/arcface without the packages installed is a clear error,
never a silent fallback dressed up as the real metric.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PipelineError, histogram_similarity, load_settings,
                    workspace_for, write_json)


def clip_similarity(a: Path, b: Path) -> float:
    try:
        import torch
        from PIL import Image
        from transformers import CLIPModel, CLIPProcessor
    except ImportError:
        raise PipelineError(
            "CLIP verification needs torch + transformers: "
            "pip install torch transformers  (large download). "
            "Or use --metric histogram for the local colour check.")
    model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
    processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
    inputs = processor(images=[Image.open(a).convert("RGB"),
                               Image.open(b).convert("RGB")], return_tensors="pt")
    with torch.no_grad():
        embeds = model.get_image_features(**inputs)
    embeds = embeds / embeds.norm(dim=-1, keepdim=True)
    return float((embeds[0] @ embeds[1]).item())


def arcface_similarity(a: Path, b: Path) -> float:
    try:
        import numpy as np
        from insightface.app import FaceAnalysis
        from PIL import Image
    except ImportError:
        raise PipelineError(
            "ArcFace verification needs insightface: pip install insightface onnxruntime. "
            "Or use --metric histogram / clip.")
    app = FaceAnalysis(name="buffalo_l")
    app.prepare(ctx_id=-1)
    embeddings = []
    for path in (a, b):
        faces = app.get(np.asarray(Image.open(path).convert("RGB"))[:, :, ::-1])
        if not faces:
            raise PipelineError(f"No face detected in {path} — ArcFace cannot score it.")
        embeddings.append(faces[0].normed_embedding)
    return float(embeddings[0] @ embeddings[1])


def verify(video_id: str, candidate: str, reference: str | None = None,
           metric: str = "auto", settings: dict | None = None,
           panel: str | None = None) -> dict:
    settings = settings or load_settings()
    cfg = settings.get("verify") or {}
    base = workspace_for(video_id, settings)
    candidate_path = Path(candidate)
    if not candidate_path.exists():
        raise PipelineError(f"Candidate image not found: {candidate}")
    if reference:
        reference_path = Path(reference)
    else:
        frames = sorted((base / "01_raw_frames").glob("keyframe_*.jpg"))
        if not frames:
            raise PipelineError("No keyframes to verify against — run stage 1, "
                                "or pass --reference.")
        reference_path = frames[0]
    if not reference_path.exists():
        raise PipelineError(f"Reference image not found: {reference_path}")

    chosen = metric if metric != "auto" else cfg.get("metric", "auto")
    if chosen == "auto":
        chosen = "histogram"
    if chosen == "histogram":
        score = histogram_similarity(reference_path, candidate_path)
        note = "Colour-histogram intersection (local proxy, not identity verification)."
    elif chosen == "clip":
        score = clip_similarity(reference_path, candidate_path)
        note = "CLIP image-embedding cosine similarity."
    elif chosen == "arcface":
        score = arcface_similarity(reference_path, candidate_path)
        note = "ArcFace face-embedding cosine similarity."
    else:
        raise PipelineError(f"Unknown metric {chosen!r} (auto|histogram|clip|arcface)")

    threshold = float(cfg.get("similarity_threshold", 0.75))
    report = {"video_id": video_id, "reference": str(reference_path),
              "candidate": str(candidate_path), "metric": chosen,
              "score": round(score, 4), "threshold": threshold,
              "passed": score >= threshold, "note": note}
    write_json(base / "02_metadata" / "verify_report.json", report)
    if panel:
        # panel is "<sheet_id>/<panel_id>": log the numeric verdict into
        # the per-panel source-comparison log as supporting evidence.
        if "/" not in panel:
            raise PipelineError("--panel must be <sheet_id>/<panel_id>, "
                                "e.g. character_officer/hero")
        sheet_id, panel_id = panel.split("/", 1)
        from sheet_set import record_verification
        log = record_verification(
            base, sheet_id, panel_id,
            "pass" if report["passed"] else "fail",
            correction_note="" if report["passed"] else
            f"{chosen} similarity {report['score']} below threshold "
            f"{threshold} vs {reference_path.name}; compare against the "
            "source keyframe (face features, outfit, proportions, "
            "palette, medium) and regenerate this panel only.",
            candidate=str(candidate_path))
        report["verification_summary"] = log["summary"]
    return report


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Stage 4: verify sheet vs reference")
    parser.add_argument("video_id")
    parser.add_argument("candidate", help="generated sheet/panel image to check")
    parser.add_argument("--reference", help="reference frame (default: first keyframe)")
    parser.add_argument("--metric", default="auto",
                        choices=["auto", "histogram", "clip", "arcface"])
    parser.add_argument("--panel",
                        help="<sheet_id>/<panel_id> to also log the verdict "
                             "into verification_log.json")
    args = parser.parse_args(argv)
    try:
        report = verify(args.video_id, args.candidate, args.reference,
                        args.metric, panel=args.panel)
    except PipelineError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    verdict = "PASS" if report["passed"] else "FAIL"
    print(f"{verdict}: {report['metric']} similarity {report['score']} "
          f"(threshold {report['threshold']})")
    print(report["note"])
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
