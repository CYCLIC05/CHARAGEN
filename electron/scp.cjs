// SCP: this style's OWN scene pipeline (see docs/styles/scp.md). Long-form 16:9 vector storytelling.
// The narration is planned in chunks of about 350 words (one small AI call each), so a 15-minute video stays cheap.
// Each scene picks a set, characters, an optional monster or document insert, a slow camera move and particles.
// Renderer: src/scp/engine.ts (2D canvas).
const fs = require('node:fs');
const path = require('node:path');

const STYLE_DIR = path.join(__dirname, '..', 'styles', 'scp');
const loadStyle = () => fs.readFileSync(path.join(STYLE_DIR, 'STYLE.md'), 'utf8');

const SETS = ['forest-night', 'mansion-night', 'lab', 'control-room', 'office', 'cell', 'corridor', 'town-aerial', 'countryside', 'auditorium', 'ritual-hall'];
const CHARS = ['soldier', 'scientist', 'cultist', 'office', 'hazmat', 'agent', 'civilian'];
const POSES = ['stand', 'point', 'phone', 'arms-crossed', 'hands-up', 'aim', 'chant'];
const FACES = ['neutral', 'talk', 'smile', 'smug', 'worried', 'scared', 'shocked', 'sad', 'angry', 'determined'];
const CAMERAS = ['pan-right', 'pan-left', 'push', 'pull', 'hold'];
const FX = ['none', 'embers', 'dust', 'rain', 'snow', 'flicker'];
const INSERTS = ['file', 'dossier', 'terminal'];
const FRAMINGS = ['wide', 'medium', 'close'];
const CHUNK_WORDS = 350;

const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (v, list, d) => (list.includes(v) ? v : d);

function menuText() {
  return [`sets: ${SETS.join(', ')}`, `characters: ${CHARS.join(', ')}`, `poses: ${POSES.join(', ')}`, `faces: ${FACES.join(', ')}`,
    `cameras: ${CAMERAS.join(', ')}. framings: ${FRAMINGS.join(', ')}. fx: ${FX.join(', ')}. inserts: ${INSERTS.join(', ')} (with 1-4 words of text)`].join('\n');
}

function scriptPrompt({ topic, direction, seconds = 600 }) {
  const words = Math.round(seconds * 2.5);
  return `${loadStyle()}\n\nWrite the narration for a ${Math.round(seconds / 60)}-minute SCP-style story video about: ${topic}.\nDirection from the owner: ${direction || 'none'}.\nAbout ${words} words. Follow section 1. Never copy another channel's narration.\nReturn only the narration as plain paragraphs: no title, no headings, no notes.`;
}

function planPrompt({ direction, words, offset = 0 }) {
  const numbered = words.map((w, i) => `${i + offset}:${w.text}`).join(' ');
  return `${loadStyle()}\n\n# Your job
Return one scene plan JSON for this part of the narration. A scene is one illustrated picture held for 5-15 seconds while the camera moves slowly.

# Menus (use only these)
${menuText()}

# Scene plan format
{"scenes":[{"from":${offset},"set":"<set>","camera":"<camera>","framing":"wide","fx":"none",
  "chars":[{"kind":"<character>","x":40,"pose":"<pose>","face":"<face>","flip":false,"at":${offset}}],
  "monster":{"x":50,"at":${offset}},
  "insert":{"kind":"<insert>","text":"1-4 WORDS","at":${offset}}}]}

# Rules
- Word indices refer to the numbered narration below. The first scene starts at ${offset}. A new scene every 1-3 sentences (about 15-40 words).
- x is percent across the frame (10-90). 0-3 characters per scene, spread apart; flip makes a character face left. Use "talk" for whoever is speaking.
- monster only when the anomaly is actually on screen; build up to it slowly. insert for documents, files and screens the narration mentions.
- framing close for emotional dialogue, wide for places and action.
- Keep characters consistent: the same kind for the same person throughout.

# Owner's direction
${direction || 'none'}

# Numbered narration
${numbered}`;
}

function fixPrompt({ plan, request, words }) {
  return `${planPrompt({ direction: 'Keep everything that works.', words })}\n\n# Current plan\n${JSON.stringify(plan)}\n\n# Fix request from the owner\n${request}\n\nReturn the COMPLETE corrected scene plan JSON.`;
}

// Split the words into chunks that end on a sentence, then plan each chunk with its own small AI call.
function chunks(words) {
  const out = []; let start = 0;
  while (start < words.length) {
    let end = Math.min(words.length, start + CHUNK_WORDS);
    if (end < words.length) { let k = end; while (k > start + CHUNK_WORDS * 0.6 && !/[.!?]$/.test(words[k - 1].text)) k--; if (k > start + CHUNK_WORDS * 0.6) end = k; }
    out.push({ offset: start, words: words.slice(start, end) }); start = end;
  }
  return out;
}
async function planChunks({ words, direction, ask, extract, log = () => {} }) {
  const all = [];
  const parts = chunks(words);
  for (const [n, part] of parts.entries()) {
    log(`Planning part ${n + 1} of ${parts.length} (one AI call)\n`);
    const raw = extract(await ask(planPrompt({ direction, words: part.words, offset: part.offset })));
    for (const s of Array.isArray(raw?.scenes) ? raw.scenes : []) all.push({ ...s, from: clamp(Math.round(finite(s.from, part.offset)), part.offset, part.offset + part.words.length - 1) });
    if (!all.some(s => s.from === part.offset)) all.push({ from: part.offset, set: all[all.length - 1]?.set || 'office', camera: 'push' });
  }
  return { scenes: all };
}

