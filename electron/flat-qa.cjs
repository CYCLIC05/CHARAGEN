// Frame-by-frame QA of an exported video, ported from the reference workflow's short_qa.py:
// per-frame luma and saturation, black/white/frozen/unplanned-pop detection (planned frames are the shot
// joins and the post-hook flash), plus integrated loudness. Runs on the finished mp4, after ffmpeg encodes it.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const W = 180, H = 320; // 9:16 like the real frame; this is a detection copy, not the deliverable
const FPS = 30;
const JOIN_MARGIN = 1; // +-1 frame around every shot join is planned, like the reference
const FLASH_FRAMES = 4; // the post-hook white flash
const BLACK_MEAN = 0.04, WHITE_MEAN = 0.93, FROZEN_DIFF = 0.02, FROZEN_MIN = 12, POP_K = 3, POP_ADD = 1.0;
const LUMA_WEIGHTS = [0.2126, 0.7152, 0.0722];

function collect(stream) {
  return new Promise((resolve, reject) => {
    const parts = [];
    stream.on('data', chunk => parts.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(parts)));
    stream.on('error', reject);
  });
}

function ffmpeg(args, { captureStdout = false } = {}) {
  return new Promise(resolve => {
    const child = spawn('ffmpeg', args, { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk.toString(); if (stderr.length > 100000) stderr = stderr.slice(-80000); });
    const stdout = captureStdout ? child.stdout : null;
    const done = stdout ? collect(stdout) : Promise.resolve(Buffer.alloc(0));
    child.once('error', () => resolve({ code: -1, stderr: 'ffmpeg failed to start', stdout: Buffer.alloc(0) }));
    child.once('close', code => done.then(out => resolve({ code, stderr, stdout: out })));
  });
}

// luma mean/std/p2/p98 and mean saturation for every frame in the raw rgb24 stream.
function frameStats(buffer) {
  const px = W * H, count = Math.floor(buffer.length / (px * 3));
  const lumaBuf = new Float32Array(px);
  const out = [];
  for (let f = 0; f < count; f++) {
    const base = f * px * 3;
    let sum = 0, sum2 = 0, sat = 0;
    for (let i = 0; i < px; i++) {
      const r = buffer[base + i * 3] / 255, g = buffer[base + i * 3 + 1] / 255, b = buffer[base + i * 3 + 2] / 255;
      const l = LUMA_WEIGHTS[0] * r + LUMA_WEIGHTS[1] * g + LUMA_WEIGHTS[2] * b;
      lumaBuf[i] = l; sum += l; sum2 += l * l;
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      sat += hi > 0.06 ? (hi - lo) / hi : 0;
    }
    const mean = sum / px, std = Math.sqrt(Math.max(0, sum2 / px - mean * mean));
    lumaBuf.sort();
    out.push({
      mean, std,
      p2: lumaBuf[Math.floor(px * 0.02)], p98: lumaBuf[Math.floor(px * 0.98)],
      sat: sat / px,
    });
  }
  return out;
}

function frameDiffs(buffer, frames) {
  const px = W * H, diffs = new Float64Array(Math.max(0, frames - 1));
  for (let f = 1; f < frames; f++) {
    const base = f * px * 3, prev = base - px * 3;
    let total = 0;
    for (let i = 0; i < px * 3; i += 3) {
      const d0 = Math.abs(buffer[base + i] - buffer[prev + i]);
      const d1 = Math.abs(buffer[base + i + 1] - buffer[prev + i + 1]);
      const d2 = Math.abs(buffer[base + i + 2] - buffer[prev + i + 2]);
      total += (d0 + d1 + d2) / 3;
    }
    diffs[f - 1] = total / px;
  }
  return diffs;
}

const median = list => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

// diff[i] compares frames i and i+1, so an event between frames a and a+1 is "frame a".
function plannedFrames(shots) {
  const planned = new Set();
  const starts = [];
  let frame = 0;
  for (const shot of shots || []) {
    starts.push(frame);
    const duration = Math.max(0.5, Number(shot?.duration) || 0);
    frame += Math.max(1, Math.round(duration * FPS));
  }
  for (const start of starts) {
    const shotIndex = starts.indexOf(start);
    if (shotIndex === 1) for (let i = 0; i < FLASH_FRAMES; i++) planned.add(start + i);
    for (let i = -JOIN_MARGIN; i <= JOIN_MARGIN; i++) if (start + i >= 0) planned.add(start + i);
  }
  return planned;
}

