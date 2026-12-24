import * as THREE from 'three';
import type { Element3D } from './types';
import { drawProceduralCharacter, isProceduralCharacterPreset } from './procedural-character';
import { sampleCharacterPath } from '../electron/core/code-character-motion.mjs';

const WIDTH = 512;
const HEIGHT = 768;
const OUTLINE = '#30252a';
const HAIR_COLORS = ['#38251f', '#57382b', '#302c3f', '#6a3d2c'];
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

export type SpriteCharacterInstance = {
  group: THREE.Group;
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  shadow: THREE.Mesh;
  headTexture: HTMLImageElement | null;
  bodyTexture: HTMLImageElement | null;
  id: string;
  lastFrame: number;
};

function colorForId(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return HAIR_COLORS[Math.abs(hash) % HAIR_COLORS.length];
}

function limb(ctx: CanvasRenderingContext2D, start: [number, number], end: [number, number], color: string, width: number) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...start);
  ctx.lineTo(...end);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width + 10;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawSkis(ctx: CanvasRenderingContext2D, color: string, braking: boolean) {
  const skis: [number, number, number, number][] = braking
    ? [[-116, 718, -25, 748], [116, 718, 25, 748]]
    : [[-111, 718, -58, 748], [111, 718, 58, 748]];
  for (const [x1, y1, x2, y2] of skis) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(x1 * 0.7, y1 + 12, x2, y2);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 27;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(x1 * 0.7, y1 + 12, x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.fillStyle = '#e9eff2';
    ctx.fillRect((x1 + x2) * 0.5 - 8, y1 + 11, 16, 5);
  }
}

