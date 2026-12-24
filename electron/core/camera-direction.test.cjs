'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { CAMERA_PRESETS, resolveCameraForShot } = require('./camera-direction.cjs');

test('resolves a named preset to the same camera geometry used by preview and export', () => {
  assert.deepStrictEqual(resolveCameraForShot('wide'), CAMERA_PRESETS.wide);
});

test('preserves explicit geometry, supported movement, push amount, and lens', () => {
  const camera = resolveCameraForShot({
    preset: 'close',
    position: [1, 2, 8],
    target: [0.5, 1.4, 0],
    move: 'push',
    push: 0.06,
    lens: 50,
  });
  assert.deepStrictEqual(camera, {
    position: [1, 2, 8],
    target: [0.5, 1.4, 0],
    move: 'push',
    push: 0.06,
    lens: 50,
  });
});

test('preserves an independent copy of validated timed camera-path keys', () => {
  const path = [
    { at: 0, position: [0, 3, 10], target: [0, 1, 0] },
    { at: 2, position: [1, 2.5, 8], target: [0.8, 1.2, 0] },
  ];
  const camera = resolveCameraForShot({ path });
  assert.deepStrictEqual(camera, { path });
  assert.deepStrictEqual(camera.path, path);
  assert.notStrictEqual(camera.path, path);
  assert.notStrictEqual(camera.path[0].position, path[0].position);
  assert.throws(() => resolveCameraForShot({ preset: 'drone', path }), /Unknown camera preset/);
});

test('does not silently replace an unknown preset with medium framing', () => {
  assert.throws(() => resolveCameraForShot('drone'), /Unknown camera preset/);
});
