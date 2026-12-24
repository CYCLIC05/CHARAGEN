'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const animationEngine = require('./animation-engine.cjs');

const USS = {
  uss: 1,
  style: '3d-cartoon-shorts',
  fps: 30,
  width: 1080,
  height: 1920,
  characters: [{
    id: 'hero',
    name: 'Teal Friend',
    asset: 'creatorize/teal-friend',
    shirt: [0.2, 0.55, 0.62],
    skin: [0.88, 0.67, 0.48],
  }],
  environments: [{ id: 'street', kind: 'city-street' }],
  shots: [{
    id: 'shot-1',
    start: 0,
    end: 2,
    environment: 'street',
    lighting: 'daylight',
    camera: 'wide',
    cast: [{
      character: 'hero',
      at: [0, 0, 0],
      face: 0,
      mood: 'smile',
      action: 'wave',
      actionAt: 0,
    }],
  }],
};

test('builds a trusted Python scene contract for the vendored engine', () => {
  const source = animationEngine.sceneSource(USS);
  assert.match(source, /from engine\.scene import Scene/);
  assert.match(source, /creatorize\/teal-friend/);
  assert.match(source, /Shot\(shot\["id"\]/);
  const compiled = spawnSync('python', ['-c', 'import sys; compile(sys.stdin.read(), "scene.py", "exec")'], {
    input: source,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(compiled.status, 0, compiled.stderr);
});

test('creates a ModernGL scene metadata object with the USS preserved', () => {
  const scene = animationEngine.modernGlScene(USS, 'C:/preview.mp4');
  assert.equal(scene.kit, 'modern-gl-uss');
  assert.equal(scene.renderEngine, 'modern-gl');
  assert.equal(scene.preview_path, 'C:/preview.mp4');
  assert.equal(scene.uss, USS);
  assert.equal(scene.shots.length, 1);
});

test('normalizes Creatorize word timing for the engine', () => {
  assert.deepEqual(animationEngine.wordsForEngine({
    words: [{ text: 'Hello', start: 0.1, end: 0.5 }, { w: 'world', s: 0.6, e: 1 }],
  }), [
    { w: 'Hello', s: 0.1, e: 0.5 },
    { w: 'world', s: 0.6, e: 1 },
  ]);
});

test('reports unsupported ModernGL catalog assets explicitly', () => {
  const unsupported = {
    ...USS,
    characters: [{ ...USS.characters[0], asset: 'kaykit/barbarian' }],
  };
  assert.throws(
    () => animationEngine.sceneSource(unsupported),
    /does not support catalog asset/,
  );
});
