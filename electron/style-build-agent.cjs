'use strict';

// Agent-authored scene builds: the configured CLI assistant art-directs each
// scene within the style renderer's real vocabulary. Timing stays local and
// deterministic - beats are snapped to measured word timings, never to model
// guesses. Falls back to the keyword planner when no assistant is configured
// or its output fails validation.

const fs = require('node:fs');
const path = require('node:path');
const ai = require('./ai.cjs');
const { sentenceSpans } = require('./style-plan.cjs');
const schemas = require('./style-schemas.cjs');

// Styles with an agent schema. Editorial first; extend as renderers gain schemas.
const AGENT_STYLES = Object.freeze({
  'Stickman': 'stickman',
});

function scriptSentences(script) {
  const lines = String(script || '').replace(/\r/g, '').split(/\n+/).flatMap(line => line.split(/(?<=[.!?])\s+/)).map(x => x.trim()).filter(Boolean);
  return lines.length ? lines : [String(script || '').trim()].filter(Boolean);
}

function supports(styleName, provider) {
  if (!AGENT_STYLES[styleName]) return false;
  return ai.commandExists(String(provider || 'codex'));
}

function providerName(provider) { return String(provider || 'codex'); }

// Same tolerant JSON extraction the pack stage uses (electron/main.cjs).
function extractJson(text) {
  const clean = String(text || '').trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch {}
  const start = clean.indexOf('{'), end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
  throw new Error('no JSON object found in the response');
}

// Builds the scene for a local style using the assistant for art direction.
// Throws on validation failure so the caller can fall back to the planner.
async function buildStyleScene(styleName, project, duration, dir, onLog = () => {}, provider) {
  const styleKey = AGENT_STYLES[styleName];
  if (!styleKey) throw new Error(`${styleName} has no agent build schema.`);
  const words = (project.timing?.words || []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  if (!words.length) throw new Error('Word timing is missing; clean and time the voiceover before building.');
  const sentences = scriptSentences(project.script);
  const spans = sentenceSpans(words, sentences);
  const durationSeconds = Math.max(1, Number(duration) || 30);

    const scenes = spans.map((span, index) => `${index + 1}. [${span.start.toFixed(2)}s - ${span.end.toFixed(2)}s] ${sentences[index]}`);
  const prompt = [
    `You are the scene planner for a local ${styleName} video renderer. The narration audio is already recorded; every scene's on-screen text is its spoken sentence, word-synced. Your job is art direction only.`,
    '',
    `Style rules: ${schemas.EDITORIAL_RULES}`,
    'The renderer draws a fixed set of evidence devices; choose one per scene.',
    '',
    'Scenes, in order, with their measured narration windows:',
    scenes.join('\n'),
    '',
    schemas.jsonContract(styleKey),
    'Choose devices that visually prove each sentence and vary across the film; repeat a device only when the story returns to it.',
  ].filter(Boolean).join('\n');

  onLog(`Asking ${providerName(provider)} to art-direct ${sentences.length} scenes with the supplied ${styleName} rules…\n`);
  const raw = await ai.runAI(providerName(provider), prompt, dir, onLog);
  let plan;
  try { plan = extractJson(raw); } catch (error) { throw new Error(`Assistant output was not JSON: ${error.message}`); }
  const check = schemas.validateAgentBeats(styleKey, plan, sentences);
  if (!check.ok) throw new Error(`Assistant scene plan failed validation: ${check.issues.join(' ')}`);

  const beats = spans.map((span, index) => {
    const choice = plan.beats[index] || {};
    const beat = {
      id: `beat-${String(index + 1).padStart(2, '0')}`,
      start: span.start, end: Math.min(span.end, durationSeconds),
      text: sentences[index],
      
      actor: 'figure',
      actions: [{ type: 'hold', actor: 'figure' }],
    };
    if (choice.mood) beat.mood = String(choice.mood);
    if (choice.focus) beat.focus = String(choice.focus);
    if (choice.location) beat.location = String(choice.location);
    return beat;
  });
  // Guard against spans that rounding pushed past the duration or out of order.
  for (let i = 0; i < beats.length; i++) {
    if (beats[i].end <= beats[i].start) beats[i].end = Math.min(durationSeconds, beats[i].start + 0.5);
  }
  const story = {
    version: 1, style: 'stickman', duration: durationSeconds,
    title: typeof plan.title === 'string' && plan.title.trim() ? plan.title.trim().slice(0, 80) : (project.title || project.topic),
    characters: [{ id: 'figure' }], props: [{ id: 'hud-counter' }],
    words, beats,
  };
  const { assertStory } = require('./story-model.cjs');
  assertStory(story);
  const backgrounds = ['#12100e'];
  return {
    kit: 'stickman', style: 'stickman',
    format: 'vertical',
    duration: durationSeconds, plan: story,
    shots: beats.map((beat, index) => ({
      id: beat.id, title: beat.text.slice(0, 72), duration: Math.max(0.1, beat.end - beat.start),
      background: backgrounds[index % backgrounds.length],
      camera: { position: [0, 4, 12], target: [0, 2, 0] }, elements: [], narration: beat.text,
    })),
  };
}

module.exports = { AGENT_STYLES, supports, buildStyleScene, scriptSentences };
