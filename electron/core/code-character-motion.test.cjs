'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

let sampleCharacterPath;

test.before(async () => {
  ({ sampleCharacterPath } = await import('./code-character-motion.mjs'));
});

test('ski travel follows a smooth carve and eases to exact endpoints', () => {
  const start = [0, 0, 8];
  const travel = { to: [0, 0, -2], startAt: 1, duration: 4 };
  const before = sampleCharacterPath(start, travel, 0.9, 'ski');
  const turn = sampleCharacterPath(start, travel, 2, 'ski');
  const finish = sampleCharacterPath(start, travel, 5, 'ski');

  assert.deepStrictEqual(before.position, start);
  assert.deepStrictEqual(finish.position, travel.to);
  assert.ok(turn.position[0] > 0);
  assert.ok(turn.speed > 0);
  assert.notStrictEqual(turn.bank, 0);
  assert.ok(before.speed < 1e-6);
  assert.ok(finish.speed < 1e-6);
  assert.ok([...turn.position, turn.speed, turn.heading, turn.bank].every(Number.isFinite));
});

test('walk travel remains straight and has no ski banking', () => {
  const sample = sampleCharacterPath(
    [1, 0, 4],
    { to: [5, 0, 0], startAt: 0, duration: 2 },
    1,
    'walk',
  );

  assert.deepStrictEqual(sample.position, [3, 0, 2]);
  assert.strictEqual(sample.bank, 0);
  assert.ok(sample.speed > 0);
});
