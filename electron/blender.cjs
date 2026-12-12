'use strict';

// Blender integration foundation (Phase A). Locates the Blender binary and runs
// headless bpy scripts. The reference product renders its 3D styles in Blender
// the same way; see docs/CREATORIZE-REFERENCE-STUDY.md.

const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

// Common Windows install locations (winget/msi) plus macOS app bundle.
function candidatePaths() {
  const list = [];
  if (process.platform === 'win32') {
    for (const base of ['C:\\Program Files\\Blender Foundation', 'C:\\Program Files (x86)\\Blender Foundation']) {
      try {
        for (const dir of fs.readdirSync(base)) list.push(path.join(base, dir, 'blender.exe'));
      } catch {}
    }
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Blender.app/Contents/MacOS/Blender');
  }
  return list;
}

// Resolves the Blender binary: settings override first, then known locations.
function resolveBlender(getSetting) {
  const override = getSetting && getSetting('blender_bin');
  if (override && fs.existsSync(override)) return override;
  if (override && !String(override).includes(path.sep)) {
    const found = spawnSync(override, ['--version'], { windowsHide: true });
    if (found.status === 0) return override;
  }
  for (const candidate of candidatePaths()) if (fs.existsSync(candidate)) return candidate;
  return null;
}

function blenderVersion(blenderBin) {
  const result = spawnSync(blenderBin, ['--version'], { windowsHide: true });
  if (result.status !== 0) throw new Error('Blender did not start; check the path in Settings.');
  return String(result.stdout).split('\n')[0].trim();
}

// Runs one bpy script headless. The script receives CREATORIZE_OUT via os.environ
// for its output paths, plus any extra env the caller passes. Errors surface
// through Blender's stderr.
function runBlenderScript(blenderBin, scriptFile, outDir, onLog = () => {}, signal, env = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  return new Promise((resolve, reject) => {
    const child = spawn(blenderBin, ['--background', '--factory-startup', '--python', scriptFile], {
      windowsHide: true,
      ...(signal ? { signal } : {}),
      env: { ...process.env, CREATORIZE_OUT: outDir, ...env },
    });
    let tail = '';
    child.stderr.on('data', chunk => { tail = (tail + chunk).slice(-4000); onLog(chunk.toString()); });
    child.stdout.on('data', chunk => onLog(chunk.toString()));
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(outDir) : reject(new Error(`Blender exited with code ${code}. ${(tail.match(/Error.*|Traceback[\s\S]*/)?.[0] || tail).slice(0, 600)}`)));
  });
}

module.exports = { resolveBlender, blenderVersion, runBlenderScript, candidatePaths };
