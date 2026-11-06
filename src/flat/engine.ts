import * as THREE from 'three';
import { buildWorld, type BuiltWorld, type WorldSpec } from './props';
import { attachmentWeight } from './attachment-timing.mjs';
import { type CastSpec } from './character';
import { CartoonRig } from './rig';
import { RobloxRig } from './roblox-rig';
import { preloadModels } from './models';
import { CardFigure } from './cards';
// Flat explainer uses Rick-style drawn cards; Flat explainer 2 (the cinema look) uses the 3D cartoon rig.
type Figure = CartoonRig | CardFigure | RobloxRig;
import { FlatPost, type GradeParams } from './post';
import { rng } from './textures';
import { cameraAt } from '../../electron/camera-motion.mjs';
import { cameraForShot, positionAt as roblox2Position } from '../../electron/roblox2-motion.mjs';

type V3 = [number, number, number];
type CameraKey = { cut?: boolean; at?: number; over?: number; position: V3; target: V3; fov?: number; roll?: number };
type TimedValue = { at: number; value: string };
type CharacterMove = { at: number; to: number[]; over: number };
export type FlatCharacter = { lookAt?: string; worldYaw?: number; id: string; cast?: string; position: number[]; facing?: number; expression?: string; pose?: string; speaking?: boolean; expressions?: TimedValue[]; poses?: TimedValue[]; moves?: CharacterMove[]; scale?: number; speaks?: { at: number; end: number }[]; syllables?: number[] };
export type FlatCrowd = { cast: string; origin: number[]; rows: number; cols: number; spacing?: number[]; pose?: string; expression?: string; moves?: CharacterMove[] };
export type FlatFx = { type: string; at?: number; duration?: number; position?: number[]; color?: string; intensity?: number };
export type PropAnim = { id: string; at: number; over: number; position?: number[]; rotation?: number[]; scale?: number[]; count?: number };
export type FlatShot = { direction?: { view:string;move:string;on:string[];duration:number;yaw?:number }; world: string; mood?: string; mode?: 'world' | 'void'; hands?: boolean; camera?: CameraKey[]; focus?: string; characters?: FlatCharacter[]; crowds?: FlatCrowd[]; fx?: FlatFx[]; propAnims?: PropAnim[]; transition?: 'glide' | 'whip' | 'cut' };
type Shot = { id: string; duration: number; flat?: FlatShot };
export type PropAttachment = {prop:string;character:string;world:string;start:number;end:number;hand:'left'|'right';offset?:[number,number,number];pickupDuration?:number};
export type FlatScene = { code?: string; look?: string; kit?: string; style?: string; format?: string; worlds?: Record<string, WorldSpec>; cast?: Record<string, CastSpec>; attachments?: PropAttachment[]; shots: Shot[] };

