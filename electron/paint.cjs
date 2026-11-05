// MS Paint explainer: this style's OWN scene pipeline (see docs/styles/ms-paint.md).
// One AI call returns a plan of drawn scenes (background, props, stick people, comic text, real photos), each
// item popping in on a word. Code times it to the Whisper words, fetches the real photos from Wikimedia
// Commons (free, no key) and checks the layout. The renderer is src/paint/engine.ts (2D canvas, no three.js).
const fs = require('node:fs');
const path = require('node:path');

const STYLE_DIR = path.join(__dirname, '..', 'styles', 'ms-paint');
const loadStyle = () => fs.readFileSync(path.join(STYLE_DIR, 'STYLE.md'), 'utf8');

// ---------- Menus (must match src/paint/engine.ts) ----------
const BACKGROUNDS = ['white', 'sky-mountains', 'grass', 'desert', 'ocean', 'night', 'map', 'room', 'city', 'storm'];
const PROPS = ['cloud', 'rain-cloud', 'sun', 'earth', 'mountain', 'arrow', 'x-mark', 'check', 'question', 'exclaim', 'hourglass', 'house', 'tree', 'money', 'skull', 'heart', 'bomb', 'flag', 'boat', 'ship', 'car', 'sign', 'fingerprint', 'tent', 'rock'];
const TEXT_STYLES = ['callout', 'warning', 'number', 'title'];
const POSES = ['stand', 'point', 'shrug', 'hands-up', 'cheer', 'think', 'shiver', 'sit', 'lie'];
const FACES = ['neutral', 'happy', 'laughing', 'proud', 'excited', 'smug', 'sly', 'surprised', 'shocked', 'scared', 'terrified', 'panicked', 'nervous', 'worried', 'sad', 'crying', 'pleading', 'angry', 'furious', 'determined', 'cold', 'deadpan', 'dead'];
const HATS = ['none', 'beanie', 'cap', 'helmet', 'top-hat'];
const GEAR = ['backpack', 'goggles'];
const WEATHER = ['rain', 'snow'];
const COLOURS = { red: '#e02020', blue: '#2a4da0', sky: '#5aa9dd', green: '#3fae3f', yellow: '#ffd21a', orange: '#f28c28', purple: '#7b4fa8', pink: '#f07ab0', brown: '#8a5a3a', black: '#2a2a2a', grey: '#8a8d96', white: '#ffffff', teal: '#2a9d8f' };
const SKINS = { white: '#ffffff', light: '#f6d7b8', tan: '#e2b07e', brown: '#a8714a', dark: '#6b4428' };

