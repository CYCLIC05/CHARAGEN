// Flat explainer 3 sets and props: real little sets with lots of dressing, toon-friendly chunky shapes,
// and "practical" lights (lamps, windows, fire, candles) that glow and cast light at night or by candle.
// The layouts live in styles/flat-explainer-3/kits.json; this file only builds geometry.
import * as THREE from 'three';
import { paint, textPlane, rng } from './textures';
import type { PropSpec, WorldSpec } from './props';

const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
  const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; return m;
};
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, ry);
const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
const ball = (r: number, m: THREE.Material, x = 0, y = 0, z = 0, sy = 1) => { const b = mesh(new THREE.SphereGeometry(r, 20, 14), m, x, y, z); b.scale.y = sy; return b; };
const plain = (c: string) => paint('plain', c);
const wood = (c = '#8a5a34') => paint('wood', c);

// A material that glows more as the light gets darker. The engine scales it by the mood's "practical" level.
const glowCache = new Map<string, THREE.MeshStandardMaterial>();
export function practicalGlow(color: string, day = 0.15, night = 1.6) {
  const key = `${color}:${day}:${night}`;
  let m = glowCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: day, roughness: 0.9 }); m.userData.glow = { day, night }; glowCache.set(key, m); }
  return m;
}
// Interior window glass shows the sky; the engine recolours it for the mood.
const skyGlass = () => { const m = new THREE.MeshStandardMaterial({ color: '#9fd0ff', emissive: '#9fd0ff', emissiveIntensity: 0.7, roughness: 1 }); m.userData.sky = true; return m; };
// Marks a light source: the engine places real point lights at the nearest few.
function practical(obj: THREE.Object3D, color: string, intensity: number, distance: number, offset: number[] = [0, 0, 0]) {
  const marker = new THREE.Object3D(); marker.position.set(offset[0], offset[1], offset[2]);
  marker.userData.practical = { color, intensity, distance };
  obj.add(marker);
}

const HOUSE = ['#5f9ea0', '#d9a62e', '#b8574a', '#e8dcc0', '#8fae7a', '#9a86b8', '#d98a5f', '#7fa3c9'];
const TRIM = '#f4ecd8';

function gableRoof(w: number, d: number, h: number, m: THREE.Material) {
  const hw = w / 2 + 0.35, hd = d / 2 + 0.35;
  const shape = new THREE.Shape(); shape.moveTo(-hw, 0); shape.lineTo(0, h); shape.lineTo(hw, 0); shape.lineTo(-hw, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: hd * 2, bevelEnabled: false }); g.translate(0, 0, -hd);
  return mesh(g, m);
}

function windowUnit(g: THREE.Group, x: number, y: number, z: number, w: number, h: number, lit: boolean, shutter?: string) {
  g.add(box(w + 0.18, h + 0.18, 0.1, plain(TRIM), x, y, z));
  g.add(box(w, h, 0.12, lit ? practicalGlow('#ffc766', 0.05, 1.5) : practicalGlow('#6f8fc0', 0.25, 0.25), x, y, z + 0.01));
  g.add(box(0.05, h, 0.15, plain(TRIM), x, y, z + 0.02));
  g.add(box(w, 0.05, 0.15, plain(TRIM), x, y, z + 0.02));
  g.add(box(w + 0.3, 0.07, 0.2, plain(TRIM), x, y - h / 2 - 0.1, z + 0.05));
  if (shutter) for (const side of [-1, 1]) g.add(box(w * 0.42, h + 0.1, 0.06, wood(shutter), x + side * (w / 2 + w * 0.26), y, z + 0.03));
}

function porchHouse(g: THREE.Group, seed: number) {
  const r = rng(seed * 97 + 13);
  const wall = HOUSE[Math.floor(r() * HOUSE.length)], roof = ['#3b3f5c', '#5a3a3a', '#2f4a4a', '#4a3a5a'][Math.floor(r() * 4)];
  const shutter = ['#2f4f6f', '#6f2f2f', '#2f5f3f', '#3f3f3f'][Math.floor(r() * 4)];
  const w = 4.2, d = 3.6, h = 4.4;
  g.add(box(w, h, d, paint('wood', wall, 3, 6), 0, h / 2 + 0.3, 0));
  g.add(box(w + 0.2, 0.3, d + 0.2, paint('stone', '#8f8a80', 3, 1), 0, 0.15, 0));
  const roofMesh = gableRoof(w, d, 1.9, paint('roof', roof, 2, 2)); roofMesh.position.y = h + 0.3; g.add(roofMesh);
  g.add(box(0.55, 1.6, 0.55, paint('brick', '#9a4a3a'), 1.2, h + 1.4, -0.4));
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add(box(0.14, h, 0.14, plain(TRIM), x * w / 2, h / 2 + 0.3, z * d / 2));
  g.add(box(w + 0.1, 0.12, d + 0.1, plain(TRIM), 0, 2.5, 0));
  // Front: door, windows up and down, gable window.
  const front = d / 2 + 0.02;
  g.add(box(0.95, 1.9, 0.1, wood('#5a3420'), -1.1, 1.25, front));
  g.add(box(1.15, 2.05, 0.08, plain(TRIM), -1.1, 1.3, front - 0.02));
  g.add(ball(0.05, plain('#d8b04a'), -0.75, 1.2, front + 0.08));
  windowUnit(g, -1.1, 2.0, front + 0.06, 0.5, 0.35, r() > 0.3);
  windowUnit(g, 0.95, 1.45, front, 1.0, 1.0, r() > 0.25, shutter);
  windowUnit(g, -1.0, 3.45, front, 0.8, 0.85, r() > 0.45, shutter);
  windowUnit(g, 1.0, 3.45, front, 0.8, 0.85, r() > 0.55, shutter);
  const gable = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), practicalGlow('#ffc766', 0.05, r() > 0.5 ? 1.3 : 0.2)); gable.position.set(0, h + 0.95, front - 0.0); g.add(gable);
  // Porch: deck, steps, posts, railing, roof.
  const deck = wood('#9a7048');
  g.add(box(w + 0.3, 0.3, 1.6, deck, 0, 0.45, front + 0.8));
  for (let i = 0; i < 2; i++) g.add(box(1.2, 0.15, 0.35, deck, -1.1, 0.08 + i * 0.15, front + 1.75 + (1 - i) * 0.3));
  for (const x of [-w / 2 - 0.05, -0.4, w / 2 + 0.05]) g.add(box(0.14, 2.0, 0.14, plain(TRIM), x, 1.6, front + 1.5));
  for (const [x0, x1] of [[-w / 2, -1.75], [-0.4, w / 2]]) {
    const len = x1 - x0, cx = (x0 + x1) / 2;
    g.add(box(len, 0.08, 0.1, plain(TRIM), cx, 1.35, front + 1.5));
    for (let k = 0; k <= Math.floor(len / 0.22); k++) g.add(box(0.05, 0.7, 0.05, plain(TRIM), x0 + k * 0.22, 0.95, front + 1.5));
  }
  const porchRoof = box(w + 0.6, 0.12, 1.9, paint('roof', roof, 2, 1), 0, 2.66, front + 0.85); porchRoof.rotation.x = 0.1; g.add(porchRoof);
  // A porch light by the door.
  const lamp = new THREE.Group(); lamp.position.set(-0.35, 2.15, front + 0.12);
  lamp.add(box(0.16, 0.24, 0.16, practicalGlow('#ffcf7a', 0.2, 2.0)));
  practical(lamp, '#ffb35a', 6, 5, [0, 0, 0.4]);
  g.add(lamp);
  // Side windows.
  for (const side of [-1, 1]) {
    const sideG = new THREE.Group(); sideG.position.set(side * (w / 2 + 0.02), 0, 0); sideG.rotation.y = side * Math.PI / 2;
    windowUnit(sideG, 0, 1.5, 0, 0.7, 0.8, r() > 0.6); windowUnit(sideG, 0, 3.45, 0, 0.7, 0.8, false);
    g.add(sideG);
  }
}

