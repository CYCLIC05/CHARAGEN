'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { STYLES, styleKit, capabilities, validateUSS } = require('./uss.cjs');

function baseDoc() {
  return {
    uss: 1,
    style: '3d-cartoon-shorts',
    fps: 24,
    width: 720,
    height: 1280,
    characters: [{ id: 'nico', name: 'Nico', shirt: [0.85, 0.36, 0.26], scale: 1 }],
    environments: [{ id: 'park', kind: 'park' }],
    shots: [
      {
        id: 's01', start: 0, end: 3.5, environment: 'park', lighting: 'golden-hour',
        camera: { preset: 'wide', push: 0.05 },
        cast: [{ character: 'nico', at: [0.4, 0.2, 0], face: 0, mood: 'worried', action: 'idle' }],
      },
      {
        id: 's02', start: 3.5, end: 7, environment: 'park',
        camera: { position: [1.15, -3.6, 2.1], target: [1.1, 0, 1.7] },
        cast: [{ character: 'nico', at: [0.4, 0.2, 0], mood: 'smile', action: 'talk' }],
      },
    ],
  };
}

test('validates a well-formed USS document and normalizes it', () => {
  const result = validateUSS(baseDoc());
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.strictEqual(result.value.characters[0].id, 'nico');
  assert.strictEqual(result.value.shots[0].camera.preset, 'wide');
  // Defaults: missing shot camera falls back to 'wide'
  const doc = baseDoc();
  delete doc.shots[1].camera;
  const r2 = validateUSS(doc);
  assert.ok(r2.ok, JSON.stringify(r2.errors));
  assert.strictEqual(r2.value.shots[1].camera, 'wide');
});

test('rejects unknown style and duplicate ids; gap rejection is style-specific', () => {
  const doc = baseDoc();
  doc.style = 'not-a-style';
  doc.shots[1].id = 's01'; // duplicate
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => `${e.path}: ${e.message}`).join('\n');
  assert.match(messages, /unknown style/);
  assert.match(messages, /duplicate shot id/);
});

test('rejects gaps between shots for continuous-cut styles', () => {
  const doc = baseDoc();
  doc.shots[1].start = 4.0; // gap of 0.5s — rejected for cartoon shorts
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => e.message).join('\n');
  assert.match(messages, /gap before this shot/);
});

test('rejects overlapping shots and bad durations', () => {
  const doc = baseDoc();
  doc.shots[1].start = 2; // overlap with shot 0
  doc.shots[1].end = 3;
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => e.message).join('\n');
  assert.match(messages, /overlaps previous shot/);
});

test('enforces vocabulary: moods, actions, camera, lighting, environment kinds', () => {
  const doc = baseDoc();
  doc.shots[0].cast[0].mood = 'furious';
  doc.shots[0].cast[0].action = 'backflip';
  doc.shots[0].camera = { preset: 'drone' };
  doc.shots[0].lighting = 'sunset';
  doc.environments[0].kind = 'volcano';
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => e.message).join('\n');
  for (const re of [/unknown mood/, /unknown action/, /unknown preset/, /unknown kind/]) {
    assert.match(messages, re);
  }
});

test('rejects unsupported fields explicitly instead of ignoring them', () => {
  const doc = baseDoc();
  doc.characters[0].hair = 'spiky'; // future feature — must be refused in v1
  doc.shots[0].cast[0].prop = 'wand';
  doc.random = 1;
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => e.path).join('\n');
  assert.match(messages, /characters\[0\]\.hair/);
  assert.match(messages, /prop/);
  assert.match(messages, /random/);
});

test('validates colors, vectors, scale and face ranges', () => {
  const doc = baseDoc();
  doc.characters[0].shirt = [1.2, 0, 0];
  doc.characters[0].scale = 3;
  doc.shots[0].cast[0].at = [0, 0];
  doc.shots[0].cast[0].face = 220;
  doc.shots[0].camera.push = 0.9;
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => e.path).join('\n');
  assert.match(messages, /shirt/);
  assert.match(messages, /scale/);
  assert.match(messages, /at/);
  assert.match(messages, /face/);
  assert.match(messages, /push/);
});

test('capabilities expose the real vocabulary for director prompts', () => {
  const caps = capabilities('3d-cartoon-shorts');
  assert.strictEqual(caps.ussVersion, 1);
  assert.strictEqual(caps.engine, 'threejs');
  assert.deepStrictEqual(caps.vocabularies.moods, ['neutral', 'smile', 'worried', 'shocked']);
  assert.deepStrictEqual(caps.vocabularies.cameraPresets, ['wide', 'medium', 'close', 'two-shot']);
  assert.ok(caps.characters.fields.includes('asset'));
  assert.strictEqual(capabilities('nope'), null);
  assert.strictEqual(styleKit('3d-cartoon-shorts').requiresContiguousShots, true);
  assert.ok(STYLES['3d-cartoon-shorts']);
});

test('accepts a premade character asset and validates it against the library', () => {
  const doc = baseDoc();
  doc.characters[0].asset = 'kaykit/kaykit-character-pack-adventures-1-0/barbarian';
  const ok = validateUSS(doc, { assetIds: new Set([doc.characters[0].asset]) });
  assert.ok(ok.ok, JSON.stringify(ok.errors));
  assert.strictEqual(ok.value.characters[0].asset, doc.characters[0].asset);

  const unknown = validateUSS(doc, { assetIds: new Set(['kaykit/other/model']) });
  assert.strictEqual(unknown.ok, false);
  assert.match(unknown.errors.map(e => e.path).join('\n'), /characters\[0\]\.asset/);

  const malformed = baseDoc();
  malformed.characters[0].asset = '../escape';
  const bad = validateUSS(malformed);
  assert.strictEqual(bad.ok, false);
  assert.match(bad.errors.map(e => e.path).join('\n'), /characters\[0\]\.asset/);
});