const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (v, list, d) => (list.includes(v) ? v : d);
const slug = (v, d) => (String(v || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || d);

function menuText() {
  return [
    `backgrounds: ${BACKGROUNDS.join(', ')}`,
    `props: ${PROPS.join(', ')} (boat = small sailing boat, ship = big ocean liner or steamship; sign takes 1-3 words of text)`,
    `text styles: callout (yellow comic, names/dates/places), warning (red, danger words), number (big black number), title (black heading)`,
    `poses: ${POSES.join(', ')}. faces: ${FACES.join(', ')}`,
    `colours: ${Object.keys(COLOURS).join(', ')}. skins: ${Object.keys(SKINS).join(', ')}. hats: ${HATS.join(', ')}. gear: ${GEAR.join(', ')}`,
    `weather: ${WEATHER.join(', ')}`,
  ].join('\n');
}

function scriptPrompt({ topic, direction, seconds = 60 }) {
  const words = Math.round(seconds * 2.6);
  return `${loadStyle()}\n\nWrite the voiceover for a ${seconds}-second MS Paint explainer about: ${topic}.\nDirection from the owner: ${direction || 'none'}.\nAbout ${words} words. Follow the script rules above. Use only facts you are confident are true; keep names, dates and numbers accurate.\nReturn only the spoken words as plain text: no title, no headings, no notes, no stage directions.`;
}

function planPrompt({ direction, words, offset = 0, cast = [], total = 0 }) {
  const numbered = words.map((w, i) => `${i + offset}:${w.text}`).join(' ');
  const part = total > words.length ? `\n# This is one part of a longer video\nThis part covers words ${offset}-${offset + words.length - 1} of ${total}. Plan ONLY this part: the first scene starts at ${offset}.${cast.length ? ` The cast already exists; reuse these ids and looks exactly and add new people only if the narration introduces them: ${JSON.stringify(cast)}` : ''}\n` : '';
  return `${loadStyle()}\n\n# Your job
Return one scene plan JSON for this narration. Each scene is one drawn MS Paint picture; items pop in on their words.

# Menus (use only these)
${menuText()}

# Scene plan format
{"cast":[{"id":"short-id","name":"Name","shirt":"<colour>","pants":"<colour>","skin":"<skin>","hat":"<hat>","hatColor":"<colour>","hair":"none|short","gear":["<gear>"]}],
 "scenes":[{"from":${offset},"bg":"<background>","title":"SHORT CHAPTER TITLE","items":[
   {"at":0,"type":"char","who":"<cast id>","x":30,"y":88,"scale":1,"pose":"<pose>","face":"<face>","faces":[{"at":5,"face":"<face>"}],"poses":[{"at":7,"pose":"<pose>"}],"walkTo":60,"flip":false},
   {"at":2,"type":"prop","kind":"<prop>","x":70,"y":40,"scale":1,"color":"<colour>","text":"for sign only"},
   {"at":4,"type":"text","style":"<text style>","text":"MAY 1996","x":50,"y":20},
   {"at":6,"type":"photo","query":"Wikimedia Commons search words","caption":"1-4 WORDS","x":50,"y":50},
   {"at":0,"type":"weather","kind":"rain"}]}]}

# Rules
- Word indices refer to the numbered script below. Scene 1 starts at ${offset}; a scene ends at the next scene's from. Cover the whole narration. A new scene every 1-2 sentences (about every 4-8 seconds).
- x and y are percent of the frame (0-100). A character's x,y is where its FEET stand (y about 85-92 on ground backgrounds); a character is about 40% of the frame tall at scale 1. Props, text and photos are centred on x,y. Keep everything inside 8-92 and do not stack items on top of each other.
- Every scene shows the line literally and simply, like a funny hand-drawn diagram: a person reacting, an arrow, a red X, a big number, a warning word.
- Pop items in on the words they illustrate. Text is 1-4 words in capitals. Use callout for names, dates and places; warning for danger; number for big figures on a white background.
- Use a photo only for a REAL, well-known person, place, object or event the narration names, at most one per scene and about one scene in four. query is what to search on Wikimedia Commons (e.g. "Mount Everest north face"). Never a photo of a private person.
- Reuse the same 2-4 cast members; keep their colours fixed. Change faces on emotional words. walkTo is a target x for a walk across the frame.
- On a VERTICAL video, captions sit at y 34-42: keep that band clear of photos, text and props (characters below it are fine).
- Keep a title on every scene: the current chapter in 1-3 words, repeated until the topic changes.

# Owner's direction
${direction || 'none'}

${part}# Numbered script
${numbered}`;
}

// Long videos are planned in parts of about 380 words (one small AI call each), so a 15-minute video never depends
// on one huge answer. The cast from earlier parts is passed on, so people keep the same look all the way through.
const CHUNK_WORDS = 380;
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
  const parts = chunks(words), plan = { cast: [], scenes: [] };
  for (const [n, part] of parts.entries()) {
    if (parts.length > 1) log(`Planning part ${n + 1} of ${parts.length} (one AI call)\n`);
    const raw = extract(await ask(planPrompt({ direction, words: part.words, offset: part.offset, cast: plan.cast, total: words.length })));
    for (const c of Array.isArray(raw?.cast) ? raw.cast : []) if (!plan.cast.some(x => x.id === c.id)) plan.cast.push(c);
    const last = part.offset + part.words.length - 1, inPart = v => clamp(Math.round(finite(v, part.offset)), part.offset, last);
    const scenes = (Array.isArray(raw?.scenes) ? raw.scenes : []).map(sc => ({ ...sc, from: inPart(sc.from), items: (Array.isArray(sc.items) ? sc.items : []).map(it => ({ ...it, at: inPart(it.at), ...(Array.isArray(it.faces) ? { faces: it.faces.map(x => ({ ...x, at: inPart(x.at) })) } : {}), ...(Array.isArray(it.poses) ? { poses: it.poses.map(x => ({ ...x, at: inPart(x.at) })) } : {}) })) }));
    if (!scenes.some(sc => sc.from === part.offset)) scenes.unshift({ ...(plan.scenes[plan.scenes.length - 1] || { bg: 'white', items: [] }), from: part.offset, items: [] });
    plan.scenes.push(...scenes);
  }
  return plan;
}

