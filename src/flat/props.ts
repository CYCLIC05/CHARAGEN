import * as THREE from 'three';
import { paint, textPlane, rng, type Paint } from './textures';
import { buildKit3Prop, buildRoom3, buildStreet3 } from './kit3';
import { buildModelProp, isModel } from './models';
import { buildStadium2 } from './stadium2';

export type PropSpec = {
  id?: string; type: string; position?: number[]; rotation?: number[]; scale?: number | number[];
  color?: string; roofColor?: string; text?: string; footprint?: number[]; height?: number; count?: number; parts?: PartSpec[];
};
export type PartSpec = { shape?: string; size?: number[]; position?: number[]; rotation?: number[]; color?: string; paint?: string; text?: string };
export type WorldSpec = { set?: string; wall?: string; wainscot?: string; floor?: string; props?: PropSpec[] };

const glow = (color: string, intensity = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 1 });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.rotation.y = ry;
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, ry);
const cyl = (rt: number, rb: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0, seg = 18) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material, x, y, z);
const ball = (r: number, material: THREE.Material, x = 0, y = 0, z = 0, sy = 1) => { const m = mesh(new THREE.SphereGeometry(r, 18, 12), material, x, y, z); m.scale.y = sy; return m; };
const cone = (r: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0, seg = 14) => mesh(new THREE.ConeGeometry(r, h, seg), material, x, y, z);

// A gable roof: a triangular prism with UVs that show the painted tiles.
function gable(w: number, d: number, h: number, material: THREE.Material, y: number) {
  const hw = w / 2 + 0.25, hd = d / 2 + 0.25;
  const p = [-hw, 0, hd, hw, 0, hd, 0, h, hd, -hw, 0, -hd, hw, 0, -hd, 0, h, -hd];
  const positions: number[] = [], uvs: number[] = [];
  const tri = (a: number, b: number, c: number, uv: number[]) => { for (const i of [a, b, c]) positions.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); uvs.push(...uv); };
  tri(0, 1, 2, [0, 0, 1, 0, 0.5, 0.5]); tri(4, 3, 5, [0, 0, 1, 0, 0.5, 0.5]);
  tri(1, 4, 5, [0, 0, 2, 0, 2, 1]); tri(1, 5, 2, [0, 0, 2, 1, 0, 1]);
  tri(3, 0, 2, [0, 0, 2, 0, 2, 1]); tri(3, 2, 5, [0, 0, 2, 1, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return mesh(g, material, 0, y, 0);
}

function windowPane(group: THREE.Group, x: number, y: number, z: number, w = 0.7, h = 1, lit = false, ry = 0) {
  const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = ry;
  holder.add(box(w + 0.16, h + 0.16, 0.08, paint('plain', '#f4ecd8')));
  holder.add(box(w, h, 0.1, lit ? glow('#ffd77a', 1.1) : paint('plain', '#5aa5cf'), 0, 0, 0.01));
  holder.add(box(0.05, h, 0.13, paint('plain', '#f4ecd8'), 0, 0, 0.02));
  holder.add(box(w, 0.05, 0.13, paint('plain', '#f4ecd8'), 0, 0, 0.02));
  group.add(holder);
}

const HOUSE_COLORS = ['#e8c27a', '#d98a5f', '#7fb2b0', '#d6a5a0', '#e9dcae', '#9fb77c', '#c77f6a'];
const ROOF_COLORS = ['#c9553a', '#a9472f', '#5c6d8c', '#7e4a3a', '#b5603c'];

function house(group: THREE.Group, p: PropSpec, seed: number) {
  const r = rng(seed);
  const wall = p.color || HOUSE_COLORS[Math.floor(r() * HOUSE_COLORS.length)];
  const floors = 1 + Math.floor(r() * 2);
  const w = 4, d = 3.4, h = 2.1 * floors;
  group.add(box(w, h, d, paint(r() > 0.72 ? 'brick' : 'plaster', wall, 1.5, floors), 0, h / 2, 0));
  group.add(gable(w, d, 1.5, paint('roof', p.roofColor || ROOF_COLORS[Math.floor(r() * ROOF_COLORS.length)], 2, 2), h));
  group.add(box(0.5, 1.2, 0.5, paint('brick', '#a65a42'), 1.1, h + 1.1, 0));
  const trim = paint('wood', '#6b4127');
  const shutter = paint('wood', ['#3f6f8f', '#5f8a4a', '#8f3f3a', '#3f5f4f'][Math.floor(r() * 4)]);
  // Door with frame, knob and a stone step.
  group.add(box(0.9, 1.8, 0.12, paint('wood', '#7e4a2c'), -1, 0.9, d / 2 + 0.03));
  group.add(box(1.12, 0.12, 0.16, trim, -1, 1.86, d / 2 + 0.05));
  for (const x of [-1.5, -0.5]) group.add(box(0.1, 1.86, 0.16, trim, x, 0.93, d / 2 + 0.05));
  group.add(ball(0.045, paint('plain', '#d8b04a'), -0.7, 0.9, d / 2 + 0.12));
  group.add(box(1.2, 0.14, 0.45, paint('stone', '#9c9c94'), -1, 0.07, d / 2 + 0.24));
  // Stone base, corner posts, a beam at each floor line and eaves under the roof.
  group.add(box(w + 0.12, 0.35, d + 0.12, paint('stone', '#8f8a80', 3, 1), 0, 0.17, 0));
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) group.add(box(0.16, h, 0.16, trim, x * (w / 2), h / 2, z * (d / 2)));
  for (let f = 1; f <= floors; f++) group.add(box(w + 0.1, 0.14, d + 0.1, trim, 0, f * 2.1, 0));
  for (const z of [-1, 1]) group.add(box(w + 0.6, 0.1, 0.1, trim, 0, h + 0.02, z * (d / 2 + 0.25)));
  for (let f = 0; f < floors; f++) {
    for (const x of f === 0 ? [0.9] : [-1, 1]) {
      windowPane(group, x, 1.25 + f * 2.1, d / 2 + 0.04, 0.8, 0.95, r() > 0.6);
      for (const side of [-1, 1]) group.add(box(0.3, 1.05, 0.06, shutter, x + side * 0.6, 1.25 + f * 2.1, d / 2 + 0.07));
      if (r() > 0.5) { group.add(box(0.9, 0.16, 0.25, trim, x, 0.66 + f * 2.1, d / 2 + 0.15)); for (let k = -1; k <= 1; k++) group.add(ball(0.08, paint('plain', ['#ee5a7c', '#f5c732', '#b55bd3'][(k + 1) % 3]), x + k * 0.25, 0.8 + f * 2.1, d / 2 + 0.18)); }
    }
    windowPane(group, w / 2 + 0.04, 1.25 + f * 2.1, 0, 0.7, 0.9, false, Math.PI / 2);
    windowPane(group, -w / 2 - 0.04, 1.25 + f * 2.1, 0, 0.7, 0.9, false, -Math.PI / 2);
  }
}

