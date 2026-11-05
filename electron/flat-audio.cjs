// Sound design for the flat explainer kit, ported from the reference workflow's audio templates
// (templates/audio: timeline.py -> sfx.py -> mix.py). Pure Node: a cue table read from the scene,
// synthesized SFX + ambience beds at 48 kHz into one stereo stem written as WAV. Mixing happens in
// exportMp4 (render.cjs), where the music is ducked by the voice with sidechaincompress. Levels follow
// the reference convention: each EVENT sits SFX_DB under its naive level; ambience BEDS keep theirs.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SR = 48000;
const SFX_DB = -6.0;
const OUTDOOR = new Set(['town_street', 'town_square', 'field', 'forest', 'river', 'sea', 'snow_field', 'battlefield', 'desert']);
const MOODS = new Set(['noon', 'golden', 'sunset', 'dusk', 'night', 'interior_warm', 'interior_cold']);

// ------------------------------------------------ tiny DSP kit (dsp.py stand-in)
function rng(seed) {
  let a = seed >>> 0;
  const rand = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rand.uniform = (lo, hi) => lo + rand() * (hi - lo);
  return rand;
}
const ns = dur => Math.max(0, Math.round(dur * SR));
const envN = n => new Float32Array(n);
const db = of => Math.pow(10, of / 20);
const lowpass = (x, cutoff) => {
  const a = 1 - Math.exp((-2 * Math.PI * Math.min(cutoff, SR * 0.45)) / SR), out = envN(x.length);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); out[i] = y; }
  return out;
};
const highpass = (x, cutoff) => {
  const lp = lowpass(x, cutoff), out = envN(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] - lp[i];
  return out;
};
const bandpass = (x, lo, hi) => lowpass(highpass(x, lo), hi);
const white = (n, r) => { const out = envN(n); for (let i = 0; i < n; i++) out[i] = r.uniform(-1, 1); return out; };
// slow smooth random amplitude curve at hertz hz, linear-interpolated from knots
const breath = (n, hz, r) => {
  const step = Math.max(2, Math.round(SR / Math.max(hz * 5, 0.01)));
  const knots = Math.ceil(n / step) + 2, k = white(knots, r), out = envN(n);
  for (let i = 0; i < n; i++) {
    const p = i / step, j = Math.min(knots - 2, Math.floor(p)), f = p - j;
    out[i] = 0.5 + 0.5 * (k[j] + (k[j + 1] - k[j]) * f);
  }
  return out;
};
const sine = (n, hz) => {
  const out = envN(n), w = (2 * Math.PI * hz) / SR;
  for (let i = 0; i < n; i++) out[i] = Math.sin(w * i);
  return out;
};
const decayEnv = (n, tau, attack = 0.004) => {
  const out = envN(n), at = Math.max(1, ns(attack));
  for (let i = 0; i < n; i++) out[i] = i < at ? i / at : Math.exp(-(i - at) / (SR * tau));
  return out;
};
const fade = (x, fin, fout) => {
  const a = ns(fin), b = ns(fout), n = x.length;
  for (let i = 0; i < Math.min(a, n); i++) x[i] *= i / Math.max(a, 1);
  for (let i = 0; i < Math.min(b, n); i++) x[n - 1 - i] *= i / Math.max(b, 1);
  return x;
};
const norm = (x, target = 1) => {
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  const g = target / Math.max(p, 1e-9);
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
};

