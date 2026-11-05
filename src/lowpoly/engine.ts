// Low poly explainer renderer (see docs/styles/low-poly.md): a flat teal "void" with clean 3D diagram objects
// (a peg board with dropping balls, bars, counters, price tags, percentage arrows, glowing paths) and faceted
// low-poly people. Optional split screen: diagram on top, person below. Everything is built from a scene plan.
import * as THREE from 'three';

export type LpItem = {
  at: number; type: 'board' | 'bars' | 'counter' | 'tag' | 'arrows' | 'path' | 'person' | 'coins' | 'dice' | 'label' | 'marquee';
  slot?: 'center' | 'left' | 'right' | 'top' | 'bottom'; rows?: number; balls?: number; bins?: string[];
  bars?: { label: string; value: number; color?: string }[]; from?: number; to?: number; prefix?: string; suffix?: string; decimals?: number;
  text?: string; left?: string; right?: string; route?: number[]; pose?: string; shirt?: string; skin?: string; hair?: string;
  count?: number; values?: number[]; color?: string; over?: number;
};
export type LpShot = { id: string; duration: number; title?: string; lp: { layout?: 'full' | 'split'; bg?: string; camera?: string; items: LpItem[]; person?: LpItem } };
export type LpScene = { kit: 'lowpoly'; style: 'lowpoly'; format?: string; shots: LpShot[] };

