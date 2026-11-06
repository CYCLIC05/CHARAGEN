// The character rig: flat 2D figures redrawn on a canvas for every pose and expression.
// Proportions come from the measured reference: 3.5 heads tall, round head, thin limbs.
export type CastSpec = {
  name?: string; skin?: string; outfit?: string; trim?: string; legs?: string; hair?: string; hairColor?: string;
  hat?: string; hatColor?: string; accessories?: string[];
  athletic?: boolean; bib?: string;
};
export type DrawState = { pose: string; expression: string; facing: number; time: number; walk: number; speaking: boolean; seed: number; poseFrom?: string; poseBlend?: number; swapBlink?: boolean; look?: number; talk?: number };

export const SPRITE = { width: 704, height: 968, unitsWide: 1.6, unitsTall: 2.2 };
const INK = '#17141f';
const PX = SPRITE.width / SPRITE.unitsWide; // Canvas pixels per world metre.
const FIGURE_HEIGHT = 1.8 * PX;
const HEAD = FIGURE_HEIGHT / 3.5;
const LINE = 7;

function stroke(ctx: CanvasRenderingContext2D, width = LINE, color = INK) {
  ctx.lineWidth = width; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry = rx) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}
function darker(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.round(v * (1 - by)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function limb(ctx: CanvasRenderingContext2D, x1: number, y1: number, mx: number, my: number, x2: number, y2: number, color = INK, width = LINE + 2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); stroke(ctx, width, color);
}

export type ArmTarget = [number, number, number, number]; // elbow x, y, hand x, y, relative to the shoulder.
export function armsFor(pose: string, t: number, walk: number): { left: ArmTarget; right: ArmTarget } {
  const a = HEAD;
  const swing = Math.sin(walk) * a * 0.4;
  const wob = Math.sin(t * 7) * a * 0.1;
  switch (pose) {
    case 'wave': return { left: [-a * 0.25, a * 0.6, -a * 0.15, a * 1.05], right: [a * 0.55, -a * 0.35, a * 0.75 + wob, -a * 0.95] };
    case 'point': return { left: [-a * 0.25, a * 0.6, -a * 0.15, a * 1.05], right: [a * 0.6, -a * 0.05, a * 1.15, -a * 0.2] };
    case 'shrug': return { left: [-a * 0.65, a * 0.15, -a * 0.8, -a * 0.25], right: [a * 0.65, a * 0.15, a * 0.8, -a * 0.25] };
    case 'hands_up': return { left: [-a * 0.55, -a * 0.35, -a * 0.65 - wob, -a * 1.05], right: [a * 0.55, -a * 0.35, a * 0.65 + wob, -a * 1.05] };
    case 'hold': return { left: [-a * 0.42, a * 0.45, -a * 0.02, a * 0.42], right: [a * 0.42, a * 0.45, a * 0.05, a * 0.42] };
    case 'think': return { left: [-a * 0.3, a * 0.55, a * 0.05, a * 0.55], right: [a * 0.5, a * 0.3, a * 0.2, -a * 0.12] };
    case 'arms_crossed': return { left: [-a * 0.42, a * 0.38, a * 0.2, a * 0.42], right: [a * 0.42, a * 0.38, -a * 0.2, a * 0.52] };
    case 'fall': return { left: [-a * 0.7, -a * 0.2, -a * 1.05 + wob, -a * 0.45], right: [a * 0.7, -a * 0.2, a * 1.05 - wob, -a * 0.45] };
    case 'salute': return { left: [-a * 0.2, a * 0.6, -a * 0.12, a * 1.05], right: [a * 0.5, -a * 0.12, a * 0.18, -a * 0.58] };
    case 'march': return { left: [-a * 0.22, a * 0.5, -a * 0.1 - swing * 0.2, a * 1], right: [a * 0.22, a * 0.5, a * 0.1 + swing, a * 0.95] };
    case 'sit': return { left: [-a * 0.35, a * 0.5, -a * 0.25, a * 0.85], right: [a * 0.35, a * 0.5, a * 0.25, a * 0.85] };
    // Body acting for feelings.
    case 'belly': return { left: [-a * 0.3, a * 0.5, a * 0.12, a * 0.72], right: [a * 0.3, a * 0.55, a * 0.22, a * 1.0] };
    case 'wipe_brow': return { left: [-a * 0.28, a * 0.55, -a * 0.22, a * 1.02], right: [a * 0.5, -a * 0.05, a * 0.05 + wob * 0.6, -a * 0.72] };
    case 'fist_shake': return { left: [-a * 0.3, a * 0.5, -a * 0.25, a * 0.95], right: [a * 0.55, -a * 0.3, a * 0.6 + wob, -a * 0.82 + wob] };
    case 'shiver': return { left: [-a * 0.42, a * 0.38, a * 0.2 + wob * 0.3, a * 0.42], right: [a * 0.42, a * 0.38, -a * 0.2 - wob * 0.3, a * 0.52] };
    case 'slump': return { left: [-a * 0.2, a * 0.68, -a * 0.12, a * 1.18], right: [a * 0.2, a * 0.68, a * 0.12, a * 1.18] };
    case 'eat': return { left: [-a * 0.3, a * 0.5, -a * 0.25, a * 0.95], right: [a * 0.4, a * 0.3, a * 0.08, -a * 0.12 + Math.abs(wob)] };
    default: return { left: [-a * 0.3 + swing * 0.2, a * 0.55, -a * 0.25 + swing, a * 1.02], right: [a * 0.3 - swing * 0.2, a * 0.55, a * 0.25 - swing, a * 1.02] };
  }
}

export function drawFace(ctx: CanvasRenderingContext2D, expression: string, cx: number, cy: number, s: DrawState) {
  const r = HEAD / 2, look = s.facing * r * 0.2;
  const ex = cx + look, gap = r * 0.36, eyeY = cy - r * 0.08;
  const blinkPhase = (s.time + s.seed * 1.7) % 3.7;
  const blink = blinkPhase < 0.11;
  const talk = 0; // Measured: mouths do not lip-sync. The face does the acting.
  const mouthY = cy + r * 0.46;

  const eye = (x: number, rx = r * 0.075, ry = r * 0.1) => { circle(ctx, x, eyeY, rx, ry); ctx.fillStyle = INK; ctx.fill(); };
  const closed = (x: number, up = false) => { ctx.beginPath(); ctx.moveTo(x - r * 0.13, eyeY); ctx.quadraticCurveTo(x, eyeY + (up ? -r * 0.15 : r * 0.1), x + r * 0.13, eyeY); stroke(ctx, 6); };
  const brow = (x: number, dir: number, tilt: number, lift = 0) => {
    ctx.beginPath(); ctx.moveTo(x - r * 0.17, eyeY - r * (0.28 + lift) + dir * tilt * r); ctx.lineTo(x + r * 0.17, eyeY - r * (0.28 + lift) - dir * tilt * r); stroke(ctx, 7);
  };
  const smile = (w: number, curve: number, y = mouthY) => { ctx.beginPath(); ctx.moveTo(ex - w, y); ctx.quadraticCurveTo(ex, y + curve, ex + w, y); stroke(ctx, 6); };
  const open = (w: number, h: number, y = mouthY) => {
    circle(ctx, ex, y, w, h); ctx.fillStyle = '#7c2333'; ctx.fill(); stroke(ctx, 6);
  };
  const eyes = () => { if (blink) { closed(ex - gap); closed(ex + gap); } else { eye(ex - gap); eye(ex + gap); } };

  // Measured: faces never morph. They swap through a blink.
  if (s.swapBlink) { closed(ex - gap); closed(ex + gap); smile(r * 0.14, 0); return; }
  switch (expression) {
    case 'happy': eyes(); smile(r * 0.3, r * 0.3 + talk * r * 0.1); break;
    case 'laughing': {
      closed(ex - gap, true); closed(ex + gap, true);
      const bounce = Math.abs(Math.sin(s.time * 13)) * r * 0.09;
      ctx.beginPath(); ctx.moveTo(ex - r * 0.36, mouthY - r * 0.1); ctx.quadraticCurveTo(ex, mouthY + r * 0.48 + bounce, ex + r * 0.36, mouthY - r * 0.1); ctx.closePath();
      ctx.fillStyle = '#7c2333'; ctx.fill(); stroke(ctx, 6);
      break;
    }
    case 'whistling': eyes(); brow(ex - gap, -1, 0.05, 0.08); brow(ex + gap, 1, 0.05, 0.08); circle(ctx, ex + r * 0.26, mouthY, r * 0.07, r * 0.09); stroke(ctx, 6); break;
    case 'nervous': {
      eye(ex - gap, r * 0.06, r * 0.08); eye(ex + gap, r * 0.06, r * 0.08); brow(ex - gap, -1, 0.1); brow(ex + gap, 1, 0.1);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const x = ex - r * 0.3 + i * r * 0.1, y = mouthY + (i % 2 ? -1 : 1) * r * 0.05; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      stroke(ctx, 6);
      circle(ctx, cx + r * 0.66, cy - r * 0.44 + ((s.time * 0.8) % 1) * r * 0.42, r * 0.06, r * 0.09); ctx.fillStyle = '#74c7f0'; ctx.fill(); stroke(ctx, 3);
      break;
    }
    case 'shocked': case 'scared': {
      for (const x of [ex - gap, ex + gap]) { circle(ctx, x, eyeY, r * 0.17); ctx.fillStyle = '#ffffff'; ctx.fill(); stroke(ctx, 5); eye(x, r * 0.05, r * 0.05); }
      brow(ex - gap, -1, 0.08, 0.14); brow(ex + gap, 1, 0.08, 0.14);
      open(r * 0.15, r * (expression === 'scared' ? 0.14 : 0.23));
      break;
    }
    case 'angry': eyes(); brow(ex - gap, 1, 0.13, -0.03); brow(ex + gap, -1, 0.13, -0.03); smile(r * 0.25, -r * 0.17); break;
    case 'sad': eyes(); brow(ex - gap, -1, 0.12); brow(ex + gap, 1, 0.12); smile(r * 0.22, -r * 0.2, mouthY + r * 0.05); break;
    case 'smug': closed(ex - gap); closed(ex + gap); brow(ex - gap, 0, 0, 0.05); brow(ex + gap, 1, 0.1, 0.1);
      ctx.beginPath(); ctx.moveTo(ex - r * 0.2, mouthY + r * 0.05); ctx.quadraticCurveTo(ex + r * 0.1, mouthY + r * 0.08, ex + r * 0.3, mouthY - r * 0.09); stroke(ctx, 6); break;
    case 'confused': eyes(); brow(ex - gap, 0, 0, -0.04); brow(ex + gap, -1, 0.12, 0.14);
      ctx.beginPath(); ctx.moveTo(ex - r * 0.2, mouthY); ctx.lineTo(ex + r * 0.2, mouthY - r * 0.06); stroke(ctx, 6); break;
    case 'sleepy': closed(ex - gap); closed(ex + gap); smile(r * 0.12, r * 0.05); break;
    case 'determined': eyes(); brow(ex - gap, 1, 0.08, -0.04); brow(ex + gap, -1, 0.08, -0.04); smile(r * 0.22, 0); break;
    case 'dead':
      for (const x of [ex - gap, ex + gap]) {
        ctx.beginPath(); ctx.moveTo(x - r * 0.11, eyeY - r * 0.11); ctx.lineTo(x + r * 0.11, eyeY + r * 0.11); ctx.moveTo(x + r * 0.11, eyeY - r * 0.11); ctx.lineTo(x - r * 0.11, eyeY + r * 0.11); stroke(ctx, 7);
      }
      smile(r * 0.2, 0); break;
    default: eyes();
      if (talk > 0.05) open(r * 0.13, r * 0.05 + talk * r * 0.13); else smile(r * 0.18, r * 0.05);
  }
  if (s.speaking && !['default', 'neutral', 'laughing', 'shocked', 'scared'].includes(expression) && talk > 0.5) open(r * 0.1, r * 0.06 + talk * r * 0.09);
}

export function drawHair(ctx: CanvasRenderingContext2D, spec: CastSpec, cx: number, cy: number, facing: number, behind: boolean) {
  const r = HEAD / 2, color = spec.hairColor || '#4a3024';
  ctx.fillStyle = color;
  const style = spec.hair || 'none';
  if (behind) {
    if (style === 'long') { ctx.beginPath(); ctx.roundRect(cx - r * 1.03, cy - r * 0.7, r * 2.06, r * 2, r * 0.6); ctx.fill(); stroke(ctx); }
    if (style === 'bun') { circle(ctx, cx, cy - r * 1.14, r * 0.3); ctx.fill(); stroke(ctx); }
    return;
  }
  if (style === 'side_part' || style === 'long' || style === 'bun') {
    ctx.beginPath(); ctx.moveTo(cx - r * 0.98, cy - r * 0.12);
    ctx.quadraticCurveTo(cx - r * 1.02, cy - r * 1.06, cx, cy - r * 1.03);
    ctx.quadraticCurveTo(cx + r * 1.02, cy - r * 1.02, cx + r * 0.98, cy - r * 0.12);
    ctx.quadraticCurveTo(cx + facing * r * 0.5 + r * 0.25, cy - r * 0.62, cx - r * 0.1 * facing, cy - r * 0.62);
    ctx.quadraticCurveTo(cx - r * 0.7, cy - r * 0.6, cx - r * 0.98, cy - r * 0.12);
    ctx.fill(); stroke(ctx);
  } else if (style === 'messy') {
    ctx.beginPath(); ctx.moveTo(cx - r * 0.95, cy - r * 0.3);
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 1.08 + (i / 8) * Math.PI * 0.84;
      const rr = r * (i % 2 ? 1.2 : 1.02);
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.98);
    }
    ctx.quadraticCurveTo(cx, cy - r * 0.72, cx - r * 0.95, cy - r * 0.3);
    ctx.fill(); stroke(ctx);
  } else if (style === 'bald_ring') {
    for (const side of [-1, 1]) { circle(ctx, cx + side * r * 0.93, cy - r * 0.05, r * 0.2, r * 0.32); ctx.fill(); stroke(ctx, 5); }
  }
}

