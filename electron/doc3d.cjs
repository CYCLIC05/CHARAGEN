// 3D documentaries ("3D reconstruction"): this style's OWN pipeline (see docs/styles/3d-documentaries.md).
// Long-form 16:9 reconstructions of real events in a clay-render diorama look, where colour is reserved for the
// story. The narration is planned in chunks (one small AI call per ~380 words). Each chunk adds or removes parts of
// one persistent diorama, places real-photo/quote/title overlays, and gives one camera shot per sentence.
// The scene runs on the 3D informational engine (src/build3d/engine.ts) with look "clay"; parts geometry and checks
// come from electron/build3d.cjs.
const fs = require('node:fs');
const path = require('node:path');
const build3d = require('./build3d.cjs');
const { fetchCommons } = require('./paint.cjs');

const STYLE_DIR = path.join(__dirname, '..', 'styles', '3d-reconstruction');
const loadStyle = () => fs.readFileSync(path.join(STYLE_DIR, 'STYLE.md'), 'utf8');
const CHUNK_WORDS = 380;
const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function scriptPrompt({ topic, direction, seconds = 900 }) {
  const words = Math.round(seconds * 2.5);
  return `${loadStyle()}\n\nWrite the narration for a ${Math.round(seconds / 60)}-minute 3D reconstruction documentary about: ${topic}.\nDirection from the owner: ${direction || 'none'}.\nAbout ${words} words. Follow section 1. Research carefully: every name, time, number and quote must be accurate and attributable; if sources disagree, say so plainly or leave it out.\nReturn only the narration as plain paragraphs: no title, no headings, no source list.`;
}

function planPrompt({ direction, words, offset = 0, existing = [] }) {
  const numbered = words.map((w, i) => `${i + offset}:${w.text}`).join(' ');
  return `${loadStyle()}\n\n# Your job
Return one plan JSON for THIS PART of the documentary: the diorama parts to add or remove, the photo/quote/title overlays, and one camera shot per sentence.

# Menus (use only these)
${build3d.menuText()}
overlays: photo (query = Wikimedia Commons search words for a REAL photo of a real place, object or public event), quote (photo + short real quote text, with caption = name and role), title (text + caption, for a chapter, date or place), label (short text at the top)

# Coordinates
Metres, y up, ground y = 0, x left-right, z towards the camera. A diorama is about 40 x 40 m; use real proportions (a ship 30 m long and 5 m tall, a bridge deck 8 m high). box/building/ship/plane/bridge/car/person "pos" is the bottom centre, size = [length x, height y, width z]. Colour is reserved for the story: material "accent" (red) only for the failure point, the danger, or the path that matters; everything else is plain.

# Plan format
{"parts":[{"id":"bridge","kind":"bridge","pos":[0,0,0],"size":[40,8,6],"count":5,"appear":${offset}},
          {"id":"ship","kind":"ship","pos":[-30,0,12],"size":[30,5,6],"appear":${offset},"anim":"slide","highlight":[]}],
 "remove":[{"id":"old-part-id","at":${offset}}],
 "overlays":[{"kind":"quote","query":"...","text":"...","caption":"Name, role","from":${offset},"to":${offset + 20}}],
 "shots":[{"from":${offset},"move":"orbit","target":[0,4,0],"dist":45,"yaw":30,"pitch":20}]}

# Rules
- Word indices refer to the numbered narration below; the first shot starts at ${offset}. One shot per sentence; vary the moves (push, pull, orbit, rise, pan). Wide establishing shots for places, close shots (dist 8-15) on the key detail.
- Keep ONE diorama for the whole film. Parts already built: ${existing.length ? existing.join(', ') : 'none'}. Reuse them; do not rebuild them. Add new parts with new ids.
- About one photo or quote overlay per 15-25 seconds of narration, only of real things the narration names; never a private person. Overlays last 4-8 seconds (from/to word indices).
- Use "highlight" when the narration names a part, so it glows.

# Owner's direction
${direction || 'none'}

# Numbered narration (part starting at word ${offset})
${numbered}`;
}