export const LP_SIZE = { width: 720, height: 1280 };
const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const back = (t: number) => { if (t <= 0) return 0; if (t >= 1) return 1; const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

function textTexture(text: string, opts: { color?: string; stroke?: string; bg?: string; font?: string; w?: number; h?: number } = {}) {
  const w = opts.w ?? 512, h = opts.h ?? 192;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  if (opts.bg) { ctx.fillStyle = opts.bg; ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 24); ctx.fill(); }
  ctx.font = opts.font || `900 ${Math.round(h * 0.62)}px Arial Black, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (opts.stroke) { ctx.lineWidth = h * 0.08; ctx.strokeStyle = opts.stroke; ctx.strokeText(text, w / 2, h / 2 + 4, w * 0.92); }
  ctx.fillStyle = opts.color || '#ffffff'; ctx.fillText(text, w / 2, h / 2 + 4, w * 0.92);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function textPlane(text: string, width: number, opts: Parameters<typeof textTexture>[1] = {}) {
  const tex = textTexture(text, opts), aspect = (opts.w ?? 512) / (opts.h ?? 192);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / aspect), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.renderOrder = 5; return m;
}
const mat = (color: string, emissive = 0, flat = false) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, emissive: emissive ? color : '#000000', emissiveIntensity: emissive, flatShading: flat });

type Built = { item: LpItem; group: THREE.Group; update: (age: number) => void; height: number; box?: [number, number, number, number] };

// Peg pyramid with balls taking seeded random-walk routes into labelled bins.
function buildBoard(item: LpItem, seed: number): Built {
  const g = new THREE.Group(), rows = Math.max(4, Math.min(16, item.rows ?? 12)), gap = 0.32;
  const peg = new THREE.CapsuleGeometry(0.035, 0.08, 3, 8), pegMat = mat('#f4f6f8');
  const pegPos: THREE.Vector3[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowArr: THREE.Vector3[] = [];
    for (let k = 0; k <= r + 2; k++) {
      const p = new THREE.Vector3((k - (r + 2) / 2) * gap, -r * gap * 0.9, 0);
      const m = new THREE.Mesh(peg, pegMat); m.position.copy(p); m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); rowArr.push(p);
    }
    pegPos.push(rowArr);
  }
  const binsN = rows + 1, binY = -rows * gap * 0.9 - 0.12;
  const labels = item.bins?.length ? item.bins : Array.from({ length: binsN }, (_, i) => { const d = Math.abs(i - rows / 2) / (rows / 2); return d > 0.95 ? '100x' : d > 0.7 ? '10x' : d > 0.45 ? '2x' : d > 0.2 ? '0.5x' : '0.2x'; });
  for (let i = 0; i < binsN; i++) {
    const d = Math.abs(i - rows / 2) / (rows / 2);
    const col = new THREE.Color('#f2c84b').lerp(new THREE.Color('#e0453a'), d);
    const b = new THREE.Mesh(new THREE.BoxGeometry(gap * 0.92, 0.2, 0.18), mat('#' + col.getHexString()));
    b.position.set((i - rows / 2) * gap, binY, 0); g.add(b);
    const t = textPlane(labels[i % labels.length], gap * 0.9, { color: '#3a2a10', w: 256, h: 128 }); t.position.set(b.position.x, binY, 0.1); g.add(t);
  }
  const r = rng(seed), count = Math.max(1, Math.min(60, item.balls ?? 1));
  const routes = Array.from({ length: count }, (_, n) => (n === 0 && item.route?.length ? item.route : Array.from({ length: rows }, () => (r() < 0.5 ? 0 : 1))));
  const ballGeo = new THREE.SphereGeometry(0.075, 16, 12), ballMat = mat('#e8413a', 0.15);
  const balls = routes.map(() => { const m = new THREE.Mesh(ballGeo, ballMat); m.castShadow = true; g.add(m); return m; });
  const top = new THREE.Vector3(0, gap * 0.9, 0.05);
  const step = 0.16;
  const update = (age: number) => {
    balls.forEach((ball, n) => {
      const t = (age - n * 0.18) / step;
      if (t < 0) { ball.visible = false; return; }
      ball.visible = true;
      let col = 0, x = top.x, y = top.y;
      const whole = Math.min(rows, Math.floor(t)), frac = Math.min(1, t - whole);
      for (let i = 0; i < whole; i++) col += routes[n][i];
      const at = (rowI: number, c: number) => new THREE.Vector3((c - rowI / 2) * gap, -rowI * gap * 0.9 + gap * 0.45, 0.05);
      if (whole >= rows) { const p = at(rows, col); x = p.x; y = binY + 0.05; }
      else { const a = whole === 0 ? top : at(whole, col), bTo = at(whole + 1, col + routes[n][whole]); x = a.x + (bTo.x - a.x) * frac; y = a.y + (bTo.y - a.y) * frac + Math.sin(frac * Math.PI) * 0.08; }
      ball.position.set(x, y, 0.05);
    });
  };
  return { item, group: g, update, height: rows * gap * 0.9 + 0.6, box: [-(rows + 3) * gap / 2, (rows + 3) * gap / 2, binY - 0.3, gap * 1.2] };
}

function buildBars(item: LpItem): Built {
  const g = new THREE.Group(), bars = (item.bars?.length ? item.bars : [{ label: 'A', value: 60 }, { label: 'B', value: 30 }]).slice(0, 6);
  const max = Math.max(...bars.map(b => b.value), 1), w = 0.7, H = 2.6;
  const parts = bars.map((b, i) => {
    const color = b.color || ['#f2c84b', '#e0453a', '#4bb3e0', '#7ed36a', '#b27ae0', '#f28c3b'][i % 6];
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1, w * 0.6), mat(color, 0.08)); m.castShadow = true;
    const x = (i - (bars.length - 1) / 2) * (w + 0.25); m.position.x = x; g.add(m);
    const val = textPlane(`${b.value}${item.suffix ?? '%'}`, w * 1.5, { color: '#ffffff', stroke: '#1d2b3a', w: 384, h: 128 }); g.add(val);
    const lab = textPlane(b.label, w * 1.4, { color: '#ffffff', stroke: '#1d2b3a', w: 384, h: 128 }); lab.position.set(x, -0.22, 0.3); g.add(lab);
    return { m, val, h: (b.value / max) * H, x };
  });
  const update = (age: number) => parts.forEach((p, i) => { const k = ease((age - i * 0.12) / 0.8), h = Math.max(0.01, p.h * k); p.m.scale.y = h; p.m.position.y = h / 2; p.val.position.set(p.x, h + 0.25, 0.3); (p.val.material as THREE.MeshBasicMaterial).opacity = k; });
  return { item, group: g, update, height: H + 0.8, box: [-bars.length * 0.5 - 0.3, bars.length * 0.5 + 0.3, -0.45, H + 0.5] };
}

function buildCounter(item: LpItem): Built {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); plane.renderOrder = 6; g.add(plane);
  let last = '';
  const update = (age: number) => {
    const k = ease(age / (item.over ?? 1.2)), v = (item.from ?? 0) + ((item.to ?? 100) - (item.from ?? 0)) * k;
    const txt = `${item.prefix ?? ''}${v.toLocaleString('en-US', { minimumFractionDigits: item.decimals ?? 0, maximumFractionDigits: item.decimals ?? 0 })}${item.suffix ?? ''}`;
    if (txt === last) return; last = txt;
    const ctx = c.getContext('2d')!; ctx.clearRect(0, 0, 1024, 256);
    ctx.font = '900 170px Arial Black, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 18; ctx.strokeStyle = '#5a3a00'; ctx.strokeText(txt, 512, 136, 980); ctx.fillStyle = item.color || '#ffe14d'; ctx.fillText(txt, 512, 136, 980);
    tex.needsUpdate = true;
  };
  return { item, group: g, update, height: 1, box: [-1.7, 1.7, -0.45, 0.45] };
}

function buildTag(item: LpItem): Built {
  const g = new THREE.Group();
  const tag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 0.18), mat('#f4f4f0')); tag.position.y = 0.95; g.add(tag);
  const t = textPlane(item.text || '$10', 1.4, { color: '#1d2b3a', w: 512, h: 256 }); t.position.set(0, 0.95, 0.1); g.add(t);
  const btn = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 0.25), mat('#2fbf4a', 0.5)); g.add(btn);
  const bt = textPlane('BET', 1.4, { color: '#ffffff', stroke: '#14551f', w: 512, h: 192 }); bt.position.set(0, 0, 0.14); g.add(bt);
  for (const side of [-1, 1]) { const tri = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 3), mat('#d9dde3')); tri.rotation.z = side * -Math.PI / 2; tri.position.set(side * 1.0, 0.95, 0); g.add(tri); }
  return { item, group: g, update: age => { const s = age < 0.3 ? 1 + Math.sin(age / 0.3 * Math.PI) * 0.08 : 1; btn.scale.set(s, s, s); }, height: 1.6, box: [-1.2, 1.2, -0.4, 1.4] };
}

function buildArrows(item: LpItem): Built {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), mat('#e8413a', 0.1)); g.add(ball);
  const arcs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(side * 0.25, 0.35, 0), new THREE.Vector3(side * 0.9, 0.9, 0), new THREE.Vector3(side * 1.3, 0.1, 0));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.05, 8), mat(side < 0 ? '#7ed36a' : '#1d2b3a', 0.2)); g.add(tube); arcs.push(tube);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 12), mat(side < 0 ? '#7ed36a' : '#1d2b3a', 0.2)); head.position.set(side * 1.32, 0.05, 0); head.rotation.z = Math.PI; g.add(head);
    const lab = textPlane(side < 0 ? (item.left ?? '50%') : (item.right ?? '50%'), 0.9, { color: side < 0 ? '#7ed36a' : '#1d2b3a', w: 384, h: 160 }); lab.position.set(side * 1.0, 1.05, 0.1); g.add(lab);
  }
  return { item, group: g, update: age => { const k = ease(age / 0.5); g.scale.setScalar(0.4 + 0.6 * back(age / 0.4)); arcs.forEach(a => ((a.material as THREE.MeshStandardMaterial).opacity = k)); }, height: 1.4, box: [-1.6, 1.6, -0.4, 1.3] };
}

function buildCoins(item: LpItem): Built {
  const g = new THREE.Group(), n = Math.max(1, Math.min(40, item.count ?? 10)), geo = new THREE.CylinderGeometry(0.28, 0.28, 0.07, 20), m = mat('#f2c84b', 0.1);
  const coins = Array.from({ length: n }, (_, i) => { const c = new THREE.Mesh(geo, m); c.castShadow = true; c.position.set((i % 2) * 0.03, i * 0.075, 0); g.add(c); return c; });
  return { item, group: g, update: age => coins.forEach((c, i) => { const k = ease((age - i * 0.04) / 0.25); c.visible = k > 0; c.position.y = i * 0.075 + (1 - k) * 1.5; }), height: n * 0.075 + 0.5, box: [-0.4, 0.4, -0.1, n * 0.075 + 0.2] };
}

function buildDice(item: LpItem): Built {
  const g = new THREE.Group(), values = (item.values?.length ? item.values : [6, 6]).slice(0, 4);
  const dice = values.map((v, i) => {
    const d = new THREE.Group(); d.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), mat('#f4f4f0')));
    const face = textPlane(String(v), 0.6, { color: '#e0453a', w: 256, h: 256 }); face.position.z = 0.36; d.add(face);
    d.position.x = (i - (values.length - 1) / 2) * 1.0; g.add(d); return d;
  });
  return { item, group: g, update: age => dice.forEach((d, i) => { const k = ease((age - i * 0.1) / 0.6); d.rotation.set((1 - k) * 6, (1 - k) * 4, 0); d.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k) * 0.8; }), height: 1, box: [-values.length * 0.5 - 0.1, values.length * 0.5 + 0.1, -0.45, 0.9] };
}

function buildLabel(item: LpItem, marquee = false): Built {
  const g = new THREE.Group();
  if (marquee) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 0.2), mat(item.color || '#e0453a', 0.25)); g.add(box);
    const bulbs: THREE.Mesh[] = [];
    for (let i = 0; i < 26; i++) { const t = i / 26, p = t < 0.3 ? [-1.25 + t / 0.3 * 2.5, 0.7] : t < 0.5 ? [1.25, 0.7 - (t - 0.3) / 0.2 * 1.4] : t < 0.8 ? [1.25 - (t - 0.5) / 0.3 * 2.5, -0.7] : [-1.25, -0.7 + (t - 0.8) / 0.2 * 1.4]; const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff6c0' })); b.position.set(p[0], p[1], 0.12); g.add(b); bulbs.push(b); }
    const t = textPlane(item.text || '1000x', 2.3, { color: '#ffffff', stroke: '#5a0a0a', w: 512, h: 256 }); t.position.z = 0.13; g.add(t);
    return { item, group: g, update: age => bulbs.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).color.set((Math.floor(age * 8) + i) % 2 ? '#fff6c0' : '#ffb000'))), height: 1.6, box: [-1.4, 1.4, -0.85, 0.85] };
  }
  const t = textPlane(item.text || '', 3.2, { color: item.color || '#ffffff', stroke: '#1d2b3a', w: 1024, h: 256 }); g.add(t);
  return { item, group: g, update: () => {}, height: 0.9, box: [-1.6, 1.6, -0.45, 0.45] };
}

// A faceted, slightly crunchy low-poly person, posed simply.
function buildPerson(item: LpItem): Built {
  const g = new THREE.Group(), skin = item.skin || '#d9a27a', shirt = item.shirt || '#f4f4f0';
  const flat = (c: string) => mat(c, 0, true);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.85, 6), flat(shirt)); torso.position.y = 1.25; g.add(torso);
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.3, 6), flat('#2a3040')); hips.position.y = 0.7; g.add(hips);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 1), flat(skin)); head.position.y = 1.9; head.scale.set(0.95, 1.12, 1); g.add(head);
  const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.235, 0), flat(item.hair || '#3a2a1a')); hair.position.set(0, 1.99, -0.03); hair.scale.set(1, 0.7, 1); g.add(hair);
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: '#1d1a24' })); eye.position.set(s * 0.08, 1.93, 0.2); g.add(eye); }
  const limb = (len: number, r: number, c: string) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 5), flat(c)); m.position.y = -len / 2; p.add(m); return p; };
  const arms = [-1, 1].map(s => { const a = limb(0.7, 0.08, shirt); a.position.set(s * 0.38, 1.6, 0); g.add(a); const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), flat(skin)); hand.position.y = -0.72; a.add(hand); return a; });
  const legs = [-1, 1].map(s => { const l = limb(0.75, 0.1, '#2a3040'); l.position.set(s * 0.13, 0.62, 0); g.add(l); return l; });
  let prop: THREE.Object3D | null = null;
  if (item.pose === 'cash') { prop = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.04), flat('#7ed36a')); arms[1].add(prop); prop.position.set(0, -0.78, 0.08); }
  if (item.pose === 'typing') { const desk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.7), flat('#5a4a3a')); desk.position.set(0, 1.0, 0.55); g.add(desk); const lap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.4), flat('#9aa0a8')); lap.position.set(0, 1.06, 0.5); g.add(lap); const screen = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.38, 0.03), mat('#4bb3e0', 0.6)); screen.position.set(0, 1.26, 0.72); screen.rotation.x = -0.25; g.add(screen); }
  const update = (age: number) => {
    const p = item.pose || 'stand';
    arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.set(0, 0, s * 0.12); });
    if (p === 'cheer') arms.forEach((a, i) => a.rotation.set(0, 0, (i ? 1 : -1) * (2.6 + Math.sin(age * 10) * 0.15)));
    if (p === 'typing') arms.forEach((a, i) => a.rotation.set(-1.1 + Math.sin(age * 18 + i * 2) * 0.08, 0, (i ? 1 : -1) * 0.1));
    if (p === 'cash') { arms[1].rotation.set(-1.2, 0, 0.2); arms[0].rotation.set(0, 0, -0.15); }
    if (p === 'slump') { torso.rotation.x = 0.3; head.position.z = 0.15; head.position.y = 1.82; arms.forEach(a => a.rotation.set(0.2, 0, 0)); }
    if (p === 'shrug') arms.forEach((a, i) => a.rotation.set(0, 0, (i ? 1 : -1) * (0.9 + Math.sin(age * 4) * 0.05)));
    if (p === 'point') arms[1].rotation.set(-1.4, 0, 0.3);
    if (p === 'laugh') { head.rotation.x = -0.25 + Math.sin(age * 14) * 0.08; }
    legs.forEach(l => l.rotation.set(0, 0, 0));
    g.position.y = Math.sin(age * 1.7) * 0.01;
  };
  return { item, group: g, update, height: 2.2, box: [-0.7, 0.7, 0, 2.2] };
}

function buildItem(item: LpItem, seed: number): Built {
  switch (item.type) {
    case 'board': return buildBoard(item, seed);
    case 'bars': return buildBars(item);
    case 'counter': return buildCounter(item);
    case 'tag': return buildTag(item);
    case 'arrows': return buildArrows(item);
    case 'coins': return buildCoins(item);
    case 'dice': return buildDice(item);
    case 'marquee': return buildLabel(item, true);
    case 'person': return buildPerson(item);
    default: return buildLabel(item);
  }
}

const SLOT: Record<string, [number, number]> = { center: [0, 0], left: [-1.15, 0], right: [1.15, 0], top: [0, 2.4], bottom: [0, -2.2] };

export class LowPolyEngine {
  private scene3 = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 9 / 16, 0.1, 200);
  private personCam = new THREE.PerspectiveCamera(30, 9 / 8, 0.1, 100);
  private personScene = new THREE.Scene();
  private data: LpScene = { kit: 'lowpoly', style: 'lowpoly', shots: [] };
  private offsets: number[] = [];
  private active = -1;
  private built: Built[] = [];
  private person: Built | null = null;
  private width = LP_SIZE.width; private height = LP_SIZE.height;
  constructor(private renderer: THREE.WebGLRenderer) {
    for (const s of [this.scene3, this.personScene]) {
      s.add(new THREE.HemisphereLight('#ffffff', '#3a6a6a', 1.6));
      const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(3, 6, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); s.add(key);
    }
  }
  setSize(w: number, h: number) { this.width = w; this.height = h; this.renderer.setSize(w, h, false); }
  setScene(scene: LpScene) { this.data = scene; this.offsets = []; let t = 0; for (const s of scene.shots) { this.offsets.push(t); t += s.duration; } this.active = -1; }
  private load(index: number) {
    const clear = (s: THREE.Scene) => { for (const o of [...s.children]) if (!(o as THREE.Light).isLight) { s.remove(o); o.traverse(x => { const m = x as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mm = m.material as THREE.Material & { map?: THREE.Texture }; if (mm) { mm.map?.dispose(); mm.dispose(); } }); } };
    clear(this.scene3); clear(this.personScene);
    const shot = this.data.shots[index], bg = shot.lp.bg || '#3f9c9a';
    this.scene3.background = new THREE.Color(bg); this.personScene.background = new THREE.Color(shot.lp.layout === 'split' ? '#1d2230' : bg);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.18 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -4.5; floor.receiveShadow = true; this.scene3.add(floor);
    this.built = shot.lp.items.filter(it => it.type !== 'person').map((it, i) => { const b = buildItem(it, index * 31 + i * 7 + 1); const [x, y] = SLOT[it.slot || 'center'] || SLOT.center; b.group.position.set(x, y, 0); this.scene3.add(b.group); return b; });
    const personItem = shot.lp.person || shot.lp.items.find(it => it.type === 'person');
    this.person = null;
    if (personItem) {
      const b = buildPerson(personItem);
      if (shot.lp.layout === 'split') { this.personScene.add(b.group); const pf = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), mat('#cfd3d8')); pf.rotation.x = -Math.PI / 2; pf.receiveShadow = true; this.personScene.add(pf); }
      else { const [x, y] = SLOT[personItem.slot || 'right']; b.group.position.set(x, y - 1.1, 0.5); this.scene3.add(b.group); this.built.push(b); }
      this.person = b;
    }
  }
  renderFrame(time: number) {
    let index = this.data.shots.length - 1;
    for (let i = 0; i < this.data.shots.length; i++) if (time < this.offsets[i] + this.data.shots[i].duration) { index = i; break; }
    if (index < 0) return;
    if (index !== this.active) { this.load(index); this.active = index; }
    const shot = this.data.shots[index], local = Math.max(0, time - this.offsets[index]), k = ease(local / Math.max(0.5, shot.duration));
    // Items pop in on their words and keep animating.
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const b of this.built) {
      const age = local - b.item.at;
      b.group.visible = age >= 0;
      if (age >= 0) { const s = b.item.type === 'person' ? 1 : back(age / 0.35); b.group.scale.setScalar(Math.max(0.001, s)); b.update(age); }
      const [bx0, bx1, by0, by1] = b.box || [-1, 1, -1, 1], p = b.group.position;
      x0 = Math.min(x0, p.x + bx0); x1 = Math.max(x1, p.x + bx1); y0 = Math.min(y0, p.y + by0); y1 = Math.max(y1, p.y + by1);
    }
    if (!Number.isFinite(x0)) { x0 = -1.5; x1 = 1.5; y0 = -1.5; y1 = 1.5; }
    if (this.person && shot.lp.layout === 'split') this.person.update(Math.max(0, local - (this.person.item.at || 0)));
    // Camera: frame everything that appears in this shot, then one calm move.
    const split = shot.lp.layout === 'split', W0 = this.width, H0 = this.height;
    const aspect = split ? W0 / (H0 / 2) : W0 / H0, tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const fit = Math.max((y1 - y0) / (2 * tanV), (x1 - x0) / (2 * tanV * aspect), 2.5) * 1.18;
    const move = shot.lp.camera || 'push';
    const center = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0);
    let dist = fit, yaw = 0, rise = 0.6;
    if (move === 'push') dist = fit * (1.12 - 0.16 * k);
    else if (move === 'pull') dist = fit * (0.92 + 0.2 * k);
    else if (move === 'orbit') { yaw = -0.35 + 0.7 * k; }
    else if (move === 'rise') rise = -0.8 + 2.2 * k;
    else dist = fit * (1.02 - 0.03 * k);
    this.camera.position.set(center.x + Math.sin(yaw) * dist, center.y + rise, center.z + Math.cos(yaw) * dist);
    this.camera.lookAt(center);
    const r = this.renderer, W = this.width, H = this.height;
    r.setScissorTest(true);
    if (split) {
      this.camera.aspect = W / (H / 2); this.camera.updateProjectionMatrix();
      r.setViewport(0, H / 2, W, H / 2); r.setScissor(0, H / 2, W, H / 2); r.render(this.scene3, this.camera);
      this.personCam.aspect = W / (H / 2); this.personCam.updateProjectionMatrix();
      const pd = 3.4 - 0.4 * k; this.personCam.position.set(0.9, 1.75, pd); this.personCam.lookAt(0, 1.45, 0);
      r.setViewport(0, 0, W, H / 2); r.setScissor(0, 0, W, H / 2); r.render(this.personScene, this.personCam);
    } else {
      this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
      r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.render(this.scene3, this.camera);
    }
    r.setScissorTest(false);
  }
}
