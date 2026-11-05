// SCP-style renderer (see docs/styles/scp.md): long-form 16:9 flat vector illustration with soft gradients,
// angular cut-out characters, a dark palette with red accents, document inserts, slow parallax pans and particles.
// Drawn on a plain 2D canvas from a scene plan; no image model.
export type ScpChar = { kind: string; x: number; y?: number; scale?: number; pose?: string; face?: string; flip?: boolean; at?: number };
export type ScpShot = { id: string; duration: number; title?: string; scp: { set: string; camera?: string; chars?: ScpChar[]; insert?: { kind: string; text?: string; at?: number }; fx?: string; monster?: { x: number; y?: number; scale?: number; at?: number } } };
export type ScpScene = { kit: 'scp'; style: 'scp'; format?: string; shots: ScpShot[] };
export const SCP_SIZE = { width: 1920, height: 1080 };

const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const hash = (s: string) => Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0x7fffffff, 11) || 1;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
type Ctx = CanvasRenderingContext2D;

function poly(ctx: Ctx, pts: number[][], fill: string | CanvasGradient) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
function vgrad(ctx: Ctx, y0: number, y1: number, a: string, b: string) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }

// Each set draws three layers: far (moves least), mid and near (moves most) for parallax.
type Layer = (ctx: Ctx, W: number, H: number, r: () => number, t: number) => void;
const SETS: Record<string, { far: Layer; mid?: Layer; near?: Layer; light?: string }> = {
  'forest-night': {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#141a2a', '#2a3a3a'); c.fillRect(0, 0, W, H); c.fillStyle = '#e8e2c8'; c.beginPath(); c.arc(W * 0.78, H * 0.18, H * 0.06, 0, 7); c.fill(); },
    mid: (c, W, H, r) => { for (let i = 0; i < 18; i++) { const x = r() * W * 1.2 - W * 0.1, w = 30 + r() * 50; poly(c, [[x, H], [x + w * 0.3, 0], [x + w * 0.7, 0], [x + w, H]], '#1d2626'); } },
    near: (c, W, H, r) => { poly(c, [[0, H * 0.82], [W * 0.4, H * 0.78], [W, H * 0.84], [W, H], [0, H]], '#1a2420'); for (let i = 0; i < 5; i++) { const x = r() * W, w = 80 + r() * 60; poly(c, [[x, H], [x + w * 0.35, 0], [x + w * 0.65, 0], [x + w, H]], '#0f1515'); } },
  },
  'mansion-night': {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#1a1020', '#3a1a24'); c.fillRect(0, 0, W, H); },
    mid: (c, W, H) => {
      const x0 = W * 0.22, x1 = W * 0.78, top = H * 0.3, base = H * 0.78;
      poly(c, [[x0, base], [x0, top], [x1, top], [x1, base]], '#cfc6c8'); poly(c, [[x0 - 20, top], [W / 2, top - H * 0.12], [x1 + 20, top]], '#8a8088');
      for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const wx = x0 + 40 + i * (x1 - x0 - 80) / 6.5, wy = top + 40 + k * 130; poly(c, [[wx, wy], [wx + 50, wy], [wx + 50, wy + 80], [wx, wy + 80]], (i + k) % 3 ? '#c8202a' : '#5a1a22'); }
      poly(c, [[W / 2 - 50, base], [W / 2 - 50, base - 140], [W / 2 + 50, base - 140], [W / 2 + 50, base]], '#2a1a1a');
    },
    near: (c, W, H) => { poly(c, [[0, H * 0.78], [W, H * 0.78], [W, H], [0, H]], '#3a4a32'); poly(c, [[0, H], [0, H * 0.3], [W * 0.12, H * 0.5], [W * 0.15, H]], '#141a14'); poly(c, [[W, H], [W, H * 0.25], [W * 0.86, H * 0.45], [W * 0.84, H]], '#141a14'); },
  },
  lab: {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#3a4a58', '#5a6a72'); c.fillRect(0, 0, W, H); for (let i = 0; i < 4; i++) poly(c, [[W * (0.08 + i * 0.24), H * 0.2], [W * (0.24 + i * 0.24), H * 0.2], [W * (0.24 + i * 0.24), H * 0.45], [W * (0.08 + i * 0.24), H * 0.45]], '#2a3a48'); },
    mid: (c, W, H) => { for (let i = 0; i < 3; i++) { const x = W * (0.1 + i * 0.3); poly(c, [[x, H * 0.62], [x + W * 0.22, H * 0.62], [x + W * 0.22, H * 0.66], [x, H * 0.66]], '#c8ced4'); poly(c, [[x + 20, H * 0.66], [x + W * 0.2, H * 0.66], [x + W * 0.2, H * 0.8], [x + 20, H * 0.8]], '#7a8a94'); c.fillStyle = '#7fd8a8'; c.fillRect(x + 40, H * 0.55, 30, 60); c.fillStyle = '#d87f9a'; c.fillRect(x + 100, H * 0.57, 24, 48); } },
    near: (c, W, H) => { poly(c, [[0, H * 0.8], [W, H * 0.8], [W, H], [0, H]], '#4a5660'); },
  },
  'control-room': {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#141e26', '#24323a'); c.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { const x = W * (0.05 + i * 0.155); poly(c, [[x, H * 0.15], [x + W * 0.13, H * 0.15], [x + W * 0.13, H * 0.38], [x, H * 0.38]], '#1f4a3a'); c.strokeStyle = '#4fd88a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 10, H * 0.3); for (let k = 0; k < 8; k++) c.lineTo(x + 10 + k * W * 0.015, H * (0.3 - ((k * 7 + i * 3) % 5) * 0.02)); c.stroke(); } },
    mid: (c, W, H) => { poly(c, [[0, H * 0.66], [W, H * 0.66], [W, H * 0.72], [0, H * 0.72]], '#3a4650'); for (let i = 0; i < 8; i++) { c.fillStyle = ['#d8404a', '#f2c84b', '#4fd88a'][i % 3]; c.fillRect(W * (0.06 + i * 0.12), H * 0.675, 18, 10); } },
    near: (c, W, H) => { poly(c, [[0, H * 0.72], [W, H * 0.72], [W, H], [0, H]], '#1a2228'); },
  },
  office: {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#5a6670', '#6a747a'); c.fillRect(0, 0, W, H); poly(c, [[W * 0.62, H * 0.15], [W * 0.88, H * 0.15], [W * 0.88, H * 0.5], [W * 0.62, H * 0.5]], '#9ab8c8'); poly(c, [[W * 0.1, H * 0.2], [W * 0.3, H * 0.2], [W * 0.3, H * 0.45], [W * 0.1, H * 0.45]], '#c8a878'); for (let i = 0; i < 6; i++) { c.fillStyle = '#f4f0e0'; c.fillRect(W * (0.12 + (i % 3) * 0.06), H * (0.23 + Math.floor(i / 3) * 0.1), W * 0.04, H * 0.07); } },
    mid: (c, W, H) => { poly(c, [[W * 0.3, H * 0.66], [W * 0.75, H * 0.66], [W * 0.75, H * 0.7], [W * 0.3, H * 0.7]], '#4a3a2a'); poly(c, [[W * 0.32, H * 0.7], [W * 0.36, H * 0.7], [W * 0.36, H * 0.85], [W * 0.32, H * 0.85]], '#3a2a1a'); poly(c, [[W * 0.69, H * 0.7], [W * 0.73, H * 0.7], [W * 0.73, H * 0.85], [W * 0.69, H * 0.85]], '#3a2a1a'); poly(c, [[W * 0.5, H * 0.56], [W * 0.62, H * 0.56], [W * 0.6, H * 0.66], [W * 0.52, H * 0.66]], '#2a2a30'); },
    near: (c, W, H) => { poly(c, [[0, H * 0.85], [W, H * 0.85], [W, H], [0, H]], '#3a4048'); },
  },
  cell: {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#1e2a32', '#2e3a42'); c.fillRect(0, 0, W, H); poly(c, [[W * 0.35, 0], [W * 0.65, 0], [W * 0.75, H * 0.85], [W * 0.25, H * 0.85]], 'rgba(160,190,200,0.12)'); },
    mid: (c, W, H) => { poly(c, [[W * 0.44, H * 0.5], [W * 0.56, H * 0.5], [W * 0.56, H * 0.82], [W * 0.44, H * 0.82]], '#4a5a66'); poly(c, [[W * 0.42, H * 0.78], [W * 0.58, H * 0.78], [W * 0.58, H * 0.82], [W * 0.42, H * 0.82]], '#2a3640'); },
    near: (c, W, H) => { poly(c, [[0, H * 0.82], [W, H * 0.82], [W, H], [0, H]], '#24303a'); for (let i = 0; i < 12; i++) { c.fillStyle = '#121a20'; c.fillRect(i * W / 11, 0, 14, H); } },
  },
  corridor: {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#2a3036', '#3a4248'); c.fillRect(0, 0, W, H); poly(c, [[W * 0.42, H * 0.3], [W * 0.58, H * 0.3], [W * 0.58, H * 0.62], [W * 0.42, H * 0.62]], '#5a2a2a'); },
    mid: (c, W, H) => { poly(c, [[0, 0], [W * 0.42, H * 0.3], [W * 0.42, H * 0.62], [0, H]], '#4a525a'); poly(c, [[W, 0], [W * 0.58, H * 0.3], [W * 0.58, H * 0.62], [W, H]], '#3e464e'); poly(c, [[0, H], [W * 0.42, H * 0.62], [W * 0.58, H * 0.62], [W, H]], '#2a3036'); for (let i = 0; i < 4; i++) { const k = i / 4; c.fillStyle = '#e8f0d0'; c.fillRect(W * (0.5 - 0.3 * (1 - k)) , H * (0.3 - 0.25 * (1 - k)) * 0.9, W * 0.6 * (1 - k) * 0.4, 6); } },
  },
  'town-aerial': {
    far: (c, W, H, r) => { c.fillStyle = '#5a7a4a'; c.fillRect(0, 0, W, H); for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H, s = 30 + r() * 60; poly(c, [[x, y], [x + s, y], [x + s, y + s * 0.7], [x, y + s * 0.7]], ['#8a6a5a', '#7a7a7a', '#9a8a6a'][i % 3]); } c.strokeStyle = '#c8c0a8'; c.lineWidth = 14; c.beginPath(); c.moveTo(0, H * 0.4); c.bezierCurveTo(W * 0.3, H * 0.5, W * 0.6, H * 0.2, W, H * 0.35); c.stroke(); },
    mid: (c, W, H) => { c.fillStyle = 'rgba(200,30,40,0.35)'; c.beginPath(); c.ellipse(W * 0.5, H * 0.5, W * 0.18, H * 0.2, 0, 0, 7); c.fill(); },
  },
  countryside: {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H * 0.6, '#7aa8c8', '#c8d8d0'); c.fillRect(0, 0, W, H); poly(c, [[0, H * 0.45], [W * 0.2, H * 0.3], [W * 0.35, H * 0.4], [W * 0.55, H * 0.25], [W * 0.75, H * 0.38], [W, H * 0.3], [W, H * 0.55], [0, H * 0.55]], '#c8d4dc'); },
    mid: (c, W, H) => { poly(c, [[0, H * 0.55], [W * 0.5, H * 0.5], [W, H * 0.56], [W, H], [0, H]], '#5a8a4a'); for (let i = 0; i < 8; i++) { c.fillStyle = '#8a9aa8'; c.fillRect(W * (0.35 + i * 0.03), H * (0.47 - (i % 3) * 0.03), W * 0.02, H * (0.06 + (i % 3) * 0.03)); } },
    near: (c, W, H) => { poly(c, [[0, H * 0.75], [W * 0.6, H * 0.7], [W, H * 0.78], [W, H], [0, H]], '#4a7a3a'); },
  },
  auditorium: {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#1a1e22', '#2a2e32'); c.fillRect(0, 0, W, H); poly(c, [[W * 0.35, H * 0.12], [W * 0.65, H * 0.12], [W * 0.65, H * 0.45], [W * 0.35, H * 0.45]], '#d8d8d0'); c.strokeStyle = '#2a2a2a'; c.lineWidth = 8; c.beginPath(); c.ellipse(W * 0.5, H * 0.28, 70, 40, 0, 0, 7); c.stroke(); c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(W * 0.5, H * 0.28, 22, 0, 7); c.fill(); },
    near: (c, W, H) => { for (let row = 0; row < 4; row++) { const y = H * (0.62 + row * 0.1); poly(c, [[0, y], [W, y], [W, y + H * 0.08], [0, y + H * 0.08]], row % 2 ? '#3a1e22' : '#4a242a'); for (let i = 0; i < 16; i++) { c.fillStyle = '#1a1a1e'; c.beginPath(); c.arc(W * (0.03 + i * 0.063), y - 8, 16, 0, 7); c.fill(); } } },
  },
  'ritual-hall': {
    far: (c, W, H) => { c.fillStyle = vgrad(c, 0, H, '#1a0e10', '#3a1414'); c.fillRect(0, 0, W, H); for (let i = 0; i < 2; i++) poly(c, [[W * (0.18 + i * 0.56), H * 0.1], [W * (0.26 + i * 0.56), H * 0.1], [W * (0.26 + i * 0.56), H * 0.8], [W * (0.18 + i * 0.56), H * 0.8]], '#2a1a1a'); },
    mid: (c, W, H) => { poly(c, [[W * 0.4, H * 0.66], [W * 0.6, H * 0.66], [W * 0.57, H * 0.8], [W * 0.43, H * 0.8]], '#4a3030'); c.fillStyle = '#c8a040'; c.beginPath(); c.ellipse(W * 0.5, H * 0.655, 60, 14, 0, 0, 7); c.fill(); },
    near: (c, W, H) => { poly(c, [[0, H * 0.8], [W, H * 0.8], [W, H], [0, H]], '#2a1616'); },
    light: 'rgba(255,90,40,0.10)',
  },
};
export const SCP_SETS = Object.keys(SETS);

