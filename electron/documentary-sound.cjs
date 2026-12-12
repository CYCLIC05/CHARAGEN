'use strict';
// Documentary soundtrack: a Node port of the Documentary Depth skill's tools/sound.py (no Python needed).
// Narration lines at their places (timing.json + audio/vo/<id>.wav), every effect the picture cued (probe cues),
// a whoosh on each fast camera move, a quiet drone (muffled with a deep hum while the lens is under the surface),
// ducked under the voice, mastered to -16 LUFS as heard, true peak <= -1 dBTP.
// Writes <film>/audio/mix/mix.wav, stem_voice.wav, stem_fx_music.wav, cues.json.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SR = 48000;

// ── small DSP kit ───────────────────────────────────────────────────────────────────────────────────────────────────
function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1, spare = null;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const r = Math.sqrt(-2 * Math.log(x)), th = 2 * Math.PI * u(); spare = r * Math.sin(th); return r * Math.cos(th); };
  return { uniform: (lo = 0, hi = 1) => lo + (hi - lo) * u(), normal, normals(n) { const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = normal(); return x; } };
}
const pow2 = (n) => { let m = 1; while (m < n) m <<= 1; return m; };
function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inverse ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
// keep only lo..hi Hz of x (zero-padded to a power of two), first n samples back
function bandpass(x, lo, hi, n = x.length) {
  const m = pow2(x.length), re = new Float64Array(m), im = new Float64Array(m); re.set(x);
  fft(re, im);
  for (let k = 0; k < m; k++) { const f = (k <= m / 2 ? k : m - k) * SR / m; if (f < lo || f > hi) { re[k] = 0; im[k] = 0; } }
  fft(re, im, true); return re.slice(0, n);
}
function peakNorm(x, db) { let p = 1e-12; for (const v of x) p = Math.max(p, Math.abs(v)); const g = 10 ** (db / 20) / p; return x.map((v) => v * g); }
function band(n, lo, hi, r) { return peakNorm(bandpass(r.normals(n), lo, hi, n), 0); }
const norm = (x, db = -6) => peakNorm(x, db);
const T = (i) => i / SR;
function make(n, fn) { const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = fn(i / SR, i); return x; }
function convolveFull(a, b) {   // FFT convolution, length a+b-1
  const L = a.length + b.length - 1, m = pow2(L), ar = new Float64Array(m), ai = new Float64Array(m), br = new Float64Array(m), bi = new Float64Array(m);
  ar.set(a); br.set(b); fft(ar, ai); fft(br, bi);
  for (let k = 0; k < m; k++) { const r = ar[k] * br[k] - ai[k] * bi[k]; ai[k] = ar[k] * bi[k] + ai[k] * br[k]; ar[k] = r; }
  fft(ar, ai, true); return ar.slice(0, L);
}
function boxSame(a, k) {   // np.convolve(a, ones(k)/k, "same")
  const n = a.length, c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i];
  const off = Math.floor((k - 1) / 2), out = new Float64Array(n);
  for (let i = 0; i < n; i++) { const hi = Math.min(n, i + off + 1), lo = Math.max(0, i + off - k + 1); out[i] = (c[hi] - c[lo]) / k; }
  return out;
}
const rms = (x) => { let s = 0, n = 0; for (const v of x) { s += v * v; n++; } return Math.sqrt(s / Math.max(1, n)); };
function interp(x, xp, fp) { const out = new Float64Array(x.length); let j = 0; for (let i = 0; i < x.length; i++) { const v = x[i]; while (j < xp.length - 2 && xp[j + 1] < v) j++; if (v <= xp[0]) out[i] = fp[0]; else if (v >= xp[xp.length - 1]) out[i] = fp[fp.length - 1]; else out[i] = fp[j] + (fp[j + 1] - fp[j]) * (v - xp[j]) / (xp[j + 1] - xp[j]); } return out; }
function gradient(a, t) { const n = a.length, g = new Float64Array(n); for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); g[i] = (a[i1] - a[i0]) / (t[i1] - t[i0]); } return g; }
function smooth(a, k = 15) { const p = new Float64Array(a.length + 2 * k); for (let i = 0; i < p.length; i++) p[i] = a[Math.min(a.length - 1, Math.max(0, i - k))]; return boxSame(p, k).slice(k, k + a.length); }

