import * as THREE from 'three';
import { armsFor, SPRITE_SCALE, type CastSpec, type DrawState } from './character';

// The 3D cartoon character from the reference: a ball for a head with a painted face decal,
// a bean for a body, thin stick limbs and simple hats. Soft shading, ink outlines from the post pass.
const H = 1.8;
const HEAD_R = 0.36; // Flat explainer 3: big heads, about 40% of the figure, so faces read at a glance.
const HIP_Y = 0.66;
const BODY_TOP = 1.2;
const HEAD_Y = BODY_TOP + HEAD_R * 0.88;
const SHOULDER_Y = 1.1, SHOULDER_X = 0.205;
const BODY_PROFILE: [number, number][] = [[0, 0], [0.19, 0.01], [0.215, 0.12], [0.205, 0.32], [0.17, 0.5], [0.12, 0.6], [0, 0.62]];
const BODY_BASE = HIP_Y - 0.08;
// Radius of the bean body at a world height, so nothing is placed inside it.
function bodyRadius(y: number) {
  const local = y - BODY_BASE;
  if (local <= 0 || local >= 0.62) return 0;
  for (let i = 1; i < BODY_PROFILE.length; i++) {
    const [r1, y1] = BODY_PROFILE[i], [r0, y0] = BODY_PROFILE[i - 1];
    if (local <= y1) return r0 + ((r1 - r0) * (local - y0)) / Math.max(1e-6, y1 - y0);
  }
  return 0;
}
// Keeps a limb point outside the body: arms swing around the torso, never through it.
function outsideBody(p: THREE.Vector3, margin = 0.045) {
  const need = bodyRadius(p.y) + margin, d = Math.hypot(p.x, p.z);
  if (need <= margin || d >= need) return p;
  if (d < 1e-4) { p.z = need; return p; }
  p.x *= need / d; p.z *= need / d;
  return p;
}
const LIMB_R = 0.024;
const HEAD_PX = SPRITE_SCALE.FIGURE_HEIGHT / 3.5; // Size of a head in the 2D pose library.
const ARM_SCALE = (HEAD_R * 2) / HEAD_PX * 0.82;
const INK = '#1d1820';

const Y = new THREE.Vector3(0, 1, 0);
const geo = {
  limb: new THREE.CylinderGeometry(1, 1, 1, 8),
  ball: new THREE.SphereGeometry(1, 24, 16),
  // The face cap covers the front of the head; its UVs span the decal canvas.
  face: new THREE.SphereGeometry(HEAD_R * 1.004, 28, 20, Math.PI / 2 - 1.05, 2.1, Math.PI / 2 - 1.05, 2.1),
  body: new THREE.LatheGeometry([[0, 0], [0.19, 0.01], [0.215, 0.12], [0.205, 0.32], [0.17, 0.5], [0.12, 0.6], [0, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 32),
  pants: new THREE.LatheGeometry([[0, 0], [0.196, 0.01], [0.221, 0.12], [0.216, 0.17], [0, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)), 24),
  belt: new THREE.TorusGeometry(0.205, 0.022, 8, 28),
  ring: new THREE.CylinderGeometry(1, 1, 1, 28),
  box: new THREE.BoxGeometry(1, 1, 1),
};
const materials = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, lift = 0) {
  const key = `${color}:${lift}`;
  let m = materials.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, emissive: color, emissiveIntensity: lift }); materials.set(key, m); }
  return m;
}
function part(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function segment(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius = LIMB_R) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const length = Math.max(0.001, dir.length());
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(Y, dir.divideScalar(length));
  m.scale.set(radius, length, radius);
}