function detectIssues(stats, diffs, planned) {
  const frames = stats.length;
  const localMedian = diffs.map((_, i) => median([...diffs].slice(Math.max(0, i - 8), i + 9)));
  const pops = [], black = [], white = [];
  for (let i = 0; i < diffs.length; i++) {
    if (diffs[i] > POP_K * localMedian[i] + POP_ADD && !planned.has(i) && !planned.has(i + 1)) pops.push(i + 1);
  }
  // The very first frame has no diff; treat it as planned.
  for (let i = 0; i < frames; i++) {
    if (stats[i].mean < BLACK_MEAN) black.push(i);
    else if (stats[i].mean > WHITE_MEAN && !planned.has(i)) white.push(i);
  }
  const frozen = [];
  let runStart = null;
  for (let i = 0; i < diffs.length; i++) {
    if (diffs[i] < FROZEN_DIFF) { if (runStart === null) runStart = i; }
    else {
      if (runStart !== null && i - runStart >= FROZEN_MIN) frozen.push([runStart, i]);
      runStart = null;
    }
  }
  if (runStart !== null && diffs.length - runStart >= FROZEN_MIN) frozen.push([runStart, diffs.length]);
  const held = diffs.reduce((sum, d) => sum + (d < 0.3 ? 1 : 0), 0);
  return {
    frames,
    pop: pops.slice(0, 60),
    black: black.slice(0, 60),
    white: white.slice(0, 60),
    frozen,
    meanDiff: diffs.length ? Number((diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(3)) : 0,
    heldFrames: diffs.length ? Number(((held / diffs.length) * 100).toFixed(1)) : 0,
  };
}

function loudness(file) {
  const args = ['-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'];
  return new Promise(resolve => {
    const child = spawn('ffmpeg', args, { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', () => resolve(null));
    child.on('close', code => {
      if (code !== 0) { resolve(null); return; }
      const tail = stderr.slice(stderr.lastIndexOf('Summary:'));
      const pick = label => {
        const line = tail.split('\n').find(l => l.trim().startsWith(label));
        return line ? line.trim() : '';
      };
      const i = pick('I:');
      const match = i.match(/I:\s*(-?[\d.]+)\s*LUFS/);
      const peak = pick('Peak:');
      resolve({ integrated: match ? Number(match[1]) : null, text: `${i} | ${peak}`.trim() });
    });
  });
}

function silences(file) {
  const args = ['-i', file, '-map', '0:a:0', '-af', 'silencedetect=n=-45dB:d=0.3', '-f', 'null', '-'];
  return new Promise(resolve => {
    const child = spawn('ffmpeg', args, { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', () => resolve([]));
    child.on('close', code => {
      if (code !== 0) { resolve([]); return; }
      const found = [];
      for (const line of stderr.split('\n')) if (line.includes('silence_start:')) found.push(line.split('silence_start:')[1].trim());
      resolve(found.slice(0, 20));
    });
  });
}

async function analyzeVideo(file, scene) {
  const result = await ffmpeg(['-v', 'error', '-i', file, '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { captureStdout: true });
  if (result.code !== 0 && !result.stdout.length) throw new Error(`Frame QA could not decode the video: ${result.stderr.slice(-400)}`);
  const buffer = result.stdout;
  const frames = Math.floor(buffer.length / (W * H * 3));
  const stats = frameStats(buffer);
  const diffs = [...frameDiffs(buffer, frames)];
  const planned = plannedFrames(scene?.shots);
  const detection = detectIssues(stats, diffs, planned);
  const [audio, gaps] = await Promise.all([loudness(file), silences(file).catch(() => [])]);
  return { detection, loudness: audio, silences: gaps };
}

async function exportQA(file, scene, dir, log) {
  const folder = path.join(dir, 'verification');
  fs.mkdirSync(folder, { recursive: true });
  log('\nFrame QA of the export\n');
  let qa;
  try { qa = await analyzeVideo(file, scene); }
  catch (error) { log(`Frame QA failed: ${String(error.message || error)}\n`); return null; }
  const { detection, loudness: audio, silences } = qa;
  const issues = [];
  if (detection.pop.length) issues.push(`${detection.pop.length} unplanned pop frames: ${detection.pop.slice(0, 10).join(', ')}`);
  if (detection.black.length) issues.push(`${detection.black.length} black frames: ${detection.black.slice(0, 10).join(', ')}`);
  if (detection.white.length) issues.push(`${detection.white.length} unplanned white frames: ${detection.white.slice(0, 10).join(', ')}`);
  if (detection.frozen.length) issues.push(`${detection.frozen.length} frozen spans 12 frames or more: ${detection.frozen.slice(0, 6).map(([a, b]) => `${a}-${b}`).join(', ')}`);
  if (Number.isFinite(audio?.integrated) && Math.abs(audio.integrated - -14) > 2) issues.push(`loudness ${audio.integrated} LUFS, target about -14`);
  for (const line of issues) log(`QA: ${line}\n`);
  if (!issues.length) log('QA passed: no black, white, frozen or unplanned pop frames.\n');
  fs.writeFileSync(path.join(folder, 'qa.json'), JSON.stringify({ ...qa, issues }, null, 2));
  return { ...qa, issues };
}

module.exports = { frameStats, frameDiffs, plannedFrames, detectIssues, analyzeVideo, exportQA, W, H, FPS, FLASH_FRAMES, JOIN_MARGIN };
