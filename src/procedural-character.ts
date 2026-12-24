import type { CodeCharacterPreset, Element3D } from './types';
import { sampleCharacterPath } from '../electron/core/code-character-motion.mjs';

const OUTLINE = '#30252a';
const palettes: Record<CodeCharacterPreset, { skin:string; hair:string; shirt:string; shadow:string; accent:string; pants:string; ski:string; hand:string; shoe:string }> = {
  '77-skier': { skin:'#f2c7a6', hair:'#49352c', shirt:'#c9433d', shadow:'#7b2c31', accent:'#f1c261', pants:'#344252', ski:'#d78b4b', hand:'#e7a54a', shoe:'#b86435' },
  dew: { skin:'#f4d0b4', hair:'#9d643e', shirt:'#247e91', shadow:'#185363', accent:'#f39b45', pants:'#394b56', ski:'#d58b4c', hand:'#e7a54a', shoe:'#b86435' },
  ren: { skin:'#e9bd9e', hair:'#46332d', shirt:'#294b6c', shadow:'#1c334d', accent:'#d88443', pants:'#343b49', ski:'#d58b4c', hand:'#e7a54a', shoe:'#b86435' },
  'teal-friend': { skin:'#efc6a9', hair:'#39231f', shirt:'#168c8e', shadow:'#126267', accent:'#e5a34d', pants:OUTLINE, ski:'#d58b4c', hand:'#e7a54a', shoe:'#b86435' },
  'stripe-friend': { skin:'#f0c9ad', hair:'#168c8e', shirt:'#f7f0e2', shadow:'#d8cbb8', accent:'#e6533e', pants:OUTLINE, ski:'#d58b4c', hand:'#e7a54a', shoe:'#b86435' },
  'sash-friend': { skin:'#ebc3a5', hair:'#46342d', shirt:'#29435e', shadow:'#1b3047', accent:'#dc8747', pants:OUTLINE, ski:'#d58b4c', hand:'#e7a54a', shoe:'#b86435' },
};

const clamp = (value:number, min:number, max:number) => Math.max(min, Math.min(max, value));
const smooth = (value:number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

export function isProceduralCharacterPreset(value:string|undefined): value is CodeCharacterPreset {
  return !!value && Object.prototype.hasOwnProperty.call(palettes, value);
}

function stroke(ctx:CanvasRenderingContext2D, start:[number,number], end:[number,number], color:string, width:number) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...start);
  ctx.lineTo(...end);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width + 9;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function roundedShape(ctx:CanvasRenderingContext2D, x:number, y:number, width:number, height:number, radius:number, fill:string|CanvasGradient|CanvasPattern) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 8;
  ctx.stroke();
}

function drawSkis(ctx:CanvasRenderingContext2D, color:string, braking:boolean, phase:number) {
  for (const side of [-1, 1]) {
    const heelX = side * 48;
    const tipX = braking ? side * 118 : side * (62 + Math.sin(phase) * 8);
    ctx.beginPath();
    ctx.moveTo(heelX, 700);
    ctx.quadraticCurveTo(side * 55, 725, tipX, 748);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(heelX, 700);
    ctx.quadraticCurveTo(side * 55, 725, tipX, 748);
    ctx.strokeStyle = color;
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.fillStyle = '#f4eee0';
    ctx.fillRect(side * 47 - 8, 713, 16, 5);
  }
}

