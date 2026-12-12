'use strict';

// Smoke test for the new engine core: validates a small USS document and
// renders it headless with Blender EEVEE through the cz.py helper API.
// Draft quality (low res, low samples) — for pipeline verification only.

const path = require('node:path');
const fs = require('node:fs');
const { resolveBlender } = require('../electron/blender.cjs');
const { renderUSS } = require('../electron/core/blender/render.cjs');

const uss = {
  uss: 1,
  style: '3d-cartoon-shorts',
  title: 'Engine core smoke test',
  fps: 12,
  width: 540,
  height: 960,
  characters: [
    { id: 'nico', name: 'Nico', shirt: [0.85, 0.36, 0.26], scale: 1.0 },
    { id: 'bro', name: 'Bro', shirt: [0.3, 0.5, 0.72], scale: 0.96 },
  ],
  environments: [{ id: 'park', kind: 'park' }],
  shots: [
    {
      id: 's01', start: 0, end: 1.25, environment: 'park', lighting: 'golden-hour',
      camera: { preset: 'wide', push: 0.05 },
      cast: [
        { character: 'nico', at: [0.4, 0.2, 0], face: 0, mood: 'worried', action: 'idle' },
        { character: 'bro', at: [1.9, -0.6, 0], face: 20, mood: 'smile', action: 'idle' },
      ],
    },
    {
      id: 's02', start: 1.25, end: 2.5, environment: 'park', lighting: 'golden-hour',
      camera: { preset: 'two-shot', push: 0.06 },
      cast: [
        { character: 'nico', at: [0.4, 0.2, 0], face: 10, mood: 'smile', action: 'talk' },
        { character: 'bro', at: [1.9, -0.6, 0], face: 20, mood: 'shocked', action: 'idle' },
      ],
    },
  ],
};

(async () => {
  const blenderBin = resolveBlender(() => null);
  if (!blenderBin) throw new Error('Blender not found');
  console.log('Blender:', blenderBin);
  const outDir = path.join(__dirname, '..', '.runtime-test', 'core-engine-test');
  fs.rmSync(outDir, { recursive: true, force: true });
  const t0 = Date.now();
  const result = await renderUSS(blenderBin, uss, {
    outDir,
    samples: 16,
    onLog: chunk => process.stdout.write(chunk),
  });
  console.log(`\nRendered ${result.frames.length} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('Frame map:', JSON.stringify(result.frameMap));
  console.log('Out:', result.outDir);
})().catch(err => { console.error(err.message); process.exit(1); });
