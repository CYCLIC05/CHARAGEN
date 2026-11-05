const test = require('node:test');
const assert = require('node:assert');
const build3d = require('./build3d.cjs');
const audio = require('./flat-audio.cjs');

const words = 'if you dig a hole you have a basement but the house sinks so you pour a footing this is a footing'.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3 }));

test('3D informational plan: one persistent assembly timed to words, camera checks', () => {
  const plan = { cut: 0, parts: [
    { id: 'ground', kind: 'soil', pos: [0, 0, 0], size: [14, 5, 12], hole: [5, 3.4, 7], appear: 0 },
    { id: 'footing', kind: 'box', material: 'concrete', pos: [-2, -3, 0], size: [0.9, 0.35, 6], appear: 16, anim: 'pour', highlight: [21] },
    { id: 'Footing', kind: 'spaceship', material: 'unobtainium', appear: 18 },
  ], shots: [{ from: 0, move: 'push', target: [0, -2, 0], dist: 12, yaw: 28, pitch: 14 }, { from: 12, move: 'zoom-out', target: [0, -2, -3], dist: 2, yaw: 0, pitch: -5 }] };
  const scene = build3d.buildScene(plan, { words }, 9);
  assert.equal(scene.kit, 'build3d');
  assert.equal(scene.parts.length, 3);
  assert.notEqual(scene.parts[1].id, scene.parts[2].id);
  assert.equal(scene.parts[2].kind, 'box'); assert.equal(scene.parts[2].material, 'concrete');
  assert.equal(scene.parts[0].anim, 'fade'); assert.equal(scene.parts[0].cut, 0);
  assert.ok(Math.abs(scene.parts[1].at - (16 * 0.4 - 0.15)) < 1e-9);
  assert.ok(Math.abs(scene.parts[1].highlights[0] - (21 * 0.4 - 0.05)) < 1e-9);
  assert.equal(scene.shots[1].b3.move, 'push');
  assert.ok(scene.report.some(r => /inside the ground/.test(r.issue)));
  const cues = audio.buildCues(scene).cues;
  assert.ok(cues.some(c => c.desc === 'footing glows'));
  assert.ok(cues.some(c => c.desc === 'footing appears'));
});
