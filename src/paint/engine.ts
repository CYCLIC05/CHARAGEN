// MS Paint explainer renderer: a plain 2D canvas. Flat colour fills, wobbly black outlines, round-headed stick
// people, bold comic text and framed real photos. Everything is drawn in code from a scene plan; no image model.
export type PaintItem = {
  at: number; type: 'char' | 'prop' | 'text' | 'photo' | 'weather';
  x?: number; y?: number; scale?: number; color?: string; text?: string; style?: string; kind?: string;
  who?: string; pose?: string; face?: string; faces?: { at: number; value: string }[]; poses?: { at: number; value: string }[];
  flip?: boolean; src?: string; query?: string; caption?: string; walkTo?: number; over?: number;
};
export type PaintCast = { shirt?: string; pants?: string; skin?: string; hair?: string; hairColor?: string; hat?: string; hatColor?: string; gear?: string[] };
export type PaintShot = { id: string; duration: number; title?: string; paint: { bg: string; title?: string; items: PaintItem[]; zoom?: number } };
export type PaintScene = { kit: 'paint'; format?: 'wide' | 'vertical'; cast?: Record<string, PaintCast>; shots: PaintShot[] };

const INK = '#141414';
const FONT = '"Comic Sans MS", "Comic Neue", "Chalkboard SE", sans-serif';
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const hash = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0x7fffffff, 7) || 1;

export const PAINT_SIZE = { wide: { width: 1920, height: 1080 }, vertical: { width: 1080, height: 1920 } };

export class PaintEngine {
  private scene: PaintScene = { kit: 'paint', shots: [] };
  private offsets: number[] = [];
  private images = new Map<string, HTMLImageElement>();

  setScene(scene: PaintScene) {
    this.scene = scene; this.offsets = [];
    let t = 0; for (const s of scene.shots) { this.offsets.push(t); t += s.duration; }
    return this.ready();
  }
  // Real photos are embedded as data URLs; wait for them so no frame is drawn without its picture.
  ready() {
    const waits: Promise<void>[] = [];
    for (const shot of this.scene.shots) for (const item of shot.paint.items) {
      if (item.type !== 'photo' || !item.src || this.images.has(item.src)) continue;
      const img = new Image(); this.images.set(item.src, img);
      waits.push(new Promise(res => { img.onload = () => res(); img.onerror = () => res(); img.src = item.src!; }));
    }
    return Promise.all(waits).then(() => true);
  }
  duration() { return this.scene.shots.reduce((t, s) => t + s.duration, 0); }