const GLIDE = 23 / 30; // Measured: moves glide over about 23 frames, slow in and slow out.
const PUSH = 0.07; // Measured: holds keep pushing in about 0.15-0.35% per frame. // Measured: between moves the camera keeps creeping in, and it never stops.
const DISSOLVE = 6 / 30; // Measured: shots join with a 6-frame dissolve that starts on the first word of the new line.
const FLASH = 4 / 30; // Measured: a white 4-frame flash lands right after the hook, over a hard cut into the next shot.
const GLIDE_LIMIT = 1.0; // A longer camera move between shots flies through walls and props, so those shots dissolve instead.
const KICK_FRAMES = 7; // Measured: impact kicks flip sign every frame and decay to nothing over 7 frames.
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type Mood = { key: string; intensity: number; sunAz: number; sunEl: number; sky: string; ground: string; hemi: number; skyTop: string; skyBottom: string; shadow: string; highlight: string; sat: number; contrast: number; exposure: number; fogFar: number; tint: string; stars?: boolean; practical?: number };
export const MOODS: Record<string, Mood> = {
  sports: { key:'#fff6e5',intensity:3.0,sunAz:-.8,sunEl:1.0,sky:'#b4cce8',ground:'#758464',hemi:1.7,skyTop:'#18517b',skyBottom:'#7c9fb6',shadow:'#6c829f',highlight:'#0f0d08',sat:1.1,contrast:1.02,exposure:1.0,fogFar:150,tint:'#ffffff' },
  noon: { key: '#fff1cf', intensity: 3.3, sunAz: 0.55, sunEl: 0.95, sky: '#b9dcff', ground: '#8aa3d6', hemi: 1.45, skyTop: '#2f9be6', skyBottom: '#c9ecff', shadow: '#7f9df0', highlight: '#2a1a05', sat: 1.28, contrast: 1.1, exposure: 1, fogFar: 130, tint: '#ffffff' },
  golden: { key: '#ffc27a', intensity: 3.5, sunAz: 0.95, sunEl: 0.42, sky: '#f4c8a8', ground: '#7d80c8', hemi: 1.2, skyTop: '#3f8fd8', skyBottom: '#ffd79a', shadow: '#7e7be8', highlight: '#2c1a03', sat: 1.3, contrast: 1.12, exposure: 1, fogFar: 120, tint: '#fff0d4' },
  sunset: { key: '#ff9a55', intensity: 3.6, sunAz: 1.1, sunEl: 0.28, sky: '#e8a0b0', ground: '#7c5cc4', hemi: 1.15, skyTop: '#5850b8', skyBottom: '#ff9a55', shadow: '#8256e0', highlight: '#2c1204', sat: 1.32, contrast: 1.14, exposure: 1, fogFar: 110, tint: '#ffd9b4' },
  dusk: { key: '#c58cd8', intensity: 2.2, sunAz: 1.15, sunEl: 0.3, sky: '#7a6fd0', ground: '#3f3a94', hemi: 1.15, skyTop: '#2c2a78', skyBottom: '#c77fb8', shadow: '#5c48d8', highlight: '#150d22', sat: 1.28, contrast: 1.1, exposure: 1.1, fogFar: 100, tint: '#dcc4f2' },
  night: { key: '#a8c4ff', intensity: 3.1, sunAz: -0.7, sunEl: 0.7, sky: '#5478dc', ground: '#2a3a98', hemi: 2.8, skyTop: '#0f1a56', skyBottom: '#2f4fb0', shadow: '#3f5cdc', highlight: '#0a1228', sat: 1.3, contrast: 1.08, exposure: 2.0, fogFar: 95, tint: '#aebdf5', stars: true },
  interior_warm: { key: '#ffdca8', intensity: 3.4, sunAz: -0.5, sunEl: 0.85, sky: '#ffe7c2', ground: '#8d7fc4', hemi: 2.3, skyTop: '#ffe7c2', skyBottom: '#ffe7c2', shadow: '#8a7ee0', highlight: '#2a1a05', sat: 1.25, contrast: 1.08, exposure: 1.5, fogFar: 200, tint: '#fff5e2' },
  moon: { key: '#a9a6ff', intensity: 1.9, sunAz: -0.65, sunEl: 0.72, sky: '#7a6ad8', ground: '#2c2a78', hemi: 1.7, skyTop: '#151348', skyBottom: '#4a3f98', shadow: '#3a2fa0', highlight: '#120c2a', sat: 1.28, contrast: 1.1, exposure: 1.3, fogFar: 85, tint: '#c8bcff', stars: true, practical: 1.3 },
  candle: { key: '#ffb26a', intensity: 1.1, sunAz: -0.4, sunEl: 0.9, sky: '#8a5a3a', ground: '#2a1608', hemi: 1.05, skyTop: '#3a1f10', skyBottom: '#3a1f10', shadow: '#6a3418', highlight: '#2a1004', sat: 1.25, contrast: 1.12, exposure: 1.35, fogFar: 200, tint: '#ffd6a8', practical: 1.45 },
  sunrise: { key: '#ffc890', intensity: 3.1, sunAz: 1.2, sunEl: 0.3, sky: '#ffd8b0', ground: '#9a80c0', hemi: 1.35, skyTop: '#7fb0e8', skyBottom: '#ffcf8f', shadow: '#9a78d8', highlight: '#2c1a03', sat: 1.26, contrast: 1.08, exposure: 1.05, fogFar: 120, tint: '#fff0d8', practical: 0.25 },
  neon: { key: '#8f80ff', intensity: 1.4, sunAz: -0.5, sunEl: 0.8, sky: '#5a3fbf', ground: '#1a1040', hemi: 1.5, skyTop: '#0c0a28', skyBottom: '#3a1f6a', shadow: '#4a2a9a', highlight: '#0a0618', sat: 1.35, contrast: 1.12, exposure: 1.3, fogFar: 80, tint: '#d0b8ff', practical: 1.5 },
  overcast: { key: '#e8ecf2', intensity: 2.0, sunAz: 0.4, sunEl: 1.0, sky: '#c8d2dc', ground: '#8a96a8', hemi: 1.8, skyTop: '#9aa8b8', skyBottom: '#d4dce4', shadow: '#7a88a8', highlight: '#1a1e26', sat: 1.05, contrast: 1.04, exposure: 1.1, fogFar: 100, tint: '#eef2f6', practical: 0.2 },
  interior_cold: { key: '#dfeaff', intensity: 3.2, sunAz: -0.4, sunEl: 0.95, sky: '#dfeaff', ground: '#8a9fcf', hemi: 2.3, skyTop: '#dfeaff', skyBottom: '#dfeaff', shadow: '#7f9df0', highlight: '#101522', sat: 1.2, contrast: 1.07, exposure: 1.3, fogFar: 200, tint: '#f0f5ff' },
  sea: { key: '#fff4dc', intensity: 3.4, sunAz: 0.6, sunEl: 1.05, sky: '#cfe4ee', ground: '#5a8aa0', hemi: 1.4, skyTop: '#4f8fcc', skyBottom: '#bcd8e6', shadow: '#5a7a9a', highlight: '#2a2010', sat: 1.1, contrast: 1.06, exposure: 0.9, fogFar: 260, tint: '#fff6e6', practical: 0 },
  seadusk: { key: '#ffb070', intensity: 2.6, sunAz: 1.1, sunEl: 0.22, sky: '#e8a888', ground: '#4a4a7a', hemi: 1.1, skyTop: '#4a5a9a', skyBottom: '#ffb88a', shadow: '#5a4a8a', highlight: '#2c1204', sat: 1.15, contrast: 1.08, exposure: 1.05, fogFar: 220, tint: '#ffe0c8', practical: 0.4 },
  casino: { key: '#ffd8a0', intensity: 2.4, sunAz: -0.55, sunEl: 0.82, sky: '#5a4440', ground: '#2a1a1c', hemi: 0.95, skyTop: '#1a1416', skyBottom: '#241a1c', shadow: '#2a1a20', highlight: '#3a2a16', sat: 1.12, contrast: 1.08, exposure: 1.95, fogFar: 46, tint: '#ffe4c0', practical: 2.0 },
  void: { key: '#ffffff', intensity: 2.3, sunAz: 0.35, sunEl: 1.05, sky: '#3f7f7f', ground: '#2b5f5f', hemi: 1.7, skyTop: '#3f7f7f', skyBottom: '#3f7f7f', shadow: '#356e6e', highlight: '#ffffff', sat: 1.05, contrast: 1.05, exposure: 1.0, fogFar: 150, tint: '#ffffff', practical: 0 },
};

const LAYER = { world: 0, character: 1, mask: 2, beautyOnly: 3 };
const MASK_FRAGMENT = `varying vec2 vUv;uniform sampler2D map;void main(){if(texture2D(map,vUv).a<.5)discard;gl_FragColor=vec4(0.,0.,0.,1.);}`;
const MASK_VERTEX = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

function atTime(values: TimedValue[] | undefined, fallback: string, local: number) {
  let value = fallback;
  for (const item of values || []) if (local >= (item.at || 0)) value = item.value;
  return value;
}

// The most recent change on a timeline: when it happened and what it replaced.
function lastChange(values: TimedValue[] | undefined, base: string, local: number) {
  let at = -1, from = base, current = base;
  for (const item of [...(values || [])].sort((a, b) => (a.at || 0) - (b.at || 0))) {
    if (local < (item.at || 0)) break;
    if (item.value !== current) { at = item.at || 0; from = current; current = item.value; }
  }
  return { at, from };
}

function travel(start: number[], moves: CharacterMove[] | undefined, local: number) {
  let x = start[0] || 0, y = start.length > 2 ? start[1] || 0 : 0, z = start.length > 2 ? start[2] || 0 : start[1] || 0;
  let walking = false, dir = 0;
  for (const m of moves || []) {
    const toX = m.to[0], toZ = m.to[m.to.length > 2 ? 2 : 1];
    if (local <= m.at) break;
    const over = Math.max(0.05, m.over || 1), t = clamp01((local - m.at) / over);
    if (t < 1) { walking = true; dir = Math.sign(toX - x) || dir; }
    x += (toX - x) * t; z += (toZ - z) * t;
    if (t < 1) break;
  }
  return { x, y, z, walking, dir };
}

