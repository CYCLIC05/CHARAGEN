'use strict';
// Documentary renderer: plays a Documentary Depth film page (documentary/engine + a film folder) in an offscreen
// Electron window and seeks it frame by frame, the same way HyperFrames does ("hf-seek"), so no HyperFrames,
// WSL or headless Chrome download is needed. Frames are piped to ffmpeg as JPEG.
//
// Film folder layout (the same as the skill's films/<name>/):
//   film/film.js            export async function film(stage, tl, OPT)
//   film/index.tpl          optional page template (else documentary/engine/index.tpl rules below)
//   _world/world.json       map, from the world builder
//   _world/events.json      named moments in seconds, plus "duration"
//   timing.json, assets/*   word timing, photographs, clip sheets
//   audio/mix/mix.wav       optional soundtrack, muxed in when present
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const ENGINE = path.join(ROOT, 'documentary', 'engine');
const MODULES = path.join(ROOT, 'node_modules');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.wav': 'audio/wav' };

function pageHtml(filmDir, duration, draft = false, height = 1080, preview = false) {
  const own = path.join(filmDir, 'film', 'index.tpl');
  let html = fs.readFileSync(fs.existsSync(own) ? own : path.join(ENGINE, 'index.tpl'), 'utf8');
  html = html.replace(/data-duration="[^"]*"/, `data-duration="${duration}"`);
  if (draft) html = html.replace(/samples: 8/, 'samples: 4').replace(/maxSamples: d+/, 'maxSamples: 8');   // quicker, softer motion blur
  // HyperFrames normally provides these globals.
  if (preview) html = html.replace(/dof: \{[^}]*\}/, 'dof: null').replace(/grain: [\d.]+/, 'grain: 0').replace(/samples: 8/, 'samples: 1').replace(/maxSamples: \d+/, 'maxSamples: 1').replace('</body>', LIVE);
  if (height !== 1080) {   // render natively smaller: fewer pixels, less memory; the page layout stays 1920-wide
    const w = Math.round(height * 16 / 9), k = height / 1080;
    html = html.replace('<canvas id="stage" width="1920" height="1080">', `<canvas id="stage" width="${w}" height="${height}" style="width:1920px;height:1080px">`)
      .replace(/width: 1920, height: 1080, fps/, `width: ${w}, height: ${height}, layoutHeight: 1080, fps`)
      .replace(/dof: { strength: 15, max: 18 }/, `dof: { strength: ${(15 * k).toFixed(1)}, max: ${(18 * k).toFixed(1)} }`);
  }
  return html.replace('<head>', '<head>\n    <script>window.__timelines = {}; window.__hfThreeTime = 0;</script>');
}

// Map the URLs the page asks for onto the engine, node_modules and the film folder, without copying anything.
function resolveUrl(filmDir, url) {
  const p = decodeURIComponent(url.split('?')[0]).replace(/^\/+/, '');
  if (p.includes('..')) return null;
  const V = 'assets/vendor/';
  if (p.startsWith(V)) {
    const rest = p.slice(V.length);
    if (rest === 'gsap.min.js') return path.join(MODULES, 'gsap', 'dist', 'gsap.min.js');
    if (rest === 'three/three.module.js' || rest === 'three/three.core.js') return path.join(MODULES, 'three', 'build', path.basename(rest));
    if (rest.startsWith('three/addons/')) return path.join(MODULES, 'three', 'examples', 'jsm', rest.slice('three/addons/'.length));
    return path.join(ENGINE, rest);
  }
  if (p.startsWith('assets/fonts/')) return path.join(ENGINE, 'fonts', p.slice('assets/fonts/'.length));
  if (p.startsWith('assets/')) {
    const name = p.slice('assets/'.length);
    for (const c of [path.join(filmDir, '_world', name), path.join(filmDir, name), path.join(filmDir, 'assets', name)]) if (fs.existsSync(c)) return c;
    return null;
  }
  if (p === 'film.js') return path.join(filmDir, 'film', 'film.js');
  return null;
}

function serve(filmDir, duration, draft, height, preview) {
  const html = pageHtml(filmDir, duration, draft, height, preview);
  const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url.startsWith('/index.html')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html); }
    const file = resolveUrl(filmDir, req.url);
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('missing ' + req.url); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const LIVE = "\n    <script>\n      // Creatorize live preview: the editor sends { seek: seconds }; only the newest time is painted.\n      (() => { let want = null, busy = false;\n        const pump = async () => { if (busy || want === null || !(window.__timelines && window.__timelines.main)) return; busy = true; const t = want; want = null;\n          try { await Promise.all((window.__prepare || []).map((f) => f(t))); } catch {} const waits = []; window.__hfThreeTime = t; window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: t, waitUntil: (p) => waits.push(p) } }));\n          try { await Promise.all(waits); } catch {} busy = false; requestAnimationFrame(pump); };\n        window.addEventListener('message', (e) => { if (e.data && typeof e.data.seek === 'number') { want = e.data.seek; pump(); } });\n        setInterval(pump, 120); })();\n    </script>\n  </body>";

const SEEK = `(async (t) => {
  const waits = [];
  await Promise.all((window.__prepare || []).map((f) => f(t)));
  window.__hfThreeTime = t;
  window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: t, waitUntil: (p) => waits.push(p) } }));
  await Promise.all(waits);
  // A frame painted while the GPU was short of memory can show a block of pure green (an unready texture).
  // Look at a 64x36 copy; if that green is there, paint the frame again (twice at most).
  const stage = document.getElementById('stage');
  const greens = () => { const c = window.__check || (window.__check = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(stage, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let g = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 170 && d[i + 1] > d[i] + 90 && d[i + 1] > d[i + 2] + 90) g++; return g; };
  for (let k = 0; k < 2 && greens() > 2; k++) {
    window.__repaints = (window.__repaints || 0) + 1;
    const again = []; window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: t, waitUntil: (p) => again.push(p) } }));
    await Promise.all(again); await new Promise((r) => setTimeout(r, 50));
  }
  return stage.toDataURL('image/jpeg', 0.93);
})`;

