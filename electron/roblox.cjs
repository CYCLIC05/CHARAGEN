// Roblox story shorts: this style's OWN scene pipeline (forked from Flat explainer 3 on 2026-11-04, now independent).
// Change it freely for Roblox; it never affects Flat explainer 3.
// Flat explainer 3: the scene creation model (see styles/flat-explainer-3/SCENE-MODEL.md).
// The AI returns a short scene plan made of menu ids. Everything else is built here, in code: timing from
// Whisper words, character placement on kit marks, story objects in kit slots, a camera solved from each
// subject's real size, occlusion avoidance, and a local frame check. No reviewer or repair AI.
const fs = require('node:fs');
const path = require('node:path');
const { cameraAt, blendCamera, cameraEase } = require('./camera-motion.mjs');

const STYLE_DIR = path.join(__dirname, '..', 'styles', 'roblox-shorts');
const KITS = JSON.parse(fs.readFileSync(path.join(STYLE_DIR, 'kits.json'), 'utf8')).kits;
const loadStyle = () => fs.readFileSync(path.join(STYLE_DIR, 'STYLE.md'), 'utf8');

// ---------- Menus (the only words the AI may use) ----------
const LIGHTS = { night: 'moon', candle: 'candle', sunrise: 'sunrise', golden: 'golden', noon: 'noon', interior: 'interior_warm', neon: 'neon', overcast: 'overcast' };
const MOVES = ['hold', 'establish', 'push-in', 'face-close', 'two-shot', 'over-shoulder', 'insert', 'crane-reveal', 'low-hero', 'track-walk'];
const FACES = [
  'neutral', 'happy', 'grin', 'laughing', 'smug', 'sly', 'knowing', 'proud', 'excited', 'love', 'relieved', 'innocent',
  'surprised', 'shocked', 'scared', 'terrified', 'panicked', 'nervous', 'worried', 'guilty', 'sheepish', 'embarrassed',
  'sad', 'crying', 'pleading', 'angry', 'furious', 'annoyed', 'disgusted', 'suspicious', 'skeptical', 'confused',
  'thinking', 'determined', 'evil-grin', 'deadpan', 'bored', 'sleepy', 'exhausted', 'dizzy', 'pain', 'cold', 'hot',
  'hungry', 'tasting', 'whistling', 'dead',
];
const ACTS = { stand: 'stand', sit: 'sit', point: 'point', shrug: 'shrug', wave: 'wave', 'hands-up': 'hands_up', think: 'think', 'arms-crossed': 'arms_crossed', hold: 'hold', 'fist-shake': 'fist_shake', 'wipe-brow': 'wipe_brow', shiver: 'shiver', slump: 'slump', faint: 'fall', salute: 'salute', eat: 'eat' };
const COLOURS = { teal: '#2a9d8f', red: '#c8423b', mustard: '#d9a62e', navy: '#2c3e7a', purple: '#7b4fa8', green: '#4f9a4a', orange: '#e07b39', pink: '#e27ba0', brown: '#8a5a3a', grey: '#7d8590', sky: '#5aa9dd', maroon: '#7d2f3f' };
const HATS = { hat: 'cowboy', 'top-hat': 'top_hat', cap: 'cap', nightcap: 'nightcap', cowboy: 'cowboy', chef: 'chef', crown: 'crown', helmet: 'helmet', bowler: 'bowler', beret: 'beret' };
const ACCESSORIES = ['tie', 'bowtie', 'scarf', 'apron', 'glasses', 'moustache', 'beard', 'badge', 'bag', 'cape'];
const HAIR = ['none', 'short', 'messy', 'long', 'bun', 'bald_ring'];
const EVENTS = ['appear', 'ring', 'shake', 'glow', 'fall', 'slam', 'open', 'spin', 'sparkle'];
// Story objects: built in src/flat/kit3.ts. size = [width, height] of the readable face, for inserts.
const OBJECTS = {
  'sign-board': { size: [1.2, 0.8], text: true, wall: true }, newspaper: { size: [0.7, 0.9], text: true, tilt: 1.2 }, ledger: { size: [0.8, 0.55], text: true, tilt: 1.2 },
  counter: { size: [0.9, 0.4], text: true }, 'price-tag': { size: [0.5, 0.35], text: true }, letter: { size: [0.5, 0.65], text: true, tilt: 1.2 },
  certificate: { size: [0.7, 0.9], text: true, wall: true }, calendar: { size: [0.6, 0.8], text: true, wall: true }, clock: { size: [0.8, 0.8], text: true, wall: true },
  bell: { size: [0.5, 0.6] }, suitcase: { size: [0.8, 0.6] }, money: { size: [0.6, 0.35] }, coins: { size: [0.6, 0.3] }, shovel: { size: [0.4, 1.4] },
  key: { size: [0.4, 0.25] }, map: { size: [0.9, 0.6], text: true, tilt: 1.2 }, candle: { size: [0.3, 0.5] }, bottle: { size: [0.25, 0.5] }, lantern: { size: [0.35, 0.6] },
};
// Rough boxes [width, height, depth] of kit props, for occlusion tests. Wall-mounted pieces are thin.
const PROP_BOX = {
  'locker-row': [3.2, 2.0, 0.5], 'school-desk': [0.9, 0.95, 1.1], chalkboard: [2.6, 1.3, 0.06], 'kitchen-counter': [2.6, 0.95, 0.65], fridge: [0.8, 1.9, 0.7], 'water-fountain': [0.5, 1.0, 0.4], 'ceiling-panel': [0, 0, 0],
  'porch-house': [4.2, 6.5, 5.2], 'street-lamp': [0.4, 3.6, 0.4], 'picket-fence': [3.6, 0.9, 0.15], 'round-tree': [2.6, 4.6, 2.6], mailbox: [0.4, 1.2, 0.5], hedge: [1.6, 1.0, 0.9],
  bed3: [1.5, 1.1, 2.3], nightstand: [0.6, 0.62, 0.5], 'table-lamp': [0.35, 0.55, 0.35], window3: [1.6, 1.8, 0.2], wardrobe: [1.3, 2.3, 0.7], 'round-rug': [0, 0, 0],
  'rocking-chair': [0.7, 1.15, 0.9], frame: [0.7, 0.8, 0.06], 'wall-shelf': [1.2, 0.5, 0.3], plant: [0.6, 1.2, 0.6], door3: [1.1, 2.3, 0.15],
  fireplace3: [2.0, 2.0, 0.7], armchair: [1.0, 1.1, 1.0], 'plate-dresser': [1.3, 2.1, 0.55], 'grandfather-clock': [0.6, 2.2, 0.45], 'round-table': [1.1, 0.85, 1.1],
  candle: [0.1, 0.3, 0.1], 'office-desk': [2.0, 0.86, 0.95], 'office-chair': [0.6, 1.1, 0.6], 'desk-lamp': [0.3, 0.5, 0.3], phone: [0.3, 0.2, 0.25], 'paper-stack': [0.4, 0.15, 0.3],
  'filing-cabinet': [0.7, 1.4, 0.65], 'wall-clock': [0.6, 0.6, 0.08], 'coat-stand': [0.5, 1.9, 0.5],
};

