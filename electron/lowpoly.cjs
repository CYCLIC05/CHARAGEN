// Low poly shorts: this style's OWN scene pipeline (see docs/styles/low-poly.md).
// One AI call turns the narration into diagram beats: a peg board with dropping balls, bars, counters, price tags,
// percentage arrows, coins, dice, labels and low-poly people, optionally in a split screen. Code times every item
// to its word, frames the camera and checks the plan. Renderer: src/lowpoly/engine.ts.
const fs = require('node:fs');
const path = require('node:path');

const STYLE_DIR = path.join(__dirname, '..', 'styles', 'low-poly');
const loadStyle = () => fs.readFileSync(path.join(STYLE_DIR, 'STYLE.md'), 'utf8');

const ITEMS = ['board', 'bars', 'counter', 'tag', 'arrows', 'person', 'coins', 'dice', 'label', 'marquee'];
const SLOTS = ['center', 'left', 'right', 'top', 'bottom'];
const CAMERAS = ['push', 'pull', 'orbit', 'rise', 'hold'];
const POSES = ['stand', 'typing', 'cash', 'cheer', 'slump', 'shrug', 'point', 'laugh'];
const COLOURS = { white: '#f4f4f0', black: '#1d1d26', red: '#e0453a', blue: '#3a6fd8', green: '#2fbf4a', yellow: '#f2c84b', grey: '#8a8d96', purple: '#7b4fa8', orange: '#f28c3b' };
const SKINS = { light: '#f0c9a8', tan: '#d9a27a', brown: '#a8714a', dark: '#6b4428' };

const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (v, list, d) => (list.includes(v) ? v : d);
const str = (v, n) => String(v ?? '').slice(0, n);

function menuText() {
  return [
    `items: board(rows 6-14, balls 1-40, bins: labels), bars(bars: [{label,value}] up to 5, suffix), counter(from,to,prefix,suffix,decimals), tag(text like "$100", with a BET button), arrows(left,right labels like "50%"), coins(count), dice(values), label(text), marquee(text in a light-bulb box), person(pose)`,
    `slots: ${SLOTS.join(', ')}. cameras: ${CAMERAS.join(', ')}. layouts: full, split (diagram on top, person below)`,
    `person poses: ${POSES.join(', ')}. shirt colours: ${Object.keys(COLOURS).join(', ')}. skins: ${Object.keys(SKINS).join(', ')}`,
  ].join('\n');
}

function scriptPrompt({ topic, direction, seconds = 60 }) {
  const words = clamp(Math.round(seconds * 2.6), 110, 190);
  return `${loadStyle()}\n\nWrite the voiceover for a low poly maths explainer short about: ${topic}.\nDirection from the owner: ${direction || 'none'}.\nAbout ${words} words. Follow section 1 exactly. Every number must be correct: show your working privately, and only state numbers you are sure of.\nReturn only the spoken words as plain text: no title, no headings, no notes.`;
}

function planPrompt({ direction, words }) {
  const numbered = words.map((w, i) => `${i}:${w.text}`).join(' ');
  return `${loadStyle()}\n\n# Your job
Return one scene plan JSON. One sentence = one shot: a clean 3D diagram on a teal background that SHOWS the sentence's idea or number. Items pop in on their words.

# Menus (use only these)
${menuText()}

# Scene plan format
{"shots":[{"from":0,"layout":"full","camera":"push","items":[
  {"at":0,"type":"board","slot":"center","rows":12,"balls":10},
  {"at":3,"type":"counter","slot":"top","from":0,"to":65000,"suffix":" paths"},
  {"at":5,"type":"bars","bars":[{"label":"0.2x","value":79},{"label":"1000x","value":0.003}],"suffix":"%"}],
  "person":{"pose":"typing","shirt":"white","skin":"tan"}}]}

# Rules
- Word indices refer to the numbered script. Shot 1 starts at 0; a shot ends at the next shot's from. Cover the whole narration. A new shot every sentence (about every 2-4 seconds).
- At most 3 items per shot, in different slots. The numbers on screen must match the narration exactly.
- Use layout "split" with a person when the line is about people doing something (streamers, gamblers, players); otherwise "full". A person in a full layout goes in slot left or right next to the diagram.
- Vary the camera: push for a reveal, pull to show the whole picture, orbit for a calm look, rise for a big number, hold rarely.
- Reuse the same board across shots when the story is about it, so the viewer keeps one picture in mind.

# Owner's direction
${direction || 'none'}

# Numbered script
${numbered}`;
}