// ------------------------------------------------ generators; mono, peak-normalized, level applied later
const breeze = (dur, r) => {
  const n = ns(dur), base = norm(lowpass(white(n, r), 750), 0.6), mod = breath(n, 0.12, r);
  for (let i = 0; i < n; i++) base[i] *= 0.75 + 0.45 * mod[i];
  return norm(base, 1);
};
const birds = (dur, r, chirpsPerS = 0.3) => {
  const n = ns(dur), out = envN(n), count = Math.round(dur * chirpsPerS);
  for (let c = 0; c < count; c++) {
    const at = ns(r.uniform(0, Math.max(0.1, dur - 0.3))), len = ns(r.uniform(0.05, 0.15));
    const f0 = r.uniform(2400, 4200), wob = r.uniform(7, 13) , sweep = r.uniform(1.05, 1.3);
    let phi = 0; const dphi = (2 * Math.PI * f0) / SR;
    for (let i = 0; i < len && at + i < n; i++) {
      phi += dphi * (1 + 0.25 * Math.sin((2 * Math.PI * wob * i) / len) * 0.3) * (1 + (sweep - 1) * (i / len));
      out[at + i] += Math.sin(phi) * Math.pow(Math.sin(Math.PI * i / len), 2);
    }
  }
  return norm(out, 0.25);
};
const rainBed = (dur, r) => {
  const n = ns(dur), hiss = norm(highpass(white(n, r), 700), 0.55), mod = breath(n, 0.7, r);
  for (let i = 0; i < n; i++) hiss[i] *= 0.7 + 0.35 * mod[i];
  return hiss;
};
const roomTone = (dur, r) => {
  const n = ns(dur), out = lowpass(white(n, r), 220), hum = sine(n, 118);
  for (let i = 0; i < n; i++) out[i] += hum[i] * 0.06;
  return norm(out, 0.35);
};
const whoosh = (dur, r, opts = {}) => {
  const n = ns(dur), src = white(n, r), out = envN(n);
  const f0 = opts.f0 || 320, f1 = opts.f1 || 2200, peakAt = opts.peakAt || 0.4, skew = opts.skew || 1.4;
  const p = Math.max(1, Math.floor(n * peakAt));
  let l1 = 0, l2 = 0;
  for (let i = 0; i < n; i++) {
    const fHz = f0 * Math.pow(f1 / f0, i / n);
    const a = 1 - Math.exp((-2 * Math.PI * fHz) / SR);
    l1 += a * (src[i] - l1);
    l2 += a * (l1 - l2);
    const amp = i <= p ? Math.pow((i + 1) / (p + 1), 1 / skew) : Math.pow(Math.max(0, 1 - (i - p) / (n - p)), 1.15);
    out[i] = (l1 - l2) * amp;
  }
  return norm(out, 1);
};
const flashBoom = (dur, r) => {
  const n = ns(dur), out = envN(n), rise = Math.floor(n * 0.44), src = white(n, r);
  let y = 0;
  for (let i = 0; i < rise; i++) { y += 0.04 * (src[i] - y); out[i] = y * Math.pow(i / rise, 1.5) * 1.6; }
  const boomLen = n - rise, boom = sine(boomLen, 62), tau = SR * 0.12;
  for (let i = 0; i < boomLen; i++) out[rise + i] = boom[i] * Math.exp(-i / tau) * 0.9;
  return norm(out, 1);
};
// The punchline boom: a hard-hit low drum with a pitch drop and a little grit.
const vineBoom = () => {
  const n = ns(1.1), out = envN(n); let phi = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, f = 48 + 70 * Math.exp(-t * 18); phi += (2 * Math.PI * f) / SR; const env = Math.min(1, t * 400) * Math.exp(-t * 3.2); const x = Math.sin(phi) + 0.35 * Math.sin(2 * phi) + 0.12 * Math.sin(3 * phi); out[i] = Math.tanh(x * 1.8) * env; }
  return norm(out, 1);
};
const chime = (dur, r) => {
  const n = ns(dur), out = envN(n);
  for (const [f, g, tau] of [[1980, 1.0, 0.22], [2640, 0.55, 0.3], [3410, 0.42, 0.17], [5150, 0.22, 0.09]]) {
    const part = sine(n, f), e = SR * tau;
    const detune = r.uniform(0.97, 1.03);
    for (let i = 0; i < n; i++) out[i] += Math.sin((2 * Math.PI * f * detune * i) / SR) * Math.exp(-i / e) * g;
  }
  const tickLen = Math.min(n, ns(0.02)), tick = highpass(white(tickLen, r), 3200);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i] * Math.exp(-i / (SR * 0.004)) * 0.35;
  return norm(out, 1);
};
const splash = (dur, r) => {
  const n = Math.min(ns(dur), ns(1.2)), out = envN(n);
  const spray = highpass(white(n, r), 1400), body = lowpass(white(n, r), 320);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = spray[i] * Math.exp(-t / 0.16) * 0.95 + body[i] * Math.exp(-t / 0.4) * 0.55;
  }
  const slap = Math.min(n, ns(0.05)), sl = white(slap, r);
  for (let i = 0; i < slap; i++) out[i] += sl[i] * Math.exp(-i / (SR * 0.008)) * 1.1;
  return norm(out, 1);
};
const puff = dur => {
  const n = ns(dur), src = white(n, rng(7)), out = envN(n), a = 1 - Math.exp((-2 * Math.PI * 600) / SR);
  let y = 0;
  for (let i = 0; i < n; i++) { y += a * (src[i] - y); out[i] = y * Math.exp(-i / (SR * 0.07)) * 1.5; }
  return norm(out, 1);
};
const rumble = (dur, r) => {
  const n = ns(dur), low = sine(n, r.uniform(38, 55)), air = lowpass(white(n, r), 140), out = envN(n);
  for (let i = 0; i < n; i++) out[i] = (low[i] * 0.8 + air[i] * 0.5) * Math.exp(-i / (SR * dur * 0.35));
  return norm(out, 1);
};
const shimmer = (dur, r) => {
  const n = ns(dur), air = norm(bandpass(white(n, r), 2600, 7000), 0.5);
  let phi = 0; const dphi = (2 * Math.PI * 7) / SR;
  for (let i = 0; i < n; i++) { phi += dphi; air[i] *= 0.6 + 0.4 * Math.sin(phi); }
  for (let k = 0; k < 4; k++) {
    const at = ns(r.uniform(0.05, Math.max(0.06, dur * 0.5))), len = Math.min(n - at, ns(0.06)), f = r.uniform(3200, 6000);
    if (len <= 0) continue;
    const part = sine(len, f);
    for (let i = 0; i < len; i++) air[at + i] += part[i] * Math.exp(-i / (SR * 0.018)) * 0.4;
  }
  return norm(air, 1);
};
const thud = () => {
  const n = ns(0.35), out = envN(n), body = sine(n, 62), e = decayEnv(n, 0.11, 0.002);
  for (let i = 0; i < n; i++) out[i] = body[i] * e[i];
  const kLen = ns(0.06), knock = lowpass(white(kLen, rng(7)), 900);
  for (let i = 0; i < kLen; i++) out[i] += knock[i] * Math.exp(-i / (SR * 0.012)) * 0.8;
  return norm(out, 1);
};
const stomp = (r, width = 0.3) => {
  const n = ns(0.3), out = envN(n), booms = Math.max(1, Math.round(1 + width * 3));
  for (let b = 0; b < booms; b++) {
    const dt = ns(r.uniform(0, 0.02)) * (b ? 1.6 : 1), f = r.uniform(48, 72);
    for (let i = 0; i < n - dt; i++) out[dt + i] += Math.sin((2 * Math.PI * f * i) / SR) * Math.exp(-i / (SR * 0.09)) / booms;
  }
  const kLen = ns(0.09), kick = lowpass(white(kLen, r), 260);
  for (let i = 0; i < kLen; i++) out[i] += kick[i] * Math.exp(-i / (SR * 0.02)) * 0.55;
  return norm(out, 1);
};
const murmurs = (dur, r, voices = 12) => {
  const n = ns(dur), out = envN(n), step = ns(0.22);
  const knots = Math.ceil(n / step) + 2, speak = white(knots, r), scratch = envN(n);
  for (let v = 0; v < voices; v++) {
    const base = (v % 2 ? r.uniform(95, 150) : r.uniform(170, 245)) * r.uniform(0.96, 1.04);
    const gain = r.uniform(0.22, 0.75), cut = r.uniform(1800, 3200);
    let phi = 0; const dphi = (2 * Math.PI * base) / SR, wob = r.uniform(2.6, 4.2), wp = r.uniform(0, 6.3);
    for (let i = 0; i < n; i++) {
      const j = Math.min(knots - 2, Math.floor(i / step)), amp = Math.max(0, speak[j]);
      phi += dphi * (1 + 0.05 * Math.sin((2 * Math.PI * wob * i) / SR + wp));
      scratch[i] = Math.min(1, amp * 2.2) * Math.sin(phi);
    }
    const voiced = lowpass(scratch, cut);
    for (let i = 0; i < n; i++) out[i] += voiced[i] * gain;
  }
  return fade(norm(out, 1), 0.25, 0.6);
};