// ── the sounds, synthesized (same recipes as sound.py) ──────────────────────────────────────────────────────────────
function paperDrop(seed) {
  const r = rng(seed), n = Math.floor(0.75 * SR), land = Math.floor(0.32 * SR), x = new Float64Array(n);
  const air = band(land, 350 + r.uniform(0, 200), 2600, r); for (let i = 0; i < land; i++) x[i] += air[i] * Math.sin((i / (land - 1)) * Math.PI / 2) ** 3 * 0.10;
  const m = n - land, tau = 0.038 + r.uniform(0, 0.02), body = band(m, 500 + r.uniform(-120, 160), 4800 + r.uniform(-600, 900), r), hiss = band(m, 2800, 9500, r), ramp = Math.floor(0.003 * SR);
  for (let i = 0; i < m; i++) { const t = T(i); let b = body[i] * Math.exp(-t / tau); if (i < ramp) b *= i / (ramp - 1); x[land + i] += b + Math.sin(2 * Math.PI * (92 - 30 * t) * t) * Math.exp(-t / 0.05) * 0.55 + hiss[i] * Math.exp(-t / 0.010) * 0.35; }
  return [norm(x, -6), 0.32];
}
function reverb(x, r, len, tau, wet) {
  const m = Math.floor(len * SR), ir = r.normals(m); let s = 0; for (let i = 0; i < m; i++) { ir[i] *= Math.exp(-T(i) / tau); s += Math.abs(ir[i]); }
  for (let i = 0; i < m; i++) ir[i] /= s; const c = convolveFull(x, ir); return x.map((v, i) => v + c[i] * wet);
}
function stampHit(seed) {
  const r = rng(seed), n = SR, b1 = band(n, 180, 3200, r), b2 = band(n, 1800, 8500, r);
  const x = make(n, (t, i) => (Math.sin(2 * Math.PI * 57 * t) * Math.exp(-t / 0.13) + 0.5 * Math.sin(2 * Math.PI * 114 * t) * Math.exp(-t / 0.06)) * 0.9 + b1[i] * Math.exp(-t / 0.022) * 0.9 + b2[i] * Math.exp(-t / 0.004) * 0.6);
  return norm(reverb(x, r, 0.32, 0.08, 2.2), -3);
}
function pen(dur, seed) {
  const r = rng(seed), n = Math.floor((dur + 0.08) * SR), k = Math.floor(0.012 * SR);
  let rough = boxSame(r.normals(n), k); const rp = Math.max(...rough.map(Math.abs)) + 1e-9; rough = rough.map((v) => 0.6 + 0.4 * v / rp);
  const f = 11 + r.uniform(0, 6), ph = r.uniform(0, 6), hi = band(n, 2300, 7600, r), lo = band(n, 600, 1800, r);
  return norm(make(n, (t, i) => { const env = t < dur ? Math.sin(Math.min(1, t / dur) * Math.PI) ** 0.6 : 0; const wob = 0.72 + 0.28 * Math.sin(2 * Math.PI * f * t + ph); return hi[i] * env * rough[i] * wob + lo[i] * env * 0.18; }), -9);
}
function tick(seed, big = false) { const r = rng(seed), n = Math.floor(0.05 * SR), b = band(n, 1500, 6500, r); return norm(make(n, (t, i) => b[i] * Math.exp(-t / 0.0028) + Math.sin(2 * Math.PI * (big ? 1700 : 2300) * t) * Math.exp(-t / (big ? 0.009 : 0.004)) * 0.4), big ? -3 : -6); }
function key(seed) { const r = rng(seed), n = Math.floor(0.07 * SR), b = band(n, 1100, 7000, r), f = 170 + r.uniform(-20, 30); return norm(make(n, (t, i) => b[i] * Math.exp(-t / 0.0032) + Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.018) * 0.45), -6); }
function boom(seed) {
  const r = rng(seed), n = 3 * SR, a = band(n, 30, 280, r), b = band(n, 90, 1300, r), c = band(n, 2500, 9000, r);
  return norm(make(n, (t, i) => Math.sin(2 * Math.PI * (47 - 9 * Math.min(t, 1.2)) * t) * Math.exp(-t / 0.75) + a[i] * Math.exp(-t / 0.38) * 0.45 + b[i] * Math.exp(-t / 0.035) * 0.35 + c[i] * Math.exp(-t / 0.6) * 0.035), -3);
}
function whoosh(seed, dur = 1.1) {
  const r = rng(seed), n = Math.floor(dur * SR), lo = band(n, 180, 1400, r), hi = band(n, 1400, 7000, r);
  return [norm(make(n, (t, i) => { const u = t / dur, env = u < 0.6 ? (u / 0.6) ** 2.2 : Math.exp(-(u - 0.6) / 0.12); return lo[i] * env * 0.8 + hi[i] * env * (0.25 + 0.6 * Math.min(1, Math.max(0, u / 0.6))); }), -6), 0.6 * dur];
}
function pop(seed) { const r = rng(seed), n = Math.floor(0.12 * SR), b = band(n, 900, 3000, r); return norm(make(n, (t, i) => Math.sin(2 * Math.PI * (540 - 900 * t) * t) * Math.exp(-t / 0.022) + b[i] * Math.exp(-t / 0.004) * 0.15), -6); }
function check() { const n = Math.floor(0.45 * SR), x = new Float64Array(n); for (const [f, d] of [[660, 0], [990, 0.07]]) { const s = Math.floor(d * SR); for (let i = s; i < n; i++) { const u = T(i - s); x[i] += Math.sin(2 * Math.PI * f * u) * Math.exp(-u / 0.09) * (1 - Math.exp(-u / 0.004)); } } return norm(x, -6); }
function strike(seed) { const r = rng(seed), n = Math.floor(0.26 * SR), b = band(n, 1400, 5200, r); return norm(make(n, (t, i) => b[i] * Math.sin(Math.min(1, t / 0.24) * Math.PI) ** 1.5), -9); }
function sonar(seed) { const r = rng(seed), n = Math.floor(1.6 * SR); const x = make(n, (t) => Math.sin(2 * Math.PI * 1180 * t) * Math.exp(-t / 0.32) * (1 - Math.exp(-t / 0.006))); return norm(reverb(x, r, 0.9, 0.25, 3.0), -6); }
function creak(seed) {
  const r = rng(seed), n = Math.floor(1.8 * SR); let acc = 0; const saw = new Float64Array(n);
  for (let i = 0; i < n; i++) { const t = T(i); acc += 74 + 18 * Math.sin(2 * Math.PI * 0.7 * t) + 9 * Math.sin(2 * Math.PI * 3.1 * t + 1); saw[i] = 2 * ((acc / SR) % 1) - 1; }
  const s = bandpass(saw, 60, 900, n), b = band(n, 120, 700, r);
  return norm(make(n, (t, i) => { const env = Math.sin(Math.min(1, t / 1.8) * Math.PI) ** 0.8 * (0.6 + 0.4 * Math.abs(Math.sin(2 * Math.PI * 5.3 * t))); return s[i] * env + b[i] * env * 0.3; }), -6);
}
function bubbles(n, r, k = 26) { const x = new Float64Array(n), m = Math.floor(0.06 * SR); for (let j = 0; j < k; j++) { const i = Math.floor(r.uniform(0, n - 0.08 * SR)), f0 = r.uniform(380, 1300), a = r.uniform(0.3, 1); for (let q = 0; q < m && i + q < n; q++) { const u = T(q); x[i + q] += Math.sin(2 * Math.PI * (f0 + 900 * u) * u) * Math.exp(-u / 0.02) * a; } } return x; }
function dive(seed) { const r = rng(seed), n = Math.floor(2.4 * SR), b = band(n, 35, 320, r), bb = bubbles(n, r); return norm(make(n, (t, i) => { const env = Math.sin(Math.min(1, t / 2.4) * Math.PI) ** 1.2; return b[i] * env + bb[i] * 0.22 * env; }), -6); }
function splash(seed) { const r = rng(seed), n = Math.floor(0.9 * SR), b = band(n, 300, 6000, r), bb = bubbles(n, r, 18); return norm(make(n, (t, i) => b[i] * Math.exp(-t / 0.12) * (1 - Math.exp(-t / 0.01)) + bb[i] * 0.3), -6); }

