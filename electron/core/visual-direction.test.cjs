'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { readPromptGuidance } = require('./visual-direction.cjs');

const appRoot = path.resolve(__dirname, '../..');

test('loads the script hook guidance used by the desktop prompt', () => {
  const guidance = readPromptGuidance('hooks', appRoot);
  assert.match(guidance, /concrete visual situation/);
  assert.match(guidance, /do not invent facts/);
});

test('loads directing guidance and fails explicitly when its packaged resource is missing', () => {
  const guidance = readPromptGuidance('scene', appRoot);
  assert.match(guidance, /causes and consequences/);
  assert.match(guidance, /Pan\/orbit controls and automatic tracking remain unsupported/);
  assert.throws(() => readPromptGuidance('scene', path.join(appRoot, 'missing-app')), /ENOENT/);
});

test('rejects unknown prompt sections instead of silently omitting guidance', () => {
  assert.throws(() => readPromptGuidance('unknown', appRoot), /Unknown visual-direction prompt section/);
});