  render(ctx: CanvasRenderingContext2D, W: number, H: number, time: number) {
    let index = this.scene.shots.length - 1;
    for (let i = 0; i < this.scene.shots.length; i++) if (time < this.offsets[i] + this.scene.shots[i].duration) { index = i; break; }
    const shot = this.scene.shots[index]; if (!shot) return;
    const local = Math.max(0, time - this.offsets[index]);
    const p = shot.paint, seed = hash(shot.id);
    ctx.save();
    // A gentle push-in over the shot, like a slow pan-and-scan.
    const z = 1 + (p.zoom ?? 0.035) * Math.min(1, local / Math.max(1, shot.duration));
    ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
    drawBackground(ctx, W, H, p.bg, seed, local);
    const visible = p.items.filter(it => local >= it.at).sort((a, b) => order(a) - order(b));
    for (const it of visible) {
      const age = local - it.at, pop = age < 0.18 ? 0.6 + 0.4 * Math.sin((age / 0.18) * Math.PI / 2) * 1.08 : 1;
      const x = ((it.x ?? 50) / 100) * W, y = ((it.y ?? 70) / 100) * H, s = (it.scale ?? 1) * (Math.min(W, H) / 1080);
      ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop);
      if (it.type === 'prop') drawProp(ctx, it.kind || 'question', s, it.color, local, hash(it.kind || 'p') + seed, it.text);
      else if (it.type === 'char') {
        let dx = 0;
        if (it.walkTo != null) { const k = Math.min(1, age / (it.over ?? 1.5)); dx = (((it.walkTo - (it.x ?? 50)) / 100) * W * k) / pop; }
        ctx.translate(dx, 0);
        const face = timed(it.faces, it.face || 'neutral', age), pose = timed(it.poses, it.pose || 'stand', age);
        drawPerson(ctx, this.scene.cast?.[it.who || ''] || {}, s, pose, face, local + (it.who ? hash(it.who) % 7 : 0), !!it.flip, it.walkTo != null && age < (it.over ?? 1.5));
      } else if (it.type === 'text') drawText(ctx, it.text || '', it.style || 'callout', s, W, DARK.has(p.bg));
      else if (it.type === 'photo') drawPhoto(ctx, it.src ? this.images.get(it.src) : undefined, it.caption || '', s, W, H);
      else if (it.type === 'weather') drawWeather(ctx, it.kind || 'rain', W, H, local, seed);
      ctx.restore();
    }
    ctx.restore();
    if (p.title) { // the small chapter title, top centre, never zoomed
      ctx.font = `bold ${Math.round(H * 0.034)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = DARK.has(p.bg) ? '#ffffff' : INK;
      ctx.fillText(p.title.toUpperCase(), W / 2, H * 0.025);
    }
  }
}

const order = (it: PaintItem) => (it.type === 'weather' ? 0 : it.type === 'prop' ? 1 : it.type === 'photo' ? 2 : it.type === 'char' ? 3 : 4);
function timed(list: { at: number; value: string }[] | undefined, base: string, age: number) { let v = base; for (const e of list || []) if (age >= e.at) v = e.value; return v; }

// Wobbly hand-drawn path through points.
function wobble(ctx: CanvasRenderingContext2D, pts: number[][], close: boolean, seed: number, amp = 2) {
  const r = rng(seed);
  ctx.beginPath();
  pts.forEach(([x, y], i) => { const jx = x + (r() - 0.5) * amp, jy = y + (r() - 0.5) * amp; if (i) ctx.lineTo(jx, jy); else ctx.moveTo(jx, jy); });
  if (close) ctx.closePath();
}
function fillStroke(ctx: CanvasRenderingContext2D, fill: string | null, width = 5) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.strokeStyle = INK; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}

function drawBackground(ctx: CanvasRenderingContext2D, W: number, H: number, bg: string, seed: number, t: number) {
  const r = rng(seed);
  const sky = (c: string) => { ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); };
  switch (bg) {
    case 'sky-mountains': {
      sky('#a6e4f7');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, H * 0.72, W, H * 0.28);
      const unit = Math.min(W, H), step = unit * 0.42, count = Math.ceil(W / step) + 1;
      for (let i = -1; i < count; i++) {
        const cx = (i + 0.3 + r() * 0.4) * step, h = unit * (0.25 + r() * 0.2), base = H * 0.73;
        wobble(ctx, [[cx - h * 0.9, base], [cx, base - h], [cx + h * 0.9, base]], true, seed + i); fillStroke(ctx, '#b9b9b9', 4);
        wobble(ctx, [[cx - h * 0.28, base - h * 0.69], [cx, base - h], [cx + h * 0.28, base - h * 0.69], [cx + h * 0.08, base - h * 0.62], [cx - h * 0.1, base - h * 0.66]], true, seed + i + 50); fillStroke(ctx, '#ffffff', 3);
      }
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, H * 0.73); ctx.lineTo(W, H * 0.73); ctx.stroke();
      break;
    }
    case 'grass': {
      sky('#a6e4f7'); ctx.fillStyle = '#5fc34a';
      wobble(ctx, [[0, H * 0.7], [W * 0.3, H * 0.66], [W * 0.6, H * 0.71], [W, H * 0.67], [W, H], [0, H]], true, seed); fillStroke(ctx, '#5fc34a', 4);
      break;
    }
    case 'desert': { sky('#ffd98a'); wobble(ctx, [[0, H * 0.7], [W * 0.5, H * 0.66], [W, H * 0.7], [W, H], [0, H]], true, seed); fillStroke(ctx, '#e8b860', 4); break; }
    case 'ocean': {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1f6fd1'); g.addColorStop(0.5, '#123f8a'); g.addColorStop(1, '#06173a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#5a4a32'; wobble(ctx, [[0, H * 0.86], [W * 0.4, H * 0.84], [W, H * 0.87], [W, H], [0, H]], true, seed); fillStroke(ctx, '#5a4a32', 4);
      break;
    }
    case 'night': {
      sky('#0a0a1e'); ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 140; i++) { const s = r() < 0.1 ? 4 : 2; ctx.fillRect(r() * W, r() * H, s, s); }
      break;
    }
    case 'map': {
      sky('#3d8fe0');
      for (let i = 0; i < 5; i++) {
        const cx = r() * W, cy = r() * H, rad = H * (0.12 + r() * 0.18), pts: number[][] = [];
        for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, rr = rad * (0.7 + r() * 0.5); pts.push([cx + Math.cos(a) * rr * 1.3, cy + Math.sin(a) * rr]); }
        wobble(ctx, pts, true, seed + i); fillStroke(ctx, '#6cc24a', 4);
      }
      break;
    }
    case 'room': {
      sky('#f3e0b5'); ctx.fillStyle = '#b07a45'; ctx.fillRect(0, H * 0.74, W, H * 0.26);
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, H * 0.74); ctx.lineTo(W, H * 0.74); ctx.stroke();
      wobble(ctx, [[W * 0.62, H * 0.18], [W * 0.84, H * 0.18], [W * 0.84, H * 0.48], [W * 0.62, H * 0.48]], true, seed); fillStroke(ctx, '#a6e4f7', 5);
      ctx.beginPath(); ctx.moveTo(W * 0.73, H * 0.18); ctx.lineTo(W * 0.73, H * 0.48); ctx.moveTo(W * 0.62, H * 0.33); ctx.lineTo(W * 0.84, H * 0.33); ctx.stroke();
      break;
    }
    case 'city': {
      sky('#a6e4f7');
      for (let i = 0; i < 9; i++) {
        const x = i * W / 8.5, w = W / 10, h = H * (0.3 + r() * 0.3);
        wobble(ctx, [[x, H * 0.75], [x, H * 0.75 - h], [x + w, H * 0.75 - h], [x + w, H * 0.75]], true, seed + i); fillStroke(ctx, ['#9aa0a8', '#c0a080', '#8090b0'][i % 3], 4);
        ctx.fillStyle = '#ffe680'; for (let k = 0; k < 6; k++) ctx.fillRect(x + w * 0.2 + (k % 2) * w * 0.4, H * 0.75 - h + 20 + Math.floor(k / 2) * h * 0.25, w * 0.2, h * 0.12);
      }
      ctx.fillStyle = '#707070'; ctx.fillRect(0, H * 0.75, W, H * 0.25);
      break;
    }
    case 'storm': { sky('#7d8794'); break; }
    default: sky('#ffffff');
  }
  void t;
}

function drawWeather(ctx: CanvasRenderingContext2D, kind: string, W: number, H: number, t: number, seed: number) {
  const r = rng(seed + 9);
  ctx.save(); ctx.translate(-W / 2 + 0, -H * 0.7 + 0); // weather items are placed at x=50,y=70 by default
  ctx.strokeStyle = kind === 'snow' ? '#ffffff' : '#3a7bd5'; ctx.lineWidth = kind === 'snow' ? 6 : 3; ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = r() * W, sp = 300 + r() * 300, y = ((r() * H + t * sp) % (H + 40)) - 20;
    ctx.beginPath(); if (kind === 'snow') { ctx.moveTo(x, y); ctx.lineTo(x + 1, y + 1); } else { ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 22); } ctx.stroke();
  }
  ctx.restore();
}

// Props, centred at the origin, about 200 px tall at scale 1.
function drawProp(ctx: CanvasRenderingContext2D, kind: string, s: number, color: string | undefined, t: number, seed: number, text?: string) {
  ctx.save(); ctx.scale(s, s);
  const W = 5;
  switch (kind) {
    case 'cloud': case 'rain-cloud': {
      const c = color || (kind === 'rain-cloud' ? '#8a8d96' : '#ffffff');
      wobble(ctx, [[-110, 20], [-120, -10], [-80, -50], [-30, -70], [20, -60], [60, -80], [110, -40], [120, 10], [80, 30], [-60, 30]], true, seed); fillStroke(ctx, c, W);
      if (kind === 'rain-cloud') { ctx.strokeStyle = '#3a7bd5'; ctx.lineWidth = 5; for (let i = -3; i <= 3; i++) { const o = ((t * 220 + i * 30) % 60); ctx.beginPath(); ctx.moveTo(i * 30, 45 + o); ctx.lineTo(i * 30 - 6, 65 + o); ctx.stroke(); } }
      break;
    }
    case 'sun': { ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); fillStroke(ctx, '#ffe23a', W); ctx.strokeStyle = '#f2a900'; ctx.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + t * 0.3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 85, Math.sin(a) * 85); ctx.lineTo(Math.cos(a) * 115, Math.sin(a) * 115); ctx.stroke(); } break; }
    case 'earth': { ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); fillStroke(ctx, '#3d8fe0', W); wobble(ctx, [[-40, -30], [0, -45], [20, -10], [-10, 20], [-45, 5]], true, seed); fillStroke(ctx, '#6cc24a', 3); break; }
    case 'mountain': { wobble(ctx, [[-150, 100], [0, -100], [150, 100]], true, seed); fillStroke(ctx, '#b9b9b9', W); wobble(ctx, [[-45, -40], [0, -100], [45, -40], [10, -30], [-15, -38]], true, seed + 3); fillStroke(ctx, '#ffffff', 3); break; }
    case 'arrow': { const c = color || '#e02020'; wobble(ctx, [[-120, -18], [40, -18], [40, -50], [120, 0], [40, 50], [40, 18], [-120, 18]], true, seed, 1.5); fillStroke(ctx, c, W); break; }
    case 'x-mark': { ctx.strokeStyle = color || '#e02020'; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-90, -90); ctx.lineTo(90, 90); ctx.moveTo(90, -90); ctx.lineTo(-90, 90); ctx.stroke(); break; }
    case 'check': { ctx.strokeStyle = color || '#1aa31a'; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-80, 0); ctx.lineTo(-20, 60); ctx.lineTo(90, -70); ctx.stroke(); break; }
    case 'question': case 'exclaim': { ctx.font = `bold 220px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.fillStyle = color || INK; ctx.fillText(kind === 'question' ? '?' : '!', 0, 0); break; }
    case 'hourglass': { wobble(ctx, [[-60, -100], [60, -100], [8, 0], [60, 100], [-60, 100], [-8, 0]], true, seed); fillStroke(ctx, '#e6f4ff', W); const k = (t * 0.2) % 1; ctx.fillStyle = '#f2c94c'; ctx.beginPath(); ctx.moveTo(-45 * (1 - k), -90 + 90 * k); ctx.lineTo(45 * (1 - k), -90 + 90 * k); ctx.lineTo(0, -5); ctx.fill(); ctx.beginPath(); ctx.moveTo(-50 * k, 95 - 60 * k); ctx.lineTo(50 * k, 95 - 60 * k); ctx.lineTo(55, 95); ctx.lineTo(-55, 95); ctx.fill(); ctx.fillStyle = '#c47a2c'; ctx.fillRect(-75, -115, 150, 18); ctx.fillRect(-75, 97, 150, 18); break; }
    case 'house': { wobble(ctx, [[-100, 100], [-100, -20], [100, -20], [100, 100]], true, seed); fillStroke(ctx, color || '#f2c98a', W); wobble(ctx, [[-120, -20], [0, -110], [120, -20]], true, seed + 1); fillStroke(ctx, '#c0503a', W); wobble(ctx, [[-25, 100], [-25, 30], [25, 30], [25, 100]], true, seed + 2); fillStroke(ctx, '#8a5a3a', 4); break; }
    case 'tree': { wobble(ctx, [[-15, 100], [-15, 0], [15, 0], [15, 100]], true, seed); fillStroke(ctx, '#8a5a3a', W); ctx.beginPath(); ctx.arc(0, -40, 75, 0, Math.PI * 2); fillStroke(ctx, color || '#3fae3f', W); break; }
    case 'money': { wobble(ctx, [[-110, -55], [110, -55], [110, 55], [-110, 55]], true, seed); fillStroke(ctx, '#7ed07e', W); ctx.font = `bold 80px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1e6b1e'; ctx.fillText('$', 0, 4); break; }
    case 'skull': { ctx.beginPath(); ctx.arc(0, -20, 70, 0, Math.PI * 2); fillStroke(ctx, '#ffffff', W); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-25, -25, 16, 0, 7); ctx.arc(25, -25, 16, 0, 7); ctx.fill(); wobble(ctx, [[-35, 40], [35, 40], [35, 75], [-35, 75]], true, seed); fillStroke(ctx, '#ffffff', W); break; }
    case 'heart': { ctx.beginPath(); ctx.moveTo(0, 80); ctx.bezierCurveTo(-140, -20, -60, -110, 0, -40); ctx.bezierCurveTo(60, -110, 140, -20, 0, 80); fillStroke(ctx, color || '#e0304a', W); break; }
    case 'bomb': { ctx.beginPath(); ctx.arc(0, 10, 70, 0, Math.PI * 2); fillStroke(ctx, '#2a2a2a', W); ctx.strokeStyle = '#c47a2c'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(30, -50); ctx.quadraticCurveTo(60, -100, 90, -90); ctx.stroke(); break; }
    case 'flag': { ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(0, -100); ctx.stroke(); wobble(ctx, [[0, -100], [100, -75], [0, -45]], true, seed); fillStroke(ctx, color || '#e02020', W); break; }
    case 'ship': {
      wobble(ctx, [[-170, 0], [170, 0], [140, 60], [-150, 60]], true, seed); fillStroke(ctx, color || '#1e1e22', W);
      ctx.fillStyle = '#c0302a'; ctx.fillRect(-148, 46, 290, 12);
      wobble(ctx, [[-120, 0], [120, 0], [110, -40], [-110, -40]], true, seed + 1); fillStroke(ctx, '#ffffff', W);
      for (let i = 0; i < 4; i++) { const x = -75 + i * 50; wobble(ctx, [[x - 13, -40], [x + 13, -40], [x + 16, -110], [x - 10, -110]], true, seed + 2 + i); fillStroke(ctx, '#e8a020', W); ctx.fillStyle = INK; ctx.fillRect(x - 10, -110, 26, 16); }
      ctx.fillStyle = INK; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(-100 + i * 25, -20, 5, 0, 7); ctx.fill(); }
      break;
    }
    case 'boat': { wobble(ctx, [[-120, 20], [120, 20], [80, 70], [-80, 70]], true, seed); fillStroke(ctx, color || '#8a5a3a', W); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, -110); ctx.stroke(); wobble(ctx, [[5, -105], [90, 0], [5, 0]], true, seed + 1); fillStroke(ctx, '#ffffff', W); break; }
    case 'car': { wobble(ctx, [[-130, 30], [-130, -10], [-60, -15], [-40, -60], [50, -60], [80, -15], [130, -10], [130, 30]], true, seed); fillStroke(ctx, color || '#e02020', W); for (const x of [-70, 70]) { ctx.beginPath(); ctx.arc(x, 35, 28, 0, 7); fillStroke(ctx, '#2a2a2a', W); } break; }
    case 'sign': { ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 110); ctx.lineTo(0, 0); ctx.stroke(); wobble(ctx, [[-120, -70], [120, -70], [120, 10], [-120, 10]], true, seed); fillStroke(ctx, '#f6e7b8', W); if (text) { ctx.font = `bold 46px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText(text, 0, -30, 220); } break; }
    case 'fingerprint': { ctx.strokeStyle = INK; ctx.lineWidth = 6; for (let i = 1; i <= 7; i++) { ctx.beginPath(); ctx.ellipse(0, 0, i * 12, i * 15, 0, Math.PI * 0.15, Math.PI * 1.9); ctx.stroke(); } break; }
    case 'tent': { wobble(ctx, [[-110, 80], [0, -80], [110, 80]], true, seed); fillStroke(ctx, color || '#f28c28', W); break; }
    case 'rock': { wobble(ctx, [[-80, 50], [-60, -20], [0, -50], [70, -10], [90, 50]], true, seed); fillStroke(ctx, '#9a9a9a', W); break; }
    default: { ctx.beginPath(); ctx.arc(0, 0, 60, 0, Math.PI * 2); fillStroke(ctx, color || '#ffffff', W); }
  }
  ctx.restore();
}