// Reference face: outlined white eyes with dark pupils, thick curved brows, a small mouth.
// Expressions stay inside one gentle family; the reference never uses X eyes or gaping mouths.
type FaceShape = { brow: number; browLift: number; worried?: boolean; lid: number; pupil: number; look?: number; mouth: 'smile' | 'grin' | 'frown' | 'flat' | 'o' | 'smirk' | 'wavy' | 'calm' | 'teeth'; mouthSize?: number; sweat?: boolean; oneBrow?: boolean; closed?: boolean; extras?: string[] };
const FACES: Record<string, FaceShape> = {
  neutral: { brow: 0, browLift: 0, lid: 0.95, pupil: 1, mouth: 'calm', mouthSize: 0.7 },
  hungry: { brow: 0.3, browLift: 0.04, worried: true, lid: 0.95, pupil: 1.1, look: 0.25, mouth: 'o', mouthSize: 0.4, extras: ['drool'] },
  thirsty: { brow: 0.3, browLift: 0, worried: true, lid: 0.7, pupil: 1, mouth: 'flat', mouthSize: 0.6, extras: ['bags', 'pale'] },
  tasting: { brow: 0, browLift: 0.06, lid: 0, pupil: 1, mouth: 'smile', mouthSize: 1.05, closed: true, extras: ['blush'] },
  disgusted: { brow: 0.3, browLift: 0, oneBrow: true, lid: 0.75, pupil: 1, mouth: 'wavy', extras: ['green'] },
  furious: { brow: 0.6, browLift: -0.06, lid: 0.8, pupil: 0.8, mouth: 'frown', mouthSize: 1.1, extras: ['vein', 'red'] },
  pain: { brow: 0.5, browLift: 0.04, worried: true, lid: 0.3, pupil: 1, mouth: 'wavy', extras: ['tears'] },
  cold: { brow: 0.3, browLift: 0.03, worried: true, lid: 0.9, pupil: 0.95, mouth: 'wavy', mouthSize: 0.7, extras: ['blue'] },
  hot: { brow: 0.2, browLift: 0, worried: true, lid: 0.7, pupil: 1, mouth: 'o', mouthSize: 0.5, extras: ['drops', 'red'] },
  exhausted: { brow: 0.2, browLift: -0.02, worried: true, lid: 0.45, pupil: 1, mouth: 'flat', extras: ['bags'] },
  dizzy: { brow: 0, browLift: 0.04, lid: 1, pupil: 0.6, mouth: 'wavy', extras: ['spiral'] },
  love: { brow: 0, browLift: 0.08, lid: 1, pupil: 1.2, mouth: 'smile', extras: ['blush'] },
  proud: { brow: 0.1, browLift: 0.02, lid: 0.7, pupil: 1, mouth: 'smirk' },
  embarrassed: { brow: 0.3, browLift: 0.03, worried: true, lid: 0.85, pupil: 1, look: -0.5, mouth: 'wavy', mouthSize: 0.6, extras: ['blush'] },
  relieved: { brow: 0, browLift: 0.04, lid: 0, pupil: 1, mouth: 'smile', mouthSize: 0.8, closed: true },
  happy: { brow: 0, browLift: 0.05, lid: 1, pupil: 1, mouth: 'smile' },
  laughing: { brow: 0, browLift: 0.08, lid: 0, pupil: 1, mouth: 'grin', closed: true },
  whistling: { brow: 0, browLift: 0.06, lid: 0.85, pupil: 1, look: 0.4, mouth: 'o', mouthSize: 0.5 },
  nervous: { brow: 0.35, browLift: 0.05, worried: true, lid: 1, pupil: 0.8, mouth: 'wavy', sweat: true },
  shocked: { brow: 0, browLift: 0.14, lid: 1.15, pupil: 0.65, mouth: 'o', mouthSize: 0.8 },
  scared: { brow: 0.4, browLift: 0.1, worried: true, lid: 1.1, pupil: 0.7, mouth: 'o', mouthSize: 0.6 },
  angry: { brow: 0.45, browLift: -0.04, lid: 0.85, pupil: 1, mouth: 'frown' },
  sad: { brow: 0.45, browLift: 0.02, worried: true, lid: 0.9, pupil: 1.05, look: 0.3, mouth: 'frown', mouthSize: 0.7 },
  smug: { brow: 0.1, browLift: 0, lid: 0.55, pupil: 1, look: -0.3, mouth: 'smirk' },
  confused: { brow: 0, browLift: 0.04, oneBrow: true, lid: 1, pupil: 0.9, mouth: 'flat' },
  sleepy: { brow: 0, browLift: -0.02, lid: 0.35, pupil: 1, mouth: 'flat', mouthSize: 0.5 },
  determined: { brow: 0.25, browLift: -0.03, lid: 0.9, pupil: 1, mouth: 'flat' },
  dead: { brow: 0.2, browLift: 0, worried: true, lid: 0, pupil: 1, mouth: 'flat', closed: true },
  // Flat explainer 3 additions: bigger, toothier acting faces that read in a split second.
  grin: { brow: 0, browLift: 0.06, lid: 0.9, pupil: 1, mouth: 'teeth' },
  sly: { brow: 0.25, browLift: -0.02, lid: 0.5, pupil: 1, look: 0.6, mouth: 'smirk', mouthSize: 1.1 },
  knowing: { brow: 0.1, browLift: 0.02, oneBrow: true, lid: 0.6, pupil: 1, look: -0.2, mouth: 'smirk', mouthSize: 0.8 },
  excited: { brow: 0, browLift: 0.12, lid: 1.1, pupil: 1.15, mouth: 'teeth', mouthSize: 1.1 },
  innocent: { brow: 0.2, browLift: 0.08, worried: true, lid: 1, pupil: 1.2, look: 0.5, mouth: 'smile', mouthSize: 0.5 },
  surprised: { brow: 0, browLift: 0.12, lid: 1.1, pupil: 0.8, mouth: 'o', mouthSize: 0.6 },
  terrified: { brow: 0.5, browLift: 0.14, worried: true, lid: 1.2, pupil: 0.5, mouth: 'teeth', mouthSize: 0.9, sweat: true },
  panicked: { brow: 0.5, browLift: 0.1, worried: true, lid: 1.15, pupil: 0.55, mouth: 'o', mouthSize: 1.0, extras: ['drops'] },
  worried: { brow: 0.4, browLift: 0.04, worried: true, lid: 0.95, pupil: 0.95, mouth: 'frown', mouthSize: 0.6 },
  guilty: { brow: 0.35, browLift: 0.02, worried: true, lid: 0.8, pupil: 1, look: -0.7, mouth: 'wavy', mouthSize: 0.6, sweat: true },
  sheepish: { brow: 0.3, browLift: 0.04, worried: true, lid: 0.75, pupil: 1, look: -0.4, mouth: 'teeth', mouthSize: 0.7, extras: ['blush'] },
  crying: { brow: 0.5, browLift: 0.04, worried: true, lid: 0.3, pupil: 1, mouth: 'frown', mouthSize: 1.0, closed: true, extras: ['tears'] },
  pleading: { brow: 0.5, browLift: 0.08, worried: true, lid: 1.05, pupil: 1.3, mouth: 'frown', mouthSize: 0.5 },
  annoyed: { brow: 0.3, browLift: -0.03, lid: 0.6, pupil: 1, look: 0.3, mouth: 'flat' },
  suspicious: { brow: 0.35, browLift: -0.04, lid: 0.45, pupil: 1, look: 0.7, mouth: 'flat', mouthSize: 0.6 },
  skeptical: { brow: 0.15, browLift: 0, oneBrow: true, lid: 0.7, pupil: 1, mouth: 'smirk', mouthSize: 0.6 },
  thinking: { brow: 0.1, browLift: 0.04, oneBrow: true, lid: 0.85, pupil: 1, look: 0.8, mouth: 'flat', mouthSize: 0.5 },
  'evil-grin': { brow: 0.55, browLift: -0.05, lid: 0.6, pupil: 0.9, mouth: 'teeth', mouthSize: 1.2 },
  deadpan: { brow: 0, browLift: -0.02, lid: 0.5, pupil: 1, mouth: 'flat', mouthSize: 0.8 },
  bored: { brow: 0, browLift: -0.03, lid: 0.45, pupil: 1, look: 0.5, mouth: 'flat', mouthSize: 0.6, extras: ['bags'] },
};
export const FACE_NAMES = Object.keys(FACES);
export function drawReferenceFace(ctx: CanvasRenderingContext2D, expression: string, blinking: boolean, gaze = 0, lidScale = 1, talk = 0) {
  const r = HEAD_PX / 2, F = FACES[expression] || FACES.neutral, ink = '#1a1620', extras = new Set(F.extras || []);
  const look = Math.max(-1, Math.min(1, (F.look || 0) + gaze));
  // Colour washes go under the features: pale, green, blue, red.
  const wash: Record<string, string> = { pale: 'rgba(170,200,170,0.22)', green: 'rgba(120,190,110,0.28)', blue: 'rgba(120,160,235,0.28)', red: 'rgba(235,90,80,0.2)' };
  for (const [key, colour] of Object.entries(wash)) if (extras.has(key)) { ctx.beginPath(); ctx.arc(0, key === 'red' ? 0.25 * r : 0, 1.4 * r, 0, Math.PI * 2); ctx.fillStyle = colour; ctx.fill(); }
  const line = (w: number) => { ctx.lineWidth = w * r; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };
  const eyeY = -0.02 * r, rx = 0.165 * r, ry = 0.2 * r;
  for (const side of [-1, 1]) {
    const ex = side * 0.29 * r;
    const lidv = F.lid * lidScale;
    if (blinking || F.closed || lidv <= 0.05) {
      ctx.beginPath(); ctx.moveTo(ex - rx, eyeY); ctx.quadraticCurveTo(ex, eyeY + (F.mouth === 'grin' || F.mouth === 'smile' ? -0.12 : 0.08) * r, ex + rx, eyeY); line(0.045);
    } else {
      const open = Math.min(1.15, lidv);
      ctx.save(); ctx.beginPath(); ctx.ellipse(ex, eyeY, rx * (open > 1 ? 1.06 : 1), ry * open, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill(); line(0.04); ctx.clip();
      const pr = 0.085 * r * F.pupil, px = ex + look * 0.08 * r - side * 0.025 * r, py = eyeY + 0.03 * r;
      if (extras.has('spiral')) {
        ctx.beginPath(); for (let k = 0; k <= 40; k++) { const a = k * 0.5, rr = (k / 40) * rx * 0.85; ctx.lineTo(ex + Math.cos(a * side) * rr, eyeY + Math.sin(a * side) * rr); } line(0.025);
      } else {
        ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill();
        ctx.beginPath(); ctx.arc(px - pr * 0.35, py - pr * 0.4, pr * 0.28, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
      }
      if (lidv < 0.95) { ctx.fillStyle = '#f2eee6'; ctx.fillRect(ex - rx * 1.2, eyeY - ry * 1.2, rx * 2.4, ry * (1.2 - lidv * 0.9)); }
      ctx.restore();
    }
    // Thick curved brow; "worried" lifts the inner end, the plain tilt lowers it.
    const lift = (F.browLift + (F.oneBrow && side > 0 ? 0.1 : 0)) * r, tilt = F.brow * 0.11 * r * (F.worried ? -1 : 1);
    const by = eyeY - 0.33 * r - lift;
    ctx.beginPath(); ctx.moveTo(ex - side * 0.14 * r, by + tilt); ctx.quadraticCurveTo(ex, by - 0.07 * r, ex + side * 0.15 * r, by - tilt * 0.4 + 0.02 * r); line(0.065);
  }
  const my = 0.38 * r, w = 0.13 * r * (F.mouthSize ?? 1);
  ctx.beginPath();
  // Talking: the mouth opens on each word, keeping the width of the expression's own mouth.
  if (talk > 0.08) {
    const tw = Math.max(0.09 * r, w * (F.mouth === 'teeth' || F.mouth === 'grin' ? 1.0 : 0.75)), th = (0.05 + 0.17 * talk) * r;
    ctx.ellipse(0, my + 0.03 * r, tw, th, 0, 0, Math.PI * 2); ctx.fillStyle = '#5a1f28'; ctx.fill(); line(0.035);
    ctx.beginPath(); ctx.ellipse(0, my + 0.03 * r + th * 0.5, tw * 0.55, th * 0.38, 0, 0, Math.PI * 2); ctx.fillStyle = '#d9606e'; ctx.fill();
  } else switch (F.mouth) {
    case 'teeth': { // a wide D-shaped grin with a white band of upper teeth
      const tw = w * 1.3, depth = w * 1.45, top = my - 0.04 * r;
      ctx.moveTo(-tw, top); ctx.quadraticCurveTo(0, top + depth * 1.35, tw, top); ctx.closePath();
      ctx.fillStyle = '#5a1f28'; ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-tw, top, tw * 2, depth * 0.42); ctx.restore();
      ctx.beginPath(); ctx.moveTo(-tw, top); ctx.quadraticCurveTo(0, top + depth * 1.35, tw, top); ctx.closePath(); line(0.035);
      break;
    }
    case 'smile': ctx.moveTo(-w, my); ctx.quadraticCurveTo(0, my + w * 0.9, w, my); line(0.04); break;
    case 'calm': ctx.moveTo(-w * 0.7, my + 0.01 * r); ctx.quadraticCurveTo(0, my + w * 0.25, w * 0.7, my + 0.01 * r); line(0.038); break;
    case 'grin': ctx.moveTo(-w * 1.2, my - 0.02 * r); ctx.quadraticCurveTo(0, my + w * 1.5, w * 1.2, my - 0.02 * r); ctx.closePath(); ctx.fillStyle = '#7a2a33'; ctx.fill(); line(0.035); break;
    case 'frown': ctx.moveTo(-w, my + 0.05 * r); ctx.quadraticCurveTo(0, my - w * 0.7, w, my + 0.05 * r); line(0.04); break;
    case 'flat': ctx.moveTo(-w * 0.8, my + 0.02 * r); ctx.lineTo(w * 0.8, my + 0.02 * r); line(0.04); break;
    case 'o': ctx.ellipse(0, my + 0.03 * r, w * 0.45, w * 0.6, 0, 0, Math.PI * 2); ctx.fillStyle = '#5a1f28'; ctx.fill(); line(0.035); break;
    case 'smirk': ctx.moveTo(-w * 0.7, my + 0.03 * r); ctx.quadraticCurveTo(w * 0.2, my + 0.08 * r, w * 0.9, my - 0.05 * r); line(0.04); break;
    case 'wavy': ctx.moveTo(-w, my); for (let i = 1; i <= 4; i++) ctx.lineTo(-w + (2 * w * i) / 4, my + (i % 2 ? 0.035 : -0.01) * r); line(0.035); break;
  }
  if (F.sweat) { ctx.beginPath(); ctx.ellipse(0.62 * r, -0.3 * r, 0.05 * r, 0.075 * r, 0, 0, Math.PI * 2); ctx.fillStyle = '#7cc8f0'; ctx.fill(); line(0.02); }
  const drop = (x: number, y: number, s = 1) => { ctx.beginPath(); ctx.ellipse(x, y, 0.045 * r * s, 0.07 * r * s, 0, 0, Math.PI * 2); ctx.fillStyle = '#7cc8f0'; ctx.fill(); line(0.018); };
  if (extras.has('drops')) { drop(0.62 * r, -0.32 * r); drop(-0.6 * r, -0.12 * r, 0.8); }
  if (extras.has('drool')) drop(0.16 * r, my + 0.1 * r, 0.8);
  if (extras.has('blush')) for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * 0.44 * r, 0.2 * r, 0.12 * r, 0.06 * r, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,110,120,0.55)'; ctx.fill(); }
  if (extras.has('bags')) for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(side * 0.29 * r - 0.12 * r, eyeY + 0.25 * r); ctx.quadraticCurveTo(side * 0.29 * r, eyeY + 0.32 * r, side * 0.29 * r + 0.12 * r, eyeY + 0.25 * r); ctx.lineWidth = 0.025 * r; ctx.strokeStyle = 'rgba(90,70,100,0.6)'; ctx.stroke(); }
  if (extras.has('tears')) for (const side of [-1, 1]) { ctx.beginPath(); ctx.roundRect(side * 0.29 * r - 0.035 * r, eyeY + 0.12 * r, 0.07 * r, 0.38 * r, 0.035 * r); ctx.fillStyle = 'rgba(110,190,240,0.85)'; ctx.fill(); }
  if (extras.has('vein')) { // the cartoon anger mark: four short curved strokes on the forehead
    const vx = 0.5 * r, vy = -0.55 * r, q = 0.07 * r;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(vx + sx * q * 0.3, vy + sy * q * 1.2); ctx.quadraticCurveTo(vx + sx * q * 0.2, vy + sy * q * 0.2, vx + sx * q * 1.2, vy + sy * q * 0.3); ctx.lineWidth = 0.03 * r; ctx.strokeStyle = '#d23a3a'; ctx.stroke(); }
  }
}