export function drawHat(ctx: CanvasRenderingContext2D, spec: CastSpec, cx: number, cy: number) {
  const r = HEAD / 2, hat = spec.hat || 'none';
  const color = spec.hatColor || '#2d3146';
  const fill = (c = color) => { ctx.fillStyle = c; ctx.fill(); stroke(ctx); };
  const top = cy - r * 0.62;
  switch (hat) {
    case 'cap':
      ctx.beginPath(); ctx.moveTo(cx - r * 0.96, top + r * 0.1); ctx.quadraticCurveTo(cx, cy - r * 1.42, cx + r * 0.96, top + r * 0.1); ctx.closePath(); fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.38, top + r * 0.12, r * 0.7, r * 0.12, 0, 0, Math.PI * 2); fill(darker(color, 0.25));
      break;
    case 'shako': case 'top_hat': case 'chef': {
      const c = hat === 'chef' ? '#fbf8f0' : color, h = r * (hat === 'shako' ? 1.05 : hat === 'chef' ? 0.6 : 1.3), w = r * (hat === 'shako' ? 0.82 : 0.68);
      if (hat === 'chef') { for (const dx of [-0.48, 0, 0.48]) { circle(ctx, cx + dx * r, top - r * 0.62, r * 0.42); fill(c); } }
      ctx.beginPath(); ctx.moveTo(cx - w * (hat === 'shako' ? 0.92 : 1), top + r * 0.1); ctx.lineTo(cx - w, top - h); ctx.lineTo(cx + w, top - h); ctx.lineTo(cx + w * (hat === 'shako' ? 0.92 : 1), top + r * 0.1); ctx.closePath(); fill(c);
      if (hat === 'top_hat') { ctx.beginPath(); ctx.ellipse(cx, top + r * 0.1, r * 1.05, r * 0.14, 0, 0, Math.PI * 2); fill(); }
      if (hat === 'shako') {
        ctx.beginPath(); ctx.ellipse(cx + r * 0.08, top + r * 0.1, r * 0.92, r * 0.1, 0, 0, Math.PI * 2); fill(darker(color, 0.3));
        circle(ctx, cx, top - h * 0.55, r * 0.17); fill('#e8c655');
        circle(ctx, cx, top - h * 0.55, r * 0.07); fill('#2f5d3a');
      }
      break;
    }
    case 'bicorne': case 'tricorn':
      ctx.beginPath(); ctx.moveTo(cx - r * 1.3, top + r * 0.14); ctx.quadraticCurveTo(cx, top - r * (hat === 'bicorne' ? 1.2 : 0.9), cx + r * 1.3, top + r * 0.14); ctx.quadraticCurveTo(cx, top + r * 0.3, cx - r * 1.3, top + r * 0.14); ctx.closePath(); fill();
      if (hat === 'bicorne') { circle(ctx, cx, top - r * 0.2, r * 0.13); fill('#e8c655'); }
      break;
    case 'helmet': case 'hard_hat':
      ctx.beginPath(); ctx.moveTo(cx - r * 1.04, top + r * 0.28); ctx.quadraticCurveTo(cx, cy - r * 1.6, cx + r * 1.04, top + r * 0.28); ctx.closePath(); fill(hat === 'hard_hat' ? (spec.hatColor || '#f2c230') : (spec.hatColor || '#7f8c94'));
      ctx.beginPath(); ctx.ellipse(cx, top + r * 0.28, r * 1.15, r * 0.1, 0, 0, Math.PI * 2); fill(hat === 'hard_hat' ? (spec.hatColor || '#f2c230') : (spec.hatColor || '#7f8c94'));
      break;
    case 'headband':
      ctx.beginPath(); ctx.moveTo(cx - r * 0.96, top + r * 0.14); ctx.quadraticCurveTo(cx, top + r * 0.03, cx + r * 0.96, top + r * 0.14); ctx.lineTo(cx + r * 0.94, top + r * 0.34); ctx.quadraticCurveTo(cx, top + r * 0.23, cx - r * 0.94, top + r * 0.34); ctx.closePath(); fill(spec.hatColor || '#f4f1e8');
      break;
    case 'bandana':
      ctx.beginPath(); ctx.moveTo(cx - r * 0.98, top + r * 0.3); ctx.quadraticCurveTo(cx, cy - r * 1.42, cx + r * 0.98, top + r * 0.3); ctx.closePath(); fill(spec.hatColor || '#c8362d');
      break;
    case 'crown':
      ctx.beginPath(); ctx.moveTo(cx - r * 0.72, top + r * 0.1); ctx.lineTo(cx - r * 0.78, top - r * 0.6); ctx.lineTo(cx - r * 0.34, top - r * 0.2); ctx.lineTo(cx, top - r * 0.76); ctx.lineTo(cx + r * 0.34, top - r * 0.2); ctx.lineTo(cx + r * 0.78, top - r * 0.6); ctx.lineTo(cx + r * 0.72, top + r * 0.1); ctx.closePath(); fill(spec.hatColor || '#e8c655');
      break;
    case 'cowboy':
      ctx.beginPath(); ctx.moveTo(cx - r * 0.62, top + r * 0.1); ctx.lineTo(cx - r * 0.5, top - r * 0.78); ctx.quadraticCurveTo(cx, top - r * 0.5, cx + r * 0.5, top - r * 0.78); ctx.lineTo(cx + r * 0.62, top + r * 0.1); ctx.closePath(); fill(spec.hatColor || '#8c5a2e');
      ctx.beginPath(); ctx.moveTo(cx - r * 1.4, top - r * 0.08); ctx.quadraticCurveTo(cx, top + r * 0.4, cx + r * 1.4, top - r * 0.08); ctx.quadraticCurveTo(cx, top + r * 0.12, cx - r * 1.4, top - r * 0.08); ctx.closePath(); fill(spec.hatColor || '#8c5a2e');
      break;
  }
}

