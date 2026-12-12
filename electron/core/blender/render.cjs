'use strict';

// Blender engine adapter: a validated USS document in, rendered frames out.
// Frames are named f00000.png.. sequentially at the document fps, so the audio
// stage can mux narration against the global frame numbers.

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { validateUSS } = require('../uss.cjs');
const { runBlenderScript } = require('../../blender.cjs');

function formatErrors(errors) {
  return errors.map(e => `${e.path || '(root)'}: ${e.message}`).join('\n');
}

// Renders the whole timeline. opts: { outDir, samples, onLog, signal }.
// Returns { outDir, frames, frameMap } where frameMap maps shot ids to their
// global frame ranges for preview scrubbing and export.
async function renderUSS(blenderBin, uss, opts = {}) {
  const result = validateUSS(uss);
  if (!result.ok) {
    const err = new Error(`USS validation failed:\n${formatErrors(result.errors)}`);
    err.validationErrors = result.errors;
    throw err;
  }
  const doc = result.value;
  const outDir = opts.outDir || process.cwd();
  fs.mkdirSync(outDir, { recursive: true });

  // Environment plates are project-owned assets; copy only declared PNG files
  // from the project asset root into this isolated render folder.
  const assetRoot = opts.assetRoot && path.resolve(opts.assetRoot);
  for (const environment of doc.environments) {
    if (!environment.backdrop) continue;
    if (!assetRoot) throw new Error(`USS environment ${environment.id} needs a project asset root for ${environment.backdrop}.`);
    const source = path.resolve(assetRoot, environment.backdrop);
    if (!source.startsWith(assetRoot + path.sep) || !fs.existsSync(source)) throw new Error(`Environment backdrop not found: ${environment.backdrop}`);
    const assetDir = path.join(outDir, 'assets'); fs.mkdirSync(assetDir, { recursive: true });
    fs.copyFileSync(source, path.join(assetDir, path.basename(source)));
  }

  // Ship the helper API and driver beside the frames; Blender imports cz.py
  // from its own directory so the generated pipeline stays self-describing.
  for (const name of ['cz.py', 'driver.py', 'doc.py']) {
    fs.copyFileSync(path.join(__dirname, name), path.join(outDir, name));
  }
  const ussFile = path.join(outDir, 'uss.json');
  fs.writeFileSync(ussFile, JSON.stringify(doc, null, 2));

  const env = {
    CREATORIZE_USS: ussFile,
    ...(opts.samples ? { CREATORIZE_SAMPLES: String(opts.samples) } : {}),
    // DOF speckles the ink shells at draft sample counts; opt in explicitly.
    CREATORIZE_DOF: opts.dof ? '1' : '0',
    // Resumable renders: frames before this index are already on disk and
    // Blender walks through them (rebuilding scene state) without re-rendering.
    ...(opts.startFrame ? { CREATORIZE_START_FRAME: String(opts.startFrame) } : {}),
  };
  await runBlenderScript(blenderBin, path.join(outDir, 'driver.py'), outDir, opts.onLog || (() => {}), opts.signal, env);

  const frames = fs.readdirSync(outDir).filter(f => /^f\d{5}\.png$/.test(f)).sort();
  if (frames.length === 0) throw new Error('Blender produced no frames.');
  const fps = doc.fps;
  const frameMap = doc.shots.map(s => ({
    id: s.id,
    start: s.start,
    end: s.end,
    frame0: Math.round(s.start * fps),
    frames: Math.max(2, Math.round((s.end - s.start) * fps)),
  }));
  return { outDir, frames, frameMap, uss: doc };
}

// Turn the numbered Blender frames into an H.264 review/export file. Narration
// and optional music stay aligned to the frame timeline; no external service
// generates or assembles the finished video.
function encodeFrameSequence({ framesDir, fps, output, audio, music, onLog = () => {}, signal }) {
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(fps),
    '-start_number', '0', '-i', path.join(framesDir, 'f%05d.png')];
  const hasAudio = !!(audio && fs.existsSync(audio));
  const hasMusic = !!(music && fs.existsSync(music));
  if (hasAudio) args.push('-i', audio);
  if (hasMusic) args.push('-stream_loop', '-1', '-i', music);
  if (hasAudio && hasMusic) {
    args.push('-filter_complex', '[1:a]volume=1[narration];[2:a]volume=0.18[music];[narration][music]amix=inputs=2:duration=first:dropout_transition=0[aout]', '-map', '0:v:0', '-map', '[aout]');
  } else {
    args.push('-map', '0:v:0');
    if (hasAudio || hasMusic) args.push('-map', `${hasAudio ? 1 : 1}:a:0`);
    else args.push('-an');
  }
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p');
  if (hasAudio || hasMusic) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push('-movflags', '+faststart', output);
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { windowsHide: true, ...(signal ? { signal } : {}) });
    let tail = '';
    child.stderr.on('data', chunk => { tail = (tail + chunk.toString()).slice(-3000); onLog(chunk.toString()); });
    child.once('error', reject);
    child.once('close', code => code === 0 && fs.existsSync(output)
      ? resolve(output)
      : reject(new Error(`FFmpeg could not encode the Blender frames. ${tail.slice(-1000)}`)));
  });
}

module.exports = { renderUSS, encodeFrameSequence, formatErrors };
