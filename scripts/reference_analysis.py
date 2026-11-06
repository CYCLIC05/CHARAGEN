"""Measure video timing, shot changes, colour and image motion locally.

Measurements are observations of pixels, not semantic labels or model training.
"""
import argparse
import hashlib
import json
import math
import shutil
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np
from scenedetect import ContentDetector, detect


def probe(video):
    result = subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
        'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', str(video)],
        check=True, capture_output=True, text=True)
    return json.loads(result.stdout)


def analyze(video, output, crop=None, sample_fps=2.0, threshold=27.0):
    video = Path(video).resolve()
    output = Path(output).resolve()
    if not video.is_file():
        raise ValueError('Input video does not exist')
    if not 0 < sample_fps <= 10:
        raise ValueError('sample-fps must be between 0 and 10')
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):
        raise RuntimeError('FFmpeg and ffprobe must be on PATH')
    metadata = probe(video)
    stream = next(s for s in metadata['streams'] if s['codec_type'] == 'video')
    if crop:
        x, y, w, h = crop
        if min(x, y) < 0 or min(w, h) <= 0 or x+w > stream['width'] or y+h > stream['height']:
            raise ValueError('Crop is outside the source video')
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='creatorize-reference-') as temp:
        analysis_video = video
        if crop:
            x, y, w, h = crop
            analysis_video = Path(temp) / 'cropped.mp4'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(video), '-an',
                '-vf', f'crop={w}:{h}:{x}:{y}', '-c:v', 'libx264', '-preset', 'ultrafast',
                '-crf', '18', str(analysis_video)], check=True)
        cuts = detect(str(analysis_video), ContentDetector(threshold=threshold), show_progress=False)
        shots = [{'start_seconds': round(a.seconds, 3), 'end_seconds': round(b.seconds, 3)} for a, b in cuts]
        if not shots and float(metadata.get('format', {}).get('duration', 0)) > 0:
            shots = [{'start_seconds': 0.0, 'end_seconds': round(float(metadata['format']['duration']), 3)}]
        cap = cv2.VideoCapture(str(analysis_video))
        if not cap.isOpened():
            raise RuntimeError('OpenCV could not open the video')
        fps = cap.get(cv2.CAP_PROP_FPS)
        if not math.isfinite(fps) or fps <= 0:
            raise ValueError('Video has no usable frame rate')
        stride = max(1, round(fps / sample_fps))
        samples, thumbs, previous = [], [], None
        frame_number = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if frame_number % stride:
                frame_number += 1
                continue
            scale = min(1.0, 480 / frame.shape[1])
            frame = cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
            motion = None
            if previous is not None:
                flow = cv2.calcOpticalFlowFarneback(previous, gray, None, 0.5, 3, 15, 3, 5, 1.2, 0)
                magnitude = np.linalg.norm(flow, axis=2)
                motion = {'mean_px_per_sample': round(float(np.mean(magnitude)), 3),
                    'median_dx_px_per_sample': round(float(np.median(flow[..., 0])), 3),
                    'median_dy_px_per_sample': round(float(np.median(flow[..., 1])), 3)}
            t = round(frame_number / fps, 3)
            samples.append({'time_seconds': t, 'mean_luma': round(float(gray.mean()), 2),
                'mean_saturation': round(float(hsv[..., 1].mean()), 2), 'image_motion': motion})
            if len(thumbs) < 120 and frame_number % (stride * max(1, round(sample_fps))) == 0:
                thumb = cv2.resize(frame, (240, max(1, round(frame.shape[0] * 240 / frame.shape[1]))))
                cv2.putText(thumb, f'{t:.1f}s', (6, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 0), 3)
                cv2.putText(thumb, f'{t:.1f}s', (6, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)
                thumbs.append(thumb)
            previous = gray
            frame_number += 1
        cap.release()
    for shot in shots:
        shot['duration_seconds'] = round(shot['end_seconds'] - shot['start_seconds'], 3)
    if thumbs:
        columns = 5
        rows = math.ceil(len(thumbs) / columns)
        sheet = np.zeros((rows * thumbs[0].shape[0], columns * 240, 3), dtype=np.uint8)
        for i, thumb in enumerate(thumbs):
            y, x = divmod(i, columns)
            sheet[y*thumb.shape[0]:(y+1)*thumb.shape[0], x*240:(x+1)*240] = thumb
        if not cv2.imwrite(str(output / 'contact-sheet.jpg'), sheet):
            raise RuntimeError('Could not write contact sheet')
    digest = hashlib.sha256()
    with video.open('rb') as source_file:
        for block in iter(lambda: source_file.read(1024 * 1024), b''):
            digest.update(block)
    try:
        source = video.relative_to(Path.cwd().resolve()).as_posix()
    except ValueError:
        source = str(video)
    result = {'schema_version': 1, 'source': source, 'source_sha256': digest.hexdigest(), 'metadata': metadata, 'crop_xywh': crop,
        'analysis': {'method': 'PySceneDetect content detector; sampled OpenCV dense optical flow',
        'scene_threshold': threshold, 'requested_sample_fps': sample_fps, 'sample_stride_frames': stride,
        'motion_resolution_width_max': 480, 'limitations': 'Image motion includes object motion, camera motion, and cuts; it is not camera tracking or pose estimation. Brightness is not physical lighting. Cuts may be missed or false. Contact sheet is limited to 120 samples.'},
        'shots': shots, 'samples': samples}
    (output / 'analysis.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video')
    parser.add_argument('output')
    parser.add_argument('--crop', nargs=4, type=int, metavar=('X', 'Y', 'WIDTH', 'HEIGHT'))
    parser.add_argument('--sample-fps', type=float, default=2.0)
    parser.add_argument('--threshold', type=float, default=27.0)
    args = parser.parse_args()
    result = analyze(args.video, args.output, args.crop, args.sample_fps, args.threshold)
    print(f"Measured {len(result['shots'])} detected shots and {len(result['samples'])} samples in {args.output}")


if __name__ == '__main__':
    main()
