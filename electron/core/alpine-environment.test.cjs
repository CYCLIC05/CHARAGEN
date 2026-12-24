'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAlpineSet } = require('./alpine-environment.cjs');

test('builds a bounded alpine set from renderable geometry with stable shot ids', () => {
  const elements = createAlpineSet('s01');
  const ids = new Set(elements.map(element => element.id));
  const types = new Set(['box', 'sphere', 'cylinder', 'cone']);

  assert.ok(elements.length > 80 && elements.length < 200);
  assert.strictEqual(ids.size, elements.length);
  assert.ok(elements.some(element => element.id === 's01-lodge-body'));
  assert.ok(elements.some(element => element.id === 's01-clock-face'));
  assert.ok(elements.some(element => element.id === 's01-gondola-shell'));
  assert.ok(elements.some(element => element.id === 's01-trailhead-sign-board'));
  assert.ok(elements.some(element => element.id === 's01-fir-0-0'));
  for (const element of elements) {
    assert.ok(types.has(element.type), element.id);
    assert.ok(element.position.every(Number.isFinite), element.id);
    assert.ok(element.scale.every(Number.isFinite), element.id);
    assert.ok(element.id.startsWith('s01-'), element.id);
  }
});
