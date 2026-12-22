"""Stage 1 — ingest a video (local file, image/frame folder, or YouTube URL),
detect scenes, keep the sharpest keyframe per scene, cluster keyframes by
recurring location, extract crop candidates + palette, and write the
agent_task.md packet for the Antigravity agent.

Local files work with ffmpeg only. YouTube URLs need yt-dlp (in
requirements.txt), downloads are capped at <=1080p, and only work for
videos you own or may use. Scene detection uses colour-histogram cuts.
Sharpness is Laplacian variance via numpy — no OpenCV needed.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import (PipelineError, dominant_palette, histogram, load_settings,
                    palette_swatch_image, sharpness, workspace_for, write_json)

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}


def _run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True)


def _require_ffmpeg() -> None:
    if not shutil.which("ffmpeg"):
        raise PipelineError(
            "ffmpeg is not installed or not on PATH. Install it "
            "(https://ffmpeg.org/download.html), then re-run. "
            "Image/frame-folder inputs work without ffmpeg.")


def video_id_from(source: str) -> str:
    match = re.search(r"(?:v=|youtu\.be/|shorts/)([A-Za-z0-9_-]{6,})", source)
    if match:
        return match.group(1)
    return re.sub(r"[^A-Za-z0-9._-]", "_", Path(source).stem) or "video"


def download_youtube(url: str, dest_dir: Path, max_height: int = 1080) -> Path:
    """Download with yt-dlp, capped at <=max_height (Shorts included)."""
    from youtube_input import download_video
    return download_video(url, dest_dir, max_height=max_height)


def probe_duration(video: Path) -> float | None:
    if not shutil.which("ffprobe"):
        return None
    result = _run(["ffprobe", "-v", "quiet", "-print_format", "json",
                   "-show_format", str(video)])
    try:
        return float(json.loads(result.stdout)["format"]["duration"])
    except Exception:
        return None


def sample_candidates(video: Path, dest: Path, sample_fps: float,
                      max_candidates: int) -> list[Path]:
    _require_ffmpeg()
    dest.mkdir(parents=True, exist_ok=True)
    duration = probe_duration(video)
    fps = sample_fps
    if duration and duration * fps > max_candidates:
        fps = max_candidates / duration
    result = _run(["ffmpeg", "-y", "-v", "error", "-i", str(video),
                   "-vf", f"fps={fps:.4f}", "-q:v", "2",
                   str(dest / "cand_%05d.jpg")])
    frames = sorted(dest.glob("cand_*.jpg"))
    if result.returncode != 0 or not frames:
        raise PipelineError(f"ffmpeg could not extract frames from {video}:\n"
                            f"{result.stderr[-800:]}")
    return frames


def detect_scenes(frames: list[Path], threshold: float) -> list[list[Path]]:
    """Group sampled frames into scenes. PySceneDetect if present is not
    required: histogram distance between consecutive frames finds cuts."""
    if not frames:
        return []
    scenes: list[list[Path]] = [[frames[0]]]
    prev = histogram(frames[0])
    for frame in frames[1:]:
        current = histogram(frame)
        import numpy as np
        distance = 1.0 - float(np.minimum(prev, current).sum() / 3.0)
        if distance >= threshold:
            scenes.append([frame])
        else:
            scenes[-1].append(frame)
        prev = current
    return scenes


def pick_keyframes(scenes: list[list[Path]], max_keyframes: int,
                   min_sharpness: float) -> list[dict]:
    picks = []
    for index, scene in enumerate(scenes):
        scored = sorted(((sharpness(f), f) for f in scene), reverse=True)
        best_score, best = scored[0]
        picks.append({"scene": index, "source_frame": str(best),
                      "sharpness": round(best_score, 2),
                      "blurry": best_score < min_sharpness,
                      "candidates_in_scene": len(scene)})
    # Keep the sharpest scenes if there are more scenes than the cap,
    # but preserve original scene order in the output.
    if len(picks) > max_keyframes:
        keep = sorted(picks, key=lambda p: p["sharpness"], reverse=True)[:max_keyframes]
        picks = sorted(keep, key=lambda p: p["scene"])
    return picks


def cluster_keyframes(keyframes: list[dict], threshold: float = 0.62) -> list[dict]:
    """Group keyframes by recurring location (histogram similarity).

    Best-match against each cluster's running centroid histogram (the
    centroid moves as members join, so day/night or camera-shifted
    returns to one location still group). The old first-match against a
    fixed representative at 0.72 over-split badly on the Ricks Clips
    live test (10 clusters from 12 keyframes of ~3 locations); 0.62
    with best-match + centroid gives 4 clusters on those same frames.
    A final merge pass joins clusters whose centroids resemble each
    other at >= threshold + 0.08 (centroid-centroid similarity runs
    higher than member similarity, hence the stricter bar).
    Labels are location_01, location_02, ... in first-appearance order;
    the agent renames them from what it sees (e.g. "castle wall at night").
    """
    import numpy as np

    def similarity(a, b) -> float:
        return float(np.minimum(a, b).sum() / 3.0)

    clusters: list[dict] = []
    for keyframe in keyframes:
        hist = histogram(keyframe["keyframe"])
        placed, best = None, -1.0
        for cluster in clusters:
            score = similarity(cluster["_hist"], hist)
            if score > best:
                placed, best = cluster, score
        if placed is None or best < threshold:
            placed = {"label": "", "keyframes": [], "scenes": [],
                      "_hist": hist.astype(float)}
            clusters.append(placed)
        else:
            n = len(placed["keyframes"])
            placed["_hist"] = placed["_hist"] + (hist - placed["_hist"]) / (n + 1)
        placed["keyframes"].append(keyframe["keyframe"])
        placed["scenes"].append(keyframe["scene"])
        keyframe["_cluster_ref"] = placed

    # Merge pass: reunite clusters that drifted apart early on.
    merge_threshold = min(threshold + 0.08, 0.95)
    merged = True
    while merged and len(clusters) > 1:
        merged = False
        for i in range(len(clusters)):
            for j in range(i + 1, len(clusters)):
                if similarity(clusters[i]["_hist"],
                              clusters[j]["_hist"]) >= merge_threshold:
                    a, b = clusters[i], clusters[j]
                    na, nb = len(a["keyframes"]), len(b["keyframes"])
                    a["_hist"] = (a["_hist"] * na + b["_hist"] * nb) / (na + nb)
                    a["keyframes"].extend(b["keyframes"])
                    a["scenes"].extend(b["scenes"])
                    for keyframe in keyframes:
                        if keyframe.get("_cluster_ref") is b:
                            keyframe["_cluster_ref"] = a
                    del clusters[j]
                    merged = True
                    break
            if merged:
                break

    # Order members by scene, label in first-appearance order.
    for cluster in clusters:
        order = sorted(range(len(cluster["scenes"])),
                       key=lambda k: cluster["scenes"][k])
        cluster["keyframes"] = [cluster["keyframes"][k] for k in order]
        cluster["scenes"] = [cluster["scenes"][k] for k in order]
    clusters.sort(key=lambda c: c["scenes"][0] if c["scenes"] else 0)
    for index, cluster in enumerate(clusters, start=1):
        cluster["label"] = f"location_{index:02d}"
        cluster.pop("_hist", None)
    for keyframe in keyframes:
        keyframe["cluster"] = keyframe.pop("_cluster_ref")["label"]
    return clusters


def crop_candidates(keyframe_path, out_dir: Path, count: int = 3) -> list[str]:
    """Character-crop candidates: square crops around the highest
    edge-density tiles (plus centre). Honest candidates for the agent to
    inspect — not a character detector."""
    import numpy as np
    from PIL import Image

    img = Image.open(keyframe_path).convert("RGB")
    grey = np.asarray(img.convert("L"), dtype=np.float64)
    if grey.shape[0] < 8 or grey.shape[1] < 8:
        return []
    edges = np.abs(np.diff(grey, axis=1, prepend=grey[:, :1])) + \
        np.abs(np.diff(grey, axis=0, prepend=grey[:1, :]))
    tiles_x, tiles_y = 4, 3
    th, tw = grey.shape[0] // tiles_y, grey.shape[1] // tiles_x
    scored = []
    for ty in range(tiles_y):
        for tx in range(tiles_x):
            tile = edges[ty * th:(ty + 1) * th, tx * tw:(tx + 1) * tw]
            scored.append((float(tile.mean()), tx, ty))
    scored.sort(reverse=True)
    side = min(img.width, img.height)
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = Path(keyframe_path).stem
    paths = []
    centres = [(img.width // 2, img.height // 2)]
    for _score, tx, ty in scored:
        centres.append(((tx * tw + tw // 2), (ty * th + th // 2)))
    seen = set()
    for cx, cy in centres:
        if len(paths) >= count:
            break
        left = max(0, min(img.width - side, cx - side // 2))
        top = max(0, min(img.height - side, cy - side // 2))
        if (left, top) in seen:
            continue
        seen.add((left, top))
        dest = out_dir / f"{stem}_crop_{len(paths):02d}.jpg"
        img.crop((left, top, left + side, top + side)).save(dest, quality=92)
        paths.append(str(dest))
    return paths


def ingest(source: str, settings: dict | None = None,
           video_id: str | None = None, title: str | None = None,
           channel: str | None = None) -> dict:
    settings = settings or load_settings()
    cfg = settings.get("ingest") or {}
    vid = video_id or video_id_from(source)
    base = workspace_for(vid, settings)
    frames_dir = base / "01_raw_frames"

    path = Path(source)
    if source.startswith(("http://", "https://")):
        video = download_youtube(source, base / "00_source",
                                 int((settings.get("youtube") or {})
                                     .get("max_height", 1080)))
        candidates = sample_candidates(video, base / "_candidates",
                                       float(cfg.get("sample_fps", 2.0)),
                                       int(cfg.get("max_candidates", 240)))
    elif path.is_dir():
        candidates = sorted(p for p in path.iterdir()
                            if p.suffix.lower() in IMAGE_EXTS)
        if not candidates:
            raise PipelineError(f"No image frames found in folder {path}")
    elif path.is_file() and path.suffix.lower() in IMAGE_EXTS:
        candidates = [path]
    elif path.is_file() and path.suffix.lower() in VIDEO_EXTS:
        candidates = sample_candidates(path, base / "_candidates",
                                       float(cfg.get("sample_fps", 2.0)),
                                       int(cfg.get("max_candidates", 240)))
    else:
        raise PipelineError(
            f"Input not found or unsupported: {source}\n"
            "Pass a local video file, an image, a folder of frames, or a YouTube URL.")

    scenes = detect_scenes(candidates, float(cfg.get("scene_threshold", 0.35)))
    picks = pick_keyframes(scenes, int(cfg.get("max_keyframes", 12)),
                           float(cfg.get("min_sharpness", 5.0)))

    keyframes = []
    for i, pick in enumerate(picks):
        dest = frames_dir / f"keyframe_{i:03d}.jpg"
        from PIL import Image
        Image.open(pick["source_frame"]).convert("RGB").save(dest, quality=92)
        pick = {**pick, "keyframe": str(dest)}
        keyframes.append(pick)

    palette = dominant_palette([k["keyframe"] for k in keyframes], colours=5)
    write_json(base / "03_reference_sheets" / "lighting_lut.json",
               {"dominant_hex_palette": palette,
                "source": "dominant colours across sharpest keyframes (local extraction)"})
    palette_swatch_image(palette, base / "03_reference_sheets" / "palette_swatches.png")

    # Recurring-location clusters + per-cluster folders + palettes.
    clusters = cluster_keyframes(
        keyframes, float(cfg.get("cluster_threshold", 0.62)))
    from PIL import Image as _Image
    for cluster in clusters:
        cluster_dir = frames_dir / "clusters" / cluster["label"]
        cluster_dir.mkdir(parents=True, exist_ok=True)
        for keyframe_path in cluster["keyframes"]:
            _Image.open(keyframe_path).convert("RGB").save(
                cluster_dir / Path(keyframe_path).name, quality=92)
        cluster["palette"] = dominant_palette(cluster["keyframes"], colours=5)
        cluster["folder"] = str(cluster_dir)

    # Character-crop candidates per keyframe.
    crops = {}
    for keyframe in keyframes:
        crops[Path(keyframe["keyframe"]).name] = crop_candidates(
            keyframe["keyframe"], frames_dir / "crops",
            int(cfg.get("crops_per_keyframe", 3)))

    report = {"video_id": vid, "source": source, "workspace": str(base),
              "title": title, "channel": channel,
              "candidates_sampled": len(candidates), "scenes_detected": len(scenes),
              "keyframes": keyframes, "clusters": clusters, "crops": crops,
              "dominant_hex_palette": palette}
    write_json(base / "02_metadata" / "ingest_report.json", report)

    from sheet_set import write_agent_task
    report["agent_task"] = str(write_agent_task(base, ingest_report=report))
    return report


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Stage 1: ingest + keyframes + palette")
    parser.add_argument("source", help="local video/image/frame folder, or YouTube URL")
    parser.add_argument("--video-id", help="workspace name (default: from source)")
    args = parser.parse_args(argv)
    try:
        report = ingest(args.source, video_id=args.video_id)
    except PipelineError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"Workspace: {report['workspace']}")
    print(f"Scenes: {report['scenes_detected']}  Keyframes kept: {len(report['keyframes'])}")
    for k in report["keyframes"]:
        flag = "  (flagged blurry)" if k["blurry"] else ""
        print(f"  {k['keyframe']}  sharpness={k['sharpness']}{flag}")
    print(f"Palette: {' '.join(report['dominant_hex_palette'])}")
    for cluster in report.get("clusters", []):
        print(f"  cluster {cluster['label']}: "
              f"{len(cluster['keyframes'])} keyframe(s)")
    print(f"Agent packet: {report.get('agent_task')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