function frameArt(seed: number) {
  const r = rng(seed * 31 + 7);
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const sky = ['#9fc4e8', '#f3b27a', '#c9a0dc', '#8fd0c0'][Math.floor(r() * 4)];
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 128, 160);
  ctx.fillStyle = ['#5a9a4a', '#4a7a9a', '#9a6a4a'][Math.floor(r() * 3)];
  ctx.beginPath(); ctx.moveTo(0, 110); ctx.quadraticCurveTo(40, 60 + r() * 30, 80, 100); ctx.quadraticCurveTo(110, 80, 128, 95); ctx.lineTo(128, 160); ctx.lineTo(0, 160); ctx.fill();
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(30 + r() * 70, 35, 12, 0, Math.PI * 2); ctx.fill();
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
}

// A readable story object face: big text on a coloured card.
function card(text: string, w: number, h: number, bg: string, ink = '#1d1a24', font = 'Arial Black, Arial, sans-serif') {
  const t = textPlane(text || ' ', w, h, bg, ink, font); t.castShadow = true; return t;
}

export function buildKit3Prop(g: THREE.Group, p: PropSpec, seed: number) {
  const c = p.color;
  const r = rng(seed + 3);
  switch (p.type) {
    // ----- Street -----
    case 'porch-house': porchHouse(g, (p as { seed?: number }).seed ?? seed); break;
    case 'street-lamp': {
      const iron = plain('#2b2a33');
      g.add(cyl(0.18, 0.24, 0.3, iron, 0, 0.15, 0, 10));
      g.add(cyl(0.06, 0.08, 3.0, iron, 0, 1.6, 0, 10));
      const head = new THREE.Group(); head.position.y = 3.25;
      head.add(box(0.42, 0.5, 0.42, practicalGlow('#ffd27a', 0.15, 2.2)));
      head.add(mesh(new THREE.ConeGeometry(0.4, 0.3, 4), iron, 0, 0.38, 0, Math.PI / 4));
      head.add(box(0.5, 0.06, 0.5, iron, 0, -0.27, 0));
      practical(head, '#ffb860', 14, 9);
      g.add(head);
      break;
    }
    case 'picket-fence': {
      const m = plain(c || TRIM);
      for (let i = 0; i < 15; i++) { const x = -1.75 + i * 0.25; g.add(box(0.12, 0.8, 0.05, m, x, 0.4, 0)); g.add(mesh(new THREE.ConeGeometry(0.085, 0.14, 4), m, x, 0.87, 0, Math.PI / 4)); }
      for (const y of [0.25, 0.6]) g.add(box(3.7, 0.07, 0.04, m, 0, y, -0.04));
      break;
    }
    case 'round-tree': {
      const leaf = c || ['#3f8a4a', '#4f9a52', '#2f7a4e'][Math.floor(r() * 3)];
      g.add(cyl(0.18, 0.28, 2.2, paint('bark', '#6a4a30', 1, 2), 0, 1.1, 0, 10));
      g.add(ball(1.3, paint('foliage', leaf, 2, 2), 0, 3.2, 0, 0.9));
      g.add(ball(0.9, paint('foliage', leaf, 2, 2), -0.8, 2.6, 0.2));
      g.add(ball(0.85, paint('foliage', leaf, 2, 2), 0.8, 2.8, -0.1));
      break;
    }
    case 'post': { const h = p.height || 2; g.add(cyl(0.06, 0.08, h, wood('#5a3420'), 0, h / 2, 0, 10)); g.add(box(0.3, 0.06, 0.3, wood('#4a2a1a'), 0, h, 0)); break; }
    case 'mailbox':
      g.add(box(0.08, 1.0, 0.08, wood('#6a4a30'), 0, 0.5, 0));
      g.add(box(0.3, 0.28, 0.5, plain(c || '#3a5a8a'), 0, 1.12, 0));
      g.add(box(0.03, 0.18, 0.06, plain('#c8423b'), 0.17, 1.25, 0.12));
      break;
    case 'hedge': g.add(box(1.6, 0.9, 0.9, paint('foliage', c || '#3f7a42', 2, 1), 0, 0.45, 0)); break;
    // ----- Rooms -----
    case 'bed3': {
      const frame = wood('#6a3a22');
      g.add(box(1.5, 0.35, 2.2, frame, 0, 0.3, 0));
      g.add(box(1.4, 0.22, 2.05, plain('#f4efe2'), 0, 0.58, 0));
      g.add(box(1.46, 0.16, 1.4, paint('plaster', c || '#d9534f', 2, 2), 0, 0.72, 0.32));
      g.add(box(1.0, 0.18, 0.42, plain('#fbf8f0'), 0, 0.78, -0.75));
      g.add(box(1.6, 1.25, 0.12, frame, 0, 0.75, -1.08));
      g.add(box(1.6, 0.7, 0.1, frame, 0, 0.5, 1.08));
      for (const x of [-0.75, 0.75]) g.add(ball(0.08, frame, x, 1.42, -1.08));
      break;
    }
    case 'nightstand':
      g.add(box(0.6, 0.6, 0.5, wood('#7a4a2a'), 0, 0.3, 0));
      g.add(box(0.5, 0.18, 0.02, wood('#5a3420'), 0, 0.42, 0.26));
      g.add(ball(0.03, plain('#d8b04a'), 0, 0.42, 0.28));
      break;
    case 'table-lamp': {
      g.add(cyl(0.08, 0.1, 0.05, plain('#3a3a44'), 0, 0.03, 0));
      g.add(cyl(0.025, 0.025, 0.3, plain('#d8b04a'), 0, 0.18, 0, 8));
      const shade = cyl(0.12, 0.2, 0.22, practicalGlow('#ffe1a0', 0.25, 1.4), 0, 0.42, 0); g.add(shade);
      practical(g, '#ffbf70', 5, 5, [0, 0.42, 0]);
      break;
    }
    case 'window3': {
      const w = 1.4, h = 1.5;
      g.add(box(w + 0.2, h + 0.2, 0.08, plain(TRIM)));
      g.add(box(w, h, 0.05, skyGlass(), 0, 0, 0.02));
      g.add(box(0.06, h, 0.1, plain(TRIM), 0, 0, 0.05)); g.add(box(w, 0.06, 0.1, plain(TRIM), 0, 0, 0.05));
      g.add(box(w + 0.4, 0.08, 0.22, plain(TRIM), 0, -h / 2 - 0.12, 0.08));
      if (p.text === 'blinds') { for (let i = 0; i < 12; i++) g.add(box(w, 0.035, 0.03, plain(c || '#d9c27a'), 0, h / 2 - 0.06 - i * 0.075, 0.1)); }
      else {
        const cm = paint('plaster', c || '#c94f4f', 1, 2);
        for (const side of [-1, 1]) { const curtain = box(0.42, h + 0.4, 0.06, cm, side * (w / 2 + 0.1), -0.05, 0.12); g.add(curtain); }
        g.add(cyl(0.025, 0.025, w + 1.0, plain('#5a3420'), 0, h / 2 + 0.2, 0.14, 8)).rotation.z = Math.PI / 2;
      }
      practical(g, '#9fb0ff', 2.5, 4, [0, 0, 0.6]);
      break;
    }
    case 'wardrobe':
      g.add(box(1.3, 2.2, 0.66, wood(c || '#7a4a2a'), 0, 1.1, 0));
      g.add(box(1.4, 0.1, 0.72, wood('#5a3420'), 0, 2.25, 0));
      for (const x of [-0.32, 0.32]) { g.add(box(0.58, 1.9, 0.03, wood('#8a5a34'), x, 1.1, 0.34)); g.add(ball(0.035, plain('#d8b04a'), x * 0.2, 1.1, 0.37)); }
      break;
    case 'round-rug': { const rug = cyl(1.6, 1.6, 0.025, paint('carpet', c || '#7a9a4a', 2, 2), 0, 0.013, 0, 40); rug.scale.z = 0.7; g.add(rug); const ring = cyl(1.25, 1.25, 0.03, paint('carpet', '#f0d9a0', 2, 2), 0, 0.015, 0, 40); ring.scale.z = 0.7; g.add(ring); const inner = cyl(0.95, 0.95, 0.035, paint('carpet', c || '#7a9a4a', 2, 2), 0, 0.018, 0, 40); inner.scale.z = 0.7; g.add(inner); break; }
    case 'rocking-chair': {
      const m = wood(c || '#8a5a34');
      g.add(box(0.6, 0.06, 0.55, m, 0, 0.48, 0));
      g.add(box(0.6, 0.65, 0.05, m, 0, 0.85, -0.27));
      for (const x of [-0.27, 0.27]) {
        g.add(box(0.05, 0.45, 0.05, m, x, 0.25, 0.22)); g.add(box(0.05, 0.45, 0.05, m, x, 0.25, -0.22));
        const rocker = mesh(new THREE.TorusGeometry(0.8, 0.025, 6, 20, 0.75), m, x, 0.82, 0); rocker.rotation.set(0, Math.PI / 2, Math.PI + 1.2); g.add(rocker);
        g.add(box(0.05, 0.05, 0.5, m, x, 0.68, 0));
      }
      break;
    }
    case 'frame': {
      g.add(box(0.7, 0.85, 0.05, wood('#c9a24a')));
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.7), frameArt((p as { seed?: number }).seed ?? seed)); art.position.z = 0.03; g.add(art);
      break;
    }
    case 'wall-shelf': {
      g.add(box(1.2, 0.05, 0.25, wood('#7a4a2a')));
      for (let i = 0; i < 5; i++) { const x = -0.45 + i * 0.22; if (r() > 0.4) g.add(cyl(0.06, 0.06, 0.16 + r() * 0.1, plain(['#7fb2b0', '#e8c27a', '#c77f6a', '#9fb77c'][i % 4]), x, 0.12, 0, 12)); else g.add(box(0.07, 0.22, 0.16, plain(['#c0392b', '#2980b9', '#e6b422'][i % 3]), x, 0.14, 0)); }
      break;
    }
    case 'plant':
      g.add(cyl(0.22, 0.17, 0.36, plain('#c86a3a'), 0, 0.18, 0, 14));
      for (let i = 0; i < 6; i++) { const leaf = ball(0.22, paint('foliage', '#4f9a4a'), Math.cos(i) * 0.15, 0.6 + (i % 3) * 0.18, Math.sin(i) * 0.15, 1.4); leaf.rotation.z = Math.cos(i * 2) * 0.5; g.add(leaf); }
      break;
    case 'door3':
      g.add(box(1.1, 2.25, 0.08, plain(TRIM), 0, 1.12, -0.02));
      g.add(box(0.92, 2.1, 0.08, wood(c || '#6a3a22'), 0, 1.05, 0.03));
      for (const y of [0.55, 1.5]) g.add(box(0.7, 0.62, 0.02, wood('#7a4a2a'), 0, y, 0.08));
      g.add(ball(0.045, plain('#d8b04a'), 0.34, 1.05, 0.1));
      break;
    case 'fireplace3': {
      g.add(box(2.0, 1.45, 0.62, paint('brick', c || '#9a4a3a', 2, 2), 0, 0.72, 0));
      g.add(box(2.3, 0.14, 0.78, wood('#5a3420'), 0, 1.5, 0.04));
      g.add(box(1.0, 0.85, 0.1, plain('#1d1418'), 0, 0.5, 0.27));
      const fire = new THREE.Group(); fire.position.set(0, 0.15, 0.3);
      fire.add(mesh(new THREE.ConeGeometry(0.22, 0.5, 7), practicalGlow('#ff7a2a', 1.6, 2.6), -0.1, 0.25, 0));
      fire.add(mesh(new THREE.ConeGeometry(0.16, 0.38, 7), practicalGlow('#ffd25c', 1.6, 2.6), 0.12, 0.19, 0.04));
      fire.add(box(0.6, 0.08, 0.15, wood('#4a2a1a'), 0, 0.02, 0));
      practical(fire, '#ff8a3a', 9, 6, [0, 0.4, 0.4]);
      g.add(fire);
      g.add(box(1.7, 1.2, 0.3, paint('plaster', '#e8dcc0', 1, 1), 0, 2.15, -0.15));
      break;
    }
    case 'armchair': {
      const m = paint('plaster', c || '#6a8f3a', 1, 1);
      g.add(box(0.95, 0.45, 0.85, m, 0, 0.32, 0));
      g.add(box(0.95, 0.75, 0.22, m, 0, 0.8, -0.34));
      for (const x of [-0.44, 0.44]) g.add(box(0.2, 0.32, 0.85, m, x, 0.65, 0));
      g.add(box(0.7, 0.12, 0.6, paint('plaster', '#f0e0b0', 1, 1), 0, 0.6, 0.06));
      break;
    }
    case 'plate-dresser': {
      const m = wood(c || '#7a4a2a');
      g.add(box(1.3, 0.9, 0.55, m, 0, 0.45, 0));
      g.add(box(1.3, 1.15, 0.28, m, 0, 1.5, -0.13));
      g.add(box(1.4, 0.08, 0.36, m, 0, 2.1, -0.12));
      for (const y of [1.2, 1.65]) { g.add(box(1.2, 0.04, 0.24, wood('#5a3420'), 0, y - 0.18, 0)); for (let i = 0; i < 4; i++) { const plate = cyl(0.14, 0.14, 0.02, plain(['#f4efe2', '#7fb2d0', '#f4efe2', '#e8a0a0'][i]), -0.45 + i * 0.3, y, 0.04, 20); plate.rotation.x = Math.PI / 2 - 0.2; g.add(plate); } }
      for (const x of [-0.32, 0.32]) g.add(box(0.56, 0.7, 0.03, wood('#8a5a34'), x, 0.45, 0.28));
      break;
    }
    case 'grandfather-clock': {
      const m = wood(c || '#6a3a22');
      g.add(box(0.55, 2.0, 0.42, m, 0, 1.0, 0));
      g.add(box(0.62, 0.15, 0.48, m, 0, 2.05, 0));
      const face = cyl(0.2, 0.2, 0.03, plain('#f7efd9'), 0, 1.7, 0.22, 24); face.rotation.x = Math.PI / 2; g.add(face);
      g.add(box(0.02, 0.14, 0.02, plain('#1d1a24'), 0, 1.75, 0.24)); g.add(box(0.1, 0.02, 0.02, plain('#1d1a24'), 0.04, 1.7, 0.24));
      g.add(box(0.3, 0.9, 0.02, plain('#3a2418'), 0, 0.85, 0.22));
      const pend = cyl(0.08, 0.08, 0.02, plain('#d8b04a'), 0, 0.55, 0.24, 16); pend.rotation.x = Math.PI / 2; g.add(pend);
      break;
    }
    case 'round-table': {
      g.add(cyl(0.62, 0.68, 0.36, paint('plaster', c || '#c94f4f', 2, 1), 0, 0.68, 0, 28));
      g.add(cyl(0.6, 0.6, 0.02, paint('plaster', '#f4ecd8', 2, 2), 0, 0.865, 0, 28));
      g.add(cyl(0.05, 0.08, 0.8, wood('#5a3420'), 0, 0.4, 0, 10));
      g.add(cyl(0.3, 0.3, 0.04, wood('#5a3420'), 0, 0.02, 0, 16));
      break;
    }
    case 'candle': {
      g.add(cyl(0.09, 0.11, 0.03, plain('#d8b04a'), 0, 0.015, 0, 14));
      g.add(cyl(0.04, 0.04, 0.22, plain('#fbf3dc'), 0, 0.14, 0, 12));
      const flame = ball(0.035, practicalGlow('#ffcf5a', 1.6, 3.0), 0, 0.29, 0, 1.6); g.add(flame);
      practical(g, '#ffae50', 3.5, 4, [0, 0.35, 0]);
      break;
    }
    case 'office-desk': {
      const m = wood(c || '#6a4a2a');
      g.add(box(2.0, 0.08, 0.95, m, 0, 0.82, 0));
      for (const x of [-0.7, 0.7]) g.add(box(0.55, 0.78, 0.9, m, x, 0.39, 0));
      for (const x of [-0.7, 0.7]) for (const y of [0.25, 0.55]) g.add(box(0.45, 0.22, 0.02, wood('#8a5a34'), x, y, 0.46));
      g.add(box(0.85, 0.6, 0.04, m, 0, 0.45, -0.4));
      g.add(box(0.8, 0.02, 0.5, paint('plaster', '#3a6a4a', 1, 1), 0.1, 0.87, 0.05));
      break;
    }
    case 'office-chair': {
      const m = paint('plaster', c || '#7a2f2f', 1, 1);
      g.add(box(0.55, 0.12, 0.5, m, 0, 0.5, 0)); g.add(box(0.55, 0.6, 0.1, m, 0, 0.88, -0.22));
      g.add(cyl(0.03, 0.03, 0.4, plain('#3a3a44'), 0, 0.25, 0, 8)); g.add(cyl(0.25, 0.25, 0.04, plain('#3a3a44'), 0, 0.04, 0, 5));
      break;
    }
    case 'desk-lamp': {
      g.add(cyl(0.1, 0.12, 0.04, plain('#2f5f3f'), 0, 0.02, 0));
      g.add(cyl(0.02, 0.02, 0.35, plain('#d8b04a'), 0, 0.2, 0, 8));
      const shade = mesh(new THREE.CylinderGeometry(0.06, 0.16, 0.12, 16, 1, true), practicalGlow('#3f8f5a', 0.4, 0.9), 0.05, 0.38, 0.05); shade.rotation.z = 0.3; g.add(shade);
      g.add(ball(0.05, practicalGlow('#fff0c0', 0.6, 2.4), 0.05, 0.34, 0.05));
      practical(g, '#ffd890', 4.5, 4, [0.05, 0.3, 0.2]);
      break;
    }
    case 'phone': g.add(box(0.26, 0.1, 0.2, plain(c || '#1d1a24'), 0, 0.05, 0)); g.add(box(0.3, 0.06, 0.08, plain(c || '#1d1a24'), 0, 0.14, 0)); break;
    case 'paper-stack': for (let i = 0; i < 6; i++) g.add(box(0.32, 0.018, 0.42, plain(i % 2 ? '#f7efd9' : '#efe6cc'), (r() - 0.5) * 0.04, 0.01 + i * 0.02, (r() - 0.5) * 0.04, (r() - 0.5) * 0.15)); break;
    case 'filing-cabinet': {
      g.add(box(0.65, 1.35, 0.6, plain(c || '#7d8590'), 0, 0.68, 0));
      for (let i = 0; i < 3; i++) { g.add(box(0.55, 0.36, 0.02, plain('#8d959f'), 0, 0.27 + i * 0.42, 0.31)); g.add(box(0.16, 0.04, 0.03, plain('#c9ced6'), 0, 0.36 + i * 0.42, 0.33)); }
      break;
    }
    case 'wall-clock': {
      const rim = cyl(0.32, 0.32, 0.06, wood('#5a3420'), 0, 0, 0, 28); rim.rotation.x = Math.PI / 2; g.add(rim);
      const face = cyl(0.27, 0.27, 0.07, plain('#f7efd9'), 0, 0, 0.01, 28); face.rotation.x = Math.PI / 2; g.add(face);
      g.add(box(0.025, 0.2, 0.02, plain('#1d1a24'), 0, 0.08, 0.05)); g.add(box(0.15, 0.025, 0.02, plain('#1d1a24'), 0.06, 0, 0.05));
      break;
    }
    case 'coat-stand': {
      const m = wood('#5a3420');
      g.add(cyl(0.03, 0.04, 1.8, m, 0, 0.9, 0, 8)); g.add(cyl(0.25, 0.25, 0.04, m, 0, 0.02, 0, 6));
      g.add(ball(0.28, plain('#7a4a2a'), 0.12, 1.45, 0, 1.6));
      g.add(cyl(0.2, 0.2, 0.12, plain('#2b2a33'), -0.05, 1.82, 0, 16));
      break;
    }
    // ----- School and kitchen (Roblox story shorts) -----
    case 'locker-row': {
      const n = p.count || 6, w = 0.52, col = c || '#3a6fd8';
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * w;
        g.add(box(w - 0.03, 1.95, 0.5, plain(col), x, 0.98, 0));
        for (let k = 0; k < 4; k++) g.add(box(w * 0.55, 0.03, 0.02, plain('#1d2a4a'), x, 1.7 - k * 0.07, 0.26));
        g.add(box(0.05, 0.18, 0.04, plain('#c9ced6'), x + w * 0.3, 1.05, 0.27));
      }
      g.add(box(n * w + 0.06, 0.08, 0.54, plain('#d9dde3'), 0, 1.99, 0));
      break;
    }
    case 'ceiling-panel': g.add(box(1.2, 0.05, 0.6, practicalGlow('#fffbe8', 1.6, 2.2), 0, 0, 0)); break;
    case 'school-desk': {
      g.add(box(0.9, 0.05, 0.6, wood('#c99a5a'), 0, 0.74, 0));
      for (const [x, z] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]]) g.add(box(0.04, 0.74, 0.04, plain('#5a6070'), x, 0.37, z));
      g.add(box(0.5, 0.04, 0.45, plain(c || '#3a6fd8'), 0, 0.45, 0.65)); g.add(box(0.5, 0.45, 0.04, plain(c || '#3a6fd8'), 0, 0.7, 0.88));
      for (const [x, z] of [[-0.22, 0.45], [0.22, 0.45], [-0.22, 0.85], [0.22, 0.85]]) g.add(box(0.03, 0.45, 0.03, plain('#5a6070'), x, 0.225, z));
      break;
    }
    case 'chalkboard': {
      g.add(box(2.6, 1.3, 0.06, wood('#8a5a34'), 0, 0, 0));
      const t = card(p.text || ' ', 2.45, 1.15, '#2f5a3f', '#f4f4ec', 'Comic Sans MS, Arial, sans-serif'); t.position.z = 0.04; g.add(t);
      g.add(box(2.5, 0.05, 0.12, wood('#8a5a34'), 0, -0.68, 0.06));
      break;
    }
    case 'kitchen-counter': {
      const len = 2.6;
      g.add(box(len, 0.88, 0.62, plain(c || '#f2f2f2'), 0, 0.44, 0));
      for (let i = 0; i < 4; i++) { g.add(box(len / 4 - 0.06, 0.7, 0.02, plain('#e4e4e4'), (i - 1.5) * len / 4, 0.42, 0.32)); g.add(box(0.12, 0.03, 0.03, plain('#9aa0a8'), (i - 1.5) * len / 4, 0.7, 0.34)); }
      g.add(box(len + 0.06, 0.05, 0.66, plain('#3b3f48'), 0, 0.9, 0));
      g.add(box(0.5, 0.03, 0.36, plain('#9aa0a8'), 0.5, 0.93, 0)); g.add(cyl(0.02, 0.02, 0.3, plain('#c9ced6'), 0.5, 1.07, -0.22, 8));
      g.add(box(len, 0.7, 0.35, plain(c || '#f2f2f2'), 0, 2.05, -0.12));
      break;
    }
    case 'fridge': {
      g.add(box(0.8, 1.9, 0.7, plain(c || '#e8edf2'), 0, 0.95, 0));
      g.add(box(0.78, 0.02, 0.02, plain('#b8bec6'), 0, 1.25, 0.36));
      for (const y of [0.8, 1.6]) g.add(box(0.04, 0.3, 0.04, plain('#9aa0a8'), 0.3, y, 0.38));
      break;
    }
    case 'water-fountain': { g.add(box(0.5, 0.25, 0.4, plain('#c9ced6'), 0, 0.9, 0)); g.add(box(0.08, 0.8, 0.08, plain('#9aa0a8'), 0, 0.4, 0)); break; }
    // ----- 1913 post office and railway mail car (Flat explainer 3) -----
    case 'post-counter': {
      const len = 4.2, m = wood(c || '#6a4024');
      g.add(box(len, 1.05, 0.7, m, 0, 0.52, 0));
      for (let i = 0; i < 6; i++) g.add(box(len / 6 - 0.08, 0.7, 0.03, wood('#7a4a2a'), -len / 2 + (i + 0.5) * len / 6, 0.5, 0.36));
      g.add(box(len + 0.1, 0.06, 0.8, wood('#4a2a18'), 0, 1.08, 0));
      // brass grille with two service windows
      const brass = plain('#c9a43a');
      for (let x = -len / 2; x <= len / 2 + 0.01; x += 0.12) { if (Math.abs(x + 1) < 0.35 || Math.abs(x - 1) < 0.35) continue; g.add(box(0.02, 0.9, 0.02, brass, x, 1.56, -0.2)); }
      g.add(box(len, 0.05, 0.05, brass, 0, 2.03, -0.2)); g.add(box(len, 0.05, 0.05, brass, 0, 1.12, -0.2));
      for (const x of [-1, 1]) { g.add(box(0.72, 0.05, 0.05, brass, x, 1.98, -0.2)); } // window arches sit above eye level
      break;
    }
    case 'pigeonholes': {
      const cols = 8, rows = 6, cw = 0.32, rh = 0.26, m = wood(c || '#7a4a2a');
      g.add(box(cols * cw + 0.08, rows * rh + 0.08, 0.35, m, 0, rows * rh / 2, 0));
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        g.add(box(cw - 0.04, rh - 0.04, 0.02, plain('#2a1810'), -cols * cw / 2 + (k + 0.5) * cw, r * rh + rh / 2, 0.17));
        if ((r * 7 + k * 3) % 4) g.add(box(cw - 0.1, rh * (0.3 + ((r + k) % 3) * 0.12), 0.03, plain(['#f2ead4', '#e8dcc0', '#d9c8a4'][(r + k) % 3]), -cols * cw / 2 + (k + 0.5) * cw, r * rh + 0.08, 0.19));
      }
      break;
    }
    case 'mail-bag': {
      const bag = ball(0.32, paint('carpet', c || '#9a8a6a', 1, 1), 0, 0.34, 0, 1.25); bag.scale.x = 0.85; g.add(bag);
      g.add(cyl(0.12, 0.2, 0.18, paint('carpet', c || '#9a8a6a', 1, 1), 0, 0.78, 0, 10));
      g.add(cyl(0.13, 0.13, 0.04, plain('#5a3a20'), 0, 0.74, 0, 10));
      const tag = card('U.S. MAIL', 0.36, 0.16, '#f2ead4', '#1d1a24'); tag.position.set(0, 0.36, 0.3); g.add(tag);
      break;
    }
    case 'parcel-stack': {
      const sizes = [[0.6, 0.35, 0.45], [0.45, 0.3, 0.4], [0.5, 0.28, 0.35], [0.35, 0.22, 0.3]];
      let y = 0; sizes.forEach(([w2, h2, d2], i) => { g.add(box(w2, h2, d2, paint('wood', '#c49a64', 1, 1), (i % 2 ? 0.06 : -0.05), y + h2 / 2, 0)); g.add(box(w2 + 0.01, 0.03, d2 + 0.01, plain('#8a5a34'), (i % 2 ? 0.06 : -0.05), y + h2 / 2, 0)); y += h2; });
      break;
    }
    case 'parcel-scale': {
      g.add(box(0.5, 0.08, 0.4, plain('#2a2a2e'), 0, 0.04, 0)); g.add(box(0.06, 0.5, 0.06, plain('#3a3a3e'), 0, 0.33, -0.12));
      g.add(box(0.46, 0.03, 0.36, plain('#c9a43a'), 0, 0.12, 0.02));
      const dial = cyl(0.17, 0.17, 0.04, plain('#f4efe2'), 0, 0.62, -0.1, 24); dial.rotation.x = Math.PI / 2; g.add(dial);
      g.add(box(0.01, 0.13, 0.01, plain('#c0302a'), 0.03, 0.66, -0.07));
      break;
    }
    case 'sorting-rack': {
      const m = wood(c || '#6a4a2a');
      g.add(box(2.4, 1.6, 0.4, m, 0, 0.8, 0));
      for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) g.add(box(0.36, 0.3, 0.02, plain('#2a1810'), -1.0 + k * 0.4, 0.25 + r * 0.38, 0.2));
      for (let k = 0; k < 9; k++) g.add(box(0.06, 0.24, 0.02, plain('#f2ead4'), -1.05 + k * 0.27, 0.4 + (k % 3) * 0.38, 0.22));
      break;
    }
    // ----- Story objects (baby, chicks) -----
    case 'baby': {
      const bundle = ball(0.2, paint('carpet', c || '#9fc8e8', 1, 1), 0, 0.16, -0.05, 1.0); bundle.scale.set(1.0, 0.8, 1.45); g.add(bundle);
      const hood = ball(0.13, paint('carpet', c || '#9fc8e8', 1, 1), 0, 0.24, 0.17); hood.scale.set(1.1, 1.05, 0.7); g.add(hood);
      const face = ball(0.095, plain('#f2c9a4'), 0, 0.23, 0.25); g.add(face);
      for (const x of [-0.035, 0.035]) g.add(ball(0.012, plain('#1d1a24'), x, 0.24, 0.335));
      g.add(box(0.06, 0.008, 0.01, plain('#c0302a'), 0, 0.195, 0.33));
      for (const [x, z, col] of [[-0.1, 0.05, '#c0302a'], [0.08, -0.05, '#2c5a9a'], [0.0, -0.15, '#3a8a4a']] as [number, number, string][]) { const st = box(0.08, 0.01, 0.06, plain(col), x, 0.36, z); st.rotation.y = x * 3; g.add(st); }
      break;
    }
    case 'chicks': {
      g.add(box(0.7, 0.22, 0.45, paint('wood', '#c49a64', 1, 1), 0, 0.11, 0));
      for (let i = 0; i < 6; i++) { const x = -0.22 + (i % 3) * 0.22, z = -0.1 + Math.floor(i / 3) * 0.2; g.add(ball(0.075, plain('#f6d23a'), x, 0.28, z)); g.add(ball(0.05, plain('#f6d23a'), x, 0.38, z + 0.03)); g.add(box(0.025, 0.015, 0.03, plain('#e08a2a'), x, 0.38, z + 0.085)); }
      break;
    }
    // ----- Fable sets (3D cartoon shorts) -----
    case 'anvil': {
      g.add(box(0.5, 0.45, 0.4, wood('#6a4a2a'), 0, 0.22, 0));
      g.add(box(0.7, 0.18, 0.28, plain(c || '#4a4f58'), 0, 0.54, 0)); g.add(box(0.25, 0.12, 0.2, plain(c || '#4a4f58'), 0.42, 0.56, 0));
      break;
    }
    case 'barrel': { g.add(cyl(0.32, 0.28, 0.85, wood('#8a5a34'), 0, 0.43, 0, 16)); for (const y of [0.15, 0.7]) g.add(cyl(0.335, 0.335, 0.05, plain('#3a3a40'), 0, y, 0, 16)); break; }
    case 'weapon-rack': {
      const m = wood('#5a3420'); g.add(box(1.4, 0.08, 0.12, m, 0, 1.5, 0)); g.add(box(1.4, 0.08, 0.12, m, 0, 0.3, 0));
      for (const x of [-0.6, 0.6]) g.add(box(0.08, 1.7, 0.1, m, x, 0.85, 0));
      for (let i = 0; i < 4; i++) { const x = -0.4 + i * 0.27; g.add(box(0.04, 1.6, 0.04, wood('#8a5a34'), x, 0.85, 0.08)); const tip = cyl(0, 0.07, 0.25, plain('#c9ced6'), x, 1.75, 0.08, 6); g.add(tip); }
      break;
    }
    case 'furnace': {
      g.add(box(1.6, 1.4, 1.0, paint('brick', '#8a4a3a'), 0, 0.7, 0));
      g.add(box(0.8, 0.6, 0.05, practicalGlow('#ff8a2a', 1.2, 2.4), 0, 0.6, 0.51));
      g.add(box(0.7, 1.6, 0.7, paint('brick', '#7a3a2a'), 0, 2.2, -0.1));
      practical(g, '#ff8a3a', 8, 6, [0, 0.7, 0.9]);
      break;
    }
    case 'throne': {
      const col = c || '#c8362d';
      g.add(box(1.0, 0.5, 0.8, plain('#d9a62e'), 0, 0.25, 0)); g.add(box(0.85, 0.12, 0.7, plain(col), 0, 0.56, 0.02));
      g.add(box(1.0, 1.6, 0.15, plain('#d9a62e'), 0, 1.2, -0.35)); g.add(box(0.8, 1.2, 0.05, plain(col), 0, 1.15, -0.27));
      for (const x of [-0.5, 0.5]) { g.add(box(0.12, 0.35, 0.7, plain('#d9a62e'), x, 0.72, 0)); g.add(ball(0.1, plain('#d9a62e'), x, 2.05, -0.35)); }
      break;
    }
    case 'banner': {
      const pole = cyl(0.03, 0.03, 1.4, wood('#5a3420'), 0, 0, 0, 8); pole.rotation.z = Math.PI / 2; g.add(pole);
      g.add(box(1.0, 2.0, 0.03, plain(c || '#c8362d'), 0, -1.0, 0));
      g.add(ball(0.18, plain('#e8c655'), 0, -0.8, 0.03, 1));
      break;
    }
    case 'war-table': {
      g.add(box(2.2, 0.08, 1.3, wood('#8a5a34'), 0, 0.86, 0));
      for (const [x, z] of [[-1, -0.55], [1, -0.55], [-1, 0.55], [1, 0.55]]) g.add(box(0.1, 0.84, 0.1, wood('#5a3420'), x, 0.42, z));
      const map = card(p.text || ' ', 1.9, 1.05, '#ecd9a8', '#5a3420', 'Georgia, serif'); map.rotation.x = -Math.PI / 2; map.position.y = 0.905; g.add(map);
      for (let i = 0; i < 6; i++) g.add(box(0.08, 0.12, 0.08, plain(i < 3 ? '#c8362d' : '#2c3e7a'), -0.6 + (i % 3) * 0.25 + (i < 3 ? 0 : 0.6), 0.97, (i < 3 ? -0.2 : 0.2)));
      break;
    }
    case 'pillar': { g.add(cyl(0.28, 0.28, 3.4, paint('plaster', c || '#e9dcc0', 1, 2), 0, 1.7, 0, 16)); g.add(box(0.75, 0.15, 0.75, plain('#d9c9a8'), 0, 3.4, 0)); g.add(box(0.75, 0.15, 0.75, plain('#d9c9a8'), 0, 0.07, 0)); break; }
    // ----- Story objects: origin at the bottom centre; text faces +z and is big enough for an insert. -----
    case 'sign-board': {
      if ((p.position?.[1] ?? 0) < 0.5) { g.add(box(0.1, 1.4, 0.1, wood('#5a3420'), -0.5, 0.7, -0.05)); g.add(box(0.1, 1.4, 0.1, wood('#5a3420'), 0.5, 0.7, -0.05)); g.translateY(0); }
      const y0 = (p.position?.[1] ?? 0) < 0.5 ? 1.0 : 0;
      g.add(box(1.3, 0.85, 0.08, wood('#5a3420'), 0, y0 + 0.42, 0));
      const t = card(p.text || '', 1.18, 0.72, c || '#f2e3b8'); t.position.set(0, y0 + 0.42, 0.05); g.add(t);
      break;
    }
    case 'newspaper': {
      const paper = new THREE.Group(); paper.rotation.x = -1.2;
      paper.add(box(0.7, 0.92, 0.01, plain('#f2ead6'), 0, 0.46, 0));
      const head = card('THE DAILY NEWS', 0.62, 0.1, '#f2ead6', '#1d1a24', 'Georgia, serif'); head.position.set(0, 0.84, 0.01); paper.add(head);
      const t = card(p.text || '', 0.62, 0.28, '#f2ead6'); t.position.set(0, 0.62, 0.01); paper.add(t);
      for (let i = 0; i < 6; i++) paper.add(box(0.27, 0.02, 0.005, plain('#9a9286'), i % 2 ? 0.16 : -0.16, 0.4 - Math.floor(i / 2) * 0.1, 0.012));
      g.add(paper);
      break;
    }
    case 'ledger': {
      const book = new THREE.Group(); book.rotation.x = -1.2;
      book.add(box(0.82, 0.58, 0.06, plain('#7a2f2f'), 0, 0.29, -0.02));
      const page = card(p.text || '', 0.74, 0.5, '#f4ecd2', '#1d1a24', 'Georgia, serif'); page.position.set(0, 0.29, 0.015); book.add(page);
      g.add(book);
      break;
    }
    case 'counter': {
      g.add(box(0.95, 0.45, 0.25, plain('#3a3a44'), 0, 0.22, 0));
      const t = card(p.text || '0000', 0.85, 0.32, '#1a1a20', '#ffd25c', 'Courier New, monospace'); t.position.set(0, 0.22, 0.13); g.add(t);
      break;
    }
    case 'price-tag': {
      const tag = new THREE.Group(); tag.rotation.z = 0.08;
      tag.add(box(0.5, 0.34, 0.01, plain('#f2e3b8'), 0, 0.17, 0));
      const t = card(p.text || '', 0.44, 0.26, '#f2e3b8', '#a3282e'); t.position.set(0, 0.17, 0.01); tag.add(t);
      g.add(tag);
      break;
    }
    case 'letter': case 'certificate': {
      const big = p.type === 'certificate';
      const sheet = new THREE.Group(); if (!big) sheet.rotation.x = -1.2;
      const w = big ? 0.7 : 0.5, h = big ? 0.9 : 0.66;
      if (big) sheet.add(box(w + 0.08, h + 0.08, 0.03, wood('#c9a24a'), 0, h / 2, -0.01));
      const t = card(p.text || '', w, h, big ? '#f6eccc' : '#f7f1e2', '#1d1a24', 'Georgia, serif'); t.position.set(0, h / 2, 0.01); sheet.add(t);
      if (big) { const seal = cyl(0.07, 0.07, 0.01, plain('#a3282e'), w * 0.3, 0.12, 0.02, 16); seal.rotation.x = Math.PI / 2; sheet.add(seal); }
      g.add(sheet);
      break;
    }
    case 'calendar': {
      g.add(box(0.6, 0.8, 0.02, plain('#f7f1e2'), 0, 0.4, 0));
      g.add(box(0.6, 0.18, 0.025, plain('#a3282e'), 0, 0.71, 0.005));
      const t = card(p.text || '', 0.52, 0.48, '#f7f1e2'); t.position.set(0, 0.32, 0.015); g.add(t);
      break;
    }
    case 'clock': {
      const rim = cyl(0.42, 0.42, 0.08, wood('#5a3420'), 0, 0.42, 0, 32); rim.rotation.x = Math.PI / 2; g.add(rim);
      const face = cyl(0.36, 0.36, 0.09, plain('#f7efd9'), 0, 0.42, 0.01, 32); face.rotation.x = Math.PI / 2; g.add(face);
      const m = /(\d{1,2})(?::(\d{2}))?/.exec(p.text || '');
      const hour = m ? Number(m[1]) % 12 : 2, minute = m && m[2] ? Number(m[2]) : 0;
      const hand = (length: number, angle: number, width: number) => { const h = box(width, length, 0.02, plain('#1d1a24')); h.geometry.translate(0, length / 2, 0); h.position.set(0, 0.42, 0.075); h.rotation.z = -angle; g.add(h); };
      hand(0.2, ((hour + minute / 60) / 12) * Math.PI * 2, 0.04); hand(0.3, (minute / 60) * Math.PI * 2, 0.025);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(box(0.03, 0.07, 0.02, plain('#1d1a24'), Math.sin(a) * 0.3, 0.42 + Math.cos(a) * 0.3, 0.07)); }
      break;
    }
    case 'bell': {
      const brass = new THREE.MeshStandardMaterial({ color: '#e0b040', roughness: 0.35, metalness: 0.4, emissive: '#5a3a00', emissiveIntensity: 0.25 });
      const bell = mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.3, 24, 1, true), brass, 0, 0.3, 0); (bell.material as THREE.Material).side = THREE.DoubleSide; g.add(bell);
      g.add(ball(0.09, brass, 0, 0.45, 0)); g.add(ball(0.05, plain('#3a2a10'), 0, 0.14, 0));
      g.add(box(0.04, 0.12, 0.04, plain('#3a2a10'), 0, 0.55, 0));
      break;
    }
    case 'suitcase':
      g.add(box(0.8, 0.55, 0.25, plain(c || '#8a5a34'), 0, 0.3, 0));
      g.add(box(0.2, 0.06, 0.06, plain('#3a2418'), 0, 0.62, 0));
      for (const x of [-0.25, 0.25]) g.add(box(0.05, 0.56, 0.27, plain('#3a2418'), x, 0.3, 0));
      break;
    case 'money':
      for (let i = 0; i < 5; i++) { g.add(box(0.5, 0.06, 0.24, plain('#7fb27a'), (r() - 0.5) * 0.08, 0.03 + i * 0.06, 0, (r() - 0.5) * 0.2)); g.add(box(0.1, 0.065, 0.245, plain('#e8dcc0'), 0, 0.03 + i * 0.06, 0)); }
      break;
    case 'coins': for (let i = 0; i < 16; i++) g.add(cyl(0.09, 0.09, 0.03, plain('#efc23f'), (r() - 0.5) * 0.45, 0.02 + Math.floor(r() * 5) * 0.035, (r() - 0.5) * 0.3, 14)); break;
    case 'shovel': {
      const s = new THREE.Group(); s.rotation.z = 0.12;
      s.add(cyl(0.025, 0.025, 1.1, wood('#8a5a34'), 0, 0.85, 0, 8)); s.add(box(0.3, 0.32, 0.03, plain('#8d959f'), 0, 0.17, 0)); s.add(box(0.2, 0.04, 0.04, wood('#5a3420'), 0, 1.4, 0));
      g.add(s);
      break;
    }
    case 'key': g.add(mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 16), plain('#e0b040'), -0.12, 0.08, 0)); g.add(box(0.22, 0.03, 0.03, plain('#e0b040'), 0.05, 0.08, 0)); g.add(box(0.03, 0.06, 0.03, plain('#e0b040'), 0.14, 0.05, 0)); break;
    case 'map': { const m = new THREE.Group(); m.rotation.x = -1.2; const t = card(p.text || '', 0.9, 0.6, '#ecd9a8', '#5a3420', 'Georgia, serif'); t.position.y = 0.3; m.add(t); g.add(m); break; }
    case 'lantern': {
      g.add(box(0.28, 0.04, 0.28, plain('#2b2a33'), 0, 0.02, 0)); g.add(box(0.22, 0.32, 0.22, practicalGlow('#ffcf6a', 0.3, 2.4), 0, 0.2, 0));
      g.add(mesh(new THREE.ConeGeometry(0.2, 0.14, 4), plain('#2b2a33'), 0, 0.43, 0, Math.PI / 4)); g.add(mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12), plain('#2b2a33'), 0, 0.55, 0));
      practical(g, '#ffb050', 4, 4, [0, 0.25, 0]);
      break;
    }
    case 'bottle': g.add(cyl(0.08, 0.09, 0.3, plain(c || '#3f7a4a'), 0, 0.15, 0, 12)); g.add(cyl(0.03, 0.05, 0.12, plain(c || '#3f7a4a'), 0, 0.36, 0, 10)); break;
  }
}