const DARK = new Set(['ocean', 'night', 'storm', 'map', 'city']);
function drawText(ctx: CanvasRenderingContext2D, text: string, style: string, s: number, W: number, dark = false) {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const size = (style === 'number' ? 150 : style === 'title' ? 70 : 76) * s;
  ctx.font = `${style === 'number' ? 'bold' : 'italic bold'} ${size}px ${style === 'number' ? FONT : '"Impact", "Arial Black", ' + FONT}`;
  const plain = style === 'number' || style === 'title';
  const fill = style === 'warning' ? '#e02020' : plain ? (dark ? '#ffffff' : INK) : '#ffe14d';
  const stroke = style === 'warning' ? (dark ? '#ffffff' : '#4a0000') : plain ? (dark ? INK : '') : '#8b1a1a';
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = size * 0.12; ctx.strokeText(text, 0, 0, W * 0.9); }
  ctx.fillStyle = fill; ctx.fillText(text, 0, 0, W * 0.9);
  ctx.restore();
}

function drawPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, caption: string, s: number, W: number, H: number) {
  const maxW = W * 0.5 * s, maxH = H * 0.58 * s;
  let w = maxW, h = maxH;
  if (img && img.naturalWidth) { const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight); w = img.naturalWidth * k; h = img.naturalHeight * k; }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2 - 10, -h / 2 - 2, w + 28, h + 28);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-w / 2 - 16, -h / 2 - 16, w + 32, h + 32);
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(-w / 2 - 16, -h / 2 - 16, w + 32, h + 32);
  if (img && img.naturalWidth) ctx.drawImage(img, -w / 2, -h / 2, w, h);
  else { ctx.fillStyle = '#d9d9d9'; ctx.fillRect(-w / 2, -h / 2, w, h); }
  if (caption) { ctx.save(); ctx.translate(0, -h / 2 + 40 * s); drawText(ctx, caption, 'callout', 0.6 * s, w); ctx.restore(); }
}