function drawDecal(ctx: CanvasRenderingContext2D, spec: CastSpec, s: DrawState) {
  const size = ctx.canvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  // The cap spans 2.1 radians; scale the 2D face so features sit at their true size on the ball.
  const k = (size / 2.1) / (HEAD_PX / 2);
  ctx.translate(size / 2, size / 2); ctx.scale(k, k);
  drawReferenceFace(ctx, s.swapBlink ? 'neutral' : s.expression, !!s.swapBlink || s.time === 0, s.look ?? 0, s.time === 0.5 ? 0.5 : 1, s.swapBlink ? 0 : s.talk ?? 0);
  const r = HEAD_PX / 2, acc = new Set(spec.accessories || []);
  const ink = '#17141f', hair = spec.hairColor || '#4a3024';
  const stroke = (w: number) => { ctx.lineWidth = w; ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); };
  if (acc.has('moustache')) {
    ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(0, r * 0.27);
    ctx.quadraticCurveTo(-r * 0.34, r * 0.22, -r * 0.5, r * 0.42); ctx.quadraticCurveTo(-r * 0.14, r * 0.42, 0, r * 0.35);
    ctx.quadraticCurveTo(r * 0.14, r * 0.42, r * 0.5, r * 0.42); ctx.quadraticCurveTo(r * 0.34, r * 0.22, 0, r * 0.27); ctx.fill(); stroke(3);
  }
  if (acc.has('glasses')) {
    for (const dx of [-0.36, 0.36]) { ctx.beginPath(); ctx.ellipse(dx * r, -r * 0.08, r * 0.2, r * 0.2, 0, 0, Math.PI * 2); stroke(5); }
    ctx.beginPath(); ctx.moveTo(-r * 0.16, -r * 0.08); ctx.lineTo(r * 0.16, -r * 0.08); stroke(4);
  }
  ctx.restore();
}