// ---------- Character and lens geometry ----------
const BODY = { headY: 1.52, headR: 0.36, top: 1.92, width: 0.8, sitDrop: 0.32 };
const FOV = 40, ASPECT = 9 / 16, MAX_FOV = 62;
const tanHalf = fov => Math.tan((fov * Math.PI) / 360);
const HEAD_NDC = 0.04; // Roblox captions sit at the TOP, so faces sit in the middle of the frame.
const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const slug = (v, d) => (String(v || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || d);

// ---------- Prompts ----------
function menuText() {
  const kits = Object.entries(KITS).map(([id, k]) => `  ${id}: ${k.label}. lights: ${k.lights.join('/')}. marks: ${Object.keys(k.marks).join(', ')}. slots: ${Object.keys(k.slots).join(', ')}`).join('\n');
  return [
    `kits:\n${kits}`,
    `moves: ${MOVES.join(', ')}`,
    `faces: ${FACES.join(', ')}`,
    `acts: ${Object.keys(ACTS).join(', ')}, walk-to:<mark>, run-to:<mark>`,
    `objects (text = 1-4 words shown on it): ${Object.entries(OBJECTS).map(([k, o]) => o.text ? `${k}(text)` : k).join(', ')}`,
    `events: ${EVENTS.join(', ')}`,
    `body colours: ${Object.keys(COLOURS).join(', ')}`,
    `hats: ${Object.keys(HATS).join(', ')}. accessories: ${ACCESSORIES.join(', ')}. hair: ${HAIR.join(', ')}`,
  ].join('\n');
}

function scriptPrompt({ topic, direction, seconds = 60 }) {
  const words = clamp(Math.round(Math.min(seconds, 50) * 4.1), 150, 215);
  return `${loadStyle()}\n\nWrite the voiceover for a Roblox story short. The idea or rule: ${topic}.\nDirection from the owner: ${direction || 'none'}.\nAbout ${words} words (35-52 seconds read fast). Follow section 1 exactly: the rule in sentence one, size it, 3-5 escalating gags, a hero with a name and an age, the turn near the middle, short dialogue, and a 2-7 word last line. Every sentence must be something you can show on blocky characters.\nReturn only the spoken words as plain text: no title, no headings, no notes, no stage directions.`;
}

function planPrompt({ direction, words }) {
  const numbered = words.map((w, i) => `${i}:${w.text}`).join(' ');
  return `${loadStyle()}\n\n# Your job
Return one scene plan JSON for this Roblox story short. One line = one picture: about one shot per 1-1.5 seconds, every cut on a word. First decide what each line shows, then stage the actors and objects, THEN choose framing. Use only the implemented menus.

# Menus
${menuText()}

# Scene plan format
{"unavailable":[],"cast":[{"id":"short-id","name":"Name","body":"<colour>","hat":"<hat or none>","accessories":["<accessory>"],"hair":"<hair>"}],
 "places":[{"id":"short-id","kit":"<kit>","light":"<light>","sign":"OPTIONAL","objects":[{"id":"short-id","type":"<object>","text":"1-4 words","slot":"<slot>"}]}],
 "punches":[<word index of each punchline, 5-10, never two within 3 seconds>],
 "shots":[{"place":"<place id>","from":0,"beat":"What visibly changes, and why it matters",
   "who":[{"id":"<cast id>","mark":"<mark>","act":"stand|sit"}],
   "framings":[{"at":0,"move":"<move>","on":"place|<cast id>|<cast id>+<cast id>|object:<object id>","join":"auto|cut","purpose":"What the viewer must notice on this word"}],
   "faces":[{"at":0,"who":"<cast id>","face":"<face>"}],
   "acts":[{"at":0,"who":"<cast id>","act":"<act>"}],
   "events":[{"at":0,"object":"<object id>","do":"<event>"}],
   "lines":[{"who":"<cast id>","from":0,"to":3}]}]}

# Rules
- ROBLOX DIRECTING: almost every shot is a face reacting (face-close, push-in, two-shot); wides only to show a gag. Change faces on the words, a new face every 1-2 seconds. The hero stays deadpan while everyone around him reacts big. Captions sit at the TOP of the frame, so faces are framed mid-frame. In the last 3 shots the hero acts his own line and the payoff is visible.
- punches: the 5-10 funniest words (rule reveal, biggest gags, the twist). They get a quick zoom and a vine boom.
- Word indices refer to the script below. Shot 1 starts at 0; a shot ends at the next shot's from. Cover the whole voiceover.
- A framing's at is its ARRIVAL word. Code handles the path and may cut if travel is unsafe. No fixed shot/framing quota. Prefer 1-3 meaningful framings per shot; hold is valid.
- Start a shot for a new place, time, or changed staging. For another view of unchanged staging use a framing. Never teleport an actor between marks without a story reason.
- The hook must show the unusual situation immediately. Each beat shows cause, visible consequence or a reaction, not a person standing beside an explanatory sign.
- Keep connected actors/objects close enough to share the frame. Keep the same marks for continuous action. Reserve face-close for decisive reactions. Establish only when geography matters. Use track-walk only for actual travel.
- Inserts are for evidence the viewer needs to read; not every noun, number or date. Avoid alternating face/object/face without a new revelation.
- Give each actor an initial face. Change expressions on emotional keywords; hold them through neutral words. Events land on their words. lines covers only words actually spoken by that character, inclusive to.
- Keep 2-4 distinct cast members and reuse places. Use lighting to separate story times; do not invent a flashback just to change colour.
- Available kits are only those listed. hold is a gesture, NOT an object attachment. open/spin/fall transform the WHOLE object; they do not open lids, transfer ownership or dig. No lying-down, hand-to-hand transfer, cutaway or custom set support yet.
- If an action, object or setting is not in the menus, still return the COMPLETE plan using the closest existing set, object, face or act, and list what was missing as short strings in unavailable (a note for the owner, not a refusal). Do not change the owner's narration.

# Owner's direction
${direction || 'none'}

# Numbered script
${numbered}`;
}

function fixPrompt({ plan, request, words }) {
  return `${planPrompt({ direction: 'Keep everything that works.', words })}\n\n# Current plan\n${JSON.stringify(plan)}\n\n# Fix request from the owner\n${request}\n\nReturn the COMPLETE corrected scene plan JSON.`;
}

// ---------- Plan validation: unknown values fall back to safe defaults, never a crash ----------
function sanitizePlan(raw, wordCount, log = () => {}) {
  // Missing capabilities are reported, never fatal: the plan already adapts the staging to what exists.
  if (Array.isArray(raw?.unavailable) && raw.unavailable.length) for (const u of raw.unavailable.slice(0, 8)) log(`Not built yet (adapted with what exists): ${String(u).slice(0, 160)}
`);
  const note = msg => log(`Plan: ${msg}\n`);
  const plan = { cast: [], places: [], shots: [] };
  const used = new Set();
  for (const c of (Array.isArray(raw?.cast) ? raw.cast : []).slice(0, 8)) {
    const id = slug(c.id || c.name, `c${plan.cast.length + 1}`);
    if (plan.cast.some(x => x.id === id)) continue;
    let body = COLOURS[c.body] ? c.body : null;
    if (!body || used.has(body)) { body = Object.keys(COLOURS).find(k => !used.has(k)); if (c.body && c.body !== body) note(`${id} body colour changed to ${body}`); }
    used.add(body);
    plan.cast.push({
      id, name: String(c.name || id).slice(0, 30), body,
      hat: HATS[c.hat] ? c.hat : 'none',
      accessories: (Array.isArray(c.accessories) ? c.accessories : []).filter(a => ACCESSORIES.includes(a)).slice(0, 3),
      hair: HAIR.includes(c.hair) ? c.hair : 'short',
    });
  }
  if ((raw?.cast || []).length > 8) note('more than 8 cast members; kept the first 8');
  const castIds = new Set(plan.cast.map(c => c.id));
  for (const p of (Array.isArray(raw?.places) ? raw.places : []).slice(0, 10)) {
    const id = slug(p.id, `p${plan.places.length + 1}`);
    if (plan.places.some(x => x.id === id)) continue;
    const kitId = KITS[p.kit] ? p.kit : 'front-room';
    if (kitId !== p.kit) note(`place ${id}: unknown kit "${p.kit}", using ${kitId}`);
    const kit = KITS[kitId];
    const light = kit.lights.includes(p.light) ? p.light : LIGHTS[p.light] ? p.light : kit.lights[0];
    const objects = [];
    for (const o of (Array.isArray(p.objects) ? p.objects : []).slice(0, 8)) {
      const type = OBJECTS[o.type] ? o.type : null;
      if (!type) { note(`object "${o.type}" is not in the menu; skipped`); continue; }
      const slots = Object.keys(kit.slots);
      const slot = kit.slots[o.slot] ? o.slot : slots[objects.length % slots.length];
      objects.push({ id: slug(o.id, `${type}-${objects.length + 1}`), type, text: String(o.text || '').slice(0, 28), slot });
    }
    plan.places.push({ id, kit: kitId, light, sign: String(p.sign || '').slice(0, 20), objects });
  }
  if (!plan.places.length) plan.places.push({ id: 'room', kit: 'front-room', light: 'interior', sign: '', objects: [] });
  const placeIds = new Set(plan.places.map(p => p.id));
  const last = Math.max(0, wordCount - 1);
  const word = (v, d) => clamp(Math.round(finite(v, d)), 0, last);
  let shots = (Array.isArray(raw?.shots) ? raw.shots : []).map(s => ({ ...s, from: word(s.from, 0) })).sort((a, b) => a.from - b.from);
  shots = shots.filter((s, i) => i === 0 || s.from > shots[i - 1].from);
  if (!shots.length) shots = [{ from: 0, place: plan.places[0].id }];
  shots[0].from = 0;
  let previousPlace = plan.places[0].id;
  plan.shots = shots.map((s, i) => {
    const to = i + 1 < shots.length ? shots[i + 1].from : wordCount;
    const place = placeIds.has(s.place) ? s.place : previousPlace;
    previousPlace = place;
    const kit = KITS[plan.places.find(p => p.id === place).kit];
    const inShot = v => clamp(Math.round(finite(v, s.from)), s.from, Math.max(s.from, to - 1));
    const who = [];
    for (const w of Array.isArray(s.who) ? s.who : []) {
      if (!castIds.has(w.id) || who.some(x => x.id === w.id)) continue;
      who.push({ id: w.id, mark: kit.marks[w.mark] ? w.mark : null, act: w.act === 'sit' ? 'sit' : 'stand' });
    }
    const objectIds = new Set(plan.places.find(p => p.id === place).objects.map(o => o.id));
    const validOn = on => {
      if (on === 'place') return true;
      if (typeof on !== 'string') return false;
      if (on.startsWith('object:')) return objectIds.has(on.slice(7));
      return on.split('+').every(id => who.some(w => w.id === id));
    };
    let framings = (Array.isArray(s.framings) ? s.framings : []).map(f => ({ at: inShot(f.at), move: MOVES.includes(f.move) ? f.move : 'hold', on: validOn(f.on) ? f.on : (who[0]?.id || 'place'), join: f.join === 'cut' ? 'cut' : 'auto', purpose: String(f.purpose || '').slice(0, 160) }))
      .sort((a, b) => a.at - b.at).filter((f, k, all) => k === 0 || f.at > all[k - 1].at).slice(0, 6);
    for (const f of framings) {
      if (f.move === 'insert' && !f.on.startsWith('object:')) f.move = 'push-in';
      if (f.move === 'two-shot' && !f.on.includes('+')) f.move = 'push-in';
      if (f.move === 'over-shoulder' && !f.on.includes('+')) f.move = 'push-in';
      if (f.on.startsWith('object:')) f.move = 'insert';
    }
    if (!framings.length) framings = [{ at: s.from, move: who.length ? 'hold' : 'establish', on: who[0]?.id || 'place', join: 'auto', purpose: '' }];
    framings[0].at = s.from;
    const timed = (list, check) => (Array.isArray(list) ? list : []).filter(check).map(x => ({ ...x, at: inShot(x.at) })).sort((a, b) => a.at - b.at);
    const here = id => who.some(w => w.id === id);
    const faces = timed(s.faces, f => here(f.who) && FACES.includes(f.face));
    const acts = timed(s.acts, a => here(a.who) && (ACTS[a.act] || (/^(walk|run)-to:/.test(a.act || '') && kit.marks[a.act.split(':')[1]])));
    const events = timed(s.events, e => objectIds.has(e.object) && EVENTS.includes(e.do));
    // A close-up never waits on an empty spot: an object pops in no later than the first framing that shows it.
    for (const fr of framings) if (fr.on.startsWith('object:')) for (const e of events) if (e.object === fr.on.slice(7) && e.do === 'appear' && e.at > fr.at) e.at = fr.at;
    const lines = (Array.isArray(s.lines) ? s.lines : []).filter(l => here(l.who)).map(l => ({ who: l.who, from: inShot(l.from), to: inShot(l.to) })).filter(l => l.to >= l.from);
    return { place, from: s.from, to, beat: String(s.beat || '').slice(0, 240), who, framings, faces, acts, events, lines };
  });
  // Punchlines: a quick zoom and a vine boom. 5-10 per short, never two within 2.5 seconds (enforced in buildScene).
  plan.punches = [...new Set((Array.isArray(raw?.punches) ? raw.punches : []).filter(v => Number.isFinite(Number(v))).map(v => word(v, 0)))].sort((a, b) => a - b).slice(0, 12);
  return plan;
}

// ---------- Timing ----------
function wordClock(timing, audioDuration) {
  const words = timing?.words || [];
  const end = audioDuration || (words.length ? words[words.length - 1].end + 0.4 : 0);
  return { words, end, at: i => (i >= words.length ? end : Math.max(0, words[i]?.start ?? 0)), stop: i => Math.max(0, words[Math.min(words.length - 1, i)]?.end ?? end) };
}

// ---------- Geometry helpers ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);
const round3 = a => a.map(v => Math.round(v * 1000) / 1000);

function propBoxes(world) {
  const boxes = [];
  for (const p of world.props || []) {
    const obj = OBJECTS[p.type];
    if (p.story && obj) { const [w, h] = obj.size, [x, y, z] = p.position, t = obj.tilt || 0; boxes.push({ id: p.id, min: [x - w / 2, y, z - 0.08 - h * Math.sin(t)], max: [x + w / 2, y + h * Math.cos(t), z + 0.08] }); continue; }
    const size = PROP_BOX[p.type];
    if (!size || !size[1]) continue;
    const turned = Math.abs(Math.sin(finite(p.rotation?.[1]))) > 0.5;
    const [w, h, d] = turned ? [size[2], size[1], size[0]] : size;
    const [x, y, z] = p.position || [0, 0, 0];
    boxes.push({ id: p.id, min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2] });
  }
  return boxes;
}
function characterBox(id, pos, sitting) {
  const top = sitting ? BODY.top - BODY.sitDrop : BODY.top;
  return { id, min: [pos[0] - 0.36, 0, pos[2] - 0.3], max: [pos[0] + 0.36, top, pos[2] + 0.3] };
}
// Does the segment from a to b pass through the box? (slab test)
function segmentHits(a, b, box) {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-9) { if (a[k] < box.min[k] || a[k] > box.max[k]) return false; continue; }
    let ta = (box.min[k] - a[k]) / d, tb = (box.max[k] - a[k]) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return t1 > 0.02 && t0 < 0.98;
}
const inside = (p, box, pad = 0.15) => p.every((v, k) => v > box.min[k] - pad && v < box.max[k] + pad);