function fixPrompt({ plan, request, words }) {
  return `${planPrompt({ direction: 'Keep everything that works.', words })}\n\n# Current plan\n${JSON.stringify(plan)}\n\n# Fix request from the owner\n${request}\n\nReturn the COMPLETE corrected scene plan JSON.`;
}

// ---------- Plan validation: unknown values fall back to safe defaults, never a crash ----------
// A photo frame is about 52% wide and 60% tall at scale 1 (16:9). Shrink it if needed, then move it inside the frame
// and below the chapter title.
function fitPhoto(b) {
  const scale = Math.min(b.scale, 1.15), w = 52 * scale, h = 60 * scale;
  return { scale, x: clamp(b.x, w / 2 + 3, 100 - w / 2 - 3), y: clamp(b.y, h / 2 + 9, 100 - h / 2 - 3) };
}
function sanitizePlan(raw, wordCount, log = () => {}) {
  const colour = (v, d) => COLOURS[v] || (/^#[0-9a-f]{6}$/i.test(String(v)) ? v : COLOURS[d]);
  const cast = (Array.isArray(raw?.cast) ? raw.cast : []).slice(0, 8).map((c, i) => ({
    id: slug(c.id, `p${i + 1}`), name: String(c.name || c.id || `Person ${i + 1}`).slice(0, 40),
    shirt: colour(c.shirt, ['red', 'blue', 'green', 'orange'][i % 4]), pants: colour(c.pants, 'blue'), skin: SKINS[c.skin] || SKINS.white,
    hat: pick(c.hat, HATS, 'none'), hatColor: colour(c.hatColor, 'red'), hair: c.hair === 'short' ? 'short' : 'none', gear: (Array.isArray(c.gear) ? c.gear : []).filter(g => GEAR.includes(g)),
  }));
  const castIds = new Set(cast.map(c => c.id));
  let scenes = (Array.isArray(raw?.scenes) ? raw.scenes : []).map(s => ({ ...s, from: clamp(Math.round(finite(s.from)), 0, Math.max(0, wordCount - 1)) }));
  scenes.sort((a, b) => a.from - b.from);
  scenes = scenes.filter((s, i) => i === 0 || s.from > scenes[i - 1].from);
  if (!scenes.length) throw new Error('The scene plan has no scenes.');
  scenes[0].from = 0;
  return {
    cast,
    scenes: scenes.map((s, n) => {
      const to = n + 1 < scenes.length ? scenes[n + 1].from : wordCount;
      const at = v => clamp(Math.round(finite(v, s.from)), s.from, Math.max(s.from, to - 1));
      const pos = (v, d) => clamp(finite(v, d), 4, 96);
      const items = [];
      for (const it of Array.isArray(s.items) ? s.items.slice(0, 14) : []) {
        const base = { at: at(it.at), x: pos(it.x, 50), y: pos(it.y, 60), scale: clamp(finite(it.scale, 1), 0.3, 2.5) };
        if (it.type === 'char') {
          const who = castIds.has(slug(it.who)) ? slug(it.who) : cast[0]?.id;
          if (!who) { log(`Plan: a character in scene ${n + 1} has no cast; skipped.\n`); continue; }
          items.push({ ...base, type: 'char', who, y: pos(it.y, 88), pose: pick(it.pose, POSES, 'stand'), face: pick(it.face, FACES, 'neutral'), flip: !!it.flip,
            faces: (Array.isArray(it.faces) ? it.faces : []).map(f => ({ at: at(f.at), value: pick(f.face || f.value, FACES, 'neutral') })),
            poses: (Array.isArray(it.poses) ? it.poses : []).map(p => ({ at: at(p.at), value: pick(p.pose || p.value, POSES, 'stand') })),
            ...(it.walkTo != null ? { walkTo: pos(it.walkTo, base.x) } : {}) });
        } else if (it.type === 'prop') items.push({ ...base, type: 'prop', kind: pick(it.kind, PROPS, 'question'), ...(it.color ? { color: colour(it.color, 'red') } : {}), ...(it.text ? { text: String(it.text).slice(0, 24) } : {}) });
        else if (it.type === 'text' && it.text) items.push({ ...base, type: 'text', style: pick(it.style, TEXT_STYLES, 'callout'), text: String(it.text).toUpperCase().slice(0, 40) });
        else if (it.type === 'photo' && (it.query || it.src)) items.push({ ...base, ...fitPhoto(base), type: 'photo', query: String(it.query || '').slice(0, 80), caption: String(it.caption || '').toUpperCase().slice(0, 30), ...(it.src ? { src: it.src } : {}) });
        else if (it.type === 'weather') items.push({ at: at(it.at), type: 'weather', kind: pick(it.kind, WEATHER, 'rain') });
      }
      // A photo must not hide a character's head: when they overlap, shrink the photo into the space above the heads.
      for (const ph of items.filter(i => i.type === 'photo')) for (const ch of items.filter(i => i.type === 'char')) {
        const pw = 52 * ph.scale, head = ch.y - 42 * ch.scale;
        if (Math.abs(ph.x - ch.x) < pw / 2 + 8 && ph.y + 30 * ph.scale > head - 2) { const room = Math.max(20, head - 2 - 9); ph.scale = Math.min(ph.scale, room / 60); ph.y = 9 + 30 * ph.scale; }
      }
      return { from: s.from, to, bg: pick(s.bg, BACKGROUNDS, 'white'), title: String(s.title || '').toUpperCase().slice(0, 32), items };
    }),
  };
}

function wordClock(timing, audioDuration) {
  const words = timing?.words || [];
  const end = audioDuration || (words.length ? words[words.length - 1].end + 0.4 : 0);
  return { words, end, at: i => (i >= words.length ? end : Math.max(0, words[i]?.start ?? 0)) };
}

// Captions: 1-4 words at a time, broken at punctuation.
function captionsFrom(words) {
  const out = []; let group = [];
  const flush = () => { if (group.length) out.push({ text: group.map(w => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: group[0].start, end: group[group.length - 1].end }); group = []; };
  for (const w of words) { group.push(w); if (/[.!?,;:]$/.test(w.text) || group.length >= 4 || group.map(x => x.text).join(' ').length > 18) flush(); }
  flush();
  for (let i = 0; i + 1 < out.length; i++) out[i].end = Math.max(out[i].end, Math.min(out[i + 1].start, out[i].end + 0.25));
  return out;
}

function buildScene(planInput, timing, audioDuration, log = () => {}, options = {}) {
  const clock = wordClock(timing, audioDuration);
  const plan = sanitizePlan(planInput, clock.words.length || 1, log);
  const shots = plan.scenes.map((s, index) => {
    const start = index === 0 ? 0 : clock.at(s.from);
    const end = index + 1 < plan.scenes.length ? clock.at(plan.scenes[index + 1].from) : clock.end;
    const duration = Math.max(0.5, end - start);
    const local = w => Math.round(clamp(clock.at(w) - start, 0, duration - 0.05) * 1000) / 1000;
    const items = s.items.map(it => ({ ...it, at: local(it.at), ...(it.faces ? { faces: it.faces.map(f => ({ at: Math.max(0, local(f.at) - local(it.at)), value: f.value })) } : {}), ...(it.poses ? { poses: it.poses.map(p => ({ at: Math.max(0, local(p.at) - local(it.at)), value: p.value })) } : {}) }));
    return { id: `shot-${index + 1}`, duration: Math.round(duration * 1000) / 1000, title: clock.words.slice(s.from, Math.min(s.to, s.from + 8)).map(w => w.text).join(' '), paint: { bg: s.bg, title: s.title, items } };
  });
  const cast = Object.fromEntries(plan.cast.map(c => [c.id, c]));
  const scene = { kit: 'paint', style: 'paint', format: options.format === 'vertical' ? 'vertical' : 'wide', cast, shots, plan: planInput, captions: captionsFrom(clock.words) };
  scene.report = checkScene(scene);
  for (const r of scene.report) log(`Check: shot ${r.shot}: ${r.issue}\n`);
  return scene;
}

// ---------- Real photos: Wikimedia Commons search, cached in the project folder ----------
async function fetchCommons(query, size = 960) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=${size}`;
  const headers = { 'User-Agent': 'CreatorizeDesktop/1.0 (local video tool)' };
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Wikimedia search failed (${res.status})`);
  const pages = Object.values((await res.json())?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info?.thumburl || !/jpeg|png/.test(info.mime || '')) continue;
    const img = await fetch(info.thumburl, { headers });
    if (!img.ok) continue;
    const meta = info.extmetadata || {};
    const strip = v => String(v?.value || '').replace(/<[^>]+>/g, '').trim();
    return { bytes: Buffer.from(await img.arrayBuffer()), mime: info.mime, credit: { file: p.title, page: info.descriptionurl, artist: strip(meta.Artist), licence: strip(meta.LicenseShortName) } };
  }
  return null;
}

