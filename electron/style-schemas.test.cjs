'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { validateAgentBeats, STICKMAN_MOODS, jsonContract, normalizeText } = require('./style-schemas.cjs');

test('agent beats matching sentence count with known vocabulary pass', () => {
  const sentences = ['First sentence.', 'Second sentence.'];
  const raw = { title: 'A Story', beats: [{ mood: 'worried', focus: 'wide', location: 'city-dusk' }, { mood: 'smile', focus: 'close', location: 'office' }] };
  const result = validateAgentBeats('stickman', raw, sentences);
  assert.deepStrictEqual(result, { ok: true, issues: [] });
});

test('beat count must match sentence count', () => {
  const result = validateAgentBeats('stickman', { title: 'T', beats: [{ mood: 'neutral' }] }, ['One.', 'Two.']);
  assert.strictEqual(result.ok, false);
  assert.ok(result.issues.some(issue => /one beat per scene/.test(issue)));
});

test('unknown device and action are rejected with the vocabulary named', () => {
  const result = validateAgentBeats('stickman', { title: 'T', beats: [{ mood: 'explosion', focus: 'sideways' }] }, ['One.']);
  assert.strictEqual(result.ok, false);
  assert.ok(result.issues.some(issue => /explosion/.test(issue)));
  assert.ok(result.issues.some(issue => /sideways/.test(issue)));
});

test('non-object and missing beats arrays fail cleanly', () => {
  assert.strictEqual(validateAgentBeats('stickman', null, ['One.']).ok, false);
  assert.strictEqual(validateAgentBeats('stickman', { title: 'T' }, ['One.']).ok, false);
});

test('json contract names the full device vocabulary', () => {
  const contract = jsonContract('stickman');
  for (const mood of STICKMAN_MOODS) assert.ok(contract.includes(mood));
  assert.throws(() => jsonContract('unknown-style'));
});

test('normalizeText strips punctuation and case', () => {
  assert.strictEqual(normalizeText('Hello, WORLD!'), 'hello world');
});