// ── ffmpeg I/O ──────────────────────────────────────────────────────────────────────────────────────────────────────
function run(args, input) {
  return new Promise((resolve, reject) => {
    const c = spawn('ffmpeg', args, { windowsHide: true }); const out = [], err = [];
    c.stdout.on('data', (d) => out.push(d)); c.stderr.on('data', (d) => err.push(d));
    c.once('error', reject); c.once('close', (code) => (code === 0 ? resolve({ out: Buffer.concat(out), err: Buffer.concat(err).toString() }) : reject(new Error(Buffer.concat(err).toString() || `ffmpeg ${code}`))));
    if (input) { c.stdin.on('error', () => {}); c.stdin.end(input); }
  });
}
async function pcm(file) { const { out } = await run(['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']); const f = new Float32Array(out.buffer, out.byteOffset, out.length >> 2); return Float64Array.from(f); }
async function wav(file, x, codec = 'pcm_s24le') { await run(['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', codec, file], Buffer.from(Float32Array.from(x).buffer)); }
async function lufs(file) {
  const { err } = await run(['-hide_banner', '-nostats', '-i', file, '-af', 'pan=stereo|c0=c0|c1=c0,ebur128=peak=true', '-f', 'null', '-']);
  const s = err.split('Summary:').pop(); return [Number(/I:\s+(-?[\d.]+) LUFS/.exec(s)[1]), Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(s)[1])];
}