// ------------------------------------------------ added beds and events: waves, river, wind, crickets, fire, steps, laughter
const swellEnv = (n, r, period = 6) => {
  const out = envN(n), ph = r.uniform(0, 6.3), p2 = r.uniform(0, 6.3);
  for (let i = 0; i < n; i++) { const t = i / SR; out[i] = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin((2 * Math.PI * t) / period + ph), 2) * (0.8 + 0.2 * Math.sin((2 * Math.PI * t) / (period * 2.7) + p2)); }
  return out;
};
const wavesBed = (dur, r) => {
  const n = ns(dur), body = norm(lowpass(white(n, r), 520), 1), hiss = norm(bandpass(white(n, r), 1800, 6000), 0.6), env = swellEnv(n, r, r.uniform(5.5, 7.5));
  const out = envN(n);
  for (let i = 0; i < n; i++) out[i] = body[i] * env[i] * 0.9 + hiss[i] * Math.pow(env[i], 3) * 0.45;
  return norm(out, 1);
};
const riverBed = (dur, r) => {
  const n = ns(dur), water = norm(bandpass(white(n, r), 350, 2600), 1), out = envN(n), step = ns(0.07);
  let g = 0.6;
  for (let i = 0; i < n; i++) { if (i % step === 0) g = 0.45 + r() * 0.55; out[i] = water[i] * g; }
  return norm(lowpass(out, 3400), 1);
};
const windBed = (dur, r) => {
  const n = ns(dur), air = norm(bandpass(white(n, r), 180, 1100), 1), env = swellEnv(n, r, r.uniform(3.5, 5)), out = envN(n);
  let phi = 0;
  for (let i = 0; i < n; i++) { phi += (2 * Math.PI * (520 + 140 * env[i])) / SR; out[i] = air[i] * env[i] + Math.sin(phi) * 0.04 * Math.pow(env[i], 4); }
  return norm(out, 1);
};
const crickets = (dur, r) => {
  const n = ns(dur), out = envN(n);
  for (let c = 0; c < 3; c++) {
    const f = r.uniform(4200, 5200), rate = r.uniform(1.2, 2.2), off = r.uniform(0, 1);
    for (let i = 0; i < n; i++) { const t = i / SR, chirp = ((t * rate + off) % 1) < 0.18 ? Math.abs(Math.sin(2 * Math.PI * 34 * t)) : 0; out[i] += Math.sin(2 * Math.PI * f * t) * chirp * 0.25; }
  }
  return out;
};
const crackle = (dur, r) => {
  const n = ns(dur), out = norm(lowpass(white(n, r), 500), 0.25);
  for (let k = 0; k < dur * 14; k++) { const at = ns(r.uniform(0, dur)), len = ns(0.004 + r() * 0.01), amp = r.uniform(0.3, 1); for (let i = 0; i < len && at + i < n; i++) out[at + i] += (r() * 2 - 1) * amp * Math.exp(-i / (len * 0.3)); }
  return norm(out, 1);
};
const footstep = r => {
  const n = ns(0.16), out = envN(n), scuff = lowpass(white(n, r), 1400);
  for (let i = 0; i < n; i++) out[i] = scuff[i] * Math.exp(-i / (SR * 0.025)) + Math.sin((2 * Math.PI * 95 * i) / SR) * Math.exp(-i / (SR * 0.03)) * 0.5;
  return norm(out, 1);
};
const laugh = (dur, r) => {
  // A short "ha-ha-ha": voiced pulses with a falling pitch and a breathy edge, never a loud cackle.
  const n = ns(dur), out = envN(n), pulses = Math.max(3, Math.round(dur * 5)), f0 = r.uniform(150, 230), breath = bandpass(white(n, r), 900, 3200);
  for (let p = 0; p < pulses; p++) {
    const at = ns(p * 0.19), len = ns(0.14), pitch = f0 * (1 - p * 0.04);
    let phi = 0;
    for (let i = 0; i < len && at + i < n; i++) {
      phi += (2 * Math.PI * pitch) / SR;
      const env = Math.sin(Math.PI * i / len);
      out[at + i] += (Math.sin(phi) + 0.5 * Math.sin(2 * phi) + 0.25 * Math.sin(3 * phi)) * env * 0.5 + breath[at + i] * env * 0.35;
    }
  }
  return norm(lowpass(out, 3800), 1);
};