function sanitizePlan(raw, wordCount) {
  let scenes = (Array.isArray(raw?.scenes) ? raw.scenes : []).map(s => ({ ...s, from: clamp(Math.round(finite(s.from)), 0, Math.max(0, wordCount - 1)) })).sort((a, b) => a.from - b.from);
  scenes = scenes.filter((s, i) => i === 0 || s.from > scenes[i - 1].from);
  if (!scenes.length) throw new Error('The scene plan has no scenes.');
  scenes[0].from = 0;
  return { scenes: scenes.map((s, n) => {
    const to = n + 1 < scenes.length ? scenes[n + 1].from : wordCount;
    const at = v => clamp(Math.round(finite(v, s.from)), s.from, Math.max(s.from, to - 1));
    const framing = pick(s.framing, FRAMINGS, 'wide'), scale = framing === 'close' ? 2.1 : framing === 'medium' ? 1.45 : 1, y = framing === 'close' ? 150 : framing === 'medium' ? 112 : 92;
    const chars = (Array.isArray(s.chars) ? s.chars : []).slice(0, 4).map(c => ({ kind: pick(c.kind, CHARS, 'civilian'), x: clamp(finite(c.x, 50), 8, 92), y, scale, pose: pick(c.pose, POSES, 'stand'), face: pick(c.face, FACES, 'neutral'), flip: !!c.flip, at: at(c.at) }));
    return { from: s.from, to, set: pick(s.set, SETS, 'office'), camera: pick(s.camera, CAMERAS, 'push'), fx: pick(s.fx, FX, 'none'), chars,
      ...(s.monster ? { monster: { x: clamp(finite(s.monster.x, 50), 15, 85), y: 90, scale: framing === 'close' ? 1.5 : 0.95, at: at(s.monster.at) } } : {}),
      ...(s.insert && INSERTS.includes(s.insert.kind) ? { insert: { kind: s.insert.kind, text: String(s.insert.text || '').slice(0, 28), at: at(s.insert.at) } } : {}) };
  }) };
}

function captionsFrom(words) {
  const out = []; let group = [];
  const flush = () => { if (group.length) out.push({ text: group.map(w => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: group[0].start, end: group[group.length - 1].end }); group = []; };
  for (const w of words) { group.push(w); if (/[.!?,;:]$/.test(w.text) || group.length >= 6) flush(); }
  flush();
  return out;
}

function buildScene(planInput, timing, audioDuration, log = () => {}) {
  const words = timing?.words || [];
  const end = audioDuration || (words.length ? words[words.length - 1].end + 0.4 : 0);
  const clockAt = i => (i >= words.length ? end : Math.max(0, words[i]?.start ?? 0));
  const plan = sanitizePlan(planInput, words.length || 1);
  const shots = plan.scenes.map((s, i) => {
    const start = i === 0 ? 0 : clockAt(s.from), stop = i + 1 < plan.scenes.length ? clockAt(plan.scenes[i + 1].from) : end;
    const duration = Math.max(0.5, stop - start), local = w => Math.round(clamp(clockAt(w) - start, 0, duration - 0.05) * 1000) / 1000;
    return { id: `shot-${i + 1}`, duration: Math.round(duration * 1000) / 1000, title: words.slice(s.from, Math.min(s.to, s.from + 8)).map(w => w.text).join(' '),
      scp: { set: s.set, camera: s.camera, fx: s.fx === 'none' ? undefined : s.fx, chars: s.chars.map(c => ({ ...c, at: local(c.at) })),
        ...(s.monster ? { monster: { ...s.monster, at: local(s.monster.at) } } : {}), ...(s.insert ? { insert: { ...s.insert, at: local(s.insert.at) } } : {}) } };
  });
  const scene = { kit: 'scp', style: 'scp', format: 'wide', shots, plan: planInput, captions: captionsFrom(words) };
  scene.report = checkScene(scene);
  for (const r of scene.report) log(`Check: shot ${r.shot}: ${r.issue}\n`);
  return scene;
}

function checkScene(scene) {
  const issues = [];
  scene.shots.forEach((shot, i) => {
    const note = (time, issue) => issues.push({ shot: i + 1, time, issue });
    if (shot.duration > 25) note(0, `Held for ${Math.round(shot.duration)} s: split it into two pictures.`);
    const xs = (shot.scp.chars || []).map(c => c.x).sort((a, b) => a - b);
    for (let k = 1; k < xs.length; k++) if (xs[k] - xs[k - 1] < (shot.scp.chars[0]?.scale > 1.5 ? 28 : 12)) { note(0, 'Characters stand on top of each other.'); break; }
  });
  return issues;
}

function reviewTimes(scene) {
  const times = []; let offset = 0;
  for (const shot of scene.shots) { times.push(Math.round((offset + shot.duration * 0.5) * 1000) / 1000); offset += shot.duration; }
  return times;
}

module.exports = { SETS, CHARS, POSES, FACES, CAMERAS, FX, INSERTS, menuText, scriptPrompt, planPrompt, planChunks, chunks, fixPrompt, sanitizePlan, buildScene, captionsFrom, checkScene, reviewTimes, loadStyle };