function fixPrompt({ plan, request, words }) {
  return `${planPrompt({ direction: 'Keep everything that works.', words })}\n\n# Current plan\n${JSON.stringify(plan)}\n\n# Fix request from the owner\n${request}\n\nReturn the COMPLETE corrected scene plan JSON.`;
}

function cleanItem(it, at) {
  const type = pick(it?.type, ITEMS, 'label');
  const out = { at, type, slot: pick(it.slot, SLOTS, 'center') };
  if (type === 'board') Object.assign(out, { rows: clamp(Math.round(finite(it.rows, 12)), 6, 14), balls: clamp(Math.round(finite(it.balls, 8)), 1, 40), ...(Array.isArray(it.bins) ? { bins: it.bins.slice(0, 15).map(b => str(b, 6)) } : {}) });
  if (type === 'bars') Object.assign(out, { bars: (Array.isArray(it.bars) ? it.bars : []).slice(0, 5).map(b => ({ label: str(b.label, 10), value: Math.max(0, finite(b.value)) })), suffix: str(it.suffix ?? '%', 4) });
  if (type === 'counter') Object.assign(out, { from: finite(it.from), to: finite(it.to, 100), prefix: str(it.prefix, 3), suffix: str(it.suffix, 12), decimals: clamp(Math.round(finite(it.decimals)), 0, 3) });
  if (type === 'tag' || type === 'label' || type === 'marquee') out.text = str(it.text || (type === 'tag' ? '$10' : ''), 22).toUpperCase();
  if (type === 'arrows') Object.assign(out, { left: str(it.left ?? '50%', 6), right: str(it.right ?? '50%', 6) });
  if (type === 'coins') out.count = clamp(Math.round(finite(it.count, 10)), 1, 40);
  if (type === 'dice') out.values = (Array.isArray(it.values) ? it.values : [6]).slice(0, 4).map(v => clamp(Math.round(finite(v, 6)), 1, 6));
  if (type === 'person') Object.assign(out, personSpec(it));
  return out;
}
function personSpec(p) { return { pose: pick(p?.pose, POSES, 'stand'), shirt: COLOURS[p?.shirt] || COLOURS.white, skin: SKINS[p?.skin] || SKINS.tan }; }

function sanitizePlan(raw, wordCount, log = () => {}) {
  let shots = (Array.isArray(raw?.shots) ? raw.shots : []).map(s => ({ ...s, from: clamp(Math.round(finite(s.from)), 0, Math.max(0, wordCount - 1)) })).sort((a, b) => a.from - b.from);
  shots = shots.filter((s, i) => i === 0 || s.from > shots[i - 1].from);
  if (!shots.length) throw new Error('The scene plan has no shots.');
  shots[0].from = 0;
  return { shots: shots.map((s, n) => {
    const to = n + 1 < shots.length ? shots[n + 1].from : wordCount;
    const at = v => clamp(Math.round(finite(v, s.from)), s.from, Math.max(s.from, to - 1));
    const used = new Set(), items = [];
    for (const it of Array.isArray(s.items) ? s.items.slice(0, 4) : []) {
      const item = cleanItem(it, at(it.at));
      if (used.has(item.slot)) { const free = SLOTS.find(x => !used.has(x)); if (!free) continue; log(`Plan: shot ${n + 1} moved a ${item.type} to slot ${free}.\n`); item.slot = free; }
      used.add(item.slot); items.push(item);
    }
    const layout = s.layout === 'split' ? 'split' : 'full';
    return { from: s.from, to, layout, camera: pick(s.camera, CAMERAS, 'push'), items, ...(s.person ? { person: personSpec(s.person) } : {}) };
  }) };
}