// Angular cut-out characters, about 520 px tall at scale 1. Two-tone shading.
const OUTFITS: Record<string, { body: string; shade: string; legs: string; skin?: string; hood?: boolean; helmet?: string; mask?: boolean; badge?: boolean; tie?: string }> = {
  soldier: { body: '#3e4a3a', shade: '#2a3428', legs: '#2a3428', helmet: '#2e382c', mask: true },
  scientist: { body: '#e8ecf0', shade: '#b8c0c8', legs: '#3a4250', badge: true },
  cultist: { body: '#a01a22', shade: '#6a1016', legs: '#6a1016', hood: true },
  office: { body: '#3a4a6a', shade: '#28344c', legs: '#22262e', tie: '#a02a2a' },
  hazmat: { body: '#e0e4dc', shade: '#a8b0a4', legs: '#c8ccc4', helmet: '#e0e4dc', mask: true },
  agent: { body: '#1e2228', shade: '#121418', legs: '#121418', tie: '#1e2228' },
  civilian: { body: '#7a5a3a', shade: '#5a4028', legs: '#3a3a48' },
};
export const SCP_CHARS = Object.keys(OUTFITS);

function drawChar(ctx: Ctx, ch: ScpChar, s: number, t: number, seed: number) {
  const o = OUTFITS[ch.kind] || OUTFITS.civilian, skin = o.skin || ['#e8c0a0', '#c89070', '#8a5a3a'][seed % 3];
  ctx.save(); ctx.scale(ch.flip ? -s : s, s);
  const breathe = Math.sin(t * 1.6 + seed) * 2;
  // legs
  poly(ctx, [[-38, 0], [-30, -230], [-4, -230], [-8, 0]], o.legs); poly(ctx, [[8, 0], [4, -230], [30, -230], [38, 0]], o.legs);
  poly(ctx, [[-44, 0], [-6, 0], [-6, -14], [-40, -14]], '#141414'); poly(ctx, [[6, 0], [44, 0], [40, -14], [6, -14]], '#141414');
  // torso (coat flares for scientist/cultist)
  const long = ch.kind === 'scientist' || ch.kind === 'cultist';
  poly(ctx, [[-62, -420 + breathe], [62, -420 + breathe], [long ? 70 : 52, long ? -110 : -220], [long ? -70 : -52, long ? -110 : -220]], o.body);
  poly(ctx, [[10, -420 + breathe], [62, -420 + breathe], [long ? 70 : 52, long ? -110 : -220], [20, long ? -110 : -220]], o.shade);
  if (o.tie) poly(ctx, [[-8, -415], [8, -415], [12, -300], [0, -285], [-12, -300]], o.tie);
  if (o.badge) { ctx.fillStyle = '#f4f4f0'; ctx.fillRect(-48, -370, 26, 18); ctx.fillStyle = '#3a6fd8'; ctx.fillRect(-48, -370, 26, 5); }
  if (ch.kind === 'soldier') { poly(ctx, [[-58, -400], [58, -400], [52, -280], [-52, -280]], '#2a3428'); for (let i = 0; i < 3; i++) poly(ctx, [[-40 + i * 28, -340], [-20 + i * 28, -340], [-20 + i * 28, -300], [-40 + i * 28, -300]], '#1e261c'); }
  // arms by pose
  const arm = (side: number) => {
    const sx = side * 58, sy = -405;
    let hx = side * 70, hy = -230;
    const pose = ch.pose || 'stand';
    if (pose === 'point' && side === 1) { hx = 210; hy = -360; }
    else if (pose === 'phone' && side === 1) { hx = 30; hy = -470; }
    else if (pose === 'arms-crossed') { hx = -side * 30; hy = -330; }
    else if (pose === 'hands-up') { hx = side * 110; hy = -560; }
    else if (pose === 'aim') { hx = side === 1 ? 190 : 120; hy = -360; }
    else if (pose === 'chant') { hx = side * 60; hy = -480 + Math.sin(t * 3) * 10; }
    const dx = hx - sx, dy = hy - sy, len = Math.hypot(dx, dy) || 1, nx = -dy / len * 15, ny = dx / len * 15;
    poly(ctx, [[sx + nx, sy + ny], [hx + nx * 0.8, hy + ny * 0.8], [hx - nx * 0.8, hy - ny * 0.8], [sx - nx, sy - ny]], side === 1 ? o.shade : o.body);
    poly(ctx, [[hx - 12, hy - 12], [hx + 12, hy - 12], [hx + 14, hy + 14], [hx - 14, hy + 14]], o.mask && ch.kind === 'hazmat' ? '#e8a020' : skin);
    if (pose === 'phone' && side === 1) poly(ctx, [[hx + 6, hy - 30], [hx + 22, hy - 30], [hx + 22, hy + 10], [hx + 6, hy + 10]], '#141414');
  };
  if ((ch.pose || '') === 'aim') { poly(ctx, [[40, -380], [260, -380], [260, -350], [40, -350]], '#1a1a1a'); }
  arm(-1); arm(1);
  // neck + head (angular)
  const hy = -480 + breathe;
  poly(ctx, [[-14, -440], [14, -440], [12, -415], [-12, -415]], skin);
  if (o.hood) { poly(ctx, [[-58, hy + 70], [-50, hy - 60], [0, hy - 92], [50, hy - 60], [58, hy + 70]], o.body); poly(ctx, [[-34, hy + 52], [-30, hy - 30], [30, hy - 30], [34, hy + 52]], '#140a0a'); ctx.restore(); return; }
  poly(ctx, [[-40, hy - 50], [40, hy - 50], [44, hy + 10], [26, hy + 52], [-26, hy + 52], [-44, hy + 10]], skin);
  poly(ctx, [[8, hy - 50], [40, hy - 50], [44, hy + 10], [26, hy + 52], [8, hy + 52]], 'rgba(0,0,0,0.12)');
  if (o.helmet) poly(ctx, [[-48, hy - 10], [-44, hy - 64], [0, hy - 82], [44, hy - 64], [48, hy - 10]], o.helmet);
  else poly(ctx, [[-44, hy - 20], [-40, hy - 62], [0, hy - 74], [42, hy - 60], [44, hy - 24], [30, hy - 46], [-30, hy - 46]], ['#2a1a10', '#4a3020', '#1a1a1a', '#8a6a4a'][seed % 4]);
  if (o.mask) { poly(ctx, [[-36, hy + 4], [36, hy + 4], [30, hy + 46], [-30, hy + 46]], ch.kind === 'hazmat' ? '#2a3a3a' : '#1e2420'); poly(ctx, [[-30, hy - 30], [30, hy - 30], [30, hy - 6], [-30, hy - 6]], ch.kind === 'hazmat' ? '#4a6a7a' : '#141814'); ctx.restore(); return; }
  // face: eyes, brows, mouth by expression
  const face = ch.face || 'neutral', blink = (t + seed * 0.7) % 4.1 < 0.12;
  ctx.fillStyle = '#141414'; ctx.strokeStyle = '#141414'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const sd of [-1, 1]) {
    const ex = sd * 17, ey = hy - 12;
    if (blink) { ctx.beginPath(); ctx.moveTo(ex - 7, ey); ctx.lineTo(ex + 7, ey); ctx.stroke(); }
    else if (face === 'scared' || face === 'shocked') { ctx.fillStyle = '#f4f4f0'; ctx.beginPath(); ctx.arc(ex, ey, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.arc(ex, ey, 3.5, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.ellipse(ex, ey, 4, 5, 0, 0, 7); ctx.fill(); }
    ctx.beginPath();
    if (face === 'angry' || face === 'determined') { ctx.moveTo(ex - sd * 12, ey - 18); ctx.lineTo(ex + sd * 8, ey - 11); }
    else if (face === 'worried' || face === 'scared' || face === 'sad') { ctx.moveTo(ex - sd * 10, ey - 12); ctx.lineTo(ex + sd * 8, ey - 18); }
    else { ctx.moveTo(ex - 10, ey - 15); ctx.lineTo(ex + 10, ey - 15); }
    ctx.stroke();
  }
  ctx.beginPath();
  const my = hy + 26;
  if (face === 'shocked' || face === 'scared') { ctx.ellipse(0, my, 8, 11, 0, 0, 7); ctx.fill(); }
  else if (face === 'smile' || face === 'smug') { ctx.moveTo(-14, my - 2); ctx.quadraticCurveTo(0, my + 8, face === 'smug' ? 18 : 14, my - 6); ctx.stroke(); }
  else if (face === 'sad' || face === 'angry' || face === 'worried') { ctx.moveTo(-12, my + 4); ctx.quadraticCurveTo(0, my - 5, 12, my + 4); ctx.stroke(); }
  else if (face === 'talk') { const o2 = Math.abs(Math.sin(t * 11)) * 8; ctx.ellipse(0, my, 9, 2 + o2, 0, 0, 7); ctx.fill(); }
  else { ctx.moveTo(-11, my); ctx.lineTo(11, my); ctx.stroke(); }
  ctx.restore();
}

// The anomaly: a fleshy red creature with too many eyes and teeth.
function drawMonster(ctx: Ctx, s: number, t: number) {
  ctx.save(); ctx.scale(s, s);
  const sway = Math.sin(t * 1.3) * 6;
  poly(ctx, [[-170, 0], [-190, -260], [-120, -420 + sway], [0, -470 + sway], [130, -420 + sway], [200, -250], [170, 0]], '#9a3a3a');
  poly(ctx, [[20, -470 + sway], [130, -420 + sway], [200, -250], [170, 0], [40, 0]], '#7a2a2a');
  for (const [x, y, r] of [[-60, -330, 22], [20, -360, 28], [90, -320, 18], [-100, -250, 14], [60, -260, 16], [0, -290, 12]] as number[][]) {
    ctx.fillStyle = '#f4e0b0'; ctx.beginPath(); ctx.ellipse(x, y + sway, r, r * 0.75, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c81a1a'; ctx.beginPath(); ctx.arc(x + Math.sin(t * 2 + x) * r * 0.3, y + sway, r * 0.4, 0, 7); ctx.fill();
  }
  poly(ctx, [[-110, -170], [110, -170], [90, -90], [-90, -90]], '#3a0a0a');
  ctx.fillStyle = '#f4ecd8'; for (let i = 0; i < 9; i++) { const x = -100 + i * 25; poly(ctx, [[x, -170], [x + 22, -170], [x + 11, -138]], '#f4ecd8'); poly(ctx, [[x, -90], [x + 22, -90], [x + 11, -120]], '#f4ecd8'); }
  for (const sd of [-1, 1]) poly(ctx, [[sd * 160, -200], [sd * 260, -120 + sway], [sd * 280, 0], [sd * 240, 0], [sd * 220, -100], [sd * 150, -150]], '#8a3030');
  ctx.restore();
}

// Inserts: a hand holding a file, a classified dossier, a green terminal map.
function drawInsert(ctx: Ctx, kind: string, text: string, W: number, H: number, k: number) {
  ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.5); ctx.translate(W / 2, H / 2 + (1 - ease(k)) * 80);
  if (kind === 'terminal') {
    poly(ctx, [[-520, -330], [520, -330], [520, 330], [-520, 330]], '#1a1e20'); poly(ctx, [[-480, -290], [480, -290], [480, 250], [-480, 250]], '#0a1a10');
    ctx.strokeStyle = '#2a8a4a'; ctx.lineWidth = 3; for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 110, -290); ctx.lineTo(i * 110, 250); ctx.stroke(); }
    ctx.fillStyle = '#4fd88a'; ctx.beginPath(); ctx.arc(-60, -40, 12, 0, 7); ctx.fill();
    ctx.font = 'bold 64px Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillText(text.toUpperCase(), 0, 170, 900);
  } else {
    const paper = kind === 'dossier' ? '#f2efe6' : '#e8e4da';
    ctx.rotate(kind === 'dossier' ? -0.06 : 0.04);
    poly(ctx, [[-360, -440], [360, -440], [360, 440], [-360, 440]], paper);
    if (kind === 'dossier') { ctx.fillStyle = '#141414'; ctx.font = 'bold 54px Arial Black, Arial'; ctx.textAlign = 'left'; ctx.fillText('SCP', -320, -350); ctx.strokeStyle = '#141414'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(250, -370, 40, 0, 7); ctx.stroke(); ctx.fillStyle = '#c81a1a'; ctx.font = 'bold 44px Arial'; ctx.save(); ctx.translate(120, -150); ctx.rotate(-0.2); ctx.strokeStyle = '#c81a1a'; ctx.strokeRect(-150, -40, 300, 70); ctx.fillText('CLASSIFIED', -135, 12); ctx.restore(); }
    ctx.fillStyle = '#141414'; ctx.font = 'bold 50px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText(text.toUpperCase(), 0, kind === 'dossier' ? -250 : -320, 640);
    ctx.fillStyle = '#8a8478'; for (let i = 0; i < 9; i++) ctx.fillRect(-300, -60 + i * 50, 600 - (i % 3) * 120, 14);
    if (kind === 'file') { poly(ctx, [[-100, -200], [100, -200], [100, -60], [-100, -60]], '#3a1a1a'); poly(ctx, [[-60, -100], [0, -170], [60, -100]], '#c81a1a'); poly(ctx, [[260, 300], [420, 260], [460, 440], [300, 480]], '#c89070'); }
  }
  ctx.restore();
}