const growl = (dur, r) => { const n = ns(dur), body = lowpass(white(n, r), 160), out = envN(n); for (let i = 0; i < n; i++) { const t = i / n; out[i] = body[i] * Math.sin(Math.PI * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 7 * i / SR)); } return norm(out, 1); };
const gulp = () => { const n = ns(0.22), out = envN(n); let phi = 0; for (let i = 0; i < n; i++) { const t = i / n; phi += (2 * Math.PI * (320 - 200 * t)) / SR; out[i] = Math.sin(phi) * Math.sin(Math.PI * t); } return norm(out, 1); };
const chew = r => { const n = ns(0.9), out = envN(n); for (let k = 0; k < 4; k++) { const at = ns(k * 0.21), len = ns(0.07), c = lowpass(white(len, r), 1200); for (let i = 0; i < len && at + i < n; i++) out[at + i] += c[i] * Math.exp(-i / (SR * 0.02)); } return norm(out, 1); };
const sigh = (dur, r) => { const n = ns(dur), air = bandpass(white(n, r), 350, 1600), out = envN(n); for (let i = 0; i < n; i++) { const t = i / n; out[i] = air[i] * Math.min(1, t * 6) * Math.pow(1 - t, 1.5); } return norm(out, 1); };
const chatter = r => { const n = ns(0.7), out = envN(n); for (let k = 0; k < 12; k++) { const at = ns(k * 0.055), len = ns(0.012), c = highpass(white(len, r), 1500); for (let i = 0; i < len && at + i < n; i++) out[at + i] += c[i]; } return norm(out, 1); };
const FEELING_SOUND = { hungry: ['growl', 1.0, -14], thirsty: ['gulp', 0.22, -15], tasting: ['chew', 0.9, -17], furious: ['grumble', 1.2, -14], angry: ['grumble', 1.0, -16], cold: ['chatter', 0.7, -16], hot: ['sigh', 0.9, -17], exhausted: ['sigh', 1.0, -16], relieved: ['sigh', 0.9, -17] };

// ------------------------------------------------ score: a quiet bed of music that follows the mood
const NOTE = m => 440 * Math.pow(2, (m - 69) / 12);
const PROGRESSIONS = { warm: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], dark: [[57, 60, 64], [53, 57, 60], [52, 55, 59], [57, 60, 64]].map(c => [c[0] - 3, c[1] - 3, c[2] - 4]) };
function renderScore(scene) {
  let total = 0; const spans = [];
  for (const shot of scene.shots) { const d = Math.max(0, Number(shot.duration) || 0); spans.push({ t0: total, t1: total + d, mood: shot.flat?.mood || 'noon' }); total += d; }
  const N = ns(total) + ns(1.5), out = [envN(N), envN(N)], bar = 2.4, r = rng(4242);
  const moodAt = t => (spans.find(x => t >= x.t0 && t < x.t1) || spans[spans.length - 1] || { mood: 'noon' }).mood;
  for (let b = 0; b * bar < total + 0.5; b++) {
    const t = b * bar, dark = ['night', 'dusk', 'interior_cold'].includes(moodAt(t)), chord = (dark ? PROGRESSIONS.dark : PROGRESSIONS.warm)[b % 4];
    const len = ns(bar + 0.6), start = ns(t);
    for (const [k, m] of chord.entries()) {
      const f = NOTE(m), pan = (k - 1) * 0.3;
      for (let i = 0; i < len && start + i < N; i++) {
        const e = Math.min(1, i / ns(0.5)) * Math.min(1, (len - i) / ns(0.6));
        const v = (Math.sin((2 * Math.PI * f * i) / SR) + 0.3 * Math.sin((2 * Math.PI * f * 2 * i) / SR)) * e * 0.12;
        out[0][start + i] += v * (1 - pan); out[1][start + i] += v * (1 + pan);
      }
    }
    for (let k = 0; k < 4; k++) { // a soft plucked arpeggio over the pad
      const m = chord[k % 3] + 12, at = start + ns(k * bar / 4), len2 = ns(0.6), f = NOTE(m);
      for (let i = 0; i < len2 && at + i < N; i++) { const v = Math.sin((2 * Math.PI * f * i) / SR) * Math.exp(-i / (SR * 0.18)) * 0.09 * (0.8 + 0.2 * r()); out[0][at + i] += v; out[1][at + i] += v; }
    }
  }
  for (let c = 0; c < 2; c++) out[c] = fade(lowpass(out[c], 5000), 1.2, 1.5);
  let p = 0; for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) p = Math.max(p, Math.abs(out[c][i]));
  const g = db(-12) / Math.max(p, 1e-9); for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) out[c][i] *= g;
  return out;
}

