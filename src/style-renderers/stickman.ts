import type { Scene } from '../types';

// Stickman style, from the channel frame study (docs/CHANNEL-STYLES.md):
// black sphere-head figure with a minimal expressive face, orange rim glow,
// blurred cinematic backdrops with bokeh, game-style HUD counter, camera that
// never holds still, word-synced captions.

type Beat = { id: string; start: number; end: number; text: string; mood: string; focus: string; location: string };
type TimedWord = { text: string; start: number; end: number };
type Plan = { beats?: Beat[]; words?: TimedWord[]; title?: string };

const W = 720, H = 1280;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const cubic = (v: number) => { v = clamp(v); return 1 - Math.pow(1 - v, 3); };
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 19.19) * 43758.5453; return x - Math.floor(x); };

// Blurred cinematic backdrops per location, cached offscreen and redrawn only
// when the location changes (the blur filter is too costly per frame).
const bgCache = new Map<string, HTMLCanvasElement>();
function backdrop(location: string): HTMLCanvasElement {
  const key = location;
  const hit = bgCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const skies: Record<string, [string, string, string]> = {
    'city-dusk': ['#2b1a2e', '#7a3b2e', '#c96b3a'],
    'window-night': ['#0a0e1a', '#141d33', '#23304f'],
    'office': ['#3a3f3a', '#565c54', '#7c8177'],
    'street': ['#11141c', '#1d2430', '#2c3644'],
  };
  const [top, mid, low] = skies[location] || skies['city-dusk'];
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, top); grad.addColorStop(0.55, mid); grad.addColorStop(1, low);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.save();
  if (location === 'city-dusk' || location === 'street') {
    // Skyline silhouettes with lit windows.
    for (let layer = 0; layer < 2; layer++) {
      g.fillStyle = layer ? 'rgba(10,8,14,.88)' : 'rgba(20,14,22,.6)';
      let x = -20;
      while (x < W + 40) {
        const w = 60 + hash(x * 3 + layer) * 90, h = 220 + hash(x * 7 + layer * 13) * (layer ? 330 : 220);
        g.fillRect(x, H - 320 - h, w, h + 340);
        if (layer) for (let i = 0; i < 6; i++) {
          g.fillStyle = `rgba(255,190,120,${0.14 + hash(x + i * 31) * 0.2})`;
          g.fillRect(x + 10 + (i % 2) * 26, H - 320 - h + 24 + Math.floor(i / 2) * 44, 12, 16);
        }
        x += w + 14;
      }
    }
  } else if (location === 'window-night') {
    // Window grid over the city.
    g.strokeStyle = 'rgba(8,6,10,.9)'; g.lineWidth = 16;
    for (let x = 0; x <= W; x += 180) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y <= H; y += 240) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  } else {
    // Office: blurred shelving panels.
    g.fillStyle = 'rgba(24,26,22,.75)';
    for (let i = 0; i < 5; i++) { const w = 90 + hash(i * 11) * 130; g.fillRect(40 + i * 140, 320 + hash(i * 3) * 120, w, 520); }
  }
  // Bokeh field (the signature depth blur).
  for (let i = 0; i < 26; i++) {
    const r = 18 + hash(i * 17) * 46;
    g.fillStyle = `rgba(255,205,150,${0.05 + hash(i * 5) * 0.09})`;
    g.beginPath(); g.arc(hash(i * 23) * W, hash(i * 41) * H * 0.8, r, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // The heavy cinematic blur, applied once at bake time.
  const blurred = document.createElement('canvas');
  blurred.width = W; blurred.height = H;
  const b = blurred.getContext('2d')!;
  b.filter = 'blur(14px) saturate(1.08)';
  b.drawImage(c, -20, -20, W + 40, H + 40);
  b.filter = 'none';
  // Vignette.
  const vig = b.createRadialGradient(W / 2, H * 0.46, H * 0.2, W / 2, H * 0.5, H * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(4,3,6,.62)');
  b.fillStyle = vig; b.fillRect(0, 0, W, H);
  bgCache.set(key, blurred);
  return blurred;
}

function face(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, mood: string, t: number) {
  ctx.strokeStyle = '#f3ede2'; ctx.fillStyle = '#f3ede2';
  ctx.lineCap = 'round';
  const eyeY = y - r * 0.18, eyeDx = r * 0.38;
  const browY = eyeY - r * 0.34;
  // Brows carry the mood first.
  ctx.lineWidth = r * 0.12;
  const tilt = mood === 'worried' ? 0.5 : mood === 'angry' ? -0.55 : mood === 'sad' ? -0.35 : 0;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * eyeDx - r * 0.16, browY + s * tilt * r * 0.16 + (mood === 'worried' ? r * 0.1 * -s : 0));
    ctx.lineTo(x + s * eyeDx + r * 0.16, browY - s * tilt * r * 0.16);
    ctx.stroke();
  }
  // Eyes: dots, half-lids for the deadpan loop look.
  for (const s of [-1, 1]) {
    const ex = x + s * eyeDx;
    if (mood === 'shocked') { ctx.beginPath(); ctx.arc(ex, eyeY, r * 0.13, 0, Math.PI * 2); ctx.fill(); }
    else {
      ctx.lineWidth = r * 0.11;
      ctx.beginPath(); ctx.moveTo(ex - r * 0.12, eyeY); ctx.lineTo(ex + r * 0.12, eyeY); ctx.stroke();
      if (mood === 'smile' || mood === 'worried') { ctx.beginPath(); ctx.arc(ex, eyeY - r * 0.05, r * 0.11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    }
  }
  // Mouth.
  ctx.lineWidth = r * 0.11;
  ctx.beginPath();
  if (mood === 'smile') ctx.arc(x, y + r * 0.22, r * 0.3, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (mood === 'sad') ctx.arc(x, y + r * 0.5, r * 0.26, 1.15 * Math.PI, 1.85 * Math.PI);
  else if (mood === 'shocked') { ctx.closePath(); ctx.ellipse(x, y + r * 0.34, r * 0.13, r * 0.18, 0, 0, Math.PI * 2); ctx.fill(); return; }
  else if (mood === 'angry') { ctx.moveTo(x - r * 0.2, y + r * 0.36); ctx.lineTo(x + r * 0.2, y + r * 0.3); }
  else { ctx.moveTo(x - r * 0.16, y + r * 0.32); ctx.lineTo(x + r * 0.16, y + r * 0.32); }
  ctx.stroke();
  // Blink on a slow clock.
  if (Math.sin(t * 0.9) > 0.985) { ctx.strokeStyle = '#0d0c0e'; ctx.lineWidth = r * 0.2; ctx.beginPath(); ctx.moveTo(x - r * 0.4, eyeY); ctx.lineTo(x + r * 0.4, eyeY); ctx.stroke(); }
}

function drawFigure(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, mood: string, t: number, p: number) {
  const r = 110 * scale;
  // Orange rim glow behind the head (the channel's signature halo).
  const glow = ctx.createRadialGradient(cx, cy - r * 1.55, r * 0.2, cx, cy - r * 1.55, r * 2.1);
  glow.addColorStop(0, 'rgba(255,140,90,.5)'); glow.addColorStop(0.55, 'rgba(255,120,80,.16)'); glow.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 2.2, cy - r * 3.8, r * 4.4, r * 4.4);
  // Body: dark suited shoulders, slight breathing sway.
  const sway = Math.sin(t * 1.1) * r * 0.02;
  ctx.save();
  ctx.translate(cx + sway, cy);
  ctx.fillStyle = '#14151c';
  ctx.beginPath();
  ctx.moveTo(-r * 0.95, r * 2.4);
  ctx.quadraticCurveTo(-r * 0.85, r * 0.55, -r * 0.34, r * 0.42);
  ctx.lineTo(r * 0.34, r * 0.42);
  ctx.quadraticCurveTo(r * 0.85, r * 0.55, r * 0.95, r * 2.4);
  ctx.closePath(); ctx.fill();
  // Shirt triangle + tie hint.
  ctx.fillStyle = '#23242e';
  ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.44); ctx.lineTo(r * 0.2, r * 0.44); ctx.lineTo(0, r * 1.05); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c2f2a';
  ctx.fillRect(-r * 0.045, r * 0.5, r * 0.09, r * 0.62);
  // Head: black sphere, enters with the beat.
  const arrive = cubic(p / 0.22);
  const hy = cy - r * 1.55 + (1 - arrive) * r * 0.35;
  ctx.fillStyle = '#0d0c0e';
  ctx.beginPath(); ctx.arc(0, hy, r, 0, Math.PI * 2); ctx.fill();
  // Rim light on the head's left edge.
  const rim = ctx.createRadialGradient(-r * 0.45, hy - r * 0.3, r * 0.1, 0, hy, r * 1.05);
  rim.addColorStop(0, 'rgba(255,150,100,.28)'); rim.addColorStop(0.5, 'rgba(255,150,100,.05)'); rim.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(0, hy, r, 0, Math.PI * 2); ctx.fill();
  face(ctx, 0, hy, r, mood, t);
  ctx.restore();
}

function hud(ctx: CanvasRenderingContext2D, t: number) {
  // Game-style counter, like the channel's "LIVES: 64".
  const value = 64 - Math.floor(t / 5);
  ctx.font = '800 26px Inter, Arial, sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(243,237,226,.85)';
  ctx.fillText(`LIVES: ${Math.max(0, value)}`, W - 34, H - 64);
  ctx.fillStyle = 'rgba(255,120,80,.9)';
  ctx.fillRect(W - 34 - 150, H - 50, 150 * (1 - clamp((t % 5) / 5)), 4);
}

/** Renders one frame of the Stickman style. */
export function drawStickmanFrame(target: CanvasRenderingContext2D, scene: Scene, time: number, width = 720, height = 1280) {
  const plan = (scene.plan || {}) as Plan;
  const beats = plan.beats || [];
  let index = 0, start = 0, end = 1;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (time < (b.end ?? 0) || i === beats.length - 1) { index = i; start = b.start ?? 0; end = b.end ?? 1; break; }
  }
  const beat = beats[index] || { id: 'b0', start, end, text: scene.shots[index]?.narration || '', mood: 'neutral', focus: 'medium', location: 'city-dusk' };
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const t = time;
  const p = clamp((time - start) / Math.max(0.1, end - start));
  // Camera: slow push-in over every beat plus a drift - never holds still.
  const zoom = 1.02 + cubic(p) * 0.06 + Math.sin(t * 0.35) * 0.004;
  const driftX = Math.sin(t * 0.21) * 10, driftY = Math.cos(t * 0.17) * 6;
  g.drawImage(backdrop(beat.location), 0, 0);
  g.save();
  g.translate(W / 2 + driftX, H * 0.62 + driftY);
  g.scale(zoom, zoom);
  const focusScale = beat.focus === 'close' ? 1.7 : beat.focus === 'wide' ? 0.85 : 1.15;
  drawFigure(g, 0, 0, focusScale, beat.mood, t, p);
  g.restore();
  hud(g, t);
  // Caption: reference-style two-line lower-left caption with the live word highlighted.
  const words = plan.words || [];
  const tokens = beat.text.trim().split(/\s+/);
  const timed = tokens.map((token, i) => {
    const key = token.toLowerCase().replace(/[^a-z0-9']+/g, '');
    const hit = words.find(w2 => w2.start >= start - 0.05 && w2.start < end + 0.05 && w2.text.toLowerCase().replace(/[^a-z0-9']+/g, '') === key);
    const d = (end - start) / Math.max(1, tokens.length);
    return { text: token, start: hit ? hit.start : start + i * d, end: hit ? hit.end : start + (i + 1) * d };
  });
  const current = timed.find(w2 => time >= w2.start && time < w2.end);
  const line1 = tokens.slice(0, Math.ceil(tokens.length / 2)).join(' ');
  const line2 = tokens.slice(Math.ceil(tokens.length / 2)).join(' ');
  g.font = '700 30px Inter, Arial, sans-serif';
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 10;
  g.fillStyle = 'rgba(243,237,226,.92)';
  g.fillText(line1, 34, H - 140, W - 160);
  if (line2) g.fillText(line2, 34, H - 102, W - 160);
  g.shadowBlur = 0;
  if (current) {
    g.font = '900 34px Inter, Arial, sans-serif';
    g.fillStyle = '#ffb27a';
    g.textAlign = 'right';
    g.fillText(current.text.toUpperCase(), W - 34, H - 140);
  }
  // Progress ticks along the bottom, one per beat.
  const n = beats.length || 1;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i === index ? '#ffb27a' : 'rgba(243,237,226,.25)';
    g.fillRect(W / 2 - n * 12 + i * 24, H - 36, 14, 4);
  }
  target.clearRect(0, 0, width, height);
  target.imageSmoothingEnabled = true;
  target.drawImage(c, 0, 0, width, height);
}
