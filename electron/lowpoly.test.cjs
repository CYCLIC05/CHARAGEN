const test = require('node:test');
const assert = require('node:assert');
const lowpoly = require('./lowpoly.cjs');
const audio = require('./flat-audio.cjs');

const words = 'why do people keep playing this game it looks fair but the odds say no'.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3 }));

test('low poly plan: menus are enforced, slots stay unique, items are timed to words', () => {
  const plan = { shots: [
    { from: 0, layout: 'split', camera: 'spin', items: [{ at: 2, type: 'board', rows: 40, balls: 999 }, { at: 3, type: 'hologram', text: 'odds' }], person: { pose: 'dance', shirt: 'white' } },
    { from: 8, layout: 'full', items: [{ at: 9, type: 'bars', bars: [{ label: 'win', value: 1 }, { label: 'lose', value: 99 }] }, { at: 10, type: 'counter', to: 65000, slot: 'center' }] },
  ] };
  const scene = lowpoly.buildScene(plan, { words }, 6.4);
  assert.equal(scene.kit, 'lowpoly');
  assert.equal(scene.shots.length, 2);
  const [board, label] = scene.shots[0].lp.items;
  assert.equal(board.rows, 14); assert.equal(board.balls, 40);
  assert.equal(label.type, 'label'); assert.notEqual(label.slot, board.slot);
  assert.equal(scene.shots[0].lp.camera, 'push');
  assert.equal(scene.shots[0].lp.layout, 'split');
  assert.equal(scene.shots[0].lp.person.pose, 'stand');
  assert.equal(board.at, 0.8);
  const [bars, counter] = scene.shots[1].lp.items;
  assert.notEqual(bars.slot, counter.slot);
  assert.ok(audio.buildCues(scene).cues.some(c => c.desc === 'bars pops in'));
});
