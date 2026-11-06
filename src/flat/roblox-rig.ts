import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { armsFor, SPRITE_SCALE, type CastSpec, type DrawState } from './character';

// Roblox story shorts: an original blocky figure (cube head, box torso, rigid box limbs that swing at the joints)
// with a drawn face on the head. Bright plastic materials, no ink. Sizes match the shared camera model
// (head centre about 1.52 m, top about 1.75 m).
const HEAD = 0.44, TORSO_W = 0.66, TORSO_H = 0.66, DEPTH = 0.33, LIMB = 0.32, LEG_H = 0.64;
const SHOULDER_Y = LEG_H + TORSO_H;           // 1.30
const HEAD_Y = SHOULDER_Y + HEAD / 2 + 0.01;  // 1.53
const HEAD_PX = SPRITE_SCALE.FIGURE_HEIGHT / 3.5;

const box = new THREE.BoxGeometry(1, 1, 1);
const rounded = new RoundedBoxGeometry(1, 1, 1, 2, .12);
const materials = new Map<string, THREE.MeshStandardMaterial>();
const mat = (color: string, rough = 0.42) => {
  const key = color + rough;
  let m = materials.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 }); materials.set(key, m); }
  return m;
};
function block(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(box, mat(color)); m.scale.set(w, h, d); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

// Face drawing: classic blocky-game faces. Each expression is a small set of parameters.
type Face = { eye: number; brow: number; browIn: number; mouth: 'smile' | 'grin' | 'frown' | 'o' | 'flat' | 'smirk' | 'teeth' | 'wavy'; tears?: boolean; sweat?: boolean; closed?: boolean; look?: number; blush?: boolean };
const FACES: Record<string, Face> = {
  neutral: { eye: 1, brow: 0, browIn: 0, mouth: 'smile' }, happy: { eye: 1, brow: 0.1, browIn: -0.1, mouth: 'grin' },
  grin: { eye: 1, brow: 0.1, browIn: 0, mouth: 'teeth' }, laughing: { eye: 1, brow: 0.2, browIn: -0.1, mouth: 'teeth', closed: true },
  smug: { eye: 0.7, brow: 0, browIn: 0.3, mouth: 'smirk' }, sly: { eye: 0.6, brow: -0.1, browIn: 0.4, mouth: 'smirk', look: 0.6 },
  knowing: { eye: 0.7, brow: 0.1, browIn: 0.2, mouth: 'smirk' }, proud: { eye: 0.8, brow: 0.1, browIn: 0, mouth: 'grin' },
  excited: { eye: 1.3, brow: 0.4, browIn: -0.2, mouth: 'teeth' }, love: { eye: 1, brow: 0.2, browIn: -0.2, mouth: 'grin', blush: true },
  relieved: { eye: 1, brow: 0.2, browIn: -0.3, mouth: 'smile', closed: true }, innocent: { eye: 1.2, brow: 0.3, browIn: -0.4, mouth: 'smile' },
  surprised: { eye: 1.4, brow: 0.5, browIn: 0, mouth: 'o' }, shocked: { eye: 1.6, brow: 0.6, browIn: 0, mouth: 'o' },
  scared: { eye: 1.5, brow: 0.5, browIn: -0.5, mouth: 'wavy', sweat: true }, terrified: { eye: 1.7, brow: 0.6, browIn: -0.6, mouth: 'o', sweat: true },
  panicked: { eye: 1.6, brow: 0.6, browIn: -0.5, mouth: 'teeth', sweat: true }, nervous: { eye: 1.1, brow: 0.3, browIn: -0.4, mouth: 'wavy', sweat: true },
  worried: { eye: 1.1, brow: 0.3, browIn: -0.5, mouth: 'frown' }, guilty: { eye: 0.9, brow: 0.2, browIn: -0.4, mouth: 'wavy', look: -0.7 },
  sheepish: { eye: 0.9, brow: 0.2, browIn: -0.3, mouth: 'teeth', blush: true }, embarrassed: { eye: 0.9, brow: 0.2, browIn: -0.4, mouth: 'wavy', blush: true },
  sad: { eye: 1, brow: 0.2, browIn: -0.6, mouth: 'frown' }, crying: { eye: 1, brow: 0.3, browIn: -0.6, mouth: 'frown', tears: true, closed: true },
  pleading: { eye: 1.4, brow: 0.4, browIn: -0.7, mouth: 'frown' }, angry: { eye: 0.9, brow: -0.3, browIn: 0.8, mouth: 'frown' },
  furious: { eye: 0.9, brow: -0.4, browIn: 1, mouth: 'teeth' }, annoyed: { eye: 0.6, brow: -0.1, browIn: 0.5, mouth: 'flat' },
  disgusted: { eye: 0.7, brow: -0.2, browIn: 0.5, mouth: 'wavy' }, suspicious: { eye: 0.5, brow: -0.2, browIn: 0.6, mouth: 'flat', look: 0.6 },
  skeptical: { eye: 0.7, brow: 0.1, browIn: 0.3, mouth: 'flat' }, confused: { eye: 1, brow: 0.3, browIn: 0.1, mouth: 'wavy' },
  thinking: { eye: 0.9, brow: 0.2, browIn: 0.2, mouth: 'flat', look: 0.7 }, determined: { eye: 0.9, brow: -0.2, browIn: 0.6, mouth: 'flat' },
  'evil-grin': { eye: 0.7, brow: -0.3, browIn: 0.8, mouth: 'teeth' }, deadpan: { eye: 0.55, brow: 0, browIn: 0, mouth: 'flat' },
  bored: { eye: 0.5, brow: -0.05, browIn: 0, mouth: 'flat', look: 0.4 }, sleepy: { eye: 0.3, brow: 0, browIn: 0, mouth: 'flat' },
  exhausted: { eye: 0.4, brow: 0.1, browIn: -0.3, mouth: 'wavy' }, dizzy: { eye: 1, brow: 0.2, browIn: 0, mouth: 'wavy' },
  pain: { eye: 0.3, brow: 0.3, browIn: -0.6, mouth: 'teeth', closed: true }, cold: { eye: 1, brow: 0.3, browIn: -0.4, mouth: 'wavy' },
  hot: { eye: 0.8, brow: 0.2, browIn: -0.3, mouth: 'o', sweat: true }, hungry: { eye: 1.1, brow: 0.2, browIn: -0.2, mouth: 'o' },
  tasting: { eye: 1, brow: 0.2, browIn: 0, mouth: 'smile', closed: true }, whistling: { eye: 1, brow: 0.2, browIn: 0, mouth: 'o', look: 0.4 },
  dead: { eye: 1, brow: 0, browIn: 0, mouth: 'flat', closed: true },
};
export const ROBLOX_FACE_NAMES = Object.keys(FACES);

function drawFace(ctx: CanvasRenderingContext2D, size: number, expression: string, blink: boolean, talk: number, athletic = false) {
  const F = FACES[expression] || FACES.neutral, u = size / 100, ink = '#1b1b1f';
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const look = (F.look || 0) * 3 * u;
  for (const side of [-1, 1]) {
    const ex = 50 + side * 17, ey = 45;
    if (blink || F.closed) {
      ctx.beginPath(); ctx.moveTo((ex - 7) * u, ey * u); ctx.quadraticCurveTo(ex * u, (ey + (F.mouth === 'teeth' || F.mouth === 'grin' || F.mouth === 'smile' ? -5 : 4)) * u, (ex + 7) * u, ey * u);
      ctx.strokeStyle = ink; ctx.lineWidth = 3.4 * u; ctx.stroke();
    } else {
      const h = 11.5 * F.eye, w = 7 * Math.min(1.25, 0.75 + F.eye * 0.25);
      if(athletic){ctx.beginPath();ctx.ellipse(ex*u,ey*u,(w+4)*u,(h+1)*u,0,0,Math.PI*2);ctx.fillStyle='#fffdf5';ctx.fill();}
      ctx.beginPath(); ctx.ellipse(ex * u + look, ey * u, w * u*(athletic?.55:1), h * u*(athletic?.72:1), 0, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill();
      ctx.beginPath(); ctx.ellipse(ex * u + look - 1.6 * u, (ey - h * 0.35) * u, 1.8 * u, 2.4 * u, 0, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    }
    // Brow: inner end rises (worried) or drops (angry).
    const by = ey - 14 - F.brow * 6, inner = F.browIn * 5;
    ctx.beginPath(); ctx.moveTo((ex - side * 8) * u, (by + inner) * u); ctx.lineTo((ex + side * 8) * u, (by - inner * 0.3) * u);
    ctx.strokeStyle = ink; ctx.lineWidth = 5 * u; ctx.stroke();
  }
  const my = 70;
  ctx.strokeStyle = ink; ctx.lineWidth = 4.6 * u; ctx.fillStyle = ink;
  const mouth = talk > 0.12 ? 'o' : F.mouth;
  ctx.beginPath();
  if (mouth === 'smile') { ctx.moveTo(38 * u, my * u); ctx.quadraticCurveTo(50 * u, (my + 9) * u, 62 * u, my * u); ctx.stroke(); }
  else if (mouth === 'grin') { ctx.moveTo(34 * u, (my - 2) * u); ctx.quadraticCurveTo(50 * u, (my + 14) * u, 66 * u, (my - 2) * u); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); }
  else if (mouth === 'teeth') { ctx.moveTo(32 * u, (my - 3) * u); ctx.quadraticCurveTo(50 * u, (my + 16) * u, 68 * u, (my - 3) * u); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); ctx.save(); ctx.clip(); ctx.fillStyle = '#ffffff'; ctx.fillRect(30 * u, (my - 3) * u, 40 * u, 4.5 * u); ctx.restore(); }
  else if (mouth === 'frown') { ctx.moveTo(38 * u, (my + 5) * u); ctx.quadraticCurveTo(50 * u, (my - 5) * u, 62 * u, (my + 5) * u); ctx.stroke(); }
  else if (mouth === 'o') { const r = 4 + Math.max(talk, 0.5) * 5; ctx.ellipse(50 * u, (my + 2) * u, r * 0.8 * u, r * u, 0, 0, Math.PI * 2); ctx.fill(); }
  else if (mouth === 'smirk') { ctx.moveTo(40 * u, (my + 2) * u); ctx.quadraticCurveTo(54 * u, (my + 5) * u, 64 * u, (my - 4) * u); ctx.stroke(); }
  else if (mouth === 'wavy') { ctx.moveTo(38 * u, my * u); for (let i = 1; i <= 4; i++) ctx.lineTo((38 + i * 6) * u, (my + (i % 2 ? 3 : -2)) * u); ctx.stroke(); }
  else { ctx.moveTo(40 * u, (my + 1) * u); ctx.lineTo(60 * u, (my + 1) * u); ctx.stroke(); }
  if (F.sweat) { ctx.beginPath(); ctx.ellipse(80 * u, 30 * u, 3 * u, 4.5 * u, 0, 0, Math.PI * 2); ctx.fillStyle = '#7cc8f0'; ctx.fill(); }
  if (F.tears) for (const side of [-1, 1]) { ctx.fillStyle = 'rgba(110,190,240,0.9)'; ctx.fillRect((50 + side * 16 - 2) * u, 50 * u, 4 * u, 20 * u); }
  if (F.blush) for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse((50 + side * 25) * u, 58 * u, 6 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(240,110,120,0.55)'; ctx.fill(); }
}

const SKINS = ['#f5cd30', '#f2c27e', '#e8b48a', '#c98d5e', '#a8714a']; // classic yellow first; darker tones stay light enough for the drawn face to read
export class RobloxRig {
  readonly group = new THREE.Group();
  private root = new THREE.Group();
  private head = new THREE.Group();
  private arms: THREE.Group[] = [];
  private legs: THREE.Group[] = [];
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private faceMesh: THREE.Mesh;
  private faceKey = '';
  private extras: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  // Anchor follows the actual animated arm, including character turns and motion.
  handWorldPosition(hand: 'left' | 'right', target = new THREE.Vector3()) {
    const arm = this.arms[hand === 'left' ? 0 : 1];
    arm.updateWorldMatrix(true, false);
    return arm.localToWorld(target.set(0, -TORSO_H + 0.06, DEPTH * 0.52));
  }

  constructor(private spec: CastSpec, simple = false) {
    this.group.add(this.root);
    const seed = Array.from(String(spec.name || spec.outfit || 'x')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0xffff, 3);
    const skin = spec.skin && spec.skin !== '#f7f3ea' ? spec.skin : SKINS[seed % SKINS.length];
    const shirt = spec.outfit || '#3b82f6', pants = spec.legs || '#2b3a55';
    block(this.root, TORSO_W, TORSO_H, DEPTH, shirt, 0, LEG_H + TORSO_H / 2, 0);
    const acc = new Set(spec.accessories || []);
    if (acc.has('tie')) block(this.root, 0.08, 0.36, 0.02, spec.trim || '#c23b3b', 0, LEG_H + TORSO_H * 0.62, DEPTH / 2 + 0.01);
    if (acc.has('apron')) block(this.root, 0.5, 0.5, 0.02, spec.trim || '#f2ede2', 0, LEG_H + TORSO_H * 0.42, DEPTH / 2 + 0.01);
    if (acc.has('badge')) block(this.root, 0.08, 0.08, 0.02, '#e8c655', -0.17, LEG_H + TORSO_H * 0.72, DEPTH / 2 + 0.01);
    if (acc.has('scarf')) block(this.root, TORSO_W + 0.04, 0.1, DEPTH + 0.04, spec.trim && spec.trim !== '#f4ecd8' ? spec.trim : '#d9a62e', 0, SHOULDER_Y - 0.05, 0);
    for (const side of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(side * (TORSO_W / 2 + LIMB / 2), SHOULDER_Y - 0.06, 0); this.root.add(arm);
      block(arm, LIMB, TORSO_H, DEPTH, spec.athletic ? skin : shirt, 0, -TORSO_H / 2 + 0.06, 0);
      block(arm, LIMB * 0.98, 0.16, DEPTH * 0.98, skin, 0, -TORSO_H + 0.06, 0);
      this.arms.push(arm);
      const leg = new THREE.Group(); leg.position.set(side * LIMB / 2 * 1.02, LEG_H, 0); this.root.add(leg);
      block(leg, LIMB, LEG_H, DEPTH, spec.athletic?skin:pants, 0, -LEG_H / 2, 0);
      if(spec.athletic){
        block(leg,LIMB*1.02,.27,DEPTH*1.02,pants,0,-.135,0);
        block(leg,LIMB*.94,.25,DEPTH*.96,skin,0,-.42,0);
        block(leg,LIMB*.96,.13,DEPTH,'#f0eee4',0,-.56,0);
        const shoe=block(leg,LIMB*1.08,.14,.49,'#e1bd69',0,-.58,.07);shoe.geometry=rounded;
        block(leg,LIMB*1.1,.045,.5,'#f0eee4',0,-.635,.07);
      }
      this.legs.push(leg);
    }
    this.head.position.y = HEAD_Y; this.root.add(this.head);
    const headBlock=block(this.head, HEAD, HEAD, HEAD, skin);
    if(spec.athletic)headBlock.geometry=rounded;
    if(spec.athletic){
      const c=document.createElement('canvas');c.width=256;c.height=160;const ctx=c.getContext('2d')!;
      ctx.fillStyle='#f5f0dc';ctx.fillRect(0,0,256,160);ctx.fillStyle='#203440';ctx.textAlign='center';ctx.font='bold 24px Arial';ctx.fillText('FIELD DAY',128,35);ctx.font='bold 88px Arial';ctx.fillText(spec.bib||'81',128,125);
      const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;this.textures.push(tex);
      const m=new THREE.MeshStandardMaterial({map:tex,roughness:.8});this.extras.push(m);
      const bib=new THREE.Mesh(new THREE.PlaneGeometry(.37,.23),m);bib.position.set(0,.91,DEPTH/2+.005);this.root.add(bib);
      for(const x of [-.27,.27])block(this.root,.055,.6,.015,'#e8e8dc',x,1,DEPTH/2+.003);
    }
    this.canvas.width = this.canvas.height = simple ? 128 : 256;
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace;
    this.faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(HEAD * 0.98, HEAD * 0.98), new THREE.MeshStandardMaterial({ map: this.texture, transparent: true, roughness: 0.5, depthWrite: false }));
    this.faceMesh.position.z = HEAD / 2 + 0.003; this.faceMesh.renderOrder = 1; this.head.add(this.faceMesh);
    // Hair, caps and hats as blocks.
    const hairColor = spec.hairColor || ['#2a1e18', '#5a3a22', '#c9a15a', '#1a1a1a'][seed % 4];
    const hat = spec.hat && spec.hat !== 'none' ? spec.hat : '';
    const top = HEAD / 2;
    if(spec.athletic){
      for(let i=0;i<11;i++){
        const angle=i*2.399,tuft=block(this.head,.16,.18,.34,hairColor,Math.cos(angle)*.15,top+.04+(i%3)*.04,Math.sin(angle)*.12);
        tuft.geometry=rounded;tuft.rotation.set(.2+(i%3)*.18,angle,.3*Math.sin(i));
      }
    }
    if (!spec.athletic && !hat && spec.hair !== 'none' && spec.hair !== 'bald_ring') {
      block(this.head, HEAD * 1.04, 0.12, HEAD * 1.04, hairColor, 0, top + 0.04, 0);
      block(this.head, HEAD * 1.04, HEAD * 0.5, 0.06, hairColor, 0, top - HEAD * 0.2, -HEAD / 2 - 0.02);
      if (spec.hair === 'long') block(this.head, HEAD * 1.05, HEAD * 0.9, 0.08, hairColor, 0, -0.05, -HEAD / 2 - 0.03);
      if (spec.hair === 'bun') block(this.head, 0.16, 0.16, 0.16, hairColor, 0, top + 0.14, -0.08);
      if (spec.hair === 'messy') for (const x of [-0.12, 0, 0.12]) block(this.head, 0.1, 0.08, 0.1, hairColor, x, top + 0.13, 0.04);
    }
    const hatColor = spec.hatColor || '#2b2a33';
    if (hat === 'cap' || hat === 'helmet') { block(this.head, HEAD * 1.06, 0.14, HEAD * 1.06, hatColor, 0, top + 0.05, 0); block(this.head, HEAD * 0.9, 0.03, 0.18, hatColor, 0, top - 0.01, HEAD / 2 + 0.08); }
    else if (hat === 'top_hat') { block(this.head, HEAD * 0.8, 0.34, HEAD * 0.8, hatColor, 0, top + 0.2, 0); block(this.head, HEAD * 1.25, 0.03, HEAD * 1.25, hatColor, 0, top + 0.02, 0); }
    else if (hat === 'bowler' || hat === 'beret' || hat === 'nightcap' || hat === 'cowboy' || hat === 'chef' || hat === 'crown') {
      const color = hat === 'chef' ? '#fbf8f0' : hat === 'crown' ? '#e8c655' : hat === 'nightcap' ? '#c8423b' : hatColor;
      block(this.head, HEAD * 0.92, hat === 'chef' ? 0.3 : 0.16, HEAD * 0.92, color, 0, top + (hat === 'chef' ? 0.16 : 0.09), 0);
      if (hat === 'cowboy' || hat === 'bowler') block(this.head, HEAD * 1.4, 0.03, HEAD * 1.4, color, 0, top + 0.02, 0);
    }
    if (acc.has('glasses')) { block(this.head, HEAD * 0.82, 0.05, 0.02, '#1b1b1f', 0, 0.05, HEAD / 2 + 0.012); }
    if (acc.has('moustache')) block(this.head, 0.16, 0.04, 0.02, hairColor, 0, -0.06, HEAD / 2 + 0.012);
    if (acc.has('beard')) block(this.head, HEAD * 0.8, 0.14, 0.04, hairColor, 0, -HEAD * 0.4, HEAD / 2 + 0.01);
    if(spec.athletic)this.root.traverse(o=>{if(o instanceof THREE.Mesh&&o.geometry===box)o.geometry=rounded;});
  }

  update(s: DrawState) {
    const blink = (() => { const t = (s.time + s.seed * 3.1) % 3.3; return t < 0.12; })();
    const key = `${s.expression}|${blink}|${Math.round((s.talk ?? 0) * 3)}`;
    if (key !== this.faceKey) { this.faceKey = key; drawFace(this.canvas.getContext('2d')!, this.canvas.width, s.expression, blink, s.talk ?? 0, this.spec.athletic); this.texture.needsUpdate = true; }
    const walking = s.walk !== 0;
    this.root.position.set(0, walking ? Math.abs(Math.sin(s.walk)) * 0.03 : 0, 0); this.root.rotation.set(0, 0, 0);
    // Rigid arms: the shared pose library gives a hand target; point the whole arm at it.
    const arms = armsFor(s.pose, s.time + s.seed, s.walk);
    [arms.left, arms.right].forEach(([, , hx, hy], i) => {
      const side = i === 0 ? -1 : 1, x = hx / HEAD_PX, y = hy / HEAD_PX;
      const swing = Math.atan2(-x * side, Math.max(0.05, y)) * side;
      const raise = y < 0.3 ? Math.min(2.6, (0.3 - y) * 1.6) : 0;
      this.arms[i].rotation.set(walking ? Math.sin(s.walk + i * Math.PI) * 0.6 : -raise * 0.45, 0, -swing * 0.9 - side * (y < 0 ? raise * 0.55 : 0));
    });
    const sit = s.pose === 'sit';
    this.legs.forEach((leg, i) => leg.rotation.set(sit ? -Math.PI / 2 : walking ? Math.sin(s.walk + i * Math.PI + Math.PI) * 0.6 : 0, 0, 0));
    if (sit) this.root.position.y = -LEG_H * 0.9 + 0.32;
    if (s.pose === 'fall') { const k = Math.min(1, s.time * 2.5); this.root.rotation.x = -k * Math.PI / 2; this.root.position.y = k * 0.18; }
    if (s.pose === 'slump') this.head.rotation.x = 0.3; else this.head.rotation.x = 0;
    this.head.rotation.y = (s.facing || 0) * 0.2 + (s.look ?? 0) * 0.25;
    if(this.spec.athletic){
      if(s.pose==='stand')this.arms.forEach((a,i)=>a.rotation.set(0,0,(i?1:-1)*.08));
      if(s.pose==='wave'){this.arms[0].rotation.set(0,0,-.08);this.arms[1].rotation.set(-.12,0,2.45+Math.sin(s.time*7)*.18);}
      if(s.pose==='point'){this.arms[0].rotation.set(0,0,-.08);this.arms[1].rotation.set(-.2,0,1.45);}
      if(s.pose==='run'||s.pose==='walk'){
        const phase=s.time*(s.pose==='run'?12:7),amp=s.pose==='run'?.9:.4;
        this.legs.forEach((leg,i)=>leg.rotation.set(Math.sin(phase+i*Math.PI)*amp,0,0));
        this.arms.forEach((arm,i)=>arm.rotation.set(-Math.sin(phase+i*Math.PI)*amp,0,(i?1:-1)*.06));
        this.root.position.y=Math.abs(Math.sin(phase))*(s.pose==='run'?.09:.025);this.root.rotation.x=.08;
      }
      if(s.pose==='lie'){
        this.root.rotation.x=-Math.PI/2;this.root.position.y=.23;
        this.arms.forEach((a,i)=>a.rotation.set(0,0,(i?1:-1)*.65));this.legs.forEach(l=>l.rotation.set(0,0,0));
      }
      if(s.pose==='ground-sit'){
        this.root.position.y=-.52;this.legs.forEach(l=>l.rotation.set(-Math.PI/2,0,0));this.arms.forEach((a,i)=>a.rotation.set(-.25,0,(i?1:-1)*.1));
      }
      if(s.pose==='crouch'){
        this.root.position.y=-.25;this.root.rotation.x=.35;this.legs.forEach(l=>l.rotation.x=-.4);this.arms.forEach(a=>a.rotation.x=-.75);
      }
      if(s.pose==='cheer')this.arms.forEach((a,i)=>a.rotation.set(-.2,0,(i?1:-1)*(2.6+Math.sin(s.time*6)*.1)));
    }
  }

  dispose() { this.texture.dispose(); (this.faceMesh.material as THREE.Material).dispose();this.extras.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose()); }
}