// Round-headed stick people: big head with a simple face, coloured clothes, thick limbs. About 420 px tall at scale 1.
function drawPerson(ctx: CanvasRenderingContext2D, c: PaintCast, s: number, pose: string, face: string, t: number, flip: boolean, walking: boolean) {
  ctx.save(); ctx.scale(flip ? -s : s, s);
  const shirt = c.shirt || '#e02020', pants = c.pants || '#2a4da0', skin = c.skin || '#ffffff', W = 6;
  if (pose === 'lie') { ctx.translate(210, -80); ctx.rotate(-Math.PI / 2); }
  if (pose === 'shiver') ctx.translate(Math.sin(t * 50) * 3, 0);
  const sit = pose === 'sit', legY = sit ? -70 : -120;
  // Legs (thick strokes in trouser colour, outlined).
  const step = walking ? Math.sin(t * 9) * 25 : 0;
  const leg = (dx: number, sw: number) => {
    ctx.lineCap = 'round';
    const pts = sit ? [[dx, legY], [dx + 60, legY], [dx + 60, 0]] : [[dx, legY], [dx + sw, 0]];
    for (const [w, col] of [[30, INK], [20, pants]] as const) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) ctx.lineTo(q[0], q[1]); ctx.stroke(); }
    ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(pts[pts.length - 1][0] + 10, -2, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  };
  leg(-22, -step); leg(22, step);
  // Torso: a rounded jacket shape.
  wobble(ctx, [[-55, legY + 5], [-48, -250], [-20, -268], [20, -268], [48, -250], [55, legY + 5]], true, hash(shirt), 1.2); fillStroke(ctx, shirt, W);
  // Arms by pose.
  const arm = (side: number) => {
    const sx = side * 45, sy = -245;
    let hx = side * 70, hy = -150;
    if (pose === 'hands-up' || pose === 'cheer') { hx = side * 85; hy = -360; }
    else if (pose === 'point' && side === 1) { hx = 150; hy = -250; }
    else if (pose === 'shrug') { hx = side * 110; hy = -230; }
    else if (pose === 'shiver' || pose === 'cold') { hx = -side * 25; hy = -200; }
    else if (pose === 'think' && side === 1) { hx = 15; hy = -300; }
    else if (walking) hx = side * 60 + Math.sin(t * 9 + side) * 25;
    for (const [w, col] of [[26, INK], [16, shirt]] as const) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(hx, hy, 15, 0, Math.PI * 2); fillStroke(ctx, skin === '#ffffff' ? '#ffffff' : skin, 4);
  };
  arm(-1); arm(1);
  if (c.gear?.includes('backpack')) { wobble(ctx, [[-75, -240], [-52, -240], [-52, -140], [-75, -140]], true, 3); fillStroke(ctx, '#7a4a2a', 4); }
  // Head.
  const hy = -340;
  ctx.beginPath(); ctx.arc(0, hy, 78, 0, Math.PI * 2); fillStroke(ctx, skin, W);
  drawPaintFace(ctx, face, hy, t);
  if (c.hair && c.hair !== 'none') { ctx.beginPath(); ctx.arc(0, hy - 10, 80, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(60, hy - 40); ctx.quadraticCurveTo(0, hy - 70, -60, hy - 40); ctx.closePath(); fillStroke(ctx, c.hairColor || '#4a3020', 4); }
  if (c.hat === 'beanie' || c.hat === 'helmet') { ctx.beginPath(); ctx.arc(0, hy - 18, 80, Math.PI, 0); ctx.closePath(); fillStroke(ctx, c.hatColor || '#e02020', W); }
  if (c.hat === 'cap') { ctx.beginPath(); ctx.arc(0, hy - 22, 78, Math.PI, 0); ctx.closePath(); fillStroke(ctx, c.hatColor || '#2a4da0', W); wobble(ctx, [[20, hy - 30], [120, hy - 30], [110, hy - 18], [20, hy - 18]], true, 4); fillStroke(ctx, c.hatColor || '#2a4da0', 4); }
  if (c.hat === 'top-hat') { wobble(ctx, [[-50, hy - 60], [-45, hy - 170], [45, hy - 170], [50, hy - 60]], true, 5); fillStroke(ctx, '#222', W); wobble(ctx, [[-90, hy - 60], [90, hy - 60], [90, hy - 45], [-90, hy - 45]], true, 6); fillStroke(ctx, '#222', 4); }
  if (c.gear?.includes('goggles')) { ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-78, hy - 40); ctx.lineTo(78, hy - 40); ctx.stroke(); for (const x of [-30, 30]) { ctx.beginPath(); ctx.ellipse(x, hy - 42, 26, 18, 0, 0, Math.PI * 2); fillStroke(ctx, '#7fd3f7', 5); } }
  ctx.restore();
}