// ------------------------------------------------ cue table (sfx.py cues(), driven by the scene)
const FX_SOUND = { punch: ['vineBoom', -5], flash: ['flashBoom', -6], sparkle: ['chime', -13], splash: ['splash', -9], dust: ['puff', -17], smoke: ['rumble', -15], glow: ['shimmer', -14], shake: ['thud', -10] };
const JOIN_SOUND = { glide: { sound: 'joinWhoosh', dur: 0.7, level: -27, opts: { f0: 300, f1: 1700, peakAt: 0.35 } }, whip: { sound: 'joinWhoosh', dur: 0.5, level: -24, opts: { f0: 400, f1: 2600, peakAt: 0.4 } }, cut: { sound: 'sharpWhoosh', dur: 0.26, level: -26, opts: { f0: 800, f1: 3200, peakAt: 0.35 } } };
const FX_LEVEL_DROP = { flashBoom: -6, chime: -13, splash: -9, puff: -17, rumble: -15, shimmer: -14, thud: -10, stomp: -8, murmur: -10 };
const BED_DB = { rain: -26, outdoor: -29, room: -34, sea: -24, river: -27, wind: -27 };
const MOOD_SCALE = { noon: 1, golden: 0.9, sunset: 0.8, dusk: 0.55, night: 0.4, interior_warm: 1, interior_cold: 0.9 };
const BIRDS_RATE = { noon: 0.45, golden: 0.3, sunset: 0.15, dusk: 0.1 };

const WIND_SETS = new Set(['snow_field', 'desert', 'battlefield']);
const ambienceClass = (set, fx) => ((fx || []).some(f => f.type === 'rain' || f.type === 'snow')) ? ((fx || []).some(f => f.type === 'rain') ? 'rain' : 'wind')
  : set === 'sea' ? 'sea' : set === 'river' ? 'river' : WIND_SETS.has(set) ? 'wind' : (OUTDOOR.has(set) ? 'outdoor' : 'room');

// MS Paint scenes: ambience from the drawn background and weather.
const paintAmbience = p => { const w = (p.items || []).find(it => it.type === 'weather'); if (w) return w.kind === 'rain' ? 'rain' : 'wind'; return ({ ocean: 'sea', 'sky-mountains': 'wind', desert: 'wind', storm: 'wind', grass: 'outdoor', city: 'outdoor' })[p.bg] || 'room'; };

function sceneSignature(scene) {
  return crypto.createHash('sha256').update(JSON.stringify({
    kit: scene.kit,
    worlds: scene.worlds || {},
    shots: (scene.shots || []).map(shot => ({
      id: shot.id, duration: shot.duration, sentences: shot.sentences,
      flat: shot.flat && { world: shot.flat.world, mood: shot.flat.mood, transition: shot.flat.transition, fx: shot.flat.fx, crowds: shot.flat.crowds },
      lp: shot.lp && shot.lp.items.map(it => [it.type, it.at]),
      b3: shot.b3 && [shot.b3.move, (scene.parts || []).length],
      scp: shot.scp && [shot.scp.set, shot.scp.fx, shot.scp.monster?.at, shot.scp.insert?.at],
      paint: shot.paint && { bg: shot.paint.bg, items: (shot.paint.items || []).map(it => [it.type, it.at, it.style, it.x, it.walkTo]) },
    })),
  })).digest('hex').slice(0, 16);
}

