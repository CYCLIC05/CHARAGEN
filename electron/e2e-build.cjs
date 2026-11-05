// Developer tool: runs the app's real build path for one style, outside the UI, for an end-to-end test.
// Clean + time the voice (local Whisper), ONE AI plan call (or chunked calls for long styles), build the scene,
// fetch real photos when the style uses them. Then export with electron/scene-export.cjs.
// Usage: node electron/e2e-build.cjs <pipeline: paint|roblox|flat2|cartoon3d|lowpoly|scp|build3d|doc3d|flat3> <dir with script.txt + voice.wav> [provider] [format]
const fs = require('node:fs');
const path = require('node:path');
const { cleanAudio, alignAudio, probeDuration } = require('./media.cjs');
const { runAI } = require('./ai.cjs');

const [name, dirArg, provider = 'claude', format = ''] = process.argv.slice(2);
const dir = path.resolve(dirArg);
const tool = require(`./${name}.cjs`);
const log = t => process.stdout.write(t);
function extractJson(text) {
  const clean = String(text).trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch { /* fall through */ }
  const s = clean.indexOf('{'), e = clean.lastIndexOf('}');
  if (s >= 0 && e > s) return JSON.parse(clean.slice(s, e + 1));
  throw new Error('The AI did not return JSON.');
}
(async () => {
  const script = fs.readFileSync(path.join(dir, 'script.txt'), 'utf8').trim();
  const whisper = path.join(__dirname, '..', 'tools', 'whisper');
  let timingFile = path.join(dir, 'timing.json'), timing;
  if (!fs.existsSync(timingFile)) {
    log('Cleaning and timing the voice locally\n');
    const { clean } = await cleanAudio(path.join(dir, 'voice.wav'), dir, log, 'ffmpeg', 'ffprobe', undefined, { tightenPauses: true });
    timing = await alignAudio(clean, dir, path.join(whisper, 'whisper-cli.exe'), path.join(whisper, 'ggml-base.en.bin'), log, undefined, script);
  } else timing = JSON.parse(fs.readFileSync(timingFile, 'utf8'));
  const audio = path.join(dir, 'voice-clean.wav'), seconds = await probeDuration(audio);
  log(`${timing.words.length} words, ${seconds.toFixed(1)} s\n`);
  const planFile = path.join(dir, 'plan.json');
  let plan = fs.existsSync(planFile) ? JSON.parse(fs.readFileSync(planFile, 'utf8')) : null;
  if (!plan) {
    const started = Date.now();
    const ask = prompt => runAI(provider, prompt, dir, () => {});
    plan = tool.planChunks ? await tool.planChunks({ words: timing.words, direction: '', ask, extract: extractJson, log }) : extractJson(await ask(tool.planPrompt({ direction: '', words: timing.words })));
    fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));
    log(`Plan written in ${Math.round((Date.now() - started) / 1000)} s\n`);
  }
  const scene = tool.buildScene(plan, timing, seconds, log, { format });
  if (tool.resolveAssets) await tool.resolveAssets(scene, dir, log);
  fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene));
  log(`Scene: ${scene.shots.length} shots, ${(scene.report || []).length} check notes\n`);
})().catch(e => { console.error('FAILED', e.stack || e.message); process.exitCode = 1; });