export class ScpEngine {
  private scene: ScpScene = { kit: 'scp', style: 'scp', shots: [] };
  private offsets: number[] = [];
  setScene(scene: ScpScene) { this.scene = scene; this.offsets = []; let t = 0; for (const s of scene.shots) { this.offsets.push(t); t += s.duration; } }
  render(ctx: Ctx, W: number, H: number, time: number) {
    let index = this.scene.shots.length - 1;
    for (let i = 0; i < this.scene.shots.length; i++) if (time < this.offsets[i] + this.scene.shots[i].duration) { index = i; break; }
    const shot = this.scene.shots[index]; if (!shot) return;
    const local = Math.max(0, time - this.offsets[index]), p = shot.scp, seed = hash(shot.id + p.set), k = ease(local / Math.max(1, shot.duration));
    const set = SETS[p.set] || SETS.office, cam = p.camera || 'pan-right';
    const pan = cam === 'pan-right' ? -1 : cam === 'pan-left' ? 1 : 0, zoom = cam === 'push' ? 1 + 0.08 * k : cam === 'pull' ? 1.08 - 0.08 * k : 1.02;
    const layer = (fn: Layer | undefined, depth: number) => {
      if (!fn) return;
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(zoom * (1 + depth * 0.03), zoom * (1 + depth * 0.03)); ctx.translate(-W / 2 + pan * (k - 0.5) * W * 0.06 * (0.3 + depth), -H / 2);
      fn(ctx, W, H, rng(seed + depth * 101), local); ctx.restore();
    };
    layer(set.far, 0); layer(set.mid, 0.6);
    // monster and characters stand between mid and near
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(zoom * 1.02, zoom * 1.02); ctx.translate(-W / 2 + pan * (k - 0.5) * W * 0.06 * 1.0, -H / 2);
    if (p.monster && local >= (p.monster.at ?? 0)) { ctx.save(); ctx.translate((p.monster.x / 100) * W, ((p.monster.y ?? 90) / 100) * H); drawMonster(ctx, (p.monster.scale ?? 1) * H / 1080, local); ctx.restore(); }
    (p.chars || []).forEach((ch, i) => { if (local < (ch.at ?? 0)) return; ctx.save(); ctx.translate((ch.x / 100) * W, ((ch.y ?? 92) / 100) * H); drawChar(ctx, ch, (ch.scale ?? 1) * H / 1080, local, seed + i * 13); ctx.restore(); });
    ctx.restore();
    layer(set.near, 1);
    if (set.light) { ctx.fillStyle = set.light; ctx.fillRect(0, 0, W, H); }
    // particles and flicker
    if (p.fx === 'embers' || p.fx === 'dust' || p.fx === 'rain' || p.fx === 'snow') {
      const r = rng(seed + 5);
      for (let i = 0; i < 120; i++) {
        const x0 = r() * W, sp = 40 + r() * 80, ph = r();
        if (p.fx === 'rain') { const y = ((ph * H + local * 900) % (H + 40)) - 20; ctx.strokeStyle = 'rgba(180,200,220,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - 6, y + 24); ctx.stroke(); continue; }
        const up = p.fx === 'embers', y = up ? H - ((ph * H + local * sp) % H) : ((ph * H + local * sp * 0.5) % H);
        ctx.fillStyle = up ? `rgba(255,${120 + Math.floor(r() * 80)},40,0.8)` : p.fx === 'snow' ? 'rgba(240,240,250,0.8)' : 'rgba(220,210,190,0.35)';
        ctx.fillRect(x0 + Math.sin(local + i) * 10, y, up ? 4 : 3, up ? 4 : 3);
      }
    }
    if (p.fx === 'flicker' && Math.sin(local * 23) * Math.sin(local * 7.3) > 0.6) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H); }
    if (p.insert && local >= (p.insert.at ?? 0)) drawInsert(ctx, p.insert.kind, p.insert.text || '', W, H, Math.min(1, (local - (p.insert.at ?? 0)) / 0.5));
    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
}
