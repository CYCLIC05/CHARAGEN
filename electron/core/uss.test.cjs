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
    environments: [{ id: 'park', kind: 'city-street' }],
    shots: [
      {
        id: 's01', start: 0, end: 3.5, environment: 'park', lighting: 'daylight',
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

test('allows authored Phase 1 actions, targets, and code-built props', () => {
  const doc = baseDoc();
  doc.characters[0].asset = 'creatorize/ember-friend';
  doc.characters.push({ id: 'nico2', name: 'Nico 2', asset: 'creatorize/ember-friend', shirt: [0.2, 0.4, 0.6], scale: 1 });
  doc.shots[0].cast = [
    { character: 'nico', at: [0, 0, 0], mood: 'determined', action: 'point', actionAt: 0.5, target: [2, 1.5, 0] },
    { character: 'nico2', at: [0, 0, 0], mood: 'surprised', action: 'throw', actionAt: 1 },
  ];
  doc.shots[0].props = [{
    id: 'paper-note',
    kind: 'paper',
    character: 'nico2',
    hand: 'right',
    releaseAt: 1,
    flightDuration: 0.8,
    landing: [1, 0, 0],
  }];
  const result = validateUSS(doc);
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.strictEqual(result.value.shots[0].cast[0].target[0], 2);
  assert.strictEqual(result.value.shots[0].props[0].character, 'nico2');
});

test('normalizes supported camera movement settings without leaking them onto the shot', () => {
  const doc = baseDoc();
  doc.shots[0].camera = { preset: 'wide', move: 'push', push: 0.06, lens: 50 };
  const result = validateUSS(doc);
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.deepStrictEqual(result.value.shots[0].camera, {
    preset: 'wide',
    push: 0.06,
    lens: 50,
    move: 'push',
  });
  assert.strictEqual(Object.prototype.hasOwnProperty.call(result.value.shots[0], 'push'), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(result.value.shots[0], 'move'), false);
});

test('validates and normalizes shot-local camera paths', () => {
  const doc = baseDoc();
  doc.shots[0].camera = {
    path: [
      { at: 0, position: [0, 3, 10], target: [0, 1, 0] },
      { at: 1.5, position: [0.6, 2.8, 8.5], target: [0.4, 1.2, 0] },
      { at: 3.5, position: [1, 2.4, 7], target: [0.8, 1.4, 0.2] },
    ],
    lens: 45,
  };
  const result = validateUSS(doc);
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.deepStrictEqual(result.value.shots[0].camera, {
    path: [
      { at: 0, position: [0, 3, 10], target: [0, 1, 0] },
      { at: 1.5, position: [0.6, 2.8, 8.5], target: [0.4, 1.2, 0] },
      { at: 3.5, position: [1, 2.4, 7], target: [0.8, 1.4, 0.2] },
    ],
    lens: 45,
  });
  assert.strictEqual(capabilities('3d-cartoon-shorts').shots.cameraPaths, true);
  assert.strictEqual(capabilities('3d-documentary').shots.cameraPaths, false);
});

test('accepts the supplied code-built cast and timed walk travel', () => {
  const doc = baseDoc();
  doc.environments[0].kind = 'city-street';
  doc.characters[0].asset = 'creatorize/teal-friend';
  doc.shots[0].cast[0] = {
    character: 'nico',
    at: [0, 0, 4],
    mood: 'worried',
    action: 'walk',
    actionAt: 0.5,
    travel: { to: [1, 0, 0], startAt: 0.5, duration: 2.5 },
  };
  doc.shots[1].cast[0].action = 'wave';
  const result = validateUSS(doc, { assetIds: new Set(['creatorize/teal-friend']) });
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.strictEqual(result.value.environments[0].kind, 'city-street');
  assert.strictEqual(result.value.shots[0].cast[0].action, 'walk');
  assert.deepStrictEqual(result.value.shots[0].cast[0].travel, {
    to: [1, 0, 0],
    startAt: 0.5,
    duration: 2.5,
  });
  assert.strictEqual(result.value.shots[1].cast[0].action, 'wave');
});

test('accepts legacy cartoon environment and lighting names without advertising them to new builds', () => {
  const doc = baseDoc();
  doc.environments[0].kind = 'park';
  doc.shots[0].lighting = 'golden-hour';
  const result = validateUSS(doc);
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.ok(!capabilities('3d-cartoon-shorts').vocabularies.environmentKinds.includes('park'));
  assert.ok(!capabilities('3d-cartoon-shorts').vocabularies.lightingPresets.includes('golden-hour'));
  assert.ok(capabilities('3d-cartoon-shorts').vocabularies.environmentKinds.includes('spacecraft-restroom'));
  assert.ok(!capabilities('3d-cartoon-shorts').vocabularies.environmentKinds.includes('spacecraft-cabin'));
});

test('rejects code-only ski, brake, and wave actions on premade models', () => {
  for (const action of ['ski', 'brake', 'wave']) {
    const doc = baseDoc();
    doc.characters[0].asset = 'kaykit/adventures/skier';
    doc.shots[0].cast[0].action = action;
    const result = validateUSS(doc);
    assert.match(result.errors.map(error => error.message).join('\n'), new RegExp(`${action} requires the built-in code-drawn character`));
  }
});

test('allows supported actions and travel for one of the supplied code-built characters', () => {
  const doc = baseDoc();
  doc.characters[0].asset = 'creatorize/teal-friend';
  doc.shots[0].cast[0] = {
    character: 'nico',
    at: [0, 0, 4],
    mood: 'smile',
    action: 'walk',
    actionAt: 0.5,
    travel: { to: [1, 0, -1], startAt: 0.5, duration: 2.5 },
  };
  doc.shots[1].cast[0].action = 'wave';
  const result = validateUSS(doc, { assetIds: new Set(['creatorize/teal-friend']) });

  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.strictEqual(result.value.characters[0].asset, 'creatorize/teal-friend');
  assert.strictEqual(result.value.shots[0].cast[0].action, 'walk');
  assert.strictEqual(result.value.shots[1].cast[0].action, 'wave');
});

test('rejects camera paths with invalid timing or conflicting movement settings', () => {
  const doc = baseDoc();
  doc.shots[0].camera = {
    path: [
      { at: 0.2, position: [0, 3, 10], target: [0, 1, 0] },
      { at: 3, position: [1, 2.4, 7], target: [0.8, 1.4, 0.2] },
    ],
    move: 'push',
  };
  const result = validateUSS(doc);
  assert.strictEqual(result.ok, false);
  const messages = result.errors.map(e => e.message).join('\n');
  assert.match(messages, /path cannot be combined/);
  assert.match(messages, /must begin at shot-local time zero/);
  assert.match(messages, /must end at the shot duration/);
});

test('requires camera paths to be ordered and limits them to supported styles', () => {
  const doc = baseDoc();
  doc.shots[0].camera = {
    path: [
      { at: 0, position: [0, 3, 10], target: [0, 1, 0] },
      { at: 2, position: [1, 2.5, 8], target: [0.8, 1.2, 0] },
      { at: 1.5, position: [1.2, 2.4, 7], target: [0.9, 1.3, 0] },
      { at: 3.5, position: [1.5, 2.2, 6], target: [1, 1.4, 0] },
    ],
  };
  const unordered = validateUSS(doc);
  assert.match(unordered.errors.map(e => e.message).join('\n'), /strictly increasing/);

  doc.style = '3d-documentary';
  const unsupported = validateUSS(doc);
  assert.match(unsupported.errors.map(e => e.message).join('\n'), /camera paths are not supported by this style/);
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
  assert.strictEqual(caps.engine, 'modern-gl');
  assert.deepStrictEqual(caps.vocabularies.moods, ['neutral', 'smile', 'surprised', 'squint', 'determined', 'blink', 'sad', 'worried', 'shocked']);
  assert.deepStrictEqual(caps.vocabularies.cameraPresets, ['wide', 'medium', 'close', 'two-shot']);
  assert.ok(caps.characters.fields.includes('asset'));
  assert.ok(caps.shots.propFields.includes('rotationOffset'));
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

test('validates and normalizes timed rigged paper release and pickup cues', () => {
  const doc = baseDoc();
  const throwerAsset = 'kaykit/kaykit-character-pack-adventures-1-0/barbarian';
  const pickerAsset = 'kaykit/kaykit-character-pack-adventures-1-0/knight';
  doc.characters[0].asset = throwerAsset;
  doc.characters.push({ id: 'mira', name: 'Mira', asset: pickerAsset });
  doc.shots[0].cast[0].action = 'throw';
  doc.shots[0].cast[0].actionAt = 0.4;
  doc.shots[0].cast.push({ character: 'mira', at: [-0.5, 0.2, 0], action: 'pick_up', actionAt: 1.2 });
  doc.shots[0].props = [{
    id: 'paper-note',
    kind: 'paper',
    character: 'nico',
    hand: 'right',
    releaseAt: 0.7,
    flightDuration: 0.4,
    landing: [0.2, -0.4, 0.1],
    rotationOffset: [0, 0.2, 0],
    pickup: { character: 'mira', hand: 'left', startAt: 1.2, duration: 0.4, rotationOffset: [0.1, 0, 0] },
  }];

  const result = validateUSS(doc, { assetIds: new Set([throwerAsset, pickerAsset]) });
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.deepStrictEqual(result.value.shots[0].props[0], {
    id: 'paper-note',
    kind: 'paper',
    character: 'nico',
    hand: 'right',
    releaseAt: 0.7,
    flightDuration: 0.4,
    landing: [0.2, -0.4, 0.1],
    offset: [0, 0, 0],
    rotationOffset: [0, 0.2, 0],
    pickup: {
      character: 'mira',
      hand: 'left',
      startAt: 1.2,
      duration: 0.4,
      offset: [0, 0, 0],
      rotationOffset: [0.1, 0, 0],
    },
  });
});

test('rejects prop cues without character assets or valid action timing', () => {
  const doc = baseDoc();
  doc.shots[0].cast[0].action = 'throw';
  doc.shots[0].props = [{
    id: 'paper-note', kind: 'paper', character: 'nico', releaseAt: 0.2,
    flightDuration: 0.4, landing: [0, -0.4, 0],
  }];
  const noAsset = validateUSS(doc);
  assert.strictEqual(noAsset.ok, false);
  assert.match(noAsset.errors.map(error => error.message).join('\n'), /character asset/);

  doc.characters[0].asset = 'kaykit/kaykit-character-pack-adventures-1-0/barbarian';
  doc.shots[0].cast[0].actionAt = 0.5;
  doc.shots[0].props[0].releaseAt = 0.2;
  doc.shots[0].props[0].pickup = {
    character: 'nico', startAt: 0.4, duration: 0.4,
  };
  const mistimed = validateUSS(doc);
  assert.strictEqual(mistimed.ok, false);
  const messages = mistimed.errors.map(error => error.message).join('\n');
  assert.match(messages, /releaseAt cannot happen before the throw action starts/);
  assert.match(messages, /pickup must begin after the prop has landed/);

  doc.shots[0].cast[0].actionAt = 0;
  doc.shots[0].props[0].releaseAt = 3.2;
  doc.shots[0].props[0].flightDuration = 0.5;
  delete doc.shots[0].props[0].pickup;
  const outOfShot = validateUSS(doc);
  assert.strictEqual(outOfShot.ok, false);
  assert.match(outOfShot.errors.map(error => error.message).join('\n'), /prop must land within the shot/);
});

test('validates timed root travel for a rigged walker and syncs its walk action', () => {
  const doc = baseDoc();
  const asset = 'kenney/mini-dungeon/character-human';
  doc.characters[0].asset = asset;
  doc.shots[0].cast[0].action = 'walk';
  doc.shots[0].cast[0].travel = { to: [1.4, 0, -0.5], startAt: 0.4, duration: 2.2 };
  const result = validateUSS(doc, { assetIds: new Set([asset]) });
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.deepStrictEqual(result.value.shots[0].cast[0].travel, {
    to: [1.4, 0, -0.5], startAt: 0.4, duration: 2.2,
  });
  assert.strictEqual(result.value.shots[0].cast[0].actionAt, 0.4);
});

test('validates timed root travel for a sprite walker without a rigged asset', () => {
  const doc = baseDoc();
  doc.shots[0].cast[0].action = 'walk';
  doc.shots[0].cast[0].travel = { to: [1.4, 0, -0.5], startAt: 0.4, duration: 2.2 };
  const result = validateUSS(doc);
  assert.ok(result.ok, JSON.stringify(result.errors));
  assert.deepStrictEqual(result.value.shots[0].cast[0].travel, {
    to: [1.4, 0, -0.5], startAt: 0.4, duration: 2.2,
  });
  assert.strictEqual(result.value.shots[0].cast[0].actionAt, 0.4);
});

test('rejects sprite travel without a travel action or with a path beyond the shot', () => {
  const doc = baseDoc();
  doc.shots[0].cast[0].travel = { to: [1, 0, 0], startAt: 0.4, duration: 2 };
  const invalidAction = validateUSS(doc);
  assert.strictEqual(invalidAction.ok, false);
  assert.match(invalidAction.errors.map(error => error.message).join('\n'), /root travel requires the walk or ski action/);

  doc.shots[0].cast[0].action = 'walk';
  doc.shots[0].cast[0].travel = { to: [1, 0, 0], startAt: 2, duration: 2 };
  const invalidPath = validateUSS(doc);
  assert.strictEqual(invalidPath.ok, false);
  assert.match(invalidPath.errors.map(error => error.message).join('\n'), /travel must finish within the shot/);

  doc.characters[0].asset = 'kenney/mini-dungeon/character-human';
  doc.shots[0].cast[0].travel = { to: [1, 0, 0], startAt: 0.4, duration: 2 };
  doc.shots[0].cast[0].actionAt = 0.8;
  const mismatch = validateUSS(doc);
  assert.strictEqual(mismatch.ok, false);
  assert.match(mismatch.errors.map(error => error.message).join('\n'), /travel startAt must match actionAt/);
});