// Projects a world point through a camera key. Returns NDC x, y (-1..1) and depth.
function project(key, point) {
  const fwd = sub(key.target, key.position), fl = len(fwd) || 1;
  const f = scale(fwd, 1 / fl);
  let r = [-f[2], 0, f[0]]; // right = forward x up
  const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const v = sub(point, key.position);
  const z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
  const t = tanHalf(key.fov || FOV);
  return { x: (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]) / (z * t * ASPECT), y: (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / (z * t), z };
}

// ---------- The camera solver ----------
// A framing is solved from the subject's real bounds: the lens distance makes the subject fill the frame by the
// amount the move asks for, the face lands in the upper-middle band, the camera stays inside the set, and if a
// prop or another character blocks the face the camera swings to a clear angle.
function aim(subject, visibleH, yaw, height, fov, world) {
  const t = tanHalf(fov);
  let dist = Math.max(visibleH / (2 * t), (subject.width * 1.25) / (2 * t * ASPECT), 0.9);
  const target = [subject.center[0], 0, subject.center[2]];
  const focusY = subject.focusY;
  const build = d => {
    const ty = focusY - HEAD_NDC * d * tanHalf(fov);
    const camY = height == null ? Math.max(0.5, focusY + 0.12) : height;
    return { position: [target[0] + Math.sin(yaw) * d, camY, target[2] + Math.cos(yaw) * d], target: [target[0], ty, target[2]], fov };
  };
  let key = build(dist);
  const b = world.bounds;
  if (b) {
    // Keep the camera inside the set; widen the lens instead of backing through a wall.
    const limit = p => p[0] >= b.x[0] && p[0] <= b.x[1] && p[2] >= b.z[0] && p[2] <= b.z[1];
    let d = dist, f = fov;
    while (!limit(key.position) && d > 0.8) {
      d *= 0.92;
      f = Math.min(MAX_FOV, (2 * Math.atan((dist * t) / d) * 180) / Math.PI);
      key = { ...build(d), fov: f };
      key.target[1] = focusY - HEAD_NDC * d * tanHalf(f);
    }
    key.position[1] = clamp(key.position[1], b.y[0], b.y[1]);
  }
  return key;
}

