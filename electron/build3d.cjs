// "3D informational" (realistic 3D build shorts): this style's OWN pipeline (see docs/styles/realistic-3d.md).
// One AI call returns an ASSEMBLY (named parts that appear on words and glow green when named) plus one calm
// camera move per line. The same model persists through the whole film, so the build reads like a time-lapse.
// Renderer: src/build3d/engine.ts.
const fs = require('node:fs');
const path = require('node:path');

const STYLE_DIR = path.join(__dirname, '..', 'styles', 'realistic-3d');
const loadStyle = () => fs.readFileSync(path.join(STYLE_DIR, 'STYLE.md'), 'utf8');

const KINDS = ['box', 'cylinder', 'pipe', 'gravel', 'rebar', 'water', 'soil', 'grass', 'roof', 'window', 'stairs', 'pump', 'fan', 'battery', 'tree', 'arrow', 'label', 'ship', 'plane', 'bridge', 'building', 'car', 'person'];
const MATERIALS = ['concrete', 'soil', 'clay', 'gravel', 'steel', 'water', 'wood', 'brick', 'glass', 'grass', 'tar', 'pvc', 'plaster', 'roof', 'rock', 'paint', 'copper', 'accent'];
const ANIMS = ['rise', 'drop', 'pour', 'grow', 'slide', 'pop', 'fade'];
const MOVES = ['push', 'pull', 'orbit', 'rise', 'pan'];

