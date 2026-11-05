const test = require('node:test');
const assert = require('node:assert');
const doc3d = require('./doc3d.cjs');

const text = Array.from({ length: 1000 }, (_, i) => (i % 15 === 14 ? 'end.' : 'word')).join(' ');
const words = text.split(' ').map((t, i) => ({ text: t, start: i * 0.4, end: i * 0.4 + 0.3 }));

test('3D documentaries: chunked plans build one persistent clay diorama with overlays', async () => {
  let calls = 0;
  const plan = await doc3d.planChunks({ words, direction: '', extract: JSON.parse, ask: async prompt => {
    calls++; const offset = Number(/first shot starts at (\d+)/.exec(prompt)[1]);
    return JSON.stringify({ parts: [{ id: 'bridge', kind: 'bridge', pos: [0, 0, 0], size: [40, 8, 6], appear: offset }, { id: `detail-${calls}`, kind: 'box', material: 'accent', appear: offset + 5 }],
      remove: calls === 2 ? [{ id: 'detail-1', at: offset + 3 }] : [], overlays: [{ kind: 'title', text: 'PART', from: offset, to: offset + 10 }], shots: [{ from: offset + 20, move: 'push', target: [0, 4, 0], dist: 30 }] });
  } });
  assert.equal(calls, doc3d.chunks(words).length);
  assert.equal(plan.parts.filter(p => p.id === 'bridge').length, 1, 'existing parts are not rebuilt');
  assert.ok(plan.parts.find(p => p.id === 'detail-1').remove > 0);
  const scene = doc3d.buildScene(plan, { words }, 400);
  assert.equal(scene.kit, 'build3d'); assert.equal(scene.style, 'doc3d'); assert.equal(scene.look, 'clay'); assert.equal(scene.format, 'wide');
  assert.equal(scene.overlays.length, calls);
  assert.ok(scene.parts.find(p => p.id === 'detail-1').until > 0);
  assert.ok(Math.abs(scene.shots.reduce((t, s) => t + s.duration, 0) - 400) < 0.01);
});
