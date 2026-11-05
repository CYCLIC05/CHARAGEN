// "3D informational" renderer (see docs/styles/realistic-3d.md): ONE persistent assembly grows through the whole
// film like a time-lapse. Parts appear on their words (rise, drop, pour, slide, grow, fade) and turn into a
// see-through green x-ray when the narration names them. Clean realistic look: sky, sun shadows, textured
// materials, a cutaway ground block. One calm camera move per shot.
import * as THREE from 'three';

export type BPart = {
  id: string; kind: string; material?: string; color?: string;
  pos?: number[]; size?: number[]; rot?: number[]; points?: number[][]; radius?: number; count?: number; text?: string; hole?: number[]; cut?: number;
  at?: number; anim?: string; over?: number; until?: number; highlights?: number[];
};
export type BShot = { id: string; duration: number; title?: string; b3: { move?: string; target?: number[]; dist?: number; yaw?: number; pitch?: number } };
export type BOverlay = { kind: 'photo' | 'quote' | 'title' | 'label'; at: number; until: number; src?: string; text?: string; caption?: string; side?: 'left' | 'right' };
export type BScene = { kit: 'build3d'; style: string; format?: string; parts: BPart[]; shots: BShot[]; sky?: string; cut?: number; look?: string; overlays?: BOverlay[] };
let CLAY = false; // 3D documentaries: a clay-render diorama; colour is reserved for the story (material "accent").
export const B3_SIZE = { vertical: { width: 720, height: 1280 }, wide: { width: 1280, height: 720 } };

const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ---------- Procedural textures ----------
const texCache = new Map<string, THREE.CanvasTexture>();
function noiseTex(kind: string, base: string) {
  const key = `${kind}:${base}`; const hit = texCache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 256; const ctx = c.getContext('2d')!; const r = rng(key.length * 977 + base.charCodeAt(1));
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  const col = new THREE.Color(base);
  const dot = (n: number, size: number, spread: number, alpha: number) => { for (let i = 0; i < n; i++) { const k = (r() - 0.5) * spread; const cc = col.clone().offsetHSL(0, 0, k); ctx.fillStyle = `rgba(${cc.r * 255 | 0},${cc.g * 255 | 0},${cc.b * 255 | 0},${alpha})`; const s = size * (0.5 + r()); ctx.fillRect(r() * 256, r() * 256, s, s); } };
  if (kind === 'gravel') { for (let i = 0; i < 500; i++) { const cc = col.clone().offsetHSL(0, 0, (r() - 0.5) * 0.35); ctx.fillStyle = `#${cc.getHexString()}`; ctx.beginPath(); ctx.ellipse(r() * 256, r() * 256, 4 + r() * 6, 3 + r() * 5, r() * 3, 0, 7); ctx.fill(); } }
  else if (kind === 'brick') { for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) { ctx.fillStyle = `#${col.clone().offsetHSL(0, 0, (r() - 0.5) * 0.1).getHexString()}`; ctx.fillRect(x * 52 + (y % 2) * 26 + 2, y * 32 + 2, 48, 28); } }
  else if (kind === 'wood') { for (let i = 0; i < 40; i++) { ctx.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; ctx.lineWidth = 1 + r() * 2; ctx.beginPath(); const y = r() * 256; ctx.moveTo(0, y); ctx.bezierCurveTo(80, y + 6, 170, y - 6, 256, y); ctx.stroke(); } }
  else if (kind === 'grass') dot(2500, 2, 0.25, 0.6);
  else dot(kind === 'soil' ? 1800 : 1200, kind === 'soil' ? 3 : 2, kind === 'soil' ? 0.18 : 0.1, 0.45);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t;
}
const MATERIALS: Record<string, { color: string; tex?: string; rough: number; metal?: number; opacity?: number }> = {
  concrete: { color: '#c9c7c0', tex: 'concrete', rough: 0.9 }, soil: { color: '#7a5636', tex: 'soil', rough: 1 }, clay: { color: '#a8543a', tex: 'soil', rough: 1 },
  gravel: { color: '#9a9a96', tex: 'gravel', rough: 1 }, steel: { color: '#8a8f96', rough: 0.4, metal: 0.8 }, water: { color: '#3a8ad8', rough: 0.1, opacity: 0.6 },
  wood: { color: '#b8875a', tex: 'wood', rough: 0.8 }, brick: { color: '#a8553f', tex: 'brick', rough: 0.9 }, glass: { color: '#bfe3f2', rough: 0.05, opacity: 0.35 },
  grass: { color: '#5c9a3e', tex: 'grass', rough: 1 }, tar: { color: '#1e1e22', rough: 0.6 }, pvc: { color: '#f2f2f0', rough: 0.5 }, plaster: { color: '#ece6da', tex: 'concrete', rough: 0.9 },
  roof: { color: '#5a4a48', tex: 'concrete', rough: 0.8 }, rock: { color: '#8a8478', tex: 'soil', rough: 1 }, paint: { color: '#e8e2d4', rough: 0.7 }, copper: { color: '#c8763a', rough: 0.35, metal: 0.9 },
};
function material(name = 'concrete', color?: string) {
  if (CLAY) {
    if (name === 'accent') return new THREE.MeshStandardMaterial({ color: color || '#d8323a', roughness: 0.6, emissive: color || '#d8323a', emissiveIntensity: 0.12 });
    const tone = name === 'water' ? '#c4d6e2' : name === 'glass' ? '#dfe6ea' : name === 'soil' || name === 'clay' || name === 'rock' ? '#d6d2ca' : name === 'grass' ? '#e2e2dc' : name === 'tar' ? '#8a8a88' : name === 'steel' || name === 'copper' ? '#cfd0d2' : '#ecebe7';
    return new THREE.MeshStandardMaterial({ color: tone, roughness: 0.92, transparent: name === 'water' || name === 'glass', opacity: name === 'water' ? 0.7 : name === 'glass' ? 0.45 : 1 });
  }
  const m = MATERIALS[name] || MATERIALS.concrete, base = color || m.color;
  const mat = new THREE.MeshStandardMaterial({ color: m.tex ? '#ffffff' : base, roughness: m.rough, metalness: m.metal ?? 0, transparent: m.opacity != null, opacity: m.opacity ?? 1 });
  if (m.tex) { mat.map = noiseTex(m.tex, base).clone(); mat.map.needsUpdate = true; }
  return mat;
}

