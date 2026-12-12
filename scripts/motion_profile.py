"""Per-frame motion profile of a reference video (developer tool, local only).

Usage: python -I scripts/motion_profile.py <video> <out.json>

Measures, per frame pair on a downscaled copy:
  - global camera motion: median optical-flow magnitude (px at 270 px width)
  - frame change: mean absolute difference (detects held frames / animating on twos)
Then summarises static vs moving camera, whip events, hold runs and duplicate frames.
"""
import json
import sys

import cv2
import numpy as np

src, out = sys.argv[1], sys.argv[2]
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
W = 270
prev = None
rows = []
i = 0
while True:
    ok, frame = cap.read()
    if not ok:
        break
    h = int(frame.shape[0] * W / frame.shape[1])
    small = cv2.resize(frame, (W, h), interpolation=cv2.INTER_AREA)
    # Ignore the caption band (centre, ~55-65% height) so captions don't count as motion.
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    mask = np.ones_like(gray, dtype=bool)
    mask[int(h * 0.50):int(h * 0.68), :] = False
    if prev is not None:
        flow = cv2.calcOpticalFlowFarneback(prev, gray, None, 0.5, 3, 15, 3, 5, 1.2, 0)
        mag = np.linalg.norm(flow, axis=2)[mask]
        dx = float(np.median(flow[..., 0][mask]))
        dy = float(np.median(flow[..., 1][mask]))
        diff = float(np.mean(np.abs(gray.astype(np.int16) - prev.astype(np.int16))[mask]))
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
        rows.append({
            "t": round(i / fps, 3),
            "flow_med": round(float(np.median(mag)), 3),
            "flow_p90": round(float(np.percentile(mag, 90)), 3),
            "dx": round(dx, 3), "dy": round(dy, 3),
            "diff": round(diff, 3),
            "sat": round(float(hsv[..., 1].mean()), 1),
            "val": round(float(hsv[..., 2].mean()), 1),
        })
    prev = gray
    i += 1

flow_med = np.array([r["flow_med"] for r in rows])
diff = np.array([r["diff"] for r in rows])
cut = diff > 25  # hard cuts / flashes

static = (flow_med < 0.08) & ~cut
dup = diff < 0.35  # effectively identical consecutive frames
whip = (flow_med > 6.0) & ~cut

def runs(mask):
    out, start = [], None
    for k, v in enumerate(mask):
        if v and start is None:
            start = k
        if not v and start is not None:
            out.append((start, k - start)); start = None
    if start is not None:
        out.append((start, len(mask) - start))
    return out

whip_events = [{"t": rows[s]["t"], "frames": n} for s, n in runs(whip) if n >= 1]
hold_runs = [n for _, n in runs(dup)]
summary = {
    "fps": fps,
    "frames": len(rows) + 1,
    "duration_s": round((len(rows) + 1) / fps, 2),
    "hard_cuts_or_flashes": int(cut.sum()),
    "camera_static_pct": round(100 * static.mean(), 1),
    "camera_moving_pct": round(100 * (~static & ~cut).mean(), 1),
    "duplicate_frame_pct": round(100 * dup.mean(), 1),
    "median_hold_run_frames": float(np.median(hold_runs)) if hold_runs else 0,
    "whip_events": whip_events,
    "whips_per_minute": round(len(whip_events) / ((len(rows) + 1) / fps / 60), 1),
    "flow_median_px": round(float(np.median(flow_med)), 3),
    "mean_saturation": round(float(np.mean([r["sat"] for r in rows])), 1),
    "mean_value": round(float(np.mean([r["val"] for r in rows])), 1),
}
json.dump({"summary": summary, "frames": rows}, open(out, "w"), indent=1)
print(json.dumps(summary, indent=1))