// ----- Sets -----
export function buildRoom3(group: THREE.Group, spec: WorldSpec & { wainscot?: string }) {
  const W = 10, H = 3.6, back = -4.5, front = 8;
  const wall = spec.wall || '#c9a46b', low = spec.wainscot || '#7a4a2a';
  // Modern rooms (school, kitchen) have tiled floors, flat ceilings and no wood panelling.
  const modern = spec.floor === 'tiles' || spec.floor === 'lino';
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, front - back + 2), modern ? paint('checker', spec.floor === 'tiles' ? '#9fb6ee' : '#e8e2d4', 7, 8) : paint('wood', '#a8743f', 5, 6));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (front + back) / 2); floor.receiveShadow = true; group.add(floor);
  const upper = paint('plaster', wall, 3, 1), lower = modern ? paint('plaster', low, 3, 1) : paint('wood', low, 4, 1), trim = plain(modern ? '#e8ecf2' : '#f0e2c0');
  // Back wall and side walls: plaster above, panelled wainscot below, chair rail, baseboard, crown.
  const wallPanel = (w: number, x: number, z: number, ry: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    g.add(box(w, H - 1.05, 0.2, upper, 0, 1.05 + (H - 1.05) / 2, -0.1));
    g.add(box(w, 1.05, 0.24, lower, 0, 0.525, -0.08));
    g.add(box(w, 0.08, 0.3, trim, 0, 1.06, -0.05));
    g.add(box(w, 0.16, 0.28, plain('#4a2a1a'), 0, 0.08, -0.05));
    g.add(box(w, 0.14, 0.3, trim, 0, H - 0.07, -0.05));
    group.add(g);
  };
  wallPanel(W, 0, back, 0);
  wallPanel(front - back, -W / 2, (front + back) / 2, Math.PI / 2);
  wallPanel(front - back, W / 2, (front + back) / 2, -Math.PI / 2);
  // Ceiling with beams.
  const ceiling = box(W, 0.12, front - back, paint('plaster', '#efe4cc', 2, 2), 0, H + 0.06, (front + back) / 2); ceiling.castShadow = false; group.add(ceiling);
  if (!modern) for (let z = back + 1.5; z < front; z += 2.2) group.add(box(W, 0.18, 0.22, wood('#6a4a2a'), 0, H - 0.09, z));
  else for (let z = back + 1.2; z < front; z += 2.4) for (const x of [-2.4, 2.4]) group.add(box(1.2, 0.05, 0.6, practicalGlow('#fffbe8', 1.4, 2.0), x, H - 0.03, z));
}