function clearShot(makeKey, subject, obstacles, baseYaw) {
  const yaws = [baseYaw, -baseYaw, baseYaw * 2.2, -baseYaw * 2.2, 0, baseYaw * 3.2, -baseYaw * 3.2];
  const tries = [...yaws.map(y => [y, 0]), ...[0.6, 1.1].flatMap(l => [baseYaw, -baseYaw, 0].map(y => [y, l]))];
  let fallback = null;
  for (const [yaw, lift] of tries) {
    const key = makeKey(yaw, lift);
    if (lift && !key.lifted) { key.position[1] += lift; key.target[1] += lift * 0.35; key.lifted = true; }
    const eye = subject.eye;
    const blocked = obstacles.filter(o => o.id !== subject.id && !subject.ids?.includes(o.id) && (segmentHits(key.position, eye, o) || inside(key.position, o)));
    if (!blocked.length) return { key, yaw, lift, blocked: [] };
    if (!fallback || blocked.length < fallback.blocked.length) fallback = { key, yaw, lift, blocked: blocked.map(o => o.id) };
  }
  return fallback;
}

function subjectFor(on, ctx, local) {
  if (on === 'place') return null;
  if (on.startsWith('object:')) {
    const o = ctx.objects[on.slice(7)];
    if (!o) return null;
    const [w, h] = OBJECTS[o.type].size;
    const tilt = OBJECTS[o.type].tilt || 0;
    const faceCenter = [o.position[0], o.position[1] + (h / 2) * Math.cos(tilt), o.position[2] - (h / 2) * Math.sin(tilt)];
    return { id: o.id, kind: 'object', center: [o.position[0], 0, o.position[2]], focusY: o.position[1] + h / 2, eye: [o.position[0], o.position[1] + h / 2, o.position[2] + 0.05], width: w, height: h, tilt, faceCenter };
  }
  const ids = on.split('+');
  const spots = ids.map(id => ctx.positionAt(id, local)).filter(Boolean);
  if (!spots.length) return null;
  const xs = spots.map(s => s.pos[0]), zs = spots.map(s => s.pos[2]);
  const headY = Math.max(...spots.map(s => s.headY));
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return { id: ids[0], ids, kind: ids.length > 1 ? 'group' : 'character', center: [cx, 0, cz], focusY: headY, eye: [cx, headY, cz + 0.2], width: Math.max(...xs) - Math.min(...xs) + BODY.width, height: BODY.top, spots };
}

function solveFraming(framing, ctx, local) {
  const { world } = ctx;
  const subject = subjectFor(framing.on, ctx, local);
  const facingYaw = subject?.spots?.[0] ? clamp(subject.spots[0].facing, -1, 1) * 0.32 : 0;
  const yaw = Math.abs(facingYaw) < 0.08 ? 0.22 : facingYaw;
  const obstacles = ctx.obstacles(local);
  const establish = () => ({ position: [...world.establish.position], target: [...world.establish.target], fov: 48 });
  if (!subject || framing.move === 'establish') return { keys: [establish()], blocked: [] };
  let move = framing.move;
  // Characters far apart can't share a readable two-shot or shoulder shot: frame the one the line is about.
  const apart = subject.spots?.length === 2 && Math.hypot(subject.spots[0].pos[0] - subject.spots[1].pos[0], subject.spots[0].pos[2] - subject.spots[1].pos[2]) > 2.6;
  if (apart) { const keep = move === 'over-shoulder' ? 1 : 0; return { ...solveFraming({ ...framing, move: 'push-in', on: subject.ids[keep] }, ctx, local), on: subject.ids[keep] }; }
  const visible = { hold: 2.9, 'push-in': 2.9, 'face-close': 2.05, 'two-shot': 3.4, 'low-hero': 3.4, 'track-walk': 3.4, 'crane-reveal': 3.0 };
  if (move === 'insert') {
    const visibleH = Math.max(subject.height * 2.0, (subject.width * 1.45) / ASPECT);
    if (subject.tilt) {
      const e = Math.min(subject.tilt, 1.0), c = subject.faceCenter; // steep enough that heads behind the desk stay out of frame
      const dir = [Math.sin(0.12) * Math.cos(e), Math.sin(e), Math.cos(0.12) * Math.cos(e)];
      let d = visibleH / (2 * tanHalf(38)), fov = 38;
      const maxY = (world.bounds?.y?.[1] ?? 9) - 0.1;
      if (c[1] + dir[1] * d > maxY) { const d2 = Math.max(0.6, (maxY - c[1]) / dir[1]); fov = Math.min(MAX_FOV, (2 * Math.atan(visibleH / 2 / d2) * 180) / Math.PI); d = d2; }
      return { keys: [{ position: add(c, scale(dir, d)), target: c, fov }], blocked: [], subject };
    }
    const make = y => aim(subject, visibleH, y * 0.5, null, 38, world);
    const shot = clearShot(make, subject, obstacles, 0.18);
    return { keys: [shot.key], blocked: shot.blocked, subject };
  }
  if (move === 'over-shoulder') {
    const [a, b] = subject.spots;
    if (a && b) {
      const back = sub([a.pos[0], 0, a.pos[2]], [b.pos[0], 0, b.pos[2]]);
      const n = scale(back, 1 / (len(back) || 1));
      const side = [-n[2], 0, n[0]];
      const sideSign = Math.sign((b.pos[0] - a.pos[0]) || 1);
      const position = add(add([a.pos[0], a.headY + 0.25, a.pos[2]], scale(n, 1.9)), scale(side, 0.85 * sideSign));
      const key = { position, target: [b.pos[0], b.headY - 0.15, b.pos[2]], fov: 36 };
      return { keys: [key], blocked: [], subject };
    }
  }
  const height = move === 'low-hero' ? 0.45 : null;
  const make = y => aim(subject, visible[move] || 3.3, y, height, move === 'low-hero' ? 46 : FOV, world);
  const shot = clearShot(make, subject, obstacles, yaw);
  const keys = [shot.key];
  if (move === 'push-in') { const k = aim(subject, 2.65, shot.yaw, height, FOV, world); if (shot.lift) { k.position[1] += shot.lift; k.target[1] += shot.lift * 0.35; } keys.push(k); }
  if (move === 'crane-reveal') keys.unshift(aim(subject, 2.2, shot.yaw, 0.55, FOV, world));
  return { keys, blocked: shot.blocked, subject };
}

