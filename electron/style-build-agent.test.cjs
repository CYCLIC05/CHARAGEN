'use strict';

const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const ai = require('./ai.cjs');
const agent = require('./style-build-agent.cjs');

const TMP = os.tmpdir();

const WORDS = [
  { text: 'Hello', start: 0, end: 0.5 }, { text: 'world', start: 0.5, end: 1 }, { text: 'today.', start: 1, end: 1.5 },
  { text: 'The', start: 1.5, end: 1.8 }, { text: 'market', start: 1.8, end: 2.4 }, { text: 'reopened.', start: 2.4, end: 3 },
];
const PROJECT = { title: 'Test Film', topic: 'test', script: 'Hello world today. The market reopened.', format: 'vertical', timing: { source: 'test', duration: 3, words: WORDS } };

test('agent build snaps beats to measured sentence spans and passes vocabulary through', async () => {
  const originalRun = ai.runAI, originalExists = ai.commandExists;
  ai.runAI = async () => JSON.stringify({ title: 'A Small Film', beats: [{ mood: 'worried', focus: 'wide', location: 'city-dusk' }, { mood: 'smile', focus: 'close', location: 'office' }] });
  ai.commandExists = () => true;
  try {
    const scene = await agent.buildStyleScene('Stickman', PROJECT, 3, TMP, () => {});
    assert.strictEqual(scene.style, 'stickman');
    assert.strictEqual(scene.shots.length, 2);
    assert.strictEqual(scene.plan.beats[0].mood, 'worried');
    assert.strictEqual(scene.plan.beats[0].start, 0);
    assert.strictEqual(scene.plan.beats[1].text, 'The market reopened.');
    assert.ok(scene.plan.beats[1].end <= 3);
    assert.strictEqual(scene.plan.beats[0].actions.length, 1);
    assert.strictEqual(scene.shots[1].narration, 'The market reopened.');
  } finally { ai.runAI = originalRun; ai.commandExists = originalExists; }
});

test('agent build rejects assistant output outside the renderer vocabulary', async () => {
  const originalRun = ai.runAI, originalExists = ai.commandExists;
  ai.runAI = async () => JSON.stringify({ title: 'T', beats: [{ mood: 'explosion' }, { mood: 'smile', focus: 'wide', location: 'office' }] });
  ai.commandExists = () => true;
  try {
    await assert.rejects(() => agent.buildStyleScene('Stickman', PROJECT, 3, TMP, () => {}), /outside the renderer vocabulary/);
  } finally { ai.runAI = originalRun; ai.commandExists = originalExists; }
});

test('supports() is limited to styles with a schema and an available CLI', () => {
  assert.strictEqual(agent.supports('Stickman', 'definitely-not-installed'), false);
  assert.strictEqual(agent.supports('Documentary Depth', 'codex'), false);
});