export class FlatEngine {
  readonly world = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 9 / 16, 0.1, 320);
  private post: FlatPost;
  private key = new THREE.DirectionalLight(0xffffff, 3);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x8888cc, 1.3);
  private rim = new THREE.DirectionalLight(0xfff1dc, 1.6);
  private dome: THREE.Mesh;
  private domeCache = new Map<string, THREE.CanvasTexture>();
  private scene: FlatScene = { shots: [] };
  private offsets: number[] = [];
  private total = 0;
  private endPoses: (CameraKey | null)[] = [];
  private worldName = '';
  private built: BuiltWorld | null = null;
  private activeShot = -1;
  private figures: { rig: Figure; spec: CastSpec; data: FlatCharacter; seed: number }[] = [];
  private crowds: { spec: CastSpec; data: FlatCrowd; members: { rig: Figure; x: number; z: number }[] }[] = [];
  private fxPoints: { points: THREE.Points; fx: FlatFx; seeds: Float32Array }[] = [];
  private castGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private whip = new THREE.Vector2();
  private tint = new THREE.Color('#ffffff');
  private lamps = Array.from({ length: 4 }, () => new THREE.PointLight('#ffb35a', 0, 6, 2));
  width = 0; height = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.post = new FlatPost(renderer);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 });
    this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.03; this.key.shadow.radius = 3;
    this.world.add(this.key, this.key.target, this.hemi, this.rim, this.rim.target);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
    this.dome.layers.set(LAYER.beautyOnly);
    this.world.add(this.dome, this.castGroup, this.fxGroup, ...this.lamps);
  }

  setSize(width: number, height: number) {
    this.width = width; this.height = height;
    this.renderer.setSize(width, height, false);
    this.post.setSize(width, height);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }

  setScene(scene: FlatScene) {
    this.scene = scene;
    this.offsets = [];
    let t = 0;
    for (const shot of scene.shots) { this.offsets.push(t); t += Number(shot.duration) || 0; }
    this.total = t;
    this.endPoses = scene.shots.map(() => null);
    this.activeShot = -1; this.worldName = '';
    this.clearCast();
    if (this.built) { this.world.remove(this.built.group); this.built = null; }
    this.worldCache.clear();
    // Real 3D models (props of type model:<id>) load before the first exported frame.
    return preloadModels(Object.values(scene.worlds || {}).flatMap(w => (w.props || []).map(p => p.type)));
  }

  private locate(time: number) {
    const shots = this.scene.shots;
    for (let i = 0; i < shots.length; i++) {
      if (time < this.offsets[i] + shots[i].duration || i === shots.length - 1) return { index: i, local: Math.max(0, time - this.offsets[i]) };
    }
    return { index: -1, local: 0 };
  }

  private shotFlat(i: number): FlatShot { return (this.scene.shots[i]?.flat || { world: '' }) as FlatShot; }
  private continues(i: number) {
    if (i <= 0) return false;
    const f = this.shotFlat(i);
    if (f.world !== this.shotFlat(i - 1).world || f.transition === 'cut' || f.transition === 'whip') return false;
    const first = f.camera?.[0];
    if (!first) return true;
    const end = this.endPose(i - 1).position;
    return Math.hypot(end[0] - first.position[0], end[1] - first.position[1], end[2] - first.position[2]) <= GLIDE_LIMIT;
  }
  private dissolvesIn(i: number) { return i > 0 && !this.continues(i) && this.shotFlat(i).transition !== 'cut'; }

  // Camera position is a pure function of time, so a seek always lands on the same frame.
  private pushed(pose: CameraKey, seconds: number): CameraKey {
    const flat3 = this.scene.style === 'flat3' || this.scene.style === 'roblox' || this.scene.style === 'flat2' || this.scene.style === 'cartoon3d';
    const k = Math.min(flat3 ? 0.1 : 0.3, (flat3 ? 0.022 : PUSH) * Math.max(0, seconds));
    const p = pose.position, q = pose.target;
    return { ...pose, position: [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k] };
  }
  private blend(a: CameraKey, b: CameraKey, t: number): CameraKey {
    const lerp = (x: number, y: number) => x + (y - x) * t;
    return {
      position: [lerp(a.position[0], b.position[0]), lerp(a.position[1], b.position[1]), lerp(a.position[2], b.position[2])],
      target: [lerp(a.target[0], b.target[0]), lerp(a.target[1], b.target[1]), lerp(a.target[2], b.target[2])],
      fov: lerp(a.fov ?? 40, b.fov ?? 40), roll: lerp(a.roll ?? 0, b.roll ?? 0),
    };
  }
  private poseAt(i: number, local: number): CameraKey {
    if(this.scene.style === 'roblox2') return cameraForShot(this.shotFlat(i),local);
    const keys = this.shotFlat(i).camera || [];
    if (this.scene.style === 'flat3' || this.scene.style === 'roblox' || this.scene.style === 'flat2' || this.scene.style === 'cartoon3d') return cameraAt(keys, local);
    const fallback: CameraKey = { position: [0, 1.6, 8], target: [0, 1.1, 0] };
    const first = keys[0] || fallback;
    let current: CameraKey, last = 0, index = 1;
    if (this.continues(i)) { current = this.endPose(i - 1); index = 0; } else { current = first; }
    for (let k = index; k < keys.length; k++) {
      const key = keys[k], at = key.at ?? 0, over = key.over ?? GLIDE;
      if (local < at) break;
      // A big reframe is a cut, never a flying move (measured: reference moves are small glides).
      if (key.cut) { current = key; last = at; continue; }
      const from = this.pushed(current, at - last);
      if (local < at + over) return this.blend(from, key, ease((local - at) / over));
      current = key; last = at + over;
    }
    return this.pushed(current, local - last);
  }
  private endPose(i: number): CameraKey {
    return (this.endPoses[i] ||= this.poseAt(i, this.scene.shots[i].duration));
  }

  private worldCache = new Map<string, BuiltWorld>();
  private loadWorld(name: string) {
    if (this.built) this.world.remove(this.built.group);
    let built = this.worldCache.get(name);
    if (!built) {
      let seed = 11;
      for (const ch of name) seed = (seed * 33 + ch.charCodeAt(0)) | 0;
      const spec = this.scene.worlds?.[name] || { set: 'roulette-table' };
      built = buildWorld(spec, Math.abs(seed));
      built.group.traverse(o => o.layers.set(LAYER.world));
      this.worldCache.set(name, built);
    }
    this.built = built;
    this.world.add(built.group);
    this.worldName = name;
  }

  private cardTint = new THREE.Color('#ffffff');
  private figure(spec: CastSpec, simple: boolean): Figure {
    if (this.scene.look === 'roblox' || this.scene.look === 'roblox2') return new RobloxRig(spec, simple);
    if (this.scene.look === 'vintage') { // Flat explainer 2: the 3D cartoon body with a slightly taller bean head
      const rig = new CartoonRig(spec, simple);
      (rig as unknown as { head?: THREE.Group }).head?.scale.set(0.95, 1.07, 0.95);
      return rig;
    }
    return this.scene.look === 'cinema' || this.scene.look === 'toon' ? new CartoonRig(spec, simple) : new CardFigure(spec, simple);
  }

  private clearCast() {
    this.castGroup.clear(); this.fxGroup.clear();
    for (const f of this.figures) f.rig.dispose();
    for (const c of this.crowds) for (const m of c.members) m.rig.dispose();
    for (const f of this.fxPoints) { f.points.geometry.dispose(); (f.points.material as THREE.Material).dispose(); }
    this.figures = []; this.crowds = []; this.fxPoints = [];
  }

  private loadShot(i: number) {
    this.clearCast();
    const flat = this.shotFlat(i);
    (flat.characters || []).forEach((data, n) => {
      const spec = this.scene.cast?.[data.cast || data.id] || {};
      const rig = this.figure(spec, false);
      if (data.scale) rig.group.scale.setScalar(data.scale);
      this.castGroup.add(rig.group);
      let seed = n * 3 + 1;
      for (const ch of data.id) seed = (seed * 31 + ch.charCodeAt(0)) & 0xffff;
      this.figures.push({ rig, spec, data, seed: seed / 977 });
    });
    (flat.crowds || []).forEach(data => {
      const spec = this.scene.cast?.[data.cast] || {};
      const members: { rig: Figure; x: number; z: number }[] = [];
      const [dx, dz] = data.spacing || [0.75, 0.85];
      for (let row = 0; row < data.rows; row++) for (let col = 0; col < data.cols; col++) {
        const rig = this.figure(spec, true);
        this.castGroup.add(rig.group);
        members.push({ rig, x: col * dx, z: row * dz });
      }
      this.crowds.push({ spec, data, members });
    });
    (flat.fx || []).forEach((fx, n) => this.addFx(fx, n + i * 17));
  }

  private addFx(fx: FlatFx, seed: number) {
    if (fx.type === 'shake' || fx.type === 'punch' || fx.type === 'rock') { this.fxPoints.push({ points: new THREE.Points(new THREE.BufferGeometry()), fx, seeds: new Float32Array() }); return; }
    const r = rng(seed + 5);
    const weather = fx.type === 'snow' || fx.type === 'rain';
    const ambientCount: Record<string, number> = { chimney: 36, motes: 70, leaves: 40, birds: 6, steam: 18 };
    const count = Math.round((weather ? 700 : ambientCount[fx.type] ?? (fx.type === 'dust' || fx.type === 'smoke' ? 20 : 70)) * (fx.intensity ?? 1));
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = r();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    const colors: Record<string, string> = { chimney: '#cfcbd2', motes: '#fff1c8', leaves: '#d9822b', birds: '#2a2630', steam: '#f2f2f2', snow: '#ffffff', rain: '#bcd8ff', smoke: '#d3d0d8', dust: '#d9c29a', sparkle: '#ffe89a', splash: '#c5efff', flash: '#ffdf8a', glow: '#ffe6a8' };
    const sizes: Record<string, number> = { chimney: 0.9, motes: 0.075, leaves: 0.14, birds: 0.22, steam: 0.25, snow: 0.11, rain: 0.07, smoke: 1.3, dust: 0.5, sparkle: 0.16, splash: 0.2, flash: 1.2, glow: 0.35 };
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    const soft = ['smoke', 'dust', 'flash', 'glow', 'chimney', 'motes', 'steam'].includes(fx.type);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(soft ? 0.5 : 0.8, soft ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,1)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.PointsMaterial({ color: fx.color || colors[fx.type] || '#ffffff', size: sizes[fx.type] || 0.2, map: texture, transparent: true, depthWrite: false, opacity: 0.9, fog: false, blending: ['flash', 'glow', 'sparkle'].includes(fx.type) ? THREE.AdditiveBlending : THREE.NormalBlending });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.layers.set(LAYER.beautyOnly);
    this.fxGroup.add(points);
    this.fxPoints.push({ points, fx, seeds });
  }

  private updateFx(local: number, cam: THREE.Vector3) {
    for (const item of this.fxPoints) {
      const fx = item.fx;
      if (fx.type === 'shake' || fx.type === 'punch' || fx.type === 'rock') continue;
      // Ambient life: continuous loops for the whole shot (chimney smoke, dust motes in the light, falling leaves,
      // birds crossing the sky, steam from a cup).
      if (['chimney', 'motes', 'leaves', 'birds', 'steam'].includes(fx.type)) {
        const attr = item.points.geometry.getAttribute('position') as THREE.BufferAttribute, [px, py, pz] = fx.position || [0, 1, 0];
        item.points.visible = local >= (fx.at ?? 0);
        for (let i = 0; i < attr.count; i++) {
          const a = item.seeds[i * 4], b = item.seeds[i * 4 + 1], c = item.seeds[i * 4 + 2], d = item.seeds[i * 4 + 3];
          if (fx.type === 'chimney' || fx.type === 'steam') {
            const speed = fx.type === 'steam' ? 0.45 : 0.18, k = ((local * speed + c) % 1), h = fx.type === 'steam' ? 0.6 : 3.4;
            attr.setXYZ(i, px + Math.sin(local * 0.7 + d * 6) * 0.15 * k + k * k * (fx.type === 'steam' ? 0.1 : 1.1) + (a - 0.5) * 0.25 * k, py + k * h, pz + (b - 0.5) * 0.25 * k);
          } else if (fx.type === 'motes') {
            attr.setXYZ(i, px + (a - 0.5) * 6 + Math.sin(local * 0.3 + d * 9) * 0.25, py + (((b * 2.6 + local * 0.05 * (d - 0.5)) % 2.6) + 2.6) % 2.6, pz + (c - 0.5) * 5 + Math.cos(local * 0.25 + a * 7) * 0.25);
          } else if (fx.type === 'leaves') {
            const h = 7, y = (((c * h - local * (0.45 + d * 0.3)) % h) + h) % h;
            attr.setXYZ(i, cam.x + (a - 0.5) * 16 + Math.sin(local * 1.3 + c * 9) * 0.6, y, cam.z - 3 - b * 9);
          } else {
            // birds: a small flock gliding across the sky and wrapping around, wings shown as a slight bob
            const span = 46, x = ((((a * span + local * (2.2 + d * 0.6)) % span) + span) % span) - span / 2;
            attr.setXYZ(i, px + x + (i % 3) * 0.6, py + b * 1.5 + Math.sin(local * 6 + c * 6) * 0.08, pz + c * 2);
          }
        }
        attr.needsUpdate = true;
        (item.points.material as THREE.PointsMaterial).opacity = fx.type === 'motes' ? 0.72 : fx.type === 'chimney' ? 0.32 : fx.type === 'steam' ? 0.4 : 0.95;
        continue;
      }
      const at = fx.at ?? 0, life = fx.duration ?? (fx.type === 'flash' ? 0.25 : fx.type === 'sparkle' || fx.type === 'splash' ? 1 : 1.6);
      const weather = fx.type === 'snow' || fx.type === 'rain';
      const t = weather ? local : local - at;
      const material = item.points.material as THREE.PointsMaterial;
      item.points.visible = weather || (t >= 0 && t <= life);
      if (!item.points.visible) continue;
      const attr = item.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const [px, py, pz] = fx.position || [0, 1, 0];
      const k = t / life;
      for (let i = 0; i < attr.count; i++) {
        const a = item.seeds[i * 4], b = item.seeds[i * 4 + 1], c = item.seeds[i * 4 + 2], d = item.seeds[i * 4 + 3];
        if (weather) {
          const speed = fx.type === 'snow' ? 1.1 + d : 13 + d * 4;
          const h = 16, y = (((c * h - t * speed) % h) + h) % h;
          const span = 30;
          attr.setXYZ(i, cam.x + (a - 0.5) * span + (fx.type === 'snow' ? Math.sin(t + c * 6) * 0.4 : 0), y - 1, cam.z - 2 - b * span * 0.8);
        } else if (fx.type === 'smoke' || fx.type === 'dust') {
          const spread = (0.25 + k * 1.3) * (fx.type === 'dust' ? 0.9 : 1), rise = fx.type === 'smoke' ? k * 3.2 * (0.6 + d * 0.8) : k * 0.5;
          attr.setXYZ(i, px + (a - 0.5) * spread * 2, py + rise, pz + (b - 0.5) * spread * 2);
        } else if (fx.type === 'sparkle' || fx.type === 'splash') {
          const ang = a * Math.PI * 2, spd = 1 + b * 2.4, up = fx.type === 'splash' ? 3 + c * 2.5 : 1.5 * c;
          attr.setXYZ(i, px + Math.cos(ang) * spd * k * life, py + up * t - 4.8 * t * t * (fx.type === 'splash' ? 1 : 0.3), pz + Math.sin(ang) * spd * k * life);
        } else {
          attr.setXYZ(i, px + (a - 0.5) * 0.6, py + (b - 0.5) * 0.6, pz + (c - 0.5) * 0.6);
        }
      }
      attr.needsUpdate = true;
      material.opacity = weather ? 0.85 : fx.type === 'glow' ? 0.3 * Math.sin(Math.min(1, k) * Math.PI) : (1 - k) * (fx.type === 'dust' ? 0.5 : 0.85);
    }
  }

  private domeTexture(moodName: string, mood: Mood) {
    let texture = this.domeCache.get(moodName);
    if (texture) return texture;
    const canvas = document.createElement('canvas'); canvas.width = 2048; canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, mood.skyTop); grad.addColorStop(0.47, mood.skyBottom); grad.addColorStop(0.53, mood.skyBottom); grad.addColorStop(1, mood.skyTop);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 2048, 1024);
    const r = rng(77);
    if (mood.stars) {
      for (let i = 0; i < 700; i++) { ctx.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; ctx.fillRect(r() * 2048, r() * 460, 2.5, 2.5); }
      ctx.fillStyle = '#fff5cf'; ctx.beginPath(); ctx.arc(1050, 190, 44, 0, Math.PI * 2); ctx.fill();
    }
    if(moodName==='sports'){
      for(let i=0;i<35;i++){
        const x=r()*2048,y=180+r()*240,s=15+r()*35;
        for(let j=0;j<14;j++){
          const cx=x+r()*s*3,cy=y+r()*s,rad=s*(.4+r()*.7),g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
          g.addColorStop(0,'rgba(235,242,244,.65)');g.addColorStop(.6,'rgba(218,229,236,.4)');g.addColorStop(1,'rgba(218,229,236,0)');ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,rad*2,rad*2);
        }
      }
    }
    if (moodName !== 'sports' && !moodName.startsWith('interior') && moodName !== 'void' && !moodName.startsWith('sea')) {
      const cloud = mood.stars ? '#5a74c8' : moodName === 'sunset' ? '#ffc7a6' : moodName === 'dusk' ? '#a58ad6' : '#fffaf0';
      for (let i = 0; i < 26; i++) {
        const x = r() * 2048, y = 170 + r() * 300, s = 22 + r() * 40;
        ctx.fillStyle = cloud;
        ctx.beginPath();
        for (let b = 0; b < 6; b++) ctx.arc(x + b * s * 0.8, y - Math.sin((b / 5) * Math.PI) * s * 0.7, s * (0.65 + r() * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.domeCache.set(moodName, texture);
    return texture;
  }

  private tmpA = new THREE.Color(); private tmpB = new THREE.Color();
  private applyMood(i: number, local: number, focus: THREE.Vector3): GradeParams {
    const name = this.shotFlat(i).mood || 'noon';
    const mood = MOODS[name] || MOODS.noon;
    const previousName = this.continues(i) ? (this.shotFlat(i - 1).mood || 'noon') : name;
    const previous = MOODS[previousName] || mood;
    const t = previous === mood ? 1 : ease(clamp01(local / 1.1));
    const mix = (a: number, b: number) => a + (b - a) * t;
    const color = (a: string, b: string, out: THREE.Color) => out.set(a).lerp(this.tmpB.set(b), t);
    color(previous.key, mood.key, this.key.color);
    this.key.intensity = mix(previous.intensity, mood.intensity);
    const az = mix(previous.sunAz, mood.sunAz), el = mix(previous.sunEl, mood.sunEl);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.key.position.copy(focus).addScaledVector(dir, 55);
    this.key.target.position.copy(focus);
    this.key.target.updateMatrixWorld();
    color(previous.sky, mood.sky, this.hemi.color);
    color(previous.ground, mood.ground, this.hemi.groundColor);
    this.hemi.intensity = mix(previous.hemi, mood.hemi);
    const dome = this.dome.material as THREE.MeshBasicMaterial;
    const texture = this.domeTexture(t < 0.5 ? previousName : name, t < 0.5 ? previous : mood);
    if (dome.map !== texture) { dome.map = texture; dome.needsUpdate = true; }
    this.dome.visible = !this.built?.interior;
    this.dome.position.copy(this.camera.position);
    const fogColor = this.tmpA.set(previous.skyBottom).lerp(this.tmpB.set(mood.skyBottom), t);
    this.world.fog = new THREE.Fog(fogColor.clone(), 26, mix(previous.fogFar, mood.fogFar));
    this.world.background = fogColor.clone();
    this.tint.set(previous.tint).lerp(this.tmpB.set(mood.tint), t);
    return {
      exposure: mix(previous.exposure, mood.exposure),
      shadowTint: new THREE.Color(previous.shadow).lerp(new THREE.Color(mood.shadow), t),
      highlightTint: new THREE.Color(previous.highlight).lerp(new THREE.Color(mood.highlight), t),
      saturation: mix(previous.sat, mood.sat), contrast: mix(previous.contrast, mood.contrast), floorLevel: 0.035,
    };
  }

  // Eyes and head turn toward the other character in the shot (the focus first), never a fixed stare.
  // Who this character is attending to at a moment: the other person speaking, else the one they speak to,
  // else the nearest other person. Null when alone.
  private partnerAt(f: { rig: Figure; data: FlatCharacter; seed: number }, t: number) {
    const others = this.figures.filter(o => o !== f && !(o.rig instanceof CardFigure));
    if (!others.length) return null;
    const speaking = (o: { data: FlatCharacter }) => (o.data.speaks || []).some(w => t >= w.at - 0.15 && t <= w.end + 0.2);
    const talker = others.find(speaking);
    if (talker) return talker;
    const me = travel(f.data.position, f.data.moves, t);
    return others.slice().sort((a, b) => { const pa = travel(a.data.position, a.data.moves, t), pb = travel(b.data.position, b.data.moves, t); return Math.hypot(pa.x - me.x, pa.z - me.z) - Math.hypot(pb.x - me.x, pb.z - me.z); })[0];
  }
  private yawToward(f: { rig: Figure; data: FlatCharacter; seed: number }, t: number, toCamera: number, facing: number) {
    const me = travel(f.data.position, f.data.moves, t), other = this.partnerAt(f, t);
    if (!other) {
      // Alone: mostly to camera, with a slow, small weight-shift drift so the figure never looks frozen.
      return toCamera + facing * 0.55 + Math.sin(t * 0.55 + (f.seed % 7)) * 0.12;
    }
    const p = travel(other.data.position, other.data.moves, t);
    const toPartner = Math.atan2(p.x - me.x, p.z - me.z);
    let d = toPartner - toCamera; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    // Three-quarters: 38% of the way toward the partner, capped at about 30 degrees so the face always reads.
    return toCamera + Math.max(-0.55, Math.min(0.55, d * 0.38));
  }
  private livingYaw(f: { rig: Figure; data: FlatCharacter; seed: number }, t: number, toCamera: number, facing: number) {
    // Smooth turns: blend from where the character was facing to the new target over 0.35 s after each speaker change.
    const marks = new Set<number>();
    for (const o of this.figures) for (const w of o.data.speaks || []) { marks.add(w.at - 0.15); marks.add(w.end + 0.2); }
    let last = -1; for (const m of marks) if (m <= t && m > last) last = m;
    const now = this.yawToward(f, t, toCamera, facing);
    if (last < 0 || t - last > 0.35) return now;
    const before = this.yawToward(f, Math.max(0, last - 0.01), toCamera, facing);
    let d = now - before; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const k = (t - last) / 0.35, e = k * k * (3 - 2 * k);
    return before + d * e;
  }
  private gaze(f: { rig: Figure; data: FlatCharacter }) {
    const flat = this.shotFlat(this.activeShot);
    const other = this.figures.find(o => o !== f && o.data.id === flat.focus) || this.figures.find(o => o !== f);
    if (!other) return 0;
    const a = f.rig.group.position, b = other.rig.group.position;
    const angle = Math.atan2(b.x - a.x, b.z - a.z) - f.rig.group.rotation.y;
    return Math.max(-1, Math.min(1, Math.sin(angle) * 1.4));
  }

  private roblox2Gaze(f: {rig: Figure; data: FlatCharacter}, local: number) {
    const other=this.figures.find(o=>o.data.id===f.data.lookAt);
    if(!other)return 0;
    const a=roblox2Position(f.data,local),b=roblox2Position(other.data,local);
    const angle=Math.atan2(b[0]-a[0],b[2]-a[2])-(f.data.worldYaw??0);
    return Math.max(-1,Math.min(1,Math.sin(angle)));
  }

  // The mouth opens on each word the character speaks: a quick open-close per word, never between lines.
  private talk(d: FlatCharacter, local: number) {
    if (!d.speaks?.some(s => local >= s.at && local <= s.end + 0.05)) return 0;
    let last = -1;
    for (const t of d.syllables || []) { if (t > local) break; last = t; }
    if (last < 0) return 0;
    const k = (local - last) / 0.2;
    return k < 1 ? Math.sin(k * Math.PI) * 0.9 + 0.1 : 0.12;
  }

  private updateFigures(local: number) {
    const cam = this.camera.position;
    for (const f of this.figures) {
      const d = f.data, pos = travel(d.position, d.moves, local);
      f.rig.group.position.set(pos.x, pos.y, pos.z);
      if(this.scene.style === 'roblox2'){const p=roblox2Position(d,local);f.rig.group.position.set(p[0],p[1],p[2]);}
      const toCamera = Math.atan2(cam.x - pos.x, cam.z - pos.z);
      const pose = atTime(d.poses, d.pose || 'stand', local);
      const facing = pos.walking ? pos.dir : (d.facing ?? 0);
      // Three-quarter turns read best: face the camera, turned toward the direction the character faces or walks.
      // Cards always face the camera (their facing is drawn in); 3D figures turn three-quarters.
      f.rig.group.rotation.y = f.rig instanceof CardFigure ? toCamera : toCamera + (pos.walking ? pos.dir * 1.2 : facing * 0.55);
      // Living staging (3D figures in the flat family and Roblox): characters face whoever they are talking to in the
      // world, turned three-quarters toward the lens so faces still read, and turn smoothly when the speaker changes.
      if (!(f.rig instanceof CardFigure) && !pos.walking && (this.scene as { livingFacing?: boolean }).livingFacing !== false && ['flat3', 'flat2', 'cartoon3d', 'roblox'].includes(this.scene.style || '')) {
        f.rig.group.rotation.y = this.livingYaw(f, local, toCamera, facing);
      }
      if(this.scene.style === 'roblox2')f.rig.group.rotation.y=d.worldYaw??0;
      if (f.rig instanceof CardFigure) f.rig.setTint(this.cardTint);
      const poseChange = lastChange(d.poses, d.pose || 'stand', local), faceChange = lastChange(d.expressions, d.expression || 'neutral', local);
      f.rig.update({
        pose, expression: atTime(d.expressions, d.expression || 'neutral', local), facing,
        time: local, walk: pos.walking || pose === 'march' ? local * 9 : 0, speaking: !!d.speaking, seed: f.seed,
        // Measured: a gesture takes about 5 frames. A new face arrives through 2 closed frames.
        poseFrom: poseChange.at >= 0 ? poseChange.from : undefined, poseBlend: poseChange.at >= 0 ? ease(clamp01((local - poseChange.at) / (5 / 30))) : 1,
        swapBlink: !['flat3', 'roblox', 'roblox2', 'flat2', 'cartoon3d'].includes(this.scene.style || '') && faceChange.at >= 0 && local - faceChange.at < 2 / 30,
        look: this.scene.style === 'roblox2' ? this.roblox2Gaze(f,local) : this.gaze(f),
        talk: this.talk(d, local),
      });
    }
    for (const c of this.crowds) {
      const d = c.data;
      const start = travel(d.origin, d.moves, local);
      const state = { pose: d.pose || 'march', expression: d.expression || 'determined', facing: 0, time: local, walk: (d.pose || 'march') === 'march' ? local * 8 : 0, speaking: false, seed: 2 };
      for (const m of c.members) {
        m.rig.group.position.set(start.x + m.x, start.y, start.z + m.z);
        const faceCamera = Math.atan2(cam.x - m.rig.group.position.x, cam.z - m.rig.group.position.z);
        m.rig.group.rotation.y = m.rig instanceof CardFigure || !start.walking ? faceCamera : start.dir * Math.PI / 2;
        if (m.rig instanceof CardFigure) m.rig.setTint(this.cardTint);
        m.rig.update(state);
      }
    }
  }

  private updateProps(time: number) {
    if (!this.built) return;
    // Replay every animation up to now for this world, so a later shot sees the earlier result.
    const state = new Map<string, { position: THREE.Vector3; rotation: THREE.Vector3; scale: THREE.Vector3; count: number }>();
    for (const [id, obj] of this.built.props) {
      if (obj.userData.base === undefined) obj.userData.base = { position: obj.position.clone(), rotation: new THREE.Vector3(obj.rotation.x, obj.rotation.y, obj.rotation.z), scale: obj.scale.clone() };
      const base = obj.userData.base;
      const count = (obj.userData.count as number | undefined) ?? (obj as THREE.InstancedMesh).count ?? 0;
      state.set(id, { position: base.position.clone(), rotation: base.rotation.clone(), scale: base.scale.clone(), count });
    }
    this.scene.shots.forEach((shot, i) => {
      const flat = shot.flat as FlatShot | undefined;
      if (flat?.world !== this.worldName) return;
      for (const a of flat.propAnims || []) {
        const s = state.get(a.id); if (!s) continue;
        const t = ease(clamp01((time - this.offsets[i] - (a.at || 0)) / Math.max(0.02, a.over || 0.5)));
        if (t <= 0) continue;
        if (a.position) s.position.lerp(new THREE.Vector3(a.position[0], a.position[1], a.position[2]), t);
        if (a.rotation) s.rotation.lerp(new THREE.Vector3(a.rotation[0], a.rotation[1], a.rotation[2]), t);
        if (a.scale) s.scale.lerp(new THREE.Vector3(a.scale[0], a.scale[1], a.scale[2]), t);
        if (a.count !== undefined) s.count = Math.round(s.count + (a.count - s.count) * t);
      }
    });
    for (const [id, obj] of this.built.props) {
      if (obj.userData.attachmentHidden) { obj.visible = true; obj.userData.attachmentHidden = false; }
      const s = state.get(id)!;
      obj.position.copy(s.position); obj.rotation.set(s.rotation.x, s.rotation.y, s.rotation.z); obj.scale.copy(s.scale);
      const setCount = (obj.userData as { setCount?: (n: number) => void }).setCount;
      if (setCount && s.count) setCount(s.count);
    }
    for (const map of this.built.water) map.offset.set(time * 0.012, time * 0.018);
    // Gentle swell: a pure function of time, so every render of a frame is identical.
    for (const wave of this.built.waves) {
      const attr = wave.geometry.getAttribute('position') as THREE.BufferAttribute, base = wave.userData.base as Float32Array;
      for (let i = 0; i < attr.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; attr.setZ(i, base[i * 3 + 2] + Math.sin(x * 0.55 + time * 1.3) * 0.06 + Math.sin(y * 0.8 - time * 0.9) * 0.05); }
      attr.needsUpdate = true; wave.geometry.computeVertexNormals();
    }
    for (const spin of this.built.spinners) spin.rotation.z = time * 0.55;
  }

  private updateAttachments(time: number) {
    if (!this.built) return;
    for (const a of this.scene.attachments || []) {
      if (a.world !== this.worldName || time < a.start || time >= a.end) continue;
      const object = this.built.props.get(a.prop);
      if (!object) continue;
      const figure = this.figures.find(f => f.data.id === a.character);
      // If the owner is outside this shot, do not make the prop reappear at its old location.
      if (!(figure?.rig instanceof RobloxRig)) { object.visible = false; object.userData.attachmentHidden = true; continue; }
      const point = figure.rig.handWorldPosition(a.hand);
      if (a.offset) point.add(new THREE.Vector3(...a.offset));
      object.parent?.updateWorldMatrix(true, false);
      const target = object.parent ? object.parent.worldToLocal(point) : point;
      object.position.lerp(target, attachmentWeight(time,a.start,a.end,a.pickupDuration));
    }
  }

  renderFrame(time: number) {
    const { index, local } = this.locate(time);
    if (index < 0) return;
    if (index === 1 && local < FLASH && !['flat3', 'roblox', 'roblox2', 'flat2', 'cartoon3d'].includes(this.scene.style || '')) {
      // The reference style: a white 4-frame flash covers the hard cut that leaves the hook, while the
      // setting shot is already on screen underneath. The flash decays to nothing across its four frames.
      this.drawShot(index, local, time, this.post.frameTarget(0));
      this.post.flash(1 - local / FLASH);
      return;
    }
    if (local < DISSOLVE && this.dissolvesIn(index)) {
      // The outgoing shot keeps moving while the new one fades in.
      const previous = this.scene.shots[index - 1].duration;
      this.drawShot(index - 1, previous + local, time, this.post.frameTarget(0));
      this.drawShot(index, local, time, this.post.frameTarget(1));
      this.post.blend(ease(local / DISSOLVE));
      return;
    }
    this.drawShot(index, local, time, null);
  }

  private drawShot(index: number, local: number, time: number, output: THREE.WebGLRenderTarget | null) {
    const flat = this.shotFlat(index);
    if (flat.world !== this.worldName) { this.loadWorld(flat.world); this.activeShot = -1; }
    if (index !== this.activeShot) { this.loadShot(index); this.activeShot = index; }

    const pose = this.poseAt(index, local);
    const cam = this.camera;
    cam.position.set(pose.position[0], pose.position[1], pose.position[2]);
    const target = new THREE.Vector3(pose.target[0], pose.target[1], pose.target[2]);
    // Impact kicks: the image flips to the other side of the camera every frame and decays over 7 frames,
    // with a roll of about 0.23 degrees per unit of intensity. No hand-held float.
    let kickRoll = 0;
    for (const item of this.fxPoints) {
      if (item.fx.type !== 'shake') continue;
      const n = Math.floor((local - (item.fx.at ?? 0)) * 30);
      if (n < 0 || n >= KICK_FRAMES) continue;
      const a = (item.fx.intensity ?? 1) * (n % 2 ? -1 : 1) * (1 - n / KICK_FRAMES) ** 1.5;
      const dx = target.x - cam.position.x, dz = target.z - cam.position.z, h = Math.hypot(dx, dz) || 1;
      const m = (3 / 640) * Math.tan(((pose.fov ?? 40) * Math.PI) / 360) * cam.position.distanceTo(target) * a;
      target.x -= (dz / h) * m; target.y += 0.6 * m; target.z += (dx / h) * m;
      kickRoll += a * 0.004;
    }
    if (this.fxPoints.some(item => item.fx.type === 'rock')) { kickRoll += Math.sin(local * 2.3) * 0.0045 + Math.sin(local * 5.1) * 0.0015; target.y += Math.sin(local * 4.2) * 0.012; }
    // Punchline zoom: snap 22% tighter in 2 frames, hold, then ease back out over 0.4 s.
    let fov = pose.fov ?? 40;
    for (const item of this.fxPoints) {
      if (item.fx.type !== 'punch') continue;
      const k = local - (item.fx.at ?? 0);
      if (k < 0 || k > 1.0) continue;
      const z = k < 0.066 ? k / 0.066 : k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      fov *= 1 - 0.22 * z * z * (3 - 2 * z);
    }
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.up.set(0, 1, 0);
    cam.lookAt(target);
    const roll = (pose.roll ?? 0) + kickRoll;
    if (roll) cam.rotateZ(roll);
    cam.updateMatrixWorld();

    const focusFigure = this.figures.find(f => f.data.id === flat.focus) || this.figures[0];
    let focusPoint = target.clone();
    if (focusFigure) { const p = travel(focusFigure.data.position, focusFigure.data.moves, local); focusPoint = new THREE.Vector3(p.x, p.y + 1.2, p.z); }
    else if (this.crowds[0]) { const o = this.crowds[0].members[0]?.rig.group.position; if (o) focusPoint = o.clone().setY(1.2); }

    const grade = this.applyMood(index, local, focusPoint);
    this.applyPracticals(index, focusPoint);
    // Cards are not lit by geometry; they take a soft share of the key light colour, and faces stay light.
    this.cardTint.set('#ffffff').lerp(this.key.color, 0.28);
    // The rim sits behind the subject, opposite the camera and a little above it.
    const back = focusPoint.clone().sub(cam.position).setY(0).normalize();
    this.rim.position.copy(focusPoint).addScaledVector(back, 6).add(new THREE.Vector3(0, 4, 0));
    this.rim.target.position.copy(focusPoint); this.rim.target.updateMatrixWorld();
    this.rim.color.copy(this.key.color).lerp(new THREE.Color('#ffffff'), 0.4);
    const cinema = this.scene.look === 'cinema';
    this.rim.intensity = this.key.intensity * (cinema ? 0.9 : 0.55);
    if (cinema) { grade.saturation *= 0.9; grade.contrast *= 0.96; grade.exposure *= 1.04; }
    const roblox = this.scene.look === 'roblox' || this.scene.look === 'roblox2';
    if (this.scene.look === 'roblox') { grade.saturation *= 1.12; grade.contrast *= 1.02; grade.exposure *= 1.08; }
    // Flat explainer 2: a vintage film look, a little muted and warm, with grain and a deeper vignette.
    const vintage = this.scene.look === 'vintage';
    const toon = this.scene.look === 'toon'; // 3D cartoon shorts: bright and colourful, full ink
    if (toon) { grade.saturation *= 1.15; grade.exposure *= 1.06; grade.contrast *= 1.03; }
    if (vintage) { grade.saturation *= 0.86; grade.contrast *= 1.05; grade.highlightTint.lerp(new THREE.Color('#ffe2b0'), 0.25); }
    this.updateProps(time);
    this.updateFigures(local);
    this.updateAttachments(time);
    this.updateFx(local, cam.position);
    this.whip.set(0, 0);
    const lowpoly = false;
    this.post.render(this.world, cam, { beautyLayers: [LAYER.world, LAYER.character, LAYER.beautyOnly], maskLayer: LAYER.mask }, grade, { focus: cam.position.distanceTo(focusPoint) + 1.2, whip: this.whip, ink: roblox ? 0 : this.scene.look === 'cinema' ? 0.6 : vintage ? 0.45 : lowpoly ? 0 : 1, blur: lowpoly ? 1.2 : this.scene.look === 'cinema' || vintage ? 1.7 : toon ? 1.5 : 1, vignette: vintage ? 0.42 : 0.1, grain: vintage ? 0.045 : 0, seed: vintage ? Math.floor(time * 30) % 97 : 0, ao: Number((this.scene as { ao?: number }).ao) || 0 }, output);
  }

  private applyPracticals(index: number, focus: THREE.Vector3) {
    const mood = MOODS[this.shotFlat(index).mood || 'noon'] || MOODS.noon;
    const level = mood.practical ?? 0;
    const built = this.built;
    for (const lamp of this.lamps) lamp.intensity = 0;
    if (!built) return;
    for (const m of built.glows) { const g = m.userData.glow as { day: number; night: number }; m.emissiveIntensity = g.day + (g.night - g.day) * Math.min(1, level); }
    for (const m of built.skies) { m.color.set(mood.skyBottom); m.emissive.set(mood.skyBottom); m.emissiveIntensity = level > 0.8 ? 0.35 : 0.75; }
    if (level <= 0.05) return;
    const at = new THREE.Vector3();
    const near = built.practicals.map(p => ({ p, d: p.obj.getWorldPosition(at.clone()).distanceTo(focus), pos: p.obj.getWorldPosition(new THREE.Vector3()) }))
      .filter(x => x.d < x.p.distance * 2.2).sort((a, b) => a.d - b.d).slice(0, this.lamps.length);
    near.forEach((x, i) => {
      const lamp = this.lamps[i];
      lamp.position.copy(x.pos); lamp.color.set(x.p.color);
      lamp.intensity = x.p.intensity * level; lamp.distance = x.p.distance * 1.6; lamp.decay = 1.6;
    });
  }

  duration() { return this.total; }

  // The same statistics the reference was measured with, so the look is checked by number instead of opinion.
  measure() {
    const gl = this.renderer.getContext();
    const w = this.width, h = this.height;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const luma: number[] = [];
    let satSum = 0, n = 0;
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) {
      const p = (y * w + x) * 4;
      const r = pixels[p] / 255, g = pixels[p + 1] / 255, b = pixels[p + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      luma.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
      satSum += (max - min) / (max + 1e-5); n++;
    }
    luma.sort((a, b) => a - b);
    const mean = luma.reduce((s, v) => s + v, 0) / n;
    const std = Math.sqrt(luma.reduce((s, v) => s + (v - mean) * (v - mean), 0) / n);
    const round = (v: number) => Math.round(v * 1000) / 1000;
    return { lumMean: round(mean), lumStd: round(std), p2: round(luma[Math.floor(n * 0.02)]), p98: round(luma[Math.floor(n * 0.98)]), sat: round(satSum / n) };
  }

  dispose() {
    this.clearCast();
    this.post.dispose();
  }
}

export const isFlatScene = (scene: { kit?: string } | null | undefined) => scene?.kit === 'flat';
// Rendered at 720x1280 and upscaled to 1080x1920 by ffmpeg: about twice as fast on a laptop GPU.
export const FLAT_RENDER_SIZE = { vertical: { width: 720, height: 1280 } };