// ---------- Deliberate camera motion ----------
// These limits are our starting production policy, not measurements claimed from the tutorials.
const CAMERA_LIMITS = { speed: 2.2, turn: 40, lens: 6, travel: 2.5, maxGlide: 1.1, read: 0.45 }; // one shot per line: snappier, more cuts
function angleBetween(a, b) {
  const x = sub(a.target, a.position), y = sub(b.target, b.position);
  return Math.acos(clamp(x.reduce((v, n, i) => v + n * y[i], 0) / Math.max(1e-9, len(x) * len(y)), -1, 1)) * 180 / Math.PI;
}
function moveSeconds(a, b) {
  // Quintic easing peaks at 1.875 times average speed.
  return Math.max(0.45, 1.875 * len(sub(a.position, b.position)) / CAMERA_LIMITS.speed,
    1.875 * angleBetween(a, b) / CAMERA_LIMITS.turn, 1.875 * Math.abs((a.fov || FOV) - (b.fov || FOV)) / CAMERA_LIMITS.lens);
}
function inWorld(key, world) {
  const b = world.bounds;
  return !b || key.position.every((v, i) => v >= b[['x', 'y', 'z'][i]][0] - 0.01 && v <= b[['x', 'y', 'z'][i]][1] + 0.01);
}
function subjectClear(key, on, ctx, t) {
  const s = subjectFor(on, ctx, t);
  if (!s) return true;
  const eyes = s.spots ? s.spots.map(p => [p.pos[0], p.headY, p.pos[2] + 0.2]) : [s.faceCenter || s.eye];
  return eyes.every(eye => {
    const p = project(key, eye);
    return p.z > 0.3 && Math.abs(p.x) < 0.92 && p.y > -0.2 && p.y < 0.85 &&
      !ctx.obstacles(t).some(o => o.id !== s.id && !s.ids?.includes(o.id) && segmentHits(key.position, eye, o));
  });
}
function pathClear(a, b, ctx, start, over) {
  if (len(sub(a.position, b.position)) > CAMERA_LIMITS.travel || angleBetween(a, b) > 45) return false;
  for (let i = 0; i <= 16; i++) {
    const k = i / 16, t = start + over * k, pose = blendCamera(a, b, cameraEase(k));
    if (!inWorld(pose, ctx.world) || ctx.obstacles(t).some(o => inside(pose.position, o))) return false;
    // During a hand-off the eye is allowed to travel; the arrival and departure must be readable.
    if (k <= 0.15 && !subjectClear(pose, a.on, ctx, t)) return false;
    if (k >= 0.85 && !subjectClear(pose, b.on, ctx, t)) return false;
  }
  return true;
}
function compileCamera(framings, ctx, local, duration, decisions) {
  const camera = [];
  let settled = 0;
  const entry = (key, f, on) => ({ position: round3(key.position), target: round3(key.target),
    fov: Math.round((key.fov || FOV) * 10) / 10, on: on || f.on, move: f.move });
  framings.forEach((f, i) => {
    const cue = i === 0 ? 0 : local(f.at), next = i + 1 < framings.length ? local(framings[i + 1].at) : duration;
    const solved = solveFraming(f, ctx, cue);
    const dest = entry(solved.keys[0], f, solved.on);
    if (!i) camera.push({ ...dest, at: 0, over: 0, cue: 0 });
    else {
      const prev = camera[camera.length - 1], over = moveSeconds(prev, dest), start = cue - over;
      const safe = f.join !== 'cut' && over <= CAMERA_LIMITS.maxGlide && start >= settled + CAMERA_LIMITS.read && pathClear(prev, dest, ctx, start, over);
      camera.push({ ...dest, at: safe ? start : cue, over: safe ? over : 0, cue, cut: !safe });
      if (!safe) decisions.push({ word: f.at, action: 'cut', reason: f.join === 'cut' ? 'planned cut' : 'travel, clearance or reading-time limit' });
    }
    settled = cue;
    // One modest authored move per beat. Leave a reading hold and room for the next reframe.
    let endKey = solved.keys[1];
    // Roblox shorts: the camera is never fully still. A held framing gets a slow push-in (or pull-back on odd beats).
    if (!endKey && f.move !== 'establish') { const k = i % 2 ? -0.06 : 0.08; endKey = { ...dest, position: dest.position.map((v, n) => v + (dest.target[n] - v) * k) }; }
    const end = Math.min(next - CAMERA_LIMITS.read, cue + Math.max(1.4, (next - cue) * 0.6));
    if (f.move === 'track-walk') {
      const a = ctx.positionAt(f.on, cue), b = ctx.positionAt(f.on, end);
      if (a && b) { const delta = sub(b.pos, a.pos); endKey = { ...dest, position: add(dest.position, delta), target: add(dest.target, delta) }; }
    }
    if (endKey && end > cue + CAMERA_LIMITS.read) {
      const last = entry(endKey, f, solved.on), start = cue + 0.15, over = end - start;
      if (over >= moveSeconds(dest, last) && pathClear(dest, last, ctx, start, over)) {
        camera.push({ ...last, at: start, over, cue, motion: true });
        settled = end;
      } else decisions.push({ word: f.at, action: 'hold', reason: 'authored move exceeds clearance or speed limit' });
    }
  });
  return camera;
}

function characterAt(ch, t) {
  let pos = ch.position;
  for (const m of ch.moves || []) {
    if (t <= m.at) break;
    const k = clamp((t - m.at) / Math.max(0.05, m.over), 0, 1);
    pos = [pos[0] + (m.to[0] - pos[0]) * k, pos[1] || 0, pos[2] + (m.to[2] - pos[2]) * k];
    if (k < 1) break;
  }
  const sitting = (ch.poses?.filter(p => p.at <= t).pop()?.value || ch.pose) === 'sit';
  return { pos, facing: ch.facing || 0, headY: BODY.headY - (sitting ? BODY.sitDrop : 0), sitting };
}