async function resolveAssets(scene, dir, log = () => {}) {
  const folder = path.join(dir, 'paint-photos'); fs.mkdirSync(folder, { recursive: true });
  const credits = [];
  for (const shot of scene.shots) for (const item of shot.paint.items) {
    if (item.type !== 'photo' || item.src || !item.query) continue;
    const name = slug(item.query, 'photo').slice(0, 40), cached = ['jpg', 'png'].map(e => path.join(folder, `${name}.${e}`)).find(f => fs.existsSync(f));
    try {
      let file = cached;
      if (!file) {
        log(`Finding a photo: ${item.query}\n`);
        const found = await fetchCommons(item.query);
        if (!found) { log(`No free photo found for "${item.query}"; the frame stays empty.\n`); continue; }
        file = path.join(folder, `${name}.${found.mime.includes('png') ? 'png' : 'jpg'}`);
        fs.writeFileSync(file, found.bytes); fs.writeFileSync(`${file}.json`, JSON.stringify(found.credit, null, 2));
      }
      item.src = `data:image/${file.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(file).toString('base64')}`;
      try { credits.push(JSON.parse(fs.readFileSync(`${file}.json`, 'utf8'))); } catch { /* no credit file */ }
    } catch (error) { log(`Photo "${item.query}" failed: ${error.message}\n`); }
  }
  if (credits.length) fs.writeFileSync(path.join(dir, 'photo-credits.json'), JSON.stringify(credits, null, 2));
  return scene;
}