function captionsFrom(words) {
  const out = []; let group = [];
  const flush = () => { if (group.length) out.push({ text: group.map(w => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: group[0].start, end: group[group.length - 1].end }); group = []; };
  for (const w of words) { group.push(w); if (/[.!?,;:]$/.test(w.text) || group.length >= 4 || group.map(x => x.text).join(' ').length > 20) flush(); }
  flush();
  for (let i = 0; i + 1 < out.length; i++) out[i].end = Math.max(out[i].end, Math.min(out[i + 1].start, out[i].end + 0.25));
  return out;
}

function buildScene(planInput, timing, audioDuration, log = () => {}) {
  const words = timing?.words || [];
  const end = audioDuration || (words.length ? words[words.length - 1].end + 0.4 : 0);
  const clockAt = i => (i >= words.length ? end : Math.max(0, words[i]?.start ?? 0));
  const plan = sanitizePlan(planInput, words.length || 1, log);
  const shots = plan.shots.map((s, i) => {
    const start = i === 0 ? 0 : clockAt(s.from), stop = i + 1 < plan.shots.length ? clockAt(plan.shots[i + 1].from) : end;
    const duration = Math.max(0.5, stop - start), local = w => Math.round(clamp(clockAt(w) - start, 0, duration - 0.05) * 1000) / 1000;
    const items = s.items.map(it => ({ ...it, at: local(it.at) }));
    const person = s.person ? { at: 0, type: 'person', ...s.person } : undefined;
    return { id: `shot-${i + 1}`, duration: Math.round(duration * 1000) / 1000, title: words.slice(s.from, Math.min(s.to, s.from + 8)).map(w => w.text).join(' '), lp: { layout: s.layout === 'split' && person ? 'split' : 'full', camera: s.camera, items, ...(person ? { person } : {}) } };
  });
  const scene = { kit: 'lowpoly', style: 'lowpoly', format: 'vertical', shots, plan: planInput, captions: captionsFrom(words) };
  scene.report = checkScene(scene);
  for (const r of scene.report) log(`Check: shot ${r.shot}: ${r.issue}\n`);
  return scene;
}

function checkScene(scene) {
  const issues = [];
  scene.shots.forEach((shot, i) => {
    const note = (time, issue) => issues.push({ shot: i + 1, time, issue });
    if (!shot.lp.items.length && !shot.lp.person) note(0, 'Empty shot: nothing on the teal background.');
    if (shot.lp.items.length > 3) note(0, 'More than 3 items: the picture will be crowded.');
    if (shot.lp.layout === 'split' && !shot.lp.items.length) note(0, 'Split screen with no diagram on top.');
    for (const it of shot.lp.items) if (it.type === 'bars' && !it.bars.length) note(it.at, 'A bar chart with no bars.');
  });
  return issues;
}

function reviewTimes(scene) {
  const times = new Set(); let offset = 0;
  for (const shot of scene.shots) {
    const add = t => times.add(Math.round((offset + clamp(t, 0, Math.max(0, shot.duration - 0.01))) * 1000) / 1000);
    add(shot.duration - 0.05); for (const it of shot.lp.items) add(it.at + 0.6);
    offset += shot.duration;
  }
  return [...times].sort((a, b) => a - b);
}

module.exports = { ITEMS, SLOTS, CAMERAS, POSES, menuText, scriptPrompt, planPrompt, fixPrompt, sanitizePlan, buildScene, captionsFrom, checkScene, reviewTimes, loadStyle };
