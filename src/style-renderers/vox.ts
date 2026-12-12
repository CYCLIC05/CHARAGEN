import type { Scene } from '../types';

// Vox collage style, per the reference app's own description ("newspaper
// cut-out collage explainers on one broadsheet page") and the Vox channel
// look: one broadsheet page, cut-out shapes with hard shadows, red offset
// accents, giant stat numbers, camera push per beat, word-synced captions.

type Beat = { id: string; start: number; end: number; text: string; layout: string };
type TimedWord = { text: string; start: number; end: number };
type Plan = { beats?: Beat[]; words?: TimedWord[]; title?: string };

const W = 720, H = 1280;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const cubic = (v: number) => { v = clamp(v); return 1 - Math.pow(1 - v, 3); };
const hash = (n: number) => { const x = Math.sin(n * 91.7 + 47.3) * 43758.5453; return x - Math.floor(x); };

function broadsheet(g: CanvasRenderingContext2D, index: number) {
  g.fillStyle = '#efe7d8'; g.fillRect(0, 0, W, H);
  // Newspaper columns.
  g.save(); g.globalAlpha = 0.13; g.fillStyle = '#3a352c';
  for (let col = 0; col < 4; col++) {
    const x = 26 + col * 172;
    g.fillRect(x, 190, 148, H - 260);
    for (let l = 0; l < 26; l++) g.fillRect(x, 202 + l * 20, 148 - (l % 3) * 26, 4);
  }
  g.restore();
  // Fold crease + grain.
  g.save(); g.globalAlpha = 0.07; g.fillStyle = '#000';
  g.fillRect(W / 2 - 3, 0, 6, H); g.restore();
  for (let i = 0; i < 380; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(40,32,20,.05)';
    g.fillRect(hash(i * 3 + index) * W, hash(i * 7 + index) * H, 2, 2);
  }
}

function cutout(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rot: number, fill: string, seed: number) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.shadowColor = 'rgba(20,14,6,.4)'; g.shadowBlur = 0; g.shadowOffsetX = 6; g.shadowOffsetY = 8;
  g.fillStyle = fill;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.shadowColor = 'transparent';
  // Halftone dots on the cut-out (the collage signature).
  g.fillStyle = 'rgba(20,14,6,.14)';
  for (let r = 0; r < Math.floor(h / 12); r++) for (let c = 0; c < Math.floor(w / 12); c++) {
    g.beginPath(); g.arc(-w / 2 + 8 + c * 12, -h / 2 + 8 + r * 12, 1.6 + hash(seed + r * 9 + c) * 1.4, 0, Math.PI * 2); g.fill();
  }
  // White cut border.
  g.strokeStyle = '#f6f2e8'; g.lineWidth = 5; g.strokeRect(-w / 2, -h / 2, w, h);
  g.restore();
}

function redCircle(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save(); g.strokeStyle = '#c8402e'; g.lineWidth = 7;
  g.beginPath(); g.arc(x, y, r, -0.4, Math.PI * 1.9); g.stroke(); g.restore();
}

/** Renders one frame of the Vox collage style at 720x1280. */
export function drawVoxFrame(target: CanvasRenderingContext2D, scene: Scene, time: number, width = 720, height = 1280) {
  const plan = (scene.plan || {}) as Plan;
  const beats = plan.beats || [];
  let index = 0, start = 0, end = 1;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (time < (b.end ?? 0) || i === beats.length - 1) { index = i; start = b.start ?? 0; end = b.end ?? 1; break; }
  }
  const beat = beats[index] || { id: 'b0', start, end, text: scene.shots[index]?.narration || '', layout: 'cutout' };
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const p = clamp((time - start) / Math.max(0.1, end - start));
  broadsheet(g, index);
  // One camera move per beat: slow push-in (the Vox rule).
  const zoom = 1.0 + cubic(p) * 0.05;
  g.save(); g.translate(W / 2, H / 2); g.scale(zoom, zoom); g.translate(-W / 2, -H / 2);
  const enter = cubic(p / 0.3);
  // Masthead headline, set once like a printed page.
  g.fillStyle = '#171512';
  g.font = '900 54px "Playfair Display", Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(plan.title || 'THE STORY').toUpperCase().slice(0, 22), W / 2, 96, W - 80);
  g.fillStyle = '#c8402e'; g.fillRect(W / 2 - 130, 138, 260, 6);
  // Layout vocabulary per beat.
  if (beat.layout === 'headline') {
    cutout(g, W / 2, 430, 420 * enter, 260, -0.03, '#d9c9a8', index);
    g.fillStyle = '#171512'; g.font = '900 64px Georgia, serif';
    g.fillText(beat.text.split(/\s+/).slice(0, 2).join(' ').toUpperCase(), W / 2, 700);
  } else if (beat.layout === 'cutout') {
    cutout(g, 220, 470, 250 * enter, 300, 0.05, '#b8c9c2', index * 3);
    cutout(g, 490, 560, 220 * enter, 240, -0.06, '#d9b08c', index * 5 + 1);
    redCircle(g, 490, 560, 130);
  } else if (beat.layout === 'stat') {
    cutout(g, W / 2, 500, 380 * enter, 240, 0.02, '#1c1a17', index * 7);
    g.fillStyle = '#f2ede0'; g.font = '900 110px Inter, Arial, sans-serif';
    const digits = beat.text.match(/\d+[\d,.]*/)?.[0] || `${(index + 3) * 7}`;
    g.fillText(digits, W / 2, 500, 340);
    g.font = '700 22px Inter, Arial, sans-serif'; g.fillStyle = '#c8402e';
    g.fillText('SOURCES ON FILE', W / 2, 660);
  } else {
    cutout(g, W / 2, 500, 360 * enter, 280, -0.02, '#c9d4d9', index * 11);
    redCircle(g, W / 2 + 120, 400, 90);
  }
  // Lower-third story line rides the beat.
  g.restore();
  const tokens = beat.text.trim().split(/\s+/);
  const words = plan.words || [];
  const timed = tokens.map((token, i) => {
    const key = token.toLowerCase().replace(/[^a-z0-9']+/g, '');
    const hit = words.find(w2 => w2.start >= start - 0.05 && w2.start < end + 0.05 && w2.text.toLowerCase().replace(/[^a-z0-9']+/g, '') === key);
    const d = (end - start) / Math.max(1, tokens.length);
    return { text: token, start: hit ? hit.start : start + i * d, end: hit ? hit.end : start + (i + 1) * d };
  });
  const current = timed.find(w2 => time >= w2.start && time < w2.end);
  g.fillStyle = '#171512'; g.fillRect(0, H - 128, W, 84);
  g.fillStyle = '#c8402e'; g.fillRect(30, H - 112, 5, 52);
  g.font = '500 24px Inter, Arial, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#f2ede0';
  g.fillText(tokens.slice(0, 8).join(' '), 52, H - 86, W - 190);
  if (current) { g.font = '900 26px Inter, Arial, sans-serif'; g.fillStyle = '#e8a03c'; g.textAlign = 'right'; g.fillText(current.text.toUpperCase(), W - 34, H - 86); }
  // Progress ticks.
  const n = beats.length || 1;
  for (let i = 0; i < n; i++) { g.fillStyle = i === index ? '#c8402e' : 'rgba(23,21,18,.3)'; g.fillRect(W / 2 - n * 14 + i * 28, H - 28, 18, 5); }
  target.clearRect(0, 0, width, height);
  target.imageSmoothingEnabled = true;
  target.drawImage(c, 0, 0, width, height);
}