function fixPrompt({ plan, request, words }) {
  return `${planPrompt({ direction: 'Keep everything that works.', words, existing: (plan?.parts || []).map(p => p.id) })}\n\n# Current plan\n${JSON.stringify(plan)}\n\n# Fix request from the owner\n${request}\n\nReturn the COMPLETE corrected plan JSON.`;
}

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
  const plan = { cut: null, parts: [], shots: [], overlays: [] };
  const parts = chunks(words);
  for (const [n, part] of parts.entries()) {
    log(`Planning part ${n + 1} of ${parts.length} (one AI call)\n`);
    const raw = extract(await ask(planPrompt({ direction, words: part.words, offset: part.offset, existing: plan.parts.map(p => p.id) })));
    const inPart = v => clamp(Math.round(finite(v, part.offset)), part.offset, part.offset + part.words.length - 1);
    for (const p of Array.isArray(raw?.parts) ? raw.parts : []) { if (plan.parts.some(x => x.id === p.id)) continue; plan.parts.push({ ...p, appear: inPart(p.appear), highlight: (p.highlight || []).map(inPart) }); }
    for (const r of Array.isArray(raw?.remove) ? raw.remove : []) { const target = plan.parts.find(x => x.id === r.id); if (target) target.remove = inPart(r.at); }
    for (const o of Array.isArray(raw?.overlays) ? raw.overlays : []) plan.overlays.push({ ...o, from: inPart(o.from), to: clamp(Math.round(finite(o.to, o.from + 15)), part.offset, part.offset + part.words.length) });
    const shots = (Array.isArray(raw?.shots) ? raw.shots : []).map(s => ({ ...s, from: inPart(s.from) }));
    if (!shots.some(s => s.from === part.offset)) shots.unshift({ from: part.offset, move: 'orbit', target: [0, 2, 0], dist: 45, yaw: 30, pitch: 22 });
    plan.shots.push(...shots);
  }
  return plan;
}

function buildScene(planInput, timing, audioDuration, log = () => {}, options = {}) {
  const words = timing?.words || [];
  const at = i => (i >= words.length ? (audioDuration || 0) : Math.max(0, words[i]?.start ?? 0));
  const raw = { ...planInput, cut: planInput?.cut ?? null };
  const scene = build3d.buildScene(raw, timing, audioDuration, log, { format: options.format === 'vertical' ? 'vertical' : 'wide' });
  if (planInput?.cut == null) delete scene.cut;
  scene.style = 'doc3d'; scene.look = 'clay';
  scene.overlays = (Array.isArray(planInput?.overlays) ? planInput.overlays : []).slice(0, 200).map(o => {
    const kind = ['photo', 'quote', 'title', 'label'].includes(o.kind) ? o.kind : 'photo';
    const from = clamp(Math.round(finite(o.from)), 0, Math.max(0, words.length - 1)), to = clamp(Math.round(finite(o.to, from + 15)), from + 1, words.length);
    return { kind, at: at(from), until: Math.max(at(from) + 2, at(to)), text: String(o.text || '').slice(0, kind === 'quote' ? 220 : 60), caption: String(o.caption || '').slice(0, 80), query: kind === 'photo' || kind === 'quote' ? String(o.query || '').slice(0, 80) : undefined, side: o.side === 'right' ? 'right' : 'left', ...(o.src ? { src: o.src } : {}) };
  });
  return scene;
}

// Real photos from Wikimedia Commons, cached in the project, with credits saved next to them.
async function resolveAssets(scene, dir, log = () => {}) {
  const folder = path.join(dir, 'doc-photos'); fs.mkdirSync(folder, { recursive: true });
  const credits = [];
  for (const o of scene.overlays || []) {
    if (o.src || !o.query) continue;
    const name = o.query.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40), cached = ['jpg', 'png'].map(e => path.join(folder, `${name}.${e}`)).find(f => fs.existsSync(f));
    try {
      let file = cached;
      if (!file) { log(`Finding a photo: ${o.query}\n`); const found = await fetchCommons(o.query, 1280); if (!found) { log(`No free photo for "${o.query}".\n`); continue; } file = path.join(folder, `${name}.${found.mime.includes('png') ? 'png' : 'jpg'}`); fs.writeFileSync(file, found.bytes); fs.writeFileSync(`${file}.json`, JSON.stringify(found.credit, null, 2)); }
      o.src = `data:image/${file.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(file).toString('base64')}`;
      try { credits.push(JSON.parse(fs.readFileSync(`${file}.json`, 'utf8'))); } catch { /* no credit */ }
    } catch (error) { log(`Photo "${o.query}" failed: ${error.message}\n`); }
  }
  if (credits.length) fs.writeFileSync(path.join(dir, 'photo-credits.json'), JSON.stringify(credits, null, 2));
  return scene;
}

module.exports = { scriptPrompt, planPrompt, planChunks, chunks, fixPrompt, buildScene, resolveAssets, checkScene: build3d.checkScene, reviewTimes: build3d.reviewTimes, loadStyle };
