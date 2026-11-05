// Renders a scene file to stills or a short video, with no AI involved. Used to tune and check the flat look.
// Usage: electron electron/flat-render-test.cjs <scene.json> <outDir> [frames|video] [comma separated seconds]
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

// Sweep throwaway profiles left by earlier runs (Electron keeps its own folder locked until it has fully exited).
for (const name of fs.readdirSync(os.tmpdir())) if (name.startsWith('creatorize-flat-')) { try { fs.rmSync(path.join(os.tmpdir(), name), { recursive: true, force: true }); } catch {} }
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'creatorize-flat-'));
app.setPath('userData', profileDir);
// Delete the throwaway browser profile when done, so test renders never pile up in Temp.
app.on('quit', () => { try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {} });
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
const { renderFrames, exportMp4 } = require('./render.cjs');

app.on('window-all-closed', () => {});
app.on('web-contents-created', (_e, contents) => contents.on('console-message', (event, level, message, line, sourceId) => {
  if (level >= 2) console.log(`RENDERER: ${message} (${sourceId.split('/').pop()}:${line})`);
}));
app.on('renderer-crashed', () => console.log('RENDERER CRASHED'));
app.whenReady().then(async () => {
  const args = process.argv.slice(process.argv.findIndex(item => item.endsWith('flat-render-test.cjs')) + 1);
  const [sceneFile, outDir, mode = 'frames', times = ''] = args;
  try {
    const scene = JSON.parse(fs.readFileSync(sceneFile, 'utf8'));
    fs.mkdirSync(outDir, { recursive: true });
    if (mode === 'video') {
      const started = Date.now();
      const sfxPath = await require('./flat-audio.cjs').renderSceneAudio(scene, outDir, console.log);
      const file = await exportMp4(scene, outDir, null, () => {}, 30, { sfx: sfxPath, loudness: -14 });
      console.log(`VIDEO ${file} in ${Math.round((Date.now() - started) / 1000)}s`);
    } else {
      const list = times ? times.split(',').map(Number) : [];
      const started = Date.now();
      const results = await renderFrames(scene, outDir, list);
      for (const item of results) console.log(JSON.stringify(item));
      console.log(`RENDERED ${results.length} frames, ${Math.round((Date.now() - started) / Math.max(1, results.length))} ms per frame`);
    }
  } catch (error) {
    console.error('FAILED', error && (error.stack || error.message) || error);
    process.exitCode = 1;
  } finally {
    app.exit(process.exitCode || 0);
  }
});
