import * as THREE from 'three';
import { armsFor, drawHair, drawHat, SPRITE, SPRITE_SCALE, type ArmTarget, type CastSpec, type DrawState } from './character';
import { drawReferenceFace } from './rig';

// Rick's Clips-style characters for the Flat explainer style: deliberately simple flat cards standing in the 3D
// world. Measured spec (references/reports/characters.md): adults 3.5 head-heights (head 1 : torso 1.1 : legs 1.4),
// a white bean head (H/W 0.94, narrower chin), plum ink #241726, a one-colour bean body, single-stroke limbs and
// ink-dot hands, a lidded deadpan default face, light faces with a soft crescent, no blush and no catchlights.
// The detail belongs in the world, not on the character.
const INK = '#241726';
const HH = SPRITE_SCALE.FIGURE_HEIGHT / 3.5; // one head-height in canvas pixels
const W = HH / 0.94; // head width
const LAYER_CHARACTER = 1, LAYER_MASK = 2; // same numbers as LAYER in engine.ts

const geometry = new THREE.PlaneGeometry(SPRITE.unitsWide, SPRITE.unitsTall).translate(0, SPRITE.unitsTall / 2, 0);
const MASK_VERTEX = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const MASK_FRAGMENT = 'varying vec2 vUv;uniform sampler2D map;void main(){if(texture2D(map,vUv).a<.5)discard;gl_FragColor=vec4(0.,0.,0.,1.);}';

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `#${c.getHexString()}`;
}

function beanHead(ctx: CanvasRenderingContext2D, cx: number, cy: number, facing: number) {
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const n = s > 0 ? 2.3 : 1.75; // squarer jaw below, rounder crown above
    let x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * (W / 2);
    const y = Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * (HH / 2);
    x *= 1 - 0.12 * Math.max(0, y / (HH / 2)); // narrower chin
    x += facing * 0.04 * W * (1 - Math.pow(y / (HH / 2), 2)); // a slight bulge toward the facing side
    if (i) ctx.lineTo(cx + x, cy + y); else ctx.moveTo(cx + x, cy + y);
  }
  ctx.closePath();
}

// Thick-thin outline: a second, offset pass makes the shadow side (down and right) heavier.
function inkStroke(ctx: CanvasRenderingContext2D, path: () => void, width: number) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK;
  path(); ctx.lineWidth = width; ctx.stroke();
  ctx.save(); ctx.translate(width * 0.22, width * 0.28); path(); ctx.lineWidth = width * 0.75; ctx.stroke(); ctx.restore();
}

