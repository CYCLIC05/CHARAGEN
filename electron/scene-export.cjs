// Developer tool: exports a built scene with its voiceover, burned-in captions, sound design and score.
// Usage: electron electron/scene-export.cjs <scene.json> <voice.wav> <timing.json> <outDir>
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
// Electron keeps its profile locked until exit, so sweep this tool's own leftovers (older than an hour) on start.
for (const name of fs.readdirSync(os.tmpdir())) if (name.startsWith('creatorize-export-')) { const p = path.join(os.tmpdir(), name); try { if (Date.now() - fs.statSync(p).mtimeMs > 3600e3) fs.rmSync(p, { recursive: true, force: true }); } catch {} }
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'creatorize-export-')));
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
const { exportMp4 } = require('./render.cjs');
const flatAudio = require('./flat-audio.cjs');
const extras = require('./export-extras.cjs');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const args = process.argv.slice(process.argv.findIndex(a => a.endsWith('scene-export.cjs')) + 1);
  const [sceneFile, voice, timingFile, outDir] = args;
  try {
    const scene = JSON.parse(fs.readFileSync(sceneFile, 'utf8'));
    const words = JSON.parse(fs.readFileSync(timingFile, 'utf8')).words || [];
    fs.mkdirSync(outDir, { recursive: true });
    const started = Date.now();
    let music = null, sfx = null;
    try { music = await flatAudio.renderSceneMusic(scene, outDir, console.log); } catch (e) { console.log('music skipped:', e.message); }
    try { sfx = await flatAudio.renderSceneAudio(scene, outDir, console.log); } catch (e) { console.log('sfx skipped:', e.message); }
    let last = -1;
    const file = await exportMp4(scene, outDir, voice, p => { const v = Math.floor(p * 10); if (v !== last) { last = v; console.log(`export ${v * 10}%`); } }, 30, { captionWords: (scene.captions && scene.captions.length ? scene.captions : words).map(c => ({ ...c, text: String(c.text).replace(/["“”]/g, "").replace(/\s+/g, " ").trim() })).filter(c => c.text), music, sfx, loudness: -14 });
    fs.writeFileSync(path.join(outDir, 'captions.srt'), extras.srtText(extras.captionGroups(scene, words).map(c => ({ ...c, text: String(c.text).split(String.fromCharCode(34)).join('').trim() })).filter(c => c.text)));
    console.log(`VIDEO ${file} in ${Math.round((Date.now() - started) / 1000)}s`);
  } catch (error) { console.error('FAILED', error.stack || error.message); process.exitCode = 1; }
  finally { app.exit(process.exitCode || 0); }
});
