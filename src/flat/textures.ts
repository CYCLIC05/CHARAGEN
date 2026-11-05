import * as THREE from 'three';

// Hand-painted look, generated in code. Everything is seeded, so a frame renders the same every time.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Paint = 'grass' | 'cobble' | 'wood' | 'plaster' | 'brick' | 'roof' | 'stone' | 'dirt' | 'snow' | 'water' | 'carpet' | 'checker' | 'sand' | 'metal' | 'bark' | 'foliage' | 'plain';

function shade(hex: string, amount: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

const defaults: Record<Paint, string> = {
  grass: '#63b54a', cobble: '#b8ad98', wood: '#a8703f', plaster: '#ecd9b0', brick: '#b65b3f', roof: '#c9553a',
  stone: '#a3a39b', dirt: '#a97f55', snow: '#eef5fb', water: '#2d9fc4', carpet: '#b0413e', checker: '#e9e4d4',
  sand: '#e6c67f', metal: '#7d8791', bark: '#7a5233', foliage: '#3f9c45', plain: '#cccccc',
};

function paintInto(ctx: CanvasRenderingContext2D, kind: Paint, base: string, size: number, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const mottle = (count: number, min: number, max: number, spread: number, alpha: number) => {
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = alpha * (0.5 + r() * 0.5);
      ctx.fillStyle = shade(base, (r() - 0.5) * spread);
      const x = r() * size, y = r() * size, w = min + r() * (max - min);
      ctx.beginPath();
      ctx.ellipse(x, y, w, w * (0.4 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  const dark = shade(base, -0.28);
  if (kind === 'grass' || kind === 'foliage') {
    mottle(90, 14, 46, 0.14, 0.5);
    ctx.lineWidth = 2;
    for (let i = 0; i < 1500; i++) {
      const x = r() * size, y = r() * size;
      ctx.strokeStyle = shade(base, (r() - 0.45) * 0.26);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 7, y - 5 - r() * 8); ctx.stroke();
    }
  } else if (kind === 'wood' || kind === 'bark') {
    const planks = kind === 'bark' ? 9 : 5, h = size / planks;
    for (let p = 0; p < planks; p++) {
      ctx.fillStyle = shade(base, (r() - 0.5) * 0.09);
      ctx.fillRect(0, p * h, size, h);
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 14; g++) {
        const y = p * h + r() * h, wob = 3 + r() * 4;
        ctx.strokeStyle = shade(base, -0.07 - r() * 0.12);
        ctx.beginPath(); ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.33, y + wob, size * 0.66, y - wob, size, y);
        ctx.stroke();
      }
      ctx.fillStyle = dark; // The dark gaps between planks are what the reference shows.
      ctx.fillRect(0, p * h - 2.5, size, 5);
      if (kind === 'wood') ctx.fillRect(((p * 53) % 7) / 7 * size, p * h, 5, h);
    }
  } else if (kind === 'cobble' || kind === 'stone') {
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, size, size);
    const n = kind === 'cobble' ? 9 : 6, cell = size / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const ox = (y % 2) * cell * 0.5 + x * cell + cell / 2;
      ctx.fillStyle = shade(base, (r() - 0.5) * 0.15);
      for (const dx of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(ox + dx, y * cell + cell / 2, cell * (0.5 + r() * 0.06), cell * (0.45 + r() * 0.06), r() * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = shade(base, 0.09); ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.ellipse(ox - cell * 0.1, y * cell + cell * 0.38, cell * 0.2, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (kind === 'brick' || kind === 'roof') {
    const rows = kind === 'brick' ? 10 : 8, cols = kind === 'brick' ? 5 : 7, h = size / rows, w = size / cols;
    ctx.fillStyle = dark; ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < rows; y++) for (let x = -1; x <= cols; x++) {
      ctx.fillStyle = shade(base, (r() - 0.5) * 0.14);
      const ox = x * w + (y % 2) * w * 0.5;
      if (kind === 'brick') ctx.fillRect(ox + 2, y * h + 2, w - 4, h - 4);
      else { ctx.beginPath(); ctx.roundRect(ox + 1.5, y * h, w - 3, h * 1.15, [0, 0, w * 0.45, w * 0.45]); ctx.fill(); }
    }
  } else if (kind === 'checker') {
    const n = 4, c = size / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 ? base : shade(base, -0.42);
      ctx.fillRect(x * c, y * c, c, c);
    }
  } else if (kind === 'water') {
    mottle(40, 26, 80, 0.1, 0.6);
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = r() * size, y = r() * size, w = 12 + r() * 34;
      ctx.strokeStyle = r() > 0.4 ? shade(base, 0.26) : shade(base, -0.14);
      ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y - 4, x + w, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'plaster' || kind === 'dirt' || kind === 'sand' || kind === 'snow' || kind === 'carpet') {
    mottle(120, 10, 50, kind === 'snow' ? 0.04 : 0.1, 0.45);
    if (kind === 'dirt' || kind === 'sand') {
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = shade(base, -0.2 + r() * 0.3); ctx.globalAlpha = 0.5;
        ctx.fillRect(r() * size, r() * size, 2 + r() * 2.5, 2);
      }
      ctx.globalAlpha = 1;
    }
    if (kind === 'carpet') {
      ctx.strokeStyle = shade(base, 0.12); ctx.lineWidth = 7;
      ctx.strokeRect(14, 14, size - 28, size - 28);
    }
  } else if (kind === 'metal') {
    mottle(40, 10, 40, 0.08, 0.4);
  }
}

const cache = new Map<string, THREE.CanvasTexture>();
const materials = new Map<string, THREE.MeshStandardMaterial>();

export function paintedTexture(kind: Paint, color?: string) {
  const base = color || defaults[kind];
  const key = `${kind}:${base}`;
  let texture = cache.get(key);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    let seed = 7;
    for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    paintInto(canvas.getContext('2d')!, kind, base, 512, seed);
    texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    cache.set(key, texture);
  }
  return texture;
}

export function paint(kind: Paint, color?: string, repeatX = 1, repeatY = 1) {
  const base = color || defaults[kind];
  const key = `${kind}:${base}:${repeatX.toFixed(2)}:${repeatY.toFixed(2)}`;
  let material = materials.get(key);
  if (!material) {
    if (kind === 'plain') {
      material = new THREE.MeshStandardMaterial({ color: base, roughness: 0.95 });
    } else {
      const map = paintedTexture(kind, base).clone();
      map.needsUpdate = true;
      map.repeat.set(repeatX, repeatY);
      material = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: kind === 'metal' ? 0.15 : 0 });
    }
    materials.set(key, material);
  }
  return material;
}

export function textPlane(text: string, width: number, height: number, background: string, ink = '#2a2233', font = 'Arial Black, Arial, sans-serif') {
  const canvas = document.createElement('canvas');
  const scale = 512 / Math.max(width, height);
  canvas.width = Math.max(32, Math.round(width * scale));
  canvas.height = Math.max(32, Math.round(height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Wrap words and shrink to fit, so a label is never clipped.
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let size = canvas.height * 0.6, lines: string[] = [];
  for (; size > 10; size *= 0.9) {
    ctx.font = `900 ${size}px ${font}`;
    lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > canvas.width * 0.88 && line) { lines.push(line); line = word; } else line = test;
    }
    if (line) lines.push(line);
    const fits = lines.every(item => ctx.measureText(item).width <= canvas.width * 0.88);
    if (fits && lines.length * size * 1.15 <= canvas.height * 0.86) break;
  }
  lines.forEach((item, i) => ctx.fillText(item, canvas.width / 2, canvas.height / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, roughness: 1, side: THREE.DoubleSide }));
}
