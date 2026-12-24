'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ENVIRONMENT_KINDS, buildProvidedEnvironment } = require('./provided-environments.cjs');

test('builds deterministic geometry for every supplied-reference environment', () => {
  for (const kind of ENVIRONMENT_KINDS) {
    const first = buildProvidedEnvironment(kind, 's01');
    const second = buildProvidedEnvironment(kind, 's01');
    assert.deepStrictEqual(first, second, kind);
    assert.ok(first.elements.every(element => element.id.startsWith('s01-')), kind);
    assert.ok(first.elements.every(element => ['box', 'sphere', 'cylinder', 'cone'].includes(element.type)), kind);
    assert.match(first.background, /^#[0-9a-f]{6}$/i, kind);
  }
});

test('applies lighting-sheet variants while keeping shared set geometry in place', () => {
  const daylight = buildProvidedEnvironment('city-street', 's01', 'daylight');
  const rain = buildProvidedEnvironment('city-street', 's01', 'rain');
  const snow = buildProvidedEnvironment('city-street', 's01', 'snow');

  const geometry = elements => elements
    .filter(element => !element.id.includes('snow-on-'))
    .map(({ id, type, position, scale }) => ({ id, type, position, scale }));
  assert.deepStrictEqual(geometry(rain.elements), geometry(daylight.elements));
  assert.notStrictEqual(
    rain.elements.find(element => element.id.endsWith('-road')).color,
    daylight.elements.find(element => element.id.endsWith('-road')).color,
  );
  assert.ok(snow.elements.some(element => element.id.endsWith('-snow-on-awning')));
  assert.strictEqual(snow.floorTexture, undefined);
  assert.strictEqual(snow.floorColor, '#d9e1e4');
  assert.notStrictEqual(rain.background, daylight.background);
  assert.notStrictEqual(snow.background, daylight.background);
});

test('rejects unknown environment ids rather than silently returning an empty scene', () => {
  assert.throws(() => buildProvidedEnvironment('mountain', 's01'), /Unknown provided-reference environment/);
});
