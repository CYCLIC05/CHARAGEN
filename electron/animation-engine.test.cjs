'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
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

test('generates the 18 authored cast specs into the trusted scene contract', () => {
  const assets = [
    'creatorize/teal-friend',
    'creatorize/stripe-friend',
    'creatorize/sash-friend',
    'creatorize/ember-friend',
    'creatorize/moss-friend',
    'creatorize/nova-friend',
    'creatorize/kemi',
    'creatorize/tunde',
    'creatorize/sade',
    'creatorize/bola',
    'creatorize/funmi',
    'creatorize/chidi',
    'creatorize/ngozi',
    'creatorize/emeka',
    'creatorize/halima',
    'creatorize/yusuf',
    'creatorize/lola',
    'creatorize/segun',
  ];
  const source = animationEngine.sceneSource({
    ...USS,
    characters: assets.map((asset, index) => ({
      id: `hero-${index}`,
      name: `Hero ${index}`,
      asset,
      shirt: [0.2, 0.55, 0.62],
      skin: [0.88, 0.67, 0.48],
    })),
  });
  for (const asset of assets) assert.match(source, new RegExp(asset.replaceAll('/', '\\/')));
  assert.match(source, /from engine\.cast import get_character/);
  assert.match(source, /head_ratio/);
  assert.match(source, /body_length/);
  assert.match(source, /leg_length/);
  assert.match(source, /silhouette/);
});

test('Phase A: alpine-village uses registry and unknown environment kinds fail loudly', () => {
  const villageUss = {
    ...USS,
    environments: [{ id: 'village', kind: 'alpine-village' }],
    shots: [{ ...USS.shots[0], environment: 'village' }],
  };
  const source = animationEngine.sceneSource(villageUss);
  assert.match(source, /build_environment\(/);
  assert.match(source, /alpine-village/);

  const seaUss = {
    ...USS,
    environments: [{ id: 'sea', kind: 'open-sea', seaState: 'calm', sail: 'furled' }],
    shots: [{ ...USS.shots[0], environment: 'sea' }],
  };
  const seaSource = animationEngine.sceneSource(seaUss);
  assert.match(seaSource, /open-sea/);

  const unknownUss = {
    ...USS,
    environments: [{ id: 'mystery', kind: 'unknown-place' }],
    shots: [{ ...USS.shots[0], environment: 'mystery' }],
  };
  assert.throws(
    () => animationEngine.sceneSource(unknownUss),
    /unknown-place/,
  );
});

test('vendored engine exposes the exact 12 Character Pack 1 specs', () => {
  const code = [
    'import sys',
    'import types',
    'pil = types.ModuleType("PIL")',
    'imagecolor = types.ModuleType("PIL.ImageColor")',
    'imagecolor.getrgb = lambda value: (0, 0, 0)',
    'pil.ImageColor = imagecolor',
    'sys.modules["PIL"] = pil',
    'sys.modules["PIL.ImageColor"] = imagecolor',
    'scipy = types.ModuleType("scipy")',
    'interpolate = types.ModuleType("scipy.interpolate")',
    'interpolate.PchipInterpolator = object',
    'interpolate.CubicSpline = object',
    'scipy.interpolate = interpolate',
    'ndimage = types.ModuleType("scipy.ndimage")',
    'ndimage.gaussian_filter1d = lambda *args, **kwargs: args[0]',
    'scipy.ndimage = ndimage',
    'sys.modules["scipy"] = scipy',
    'sys.modules["scipy.interpolate"] = interpolate',
    'sys.modules["scipy.ndimage"] = ndimage',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'vendor', 'animation-engine'))})`,
    'from engine.cast import CAST',
    'expected = {"kemi":"Kemi","tunde":"Tunde","sade":"Sade","bola":"Bola","funmi":"Funmi","chidi":"Chidi","ngozi":"Ngozi","emeka":"Emeka","halima":"Halima","yusuf":"Yusuf","lola":"Lola","segun":"Segun"}',
    'assert all(CAST[f"creatorize/{key}"].name == name for key, name in expected.items())',
    'assert CAST["creatorize/kemi"].style == "baker"',
    'assert CAST["creatorize/tunde"].style == "driver"',
    'assert CAST["creatorize/sade"].style == "waiter"',
    'assert CAST["creatorize/bola"].style == "bowler"',
    'assert CAST["creatorize/funmi"].style == "brim"',
    'assert CAST["creatorize/chidi"].style == "flat"',
    'assert CAST["creatorize/ngozi"].style == "scarf"',
    'assert CAST["creatorize/emeka"].style == "owner"',
    'assert CAST["creatorize/halima"].style == "guest"',
    'assert CAST["creatorize/yusuf"].style == "mayor"',
    'assert CAST["creatorize/lola"].style == "knit"',
    'assert CAST["creatorize/segun"].style == "swept"',
  ].join(';');
  const result = spawnSync('python', ['-c', code], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(result.status, 0, result.stderr);
});