// ---------- Part builders: origin at the bottom centre unless stated ----------
function buildPart(p: BPart, seed: number): THREE.Object3D {
  const g = new THREE.Group(), [w, h, d] = p.size || [1, 1, 1], mat = material(p.material, p.color), r = rng(seed);
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material = mat) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; return x; };
  const tex = (m: THREE.MeshStandardMaterial, sx: number, sy: number) => { if (m.map) m.map.repeat.set(Math.max(1, sx), Math.max(1, sy)); };
  switch (p.kind) {
    case 'cylinder': { const c = mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 28)); c.position.y = h / 2; g.add(c); break; }
    case 'pipe': {
      const pts = (p.points?.length ? p.points : [[-1, 0, 0], [1, 0, 0]]).map(q => new THREE.Vector3(q[0], q[1], q[2]));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
      g.add(mesh(new THREE.TubeGeometry(curve, Math.max(16, pts.length * 12), p.radius ?? 0.08, 14, false)));
      if (p.text === 'holes') for (let i = 0; i < 30; i++) { const q = curve.getPoint(i / 30); const hole = new THREE.Mesh(new THREE.SphereGeometry((p.radius ?? 0.08) * 0.35, 6, 4), new THREE.MeshBasicMaterial({ color: '#202020' })); hole.position.copy(q).add(new THREE.Vector3(0, p.radius ?? 0.08, 0)); g.add(hole); }
      break;
    }
    case 'gravel': { const n = Math.min(600, p.count ?? 220), geo = new THREE.DodecahedronGeometry(0.06, 0); for (let i = 0; i < n; i++) { const s = mesh(geo); s.position.set((r() - 0.5) * w, r() * h, (r() - 0.5) * d); s.scale.setScalar(0.6 + r() * 0.9); s.rotation.set(r() * 3, r() * 3, 0); g.add(s); } break; }
    case 'rebar': { const n = Math.max(2, p.count ?? 6), m = material('steel'); for (let i = 0; i < n; i++) { const v = mesh(new THREE.CylinderGeometry(0.02, 0.02, h, 6), m); v.position.set(-w / 2 + (i + 0.5) * w / n, h / 2, 0); g.add(v); } for (let k = 1; k < 4; k++) { const hz = mesh(new THREE.CylinderGeometry(0.018, 0.018, w, 6), m); hz.rotation.z = Math.PI / 2; hz.position.y = (h * k) / 4; g.add(hz); } break; }
    case 'water': { const b = mesh(new THREE.BoxGeometry(w, h, d)); b.position.y = h / 2; g.add(b); break; }
    case 'soil': case 'grass': {
      // A cutaway ground block "like a cake cut open from the side": everything in front of z = cut is removed,
      // and an optional pit (hole = [width, depth, length]) is dug out around x = 0, z = 0.
      const zBack = -d / 2, zFront = Math.min(d / 2, p.cut ?? 0), [hw, hdep, hl] = p.hole || [0, 0, 0];
      const grass = p.kind === 'grass', layers = grass ? 1 : Math.max(1, p.count ?? 3), cols = ['#7a5636', '#6a4a2e', '#8a6a44', '#5a3e28'];
      const top = grass ? 0.06 : 0, bottom = grass ? 0 : -h;
      for (let i = 0; i < layers; i++) {
        const y1 = grass ? top : -h + (h / layers) * (layers - i), y0 = grass ? 0 : -h + (h / layers) * (layers - i - 1);
        const m = grass ? mat : CLAY ? material('soil', ['#d6d2ca', '#cfcac1', '#c8c3b9'][i % 3]) : material(p.material || 'soil', p.color || cols[i % cols.length]); tex(m, w / 2, Math.max(1, (y1 - y0) * 1.5));
        const add = (x0: number, x1: number, a0: number, a1: number, z0: number, z1: number) => { if (x1 - x0 < 0.001 || a1 - a0 < 0.001 || z1 - z0 < 0.001) return; const b = mesh(new THREE.BoxGeometry(x1 - x0, a1 - a0, z1 - z0), m); b.position.set((x0 + x1) / 2, (a0 + a1) / 2, (z0 + z1) / 2); g.add(b); };
        if (!hw) { add(-w / 2, w / 2, y0, y1, zBack, zFront); continue; }
        add(-w / 2, -hw / 2, y0, y1, zBack, zFront); add(hw / 2, w / 2, y0, y1, zBack, zFront);
        add(-hw / 2, hw / 2, y0, y1, zBack, Math.min(zFront, -hl / 2));
        const yHole = grass ? -1 : -hdep; if (y0 < yHole) add(-hw / 2, hw / 2, y0, Math.min(y1, yHole), Math.max(zBack, -hl / 2), zFront);
      }
      void bottom; break;
    }
    case 'roof': { const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(0, h); shape.lineTo(w / 2, 0); shape.closePath(); const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }); geo.translate(0, 0, -d / 2); g.add(mesh(geo)); break; }
    case 'window': { const fr = material('paint', '#f4f4f0'); const f = mesh(new THREE.BoxGeometry(w, h, 0.08), fr); f.position.y = h / 2; g.add(f); const gl = mesh(new THREE.BoxGeometry(w * 0.85, h * 0.85, 0.1), material('glass')); gl.position.y = h / 2; g.add(gl); break; }
    case 'stairs': { const n = Math.max(3, p.count ?? 8); for (let i = 0; i < n; i++) { const s = mesh(new THREE.BoxGeometry(w, h / n, d / n)); s.position.set(0, (h / n) * (i + 0.5), d / 2 - (d / n) * (i + 0.5)); g.add(s); } break; }
    case 'pump': { const body = mesh(new THREE.CylinderGeometry(w * 0.35, w * 0.35, h * 0.6, 20), material('steel', '#3a6ad8')); body.position.y = h * 0.3; g.add(body); const top = mesh(new THREE.BoxGeometry(w * 0.5, h * 0.2, w * 0.5), material('steel')); top.position.y = h * 0.7; g.add(top); const fl = mesh(new THREE.SphereGeometry(w * 0.12, 12, 8), material('pvc', '#f2c84b')); fl.position.set(w * 0.4, h * 0.45, 0); g.add(fl); break; }
    case 'fan': { const hub = mesh(new THREE.CylinderGeometry(w * 0.15, w * 0.15, 0.1, 16)); hub.rotation.x = Math.PI / 2; g.add(hub); for (let i = 0; i < 4; i++) { const b = mesh(new THREE.BoxGeometry(w * 0.45, w * 0.12, 0.02)); b.position.x = w * 0.25; const arm = new THREE.Group(); arm.add(b); arm.rotation.z = (i * Math.PI) / 2; arm.name = 'blade'; g.add(arm); } g.name = 'fan'; break; }
    case 'battery': { const b = mesh(new THREE.BoxGeometry(w, h, d), material('paint', '#2a2a2e')); b.position.y = h / 2; g.add(b); for (const s of [-1, 1]) { const t = mesh(new THREE.CylinderGeometry(w * 0.08, w * 0.08, h * 0.12, 10), material('paint', s < 0 ? '#c83a3a' : '#2a2a2a')); t.position.set(s * w * 0.3, h * 1.06, 0); g.add(t); } break; }
    case 'tree': { const t = mesh(new THREE.CylinderGeometry(0.08, 0.12, h * 0.5, 8), material('wood', '#6a4a2a')); t.position.y = h * 0.25; g.add(t); const c = mesh(new THREE.IcosahedronGeometry(w / 2, 1), material('grass', '#4a8a36')); c.position.y = h * 0.7; g.add(c); break; }
    case 'label': {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const cx = cv.getContext('2d')!; cx.font = '900 70px Arial Black, Arial'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = 10; cx.strokeStyle = '#102010'; cx.strokeText(p.text || '', 256, 68, 490); cx.fillStyle = '#ffffff'; cx.fillText(p.text || '', 256, 68, 490);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(w || 2, (w || 2) / 4, 1); s.renderOrder = 20; g.add(s); break;
    }
    case 'arrow': { const shaft = mesh(new THREE.CylinderGeometry(0.05, 0.05, h * 0.75, 10), material('paint', p.color || '#e8413a')); shaft.position.y = h * 0.375; g.add(shaft); const head = mesh(new THREE.ConeGeometry(0.14, h * 0.25, 14), material('paint', p.color || '#e8413a')); head.position.y = h * 0.875; g.add(head); break; }
    // Documentary stand-ins (size = overall [length x, height y, width z]); real web models can replace them later.
    case 'ship': {
      const hull = new THREE.Shape(); hull.moveTo(-w / 2, h * 0.35); hull.lineTo(w / 2, h * 0.35); hull.lineTo(w * 0.42, 0); hull.lineTo(-w * 0.46, 0); hull.closePath();
      const hg = new THREE.ExtrudeGeometry(hull, { depth: d, bevelEnabled: false }); hg.translate(0, 0, -d / 2); g.add(mesh(hg));
      const deck = mesh(new THREE.BoxGeometry(w * 0.94, h * 0.03, d * 0.96)); deck.position.y = h * 0.36; g.add(deck);
      const bridge = mesh(new THREE.BoxGeometry(w * 0.12, h * 0.4, d * 0.9)); bridge.position.set(-w * 0.38, h * 0.57, 0); g.add(bridge);
      const n = Math.max(2, p.count ?? 6); for (let i = 0; i < n; i++) { const c = mesh(new THREE.BoxGeometry(w * 0.62 / n * 0.9, h * 0.18, d * 0.85)); c.position.set(-w * 0.26 + (i + 0.5) * (w * 0.62 / n), h * 0.46, 0); g.add(c); }
      break;
    }
    case 'plane': {
      const fus = mesh(new THREE.CapsuleGeometry(h * 0.18, w * 0.8, 6, 16)); fus.rotation.z = Math.PI / 2; fus.position.y = h * 0.5; g.add(fus);
      const wing = mesh(new THREE.BoxGeometry(w * 0.22, h * 0.04, d)); wing.position.set(w * 0.02, h * 0.45, 0); g.add(wing);
      const tail = mesh(new THREE.BoxGeometry(w * 0.12, h * 0.04, d * 0.35)); tail.position.set(-w * 0.42, h * 0.55, 0); g.add(tail);
      const fin = mesh(new THREE.BoxGeometry(w * 0.12, h * 0.4, h * 0.04)); fin.position.set(-w * 0.43, h * 0.75, 0); g.add(fin);
      for (const sd of [-1, 1]) { const eng = mesh(new THREE.CylinderGeometry(h * 0.07, h * 0.07, w * 0.08, 12)); eng.rotation.z = Math.PI / 2; eng.position.set(w * 0.06, h * 0.36, sd * d * 0.22); g.add(eng); }
      break;
    }
    case 'bridge': {
      const deck = mesh(new THREE.BoxGeometry(w, h * 0.06, d)); deck.position.y = h; g.add(deck);
      const piers = Math.max(2, p.count ?? 4); for (let i = 0; i < piers; i++) { const pr = mesh(new THREE.BoxGeometry(w * 0.02 + 0.2, h, d * 0.6)); pr.position.set(-w / 2 + (i + 0.5) * (w / piers), h / 2, 0); g.add(pr); }
      const tr = Math.max(4, Math.round(w / 4)); for (let i = 0; i <= tr; i++) { const x = -w / 2 + (i * w) / tr; for (const sd of [-1, 1]) { const post = mesh(new THREE.BoxGeometry(0.12, h * 0.35, 0.12)); post.position.set(x, h * 1.2, sd * d * 0.45); g.add(post); } }
      for (const sd of [-1, 1]) { const rail = mesh(new THREE.BoxGeometry(w, 0.12, 0.12)); rail.position.set(0, h * 1.37, sd * d * 0.45); g.add(rail); }
      break;
    }
    case 'building': {
      const b = mesh(new THREE.BoxGeometry(w, h, d)); b.position.y = h / 2; g.add(b);
      const floors = Math.max(1, Math.round(h / 3)), cols = Math.max(1, Math.round(w / 2)), wm = material('glass');
      for (let f2 = 0; f2 < floors; f2++) for (let c = 0; c < cols; c++) { const win = mesh(new THREE.BoxGeometry(w / cols * 0.5, h / floors * 0.45, 0.04), wm); win.position.set(-w / 2 + (c + 0.5) * (w / cols), (f2 + 0.55) * (h / floors), d / 2 + 0.02); g.add(win); }
      break;
    }
    case 'car': {
      const body = mesh(new THREE.BoxGeometry(w, h * 0.45, d)); body.position.y = h * 0.4; g.add(body);
      const cab = mesh(new THREE.BoxGeometry(w * 0.55, h * 0.35, d * 0.9)); cab.position.set(-w * 0.05, h * 0.8, 0); g.add(cab);
      for (const [x, z] of [[-0.32, -0.5], [0.32, -0.5], [-0.32, 0.5], [0.32, 0.5]]) { const wh = mesh(new THREE.CylinderGeometry(h * 0.2, h * 0.2, d * 0.12, 14), material('tar')); wh.rotation.x = Math.PI / 2; wh.position.set(x * w, h * 0.2, z * d); g.add(wh); }
      break;
    }
    case 'person': {
      const body = mesh(new THREE.CapsuleGeometry(w * 0.25, h * 0.45, 4, 10)); body.position.y = h * 0.45; g.add(body);
      const head = mesh(new THREE.SphereGeometry(w * 0.22, 14, 10)); head.position.y = h * 0.88; g.add(head);
      break;
    }
    default: { if (MATERIALS[p.material || '']?.tex) tex(mat, Math.max(w, d) / 1.5, h / 1.5); const b = mesh(new THREE.BoxGeometry(w, h, d)); b.position.y = h / 2; g.add(b); }
  }
  const outer = new THREE.Group(); outer.add(g);
  const [x, y, z] = p.pos || [0, 0, 0]; outer.position.set(x, y, z);
  if (p.rot) outer.rotation.set(...(p.rot.map(v => (v * Math.PI) / 180) as [number, number, number]));
  outer.userData.inner = g; return outer;
}