function drawCard(ctx: CanvasRenderingContext2D, spec: CastSpec, s: DrawState, blink: number) {
  const { width: CW, height: CH } = ctx.canvas;
  ctx.setTransform(CW / SPRITE.width, 0, 0, CH / SPRITE.height, 0, 0);
  ctx.clearRect(0, 0, SPRITE.width, SPRITE.height);
  const cx = SPRITE.width / 2, ground = SPRITE.height - 14;
  const stepping = s.walk !== 0 || s.pose === 'march';
  const bob = stepping ? Math.abs(Math.sin(s.walk)) * HH * 0.18 : 0; // measured bob 3-7% of height
  const sit = s.pose === 'sit' ? HH * 0.55 : 0;
  const hipY = ground - HH * 1.4 - bob + sit, neckY = hipY - HH * 1.1, headY = neckY - HH * 0.42;
  const bodyW = W * 0.62, outfit = spec.outfit || '#3f6fc4';
  const limb = W * 0.045, facing = s.facing || 0;

  // Legs: one stroke each, short foot strokes toward the facing side.
  const swing = stepping ? Math.sin(s.walk) * HH * 0.32 : 0;
  ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineWidth = limb;
  for (const [side, sw] of [[-1, swing], [1, -swing]] as const) {
    const hx = cx + side * W * 0.13, fx = hx + sw * 0.6, fy = ground - (stepping ? Math.max(0, Math.sin(s.walk + (side > 0 ? Math.PI : 0))) * HH * 0.12 : 0);
    ctx.beginPath();
    if (s.pose === 'sit') { ctx.moveTo(hx, hipY); ctx.lineTo(hx + facing * HH * 0.5, hipY + 4); ctx.lineTo(hx + facing * HH * 0.5, hipY + HH * 0.55); }
    else { ctx.moveTo(hx, hipY - 6); ctx.lineTo(fx, fy); ctx.lineTo(fx + (facing || side * 0.4) * W * 0.16, fy); }
    ctx.stroke();
  }

  // Bean body: one colour with a broad gradient toward the shadow side.
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(cx - bodyW * 0.36, neckY);
    ctx.bezierCurveTo(cx - bodyW * 0.62, neckY + HH * 0.25, cx - bodyW * 0.62, hipY - HH * 0.05, cx - bodyW * 0.42, hipY + HH * 0.06);
    ctx.quadraticCurveTo(cx, hipY + HH * 0.2, cx + bodyW * 0.42, hipY + HH * 0.06);
    ctx.bezierCurveTo(cx + bodyW * 0.62, hipY - HH * 0.05, cx + bodyW * 0.62, neckY + HH * 0.25, cx + bodyW * 0.36, neckY);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(cx - bodyW / 2, 0, cx + bodyW / 2, 0);
  g.addColorStop(0, outfit); g.addColorStop(0.55, outfit); g.addColorStop(1, shade(outfit, 0.62));
  body(); ctx.fillStyle = g; ctx.fill();
  // One identifying item at most: a belt, straps, an apron, a tie or a badge.
  ctx.save(); body(); ctx.clip();
  const acc = new Set(spec.accessories || []);
  const trim = spec.trim || '#f2ede2';
  if (acc.has('straps')) { ctx.strokeStyle = trim; ctx.lineWidth = W * 0.06; ctx.beginPath(); ctx.moveTo(cx - bodyW * 0.45, neckY + 8); ctx.lineTo(cx + bodyW * 0.45, hipY); ctx.moveTo(cx + bodyW * 0.45, neckY + 8); ctx.lineTo(cx - bodyW * 0.45, hipY); ctx.stroke(); }
  else if (acc.has('apron')) { ctx.fillStyle = trim; ctx.fillRect(cx - bodyW * 0.28, neckY + HH * 0.2, bodyW * 0.56, HH * 1.0); }
  else if (acc.has('tie')) { ctx.fillStyle = spec.trim || '#c23b3b'; ctx.beginPath(); ctx.moveTo(cx - 8, neckY); ctx.lineTo(cx + 8, neckY); ctx.lineTo(cx + 11, neckY + HH * 0.55); ctx.lineTo(cx, neckY + HH * 0.66); ctx.lineTo(cx - 11, neckY + HH * 0.55); ctx.fill(); }
  else if (spec.trim) { ctx.fillStyle = spec.trim; ctx.fillRect(cx - bodyW, hipY - HH * 0.1, bodyW * 2, HH * 0.09); }
  if (acc.has('badge')) { ctx.fillStyle = '#e8c655'; ctx.beginPath(); ctx.arc(cx - bodyW * 0.2, neckY + HH * 0.3, 9, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  inkStroke(ctx, body, W * 0.03);

  // Arms: the pose library, drawn as single strokes with ink-dot hands.
  const arms = armsFor(s.pose, s.time + s.seed, s.walk);
  if (s.poseFrom && s.poseFrom !== s.pose && (s.poseBlend ?? 1) < 1) {
    const from = armsFor(s.poseFrom, s.time + s.seed, s.walk), k = s.poseBlend ?? 1;
    for (const side of ['left', 'right'] as const) arms[side] = arms[side].map((v, i) => from[side][i] + (v - from[side][i]) * k) as ArmTarget;
  }
  for (const [name, sign] of [['left', -1], ['right', 1]] as const) {
    const sx = cx + sign * bodyW * 0.42, sy = neckY + HH * 0.22, [ex, ey, hx, hy] = arms[name];
    ctx.strokeStyle = INK; ctx.lineWidth = W * 0.04;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + ex, sy + ey, sx + hx, sy + hy); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(sx + hx, sy + hy, W * 0.038, 0, Math.PI * 2); ctx.fill();
  }

  // Head: white bean with a soft crescent on the shadow side, then the face, hair and hat.
  const fx = cx + facing * W * 0.04;
  drawHair(ctx, spec, fx, headY, facing, true);
  beanHead(ctx, cx, headY, facing); ctx.fillStyle = spec.skin || '#f6f3ee'; ctx.fill();
  ctx.save(); beanHead(ctx, cx, headY, facing); ctx.clip();
  ctx.fillStyle = 'rgba(190,178,214,0.42)'; ctx.beginPath(); ctx.ellipse(cx + W * 0.42, headY + HH * 0.2, W * 0.42, HH * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  inkStroke(ctx, () => beanHead(ctx, cx, headY, facing), W * 0.034);
  ctx.save(); ctx.translate(fx + facing * W * 0.075, headY);
  const deadpan = (s.expression || 'neutral') === 'neutral' ? 0.7 : 1; // the reference default is lidded and deadpan
  drawReferenceFace(ctx, s.swapBlink ? 'neutral' : s.expression, blink === 1 || !!s.swapBlink, s.look ?? 0, blink === 0.5 ? 0.5 * deadpan : deadpan);
  ctx.restore();
  drawHair(ctx, spec, fx, headY, facing, false);
  drawHat(ctx, spec, fx, headY);
}

export class CardFigure {
  readonly group = new THREE.Group();
  readonly billboard = true;
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private material: THREE.MeshBasicMaterial;
  private key = '';

  constructor(private spec: CastSpec, simple = false) {
    // Main characters render at double resolution so faces stay sharp in close-ups; crowds stay light.
    this.canvas.width = simple ? SPRITE.width / 2 : SPRITE.width * 2;
    this.canvas.height = simple ? SPRITE.height / 2 : SPRITE.height * 2;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
    const card = new THREE.Mesh(geometry, this.material);
    card.castShadow = true; card.frustumCulled = false; card.layers.set(LAYER_CHARACTER);
    card.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.texture, alphaTest: 0.5, side: THREE.DoubleSide });
    // The mask stamps the card out of the world ink pass: the card carries its own plum outline.
    const mask = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: MASK_VERTEX, fragmentShader: MASK_FRAGMENT, uniforms: { map: { value: this.texture } }, side: THREE.DoubleSide }));
    mask.frustumCulled = false; mask.layers.set(LAYER_MASK);
    this.group.add(card, mask);
  }

  setTint(color: THREE.Color) { this.material.color.copy(color); }

  update(s: DrawState) {
    const blink = this.blinkLevel(s);
    // Redraw only when something visible changed: holds stay dead still, as measured.
    const walk = s.walk ? Math.round(s.walk * 10) : 0;
    const key = [s.pose, s.expression, s.facing, blink, walk, s.swapBlink ? 1 : 0, s.poseFrom || '', Math.round((s.poseBlend ?? 1) * 10), Math.round((s.look ?? 0) * 4)].join('|');
    if (key === this.key) return;
    this.key = key;
    drawCard(this.ctx, this.spec, s, blink);
    this.texture.needsUpdate = true;
  }

  // Measured blinks: every 0.5-2.3 s, 4 frames shaped half, shut, shut, half.
  private blinkLevel(s: DrawState) {
    const hash = (n: number) => { const x = Math.sin(n * 12.9898 + s.seed * 78.233) * 43758.5453; return x - Math.floor(x); };
    const t = s.time + s.seed * 5.3, period = 1.4, k = Math.floor(t / period), start = k * period + hash(k) * 0.9, d = t - start;
    if (d < 0 || d >= 4 / 30) return 0;
    const f = Math.floor(d * 30); return f === 0 || f === 3 ? 0.5 : 1;
  }

  dispose() { this.texture.dispose(); this.material.dispose(); }
}