const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (v, list, d) => (list.includes(v) ? v : d);
const vec = (v, n, d) => (Array.isArray(v) ? Array.from({ length: n }, (_, i) => clamp(finite(v[i], d[i]), -60, 60)) : d);
const slug = (v, d) => (String(v || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || d);

function menuText() {
  return [`part kinds: ${KINDS.join(', ')}`, `materials: ${MATERIALS.join(', ')}`, `appear animations: ${ANIMS.join(', ')}`, `camera moves: ${MOVES.join(', ')}`].join('\n');
}

function scriptPrompt({ topic, direction, seconds = 70 }) {
  const words = clamp(Math.round(Math.min(seconds, 90) * 2.6), 130, 220);
  return `${loadStyle()}\n\nWrite the voiceover for a 3D informational short about how this is built or how it works: ${topic}.\nDirection from the owner: ${direction || 'none'}.\nAbout ${words} words. Follow section 1 exactly. Only true facts.\nReturn only the spoken words as plain text: no title, no headings, no notes.`;
}

function planPrompt({ direction, words }) {
  const numbered = words.map((w, i) => `${i}:${w.text}`).join(' ');
  return `${loadStyle()}\n\n# Your job
Return one build plan JSON: ONE persistent 3D assembly that grows through the whole film, plus one camera shot per line.

# Menus (use only these)
${menuText()}

# Coordinates
Metres. y is up; ground level is y = 0; underground is negative y. x is left-right, z is towards the camera. A box/cylinder/water/stairs/pump/battery "pos" is its BOTTOM centre; size = [width x, height y, depth z]. soil/grass: pos is the top centre, size [w, depth, d]; "hole": [width, depth, length] digs a pit at its centre; the whole ground is cut open at z = "cut" (usually 0) so the viewer sees the cross-section. pipe: "points" [[x,y,z],...] and "radius"; text "holes" draws drain holes. rot is degrees [x,y,z].

# Build plan format
{"cut":0,"sky":"#7fb6e8",
 "parts":[{"id":"ground","kind":"soil","pos":[0,0,0],"size":[14,5,12],"hole":[5,3.4,7],"count":3,"appear":0},
          {"id":"footing","kind":"box","material":"concrete","pos":[-2.2,-3,0],"size":[0.9,0.35,6],"appear":12,"anim":"pour","highlight":[14]}],
 "shots":[{"from":0,"move":"push","target":[0,-2,0],"dist":12,"yaw":28,"pitch":14}]}

# Rules
- appear, highlight and remove are WORD INDICES. A part appears on the word that introduces it; "highlight" lists the words where the narration NAMES it ("This is a footing") so it glows green.
- Keep ONE model: never rebuild the house for a new shot. Later parts sit on earlier ones. Use "remove" only when something is dug out or replaced.
- One shot per line (sentence or clause), cutting on its first word. target = the point the line is about; dist 4-16; yaw -60..60 degrees; pitch 5-35. Vary moves; keep the subject in view; never put the camera inside the ground (z must be in front of cut).
- Parts must be big enough to read on a phone (nothing thinner than 0.05 m unless it is rebar or a pipe).

# Owner's direction
${direction || 'none'}

# Numbered script
${numbered}`;
}

function fixPrompt({ plan, request, words }) {
  return `${planPrompt({ direction: 'Keep everything that works.', words })}\n\n# Current plan\n${JSON.stringify(plan)}\n\n# Fix request from the owner\n${request}\n\nReturn the COMPLETE corrected build plan JSON.`;
}

function sanitizePlan(raw, wordCount, log = () => {}) {
  const last = Math.max(0, wordCount - 1), word = (v, d) => clamp(Math.round(finite(v, d)), 0, last);
  const ids = new Set();
  const parts = (Array.isArray(raw?.parts) ? raw.parts : []).slice(0, 240).map((p, i) => {
    let id = slug(p.id, `part-${i + 1}`); while (ids.has(id)) id += '-b'; ids.add(id);
    const kind = pick(p.kind, KINDS, 'box');
    if (kind !== p.kind) log(`Plan: part ${id} kind "${p.kind}" is not in the menu; drawn as a box.\n`);
    const out = { id, kind, material: pick(p.material, MATERIALS, kind === 'soil' ? 'soil' : kind === 'grass' ? 'grass' : 'concrete'), pos: vec(p.pos, 3, [0, 0, 0]), size: vec(p.size, 3, [1, 1, 1]).map(v => Math.max(0.02, Math.abs(v))), appear: word(p.appear, 0), anim: pick(p.anim, ANIMS, 'grow'), highlight: (Array.isArray(p.highlight) ? p.highlight : []).map(v => word(v, 0)).slice(0, 4) };
    if (p.color && /^#[0-9a-f]{6}$/i.test(p.color)) out.color = p.color;
    if (Array.isArray(p.rot)) out.rot = vec(p.rot, 3, [0, 0, 0]);
    if (Array.isArray(p.points)) out.points = p.points.slice(0, 12).map(q => vec(q, 3, [0, 0, 0]));
    if (p.radius != null) out.radius = clamp(finite(p.radius, 0.08), 0.02, 1);
    if (p.count != null) out.count = clamp(Math.round(finite(p.count, 3)), 1, 600);
    if (p.text) out.text = String(p.text).slice(0, 20);
    if (Array.isArray(p.hole)) out.hole = vec(p.hole, 3, [0, 0, 0]).map(Math.abs);
    if (p.cut != null) out.cut = finite(p.cut);
    if (p.remove != null) out.remove = word(p.remove, last);
    return out;
  });
  let shots = (Array.isArray(raw?.shots) ? raw.shots : []).map(s => ({ ...s, from: word(s.from, 0) })).sort((a, b) => a.from - b.from);
  shots = shots.filter((s, i) => i === 0 || s.from > shots[i - 1].from);
  if (!shots.length) shots = [{ from: 0 }];
  shots[0].from = 0;
  return { cut: raw?.cut == null ? 0 : finite(raw.cut), sky: /^#[0-9a-f]{6}$/i.test(raw?.sky || '') ? raw.sky : '#7fb6e8', parts,
    shots: shots.map(s => ({ from: s.from, move: pick(s.move, MOVES, 'push'), target: vec(s.target, 3, [0, 0, 0]), dist: clamp(finite(s.dist, 10), 2, 40), yaw: clamp(finite(s.yaw, 25), -80, 80), pitch: clamp(finite(s.pitch, 15), -10, 60) })) };
}

function captionsFrom(words) {
  const out = []; let group = [];
  const flush = () => { if (group.length) out.push({ text: group.map(w => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: group[0].start, end: group[group.length - 1].end }); group = []; };
  for (const w of words) { group.push(w); if (/[.!?,;:]$/.test(w.text) || group.length >= 4 || group.map(x => x.text).join(' ').length > 18) flush(); }
  flush();
  for (let i = 0; i + 1 < out.length; i++) out[i].end = Math.max(out[i].end, Math.min(out[i + 1].start, out[i].end + 0.25));
  return out;
}

function buildScene(planInput, timing, audioDuration, log = () => {}, options = {}) {
  const words = timing?.words || [];
  const end = audioDuration || (words.length ? words[words.length - 1].end + 0.4 : 0);
  const at = i => (i >= words.length ? end : Math.max(0, words[i]?.start ?? 0));
  const plan = sanitizePlan(planInput, words.length || 1, log);
  // Parts appear a beat before their word so the action lands on it; highlights land on the stressed word.
  const parts = plan.parts.map(p => ({ id: p.id, kind: p.kind, material: p.material, color: p.color, pos: p.pos, size: p.size, rot: p.rot, points: p.points, radius: p.radius, count: p.count, text: p.text, hole: p.hole, cut: p.kind === 'soil' || p.kind === 'grass' ? (p.cut ?? plan.cut) : undefined,
    at: Math.max(0, at(p.appear) - (p.appear === 0 ? 0 : 0.15)), anim: p.appear === 0 ? 'fade' : p.anim, over: p.anim === 'pour' ? 1.2 : 0.8, highlights: p.highlight.map(w => Math.max(0, at(w) - 0.05)), ...(p.remove != null ? { until: at(p.remove) } : {}) }));
  const shots = plan.shots.map((s, i) => {
    const start = i === 0 ? 0 : at(s.from), stop = i + 1 < plan.shots.length ? at(plan.shots[i + 1].from) : end;
    return { id: `shot-${i + 1}`, duration: Math.round(Math.max(0.5, stop - start) * 1000) / 1000, title: words.slice(s.from, s.from + 8).map(w => w.text).join(' '), b3: { move: s.move, target: s.target, dist: s.dist, yaw: s.yaw, pitch: s.pitch } };
  });
  const scene = { kit: 'build3d', style: 'build3d', format: options.format === 'wide' ? 'wide' : 'vertical', cut: plan.cut, sky: plan.sky, parts, shots, plan: planInput, captions: captionsFrom(words) };
  scene.report = checkScene(scene);
  for (const r of scene.report) log(`Check: shot ${r.shot}: ${r.issue}\n`);
  return scene;
}

// Local check: the camera must not sit inside a solid part or behind the cut, and every highlight needs its part.
function checkScene(scene) {
  const issues = [];
  let offset = 0;
  scene.shots.forEach((shot, i) => {
    const note = issue => issues.push({ shot: i + 1, time: Math.round(offset * 1000) / 1000, issue });
    for (const t of [0, shot.duration]) {
      const c = shot.b3, yaw = (c.yaw * Math.PI) / 180, pitch = (c.pitch * Math.PI) / 180, k = c.move === 'push' ? 0.92 : 1;
      const cam = [c.target[0] + Math.sin(yaw) * Math.cos(pitch) * c.dist * k, c.target[1] + Math.sin(pitch) * c.dist * k, c.target[2] + Math.cos(yaw) * Math.cos(pitch) * c.dist * k];
      const now = offset + t;
      if (cam[1] < 0 && cam[2] < (scene.cut ?? 0) + 0.2) { note('The camera is inside the ground (behind the cut).'); break; }
      const inside = scene.parts.find(p => !['soil', 'grass', 'pipe', 'label', 'gravel', 'water'].includes(p.kind) && (p.at ?? 0) <= now && (p.until == null || p.until > now) && Math.abs(cam[0] - p.pos[0]) < p.size[0] / 2 && cam[1] > p.pos[1] && cam[1] < p.pos[1] + p.size[1] && Math.abs(cam[2] - p.pos[2]) < p.size[2] / 2);
      if (inside) { note(`The camera is inside ${inside.id}.`); break; }
    }
    offset += shot.duration;
  });
  for (const p of scene.parts) for (const h of p.highlights || []) if (h + 0.05 < (p.at ?? 0)) issues.push({ shot: 0, time: h, issue: `${p.id} glows before it appears.` });
  return issues;
}

function reviewTimes(scene) {
  const times = new Set(); let offset = 0;
  for (const shot of scene.shots) { times.add(Math.round((offset + shot.duration * 0.5) * 1000) / 1000); offset += shot.duration; }
  for (const p of scene.parts) for (const h of p.highlights || []) times.add(Math.round((h + 0.4) * 1000) / 1000);
  return [...times].sort((a, b) => a - b);
}

module.exports = { KINDS, MATERIALS, ANIMS, MOVES, menuText, scriptPrompt, planPrompt, fixPrompt, sanitizePlan, buildScene, captionsFrom, checkScene, reviewTimes, loadStyle };