function hat(spec: CastSpec, head: THREE.Object3D) {
  const c = spec.hatColor || '#2d3146', m = mat(c), r = HEAD_R;
  const at = (mesh: THREE.Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number) => { mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); return mesh; };
  switch (spec.hat) {
    case 'cap':
      at(part(geo.ball, m, head), 0, r * 0.42, -r * 0.2, r * 1.06, r * 0.66, r * 1.0);
      at(part(geo.ring, m, head), 0, r * 0.52, r * 0.7, r * 0.55, 0.02, r * 0.45);
      break;
    case 'helmet': case 'hard_hat': {
      const hm = mat(spec.hatColor || (spec.hat === 'hard_hat' ? '#f2c230' : '#d8c27a'));
      at(part(geo.ball, hm, head), 0, r * 0.45, -r * 0.08, r * 1.1, r * 0.72, r * 1.08);
      at(part(geo.ring, hm, head), 0, r * 0.48, 0, r * 1.75, 0.025, r * 1.75);
      break;
    }
    case 'top_hat': case 'shako': case 'chef': {
      const tall = spec.hat === 'shako' ? 0.34 : spec.hat === 'chef' ? 0.24 : 0.42;
      const hm = spec.hat === 'chef' ? mat('#fbf8f0', 0.15) : m;
      at(part(geo.ring, hm, head), 0, r * 0.75 + tall / 2, -0.02, r * (spec.hat === 'shako' ? 0.85 : 0.72), tall, r * (spec.hat === 'shako' ? 0.85 : 0.72));
      if (spec.hat === 'top_hat') at(part(geo.ring, m, head), 0, r * 0.75, -0.02, r * 1.25, 0.02, r * 1.25);
      if (spec.hat === 'shako') {
        at(part(geo.ring, mat('#1d1d26'), head), 0, r * 0.74, r * 0.25, r * 0.7, 0.02, r * 0.55);
        at(part(geo.ball, mat('#e8c655', 0.1), head), 0, r * 0.75 + tall * 0.55, r * 0.85, 0.06, 0.06, 0.02);
      }
      if (spec.hat === 'chef') at(part(geo.ball, hm, head), 0, r * 0.75 + tall + 0.05, -0.02, r * 0.9, r * 0.5, r * 0.9);
      break;
    }
    case 'bicorne': case 'tricorn':
      at(part(geo.ball, m, head), 0, r * 0.72, -0.01, r * (spec.hat === 'bicorne' ? 1.6 : 1.35), r * 0.42, r * (spec.hat === 'bicorne' ? 0.7 : 1.25));
      if (spec.hat === 'bicorne') at(part(geo.ball, mat('#e8c655', 0.1), head), 0, r * 0.8, r * 0.62, 0.05, 0.05, 0.02);
      break;
    case 'crown':
      at(part(geo.ring, mat(spec.hatColor || '#e8c655', 0.1), head), 0, r * 0.88, 0, r * 0.7, 0.14, r * 0.7);
      break;
    case 'cowboy':
      at(part(geo.ball, mat(spec.hatColor || '#8c5a2e'), head), 0, r * 0.62, 0, r * 0.82, r * 0.7, r * 0.82);
      at(part(geo.ring, mat(spec.hatColor || '#8c5a2e'), head), 0, r * 0.55, 0, r * 1.8, 0.025, r * 1.8);
      break;
    case 'headband': {
      const band = part(new THREE.TorusGeometry(r * 1.0, 0.025, 8, 28), mat(spec.hatColor || '#f4f1e8'), head);
      band.rotation.x = Math.PI / 2; band.position.y = r * 0.42;
      break;
    }
    case 'nightcap': { // a soft cone that flops to one side, with a pom-pom
      const cm = mat(spec.hatColor || '#c8423b');
      at(part(geo.ball, cm, head), 0, r * 0.45, -r * 0.12, r * 1.04, r * 0.62, r * 1.0);
      const tip = part(new THREE.ConeGeometry(r * 0.62, r * 1.5, 18), cm, head); tip.position.set(r * 0.42, r * 1.05, -r * 0.2); tip.rotation.z = -1.0;
      at(part(geo.ball, mat('#fbf8f0', 0.15), head), r * 1.12, r * 1.18, -r * 0.2, r * 0.2, r * 0.2, r * 0.2);
      at(part(geo.ring, mat('#fbf8f0', 0.15), head), 0, r * 0.48, -r * 0.05, r * 1.04, 0.06, r * 1.0);
      break;
    }
    case 'bowler':
      at(part(geo.ball, m, head), 0, r * 0.7, -0.01, r * 0.82, r * 0.62, r * 0.82);
      at(part(geo.ring, m, head), 0, r * 0.62, -0.01, r * 1.3, 0.02, r * 1.3);
      at(part(geo.ring, mat('#5a2a2a'), head), 0, r * 0.7, -0.01, r * 0.84, 0.045, r * 0.84);
      break;
    case 'beret': { const b = at(part(geo.ball, m, head), r * 0.12, r * 0.78, -r * 0.05, r * 1.0, r * 0.32, r * 0.95); b.rotation.z = -0.22; break; }
    case 'bandana':
      at(part(geo.ball, mat(spec.hatColor || '#c8362d'), head), 0, r * 0.4, -r * 0.2, r * 1.05, r * 0.7, r * 0.98);
      break;
  }
}