// ---------- Scene building ----------
function castSpec(c) {
  const hat = c.hat && c.hat !== 'none' ? HATS[c.hat] : 'none';
  return { name: c.name, outfit: COLOURS[c.body], trim: '#f4ecd8', legs: '#2b2a33', hair: hat === 'none' ? c.hair : 'none', hairColor: '#4a3024', hat, hatColor: '#2b2a33', accessories: c.accessories };
}

function buildWorlds(plan) {
  const worlds = {}, objects = {};
  for (const place of plan.places) {
    const kit = KITS[place.kit];
    const spots = place.objects.map(o => kit.slots[o.slot]);
    const small = p => (PROP_BOX[p.type]?.[1] ?? 0) < 1.0;
    const props = kit.props.filter(p => !(small(p) && spots.some(s => Math.hypot(s[0] - p.position[0], s[2] - p.position[2]) < 0.6 && Math.abs((p.position[1] || 0) - s[1]) < 0.4))).map(p => ({ ...p }));
    for (const o of place.objects) {
      const slot = kit.slots[o.slot];
      const position = [slot[0], slot[1], slot[2]];
      props.push({ id: o.id, type: o.type, text: o.text, position, story: true });
      if (!kit.interior && slot[1] > 0.5) props.push({ id: `${o.id}-post`, type: 'post', position: [slot[0], 0, slot[2] - 0.06], height: slot[1] });
      objects[`${place.id}/${o.id}`] = { ...o, position };
    }
    if (place.sign) props.push({ id: 'place-sign', type: 'sign-board', text: place.sign, position: kit.slots.sign || kit.slots['wall-right'] || [0, 2.4, -4.3] });
    worlds[place.id] = { set: kit.base, kit: place.kit, wall: kit.wall, wainscot: kit.wainscot, floor: kit.floor, interior: kit.interior, props, bounds: kit.bounds, establish: kit.establish };
  }
  return { worlds, objects };
}


// ---------- Ambient life: background extras so sets never feel empty (no AI; chosen per kit) ----------
const EXTRAS = {
  'extra-a': { body: '#7d8590', hat: 'bowler', hair: 'short', accessories: [] }, 'extra-b': { body: '#8a5a3a', hat: 'none', hair: 'bun', accessories: [] },
  'extra-c': { body: '#2c3e7a', hat: 'cap', hair: 'short', accessories: ['glasses'] }, 'extra-d': { body: '#7b4fa8', hat: 'none', hair: 'long', accessories: [] },
};
const LIFE = {
  'town-street': [{ walk: true, z: -3.9, from: -11, to: 11, delay: 0.4, cast: 'extra-a' }, { walk: true, z: -4.3, from: 10, to: -10, delay: 3.2, cast: 'extra-b' }],
  'post-office': [{ at: [3.2, -0.1], cast: 'extra-c' }, { at: [3.7, 0.7], cast: 'extra-d' }],
  office: [{ at: [-3.4, -2.2], cast: 'extra-c' }],
  'mail-car': [{ at: [3.3, -3.0], cast: 'extra-a' }],
  'school-hallway': [{ walk: true, z: -3.3, from: -4.2, to: 4.2, delay: 0.8, cast: 'extra-d' }],
  classroom: [{ at: [1.6, 0.55], cast: 'extra-b', sit: true }],
};

// Ambient events per set: continuous background motion so a held shot is never a still picture.
const AMBIENT_FX = {
  'town-street': [{ type: 'birds', position: [0, 7.5, -16] }, { type: 'chimney', position: [-6.9, 7.0, -9.2] }, { type: 'chimney', position: [4.6, 7.0, -9.2], intensity: 0.8 }, { type: 'leaves', intensity: 0.7 }],
  'front-room': [{ type: 'motes', position: [-1, 0.6, -2] }],
  'house-bedroom': [{ type: 'motes', position: [0, 0.6, -2] }],
  office: [{ type: 'motes', position: [0, 0.6, -2] }],
  'post-office': [{ type: 'motes', position: [0, 0.6, -1] }],
  'mail-car': [{ type: 'rock' }, { type: 'motes', position: [0, 0.6, -1.5], intensity: 0.7 }],
  forge: [{ type: 'motes', position: [-1.5, 0.6, -2.5], color: '#ffb35a' }],
};
const ambientFx = kitId => (AMBIENT_FX[kitId] || []).map(f => ({ at: 0, ...f }));
function ambientLife(kitId, characters, duration) {
  if (characters.length >= 4) return [];
  const taken = characters.map(c => c.position);
  const out = [];
  for (const e of LIFE[kitId] || []) {
    if (e.walk) {
      const over = Math.abs(e.to - e.from) / 1.25;
      if (duration < 2.5) continue;
      out.push({ cast: e.cast, origin: [e.from, 0, e.z], rows: 1, cols: 1, pose: 'march', expression: 'neutral', moves: [{ at: Math.min(e.delay, duration * 0.3), to: [e.to, 0, e.z], over }] });
    } else {
      if (taken.some(p => Math.hypot(p[0] - e.at[0], p[2] - e.at[1]) < 1.2)) continue;
      out.push({ cast: e.cast, origin: [e.at[0], 0, e.at[1]], rows: 1, cols: 1, pose: e.sit ? 'sit' : 'stand', expression: 'neutral' });
    }
  }
  return out;
}
// ---------- No phasing: a character standing inside furniture moves to the nearest clear spot ----------
function clearOfProps(position, world, kit) {
  const boxes = propBoxes(world), pad = 0.32;
  const blocked = p => boxes.some(b => p[0] > b.min[0] - pad && p[0] < b.max[0] + pad && p[2] > b.min[2] - pad && p[2] < b.max[2] + pad && b.max[1] > 0.3);
  if (!blocked(position)) return position;
  const [x0, x1] = kit.bounds?.x || [-4.5, 4.5], [z0, z1] = kit.bounds?.z || [-3.5, 7];
  for (let r = 0.25; r <= 2.5; r += 0.25) for (let a = 0; a < 16; a++) {
    const ang = Math.PI / 2 + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * (Math.PI / 8);
    const p = [position[0] + Math.cos(ang) * r * 0.0 + Math.sin(ang - Math.PI / 2) * r, 0, position[2] + Math.cos(ang - Math.PI / 2) * r];
    if (p[0] > x0 + 0.4 && p[0] < x1 - 0.4 && p[2] > z0 + 0.3 && p[2] < z1 - 0.5 && !blocked(p)) return [Math.round(p[0] * 100) / 100, 0, Math.round(p[2] * 100) / 100];
  }
  return position;
}