function buildCues(scene) {
  const C = [], offsets = [];
  let total = 0;
  for (const shot of scene.shots) { offsets.push(total); total += Number(shot.duration) || 0; }

  let run = null;
  const flush = () => {
    if (run && run.t1 - run.t0 > 0) C.push({ kind: 'bed', class: run.class, t: run.t0, end: run.t1, mood: run.mood, desc: `${run.class} ambience (${run.mood})` });
    run = null;
  };
  scene.shots.forEach((shot, i) => {
    const flat = shot.flat || {}, fx = flat.fx || [];
    const cls = shot.b3 ? 'outdoor' : shot.scp ? (['forest-night', 'countryside', 'town-aerial', 'mansion-night'].includes(shot.scp.set) ? (shot.scp.fx === 'rain' ? 'rain' : 'wind') : 'room') : shot.lp ? 'room' : shot.paint ? paintAmbience(shot.paint) : ambienceClass(scene.worlds?.[flat.world]?.set || flat.world, fx);
    const mood = MOODS.has(flat.mood) ? flat.mood : 'noon';
    const t0 = offsets[i], t1 = t0 + Math.max(0, Number(shot.duration) || 0);
    if (!run || run.class !== cls || (run.mood === 'night') !== (mood === 'night')) { flush(); run = { class: cls, mood, t0, t1 }; }
    else { run.t1 = t1; run.mood = i ? run.mood : mood; }
    if (i === scene.shots.length - 1) flush();
  });

  scene.shots.forEach((shot, i) => {
    const t = offsets[i], flat = shot.flat || {}, dur = Math.max(0, Number(shot.duration) || 0);
    if (shot.b3) { // 3D informational: a soft whoosh per line; part sounds are added once, below
      if (i > 0) { const spec = JOIN_SOUND.glide; C.push({ kind: 'event', sound: spec.sound, dur: spec.dur, opts: spec.opts, t, level: spec.level + 2, p: 0, desc: `shot ${i + 1}` }); }
      if (i === 0) for (const part of scene.parts || []) {
        if ((part.at || 0) > 0.2) C.push({ kind: 'event', sound: part.anim === 'pour' ? 'splash' : part.anim === 'drop' ? 'thud' : 'puff', dur: 0.7, t: part.at, level: part.anim === 'drop' ? -14 : -19, p: 0, desc: `${part.id} appears` });
        for (const h of part.highlights || []) C.push({ kind: 'event', sound: 'shimmer', dur: 0.8, t: h, level: -17, p: 0, desc: `${part.id} glows` });
      }
      return;
    }
    if (shot.scp) { // SCP: a low whoosh per picture, a rumble when the monster appears, a stinger on inserts
      if (i > 0) { const spec = JOIN_SOUND.glide; C.push({ kind: 'event', sound: spec.sound, dur: spec.dur, opts: spec.opts, t, level: spec.level, p: 0, desc: `new picture ${i + 1}` }); }
      if (shot.scp.monster) C.push({ kind: 'event', sound: 'rumble', dur: 2.5, t: t + (shot.scp.monster.at || 0), level: -12, p: 0, desc: 'anomaly appears' });
      if (shot.scp.insert) C.push({ kind: 'event', sound: 'thud', dur: 0.7, t: t + (shot.scp.insert.at || 0), level: -16, p: 0, desc: 'document insert' });
      if (shot.scp.fx === 'embers') C.push({ kind: 'event', sound: 'crackle', dur: Math.max(0.6, dur), t, level: -18, p: 0, desc: 'fire crackle' });
      return;
    }
    if (shot.lp) { // low poly: a whoosh per diagram, a pop per item, chimes for a marquee
      if (i > 0) { const spec = JOIN_SOUND.glide; C.push({ kind: 'event', sound: spec.sound, dur: spec.dur, opts: spec.opts, t, level: spec.level + 3, p: 0, desc: `new diagram ${i + 1}` }); }
      for (const it of shot.lp.items || []) C.push({ kind: 'event', sound: it.type === 'marquee' ? 'chime' : 'gulp', dur: it.type === 'marquee' ? 0.8 : 0.22, t: t + (it.at || 0), level: it.type === 'marquee' ? -14 : -21, p: 0, desc: `${it.type} pops in` });
      return;
    }
    if (shot.paint) { // a soft whoosh on each new drawing, a pop as each item appears, a thud on red warnings
      if (i > 0) { const spec = JOIN_SOUND.cut; C.push({ kind: 'event', sound: spec.sound, dur: spec.dur, opts: spec.opts, t, level: spec.level, p: 0, desc: `new drawing ${i + 1}` }); }
      for (const it of shot.paint.items || []) {
        if (it.type === 'weather' || (it.type === 'char' && (it.at || 0) < 0.05)) continue;
        const warn = it.type === 'text' && it.style === 'warning';
        C.push({ kind: 'event', sound: warn ? 'thud' : 'gulp', dur: warn ? 0.7 : 0.22, t: t + (it.at || 0), level: warn ? -14 : -22, p: Math.max(-0.5, Math.min(0.5, ((it.x ?? 50) - 50) / 80)), desc: `${it.type} pops in` });
        if (it.walkTo != null) { const over = it.over || 1.5; for (let k = 0; k < over * 2; k++) C.push({ kind: 'event', sound: 'step', dur: 0.16, t: t + (it.at || 0) + k * 0.5, level: -21, p: 0, desc: `${it.who} footstep` }); }
      }
      return;
    }
    // A soft whoosh only where the picture changes place; a gliding camera makes no sound.
    if (i > 0 && scene.shots[i - 1].flat?.world !== flat.world) {
      const spec = JOIN_SOUND[flat.transition] || JOIN_SOUND.glide;
      C.push({ kind: 'event', sound: spec.sound, dur: spec.dur, opts: spec.opts, t, level: spec.level, p: 0, desc: `${flat.transition} transition into shot ${i + 1}` });
      if (i === 1 && flat.transition === 'cut') C.push({ kind: 'event', sound: 'flashBoom', dur: 0.8, t, level: -6, p: 0, desc: 'white flash on the hook cut: reverse swell + low whoomp' });
    }
    for (const f of flat.fx || []) {
      const [sound, level] = FX_SOUND[f.type] || [null, 0];
      if (!sound) continue;
      const pan = Number.isFinite(f?.position?.[0]) ? Math.max(-0.6, Math.min(0.6, (f.position[0] || 0) * 0.3)) : 0;
      C.push({ kind: 'event', sound, dur: sound === 'splash' ? 0.9 : sound === 'flashBoom' ? 0.8 : sound === 'vineBoom' ? 1.1 : 0.7, t: t + Math.max(0, Number(f.at) || 0), level, p: pan, desc: `${f.type} fx -> ${sound}` });
    }
    for (const crowd of flat.crowds || []) {
      if (String(crowd.pose || '').toLowerCase() !== 'march') continue;
      const count = Math.max(1, Math.ceil(dur / 0.5));
      for (let k = 0; k < count; k++) C.push({ kind: 'event', sound: 'stomp', dur: 0.3, t: t + 0.5 * k, level: FX_LEVEL_DROP.stomp, p: 0, desc: `crowd in step (${crowd.cast || 'crowd'}), footfall ${k + 1}` });
      break;
    }
    const props = scene.worlds?.[flat.world]?.props || [];
    if (props.some(p => p.type === 'fireplace' || p.type === 'campfire')) C.push({ kind: 'event', sound: 'crackle', dur: Math.max(0.6, dur), t, level: -16, p: 0, desc: 'fire crackle' });
    for (const person of flat.characters || []) {
      for (const m of person.moves || []) { // footsteps for a walk, about two per second
        const steps = Math.max(1, Math.round((m.over || 1) * 2));
        for (let k = 0; k < steps; k++) C.push({ kind: 'event', sound: 'step', dur: 0.16, t: t + (m.at || 0) + k * 0.5, level: -19, p: 0, desc: `${person.id} footstep` });
      }
      const laughs = [person.expression === 'laughing' ? 0 : null, ...(person.expressions || []).filter(e => e.value === 'laughing').map(e => e.at || 0)].filter(v => v !== null);
      for (const at of laughs) C.push({ kind: 'event', sound: 'laugh', dur: 0.9, t: t + at + 0.05, level: -15, p: 0, desc: `${person.id} laughs` });
      for (const e of [{ at: 0, value: person.expression }, ...(person.expressions || [])]) { const s = FEELING_SOUND[e.value]; if (s) C.push({ kind: 'event', sound: s[0], dur: s[1], t: t + (e.at || 0) + 0.1, level: s[2], p: 0, desc: `${person.id} feels ${e.value}` }); }
    }
    if ((flat.crowds || []).length && dur > 0.6) {
      C.push({ kind: 'event', sound: 'murmur', dur: Math.min(dur, 6), t, level: FX_LEVEL_DROP.murmur, p: 0, desc: 'crowd murmur under the shot' });
    }
  });
  return { cues: C, duration: total };
}