function drawPatrolSoldier(
  ctx: CanvasRenderingContext2D,
  item: Element3D,
  time: number,
  headTexture: HTMLImageElement | null,
  bodyTexture: HTMLImageElement | null,
) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const actionAt = Number(item.actionAt || 0);
  const phase = Math.max(0, time - actionAt);
  const waving = item.action === 'wave' && time >= actionAt;
  const wavePhase = phase * 7.5;
  const sway = waving ? Math.sin(wavePhase) : 0;
  const handX = 137 + sway * 50;
  const handY = 177 + (waving ? Math.cos(wavePhase) * 24 : 0);
  const bob = Math.sin(time * 2.2) * 2;

  ctx.save();
  ctx.translate(256, bob);

  const limb = (start: [number, number], end: [number, number], width = 8) => {
    ctx.beginPath();
    ctx.moveTo(...start);
    ctx.lineTo(...end);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = width + 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#756a37';
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const hand = (x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(waving ? Math.sin(wavePhase) * 0.45 : 0);
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#211e1c';
    ctx.fill();
    ctx.restore();
  };

  limb([-34, 438], [-42, 565], 7);
  limb([-42, 565], [-61, 713], 7);
  limb([34, 438], [45, 565], 7);
  limb([45, 565], [61, 708], 7);
  limb([-78, 301], [-101, 374], 7);
  limb([-101, 374], [-96, 446], 7);
  limb([78, 301], [124, 245], 7);
  limb([124, 245], [handX, handY], 7);

  const bodyReady = bodyTexture?.complete && bodyTexture.naturalWidth > 0;
  if (bodyReady && bodyTexture) {
    ctx.drawImage(bodyTexture, -95, 276, 190, 161);
  } else {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(-76, 280);
    ctx.quadraticCurveTo(-98, 286, -100, 319);
    ctx.lineTo(-92, 417);
    ctx.quadraticCurveTo(0, 448, 92, 417);
    ctx.lineTo(100, 319);
    ctx.quadraticCurveTo(98, 286, 76, 280);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#897a42';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 7;
    ctx.stroke();
  }

  const headReady = headTexture?.complete && headTexture.naturalWidth > 0;
  if (headReady && headTexture) {
    ctx.drawImage(headTexture, -157, 28, 314, 244);
  } else {
    ctx.fillStyle = '#f3eee1';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 207, 114, 78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#596034';
    ctx.beginPath();
    ctx.ellipse(0, 140, 158, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#211e1c';
    for (const x of [-39, 39]) {
      ctx.beginPath();
      ctx.ellipse(x, 185, 9, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-39, 224);
    ctx.quadraticCurveTo(0, 253, 39, 224);
    ctx.quadraticCurveTo(0, 268, -39, 224);
    ctx.fill();
  }

  hand(-96, 446);
  hand(handX, handY);
  ctx.restore();
}

function drawCharacter(ctx: CanvasRenderingContext2D, item: Element3D, time: number, instance: SpriteCharacterInstance) {
  if (item.characterPreset === 'patrol-soldier') {
    drawPatrolSoldier(ctx, item, time, instance.headTexture, instance.bodyTexture);
    return;
  }
  if (isProceduralCharacterPreset(item.characterPreset)) {
    drawProceduralCharacter(ctx, item, time);
    return;
  }

  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const skin = item.skin || '#e9b38d';
  const shirt = item.color || '#47778d';
  const hair = item.hair || colorForId(item.id);
  const mood = item.mood || 'neutral';
  const action = item.action || 'idle';
  const phase = Math.max(0, time - Number(item.actionAt || 0));
  const active = time >= Number(item.actionAt || 0);
  const travelMotion = sampleCharacterPath(item.position, item.travel, time, action);
  const skiing = action === 'ski' && active;
  const braking = action === 'brake' && active;
  const waving = action === 'wave' && active;
  const wave = waving ? Math.sin(phase * 7) : 0;
  const travelEnd = item.travel ? item.travel.startAt + item.travel.duration : Infinity;
  const gaitBlend = item.travel ? smooth((time - item.travel.startAt) / 0.18) * smooth((travelEnd - time) / 0.18) : 1;
  const travelDistance = item.travel
    ? Math.hypot(item.travel.to[0] - item.position[0], item.travel.to[2] - item.position[2])
    : 0;
  const gaitPhase = item.travel
    ? travelMotion.progress * Math.max(1, Math.round(travelDistance * 1.25)) * Math.PI * 2
    : phase * 4.5;
  const gait = action === 'walk' && active ? Math.sin(gaitPhase) * gaitBlend : 0;
  const bounce = action === 'walk' && active ? Math.abs(Math.sin(phase * 9)) * 8 * gaitBlend
    : skiing || braking ? 0 : Math.sin(time * 2.2) * 2;
  const talk = action === 'talk' && active ? Math.sin(phase * 7) : 0;
  const crouch = action === 'sit_down' && active ? smooth(phase / 0.45) * 46 : 0;
  const jolt = action === 'jolt' && active ? Math.exp(-Math.pow((phase - 0.08) / 0.12, 2)) : 0;
  const look = item.facing === undefined ? 0 : Math.max(-1, Math.min(1, item.facing));
  const center = 256;
  const bodyY = bounce + crouch;
  const shirtGradient = ctx.createLinearGradient(155, 340, 365, 565);
  shirtGradient.addColorStop(0, shirt);
  shirtGradient.addColorStop(1, '#283d53');
  const skinGradient = ctx.createLinearGradient(165, 135, 340, 345);
  skinGradient.addColorStop(0, '#fff0d6');
  skinGradient.addColorStop(0.45, skin);
  skinGradient.addColorStop(1, '#b87560');

  ctx.save();
  ctx.translate(center, bodyY - jolt * 14);
  if (skiing || braking) {
    ctx.translate(0, 450);
    ctx.rotate(skiing ? -0.1 + travelMotion.bank : 0.035);
    ctx.translate(0, -450);
  }
  ctx.rotate(-jolt * 0.05);

  const leftArm = [-118 + gait * 27, 445 + bodyY + talk * 8] as [number, number];
  const rightArm = [118 - gait * 27, 445 + bodyY - talk * 8] as [number, number];
  const leftElbow = skiing || braking ? [-132, 455 + bodyY] as [number, number] : [-102 - gait * 25, 505 + bodyY] as [number, number];
  const rightElbow = waving ? [101, 305 + wave * 7] as [number, number]
    : skiing || braking ? [132, 455 + bodyY] as [number, number] : [102 + gait * 25, 505 + bodyY] as [number, number];
  const leftHand = skiing || braking ? [-164, 492 + bodyY] as [number, number] : [-95 - gait * 37, 558 + bodyY - talk * 18] as [number, number];
  const rightHand = waving ? [77 + wave * 13, 184 + Math.abs(wave) * 7] as [number, number]
    : skiing || braking ? [164, 492 + bodyY] as [number, number] : [95 + gait * 37, 558 + bodyY + talk * 18] as [number, number];
  if (skiing || braking) {
    for (const [hand, side] of [[leftHand, -1], [rightHand, 1]] as const) {
      ctx.beginPath();
      ctx.moveTo(hand[0], hand[1]);
      ctx.lineTo(side * 202, 717);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 13;
      ctx.stroke();
      ctx.strokeStyle = '#d7e3e8';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }
  limb(ctx, [leftArm[0] * 0.72, leftArm[1] - 52], leftElbow, shirt, 42);
  limb(ctx, [rightArm[0] * 0.72, rightArm[1] - 52], rightElbow, shirt, 42);
  limb(ctx, leftElbow, leftHand, shirt, 36);
  limb(ctx, rightElbow, rightHand, shirt, 36);

  const leftHip: [number, number] = [-48, 552 + bodyY];
  const rightHip: [number, number] = [48, 552 + bodyY];
  const leftKnee: [number, number] = [-55 + gait * 23 - (skiing ? 8 : 0), (skiing ? 625 : 640) - crouch * 0.35];
  const rightKnee: [number, number] = [55 - gait * 23 + (skiing ? 8 : 0), (skiing ? 625 : 640) - crouch * 0.35];
  const leftFoot: [number, number] = [-72 + gait * 34 - (braking ? 8 : 0), 716 - crouch * 0.25];
  const rightFoot: [number, number] = [72 - gait * 34 + (braking ? 8 : 0), 716 - crouch * 0.25];
  limb(ctx, leftHip, leftKnee, '#46505d', 43);
  limb(ctx, rightHip, rightKnee, '#46505d', 43);
  limb(ctx, leftKnee, leftFoot, '#46505d', 36);
  limb(ctx, rightKnee, rightFoot, '#46505d', 36);
  if (skiing || braking) drawSkis(ctx, '#d58c4c', braking);
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.ellipse(leftFoot[0] - 4, leftFoot[1] + 3, 42, 19, -0.08, 0, Math.PI * 2);
  ctx.ellipse(rightFoot[0] + 4, rightFoot[1] + 3, 42, 19, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0b374';
  ctx.beginPath();
  ctx.ellipse(leftFoot[0] - 4, leftFoot[1], 36, 14, -0.08, 0, Math.PI * 2);
  ctx.ellipse(rightFoot[0] + 4, rightFoot[1], 36, 14, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(-92, 370 + bodyY);
  ctx.quadraticCurveTo(-88, 330 + bodyY, -48, 324 + bodyY);
  ctx.lineTo(48, 324 + bodyY);
  ctx.quadraticCurveTo(88, 330 + bodyY, 92, 370 + bodyY);
  ctx.lineTo(108, 548 + bodyY);
  ctx.quadraticCurveTo(0, 583 + bodyY, -108, 548 + bodyY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shirtGradient;
  ctx.beginPath();
  ctx.moveTo(-84, 370 + bodyY);
  ctx.quadraticCurveTo(-78, 340 + bodyY, -43, 337 + bodyY);
  ctx.lineTo(43, 337 + bodyY);
  ctx.quadraticCurveTo(78, 340 + bodyY, 84, 370 + bodyY);
  ctx.lineTo(96, 538 + bodyY);
  ctx.quadraticCurveTo(0, 566 + bodyY, -96, 538 + bodyY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e9c47d';
  ctx.fillRect(-76, 514 + bodyY, 152, 15);
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-10, 509 + bodyY, 20, 24);
  ctx.fillStyle = '#f2d89b';
  ctx.fillRect(-5, 514 + bodyY, 10, 14);
  ctx.fillStyle = '#f3e5c4';
  ctx.beginPath();
  ctx.moveTo(-30, 340 + bodyY);
  ctx.lineTo(0, 383 + bodyY);
  ctx.lineTo(30, 340 + bodyY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.roundRect(-38, 286 + bodyY, 76, 85, 24);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.fillRect(-31, 287 + bodyY, 62, 67);

  const headY = 205 + bodyY - jolt * 16;
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.ellipse(0, headY, 113, 127, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinGradient;
  ctx.beginPath();
  ctx.ellipse(-4, headY - 5, 105, 118, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.moveTo(-105, headY - 36);
  ctx.quadraticCurveTo(-108, headY - 148, 0, headY - 132);
  ctx.quadraticCurveTo(104, headY - 132, 105, headY - 36);
  ctx.quadraticCurveTo(60, headY - 69, 8, headY - 58);
  ctx.quadraticCurveTo(-46, headY - 47, -105, headY - 36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(-92, headY + 8, 24, 64, 0.08, 0, Math.PI * 2);
  ctx.ellipse(92, headY + 10, 22, 59, -0.08, 0, Math.PI * 2);
  ctx.fill();
  if (skiing || braking) {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(-108, headY - 127, 216, 92, 40);
    ctx.fill();
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.roundRect(-101, headY - 122, 202, 78, 35);
    ctx.fill();
    ctx.fillStyle = '#f2c56b';
    ctx.fillRect(-62, headY - 117, 124, 9);
  }

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(-108, headY + 15, 17, 25, 0, 0, Math.PI * 2);
  ctx.ellipse(108, headY + 15, 17, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b87560';
  for (const ear of [-108, 108]) {
    ctx.beginPath();
    ctx.arc(ear, headY + 15, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const eyeY = headY + 9;
  const eyeGap = 40;
  const pupilShift = look * 5;
  ctx.strokeStyle = hair;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const eyeX = side * eyeGap;
    ctx.beginPath();
    ctx.moveTo(eyeX - 13, eyeY - 25 + (mood === 'worried' ? -side * 7 : 0));
    ctx.lineTo(eyeX + 13, eyeY - 25 + (mood === 'worried' ? side * 4 : 0));
    ctx.stroke();
    if (action === 'blink' && active && phase % 3.2 > 3.05) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(eyeX - 12, eyeY);
      ctx.lineTo(eyeX + 12, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fff8ec';
      ctx.beginPath();
      ctx.ellipse(eyeX, eyeY, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(eyeX + pupilShift, eyeY + 3, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = hair;
    ctx.lineWidth = 9;
  }

  if (skiing || braking) {
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(-82, eyeY - 19, 164, 42, 18);
    ctx.fill();
    ctx.fillStyle = '#8fc8d3';
    ctx.beginPath();
    ctx.roundRect(-74, eyeY - 12, 148, 28, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(-61, eyeY - 9, 26, 4);
    ctx.strokeStyle = '#f2c56b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, eyeY - 8);
    ctx.lineTo(0, eyeY + 12);
    ctx.stroke();
  }

  ctx.fillStyle = '#b87560';
  ctx.beginPath();
  ctx.ellipse(12 + look * 5, headY + 39, 10, 16, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (mood === 'shocked') ctx.ellipse(0, headY + 72, 12, 17, 0, 0, Math.PI * 2);
  else if (mood === 'worried') ctx.arc(0, headY + 94, 24, 1.1 * Math.PI, 1.9 * Math.PI);
  else if (mood === 'smile') ctx.arc(0, headY + 57, 28, 0.15 * Math.PI, 0.85 * Math.PI);
  else ctx.moveTo(-17, headY + 70 + (action === 'talk' && active ? Math.sin(phase * 8) * 4 : 0));
  if (mood === 'neutral' || mood === 'talking') ctx.lineTo(17, headY + 70);
  ctx.stroke();

  ctx.fillStyle = skin;
  for (const hand of [leftHand, rightHand]) {
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  ctx.restore();
}

export function createSpriteCharacter(item: Element3D): SpriteCharacterInstance {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create the 2D character canvas.');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.02,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.center.set(0.5, 0);
  sprite.userData.id = item.id;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.43, 24),
    new THREE.MeshBasicMaterial({ color: '#10202a', transparent: true, opacity: 0.22, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.scale.set(1, 0.42, 1);

  const group = new THREE.Group();
  group.userData.id = item.id;
  group.add(shadow, sprite);
  const headTexture = item.headTextureDataUrl ? new Image() : null;
  const bodyTexture = item.bodyTextureDataUrl ? new Image() : null;
  const instance = { group, sprite, canvas, context, texture, shadow, headTexture, bodyTexture, id: item.id, lastFrame: -1 };
  for (const [image, source, label] of [
    [headTexture, item.headTextureDataUrl, 'head'],
    [bodyTexture, item.bodyTextureDataUrl, 'body'],
  ] as const) {
    if (!image || !source) continue;
    image.onload = () => { instance.lastFrame = -1; };
    image.onerror = () => console.error(`Could not load patrol-soldier ${label} texture.`);
    image.src = source;
  }
  updateSpriteCharacter(instance, item, 0);
  return instance;
}

export function updateSpriteCharacter(instance: SpriteCharacterInstance, item: Element3D, local: number) {
  const scale = Math.max(0.1, Number(item.scale?.[1]) || 1);
  const motion = sampleCharacterPath(item.position, item.travel, local, item.action);
  const origin = new THREE.Vector3(...motion.position);
  origin.y -= 0.42;
  instance.group.position.copy(origin);
  instance.sprite.scale.set((WIDTH / HEIGHT) * 2.36 * scale, 2.36 * scale, 1);
  instance.shadow.scale.set(1.05 * scale, 0.42 * scale, 1);
  const frame = Math.floor(local * 60);
  if (frame !== instance.lastFrame) {
    drawCharacter(instance.context, item, local, instance);
    instance.texture.needsUpdate = true;
    instance.lastFrame = frame;
  }
}