function hair(spec: CastSpec, head: THREE.Object3D) {
  const style = spec.hair || 'none';
  if (style === 'none') return;
  const m = mat(spec.hairColor || '#3a2a20'), r = HEAD_R;
  const cap = (y: number, sx: number, sy: number, sz: number, z = 0) => { const p = part(geo.ball, m, head); p.position.set(0, y, z); p.scale.set(sx, sy, sz); return p; };
  if (style === 'bald_ring') { cap(-r * 0.02, r * 1.02, r * 0.45, r * 1.0, -r * 0.08); return; }
  // Set back so the head shows through in front: hair covers the crown and back, never the eyes.
  cap(r * 0.36, r * 1.05, r * 0.78, r * 0.98, -r * 0.24);
  if (style === 'messy') for (const [x, z] of [[-0.5, -0.1], [0.2, 0.05], [0.55, -0.25], [-0.1, -0.6]]) { const tuft = cap(r * 0.75, r * 0.28, r * 0.24, r * 0.28); tuft.position.x = x * r; tuft.position.z = z * r; }
  if (style === 'long') cap(-r * 0.4, r * 0.96, r * 1.1, r * 0.48, -r * 0.72); // Hangs behind the head, never under the chin.
  if (style === 'bun') cap(r * 0.65, r * 0.38, r * 0.38, r * 0.38, -r * 0.75);
}

