const test = require('node:test');
const assert = require('node:assert');
const scp = require('./scp.cjs');

const text = Array.from({ length: 900 }, (_, i) => (i % 12 === 11 ? 'end.' : 'word')).join(' ');
const words = text.split(' ').map((t, i) => ({ text: t, start: i * 0.4, end: i * 0.4 + 0.3 }));

test('SCP long narration is planned in sentence-aligned chunks, one AI call each', async () => {
  const parts = scp.chunks(words);
  assert.ok(parts.length >= 3);
  for (const p of parts.slice(0, -1)) assert.match(p.words[p.words.length - 1].text, /\.$/);
  let calls = 0;
  const plan = await scp.planChunks({ words, direction: '', extract: JSON.parse, ask: async prompt => {
    calls++; const offset = Number(/"from":(\d+)/.exec(prompt)[1]);
    return JSON.stringify({ scenes: [{ from: offset, set: 'lab', chars: [{ kind: 'scientist', x: 30 }, { kind: 'robot', x: 70, pose: 'dab' }] }, { from: offset + 40, set: 'moonbase', monster: { x: 50 } }] });
  } });
  assert.equal(calls, parts.length);
  const scene = scp.buildScene(plan, { words }, 360);
  assert.equal(scene.kit, 'scp');
  assert.equal(scene.shots.length, parts.length * 2);
  assert.equal(scene.shots[0].scp.chars[1].kind, 'civilian');
  assert.equal(scene.shots[0].scp.chars[1].pose, 'stand');
  assert.equal(scene.shots[1].scp.set, 'office');
  assert.ok(scene.shots[1].scp.monster);
  assert.ok(Math.abs(scene.shots.reduce((t, s) => t + s.duration, 0) - 360) < 0.01);
});