function buildScene(planInput, timing, audioDuration, log = () => {}) {
  const clock = wordClock(timing, audioDuration);
  const plan = sanitizePlan(planInput, clock.words.length || 1, log);
  const { worlds, objects } = buildWorlds(plan);
  const cast = { ...Object.fromEntries(Object.entries(EXTRAS).map(([id, c]) => [id, castSpec({ id, ...c, body: Object.keys(COLOURS)[0] })])), ...Object.fromEntries(plan.cast.map(c => [c.id, castSpec(c)])) };
  for (const [id, c] of Object.entries(EXTRAS)) cast[id] = { ...cast[id], outfit: c.body };
  const report = [];
  const shots = plan.shots.map((s, index) => {
    const start = index === 0 ? 0 : clock.at(s.from);
    const end = index + 1 < plan.shots.length ? clock.at(plan.shots[index + 1].from) : clock.end;
    const duration = Math.max(0.5, end - start);
    const local = w => clamp(clock.at(w) - start, 0, duration);
    const world = worlds[s.place];
    const kit = KITS[world.kit];
    const placeObjects = Object.fromEntries(Object.entries(objects).filter(([k]) => k.startsWith(`${s.place}/`)).map(([k, o]) => [o.id, o]));
    // Characters on their marks; two on one mark stand side by side.
    const taken = new Map();
    const free = Object.keys(kit.marks).filter(m => !s.who.some(w => w.mark === m));
    const characters = s.who.map((w, n) => {
      const markId = w.mark || free.shift() || Object.keys(kit.marks)[n % Object.keys(kit.marks).length];
      const [mx, mz, mf] = kit.marks[markId];
      const count = taken.get(markId) || 0; taken.set(markId, count + 1);
      const position = [mx + count * 0.95, 0, mz + count * 0.15];
      if (w.act !== 'sit') { const clear = clearOfProps(position, world, kit); position[0] = clear[0]; position[2] = clear[2]; }
      const ch = { id: w.id, cast: w.id, position, facing: clamp(finite(mf), -1, 1), pose: w.act, expression: 'neutral', expressions: [], poses: [], moves: [], speaks: [] };
      return ch;
    });
    // Face each other when two share the shot and the mark gives no facing.
    if (characters.length >= 2) for (const ch of characters) {
      const other = characters.find(o => o !== ch);
      if (Math.abs(ch.facing) < 0.05) ch.facing = clamp(Math.sign(other.position[0] - ch.position[0]), -1, 1) * 0.8;
    }
    const byId = Object.fromEntries(characters.map(c => [c.id, c]));
    for (const f of s.faces) byId[f.who].expressions.push({ at: local(f.at), value: f.face });
    for (const a of s.acts) {
      const ch = byId[a.who], at = local(a.at);
      const travel = /^(walk|run)-to:(.+)$/.exec(a.act);
      if (travel) {
        const [mx, mz] = kit.marks[travel[2]];
        const fromPos = ch.moves.length ? ch.moves[ch.moves.length - 1].to : ch.position;
        const dist = Math.hypot(mx - fromPos[0], mz - fromPos[2]);
        ch.moves.push({ at, to: [mx, 0, mz], over: Math.max(0.4, dist / (travel[1] === 'run' ? 3.2 : 1.4)) });
      } else ch.poses.push({ at, value: ACTS[a.act] });
    }
    for (const l of s.lines) byId[l.who].speaks.push({ at: local(l.from), end: clamp(clock.stop(l.to) - start, 0, duration) });
    // Word starts inside speaking windows drive the mouth.
    const wordStarts = clock.words.map(w => w.start - start).filter(t => t >= 0 && t <= duration);
    for (const ch of characters) if (ch.speaks.length) ch.syllables = wordStarts.filter(t => ch.speaks.some(sp => t >= sp.at - 0.02 && t <= sp.end)).map(t => Math.round(t * 1000) / 1000);
    // Automatic acting: gestures land on key words, about 4 frames before the word (measured in the references), and
    // never override a gesture the plan asked for. Speakers gesture on their own words; when nobody speaks, the
    // shot's main character reacts to the narration's questions, exclamations and numbers.
    {
      const focusId = (s.framings.find(fr => !fr.on.startsWith('object:') && fr.on !== 'place')?.on || '').split('+')[0] || characters[0]?.id;
      for (const ch of characters) {
        if (ch.pose === 'sit' || ch.pose === ACTS.sit) continue;
        const base = ch.pose, planned = ch.poses.map(p => p.at); let last = -9;
        for (const w of clock.words) {
          const t = w.start - start; if (t < 0.2 || t > duration - 0.4) continue;
          const speaking = ch.speaks.some(sp => t >= sp.at - 0.02 && t <= sp.end);
          const narrating = !characters.some(o => o.speaks.some(sp => t >= sp.at - 0.02 && t <= sp.end));
          if (!speaking && !(narrating && ch.id === focusId)) continue;
          if (t - last < (speaking ? 1.6 : 2.4) || planned.some(a => Math.abs(a - t) < 1.4) || ch.moves.some(m => t >= m.at - 0.2 && t <= m.at + m.over + 0.2)) continue;
          const txt = String(w.text);
          const g = /\?$/.test(txt) ? ACTS.shrug : /!$/.test(txt) ? ACTS['hands-up'] : /\d/.test(txt) ? ACTS.point : speaking && txt.replace(/[^a-z]/gi, '').length >= 7 ? (characters.length > 1 ? ACTS.point : ACTS.shrug) : null;
          if (!g) continue;
          const at = Math.max(0, t - 0.13);
          ch.poses.push({ at: Math.round(at * 1000) / 1000, value: g }, { at: Math.round(Math.min(duration - 0.05, at + 1.15) * 1000) / 1000, value: base });
          last = t;
        }
        ch.poses.sort((a, b) => a.at - b.at);
      }
    }

    const positionAt = (id, t) => {
      const ch = byId[id]; if (!ch) return null;
      return characterAt(ch, t);
    };
    const staticBoxes = propBoxes(world);
    const ctx = {
      world, objects: placeObjects, positionAt,
      obstacles: t => [...staticBoxes, ...characters.map(c => { const p = positionAt(c.id, t); return characterBox(c.id, p.pos, p.sitting); })],
    };
    const cameraDecisions = [];
    const camera = compileCamera(s.framings, ctx, local, duration, cameraDecisions);
    // Events: story objects react on their words.
    const propAnims = [], fx = [];
    for (const e of s.events) {
      const at = local(e.at), o = placeObjects[e.object];
      const p = o.position, top = [p[0], p[1] + OBJECTS[o.type].size[1], p[2]];
      if (e.do === 'ring' || e.do === 'shake') {
        for (let i = 0; i < 6; i++) propAnims.push({ id: o.id, at: at + i * 0.07, over: 0.07, rotation: [0, 0, i === 5 ? 0 : (i % 2 ? -1 : 1) * 0.28 * (1 - i / 6)] });
        if (e.do === 'ring') fx.push({ type: 'sparkle', at, position: top });
      } else if (e.do === 'slam') { fx.push({ type: 'shake', at, intensity: 1.2 }); fx.push({ type: 'dust', at, position: [p[0], p[1], p[2]] }); }
      else if (e.do === 'glow') fx.push({ type: 'glow', at, position: top, duration: 1.4 });
      else if (e.do === 'sparkle') fx.push({ type: 'sparkle', at, position: top });
      else if (e.do === 'fall') propAnims.push({ id: o.id, at, over: 0.35, rotation: [-1.45, 0, 0] });
      else if (e.do === 'spin') propAnims.push({ id: o.id, at, over: 0.6, rotation: [0, Math.PI * 2, 0] });
      else if (e.do === 'open') propAnims.push({ id: o.id, at, over: 0.4, rotation: [0, 1.3, 0] });
      else if (e.do === 'appear') {
        o.appears = true;
        propAnims.push({ id: o.id, at, over: 0.12, scale: [1.15, 1.15, 1.15] }, { id: o.id, at: at + 0.12, over: 0.1, scale: [1, 1, 1] });
      }
    }
    const focus = s.framings.find(f => !f.on.startsWith('object:') && f.on !== 'place')?.on.split('+')[0] || characters[0]?.id;
    const sentences = clock.words.length ? [{ text: clock.words.slice(s.from, s.to).map(w => w.text).join(' '), start, end }] : [];
    return {
      id: `shot-${index + 1}`, duration: Math.round(duration * 1000) / 1000, title: clock.words.slice(s.from, Math.min(s.to, s.from + 8)).map(w => w.text).join(' '), sentences,
      flat: { world: s.place, mood: LIGHTS[plan.places.find(p => p.id === s.place).light], transition: 'cut', focus, camera, cameraDecisions, characters, fx: [...ambientFx(world.kit), ...fx], propAnims, crowds: ambientLife(world.kit, characters, duration) },
    };
  });
  // Punchlines: zoom + vine boom on the word, at most 10, at least 2.5 s apart.
  let lastPunch = -9, punches = 0;
  for (const w of plan.punches || []) {
    const t = clock.at(w);
    if (t - lastPunch < 2.5 || punches >= 10) continue;
    let offset = 0;
    for (const sh of shots) { if (t < offset + sh.duration || sh === shots[shots.length - 1]) { sh.flat.fx.push({ type: 'punch', at: Math.round(Math.max(0, t - offset) * 1000) / 1000 }); break; } offset += sh.duration; }
    lastPunch = t; punches++;
  }
  // An object that appears is hidden from the first shot in its place until its word.
  for (const [key, o] of Object.entries(objects)) {
    if (!o.appears) continue;
    const place = key.split('/')[0];
    const first = shots.find(sh => sh.flat.world === place);
    first?.flat.propAnims.unshift({ id: o.id, at: 0, over: 0.01, scale: [0.001, 0.001, 0.001] });
  }
  const scene = { kit: 'flat', look: 'roblox', style: 'roblox', processVersion: 2, format: 'vertical', worlds, cast, shots, plan, captions: captionsFrom(clock.words) };
  scene.report = [...report, ...checkScene(scene)];
  for (const r of scene.report) log(`Check: shot ${r.shot}: ${r.issue}\n`);
  return scene;
}