function tree(group: THREE.Group, color?: string, seed = 1) {
  const r = rng(seed), leaf = color || ['#3f9c45', '#5bb04a', '#2f8a4e', '#7eb843'][Math.floor(r() * 4)];
  group.add(cyl(0.16, 0.26, 2, paint('bark', '#7a5233', 1, 1), 0, 1, 0));
  group.add(ball(1.05, paint('foliage', leaf), 0, 2.8, 0, 0.92));
  group.add(ball(0.72, paint('foliage', leaf), -0.65, 2.3, 0.15));
  group.add(ball(0.7, paint('foliage', leaf), 0.66, 2.45, -0.1));
}

// Story objects that share a name with an older prop use the Flat explainer 3 build (readable text, real clock hands).
const KIT3_FIRST = new Set(['clock', 'coins', 'bottle']);
function buildProp(p: PropSpec, seed: number): THREE.Group {
  const g = new THREE.Group();
  if (KIT3_FIRST.has(p.type)) { buildKit3Prop(g, p, seed); return g; }
  if (isModel(p.type)) { buildModelProp(g, p.type, p.height ?? 1); return g; }
  const c = p.color;
  switch (p.type) {
    case 'house': house(g, p, seed); break;
    case 'tower':
      g.add(box(2.4, 7, 2.4, paint('stone', c, 2, 5), 0, 3.5, 0));
      g.add(mesh(new THREE.ConeGeometry(1.95, 1.8, 4), paint('roof', '#7e4a3a', 2, 2), 0, 7.9, 0, Math.PI / 4));
      for (const y of [2.5, 5]) windowPane(g, 0, y, 1.24, 0.6, 1);
      break;
    case 'church':
      g.add(box(5, 5, 7, paint('stone', c || '#d7cfb8', 3, 2), 0, 2.5, 0));
      g.add(gable(5, 7, 2.5, paint('roof', '#5c6d8c', 2, 2), 5));
      g.add(box(2, 8, 2, paint('stone', c || '#d7cfb8', 1, 4), 0, 4, 3.6));
      g.add(mesh(new THREE.ConeGeometry(1.6, 3, 4), paint('roof', '#5c6d8c', 1, 1), 0, 9.5, 3.6, Math.PI / 4));
      g.add(box(1.2, 2.2, 0.14, paint('wood', '#6d3e23'), 0, 1.1, 4.63));
      windowPane(g, 0, 6, 4.62, 0.7, 1.3, true);
      break;
    case 'tree': tree(g, c, seed); break;
    case 'pine':
      g.add(cyl(0.13, 0.2, 1.2, paint('bark'), 0, 0.6, 0));
      for (const [i, y] of [1.6, 2.6, 3.5].entries()) g.add(cone(1.15 - i * 0.26, 1.7 - i * 0.2, paint('foliage', c || '#2f7f54'), 0, y, 0, 9));
      break;
    case 'bush': g.add(ball(0.6, paint('foliage', c || '#4da64b'), 0, 0.42, 0, 0.8)); g.add(ball(0.4, paint('foliage', c || '#4da64b'), 0.4, 0.3, 0.1)); break;
    case 'rock': g.add(mesh(new THREE.DodecahedronGeometry(0.6, 0), paint('stone', c || '#9c9c94'), 0, 0.3, 0, seed)); break;
    case 'flowers': {
      const r = rng(seed);
      for (let i = 0; i < 14; i++) {
        const x = (r() - 0.5) * 1, z = (r() - 0.5) * 1;
        g.add(cyl(0.012, 0.012, 0.3, paint('plain', '#3b8a3d'), x, 0.15, z, 5));
        g.add(ball(0.07, paint('plain', c || ['#ee5a7c', '#f5c732', '#f2f2f2', '#b55bd3'][i % 4]), x, 0.32, z));
      }
      break;
    }
    case 'fence': {
      const wood = paint('wood', c || '#b98d58');
      for (let i = 0; i < 5; i++) g.add(box(0.13, 1, 0.13, wood, -2 + i, 0.5, 0));
      for (const y of [0.4, 0.8]) g.add(box(4.1, 0.11, 0.06, wood, 0, y, 0.06));
      break;
    }
    case 'lamp':
      g.add(cyl(0.05, 0.08, 2.8, paint('plain', c || '#3a3f4d'), 0, 1.4, 0, 8));
      g.add(box(0.36, 0.42, 0.36, glow('#ffd77a', 1.5), 0, 3, 0));
      g.add(mesh(new THREE.ConeGeometry(0.34, 0.24, 4), paint('plain', c || '#3a3f4d'), 0, 3.32, 0, Math.PI / 4));
      break;
    case 'stall': {
      const wood = paint('wood', '#a8703f');
      g.add(box(2.6, 0.9, 1.1, wood, 0, 0.45, 0));
      for (const [x, z] of [[-1.25, 0.5], [1.25, 0.5], [-1.25, -0.5], [1.25, -0.5]]) g.add(box(0.1, 2.5, 0.1, wood, x, 1.25, z));
      for (let i = 0; i < 7; i++) {
        const stripe = box(0.4, 0.09, 1.7, paint('plain', i % 2 ? '#fbf5e6' : (c || '#d6443f')), -1.2 + i * 0.4, 2.6, 0.12);
        stripe.rotation.x = 0.28; g.add(stripe);
      }
      for (let i = 0; i < 7; i++) g.add(ball(0.11, paint('plain', ['#e8552f', '#e8b42f', '#7fb843'][i % 3]), -1 + i * 0.33, 1, 0.1));
      if (p.text) { const t = textPlane(p.text, 2.2, 0.42, '#fbf5e6'); t.position.set(0, 0.45, 0.56); g.add(t); }
      break;
    }
    case 'cart': {
      g.add(box(2, 0.6, 1.1, paint('wood', c || '#a8703f'), 0, 0.85, 0));
      for (const [x, z] of [[-0.7, 0.6], [0.7, 0.6], [-0.7, -0.6], [0.7, -0.6]]) { const w = cyl(0.4, 0.4, 0.08, paint('wood', '#6d3e23'), x, 0.4, z); w.rotation.x = Math.PI / 2; g.add(w); }
      g.add(box(0.1, 0.1, 1.1, paint('wood', '#6d3e23'), 1.4, 0.8, 0));
      break;
    }
    case 'barrel':
      g.add(cyl(0.32, 0.32, 0.95, paint('wood', c || '#a8703f', 2, 1), 0, 0.48, 0));
      for (const y of [0.2, 0.76]) g.add(cyl(0.34, 0.34, 0.06, paint('metal', '#555b66'), 0, y, 0));
      break;
    case 'crate': g.add(box(0.8, 0.8, 0.8, paint('wood', c || '#b98d58'), 0, 0.4, 0)); break;
    case 'table': case 'desk': {
      const w = p.type === 'desk' ? 2 : 1.8, d = p.type === 'desk' ? 0.9 : 1;
      g.add(box(w, 0.09, d, paint('wood', c || '#9c6a3c'), 0, 0.82, 0));
      for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add(box(0.09, 0.8, 0.09, paint('wood', c || '#9c6a3c'), x * (w / 2 - 0.1), 0.4, z * (d / 2 - 0.08)));
      break;
    }
    case 'chair': {
      const wood = paint('wood', c || '#d9a93f');
      g.add(box(0.55, 0.06, 0.55, wood, 0, 0.48, 0));
      g.add(box(0.55, 0.55, 0.05, wood, 0, 0.82, -0.26));
      for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add(box(0.05, 0.48, 0.05, wood, x * 0.24, 0.24, z * 0.24));
      break;
    }
    case 'bed':
      g.add(box(1.3, 0.35, 2.2, paint('wood', '#7e4a2c'), 0, 0.28, 0));
      g.add(box(1.22, 0.2, 2.08, paint('plaster', c || '#e74c6a'), 0, 0.54, 0));
      g.add(box(0.9, 0.16, 0.45, paint('plaster', '#f6f1e6'), 0, 0.68, -0.76));
      g.add(box(1.3, 0.9, 0.09, paint('wood', '#7e4a2c'), 0, 0.5, -1.1));
      break;
    case 'bookshelf': {
      g.add(box(2, 2.4, 0.46, paint('wood', c || '#7e4a2c'), 0, 1.2, 0));
      const r = rng(seed);
      for (const y of [0.45, 1.2, 1.95]) {
        let x = -0.85;
        while (x < 0.8) { const w = 0.1 + r() * 0.1, h = 0.4 + r() * 0.2; g.add(box(w, h, 0.05, paint('plain', ['#c0392b', '#2980b9', '#27ae60', '#e6b422', '#8e44ad'][Math.floor(r() * 5)]), x, y - 0.25 + h / 2, 0.23)); x += w + 0.015; }
      }
      break;
    }
    case 'fireplace':
      g.add(box(2, 2.2, 0.7, paint('brick', c), 0, 1.1, 0));
      g.add(box(1.1, 1, 0.1, paint('plain', '#2b1b25'), 0, 0.55, 0.32));
      g.add(cone(0.34, 0.7, glow('#ff8c2e', 2.2), 0, 0.42, 0.34, 7));
      g.add(cone(0.18, 0.42, glow('#ffd65c', 2.2), 0.1, 0.3, 0.42, 7));
      g.add(box(2.3, 0.14, 0.86, paint('wood', '#7e4a2c'), 0, 1.32, 0.03));
      break;
    case 'rug': g.add(box(3, 0.03, 2, paint('carpet', c), 0, 0.02, 0)); break;
    case 'sign': {
      g.add(box(0.12, 2.2, 0.12, paint('wood', '#7e4a2c'), 0, 1.1, -0.05));
      g.add(box(1.7, 0.9, 0.08, paint('wood', '#b98d58'), 0, 1.7, 0));
      const t = textPlane(p.text || '', 1.55, 0.76, c || '#f4ead0'); t.position.set(0, 1.7, 0.05); g.add(t);
      break;
    }
    case 'banner': {
      const t = textPlane(p.text || '', 4, 1, c || '#f6eed8', '#a2342a'); t.position.set(0, 0, 0.04); t.castShadow = true; g.add(t);
      g.add(box(4.12, 1.1, 0.05, paint('plain', '#3b5c8c'), 0, 0, 0));
      break;
    }
    case 'paper': {
      const t = textPlane(p.text || '', 0.5, 0.7, c || '#f7efd9', '#2a2233', 'Georgia, serif');
      t.rotation.x = -Math.PI / 2; t.position.y = 0.012; t.castShadow = true; g.add(t);
      break;
    }
    case 'clock': {
      const face = cyl(0.45, 0.45, 0.07, paint('plain', c || '#f7efd9'), 0, 0, 0, 24); face.rotation.x = Math.PI / 2; g.add(face);
      const hand = box(0.04, 0.34, 0.02, paint('plain', '#1d1a24'), 0, 0.14, 0.05); g.add(hand);
      const hand2 = box(0.25, 0.04, 0.02, paint('plain', '#1d1a24'), 0.11, 0, 0.05); g.add(hand2);
      break;
    }
    case 'coins': {
      const r = rng(seed), gold = paint('plain', '#efc23f');
      for (let i = 0; i < 18; i++) g.add(cyl(0.11, 0.11, 0.035, gold, (r() - 0.5) * 0.6, 0.02 + Math.floor(r() * 5) * 0.04, (r() - 0.5) * 0.6, 12));
      break;
    }
    case 'bridge': {
      const iron = paint('metal', c || '#535a68'), wood = paint('wood', '#a8703f', 8, 1);
      g.add(box(14, 0.16, 2.4, wood, 0, 1.52, 0));
      for (const x of [-7, 7]) g.add(box(1.3, 0.8, 3, paint('stone', '#9c9c94'), x, 0.4, 0));
      for (const tx of [-4.6, 4.6]) {
        for (const z of [-1.3, 1.3]) g.add(box(0.5, 6, 0.5, paint('stone', '#b9ae9c', 1, 3), tx, 3, z));
        g.add(box(0.4, 0.4, 3, paint('stone', '#b9ae9c'), tx, 5.8, 0));
      }
      for (const z of [-1.3, 1.3]) {
        const curve = new THREE.CatmullRomCurve3([[-7, 1.7], [-4.6, 5.9], [-2.3, 3.1], [0, 2.2], [2.3, 3.1], [4.6, 5.9], [7, 1.7]].map(([x, y]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.2);
        g.add(mesh(new THREE.TubeGeometry(curve, 60, 0.05, 6), iron));
        for (let x = -6; x <= 6; x += 1) {
          if (Math.abs(Math.abs(x) - 4.6) < 0.5) continue;
          const pt = curve.getPoint((x + 7) / 14), len = Math.max(0.1, pt.y - 1.6);
          g.add(cyl(0.022, 0.022, len, iron, x, 1.6 + len / 2, z, 6));
        }
      }
      break;
    }
    case 'boat': {
      // Rowboat: a rounded plank hull, gunwale, two thwarts and a pair of oars.
      const hullMat = paint('wood', c || '#9c6a3c', 4, 2); hullMat.side = THREE.DoubleSide;
      const hull = mesh(HULL, hullMat, 0, 0.55, 0); hull.scale.set(1.5, 0.5, 0.6); g.add(hull);
      const rim = paint('wood', '#6d3e23');
      for (const z of [-0.6, 0.6]) g.add(box(2.6, 0.08, 0.08, rim, 0, 0.56, z * 0.96));
      for (const x of [-0.5, 0.45]) g.add(box(0.22, 0.06, 1.1, rim, x, 0.42, 0));
      for (const side of [-1, 1]) { const oar = cyl(0.025, 0.025, 2.2, rim, 0, 0.62, side * 0.95, 6); oar.rotation.set(side * 1.25, 0, 0.25); g.add(oar); const blade = box(0.32, 0.03, 0.14, rim, -0.25, 0.25, side * 1.85); blade.rotation.z = 0.25; g.add(blade); }
      break;
    }
    case 'ship': {
      // Sailing ship: rounded hull with a painted band and gun ports, deck, castle, masts, yards, curved sails and rigging.
      const wood = paint('wood', c || '#7e4a2c', 6, 2); wood.side = THREE.DoubleSide;
      const hull = mesh(HULL, wood, 0, 1.75, 0); hull.scale.set(4.2, 1.6, 1.3); g.add(hull);
      g.add(box(7.2, 0.12, 2.4, paint('wood', '#b98d58', 6, 2), 0, 1.72, 0));
      g.add(box(7.6, 0.22, 2.62, paint('plain', '#d8b04a'), 0, 1.45, 0));
      for (let i = -2; i <= 2; i++) for (const z of [-1, 1]) g.add(box(0.32, 0.26, 0.06, paint('plain', '#1d1820'), i * 1.2, 1.1, z * 1.18));
      g.add(box(1.8, 1.1, 2.3, wood, -2.9, 2.3, 0));
      for (const z of [-1, 1]) g.add(box(5.6, 0.32, 0.06, paint('wood', '#6d3e23'), 0.7, 1.95, z * 1.18));
      const sprit = cyl(0.07, 0.1, 2.6, paint('wood', '#6d3e23'), 4.6, 2.3, 0, 8); sprit.rotation.z = -1.2; g.add(sprit);
      const sail = paint('plaster', '#f6efdb', 1, 1); sail.side = THREE.DoubleSide;
      for (const [x, height] of [[-1.3, 6.2], [1.7, 5.4]]) {
        g.add(cyl(0.09, 0.14, height, paint('wood', '#6d3e23'), x, 1.75 + height / 2, 0, 8));
        for (const level of [0.45, 0.8]) {
          const y = 1.75 + height * level;
          const yard = cyl(0.05, 0.05, 2.8, paint('wood', '#6d3e23'), x, y, 0, 6); yard.rotation.x = Math.PI / 2; g.add(yard);
          const canvas = box(0.06, 1.45, 2.5, sail, x + 0.16, y - 0.78, 0); canvas.scale.x = 1.6; g.add(canvas);
        }
        const flag = box(0.7, 0.4, 0.02, paint('plain', '#c23b3b'), x + 0.35, 1.75 + height + 0.2, 0); g.add(flag);
        for (const end of [-3.6, 3.6]) { // Rigging lines from the mast top to bow and stern.
          const a = new THREE.Vector3(x, 1.75 + height, 0), b = new THREE.Vector3(end, 1.9, 0);
          const rope = cyl(0.012, 0.012, a.distanceTo(b), paint('plain', '#3a2a20'), (a.x + b.x) / 2, (a.y + b.y) / 2, 0, 4);
          rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); g.add(rope);
        }
      }
      break;
    }
    case 'cannon': {
      const barrel = cyl(0.14, 0.24, 1.8, paint('metal', c || '#3f4652'), 0.15, 0.78, 0); barrel.rotation.z = -Math.PI / 2 + 0.17; g.add(barrel);
      for (const z of [-0.42, 0.42]) { const w = cyl(0.4, 0.4, 0.1, paint('wood', '#6d3e23'), -0.25, 0.4, z); w.rotation.x = Math.PI / 2; g.add(w); }
      g.add(box(1.1, 0.2, 0.55, paint('wood', '#7e4a2c'), -0.5, 0.48, 0));
      break;
    }
    case 'tent': g.add(mesh(new THREE.ConeGeometry(1.75, 2.2, 4), paint('plaster', c || '#d9c690'), 0, 1.1, 0, Math.PI / 4)); break;
    case 'campfire':
      for (let i = 0; i < 4; i++) { const log = box(0.9, 0.12, 0.12, paint('bark'), 0, 0.09, 0, (i * Math.PI) / 4); g.add(log); }
      g.add(cone(0.3, 0.8, glow('#ff8c2e', 2.2), 0, 0.5, 0, 7));
      g.add(cone(0.15, 0.5, glow('#ffd65c', 2.2), 0.04, 0.38, 0.1, 7));
      break;
    case 'windmill': {
      g.add(mesh(new THREE.CylinderGeometry(0.9, 1.5, 6, 8), paint('plaster', c || '#e4d7b7'), 0, 3, 0));
      g.add(cone(1.1, 1.2, paint('roof', '#a9472f'), 0, 6.6, 0, 8));
      const blades = new THREE.Group(); blades.position.set(0, 5.6, 1.15); blades.name = 'spin';
      for (let i = 0; i < 4; i++) { const b = box(0.42, 3, 0.05, paint('wood', '#c9a26a'), 0, 1.6, 0); const arm = new THREE.Group(); arm.rotation.z = (i * Math.PI) / 2; arm.add(b); blades.add(arm); }
      g.add(blades);
      break;
    }
    case 'computer': {
      const t = textPlane(p.text || '', 0.72, 0.42, '#2c7fb8', '#ffffff'); t.position.set(0, 0.42, 0.045); g.add(t);
      g.add(box(0.8, 0.5, 0.07, paint('plain', '#3a3f4d'), 0, 0.42, 0));
      g.add(box(0.12, 0.2, 0.08, paint('plain', '#3a3f4d'), 0, 0.1, 0));
      g.add(box(0.36, 0.03, 0.26, paint('plain', '#3a3f4d'), 0, 0.02, 0));
      break;
    }
    case 'tulip': { // one striped tulip in a small clay pot; the story object, so it is drawn large enough to read
      g.add(cyl(0.16, 0.12, 0.22, paint('plain', '#b5603c'), 0, 0.11, 0, 14));
      const stem = cyl(0.015, 0.015, 0.42, paint('plain', '#3f8a3a'), 0, 0.43, 0, 6); g.add(stem);
      const leaf = ball(0.12, paint('plain', '#4f9a3f'), 0.07, 0.33, 0, 0.35); leaf.scale.set(0.35, 1, 0.12); leaf.rotation.z = -0.5; g.add(leaf);
      for (let k = 0; k < 6; k++) { const petal = ball(0.065, paint('plain', k % 2 ? (c || '#d8333a') : '#f6e8d0'), Math.cos(k) * 0.035, 0.7, Math.sin(k) * 0.035, 1.9); petal.rotation.z = Math.cos(k) * 0.25; petal.rotation.x = Math.sin(k) * 0.25; g.add(petal); }
      break;
    }
    case 'bulb': { // a single tulip bulb: papery brown onion shape with a green tip
      const body = ball(0.11, paint('plain', c || '#a9773f'), 0, 0.11, 0, 1); body.scale.set(1, 1.05, 1); g.add(body);
      g.add(cone(0.05, 0.12, paint('plain', '#a9773f'), 0, 0.25, 0, 8));
      g.add(cone(0.02, 0.09, paint('plain', '#6fae4a'), 0, 0.33, 0, 6));
      break;
    }
    case 'mug': g.add(cyl(0.09, 0.08, 0.18, paint('plain', c || '#f2ecdc'), 0, 0.09, 0, 12)); break;
    case 'bottle':
      g.add(cyl(0.065, 0.065, 0.24, paint('plain', c || '#3e8a54'), 0, 0.12, 0, 10));
      g.add(cyl(0.025, 0.05, 0.14, paint('plain', c || '#3e8a54'), 0, 0.31, 0, 10));
      break;
    case 'flag': {
      g.add(cyl(0.04, 0.05, 4, paint('plain', '#55505a'), 0, 2, 0, 8));
      g.add(box(1.5, 0.95, 0.02, paint('plaster', c || '#c23b3b'), 0.77, 3.5, 0));
      break;
    }
    default: buildKit3Prop(g, p, seed); break;
    case 'custom':
      for (const part of p.parts || []) {
        const size = part.size || [1, 1, 1];
        const painted = paint(((part.paint && part.paint !== 'plain') ? part.paint : 'plain') as Paint, part.color);
        let m: THREE.Mesh;
        if (part.shape === 'sphere') { m = mesh(new THREE.SphereGeometry(0.5, 20, 14), painted); m.scale.set(size[0], size[1] ?? size[0], size[2] ?? size[0]); }
        else if (part.shape === 'cylinder') { m = mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 18), painted); m.scale.set(size[0], size[1] ?? 1, size[2] ?? size[0]); }
        else if (part.shape === 'cone') { m = mesh(new THREE.ConeGeometry(0.5, 1, 14), painted); m.scale.set(size[0], size[1] ?? 1, size[2] ?? size[0]); }
        else if (part.text) { m = textPlane(part.text, size[0], size[1] ?? 0.5, part.color || '#f4ead0'); m.castShadow = true; }
        else m = mesh(new THREE.BoxGeometry(size[0], size[1] ?? 1, size[2] ?? 1), painted);
        const at = part.position || [0, 0, 0];
        m.position.set(at[0] || 0, at[1] || 0, at[2] || 0);
        if (part.rotation) m.rotation.set(part.rotation[0] || 0, part.rotation[1] || 0, part.rotation[2] || 0);
        g.add(m);
      }
      break;
  }
  return g;
}

