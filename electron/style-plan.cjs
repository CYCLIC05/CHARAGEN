// Pure planning helpers for the face-kit and vox-collage styles (no Electron). Tested in style-plan.test.cjs.
// A story file (stories/*.json) describes the script, cast and shots; times are written as references to the
// narration ({sentence, word, offset} or {t}) and resolved here against Whisper word timings.
const fs = require('node:fs');

// Number tokens ("1", "100", "1956") become words so they align with the written script.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function numWords(n) {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [TENS[Math.floor(n / 10)], ...(n % 10 ? [ONES[n % 10]] : [])];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? numWords(n % 100) : [])];
  if (n >= 1100 && n < 2100 && n % 100 && n % 1000 >= 100) return [...numWords(Math.floor(n / 100)), ...numWords(n % 100)]; // years: nineteen fifty six
  if (n < 1e6) return [...numWords(Math.floor(n / 1000)), 'thousand', ...(n % 1000 ? numWords(n % 1000) : [])];
  return [String(n)];
}
function norm(text) {
  return text.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9.,]+|-/).flatMap(t => { const d = t.replace(/[.,]+$/, '').replace(/,/g, ''); if (/^\d+$/.test(d)) return numWords(Number(d)); return d.replace(/[^a-z]/g, '') ? [d.replace(/[^a-z]/g, '')] : []; });
}
// Align Whisper words to the script (edit-distance alignment over normalized tokens) and group them by sentence.
// Without a script, split on end punctuation.
function sentenceSpans(words, sentences) {
  if (!sentences) {
    const spans = []; let cur = [];
    for (const w of words) { cur.push(w); if (/[.?!]["')\]]?$/.test(w.text)) { spans.push(cur); cur = []; } }
    if (cur.length) spans.push(cur);
    return spans.map(s => ({ start: s[0].start, end: s[s.length - 1].end, words: s }));
  }
  const scriptWords = []; sentences.forEach((s, si) => s.split(/\s+/).filter(Boolean).forEach(text => scriptWords.push({ text, si })));
  const A = []; scriptWords.forEach((w, swi) => norm(w.text).forEach(tok => A.push({ tok, si: w.si, swi })));
  const B = []; words.forEach((w, wi) => { const toks = norm(w.text); (toks.length ? toks : ['']).forEach(tok => B.push({ tok, wi })); });
  const n = A.length, m = B.length, D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + (A[i - 1].tok === B[j - 1].tok ? 0 : 1), D[i - 1][j] + 1, D[i][j - 1] + 1);
  const owner = new Array(words.length).fill(-1), ownerWord = new Array(words.length).fill(-1); let i = n, j = m;
  while (i > 0 && j > 0) {
    if (D[i][j] === D[i - 1][j - 1] + (A[i - 1].tok === B[j - 1].tok ? 0 : 1)) { const wi = B[j - 1].wi; owner[wi] = A[i - 1].si; ownerWord[wi] = A[i - 1].swi; i--; j--; }
    else if (D[i][j] === D[i - 1][j] + 1) i--; else { j--; }
  }
  for (let k = 0; k < owner.length; k++) if (owner[k] < 0) owner[k] = k ? owner[k - 1] : 0; // unmatched words join the previous sentence
  for (let k = 1; k < owner.length; k++) if (owner[k] < owner[k - 1]) owner[k] = owner[k - 1];
  // Captions show the script's own words ("Otto", "flour"), not what Whisper heard ("auto", "flower"); Whisper only times them.
  // Consecutive Whisper words that map to one script word are merged into it.
  const shown = [];
  words.forEach((w, k) => {
    const sw = ownerWord[k], prev = shown[shown.length - 1];
    if (sw >= 0 && prev && prev.swi === sw) { prev.end = w.end; return; }
    shown.push({ ...w, text: sw >= 0 ? scriptWords[sw].text : w.text, swi: sw, si: owner[k] });
  });
  shown.forEach(w => delete w.swi);
  return sentences.map((_, si) => {
    const ws = shown.filter(w => w.si === si).map(({ si: _s, ...w }) => w);
    if (ws.length) return { start: ws[0].start, end: ws[ws.length - 1].end, words: ws };
    const prev = shown.filter(w => w.si < si).pop(); const t = prev ? prev.end : 0; return { start: t, end: t, words: [] };
  });
}

// {t} | {sentence, word?, offset?} | {sentenceEnd} | number  ->  seconds
function resolveAt(ref, spans) {
  if (typeof ref === 'number') return ref;
  if (!ref || typeof ref !== 'object') throw new Error(`Bad time reference: ${JSON.stringify(ref)}`);
  const off = ref.offset || 0;
  if (ref.t != null) return ref.t + off;
  if (ref.sentenceEnd != null) return spans[ref.sentenceEnd].end + off;
  const s = spans[ref.sentence]; if (!s) throw new Error(`No sentence ${ref.sentence}`);
  if (ref.word) { const re = new RegExp(ref.word, 'i'), w = s.words.find(x => re.test(x.text)); if (!w) throw new Error(`Word /${ref.word}/ not in sentence ${ref.sentence}`); return w.start + off; }
  return s.start + off;
}
const isRef = v => v && typeof v === 'object' && !Array.isArray(v) && (v.t != null || v.sentence != null || v.sentenceEnd != null);
// Deep-copy a spec resolving every time reference under the keys at/until/wash.
function resolveTimes(node, spans) {
  if (Array.isArray(node)) return node.map(n => resolveTimes(n, spans));
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = ['at', 'until', 'wash'].includes(k) && (isRef(v) || typeof v === 'number') ? +resolveAt(v, spans).toFixed(4) : resolveTimes(v, spans);
  return out;
}
// Ordered units (beats or clips) each with start/end; the first starts at 0 and the last ends at duration.
function sequence(units, duration) {
  const list = units.map(u => ({ ...u })).sort((a, b) => a.at - b.at);
  list.forEach((u, i) => { u.start = i ? Math.max(0, u.at) : 0; u.end = i < list.length - 1 ? Math.max(0, list[i + 1].at) : duration; delete u.at; });
  return list.filter(u => u.end - u.start > 1e-3);
}

function faceKitPlan(spec, spans, words, duration) {
  const s = resolveTimes(spec, spans), beats = sequence(s.beats, duration), last = {};
  for (const b of beats) { b.poses = b.poses || {}; for (const c of s.cast) { if (b.poses[c.id]) last[c.id] = b.poses[c.id]; else if (last[c.id]) b.poses[c.id] = last[c.id]; } }
  const speakerAt = t => { const b = beats.find(x => t >= x.start && t < x.end); return b?.speaker || null; };
  const out = words.map(w => ({ ...w, speaker: speakerAt(w.start + 0.01) }));
  for (const o of s.speak || []) { const from = o.at, to = o.until ?? duration; out.forEach(w => { if (w.start >= from - 1e-3 && w.start < to) w.speaker = o.who; }); }
  const sfx = [];
  beats.forEach((b, i) => { if (['whip', 'reframe'].includes(b.cam.style) && i) sfx.push({ t: b.start, type: 'whoosh', gain: b.cam.style === 'whip' ? 1 : 0.5 }); if (i) sfx.push({ t: b.start + 0.03, type: 'pop', gain: 0.3 }); if (b.spotlight) sfx.push({ t: b.start, type: 'thud', gain: 0.5 }); });
  for (const e of s.sfx || []) sfx.push({ t: e.at, type: e.type, gain: e.gain });
  return { fps: 30, cast: s.cast, beats, words: out, dough: (s.dough || []).map(d => ({ t: d.at, v: d.v })), loaves: s.loaves || [], sfx: sfx.sort((a, b) => a.t - b.t) };
}

function voxPlan(spec, spans, words, duration) {
  const s = resolveTimes(spec, spans), clips = sequence(s.clips, duration);
  for (const c of clips) if (c.cam.hits) c.cam.hits = c.cam.hits.map(h => [Math.max(0, h.at - c.start), h.to]);
  const sfx = [{ t: 0, type: 'hum', dur: duration }];
  clips.forEach(c => {
    c.elements.forEach(e => sfx.push({ t: e.at, type: e.type === 'stamp' ? 'stamp' : 'pop', gain: 0.5 }));
    c.elements.filter(e => e.type === 'stat').forEach(e => { for (let k = 0; k < 10; k++) sfx.push({ t: e.at + 0.1 + k * 0.07, type: 'tick', gain: 0.4 }); });
    if (c.cam.hits) c.cam.hits.forEach(([at]) => sfx.push({ t: c.start + at, type: 'whoosh' }));
    if (c.wash != null) sfx.push({ t: c.wash - 0.7, type: 'riser' }, { t: c.wash, type: 'thud' });
  });
  for (const e of s.sfx || []) sfx.push({ t: e.at, type: e.type, gain: e.gain });
  return { fps: 30, clips, words, sfx: sfx.sort((a, b) => a.t - b.t) };
}

// Tiny local sound-effect synthesizer -> 48 kHz mono 16-bit WAV buffer.
function synthSfx(events, duration) {
  const SR = 48000, N = Math.ceil((duration + 1) * SR), buf = new Float32Array(N); let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 * 2 - 1;
  const add = (t0, len, f) => { const a = Math.floor(t0 * SR); for (let i = 0; i < len * SR && a + i < N; i++) if (a + i >= 0) buf[a + i] += f(i / SR); };
  for (const e of events) {
    const g = e.gain ?? 1;
    if (e.type === 'whoosh') { let lp = 0; add(e.t - 0.12, 0.4, s => { const env = Math.sin(Math.PI * Math.min(1, s / 0.4)) ** 2, k = 0.05 + 0.4 * Math.sin(Math.PI * s / 0.4); lp += k * (rnd() - lp); return lp * env * 0.55 * g; }); }
    if (e.type === 'pop') add(e.t, 0.07, s => Math.sin(2 * Math.PI * (700 - 4000 * s) * s) * Math.exp(-s * 60) * 0.35 * g);
    if (e.type === 'tick') add(e.t, 0.02, s => (rnd() * 0.5 + Math.sin(2 * Math.PI * 2400 * s)) * Math.exp(-s * 300) * 0.25 * g);
    if (e.type === 'thud') add(e.t, 0.5, s => Math.sin(2 * Math.PI * (70 - 30 * s) * s) * Math.exp(-s * 7) * 0.7 * g);
    if (e.type === 'stamp') { add(e.t, 0.35, s => Math.sin(2 * Math.PI * (90 - 40 * s) * s) * Math.exp(-s * 12) * 0.7 * g); add(e.t, 0.08, () => rnd() * 0.4 * g); }
    if (e.type === 'riser') { let lp = 0; add(e.t, 0.7, s => { lp += (0.02 + s * 0.5) * (rnd() - lp); return lp * (s / 0.7) ** 2 * 0.6 * g; }); }
    if (e.type === 'hum') { let lp = 0; add(e.t, e.dur, s => { lp += 0.01 * (rnd() - lp); return (Math.sin(2 * Math.PI * 60 * s) * 0.012 + lp * 0.25) * g; }); }
  }
  const out = Buffer.alloc(44 + N * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + N * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 2, 40);
  for (let i = 0; i < N; i++) out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(buf[i] * 32767))), 44 + i * 2);
  return out;
}

const srtTime = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
const toSrt = words => words.map((w, i) => `${i + 1}\n${srtTime(w.start)} --> ${srtTime(w.end)}\n${w.text}\n`).join('\n');
const loadStory = file => JSON.parse(fs.readFileSync(file, 'utf8'));

module.exports = { sentenceSpans, resolveAt, resolveTimes, sequence, faceKitPlan, voxPlan, synthSfx, toSrt, srtTime, loadStory };
