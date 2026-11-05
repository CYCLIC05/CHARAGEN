// Developer tool: starts the real app and saves screenshots, optionally after running steps in the page.
// Usage: electron electron/ui-shot.cjs <outDir> [steps.json]   steps: [{"js":"...","wait":800,"shot":"name"}]
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const [outDir, stepsFile] = process.argv.slice(process.argv.findIndex(a => a.endsWith('ui-shot.cjs')) + 1);
const steps = stepsFile ? JSON.parse(fs.readFileSync(stepsFile, 'utf8')) : [{ wait: 2500, shot: 'home' }];
fs.mkdirSync(outDir, { recursive: true });
app.on('browser-window-created', (_e, win) => {
  win.webContents.once('did-finish-load', async () => {
    try {
      for (const step of steps) {
        if (step.js) { const out = await win.webContents.executeJavaScript(step.js).catch(e => 'ERR ' + e.message); if (out !== undefined) console.log('JS', JSON.stringify(out).slice(0, 400)); }
        await new Promise(r => setTimeout(r, step.wait ?? 600));
        if (step.shot) { let img = null; for (let k = 0; k < 4 && !img; k++) { try { win.webContents.invalidate(); await new Promise(r => setTimeout(r, 300)); img = await win.webContents.capturePage(); } catch (e) { if (k === 3) throw e; await new Promise(r => setTimeout(r, 800)); } } fs.writeFileSync(path.join(outDir, `${step.shot}.png`), img.toPNG()); console.log('SHOT', step.shot); }
      }
    } catch (e) { console.log('FAILED', e.message); }
    app.exit(0);
  });
});
require('./main.cjs');