export function placeProp(p: PropSpec, seed: number) {
  const g = buildProp(p, seed);
  const at = p.position || [0, 0, 0];
  g.position.set(at[0] || 0, at[1] || 0, at[2] || 0);
  if (p.rotation) g.rotation.set(p.rotation[0] || 0, p.rotation[1] || 0, p.rotation[2] || 0);
  const s = p.scale;
  if (typeof s === 'number') g.scale.setScalar(s); else if (Array.isArray(s)) g.scale.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
  g.userData.id = p.id;
  return g;
}

function ground(group: THREE.Group, kind: Paint, color?: string, size = 200, repeat = 40) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), paint(kind, color, repeat, repeat));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; group.add(m);
  return m;
}
function strip(group: THREE.Group, kind: Paint, color: string | undefined, x: number, z: number, w: number, d: number, y = 0.01, rx = w / 5, rz = d / 5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paint(kind, color, rx, rz));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m);
  return m;
}
function hills(group: THREE.Group, color: string, seed: number, z = -46) {
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(16 + r() * 14, 20, 12), paint('foliage', color, 4, 4));
    hill.scale.y = 0.38 + r() * 0.3; hill.position.set(-80 + i * 20 + r() * 8, -1, z - r() * 22);
    group.add(hill);
  }
}

