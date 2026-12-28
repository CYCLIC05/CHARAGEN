import json
import runpy
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vendor" / "animation-engine"))

from engine.audio import ffmpeg, mix
from engine.renderer import Renderer


def main():
    folder = Path(sys.argv[1])
    quality = sys.argv[2]
    widths = {"draft": 540, "preview": 1080, "final": 2160}
    if quality not in widths:
        raise ValueError(f"Unknown ModernGL quality: {quality}")

    scene = runpy.run_path(str(folder / "scene.py"))["scene"]
    words = json.loads((folder / "words.json").read_text(encoding="utf-8-sig"))
    output = folder / "out" / f"{quality}.mp4"
    output.parent.mkdir(parents=True, exist_ok=True)
    partial = output.with_suffix(".partial.mp4")
    cache = folder / ".cache"
    cache.mkdir(parents=True, exist_ok=True)
    audio = cache / "mix.wav"
    frames = scene.frames()
    mix(scene, folder / "voice.mp3", frames, audio)

    renderer = Renderer(scene, widths[quality], words)
    command = [
        ffmpeg(),
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pixel_format",
        "bgr24",
        "-s",
        f"{renderer.w}x{renderer.h}",
        "-r",
        str(scene.fps),
        "-i",
        "-",
        "-i",
        str(audio),
        "-c:v",
        "libx264",
        "-preset",
        "fast" if renderer.w < 2160 else "slow",
        "-threads",
        "4",
        "-crf",
        "17" if renderer.w == 540 else "14",
        "-vf",
        "scale=out_color_matrix=bt709,format=yuv420p",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        "-movflags",
        "+faststart",
        str(partial),
    ]
    try:
        last_shot = None
        total_shots = len(scene.shots)
        with subprocess.Popen(command, stdin=subprocess.PIPE) as pipe:
            for frame in frames:
                shot = scene.shot(frame)
                if shot is not last_shot:
                    last_shot = shot
                    idx = scene.shots.index(shot) + 1 if shot in scene.shots else 0
                    print(f"Rendering shot {shot.name} ({idx}/{total_shots}) - frame {frame + 1}/{len(frames)}", flush=True)
                pipe.stdin.write(renderer.draw(frame).tobytes())
            pipe.stdin.close()
            if pipe.wait():
                raise RuntimeError("ModernGL H.264 encode failed")
        partial.replace(output)
        print(f"{output} | {len(frames)} frames")
    finally:
        renderer.ctx.release()
        partial.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
