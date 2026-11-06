const test = require('node:test');
const assert = require('node:assert/strict');
const { cameraAt } = require('./camera-motion.mjs');
const f = require('./flat3.cjs');
const words = Array.from({ length: 48 }, (_, i) => ({ text: `word${i}`, start: i / 3, end: (i + 0.8) / 3 }));
const shot = framings => f.buildScene({ cast: [{ id: 'a', body: 'teal' }, { id: 'b', body: 'red' }],
  places: [{ id: 'p', kit: 'front-room', light: 'interior', objects: [{ id: 'n', type: 'clock', text: 'CLOSED', slot: 'wall-right' }] }],
  shots: [{ place: 'p', from: 0, who: [{ id: 'a', mark: 'front-left' }, { id: 'b', mark: 'door' }], framings }] }, { words }, 16);
const key = (x, at = 0, over = 0) => ({ position: [x, 2, 5], target: [x, 1, 0], fov: 40, at, over });
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('holds and completed moves have no invisible camera drift, including backwards seeking', () => {
  const keys = [key(0), key(1, 2, 2)];
  assert.deepEqual(cameraAt(keys, 0).position, cameraAt(keys, 1.99).position);
  assert.deepEqual(cameraAt(keys, 4).position, cameraAt(keys, 15).position);
  const at3 = cameraAt(keys, 3); cameraAt(keys, 15);
  assert.deepEqual(cameraAt(keys, 3), at3);
});
test('overlapping input starts the next move from its actual visible position', () => {
  const keys = [key(0), key(4, 1, 4), key(-1, 2, 2)];
  assert.ok(distance(cameraAt(keys, 2 - 0.00001).position, cameraAt(keys, 2).position) < 0.001);
  assert.deepEqual(cameraAt(keys, 4).position, [-1, 2, 5]);
});
test('unsafe travel becomes an exact cue cut rather than a rushed fly-through', () => {
  const s = shot([{ at: 0, move: 'hold', on: 'a' }, { at: 12, move: 'insert', on: 'object:n' }]);
  const keys = s.shots[0].flat.camera, last = keys.at(-1);
  assert.equal(last.cut, true); assert.equal(last.at, words[12].start); assert.equal(last.over, 0);
  assert.deepEqual(cameraAt(keys, last.at).position, last.position);
});
test('connected reframing arrives on the word, reserves a hold, and never overlaps', () => {
  const s = shot([{ at: 0, move: 'hold', on: 'a' }, { at: 18, move: 'face-close', on: 'a' }]);
  const keys = s.shots[0].flat.camera, last = keys.at(-1);
  assert.ok(!last.cut, 'a nearby clear change should glide');
  assert.ok(Math.abs(last.at + last.over - words[18].start) < 1e-9);
  for (let i = 1; i < keys.length; i++) assert.ok(keys[i].at >= keys[i - 1].at + keys[i - 1].over);
  assert.deepEqual(cameraAt(keys, 6).position, last.position);
});
test('a face visible in another framing does not excuse it being lost now', () => {
  const s = shot([{ at: 0, move: 'hold', on: 'a' }]);
  const first = s.shots[0].flat.camera[0];
  s.shots[0].flat.camera.push({ ...first, position: [4, 2, 4], target: [4, 2, -4], at: 6, over: 0, cut: true });
  assert.ok(f.checkScene(s).some(r => r.issue.includes('outside the readable frame')));
});
test('walking positions are checked at the sampled time, not the final destination', () => {
  const c = { position: [0, 0, 0], moves: [{ at: 2, over: 4, to: [4, 0, 0] }], poses: [{ at: 7, value: 'sit' }] };
  assert.deepEqual(f.characterAt(c, 1).pos, [0, 0, 0]);
  assert.deepEqual(f.characterAt(c, 4).pos, [2, 0, 0]);
  assert.equal(f.characterAt(c, 8).sitting, true);
});
test('camera checks catch a collision between valid endpoints', () => {
  const s = shot([{ at: 0, move: 'hold', on: 'a' }]);
  s.worlds.p.props.push({ id: 'path-obstacle', type: 'wardrobe', position: [0, 0, 4] });
  s.shots[0].flat.camera = [{ ...key(-2), on: 'place' }, { ...key(2, 2, 5), position: [2, 2, 4], on: 'place' }];
  s.shots[0].flat.camera[0].position[2] = 4;
  assert.ok(f.checkScene(s).some(r => r.issue.includes('passes through path-obstacle')));
});
test('missing capabilities are reported as notes and the scene still builds (owner decision 2026-11-05)', () => {
  const notes = [];
  const s = f.buildScene({ unavailable: ['handing an envelope to another actor'] }, { words }, 16, t => notes.push(t));
  assert.ok(s.shots.length > 0);
  assert.ok(notes.some(t => /Not built yet/.test(t) && /envelope/.test(t)));
});
test('a small prop event does not shake the entire camera', () => {
  const s = f.buildScene({ places: [{ id: 'p', kit: 'office', objects: [{ id: 'b', type: 'bell', slot: 'desk' }] }], shots: [{ from: 0, place: 'p', events: [{ at: 4, object: 'b', do: 'ring' }] }] }, { words }, 16);
  assert.ok(!s.shots[0].flat.fx.some(e => e.type === 'shake'));
  assert.ok(s.shots[0].flat.propAnims.length > 0);
});