const XRAY = new THREE.MeshBasicMaterial({ color: '#39ff6a', transparent: true, opacity: 0.55, depthWrite: false });

export class Build3dEngine {
  private world = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 9 / 16, 0.1, 400);
  private data: BScene = { kit: 'build3d', style: 'build3d', parts: [], shots: [] };
  private offsets: number[] = [];
  private objects: { part: BPart; obj: THREE.Object3D; mats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>; xray: THREE.MeshBasicMaterial }[] = [];
  private width = 720; private height = 1280;
  constructor(private renderer: THREE.WebGLRenderer) {
    this.world.add(new THREE.HemisphereLight('#dfefff', '#6a5a48', 1.4));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.6); sun.position.set(8, 14, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 60 }); sun.shadow.bias = -0.0004; this.world.add(sun);
  }
  setSize(w: number, h: number) { this.width = w; this.height = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  private hud = new THREE.Scene(); private hudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private hudCanvas = document.createElement('canvas'); private hudTex = new THREE.CanvasTexture(this.hudCanvas); private hudKey = ''; private images = new Map<string, HTMLImageElement>();
  setScene(scene: BScene) {
    CLAY = scene.look === 'clay';
    for (const o of this.objects) this.world.remove(o.obj);
    this.data = scene; this.offsets = []; let t = 0; for (const s of scene.shots) { this.offsets.push(t); t += s.duration; }
    const sky = document.createElement('canvas'); sky.width = 4; sky.height = 256; const sc = sky.getContext('2d')!; const gr = sc.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, CLAY ? '#cfd2d6' : scene.sky || '#7fb6e8'); gr.addColorStop(1, CLAY ? '#f2f2f0' : '#e8f1f6'); sc.fillStyle = gr; sc.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(sky); skyTex.colorSpace = THREE.SRGBColorSpace; this.world.background = skyTex;
    // Underground parts are sliced at the cut plane, like the ground itself, so the cross-section reads cleanly.
    const plane = scene.cut != null ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), scene.cut)] : null;
    this.renderer.localClippingEnabled = !!plane;
    this.objects = scene.parts.map((part, i) => {
      const obj = buildPart(part, i * 53 + 7); this.world.add(obj);
      const under = plane && (part.pos?.[1] ?? 0) + (part.size?.[1] ?? 1) <= 0.1 && part.kind !== 'label';
      const mats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>(), xray = XRAY.clone();
      obj.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; if (under) { (m.material as THREE.Material).clippingPlanes = plane; (m.material as THREE.Material).clipShadows = true; } mats.set(m, m.material); });
      if (under) xray.clippingPlanes = plane;
      return { part, obj, mats, xray };
    });
    // Overlays (real photos, pull quotes, title cards) are drawn on a 2D canvas laid over the 3D frame.
    this.hudTex.colorSpace = THREE.SRGBColorSpace; this.hud.clear();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this.hudTex, transparent: true, depthTest: false, depthWrite: false })); this.hud.add(quad); this.hudKey = '';
    const waits: Promise<void>[] = [];
    for (const o of scene.overlays || []) if (o.src && !this.images.has(o.src)) { const img = new Image(); this.images.set(o.src, img); waits.push(new Promise(res => { img.onload = () => res(); img.onerror = () => res(); img.src = o.src!; })); }
    return Promise.all(waits).then(() => true);
  }
  renderFrame(time: number) {
    // Parts: appear with their animation, glow green on their highlight words (rise 0.15 s, hold, fade 0.5 s).
    for (const { part, obj, mats, xray } of this.objects) {
      const at = part.at ?? 0, over = part.over ?? 0.8, k = ease((time - at) / over), inner = obj.userData.inner as THREE.Object3D;
      const gone = part.until != null && time > part.until;
      obj.visible = time >= at && !gone;
      inner.position.set(0, 0, 0); inner.scale.set(1, 1, 1);
      const [, h] = part.size || [1, 1, 1];
      if (obj.visible && k < 1) {
        switch (part.anim) {
          case 'drop': inner.position.y = (1 - k) * 4; break;
          case 'rise': inner.position.y = -(1 - k) * h; break;
          case 'pour': case 'grow': inner.scale.y = Math.max(0.001, k); break;
          case 'slide': inner.position.x = -(1 - k) * 3; break;
          case 'pop': inner.scale.setScalar(Math.max(0.001, k < 0.7 ? k / 0.7 * 1.08 : 1.08 - (k - 0.7) / 0.3 * 0.08)); break;
          default: if (part.kind === 'label') break; inner.scale.setScalar(Math.max(0.001, k));
        }
      }
      if (part.kind === 'water' && obj.visible) inner.scale.y = Math.max(0.001, ease((time - at) / Math.max(over, 1.5)));
      obj.traverse(o => { if (o.name === 'blade') o.rotation.z = time * 12 + (o.parent ? o.parent.children.indexOf(o) * Math.PI / 2 : 0); });
      let glow = 0;
      for (const hAt of part.highlights || []) { const d = time - hAt; if (d >= -0.05 && d < 1.6) glow = Math.max(glow, d < 0.15 ? (d + 0.05) / 0.2 : d < 1.1 ? 1 : 1 - (d - 1.1) / 0.5); }
      xray.opacity = 0.3 + 0.35 * glow;
      for (const [m, original] of mats) m.material = glow > 0.02 ? xray : original;
    }
    // Camera: shot target, distance, yaw and pitch, plus one calm move.
    let index = this.data.shots.length - 1;
    for (let i = 0; i < this.data.shots.length; i++) if (time < this.offsets[i] + this.data.shots[i].duration) { index = i; break; }
    const shot = this.data.shots[index];
    if (shot) {
      const c = shot.b3, local = Math.max(0, time - this.offsets[index]), k = ease(local / Math.max(1, shot.duration)), lin = local / Math.max(1, shot.duration);
      const target = new THREE.Vector3(...((c.target || [0, 1, 0]) as [number, number, number]));
      let dist = c.dist ?? 10, yaw = ((c.yaw ?? 25) * Math.PI) / 180, pitch = ((c.pitch ?? 18) * Math.PI) / 180;
      const move = c.move || 'push';
      if (move === 'push') dist *= 1.1 - 0.18 * k; else if (move === 'pull') dist *= 0.9 + 0.2 * k;
      else if (move === 'orbit') yaw += (lin - 0.5) * 0.6; else if (move === 'rise') { pitch += (k - 0.5) * 0.5; target.y += k * 0.8; }
      else if (move === 'pan') target.x += (lin - 0.5) * dist * 0.15;
      this.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      this.camera.lookAt(target);
    }
    this.renderer.render(this.world, this.camera);
    this.drawHud(time);
  }
  private drawHud(time: number) {
    const live = (this.data.overlays || []).filter(o => time >= o.at && time < o.until);
    if (!live.length) return;
    const W = this.width, H = this.height, key = live.map(o => `${o.kind}${o.at}:${Math.min(1, (time - o.at) / 0.4).toFixed(2)}:${Math.max(0, Math.min(1, (o.until - time) / 0.4)).toFixed(2)}`).join('|');
    if (key !== this.hudKey) {
      this.hudKey = key; this.hudCanvas.width = W; this.hudCanvas.height = H;
      const ctx = this.hudCanvas.getContext('2d')!, u = Math.min(W, H) / 720;
      for (const o of live) {
        const a = Math.min(1, (time - o.at) / 0.4, (o.until - time) / 0.4); ctx.save(); ctx.globalAlpha = Math.max(0, a);
        if (o.kind === 'title') { ctx.fillStyle = 'rgba(20,20,22,0.55)'; ctx.fillRect(0, H * 0.4, W, H * 0.2); ctx.fillStyle = '#ffffff'; ctx.font = `700 ${44 * u}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.text || '', W / 2, H * 0.48, W * 0.9); if (o.caption) { ctx.font = `${22 * u}px Arial`; ctx.fillStyle = '#e8e8e8'; ctx.fillText(o.caption, W / 2, H * 0.55, W * 0.9); } }
        else if (o.kind === 'label') { ctx.font = `800 ${30 * u}px Arial`; ctx.textAlign = 'center'; const tw = ctx.measureText(o.text || '').width; ctx.fillStyle = 'rgba(20,20,22,0.75)'; ctx.fillRect(W / 2 - tw / 2 - 18 * u, H * 0.1 - 26 * u, tw + 36 * u, 52 * u); ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle'; ctx.fillText(o.text || '', W / 2, H * 0.1); }
        else {
          const img = o.src ? this.images.get(o.src) : undefined, quote = o.kind === 'quote' && o.text;
          const maxW = W * (quote && W > H ? 0.42 : 0.8), maxH = H * (W > H ? 0.6 : 0.38);
          let w = maxW, h = maxH; if (img?.naturalWidth) { const k = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight); w = img.naturalWidth * k; h = img.naturalHeight * k; }
          const x = quote && W > H ? (o.side === 'right' ? W * 0.55 : W * 0.06) : (W - w) / 2, y = quote && W > H ? (H - h) / 2 : H * 0.12;
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 8 * u, y + 10 * u, w + 16 * u, h + 16 * u); ctx.fillStyle = '#fafafa'; ctx.fillRect(x - 8 * u, y - 8 * u, w + 16 * u, h + 16 * u);
          if (img?.naturalWidth) ctx.drawImage(img, x, y, w, h); else { ctx.fillStyle = '#cfcfcf'; ctx.fillRect(x, y, w, h); }
          if (o.caption) { ctx.fillStyle = '#1d1d22'; ctx.font = `600 ${18 * u}px Arial`; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(o.caption, x, y + h + 14 * u, w); }
          if (quote) {
            const qx = W > H ? (o.side === 'right' ? W * 0.06 : W * 0.55) : W * 0.08, qy = W > H ? H * 0.3 : y + h + 60 * u, qw = W > H ? W * 0.38 : W * 0.84;
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 4 * u; ctx.font = `italic 600 ${28 * u}px Georgia, serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
            ctx.save(); ctx.fillStyle = 'rgba(18,18,22,0.72)'; ctx.fillRect(qx - 20 * u, qy - 18 * u, qw + 40 * u, 200 * u); ctx.restore(); ctx.lineWidth = 0;
            const wordsQ = `“${o.text}”`.split(' '); let line = '', ly = qy;
            for (const wq of wordsQ) { const test = line ? line + ' ' + wq : wq; if (ctx.measureText(test).width > qw && line) { ctx.fillText(line, qx, ly); line = wq; ly += 38 * u; } else line = test; }
            if (line) ctx.fillText(line, qx, ly);
          }
        }
        ctx.restore();
      }
      this.hudTex.needsUpdate = true;
    }
    const auto = this.renderer.autoClear; this.renderer.autoClear = false; this.renderer.clearDepth(); this.renderer.render(this.hud, this.hudCam); this.renderer.autoClear = auto;
  }
}
