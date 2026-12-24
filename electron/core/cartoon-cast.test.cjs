'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { characterElement } = require('./cartoon-cast.cjs');

test('turns an automatically selected library character into a rigged model element', () => {
  const element = characterElement(
    { id: 'mira', name: 'Mira', asset: 'kaykit/adventures/knight', shirt: [0.8, 0.2, 0.1], skin: [1, 0.8, 0.6], scale: 1.1 },
    { character: 'mira', at: [1, 0, -2], face: 90, action: 'walk', actionAt: 0.4, travel: { to: [2, 0, -2], startAt: 0.4, duration: 1.2 } },
    's01',
  );

  assert.strictEqual(element.type, 'model');
  assert.strictEqual(element.id, 's01-mira-model');
  assert.strictEqual(element.asset, 'kaykit/adventures/knight');
  assert.deepStrictEqual(element.position, [1, 0, -2]);
  assert.deepStrictEqual(element.scale, [1.1, 1.1, 1.1]);
  assert.deepStrictEqual(element.rotation, [0, Math.PI / 2, 0]);
  assert.strictEqual(element.action, 'walk');
  assert.strictEqual(element.actionAt, 0.4);
  assert.deepStrictEqual(element.travel, { to: [2, 0, -2], startAt: 0.4, duration: 1.2 });
});

test('turns a selected code-built character into a procedurally controlled element', () => {
  const controls = [{ at: 0, mood: 'smile', rightHand: [0.5, 1.3, 0] }];
  const element = characterElement(
    { id: 'mira', name: 'Mira', asset: 'creatorize/teal-friend', scale: 1.1 },
    { character: 'mira', at: [1, 0, -2], face: 90, action: 'idle', mood: 'smile', controls },
    's01',
  );

  assert.strictEqual(element.type, 'code-character');
  assert.strictEqual(element.id, 's01-mira-code');
  assert.strictEqual(element.characterPreset, 'teal-friend');
  assert.strictEqual(element.asset, 'creatorize/teal-friend');
  assert.deepStrictEqual(element.controls, controls);
  assert.deepStrictEqual(element.rotation, [0, Math.PI / 2, 0]);
});

test('keeps the original character fallback when no library asset is selected', () => {
  const element = characterElement(
    { id: 'nico', name: 'Nico', shirt: [0.8, 0.2, 0.1], skin: [1, 0.8, 0.6] },
    { character: 'nico', at: [0, 0, 0], face: -90, mood: 'smile', action: 'idle' },
    's02',
  );

  assert.strictEqual(element.type, 'sprite-character');
  assert.strictEqual(element.id, 's02-nico-sprite');
  assert.strictEqual(element.facing, -1);
  assert.strictEqual(element.mood, 'smile');
  assert.strictEqual('asset' in element, false);
});
