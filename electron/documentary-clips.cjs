'use strict';
// Cut real footage for a Documentary Depth film into one JPEG per frame (assets/clip_<id>/f00001.jpg …) plus
// assets/clip_<id>.json { id, fps, n, fw, fh, frames }. The engine (depth.js clip) loads only the frames it is about to
// show, so clips can be cut sharp without holding every frame in memory. Replaces the skill's tools/clips.py.
// clips.json: { "clips": [{ "id", "src", "start", "dur", "fps", "w", "crop"?, "eq"?, "gray"? }] }
// When w is larger than the source, the frames are enlarged with Lanczos and lightly sharpened (no generative upscaling).
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function probeWidth(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true });
  return Number(String(r.stdout).trim()) || 0;
}

function cutClip(filmDir, c, log = () => {}) {
  const A = path.join(filmDir, 'assets'), src = path.join(filmDir, c.src);
  if (!fs.existsSync(src)) throw new Error(`Clip ${c.id}: source missing (${c.src}).`);
  const fps = c.fps || 24, w = c.w || 768, upscale = w > probeWidth(src);
  const vf = [...(c.crop ? [`crop=${c.crop}`] : []), `scale=${w}:-2:flags=lanczos`, ...(upscale ? ['unsharp=5:5:0.6:5:5:0'] : []), `fps=${fps}`,
    ...(c.eq ? [`eq=${c.eq}`] : []), ...(c.gray ? ['hue=s=0'] : [])];
  const dir = path.join(A, `clip_${c.id}`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(c.start || 0), '-t', String(c.dur), '-i', src, '-vf', vf.join(','), '-q:v', '3', path.join(dir, 'f%05d.jpg')], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`Clip ${c.id}: ${r.stderr || 'ffmpeg failed'}`);
  const frames = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort();
  if (!frames.length) throw new Error(`Clip ${c.id}: no frames (check src, start, dur).`);
  const size = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(dir, frames[0])], { encoding: 'utf8', windowsHide: true }).stdout.trim().split(',').map(Number);
  for (const old of fs.readdirSync(A).filter((f) => f.startsWith(`clip_${c.id}_`) && f.endsWith('.jpg'))) fs.rmSync(path.join(A, old));
  const meta = { id: c.id, fps, n: frames.length, fw: size[0], fh: size[1], frames: frames.map((f) => `clip_${c.id}/${f}`) };
  fs.writeFileSync(path.join(A, `clip_${c.id}.json`), JSON.stringify(meta));
  log(`Clip ${c.id}: ${meta.n} frames ${meta.fw}×${meta.fh}${upscale ? ' (enlarged, Lanczos + light sharpening)' : ''}\n`);
  return meta;
}

function cutClips(filmDir, only = [], log) {
  const spec = JSON.parse(fs.readFileSync(path.join(filmDir, 'clips.json'), 'utf8')).clips;
  return spec.filter((c) => !only.length || only.includes(c.id)).map((c) => cutClip(filmDir, c, log));
}

module.exports = { cutClip, cutClips };
