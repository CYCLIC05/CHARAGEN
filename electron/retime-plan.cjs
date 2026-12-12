// Developer tool: re-time a project's words with the current rejoin/snap rules, and shift the saved scene plan's
// word indices to match (by timestamps), so the project can be rebuilt without a new AI call.
// Usage: node electron/retime-plan.cjs <project dir>
const fs = require('node:fs');
const path = require('node:path');
const { snapToScript, rejoinToScript, wordsFromWhisper } = require('./media.cjs');

const dir = path.resolve(process.argv[2]);
const timingFile = path.join(dir, 'timing.json'), planFile = path.join(dir, 'scene-plan.json');
const timing = JSON.parse(fs.readFileSync(timingFile, 'utf8'));
const script = fs.readFileSync(path.join(dir, 'script.md'), 'utf8');
const oldWords = timing.words;
const newWords = snapToScript(rejoinToScript(wordsFromWhisper(JSON.parse(fs.readFileSync(path.join(dir, 'whisper-result.json'), 'utf8'))), script), script);
// Old index -> the new word that is playing when the old word starts.
const map = oldWords.map(w => { let k = 0; for (let i = 0; i < newWords.length; i++) if (newWords[i].start <= w.start + 0.02) k = i; return k; });
const remap = v => (Number.isInteger(v) && v >= 0 && v < map.length ? map[v] : v === map.length ? newWords.length : v);
const walk = (node, key) => {
  if (Array.isArray(node)) return node.map(x => (key === 'punches' || key === 'highlight' ? remap(x) : walk(x)));
  if (node && typeof node === 'object') { for (const k of Object.keys(node)) node[k] = ['from', 'to', 'at', 'appear', 'remove'].includes(k) && typeof node[k] === 'number' ? remap(node[k]) : walk(node[k], k); return node; }
  return node;
};
if (fs.existsSync(planFile)) fs.writeFileSync(planFile, JSON.stringify(walk(JSON.parse(fs.readFileSync(planFile, 'utf8'))), null, 2));
timing.words = newWords;
fs.writeFileSync(timingFile, JSON.stringify(timing, null, 2));
console.log(`words ${oldWords.length} -> ${newWords.length}; plan re-indexed`);