export class CartoonRig {
  readonly group = new THREE.Group();
  private root = new THREE.Group();
  private head = new THREE.Group();
  private face: THREE.Mesh;
  private faceCanvas = document.createElement('canvas');
  private faceTexture: THREE.CanvasTexture;
  private faceKey = '';
  private limbs: Record<'lu' | 'll' | 'ru' | 'rl' | 'lt' | 'ls' | 'rt' | 'rs', THREE.Mesh>;
  private hands: THREE.Mesh[];
  private feet: THREE.Mesh[];
  private body: THREE.Mesh;

  constructor(private spec: CastSpec, private simple = false) {
    this.group.add(this.root);
    const outfit = spec.outfit || '#3b6fc4', skin = spec.skin || '#f7f3ea';
    const limbColor = mat(spec.legs || '#5a3a26');
    this.body = part(geo.body, mat(outfit), this.root);
    this.body.position.y = HIP_Y - 0.08;
    const trousers = part(geo.pants, mat(spec.legs && spec.legs !== spec.outfit ? spec.legs : '#5b4030'), this.root);
    trousers.position.y = HIP_Y - 0.08;
    if (!simple) {
      const belt = part(geo.belt, mat(spec.trim && spec.accessories?.includes('apron') ? spec.trim : '#6b2a22'), this.root);
      belt.rotation.x = Math.PI / 2; belt.position.y = HIP_Y + 0.02;
      const buckle = part(geo.box, mat('#e2b84a', 0.1), this.root); buckle.position.set(0, HIP_Y + 0.02, 0.215); buckle.scale.set(0.05, 0.04, 0.02);
    }
    const acc = new Set(spec.accessories || []);
    const trim = mat(spec.trim || '#f2ede2');
    if (acc.has('straps')) for (const side of [-1, 1]) {
      const points: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, y = 1.1 - t * 0.38, R = bodyRadius(y) + 0.006, x = side * (-0.85 + t * 1.7) * R * 0.75;
        points.push(new THREE.Vector3(x, y, Math.sqrt(Math.max(0, R * R - x * x))));
      }
      const strap = part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, 0.016, 6), trim, this.root);
      strap.scale.z = 1;
    }
    if (acc.has('apron')) { const a = part(geo.box, trim, this.root); a.position.set(0, 0.84, 0.19); a.rotation.x = -0.18; a.scale.set(0.24, 0.42, 0.01); }
    if (acc.has('tie')) { const t = part(geo.box, mat(spec.trim || '#c23b3b'), this.root); t.position.set(0, 1.02, 0.15); t.rotation.x = -0.4; t.scale.set(0.05, 0.22, 0.015); }
    const accent = spec.trim && spec.trim !== '#f4ecd8' ? spec.trim : '';
    if (acc.has('bowtie')) for (const side of [-1, 1]) { const b = part(new THREE.ConeGeometry(0.045, 0.1, 10), mat(accent || '#c23b3b'), this.root); b.position.set(side * 0.045, 1.13, 0.13); b.rotation.z = side * Math.PI / 2; }
    if (acc.has('scarf')) { const sm = mat(accent || '#d9a62e'); const ring = part(new THREE.TorusGeometry(0.15, 0.045, 10, 24), sm, this.root); ring.rotation.x = Math.PI / 2; ring.position.y = 1.16; const tail = part(geo.box, sm, this.root); tail.position.set(0.08, 0.98, 0.15); tail.rotation.set(-0.25, 0, 0.12); tail.scale.set(0.07, 0.26, 0.03); }
    if (acc.has('badge')) { const b = part(geo.ball, mat('#e8c655', 0.15), this.root); b.position.set(-0.09, 1.05, 0.15); b.scale.setScalar(0.028); }
    if (acc.has('bag')) { const b = part(geo.box, mat('#9b6a3a'), this.root); b.position.set(0.21, 0.74, 0.06); b.scale.set(0.08, 0.16, 0.18); }
    if (acc.has('cape')) { const c = part(geo.box, mat(spec.trim || '#a42b3a'), this.root); c.position.set(0, 0.82, -0.19); c.rotation.x = 0.12; c.scale.set(0.42, 0.75, 0.02); }
    if (acc.has('rifle')) { const g = part(geo.ring, mat('#5f3b1f'), this.root); g.position.set(0.23, 0.95, 0.02); g.scale.set(0.022, 0.95, 0.022); }

    this.head.position.y = HEAD_Y;
    this.root.add(this.head);
    part(geo.ball, mat(skin, 0.16), this.head).scale.setScalar(HEAD_R);
    this.faceCanvas.width = this.faceCanvas.height = simple ? 256 : 512;
    this.faceTexture = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTexture.colorSpace = THREE.SRGBColorSpace;
    this.faceTexture.anisotropy = 4;
    this.face = new THREE.Mesh(geo.face, new THREE.MeshStandardMaterial({ map: this.faceTexture, transparent: true, roughness: 0.8, depthWrite: false, emissive: '#ffffff', emissiveMap: this.faceTexture, emissiveIntensity: 0.1 }));
    this.face.renderOrder = 1;
    this.head.add(this.face);
    hair(spec, this.head);
    if (acc.has('beard')) { // A 3D chin beard below the mouth: painted on the ball it bent into a grin.
      const beard = part(geo.ball, mat(spec.hairColor || '#4a3024'), this.head);
      beard.position.set(0, -HEAD_R * 0.86, HEAD_R * 0.12); beard.scale.set(HEAD_R * 0.86, HEAD_R * 0.4, HEAD_R * 0.86);
    }
    hat(spec, this.head);

    const limb = (color = limbColor) => part(geo.limb, color, this.root);
    const sleeve = mat(outfit);
    this.limbs = { lu: limb(sleeve), ll: limb(sleeve), ru: limb(sleeve), rl: limb(sleeve), lt: limb(), ls: limb(), rt: limb(), rs: limb() };
    this.hands = [0, 1].map(() => { const h = part(geo.ball, mat(skin, 0.12), this.root); h.scale.setScalar(0.048); return h; });
    this.feet = [0, 1].map(() => { const f = part(geo.ball, mat(INK), this.root); f.scale.set(0.06, 0.045, 0.1); return f; });
  }

  update(s: DrawState) {
    const key = `${s.expression}|${s.swapBlink ? 1 : 0}|${this.blinking(s)}|${Math.round((s.look ?? 0) * 4)}|${Math.round((s.talk ?? 0) * 4)}`;
    if (key !== this.faceKey) {
      this.faceKey = key;
      drawDecal(this.faceCanvas.getContext('2d')!, this.spec, { ...s, time: this.blinking(s) === 1 ? 0 : this.blinking(s) === 0.5 ? 0.5 : 1, seed: 0 });
      this.faceTexture.needsUpdate = true;
    }
    const stepping = s.walk !== 0 || s.pose === 'march';
    const bounce = stepping ? Math.abs(Math.sin(s.walk)) * (s.pose === 'march' ? 0.09 : 0.055) : 0; // measured bob: 3-7% of height
    const sit = s.pose === 'sit' ? 0.3 : 0;
    this.root.position.y = bounce - sit;
    this.root.rotation.set(0, 0, 0);
    if (s.pose === 'fall') { this.root.rotation.z = -Math.min(1, s.time * 2.5) * 1.3 * (s.facing || 1); this.root.position.y += Math.min(1, s.time * 2.5) * 0.25; }
    this.head.rotation.set(s.pose === 'think' ? 0.12 : s.pose === 'slump' ? 0.28 : 0, s.facing * 0.18 + (s.look ?? 0) * 0.25, 0);
    if (s.pose === 'slump') this.root.rotation.x = 0.08;
    if (s.pose === 'shiver') this.root.position.x = Math.sin(s.time * 42) * 0.008;
    // Idle life: a breathing bob and a slow weight-shift sway when standing still, and a small nod while talking.
    if (!stepping && s.pose !== 'fall' && s.pose !== 'sit') { const ph = (s.seed || 0) * 6.283; this.root.position.y += Math.sin(s.time * 2.2 + ph) * 0.008; this.root.rotation.z += Math.sin(s.time * 0.8 + ph) * 0.022; }
    this.head.rotation.x += (s.talk ?? 0) * 0.07;

    // Arms come from the same pose library as the 2D rig, so every pose and its 5-frame blend carry over.
    const arms = armsFor(s.pose, s.time + s.seed, s.walk);
    if (s.poseFrom && s.poseFrom !== s.pose && (s.poseBlend ?? 1) < 1) {
      const from = armsFor(s.poseFrom, s.time + s.seed, s.walk), k = s.poseBlend ?? 1;
      for (const side of ['left', 'right'] as const) arms[side] = arms[side].map((v, i) => from[side][i] + (v - from[side][i]) * k) as typeof arms.left;
    }
    const sides = [['left', -1, this.limbs.lu, this.limbs.ll, this.hands[0]], ['right', 1, this.limbs.ru, this.limbs.rl, this.hands[1]]] as const;
    for (const [name, sign, upper, lower, hand] of sides) {
      const [ex, ey, hx, hy] = arms[name];
      const shoulder = new THREE.Vector3(sign * SHOULDER_X, SHOULDER_Y, 0);
      const forward = (y: number) => (y < 0 ? 0.06 : Math.max(0, 0.18 - Math.abs(y) * ARM_SCALE * 0.3));
      const elbow = outsideBody(new THREE.Vector3(shoulder.x + ex * ARM_SCALE, shoulder.y - ey * ARM_SCALE, forward(ey) * 0.6));
      const wrist = outsideBody(new THREE.Vector3(shoulder.x + hx * ARM_SCALE, shoulder.y - hy * ARM_SCALE, forward(hy)), 0.06);
      segment(upper, shoulder, elbow, 0.03);
      segment(lower, elbow, wrist, 0.027);
      hand.position.copy(wrist);
    }

    const swing = stepping ? Math.sin(s.walk) * 0.17 : 0;
    const lift = (phase: number) => (stepping ? Math.max(0, Math.sin(phase)) * 0.09 : 0);
    const legs = [[-1, swing, lift(s.walk), this.limbs.lt, this.limbs.ls, this.feet[0]], [1, -swing, lift(s.walk + Math.PI), this.limbs.rt, this.limbs.rs, this.feet[1]]] as const;
    for (const [sign, sw, up, thigh, shin, foot] of legs) {
      const hip = new THREE.Vector3(sign * 0.075, HIP_Y, 0);
      let knee: THREE.Vector3, ankle: THREE.Vector3;
      if (s.pose === 'sit') { knee = new THREE.Vector3(sign * 0.09, HIP_Y, 0.3); ankle = new THREE.Vector3(sign * 0.09, HIP_Y - 0.33 + sit * 0.0, 0.32); }
      else { ankle = new THREE.Vector3(sign * 0.08, 0.05 + up - bounce, sw); knee = new THREE.Vector3(sign * 0.078, (HIP_Y + ankle.y) / 2, sw * 0.5 + 0.02); }
      segment(thigh, hip, knee);
      segment(shin, knee, ankle);
      foot.position.set(ankle.x, ankle.y - 0.01, ankle.z + 0.04);
    }
  }

  // Natural blinks: each character on its own irregular rhythm (roughly every 2.5-6 s), sometimes a double blink.
  private blinking(s: DrawState) {
    const hash = (n: number) => { const x = Math.sin(n * 12.9898 + s.seed * 78.233) * 43758.5453; return x - Math.floor(x); };
    // Measured: a blink every 0.5-2.3 s, 4 frames shaped half, shut, shut, half.
    const t = s.time + s.seed * 5.3, period = 1.4, k = Math.floor(t / period), start = k * period + hash(k) * 0.9, d = t - start;
    if (d < 0 || d >= 4 / 30) return 0;
    const f = Math.floor(d * 30); return f === 0 || f === 3 ? 0.5 : 1;
  }

  dispose() {
    this.faceTexture.dispose();
    (this.face.material as THREE.Material).dispose();
  }
}

export const RIG_HEIGHT = H;
