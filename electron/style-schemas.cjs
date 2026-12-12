'use strict';

// Scene schemas for agent-authored builds. The schema mirrors what each style's
// renderer can actually draw: unsupported values are rejected, not guessed.
// Sources: docs/CHANNEL-STYLES.md (channel frame study).

// Stickman renderer vocabulary (src/style-renderers/stickman.ts), from the
// stickman channel recipe: minimal face moods, shot focus, cinematic locations.
const STICKMAN_MOODS = Object.freeze(['neutral', 'worried', 'smile', 'shocked', 'sad', 'angry']);
const STICKMAN_FOCUS = Object.freeze(['wide', 'medium', 'close']);
const STICKMAN_LOCATIONS = Object.freeze(['city-dusk', 'window-night', 'office', 'street']);

const STYLE_RULES = {
  stickman: [
    'Black sphere-head stickman, minimal expressive face, suited body; orange rim glow behind the head.',
    'Blurred cinematic backdrops (city dusk, apartment window at night, office, rainy street); heavy bokeh; camera never holds still.',
    'Simulator/time-loop premises work best; game-style HUD counters may appear.',
    'One idea per scene; the narration text is the headline and is word-synced, so it is never rewritten.',
    'Vary shot focus (wide/medium/close) and change location as the story moves.',
  ].join(' '),
};

function jsonContract(style) {
  if (style !== 'stickman') throw new Error(`No agent schema for ${style}.`);
  return [
    'Return ONLY a JSON object, no prose, no markdown fences:',
    '{"title":string, "beats":[{"mood":string, "focus":string, "location":string}]}',
    `"mood" is one of: ${STICKMAN_MOODS.join(', ')}.`,
    `"focus" is one of: ${STICKMAN_FOCUS.join(', ')}.`,
    `"location" is one of: ${STICKMAN_LOCATIONS.join(', ')}.`,
    '"beats" must have exactly one entry per provided scene, in order.',
  ].join('\n');
}

function normalizeText(value) { return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

// Validates an agent-authored plan against the sentences it must cover.
// Timing is snapped by the caller to measured sentence spans, so only ordering,
// count and vocabulary are checked here.
function validateAgentBeats(style, raw, sentences) {
  const issues = [];
  if (!raw || typeof raw !== 'object') return { ok: false, issues: ['The assistant did not return an object.'] };
  if (typeof raw.title !== 'string' || !raw.title.trim()) issues.push('Missing plan title.');
  if (!Array.isArray(raw.beats)) return { ok: false, issues: ['The assistant did not return a beats array.'] };
  if (raw.beats.length !== sentences.length) issues.push(`Expected one beat per scene (${sentences.length}); got ${raw.beats.length}.`);
  const moods = new Set(STICKMAN_MOODS), focus = new Set(STICKMAN_FOCUS), locs = new Set(STICKMAN_LOCATIONS);
  raw.beats.forEach((beat, index) => {
    if (!beat || typeof beat !== 'object') { issues.push(`Beat ${index + 1} is not an object.`); return; }
    if (beat.mood !== undefined && !moods.has(String(beat.mood))) issues.push(`Beat ${index + 1} mood "${beat.mood}" is outside the renderer vocabulary.`);
    if (beat.focus !== undefined && !focus.has(String(beat.focus))) issues.push(`Beat ${index + 1} focus "${beat.focus}" is unsupported.`);
    if (beat.location !== undefined && !locs.has(String(beat.location))) issues.push(`Beat ${index + 1} location "${beat.location}" is unknown.`);
  });
  return { ok: issues.length === 0, issues };
}

module.exports = { STICKMAN_MOODS, STICKMAN_FOCUS, STICKMAN_LOCATIONS, STYLE_RULES, jsonContract, validateAgentBeats, normalizeText };
