'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cartoonThreeScene } = require('./cartoon-scene.cjs');

test('continues rendering a legacy alpine scene for existing projects', () => {
  const uss = {
    characters: [{ id: 'nia', name: 'Nia', shirt: [0.2, 0.48, 0.62], skin: [0.94, 0.72, 0.57], scale: 1 }],
    environments: [{ id: 'mountain', kind: 'alpine' }],
    shots: [{
      id: 's01',
      start: 0,
      end: 4,
      environment: 'mountain',
      camera: {
        path: [
          { at: 0, position: [0, 7, 18], target: [0, 2, 0] },
          { at: 4, position: [1, 5, 12], target: [1, 1, -3] },
        ],
      },
      cast: [{
        character: 'nia',
        at: [0, 0, 5],
        mood: 'smile',
        action: 'ski',
        actionAt: 0.25,
        travel: { to: [1.5, 0, 0], startAt: 0.25, duration: 3.5 },
      }],
    }],
  };

  const scene = cartoonThreeScene(uss);
  const shot = scene.shots[0];
  const skier = shot.elements.find(element => element.id === 's01-nia-sprite');

  assert.strictEqual(scene.kit, 'three-uss');
  assert.strictEqual(shot.background, '#9badc1');
  assert.strictEqual(shot.floorTexture, 'snow');
  assert.ok(shot.elements.some(element => element.id === 's01-lodge-body'));
  assert.ok(shot.elements.some(element => element.id === 's01-clock-face'));
  assert.strictEqual(skier.type, 'sprite-character');
  assert.strictEqual(skier.action, 'ski');
  assert.deepStrictEqual(skier.travel, { to: [1.5, 0, 0], startAt: 0.25, duration: 3.5 });
  assert.strictEqual(shot.camera.path.length, 2);
});

test('maps the supplied Teal Friend id to its app-native code-character preset', () => {
  const scene = cartoonThreeScene({
    characters: [{ id: 'teal', name: 'Teal Friend', asset: 'creatorize/teal-friend', scale: 1 }],
    environments: [{ id: 'mountain', kind: 'alpine' }],
    shots: [{
      id: 's02',
      start: 0,
      end: 4,
      environment: 'mountain',
      camera: 'wide',
      cast: [{
        character: 'teal',
        at: [0, 0, 6],
        mood: 'worried',
        action: 'wave',
        actionAt: 0.25,
        travel: { to: [1, 0, -1], startAt: 0.25, duration: 3.5 },
      }],
    }],
  });
  const friend = scene.shots[0].elements.find(element => element.id === 's02-teal-code');

  assert.strictEqual(friend.type, 'code-character');
  assert.strictEqual(friend.characterPreset, 'teal-friend');
  assert.strictEqual(friend.asset, 'creatorize/teal-friend');
  assert.strictEqual(friend.action, 'wave');
});

test('maps a supplied-reference city set and lighting variant into the shared Three.js scene', () => {
  const scene = cartoonThreeScene({
    characters: [],
    environments: [{ id: 'street', kind: 'city-street' }],
    shots: [{
      id: 's03',
      start: 0,
      end: 3,
      environment: 'street',
      lighting: 'rain',
      camera: 'wide',
      cast: [],
    }],
  });
  const shot = scene.shots[0];

  assert.strictEqual(shot.lighting, 'rain');
  assert.strictEqual(shot.background, '#63747c');
  assert.strictEqual(shot.floorColor, '#4b5a5f');
  assert.strictEqual(shot.floorTexture, undefined);
  assert.ok(shot.elements.some(element => element.id === 's03-taxi-body'));
  assert.ok(shot.elements.some(element => element.id === 's03-store-window-left'));
});