function drawHair(ctx:CanvasRenderingContext2D, preset:CodeCharacterPreset, hair:string, shirt:string, accent:string) {
  if (preset === '77-skier') {
    ctx.beginPath();
    ctx.ellipse(0, 119, 105, 46, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = shirt;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(-75, 120, 150, 12);
    ctx.fillStyle = '#f4e5c7';
    ctx.font = '700 22px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('77', 0, 111);
    return;
  }

  if (preset === 'teal-friend') {
    ctx.beginPath();
    ctx.moveTo(-3, 92);
    ctx.bezierCurveTo(-28, 72, -19, 43, 2, 45);
    ctx.bezierCurveTo(27, 47, 26, 77, 8, 84);
    ctx.bezierCurveTo(-2, 88, -9, 77, 1, 70);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = hair;
    ctx.lineWidth = 8;
    ctx.stroke();
    return;
  }

  if (preset === 'dew') {
    for (const [x, y, radius] of [[-72, 131, 35], [-34, 107, 39], [7, 101, 38], [49, 117, 36], [78, 145, 29]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = hair;
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    if (preset === 'dew') {
      ctx.beginPath();
      ctx.arc(0, 76, 19, Math.PI * 0.1, Math.PI * 1.8);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    return;
  }

  if (preset === 'stripe-friend') {
    ctx.beginPath();
    ctx.moveTo(-99, 151);
    ctx.quadraticCurveTo(-110, 82, -61, 56);
    ctx.quadraticCurveTo(0, 25, 61, 56);
    ctx.quadraticCurveTo(110, 82, 99, 151);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-99, 151);
    ctx.quadraticCurveTo(-110, 82, -61, 56);
    ctx.quadraticCurveTo(0, 25, 61, 56);
    ctx.quadraticCurveTo(110, 82, 99, 151);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#f3e7d1';
    ctx.fillRect(-49, 48, 20, 91);
    ctx.strokeStyle = '#e9b64f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-92, 113);
    ctx.quadraticCurveTo(0, 92, 92, 113);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 3;
    for (let y = 72; y < 130; y += 14) {
      ctx.beginPath();
      ctx.moveTo(-84, y);
      ctx.lineTo(84, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.roundRect(-98, 125, 196, 32, 14);
    ctx.fillStyle = '#126c70';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 7;
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(-92, 161);
  ctx.quadraticCurveTo(-111, 58, -13, 69);
  ctx.quadraticCurveTo(49, 55, 98, 115);
  ctx.quadraticCurveTo(65, 103, 26, 118);
  ctx.quadraticCurveTo(-21, 132, -92, 161);
  ctx.closePath();
  ctx.fillStyle = hair;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 8;
  ctx.stroke();
}

export function drawProceduralCharacter(ctx:CanvasRenderingContext2D, item:Element3D, time:number) {
  const preset = item.characterPreset;
  if (!isProceduralCharacterPreset(preset)) return;
  const palette = palettes[preset];
  const action = item.action || 'idle';
  const actionAt = Number(item.actionAt || 0);
  const phase = Math.max(0, time - actionAt);
  const active = time >= actionAt;
  const travel = sampleCharacterPath(item.position, item.travel, time, action);
  const distance = item.travel
    ? Math.hypot(item.travel.to[0] - item.position[0], item.travel.to[2] - item.position[2])
    : 0;
  const stridePhase = item.travel
    ? travel.progress * Math.max(1, Math.round(distance * 1.25)) * Math.PI * 2
    : phase * 4.5;
  const skiing = action === 'ski' && active;
  const braking = action === 'brake' && active;
  const walking = action === 'walk' && active;
  const waving = action === 'wave' && active;
  const gaitBlend = item.travel
    ? smooth(travel.speed / Math.max(0.1, distance / item.travel.duration * 1.9))
    : 1;
  const gait = walking ? Math.sin(stridePhase) * gaitBlend : 0;
  const wave = waving ? Math.sin(phase * 7) : 0;
  const talk = action === 'talk' && active ? Math.sin(phase * 7) : 0;
  const crouch = action === 'sit_down' && active ? smooth(phase / 0.5) * 54 : 0;
  const jolt = action === 'jolt' && active ? Math.exp(-Math.pow((phase - 0.08) / 0.12, 2)) : 0;
  const bob = skiing || braking || walking || crouch > 0
    ? Math.abs(gait) * 3
    : Math.sin(time * 2.1) * 2;
  const bank = skiing ? travel.bank - 0.08 : braking ? 0.03 : 0;
  const sideView = Math.abs(item.facing || 0) > 0.5;
  const bodyY = bob + crouch - jolt * 14;
  const headY = 205 + bodyY - jolt * 16;
  const turn = item.travel ? travel.progress * Math.PI * 4 : phase * 2.2;
  const leftHand:[number,number] = skiing || braking ? [-147, 489 + bodyY] : [-102 - gait * 35, 547 + bodyY];
  const rightHand:[number,number] = waving ? [112 + wave * 15, 195 + Math.abs(wave) * 8]
    : skiing || braking ? [147, 489 + bodyY] : [102 + gait * 35, 547 + bodyY];
  const leftElbow:[number,number] = skiing || braking ? [-108, 431 + bodyY] : [-96 - gait * 22, 477 + bodyY];
  const rightElbow:[number,number] = waving ? [99, 303 + wave * 10]
    : skiing || braking ? [108, 431 + bodyY] : [96 + gait * 22, 477 + bodyY];
  const leftKnee:[number,number] = [-51 + gait * 23, bodyY + (skiing || braking ? 616 : 632) - crouch * 0.35];
  const rightKnee:[number,number] = [51 - gait * 23, bodyY + (skiing || braking ? 616 : 632) - crouch * 0.35];
  const leftFoot:[number,number] = [-61 + gait * 35, bodyY + 704 - crouch * 0.45];
  const rightFoot:[number,number] = [61 - gait * 35, bodyY + 704 - crouch * 0.45];

  ctx.clearRect(0, 0, 512, 768);
  ctx.save();
  ctx.translate(256, 0);
  if (item.facing !== undefined && item.facing < 0) ctx.scale(-1, 1);
  if (skiing || braking) {
    ctx.translate(0, 610);
    ctx.rotate(bank + (skiing ? Math.sin(turn) * 0.025 : 0));
    ctx.translate(0, -610);
  }
  ctx.rotate(-jolt * 0.055);

  stroke(ctx, [-43, 522 + bodyY], leftKnee, palette.pants, 4);
  stroke(ctx, leftKnee, leftFoot, palette.pants, 4);
  stroke(ctx, [43, 522 + bodyY], rightKnee, palette.pants, 4);
  stroke(ctx, rightKnee, rightFoot, palette.pants, 4);
  if (skiing || braking) drawSkis(ctx, palette.ski, braking, turn);
  else {
    const shoeGradient = ctx.createLinearGradient(-35, 704, 35, 733);
    shoeGradient.addColorStop(0, '#f2b34f');
    shoeGradient.addColorStop(1, palette.shoe);
    roundedShape(ctx, leftFoot[0] - 32, leftFoot[1] - 2, 65, 27, 12, shoeGradient);
    roundedShape(ctx, rightFoot[0] - 32, rightFoot[1] - 2, 65, 27, 12, shoeGradient);
  }

  if (skiing || braking) {
    for (const [hand, side] of [[leftHand, -1], [rightHand, 1]] as const) {
      stroke(ctx, hand, [side * (200 + Math.sin(turn + side) * 14), 718], '#d7e3e8', 5);
    }
  }
  stroke(ctx, [-70, 374 + bodyY], leftElbow, palette.shirt, 5);
  stroke(ctx, leftElbow, leftHand, palette.shirt, 5);
  stroke(ctx, [70, 374 + bodyY], rightElbow, palette.shirt, 5);
  stroke(ctx, rightElbow, rightHand, palette.shirt, 5);

  const shirtGradient = ctx.createLinearGradient(-85, 335, 85, 545);
  shirtGradient.addColorStop(0, palette.shirt);
  shirtGradient.addColorStop(1, palette.shadow);
  roundedShape(ctx, -82, 337 + bodyY, 164, 205, 35, shirtGradient);

  if (preset === 'stripe-friend') {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-74, 348 + bodyY, 148, 181, 26);
    ctx.clip();
    for (let y = 361; y < 530; y += 40) {
      ctx.fillStyle = y % 80 === 1 ? palette.accent : '#f7f0e2';
      ctx.fillRect(-80, y + bodyY, 160, 21);
    }
    ctx.restore();
    if (item.mood !== 'neutral') {
      ctx.fillStyle = '#d88470';
      for (const x of [-55, 55]) {
        ctx.beginPath();
        ctx.arc(x, 278 + bodyY, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.arc(x + (x < 0 ? 12 : -12), 288 + bodyY, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.beginPath();
    ctx.arc(0, 284 + bodyY, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e28b4d';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (preset === 'sash-friend' || preset === 'ren') {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-77, 337 + bodyY, 154, 205, 35);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(-76, 329 + bodyY);
    ctx.lineTo(-42, 329 + bodyY);
    ctx.lineTo(78, 548 + bodyY);
    ctx.lineTo(42, 548 + bodyY);
    ctx.closePath();
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.strokeStyle = '#f2b75e';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  } else if (preset === 'dew') {
    roundedShape(ctx, -72, 315 + bodyY, 144, 40, 16, palette.accent);
    ctx.beginPath();
    ctx.moveTo(12, 339 + bodyY);
    ctx.lineTo(47, 408 + bodyY);
    ctx.lineTo(26, 442 + bodyY);
    ctx.lineTo(-2, 369 + bodyY);
    ctx.closePath();
    ctx.fillStyle = '#f39b45';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (preset === '77-skier') {
    ctx.fillStyle = palette.accent;
    ctx.font = '800 34px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('77', 0, 449 + bodyY);
    ctx.fillRect(-58, 489 + bodyY, 116, 9);
  } else if (preset === 'teal-friend') {
    ctx.fillStyle = '#f3e6cf';
    ctx.fillRect(-67, 357 + bodyY, 45, 37);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4;
    ctx.strokeRect(-67, 357 + bodyY, 45, 37);
    ctx.beginPath();
    ctx.arc(37, 450 + bodyY, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#d98043';
    ctx.fill();
    ctx.strokeStyle = '#f4c27a';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#f4c27a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(18, 450 + bodyY);
    ctx.lineTo(56, 450 + bodyY);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 437 + bodyY, 19, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  const skinGradient = ctx.createLinearGradient(-95, 98 + bodyY, 104, 324 + bodyY);
  skinGradient.addColorStop(0, '#fff0d6');
  skinGradient.addColorStop(0.5, palette.skin);
  skinGradient.addColorStop(1, '#c77f60');
  ctx.beginPath();
  ctx.ellipse(0, headY, sideView ? 90 : 116, 119, 0, 0, Math.PI * 2);
  ctx.fillStyle = skinGradient;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.save();
  ctx.translate(0, bodyY);
  drawHair(ctx, preset, palette.hair, palette.shirt, palette.accent);
  ctx.restore();

  const eyeY = headY + 9;
  const eyePositions = sideView ? [25] : [-36, 36];
  for (const x of eyePositions) {
    const browTilt = item.mood === 'worried' ? (x < 0 ? -7 : 7)
      : item.mood === 'angry' ? (x < 0 ? 8 : -8)
        : item.mood === 'shocked' ? -4 : 0;
    ctx.strokeStyle = palette.hair;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 12, eyeY - 26 + browTilt);
    ctx.lineTo(x + 12, eyeY - 24 - browTilt);
    ctx.stroke();
    if (action === 'blink' && active && phase % 3.2 > 3.05) {
      stroke(ctx, [x - 11, eyeY], [x + 11, eyeY], OUTLINE, 5);
    } else {
      ctx.fillStyle = '#fff8ec';
      ctx.beginPath();
      ctx.ellipse(x, eyeY + 2, item.mood === 'shocked' ? 14 : 17, item.mood === 'shocked' ? 20 : 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(x + (item.facing || 0) * 4, eyeY + 2, item.mood === 'shocked' ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      if (item.mood !== 'shocked') {
        ctx.beginPath();
        ctx.moveTo(x - 17, eyeY - 1);
        ctx.quadraticCurveTo(x, eyeY - 10, x + 17, eyeY - 1);
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
  }

  if (preset === 'teal-friend' && item.mood === 'neutral') {
    ctx.fillStyle = '#e9a1a0';
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(-70, eyeY + 37, 20, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(70, eyeY + 37, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (preset === 'stripe-friend') {
    ctx.fillStyle = '#c95f4c';
    ctx.globalAlpha = 0.38;
    for (const x of [-58, 58]) {
      ctx.beginPath();
      ctx.arc(x, eyeY + 34, 3, 0, Math.PI * 2);
      ctx.arc(x + (x < 0 ? 10 : -10), eyeY + 42, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  if (skiing || braking || preset === '77-skier') {
    roundedShape(ctx, sideView ? -3 : -72, eyeY - 18, sideView ? 76 : 144, 37, 13, '#24343a');
    ctx.fillStyle = '#8fc8d3';
    ctx.fillRect(sideView ? 4 : -63, eyeY - 10, sideView ? 56 : 126, 20);
    ctx.fillStyle = 'rgba(255,255,255,.62)';
    ctx.fillRect(sideView ? 10 : -51, eyeY - 7, 24, 4);
    if (!sideView) {
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, eyeY - 8);
      ctx.lineTo(0, eyeY + 11);
      ctx.stroke();
    }
  }

  ctx.beginPath();
  if (item.mood === 'shocked') {
    ctx.ellipse(sideView ? 31 : 0, headY + 66, 11, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = OUTLINE;
    ctx.fill();
  } else {
    const mouthStart = sideView ? 25 : -20;
    const mouthEnd = sideView ? 48 : 25;
    ctx.moveTo(mouthStart, headY + 56 + talk * 3);
    if (item.mood === 'worried' || item.mood === 'sad' || item.mood === 'angry') {
      ctx.quadraticCurveTo(0, headY + 42, mouthEnd, headY + 60);
    } else if (item.mood === 'smile') {
      ctx.quadraticCurveTo(0, headY + 84, mouthEnd, headY + 54);
    } else {
      ctx.quadraticCurveTo(4, headY + 76 + talk * 3, mouthEnd, headY + 50 + talk * 3);
    }
  }
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.stroke();

  for (const hand of [leftHand, rightHand]) {
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], 14, 0, Math.PI * 2);
    ctx.fillStyle = palette.hand;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.restore();
}