// Shared shapes for boats: the lower half of a sphere for the hull, a curved panel for sails.
const HULL = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const SAIL = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true, -0.55, 1.1).rotateY(Math.PI / 2).translate(-0.85, 0, 0);

export type Practical = { obj: THREE.Object3D; color: string; intensity: number; distance: number };
export type BuiltWorld = { group: THREE.Group; water: THREE.Texture[]; waves: THREE.Mesh[]; spinners: THREE.Object3D[]; props: Map<string, THREE.Object3D>; interior: boolean; practicals: Practical[]; glows: THREE.MeshStandardMaterial[]; skies: THREE.MeshStandardMaterial[] };

export function buildWorld(spec: WorldSpec, seed: number): BuiltWorld {
  const group = new THREE.Group();
  const water: THREE.Texture[] = [];
  const props = new Map<string, THREE.Object3D>();
  const r = rng(seed);
  const set = spec.set || 'town_street';
  const add = (p: PropSpec) => { const g = placeProp(p, Math.floor(r() * 1e6)); group.add(g); return g; };
  const waves: THREE.Mesh[] = [];
  const addWater = (x: number, z: number, w: number, d: number, color?: string, level = 0.05) => {
    // A rippling surface: the engine moves these vertices every frame.
    const material = paint('water', color, w / 7, d / 7).clone();
    material.map = material.map!.clone(); material.map.needsUpdate = true; material.roughness = 0.3;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d, Math.min(120, Math.round(w / 2)), Math.min(80, Math.round(d / 2))), material);
    m.rotation.x = -Math.PI / 2; m.position.set(x, level, z); m.receiveShadow = true;
    m.userData.base = Float32Array.from((m.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array);
    group.add(m); waves.push(m); water.push(material.map);
  };
  const foam = (x: number, z: number, w: number) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.35), new THREE.MeshStandardMaterial({ color: '#f4fbff', roughness: 1, transparent: true, opacity: 0.85 })); f.rotation.x = -Math.PI / 2; f.position.set(x, 0.09, z); group.add(f); };
  const banks = (zFront: number, zBack: number) => {
    for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 60, z = r() > 0.5 ? zFront + r() * 0.6 : zBack - r() * 0.6; const rock = mesh(new THREE.DodecahedronGeometry(0.25 + r() * 0.35, 0), paint('stone', '#8f8a80'), x, 0.1, z, r() * 3); rock.scale.y = 0.6; group.add(rock); }
    for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 50, z = zFront + 0.2 - r() * 0.5; const reed = cyl(0.015, 0.02, 0.8 + r() * 0.6, paint('plain', '#4f8a3a'), x, 0.45, z, 4); reed.rotation.z = (r() - 0.5) * 0.3; group.add(reed); if (r() > 0.6) group.add(cyl(0.04, 0.04, 0.18, paint('plain', '#7a4a2a'), x, 0.95, z, 6)); }
  };
  let interior = false;

  switch (set) {
    case 'room3': interior = true; buildRoom3(group, spec); break;
    case 'street3': buildStreet3(group, seed); break;
    case 'town_street':
      ground(group, 'cobble', '#b8ad98', 200, 70);
      for (let i = -3; i <= 3; i++) add({ type: 'house', position: [i * 4.6, 0, -8.6] });
      for (let i = 0; i < 3; i++) for (const side of [-1, 1]) add({ type: 'house', position: [side * (11 + i * 4.6), 0, -1.4], rotation: [0, -side * Math.PI / 2, 0] });
      for (const x of [-7, 7]) add({ type: 'lamp', position: [x, 0, -5.8] });
      hills(group, '#5aa35a', seed);
      break;
    case 'town_square':
      ground(group, 'cobble', '#c4b8a1', 200, 70);
      add({ type: 'church', position: [0, 0, -18], color: '#e0d6bf' });
      for (let i = -3; i <= 3; i++) if (Math.abs(i) > 0) add({ type: 'house', position: [i * 4.7, 0, -11.5] });
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) add({ type: 'house', position: [side * 14.5, 0, -7 + i * 4.6], rotation: [0, -side * Math.PI / 2, 0] });
      add({ type: 'stall', position: [-8.5, 0, -6.5], color: '#d6443f' });
      add({ type: 'stall', position: [8.5, 0, -6.5], color: '#3f7fd6' });
      hills(group, '#5aa35a', seed);
      break;
    case 'room': {
      interior = true;
      const wall = spec.wall || '#efc66a';
      const floor = spec.floor || 'wood';
      ground(group, floor === 'checker' ? 'checker' : floor === 'carpet' ? 'carpet' : floor === 'stone' ? 'stone' : 'wood', floor === 'checker' ? '#e9e4d4' : undefined, 200, floor === 'checker' ? 100 : 60);
      const W = 13, D = 11, H = 4.4;
      const wallMat = paint('plaster', wall, 3, 1);
      const skirt = paint('plain', '#f4ecd8');
      group.add(box(W, H, 0.3, wallMat, 0, H / 2, -D / 2));
      for (const side of [-1, 1]) {
        group.add(box(0.3, H, D + 8, wallMat, side * W / 2, H / 2, -1 + 3));
        group.add(box(0.06, 0.26, D + 8, skirt, side * (W / 2 - 0.18), 0.13, 3));
      }
      group.add(box(W, 0.26, 0.06, skirt, 0, 0.13, -D / 2 + 0.18));
      group.add(box(W, 0.2, D + 8, paint('plaster', '#f6f0df', 2, 2), 0, H + 0.1, 3));
      for (const x of [-3.4, 3.4]) windowPane(group, x, 2.4, -D / 2 + 0.17, 1.5, 1.5);
      break;
    }
    case 'stadium2':
      buildStadium2(group);
      break;
    case 'field':
      ground(group, 'grass', '#6dbb4f', 200, 60);
      hills(group, '#5aa94f', seed, -36);
      for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1) add({ type: 'fence', position: [i * 4.1, 0, -7.5] });
      for (let i = 0; i < 16; i++) add({ type: 'flowers', position: [(r() - 0.5) * 34, 0, -5 - r() * 14] });
      for (let i = 0; i < 7; i++) { const x = (i - 3) * 8 + r() * 3; add({ type: 'tree', position: [x, 0, -16 - r() * 12] }); }
      break;
    case 'forest':
      ground(group, 'grass', '#57a549', 200, 60);
      hills(group, '#3f8a4c', seed, -32);
      for (let i = 0; i < 34; i++) {
        const x = (r() - 0.5) * 48, z = -7 - r() * 26;
        add({ type: r() > 0.5 ? 'tree' : 'pine', position: [x, 0, z], scale: 1 + r() * 0.5 });
      }
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) add({ type: r() > 0.5 ? 'tree' : 'pine', position: [side * (8 + r() * 8), 0, -6 + i * 3], scale: 1 + r() * 0.4 });
      for (let i = 0; i < 8; i++) add({ type: 'bush', position: [(r() - 0.5) * 22, 0, -5 - r() * 3] });
      break;
    case 'river':
      ground(group, 'grass', '#68b64c', 200, 60);
      group.add(new THREE.Group());
      { const trench = strip(group, 'dirt', '#8f7350', 0, -6, 200, 7.4, 0.012, 40, 2); trench.receiveShadow = true; }
      addWater(0, -6, 200, 6);
      foam(0, -3.15, 200); foam(0, -8.85, 200);
      banks(-3.0, -9.0);
      for (let i = 0; i < 10; i++) { const pad = cyl(0.25, 0.25, 0.02, paint('plain', '#5c9a4a'), (r() - 0.5) * 30, 0.08, -3.6 - r() * 1.5, 10); group.add(pad); }
      hills(group, '#54a350', seed);
      for (let i = 0; i < 12; i++) add({ type: 'tree', position: [(i - 6) * 7 + r() * 3, 0, -14 - r() * 8] });
      for (let i = 0; i < 4; i++) add({ type: 'house', position: [-18 + i * 11, 0, -22 - r() * 5] });
      break;
    case 'sea':
      ground(group, 'sand', '#e6c67f', 200, 60);
      addWater(0, -105, 400, 200);
      foam(0, -5.1, 400); foam(0, -6.2, 400);
      for (let i = 0; i < 14; i++) { const shell = mesh(new THREE.DodecahedronGeometry(0.12 + r() * 0.2, 0), paint('stone', '#d9cbb0'), (r() - 0.5) * 30, 0.05, -1 - r() * 3.5, r() * 3); shell.scale.y = 0.5; group.add(shell); }
      break;
    case 'ship_deck': {
      // Standing on a ship at sea: the deck is the floor at y=0, water on every side, nothing that reads as land.
      addWater(0, 0, 400, 400, undefined, -1.4);
      const plank = paint('wood', '#b98d58', 4, 8), dark = paint('wood', '#6d3e23');
      group.add(box(9, 0.3, 18, plank, 0, -0.15, -2));
      for (const x of [-4.5, 4.5]) { group.add(box(0.25, 0.9, 18, dark, x, 0.45, -2)); for (let z = -10; z <= 6; z += 2) group.add(box(0.14, 1.0, 0.14, dark, x, 0.5, z)); }
      group.add(box(9.2, 1.2, 0.3, dark, 0, 0.6, -11));
      const sail = paint('plaster', '#f6efdb'); sail.side = THREE.DoubleSide;
      group.add(cyl(0.16, 0.22, 11, dark, 0, 5.5, -6, 10));
      for (const y of [4.5, 8]) { const yard = cyl(0.07, 0.07, 6, dark, 0, y, -6, 6); yard.rotation.z = Math.PI / 2; group.add(yard); const s2 = box(5.2, 2.6, 0.06, sail, 0, y - 1.35, -5.9); group.add(s2); }
      for (let i = 0; i < 4; i++) add({ type: i % 2 ? 'crate' : 'barrel', position: [i < 2 ? -3.6 : 3.6, 0, -3 - (i % 2) * 1.2] });
      add({ type: 'cannon', position: [3.4, 0, -6.5], rotation: [0, Math.PI, 0] });
      break;
    }
    case 'snow_field':
      ground(group, 'snow', '#eef5fb', 200, 40);
      hills(group, '#dbe9f5', seed, -38);
      for (let i = 0; i < 22; i++) add({ type: 'pine', position: [(r() - 0.5) * 50, 0, -8 - r() * 24], scale: 0.9 + r() * 0.6, color: '#3c7f6c' });
      break;
    case 'battlefield':
      ground(group, 'dirt', '#a97f55', 200, 50);
      hills(group, '#7e8a5a', seed, -36);
      for (let i = 0; i < 16; i++) add({ type: 'rock', position: [(r() - 0.5) * 32, 0, -5 - r() * 18] });
      for (let i = 0; i < 5; i++) add({ type: 'fence', position: [(r() - 0.5) * 30, 0, -7 - r() * 14], rotation: [0, r() * 0.9, 0.12] });
      break;
    case 'desert':
      ground(group, 'sand', '#e7c070', 200, 50);
      hills(group, '#dcae5c', seed, -30);
      for (let i = 0; i < 9; i++) add({ type: 'rock', position: [(r() - 0.5) * 34, 0, -7 - r() * 16], color: '#c28a54' });
      break;
    default:
      ground(group, 'grass', '#6dbb4f', 200, 60);
  }

  for (const [i, p] of (spec.props || []).entries()) {
    const g = placeProp(p, seed * 31 + i);
    group.add(g);
    if (p.id) props.set(p.id, g);
  }
  const spinners: THREE.Object3D[] = [];
  const practicals: Practical[] = [], glows = new Set<THREE.MeshStandardMaterial>(), skies = new Set<THREE.MeshStandardMaterial>();
  group.traverse(obj => {
    if (obj.name === 'spin') spinners.push(obj);
    if (obj.userData.practical) practicals.push({ obj, ...obj.userData.practical });
    const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.userData?.glow) glows.add(m);
    if (m?.userData?.sky) skies.add(m);
  });
  return { group, water, waves, spinners, props, interior, practicals, glows: [...glows], skies: [...skies] };
}