async function openFilm(filmDir, { draft = false, height = 1080 } = {}) {
  const { BrowserWindow } = require('electron');
  const events = JSON.parse(fs.readFileSync(path.join(filmDir, '_world', 'events.json'), 'utf8'));
  const duration = Number(events.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('events.json has no duration.');
  const server = await serve(filmDir, duration, draft, height);
  const win = new BrowserWindow({ show: false, width: 1920, height: 1080, webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: false } });
  const errors = [];
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || /error|unavailable/i.test(String(e.message))) errors.push(String(e.message)); });
  await win.loadURL(`http://127.0.0.1:${server.address().port}/index.html`);
  const started = Date.now();
  while (!(await win.webContents.executeJavaScript('!!(window.__timelines && window.__timelines.main)'))) {
    if (Date.now() - started > 120000) throw new Error('The film page did not start: ' + (errors.join(' | ') || 'no error reported'));
    await new Promise((r) => setTimeout(r, 200));
  }
  const close = () => { try { win.destroy(); } catch {} server.close(); };
  const frame = async (t) => {
    const url = await win.webContents.executeJavaScript(`${SEEK}(${Number(t)})`);
    if (errors.some((e) => /drawElementImage unavailable/.test(e))) throw new Error('This Electron build cannot paint the documentary text panels.');
    return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  };
  // The camera path and every sound cue the engine scheduled (what the skill's tools/probe.mjs reads).
  const probe = () => win.webContents.executeJavaScript(`(() => { const { E, camAt, cues } = window.__film; const rows = [];
    for (let f = 0; f <= Math.round(E.duration * 30); f++) { const t = f / 30, c = camAt(t); rows.push([t, c.x, c.y, c.z, c.tx, c.ty, c.dist, c.roll, c.tz || 0, c.tilt || 0]); }
    return { rows, cues: cues || [] }; })()`);
  // A small preview still (JPEG data URL).
  const still = async (t, w = 640) => { await frame(t); return win.webContents.executeJavaScript(`(() => { const s = document.getElementById('stage'), c = document.createElement('canvas');
    c.width = ${w}; c.height = Math.round(${w} * s.height / s.width); c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.8); })()`); };
  return { duration, frame, probe, still, close, errors };
}

function runFfmpeg(args) {
  const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  let err = ''; child.stderr.on('data', (d) => { err += d; });
  const done = new Promise((resolve, reject) => child.once('close', (c) => (c === 0 ? resolve() : reject(new Error(err || `ffmpeg exited ${c}`)))));
  return { child, done };
}

// Render [from, to) seconds of the film at fps into out (MP4). Picture only unless audio/mix/mix.wav exists.
async function renderFilm(filmDir, out, { fps = 30, from = 0, to, onProgress = () => {}, signal, draft = false, height = 1080 } = {}) {
  const film = await openFilm(filmDir, { draft, height });
  try {
    const end = Math.min(to ?? film.duration, film.duration);
    const count = Math.max(1, Math.round((end - from) * fps));
    const mix = path.join(filmDir, 'audio', 'mix', 'mix.wav');
    const audio = fs.existsSync(mix) ? ['-ss', String(from), '-i', mix, '-map', '0:v', '-map', '1:a', '-af', 'pan=stereo|c0=c0|c1=c0', '-c:a', 'aac', '-b:a', '256k', '-shortest'] : ['-an'];
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ff = runFfmpeg(['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', ...audio,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-threads', '2', '-rc-lookahead', '10',   // frames arrive at ~1 fps: a small encoder keeps RAM low on 8 GB
      '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', out]);
    const t0 = Date.now();
    for (let i = 0; i < count; i++) {
      if (signal?.aborted) throw new Error('Export cancelled.');
      const jpg = await film.frame(from + i / fps);
      if (!ff.child.stdin.write(jpg)) await new Promise((r) => ff.child.stdin.once('drain', r));
      onProgress(i + 1, count, (Date.now() - t0) / 1000);
    }
    ff.child.stdin.end();
    await ff.done;
    return { out, frames: count, seconds: (Date.now() - t0) / 1000 };
  } finally { film.close(); }
}

// Single stills for checking beats: times in seconds → JPEG files.
async function snapFilm(filmDir, times, dir, opts = {}) {
  const film = await openFilm(filmDir, opts);
  try {
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    for (const t of times) { const f = path.join(dir, `t${t.toFixed(2)}.jpg`); fs.writeFileSync(f, await film.frame(t)); files.push(f); }
    return files;
  } finally { film.close(); }
}

// A live, light preview page for the editor (540p, no motion blur), one server per film folder while the app runs.
const previews = new Map();
async function previewUrl(filmDir) {
  if (!previews.has(filmDir)) {
    const events = JSON.parse(fs.readFileSync(path.join(filmDir, '_world', 'events.json'), 'utf8'));
    previews.set(filmDir, serve(filmDir, Number(events.duration), false, 540, true));
  }
  const server = await previews.get(filmDir);
  return `http://127.0.0.1:${server.address().port}/index.html`;
}

// HTML panels (labels, pills, documents) paint through Chromium's experimental drawElementImage. Call before app ready.
function enableDocumentaryFlags(app) { app.commandLine.appendSwitch('enable-blink-features', 'CanvasDrawElement'); }

module.exports = { previewUrl, enableDocumentaryFlags, renderFilm, snapFilm, openFilm, resolveUrl };