export function buildStreet3(group: THREE.Group, seed: number) {
  const r = rng(seed);
  const flat = (kind: Parameters<typeof paint>[0], color: string, x: number, z: number, w: number, d: number, y: number, tile = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paint(kind, color, w / tile, d / tile)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m;
  };
  flat('grass', '#5f9a4a', 0, 0, 220, 220, -0.01, 6);
  flat('cobble', '#7a7268', 0, 0.8, 80, 5.6, 0.0, 0.42);         // cobbled road
  flat('stone', '#a89e8c', 0, -2.9, 80, 1.6, 0.06, 0.6);       // near sidewalk
  flat('stone', '#a89e8c', 0, 4.4, 80, 1.6, 0.06, 0.6);        // far sidewalk
  group.add(box(80, 0.12, 0.12, plain('#d8d0c0'), 0, 0.06, -2.1));
  group.add(box(80, 0.12, 0.12, plain('#d8d0c0'), 0, 0.06, 3.6));
  for (let x = -38; x < 40; x += 3) group.add(box(1.4, 0.01, 0.12, plain('#e8dcb0'), x, 0.012, 0.8));
  // Front walks up to each porch.
  for (const x of [-9.4, -4.6, 0, 4.6, 9.4]) flat('stone', '#a8a090', x - 1.1, -4.6, 1.0, 3.0, 0.03, 0.7);
  // A far skyline of house silhouettes and trees behind the street.
  for (let i = 0; i < 14; i++) {
    const x = -32 + i * 5 + r() * 2, h = 3 + r() * 3, z = -18 - r() * 6;
    const m = box(3.6, h, 3, paint('plaster', ['#4a4f7a', '#5a4f6a', '#4f5f6a'][i % 3], 1, 1), x, h / 2, z);
    group.add(m);
    const roof = gableRoof(3.6, 3, 1.4, plain('#2f3048')); roof.position.set(x, h, z); group.add(roof);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), practicalGlow('#ffc766', 0.0, r() > 0.4 ? 1.2 : 0.0)); win.position.set(x + (r() - 0.5) * 1.6, h * 0.6, z + 1.51); group.add(win);
  }
  for (let i = 0; i < 18; i++) {
    const x = -40 + i * 4.8 + r() * 2, z = -26 - r() * 8, s = 1.6 + r() * 1.4;
    group.add(ball(s, paint('foliage', '#3a5a4a', 2, 2), x, s * 0.9, z, 1.1));
  }
  for (let i = 0; i < 7; i++) { const hill = ball(26 + r() * 14, paint('foliage', '#4a6a5a', 4, 4), -90 + i * 30, -6, -70 - r() * 20, 0.45); group.add(hill); }
}
