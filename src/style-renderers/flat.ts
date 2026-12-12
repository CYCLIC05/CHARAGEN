import type { Scene } from '../types';

// Flat explainer style, per the reference app's own description ("bright
// flat-vector science explainers with your own character; 9:16 or 16:9"):
// bright flat-color scenes, a recurring host character, simple diagram shapes
// that build per beat, gentle camera drift, word-synced captions.

type Beat = { id: string; start: number; end: number; text: string; layout: string };
type TimedWord = { text: string; start: number; end: number };
type Plan = { beats?: Beat[]; words?: TimedWord[]; title?: string };

const W = 720, H = 1280;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

const PALETTES = [
  { sky: '#bfe3f2', ground: '#8fd0a8', accent: '#f2704e', dark: '#22333b' },
  { sky: '#fde5c8', ground: '#f2b08c', accent: '#4e9df2', dark: '#33261f' },
  { sky: '#e2d7f7', ground: '#c3b2ec', accent: '#f2c94e', dark: '#2b2233' },
];

function host(g: CanvasRenderingContext2D, x: number, y: number, s: number, mood: string, t: number) {
  // The recurring explainer character: simple flat-vector host.
  const bob = Math.sin(t * 2.2) * 4 * s;
  g.save(); g.translate(x, y + bob);
  g.fillStyle = '#22333b';
  g.beginPath(); g.moveTo(-46 * s, 0); g.quadraticCurveTo(-40 * s, -110 * s, 0, -112 * s); g.quadraticCurveTo(40 * s, -110 * s, 46 * s, 0); g.closePath(); g.fill();
  g.fillStyle = '#f2c99e';
  g.beginPath(); g.arc(0, -150 * s, 44 * s, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#4a3826';
  g.beginPath(); g.arc(0, -168 * s, 44 * s, Math.PI * 1.05, Math.PI * 1.95); g.fill();
  g.fillStyle = '#22333b';
  if (mood === 'excited') {
    g.beginPath(); g.arc(-16 * s, -150 * s, 6 * s, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(16 * s, -150 * s, 6 * s, 0, Math.PI * 2); g.fill();
  } else {
    g.fillRect(-24 * s, -154 * s, 16 * s, 5 * s); g.fillRect(8 * s, -154 * s, 16 * s, 5 * s);
  }
  g.strokeStyle = '#22333b'; g.lineWidth = 4 * s; g.lineCap = 'round';
  g.beginPath();
  if (mood === 'excited') g.arc(0, -140 * s, 14 * s, 0.15 * Math.PI, 0.85 * Math.PI);
  else { g.moveTo(-10 * s, -136 * s); g.lineTo(10 * s, -136 * s); }
  g.stroke();
  g.restore();
}

/** Renders one frame of the Flat explainer style at 720x1280. */
export function drawFlatFrame(target: CanvasRenderingContext2D, scene: Scene, time: number, width = 720, height = 1280) {
  const plan = (scene.plan || {}) as Plan;
  const beats = plan.beats || [];
  let index = 0, start = 0, end = 1;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (time < (b.end ?? 0) || i === beats.length - 1) { index = i; start = b.start ?? 0; end = b.end ?? 1; break; }
  }
  const beat = beats[index] || { id: 'b0', start, end, text: scene.shots[index]?.narration || '', layout: 'intro' };
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const pal = PALETTES[index % PALETTES.length];
  const p = clamp((time - start) / Math.max(0.1, end - start));
  const drift = Math.sin(time * 0.3) * 8;
  g.fillStyle = pal.sky; g.fillRect(0, 0, W, H);
  // Sun + hills, constant furniture.
  g.fillStyle = '#ffd45e'; g.beginPath(); g.arc(W - 120, 170, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = pal.ground;
  g.beginPath(); g.moveTo(0, H * 0.72); g.quadraticCurveTo(W * 0.3, H * 0.66, W, H * 0.72); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
  g.save(); g.translate(drift, Math.cos(time * 0.24) * 5);
  const enter = clamp(p / 0.3);
  const ease = 1 - Math.pow(1 - enter, 3);
  if (beat.layout === 'intro') {
    g.fillStyle = pal.dark; g.font = '900 58px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.globalAlpha = ease;
    const words = beat.text.split(/\s+/).slice(0, 4).join(' ').toUpperCase();
    g.fillText(words.slice(0, 24), W / 2, 300, W - 90);
    g.globalAlpha = 1;
    host(g, W / 2, H * 0.72, 1.1, 'excited', time);
  } else if (beat.layout === 'diagram') {
    // Build a simple 3-step diagram across the beat.
    for (let i = 0; i < 3; i++) {
      const show = clamp((p - i * 0.28) / 0.2);
      if (!show) continue;
      const bx = W / 2 + (i - 1) * 190, by = 430, size = 84 * (1 - Math.pow(1 - show, 3));
      g.fillStyle = i === 1 ? pal.accent : '#ffffff';
      g.strokeStyle = pal.dark; g.lineWidth = 5;
      g.beginPath(); g.roundRect(bx - size / 2, by - size / 2, size, size, 16); g.fill(); g.stroke();
      g.fillStyle = pal.dark; g.font = '900 34px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(i + 1), bx, by);
      if (i < 2) { g.strokeStyle = pal.dark; g.lineWidth = 5; g.beginPath(); g.moveTo(bx + size / 2 + 12, by); g.lineTo(bx + 178 - size / 2 - 12, by); g.stroke(); }
    }
    host(g, W / 2 - 190, H * 0.74, 0.95, 'neutral', time);
  } else if (beat.layout === 'character') {
    host(g, W / 2 - 130, H * 0.72, 1.25, 'excited', time);
    // Speech bubble.
    const bw = 380 * ease;
    g.fillStyle = '#ffffff'; g.strokeStyle = pal.dark; g.lineWidth = 5;
    g.beginPath(); g.roundRect(W / 2 - 20, 380, bw, 190, 20); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(W / 2 - 60, 470); g.lineTo(W / 2 - 110, 500); g.lineTo(W / 2 - 40, 512); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = pal.dark; g.font = '700 26px Inter, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(beat.text.split(/\s+/).slice(0, 4).join(' '), W / 2 + 4, 452, bw - 44);
    g.fillText(beat.text.split(/\s+/).slice(4, 8).join(' '), W / 2 + 4, 492, bw - 44);
  } else {
    // Result: big check ring.
    g.strokeStyle = pal.accent; g.lineWidth = 16; g.lineCap = 'round';
    g.beginPath(); g.arc(W / 2, 470, 130 * ease, -0.5 * Math.PI, 1.5 * Math.PI); g.stroke();
    g.strokeStyle = pal.dark; g.lineWidth = 18;
    const done = clamp((p - 0.4) / 0.3);
    g.beginPath();
    g.moveTo(W / 2 - 60, 470); g.lineTo(W / 2 - 10, 470 + 55 * done); g.lineTo(W / 2 + 70, 470 - 60 * done);
    g.stroke();
    host(g, W / 2 + 190, H * 0.74, 0.95, 'excited', time);
  }
  g.restore();
  // Word-synced caption strip.
  const tokens = beat.text.trim().split(/\s+/);
  const words = plan.words || [];
  const timed = tokens.map((token, i) => {
    const key = token.toLowerCase().replace(/[^a-z0-9']+/g, '');
    const hit = words.find(w2 => w2.start >= start - 0.05 && w2.start < end + 0.05 && w2.text.toLowerCase().replace(/[^a-z0-9']+/g, '') === key);
    const d = (end - start) / Math.max(1, tokens.length);
    return { text: token, start: hit ? hit.start : start + i * d, end: hit ? hit.end : start + (i + 1) * d };
  });
  const current = timed.find(w2 => time >= w2.start && time < w2.end);
  g.fillStyle = 'rgba(255,255,255,.94)'; g.fillRect(0, H - 128, W, 84);
  g.fillStyle = pal.accent; g.fillRect(30, H - 112, 5, 52);
  g.font = '600 24px Inter, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = pal.dark;
  g.fillText(tokens.slice(0, 8).join(' '), 52, H - 86, W - 190);
  if (current) { g.font = '800 26px Inter, Arial, sans-serif'; g.textAlign = 'right'; g.fillStyle = pal.accent; g.fillText(current.text.toUpperCase(), W - 34, H - 86); }
  const n = beats.length || 1;
  for (let i = 0; i < n; i++) { g.fillStyle = i === index ? pal.accent : 'rgba(34,51,59,.25)'; g.fillRect(W / 2 - n * 14 + i * 28, H - 28, 18, 5); }
  target.clearRect(0, 0, width, height);
  target.imageSmoothingEnabled = true;
  target.drawImage(c, 0, 0, width, height);
}