// ── the mix ─────────────────────────────────────────────────────────────────────────────────────────────────────────
async function mixFilm(filmDir, probe, { music, log = () => {} } = {}) {
  const E = JSON.parse(fs.readFileSync(path.join(filmDir, '_world', 'events.json'), 'utf8'));
  const TM = JSON.parse(fs.readFileSync(path.join(filmDir, 'timing.json'), 'utf8'));
  const OUT = path.join(filmDir, 'audio', 'mix'); fs.mkdirSync(OUT, { recursive: true });
  const N = Math.round(E.duration * SR) + SR, placed = [];
  const place = (buf, x, at, gainDb, kind, what) => {
    const i = Math.round(at * SR); placed.push({ t: Math.round(at * 1000) / 1000, kind, what, gain_db: gainDb });
    const g = 10 ** (gainDb / 20); for (let j = Math.max(0, -i); j < x.length && i + j < buf.length; j++) buf[i + j] += x[j] * g;
  };
  log('Placing sound effects\n');
  const fx = new Float64Array(N);
  (probe.cues || []).forEach((c, k) => {
    const { t, kind } = c, w = c.what;
    if (kind === 'paper_drop') { const [x, lead] = paperDrop(100 + k); place(fx, x, t - lead, -19.5, kind, w); }
    else if (kind === 'stamp') place(fx, stampHit(7 + k), t, -11.5, kind, w);
    else if (kind === 'pen') place(fx, pen(c.dur || 0.6, 20 + k), t, -21.5, kind, w);
    else if (kind === 'type') place(fx, key(200 + k), t, -29, kind, w);
    else if (kind === 'tick' && c.soft) place(fx, pop(60 + k), t, -32, kind, w);
    else if (kind === 'tick') place(fx, tick(60 + k, !!c.last), t, c.last ? -20 : -27, kind, w);
    else if (kind === 'boom') place(fx, boom(300 + k), t - 0.04, c.soft ? -21 : -17, kind, w);
    else if (kind === 'pop') place(fx, pop(500 + k), t, -27, kind, w);
    else if (kind === 'check') place(fx, check(600 + k), t, -27, kind, w);
    else if (kind === 'strike') place(fx, strike(700 + k), t, -27, kind, w);
    else if (kind === 'sonar') place(fx, sonar(800 + k), t, -25, kind, w);
    else if (kind === 'creak') place(fx, creak(900 + k), t, -21, kind, w);
    else if (kind === 'dive') place(fx, dive(1000 + k), t - 0.6, c.soft ? -21 : -18, kind, w);
    else if (kind === 'splash') place(fx, splash(1100 + k), t - 0.05, -22, kind, w);
  });
  // whooshes on the camera's own fast moves
  const R = probe.rows, col = (j) => Float64Array.from(R, (r) => r[j]), ct = col(0), cd = col(6);
  const gx = gradient(smooth(col(4)), ct), gy = gradient(smooth(col(5)), ct), gd = gradient(smooth(cd.map(Math.log)), ct);
  let v = gx.map((_, i) => Math.hypot(Math.hypot(gx[i], gy[i]) / (1.0196 * cd[i]), gd[i]));
  if (R[0].length > 9) { const gz = gradient(smooth(col(8)), ct), gt = gradient(smooth(col(9).map((d) => d * Math.PI / 180)), ct); v = v.map((x, i) => Math.hypot(x, Math.hypot(gz[i] / (1.0196 * cd[i]), gt[i] / 0.993))); }
  for (let i = 8; i < v.length - 8; i++) { let m = -Infinity; for (let j = i - 8; j <= i + 8; j++) m = Math.max(m, v[j]); if (v[i] >= 0.6 && v[i] === m) { const [x, pk] = whoosh(400 + i); place(fx, x, ct[i] - pk, v[i] < 1 ? -20 : -17, 'whoosh', `camera at ${(v[i] * 100).toFixed(0)} % of the frame a second`); } }
  log('Laying the narration\n');
  const voice = new Float64Array(N);
  for (const L of TM.lines) { const x = await pcm(path.join(filmDir, 'audio', 'vo', `${L.id}.wav`)); const i = Math.round(L.at * SR); for (let j = 0; j < x.length && i + j < N; j++) voice[i + j] += x[j]; }
  // effects held 12 dB under each spoken word
  const FR = 100, hop = SR / FR, nF = Math.floor(N / hop), cap = new Float64Array(nF).fill(Infinity);
  for (const L of TM.lines) for (const w of L.words) {
    const a0 = Math.floor((L.at + w.s) * SR), b0 = Math.floor((L.at + w.e) * SR);
    const lv = b0 > a0 ? rms(voice.subarray(a0, b0)) * 10 ** (-12 / 20) : Infinity;
    for (let f = Math.max(0, Math.floor(a0 / hop) - 2); f < Math.min(nF, Math.floor(b0 / hop) + 3); f++) cap[f] = Math.min(cap[f], lv);
  }
  let ef = new Float64Array(nF); for (let f = 0; f < nF; f++) ef[f] = rms(fx.subarray(f * hop, (f + 1) * hop));
  const ef5 = boxSame(ef, 5); ef = ef.map((x, i) => Math.max(x, ef5[i]));
  let gF = ef.map((x, i) => Math.min(1, cap[i] / (x + 1e-12)));
  gF = gF.map((_, i) => { let m = Infinity; for (let j = Math.max(0, i - 2); j < Math.min(nF, i + 3); j++) m = Math.min(m, gF[j]); return m; });
  gF = boxSame(gF, 7);
  for (let i = 0; i < N; i++) { const p = i / hop, f = Math.min(nF - 1, Math.floor(p)), g = f + 1 < nF ? gF[f] + (gF[f + 1] - gF[f]) * (p - f) : gF[nF - 1]; fx[i] *= g; }
  log('Building the music bed\n');
  const tt = Float64Array.from({ length: N }, (_, i) => i / SR);
  const fade = tt.map((t) => Math.min(1, Math.max(0, t / 2)) * Math.min(1, Math.max(0, (E.end_fade + 2.4 - t) / 2.4)));
  const env = boxSame(voice.map(Math.abs), Math.floor(0.25 * SR));
  const pos = env.filter((x) => x > 0).sort(); const p60 = pos.length ? pos[Math.floor(0.6 * (pos.length - 1))] : 1;
  const duck = boxSame(env.map((x) => Math.min(1, Math.max(0, x / p60))), Math.floor(0.4 * SR));
  let bed;
  if (music) { const m = await pcm(music); bed = new Float64Array(N); bed.set(m.subarray(0, N)); const nz = bed.filter((x) => x !== 0); const g = 10 ** (-24 / 20) / (rms(nz) + 1e-9); bed = bed.map((x) => x * g); }
  else {
    const r = rng(7), air = boxSame(r.normals(N), 48);
    bed = tt.map((t, i) => { let s = 0; for (const [f, a] of [[55, 1], [82.4, 0.6], [110, 0.35], [164.8, 0.12]]) s += Math.sin(2 * Math.PI * f * t + 3 * Math.sin(2 * Math.PI * 0.05 * t + f)) * a; return s * (0.8 + 0.2 * Math.sin(2 * Math.PI * 0.11 * t)) + air[i] * 0.25; });
    const g = 10 ** (-33 / 20) / (rms(bed) + 1e-9); bed = bed.map((x) => x * g);
  }
  if (R[0].length > 9 && R.some((r) => r[3] < 0)) {   // under the surface: muffled bed and a deep hum
    const under = boxSame(interp(tt, ct, col(3).map((z) => -z)).map((x) => Math.min(1, Math.max(0, x / 0.25))), Math.floor(0.2 * SR));
    const muff = boxSame(bed, Math.floor(0.004 * SR)), hb = band(N, 28, 140, rng(11));
    let hum = tt.map((t, i) => hb[i] * 0.9 + Math.sin(2 * Math.PI * 41 * t) * 0.5); const hg = rms(bed) * 1.3 / (rms(hum) + 1e-9); hum = hum.map((x) => x * hg);
    bed = bed.map((x, i) => x * (1 - under[i]) + (muff[i] + hum[i] * 0.55) * under[i]);
  }
  const fxMusic = new Float64Array(N), mix = new Float64Array(N);
  for (let i = 0; i < N; i++) { fxMusic[i] = fx[i] + bed[i] * fade[i] * 10 ** (-14 * duck[i] / 20); mix[i] = voice[i] + fxMusic[i]; }
  log('Mastering to -16 LUFS\n');
  const tmp = path.join(OUT, '_pre.wav'), mixFile = path.join(OUT, 'mix.wav'); let g = 1, I = 0, P = 0;
  for (let k = 0; k < 4; k++) {
    await wav(tmp, mix.map((x) => x * g), 'pcm_f32le');
    await run(['-v', 'error', '-y', '-i', tmp, '-af', `aresample=${SR * 4},alimiter=limit=${(10 ** (-1.4 / 20)).toFixed(4)}:attack=1.5:release=60:level=0,aresample=${SR}`, '-c:a', 'pcm_s24le', mixFile]);
    [I] = await lufs(mixFile); if (Math.abs(I + 16) <= 0.15) break; g *= 10 ** ((-16 - I) / 20);
  }
  fs.rmSync(tmp, { force: true });
  await wav(path.join(OUT, 'stem_voice.wav'), voice.map((x) => x * g), 'pcm_f32le');
  await wav(path.join(OUT, 'stem_fx_music.wav'), fxMusic.map((x) => x * g), 'pcm_f32le');
  fs.writeFileSync(path.join(OUT, 'cues.json'), JSON.stringify(placed.sort((a, b) => a.t - b.t), null, 1));
  [I, P] = await lufs(mixFile);
  log(`Mix: ${I.toFixed(1)} LUFS as heard, true peak ${P.toFixed(1)} dBTP, ${placed.length} sounds placed\n`);
  return { mix: mixFile, voice: path.join(OUT, 'stem_voice.wav'), lufs: I, peak: P, sounds: placed.length };
}

module.exports = { mixFilm, fft, bandpass, boxSame };