function drawPaintFace(ctx: CanvasRenderingContext2D, face: string, hy: number, t: number) {
  ctx.save(); ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round';
  const big = ['shocked', 'scared', 'terrified', 'surprised', 'panicked'].includes(face);
  const blink = (t % 3.7) < 0.12;
  for (const side of [-1, 1]) {
    const ex = side * 28, ey = hy - 10;
    if (face === 'dead') { ctx.beginPath(); ctx.moveTo(ex - 12, ey - 12); ctx.lineTo(ex + 12, ey + 12); ctx.moveTo(ex + 12, ey - 12); ctx.lineTo(ex - 12, ey + 12); ctx.stroke(); continue; }
    if (blink || face === 'happy' || face === 'relieved' || face === 'laughing') { ctx.beginPath(); ctx.arc(ex, ey + 4, 12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); continue; }
    if (big) { ctx.beginPath(); ctx.arc(ex, ey, 18, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(ex, ey, 7, 11, 0, 0, Math.PI * 2); ctx.fill(); }
    if (['angry', 'furious', 'determined'].includes(face)) { ctx.beginPath(); ctx.moveTo(ex - side * 18, ey - 30); ctx.lineTo(ex + side * 14, ey - 20); ctx.stroke(); }
    if (['sad', 'worried', 'scared', 'crying', 'pleading', 'cold'].includes(face)) { ctx.beginPath(); ctx.moveTo(ex - side * 16, ey - 22); ctx.lineTo(ex + side * 14, ey - 30); ctx.stroke(); }
  }
  const my = hy + 32;
  ctx.beginPath();
  if (['happy', 'laughing', 'proud', 'excited', 'grin'].includes(face)) { ctx.moveTo(-30, my - 5); ctx.quadraticCurveTo(0, my + 30, 30, my - 5); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke(); }
  else if (big) { ctx.ellipse(0, my + 8, 14, 20, 0, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill(); }
  else if (['sad', 'crying', 'angry', 'worried', 'pleading', 'furious'].includes(face)) { ctx.moveTo(-25, my + 12); ctx.quadraticCurveTo(0, my - 8, 25, my + 12); ctx.stroke(); }
  else if (['cold', 'nervous', 'shiver'].includes(face)) { ctx.moveTo(-26, my); for (let i = 1; i <= 6; i++) ctx.lineTo(-26 + i * 9, my + (i % 2 ? 7 : -3)); ctx.stroke(); }
  else if (face === 'smug' || face === 'sly') { ctx.moveTo(-20, my + 4); ctx.quadraticCurveTo(10, my + 10, 28, my - 6); ctx.stroke(); }
  else if (face === 'dead' || face === 'deadpan' || face === 'neutral') { ctx.moveTo(-20, my + 4); ctx.lineTo(20, my + 4); ctx.stroke(); }
  else { ctx.moveTo(-22, my); ctx.quadraticCurveTo(0, my + 14, 22, my); ctx.stroke(); }
  if (['crying'].includes(face)) { ctx.fillStyle = '#5ab0ff'; for (const x of [-28, 28]) ctx.fillRect(x - 4, hy, 8, 34); }
  if (['nervous', 'scared', 'hot', 'panicked'].includes(face)) { ctx.fillStyle = '#5ab0ff'; ctx.beginPath(); ctx.ellipse(62, hy - 30, 9, 14, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