// Captions: 1-3 words at a time, broken at punctuation, following the voice.
function captionsFrom(words) {
  const out = [];
  let group = [];
  const flush = () => { if (group.length) out.push({ text: group.map(w => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: group[0].start, end: group[group.length - 1].end }); group = []; };
  for (const w of words) {
    group.push(w);
    const long = group.map(x => x.text).join(' ').length;
    if (/[.!?,;:]$/.test(w.text) || group.length >= 3 || long > 14) flush();
  }
  flush();
  for (let i = 0; i + 1 < out.length; i++) out[i].end = Math.max(out[i].end, Math.min(out[i + 1].start, out[i].end + 0.25));
  return out;
}

// ---------- Local frame check (no AI) ----------
// Sample the actual playback path, including moving actors. Geometry checks are not an artistic verdict.
function checkScene(scene) {
  const issues = [];
  scene.shots.forEach((shot, i) => {
    const keys = shot.flat.camera || [];
    const chars = shot.flat.characters || [];
    const world = scene.worlds?.[shot.flat.world] || {};
    const staticBoxes = propBoxes(world);
    const ctx = { world, objects: Object.fromEntries((world.props || []).filter(p => p.story).map(p => [p.id, p])),
      positionAt: (id, t) => { const ch = chars.find(c => c.id === id); return ch ? characterAt(ch, t) : null; },
      obstacles: t => [...staticBoxes, ...chars.map(c => { const p = characterAt(c, t); return characterBox(c.id, p.pos, p.sitting); })] };
    const seen = new Set();
    const note = (kind, t, issue) => { if (!seen.has(kind)) { seen.add(kind); issues.push({ shot: i + 1, time: Math.round(t * 1000) / 1000, issue }); } };
    const times = new Set([0, Math.max(0, shot.duration - 0.001)]);
    for (let t = 0; t < shot.duration; t += 0.1) times.add(t);
    keys.forEach((k, n) => {
      const at = k.at || 0, over = k.over || 0;
      for (const part of [0, 0.25, 0.5, 0.75, 1]) times.add(Math.min(shot.duration, at + over * part));
      if (n && at < (keys[n - 1].at || 0) + (keys[n - 1].over || 0) - 0.001) note('overlap', at, 'Camera moves overlap; rebuild the camera locally.');
      if (n && !k.cut && over > 0 && over + 0.001 < moveSeconds(keys[n - 1], k)) note('speed', at, 'Camera travel is too fast for this framing change.');
    });
    for (const t of [...times].sort((a, b) => a - b)) {
      const pose = cameraAt(keys, t), active = keys.filter(k => (k.at || 0) <= t).pop();
      if (!inWorld(pose, world)) note('bounds', t, 'Camera leaves the set bounds.');
      const collision = ctx.obstacles(t).find(o => inside(pose.position, o, 0.04));
      if (collision) note(`collision:${collision.id}`, t, `Camera passes through ${collision.id}.`);
      if (!active) continue;
      // During reframing, check travel. Check composition at arrival and throughout the hold/motivated push.
      if (!active.motion && !active.cut && t < (active.at || 0) + (active.over || 0) - 0.001) continue;
      const s = subjectFor(active.on || 'place', ctx, t);
      if (!s) continue;
      if (!subjectClear(pose, active.on, ctx, t)) note(`clear:${active.on}`, t, `${active.on} is blocked or outside the readable frame.`);
      for (const spot of s.spots || []) {
        const p = project(pose, [spot.pos[0], spot.headY, spot.pos[2]]);
        const ry = BODY.headR / Math.max(0.01, p.z * tanHalf(pose.fov || FOV)), rx = ry / ASPECT;
        if (Math.abs(p.x) + rx > 0.96 || p.y + ry > 0.9) note(`crop:${active.on}`, t, `${active.on}'s head is cropped or too near the edge.`);
        if (p.y + ry > 0.5 && p.y - ry < 0.86) note(`caption:${active.on}`, t, `${active.on}'s face overlaps the caption band at the top.`);
        if (ry < 0.10 && active.move !== 'establish') note(`size:${active.on}`, t, `${active.on}'s face is too small to read.`);
      }
    }
  });
  return issues;
}

function reviewTimes(scene) {
  const times = new Set(); let offset = 0;
  for (const shot of scene.shots) {
    const addTime = t => times.add(Math.round((offset + clamp(t, 0, Math.max(0, shot.duration - 0.01))) * 1000) / 1000);
    addTime(0); addTime(shot.duration - 0.05);
    for (const k of shot.flat.camera || []) { addTime(k.at || 0); if (k.over) addTime((k.at || 0) + k.over / 2); addTime((k.at || 0) + (k.over || 0) + 0.1); }
    for (const c of shot.flat.characters || []) for (const e of c.expressions || []) addTime(e.at + 0.1);
    offset += shot.duration;
  }
  return [...times].sort((a, b) => a - b);
}

module.exports = { KITS, LIGHTS, MOVES, FACES, ACTS, COLOURS, HATS, ACCESSORIES, HAIR, EVENTS, OBJECTS, PROP_BOX, BODY, CAMERA_LIMITS, cameraAt, characterAt, reviewTimes, menuText, scriptPrompt, planPrompt, fixPrompt, sanitizePlan, buildScene, solveFraming, project, segmentHits, captionsFrom, checkScene, loadStyle };