export function drawCharacter(ctx: CanvasRenderingContext2D, spec: CastSpec, s: DrawState) {
  const W = SPRITE.width, H = SPRITE.height;
  ctx.clearRect(0, 0, W, H);
  const a = HEAD, r = a / 2;
  const accessories = new Set(spec.accessories || []);
  const breathe = 0; // Measured: when a character stops, it is dead still.
  const stepping = s.walk !== 0 || s.pose === 'march';
  const step = s.walk;
  const bounce = stepping ? Math.abs(Math.sin(step)) * a * 0.06 : 0;
  const fall = s.pose === 'fall';
  ctx.save();
  if (fall) { ctx.translate(W / 2, H - 20); ctx.rotate(-Math.sin(Math.min(1, s.time * 2)) * 0.2 * s.facing); ctx.translate(-W / 2, -(H - 20)); }

  const cx = W / 2;
  const groundY = H - 12;
  const sitDrop = s.pose === 'sit' ? a * 0.55 : 0;
  const hipY = groundY - a * 1.05 - bounce + sitDrop;
  const neckY = hipY - a * 1.1 + breathe;
  const headY = neckY - r * 0.82;
  const shoulderY = neckY + a * 0.2;
  const bodyW = a * 0.47;
  const outfit = spec.outfit || '#2c9a88';

  // Legs: thin, dark, with small shoes.
  const legColor = spec.legs || INK;
  const swing = stepping ? Math.sin(step) * a * 0.38 : 0;
  const lift = (phase: number) => stepping ? Math.max(0, Math.sin(phase)) * a * 0.2 : 0;
  if (s.pose === 'sit') {
    for (const side of [-1, 1]) {
      limb(ctx, cx + side * a * 0.2, hipY, cx + side * a * 0.62, hipY - a * 0.05, cx + side * a * 0.6, hipY + a * 0.52, legColor, LINE + 3);
      ctx.beginPath(); ctx.ellipse(cx + side * a * 0.66, hipY + a * 0.56, a * 0.15, a * 0.06, 0, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
    }
  } else {
    const leg = (side: number, sw: number, up: number) => {
      const fx = cx + side * a * 0.2 + sw;
      limb(ctx, cx + side * a * 0.16, hipY - a * 0.03, cx + side * a * 0.18 + sw * 0.5, (hipY + groundY) / 2, fx, groundY - up - a * 0.03, legColor, LINE + 3);
      ctx.beginPath(); ctx.ellipse(fx + s.facing * a * 0.05, groundY - up - a * 0.02, a * 0.15, a * 0.06, 0, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
    };
    leg(-1, swing, lift(step));
    leg(1, -swing, lift(step + Math.PI));
  }

  const arms = armsFor(s.pose, s.time + s.seed, step);
  if (s.poseFrom && s.poseFrom !== s.pose && (s.poseBlend ?? 1) < 1) {
    const from = armsFor(s.poseFrom, s.time + s.seed, step), k = s.poseBlend ?? 1;
    for (const side of ['left', 'right'] as const) arms[side] = arms[side].map((value, i) => from[side][i] + (value - from[side][i]) * k) as ArmTarget;
  }
  const arm = (side: 'left' | 'right') => {
    const sx = cx + (side === 'left' ? -1 : 1) * bodyW * 0.84;
    const [ex, ey, hx, hy] = arms[side];
    limb(ctx, sx, shoulderY, sx + ex, shoulderY + ey, sx + hx, shoulderY + hy, INK, LINE + 2);
    circle(ctx, sx + hx, shoulderY + hy, a * 0.078); ctx.fillStyle = spec.skin || '#f7f2e8'; ctx.fill(); stroke(ctx, 5);
  };

  if (accessories.has('cape')) {
    ctx.beginPath(); ctx.moveTo(cx - bodyW, shoulderY); ctx.quadraticCurveTo(cx - bodyW * 1.5, hipY, cx - bodyW * 1.25, hipY + a * 0.35); ctx.lineTo(cx + bodyW * 1.25, hipY + a * 0.35); ctx.quadraticCurveTo(cx + bodyW * 1.5, hipY, cx + bodyW, shoulderY); ctx.closePath();
    ctx.fillStyle = spec.trim || '#a42b3a'; ctx.fill(); stroke(ctx);
  }
  drawHair(ctx, spec, cx, headY, s.facing, true);

  // Bean-shaped body with a cel-shaded edge.
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(cx - bodyW * 0.72, neckY);
    ctx.bezierCurveTo(cx - bodyW * 1.08, shoulderY, cx - bodyW * 1.08, hipY - a * 0.2, cx - bodyW * 0.98, hipY + a * 0.03);
    ctx.quadraticCurveTo(cx, hipY + a * 0.14, cx + bodyW * 0.98, hipY + a * 0.03);
    ctx.bezierCurveTo(cx + bodyW * 1.08, hipY - a * 0.2, cx + bodyW * 1.08, shoulderY, cx + bodyW * 0.72, neckY);
    ctx.closePath();
  };
  bodyPath(); ctx.fillStyle = outfit; ctx.fill();
  ctx.save(); bodyPath(); ctx.clip();
  ctx.fillStyle = darker(outfit, 0.2);
  circle(ctx, cx + bodyW * 1.62, (neckY + hipY) / 2, bodyW * 1.2, a * 1.2); ctx.fill();
  
  if (accessories.has('straps')) {
    ctx.strokeStyle = spec.trim || '#f4f0e6'; ctx.lineWidth = a * 0.11;
    ctx.beginPath(); ctx.moveTo(cx - bodyW, shoulderY - a * 0.1); ctx.lineTo(cx + bodyW, hipY); ctx.moveTo(cx + bodyW, shoulderY - a * 0.1); ctx.lineTo(cx - bodyW, hipY); ctx.stroke();
  }
  if (accessories.has('apron')) { ctx.fillStyle = spec.trim || '#f4f0e6'; ctx.fillRect(cx - bodyW * 0.6, shoulderY + a * 0.02, bodyW * 1.2, a * 1.05); }
  if (accessories.has('tie')) {
    ctx.fillStyle = spec.trim || '#c23b3b'; ctx.beginPath(); ctx.moveTo(cx - a * 0.05, neckY); ctx.lineTo(cx + a * 0.05, neckY); ctx.lineTo(cx + a * 0.08, neckY + a * 0.55); ctx.lineTo(cx, neckY + a * 0.68); ctx.lineTo(cx - a * 0.08, neckY + a * 0.55); ctx.closePath(); ctx.fill(); stroke(ctx, 3);
  }
  ctx.restore();
  bodyPath(); stroke(ctx);
  if (accessories.has('badge')) { circle(ctx, cx - bodyW * 0.44, shoulderY + a * 0.12, a * 0.06); ctx.fillStyle = '#e8c655'; ctx.fill(); stroke(ctx, 4); }
  if (accessories.has('bag')) {
    ctx.beginPath(); ctx.moveTo(cx - bodyW * 0.9, shoulderY - a * 0.12); ctx.lineTo(cx + bodyW * 0.95, hipY - a * 0.2); stroke(ctx, 8, '#6b4323');
    ctx.beginPath(); ctx.roundRect(cx + bodyW * 0.48, hipY - a * 0.3, a * 0.42, a * 0.34, 6); ctx.fillStyle = '#9b6a3a'; ctx.fill(); stroke(ctx, 5);
  }
  if (accessories.has('rifle')) {
    ctx.beginPath(); ctx.moveTo(cx + bodyW * 1.04, hipY + a * 0.2); ctx.lineTo(cx + bodyW * 1.04, shoulderY - a * 1.1); stroke(ctx, 11, '#5f3b1f'); stroke(ctx, 3, '#8c8c90');
  }

  arm('left');
  arm('right');

  // The head is round and slightly wider than tall, as the reference measures.
  const tilt = s.pose === 'think' ? 0.06 : 0;
  ctx.save();
  ctx.translate(cx, headY); ctx.rotate(tilt); ctx.translate(-cx, -headY);
  circle(ctx, cx, headY, r * 1.04, r);
  ctx.fillStyle = spec.skin || '#f7f2e8'; ctx.fill();
  ctx.save(); circle(ctx, cx, headY, r * 1.04, r); ctx.clip();
  ctx.fillStyle = darker(spec.skin || '#f7f2e8', 0.09);
  circle(ctx, cx + r * 0.72, headY + r * 0.3, r * 0.82); ctx.fill();
  ctx.restore();
  circle(ctx, cx, headY, r * 1.04, r); stroke(ctx);

  drawFace(ctx, s.expression, cx, headY, s);
  const look = s.facing * r * 0.2;
  if (accessories.has('moustache')) {
    ctx.fillStyle = spec.hairColor || '#4a3024';
    ctx.beginPath(); ctx.moveTo(cx + look, headY + r * 0.27); ctx.quadraticCurveTo(cx + look - r * 0.34, headY + r * 0.22, cx + look - r * 0.5, headY + r * 0.42); ctx.quadraticCurveTo(cx + look - r * 0.14, headY + r * 0.42, cx + look, headY + r * 0.35); ctx.quadraticCurveTo(cx + look + r * 0.14, headY + r * 0.42, cx + look + r * 0.5, headY + r * 0.42); ctx.quadraticCurveTo(cx + look + r * 0.34, headY + r * 0.22, cx + look, headY + r * 0.27); ctx.fill(); stroke(ctx, 3);
  }
  if (accessories.has('beard')) {
    ctx.fillStyle = spec.hairColor || '#4a3024';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.9, headY + r * 0.28); ctx.quadraticCurveTo(cx - r * 0.75, headY + r * 1.3, cx, headY + r * 1.32); ctx.quadraticCurveTo(cx + r * 0.75, headY + r * 1.3, cx + r * 0.9, headY + r * 0.28); ctx.quadraticCurveTo(cx + look, headY + r * 0.72, cx - r * 0.9, headY + r * 0.28); ctx.fill(); stroke(ctx);
  }
  if (accessories.has('glasses')) {
    for (const dx of [-0.36, 0.36]) { circle(ctx, cx + look + dx * r, headY - r * 0.08, r * 0.2); stroke(ctx, 5); }
    ctx.beginPath(); ctx.moveTo(cx + look - r * 0.16, headY - r * 0.08); ctx.lineTo(cx + look + r * 0.16, headY - r * 0.08); stroke(ctx, 4);
  }
  drawHair(ctx, spec, cx, headY, s.facing, false);
  drawHat(ctx, spec, cx, headY);
  ctx.restore();
  ctx.restore();
}

export const SPRITE_SCALE = { PX, FIGURE_HEIGHT };