// ---------- Local layout check (no AI) ----------
const FOOTPRINT = { char: [16, 42], prop: [14, 20], text: [30, 9], photo: [52, 60] };
function checkScene(scene) {
  const issues = [];
  const wide = scene.format !== 'vertical';
  scene.shots.forEach((shot, i) => {
    const note = (time, issue) => issues.push({ shot: i + 1, time, issue });
    const boxes = shot.paint.items.filter(it => FOOTPRINT[it.type]).map(it => {
      let [w, h] = FOOTPRINT[it.type]; w *= it.scale || 1; h *= it.scale || 1;
      if (!wide) { w *= 1.78; h /= 1.78; }
      if (it.type === 'text') w = Math.min(90, (it.text || '').length * 3.4 * (it.scale || 1) * (wide ? 1 : 1.78));
      const y0 = it.type === 'char' ? it.y - h : it.y - h / 2;
      return { it, x0: it.x - w / 2, x1: it.x + w / 2, y0, y1: y0 + h };
    });
    for (const b of boxes) {
      if (!wide && b.it.type !== 'char' && b.y0 < 42 && b.y1 > 34) note(b.it.at, `${b.it.type} ${b.it.kind || b.it.text || ''} sits under the captions (y 34-42).`);
      if (b.x0 < -2 || b.x1 > 102 || b.y0 < -2 || b.y1 > 102) note(b.it.at, `${b.it.type} ${b.it.kind || b.it.who || b.it.text || ''} runs off the frame.`);
      if (b.it.type === 'char' && b.y0 < 8 && shot.paint.title) note(b.it.at, `${b.it.who}'s head is under the chapter title.`);
    }
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
      const A = boxes[a], B = boxes[b];
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      if (ox <= 0 || oy <= 0) continue;
      const overlap = (ox * oy) / Math.min((A.x1 - A.x0) * (A.y1 - A.y0), (B.x1 - B.x0) * (B.y1 - B.y0));
      if (overlap > 0.45 && !(A.it.type === 'text' || B.it.type === 'text')) note(Math.max(A.it.at, B.it.at), `${A.it.type} and ${B.it.type} overlap heavily.`);
    }
    if (!shot.paint.items.length) note(0, 'Empty scene: nothing but the background.');
  });
  return issues;
}

function reviewTimes(scene) {
  const times = new Set(); let offset = 0;
  for (const shot of scene.shots) {
    const add = t => times.add(Math.round((offset + clamp(t, 0, Math.max(0, shot.duration - 0.01))) * 1000) / 1000);
    add(shot.duration - 0.05);
    for (const it of shot.paint.items) add(it.at + 0.3);
    offset += shot.duration;
  }
  return [...times].sort((a, b) => a - b);
}

module.exports = { chunks, planChunks, BACKGROUNDS, PROPS, TEXT_STYLES, POSES, FACES, HATS, GEAR, COLOURS, SKINS, menuText, scriptPrompt, planPrompt, fixPrompt, sanitizePlan, buildScene, captionsFrom, resolveAssets, fetchCommons, checkScene, reviewTimes, loadStyle };