// ------------------------------------------------ stem render (sfx.py render())
let seedCursor = 7333;
const nextSeed = () => (seedCursor += 991);

function stereoPair(mono) {
  const pair = [envN(mono.length), envN(mono.length)];
  for (let i = 0; i < mono.length; i++) { pair[0][i] = mono[i]; pair[1][i] = mono[i]; }
  return pair;
}
function placeMono(target, x, t0, pan = 0) {
  const start = ns(Math.max(t0, 0)), gl = db(-4.5 + pan * 2.2), gr = db(-4.5 - pan * 2.2);
  for (let i = 0; i < x.length; i++) {
    const j = start + i;
    if (j >= target[0].length) break;
    target[0][j] += x[i] * gl;
    target[1][j] += x[i] * gr;
  }
}
function placeStereo(target, pair, t0) {
  const start = ns(Math.max(t0, 0));
  for (let c = 0; c < 2; c++) for (let i = 0; i < pair[c].length; i++) {
    const j = start + i;
    if (j >= target[c].length) break;
    target[c][j] += pair[c][i];
  }
}

function synthBed(cue, dur) {
  const r = rng(nextSeed());
  if (cue.class === 'rain') return [fade(rainBed(dur, r), dur * 0.25, 0.4), fade(rainBed(dur, r), dur * 0.25, 0.4)];
  if (cue.class === 'room') return [fade(roomTone(dur, r), dur * 0.25, 0.4), fade(roomTone(dur, r), dur * 0.25, 0.4)];
  const fadePair = make => [fade(make(), 0.6, 0.8), fade(make(), 0.6, 0.8)];
  const night = cue.mood === 'night';
  const withCrickets = pair => { if (!night) return pair; const c = crickets(dur, r); for (let i = 0; i < pair[0].length; i++) { pair[0][i] += c[i] * 0.3; pair[1][i] += c[i] * 0.25; } return pair; };
  if (cue.class === 'sea') return withCrickets(fadePair(() => wavesBed(dur, r)));
  if (cue.class === 'river') return withCrickets(fadePair(() => riverBed(dur, r)));
  if (cue.class === 'wind') return fadePair(() => windBed(dur, r));
  const rate = BIRDS_RATE[cue.mood] ?? 0.12;
  const b1 = breeze(dur, r), b2 = breeze(dur, r);
  const low = norm(bandpass(white(ns(dur), r), 120, 900), 0.5);
  const chirps = rate > 0 ? birds(dur, r, rate) : null;
  const out = [envN(ns(dur)), envN(ns(dur))];
  for (let i = 0; i < out[0].length; i++) {
    out[0][i] = b1[i] * 0.7 + low[i] * 0.35 + (chirps ? chirps[i] * 0.55 : 0);
    out[1][i] = b2[i] * 0.7 + low[i] * 0.35 + (chirps ? chirps[i] * 0.4 : 0);
  }
  return [fade(out[0], 0.4, 0.6), fade(out[1], 0.4, 0.6)];
}

function synthEvent(cue, r) {
  const opts = cue.opts || {};
  switch (cue.sound) {
    case 'joinWhoosh': return whoosh(cue.dur, r, opts);
    case 'sharpWhoosh': return whoosh(cue.dur, r, opts);
    case 'flashBoom': return flashBoom(cue.dur, r);
    case 'vineBoom': return vineBoom();
    case 'chime': return chime(cue.dur, r);
    case 'splash': return splash(cue.dur, r);
    case 'puff': return puff(cue.dur);
    case 'rumble': return rumble(cue.dur, r);
    case 'shimmer': return shimmer(cue.dur, r);
    case 'thud': return thud();
    case 'stomp': return stomp(r, 0.3);
    case 'murmur': return murmurs(cue.dur, r, 12);
    case 'crackle': return crackle(cue.dur, r);
    case 'step': return footstep(r);
    case 'laugh': return laugh(cue.dur, r);
    case 'growl': return growl(cue.dur, r);
    case 'gulp': return gulp();
    case 'chew': return chew(r);
    case 'sigh': return sigh(cue.dur, r);
    case 'chatter': return chatter(r);
    case 'grumble': return murmurs(cue.dur, r, 2);
    default: return whoosh(0.3, r);
  }
}

function renderStem(cuesIn, duration) {
  const N = ns(duration) + ns(1.2);
  const out = [envN(N), envN(N)];
  for (const cue of cuesIn) {
    if (cue.kind === 'bed') {
      const dur = Math.max(0.6, (cue.end ?? cue.t) - cue.t);
      const pair = synthBed(cue, dur);
      const g = db(BED_DB[cue.class]) * (MOOD_SCALE[cue.mood] || 0.7);
      for (const ch of pair) for (let i = 0; i < ch.length; i++) ch[i] *= g;
      placeStereo(out, pair, cue.t);
      continue;
    }
    const r = rng(nextSeed());
    const x = norm(synthEvent(cue, r), 1);
    const g = db((Number.isFinite(cue.level) ? cue.level : -12) + SFX_DB);
    for (let i = 0; i < x.length; i++) x[i] *= g;
    placeMono(out, x, cue.t, cue.p || 0);
  }
  return master(out, N);
}

function master(out, N) {
  // an event send pushes a short smeared tail (the valley reverb of the reference mix, simplified)
  const send = envN(N);
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) send[i] += out[c][i] * 0.5;
  const smear = lowpass(send, 3000);
  for (let i = 0; i < N; i++) {
    const w = smear[i] * 0.3 +
      (i >= ns(0.11) ? smear[i - ns(0.11)] * 0.18 : 0) +
      (i >= ns(0.24) ? smear[i - ns(0.24)] * 0.1 : 0);
    out[0][i] += w; out[1][i] += w;
  }
  // hygiene: high-pass, squared tail fade, normalize peak to -9 dBFS
  let p = 0;
  for (let c = 0; c < 2; c++) {
    out[c] = highpass(out[c], 28);
    const tail = Math.min(ns(0.5), N);
    for (let i = 0; i < tail; i++) out[c][N - 1 - i] *= Math.pow(i / tail, 2);
    for (let i = 0; i < N; i++) p = Math.max(p, Math.abs(out[c][i]));
  }
  const g = db(-9) / Math.max(p, 1e-9);
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) out[c][i] *= Math.min(1, g);
  return out;
}

// ------------------------------------------------ WAV writer + cue sheet
function writeWavStereo(file, pair, sr = SR) {
  const n = pair[0].length, data = Buffer.alloc(44 + n * 4);
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * 4, 4); data.write('WAVE', 8);
  data.write('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22);
  data.writeUInt32LE(sr, 24); data.writeUInt32LE(sr * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    const v = Math.max(-1, Math.min(1, pair[c][i]));
    data.writeInt16LE(Math.round(v * 32767), 44 + i * 4 + c * 2);
  }
  fs.writeFileSync(file, data);
}
function cueSheet(cues, duration) {
  const head = ['# SFX cue sheet', '', '| # | time s | kind | sound | level dB | pan | desc |', '|---|---|---|---|---|---|---|'];
  const rows = cues.map((c, i) => `| ${i + 1} | ${c.t.toFixed(2)} | ${c.kind} | ${c.kind === 'bed' ? c.class : c.sound} | ${c.kind === 'bed' ? BED_DB[c.class] : c.level} | ${c.p || 0} | ${c.desc} |`);
  return head.concat(rows).concat(['', `duration ${duration.toFixed(3)} s`]).join('\n');
}

// ------------------------------------------------ public API
function plan(scene) { return buildCues(scene); }

async function renderSceneAudio(scene, dir, log = () => {}) {
  if (!scene || !['flat', 'paint', 'lowpoly', 'scp', 'build3d'].includes(scene.kit) || !scene.shots?.length) return null;
  const { cues, duration } = buildCues(scene);
  if (!cues.length) return null;
  const folder = path.join(dir, 'audio');
  fs.mkdirSync(folder, { recursive: true });
  const wav = path.join(folder, 'sfx.wav'), meta = path.join(folder, 'sfx-meta.json');
  const signature = sceneSignature(scene);
  if (fs.existsSync(meta)) {
    try {
      const old = JSON.parse(fs.readFileSync(meta, 'utf8'));
      if (old.signature === signature && fs.existsSync(wav)) { log('SFX stem already matches the scene.\n'); return wav; }
    } catch {}
  }
  const stem = renderStem(cues, duration);
  writeWavStereo(wav, stem, SR);
  fs.writeFileSync(meta, JSON.stringify({ signature, duration, sr: SR, cues: cues.length }, null, 2));
  fs.writeFileSync(path.join(folder, 'sfx-cues.json'), JSON.stringify(cues, null, 2));
  fs.writeFileSync(path.join(folder, 'sfx-cues.md'), cueSheet(cues, duration) + '\n');
  log(`SFX stem: ${cues.length} cues, ${duration.toFixed(1)} s.\n`);
  return wav;
}

async function renderSceneMusic(scene, dir, log = () => {}) {
  if (!scene || !['flat', 'paint', 'lowpoly', 'scp', 'build3d'].includes(scene.kit) || !scene.shots?.length) return null;
  const folder = path.join(dir, 'audio'); fs.mkdirSync(folder, { recursive: true });
  const wav = path.join(folder, 'score.wav'), meta = path.join(folder, 'score-meta.json'), signature = sceneSignature(scene);
  try { if (JSON.parse(fs.readFileSync(meta, 'utf8')).signature === signature && fs.existsSync(wav)) return wav; } catch {}
  writeWavStereo(wav, renderScore(scene), SR);
  fs.writeFileSync(meta, JSON.stringify({ signature }, null, 2));
  log('Score: mood-following music bed written.\n');
  return wav;
}

module.exports = { SR, plan, renderSceneAudio, renderSceneMusic, buildCues, writeWavStereo };
