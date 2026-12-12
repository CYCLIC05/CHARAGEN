'use strict';

// Renderer-independent authored story data. Unsupported actions are reported,
// not silently replaced by unrelated animations.
const VERSION = 1;
const STYLES = new Set(['roblox-shorts', 'arcade-motiongraphics', 'motion-graphics-v3', 'stickman', 'roblox-3d', 'pixel-art', 'vox-collage', 'flat-explainer']);
const ACTIONS = new Set(['hold', 'walk', 'run', 'point', 'wave', 'sit', 'react', 'show', 'move', 'attach', 'detach']);
const idPattern = /^[a-z][a-z0-9-]{0,63}$/;

function validateStory(story) {
  const issues = [];
  if (!story || typeof story !== 'object') return ['Story must be an object.'];
  if (story.version !== VERSION) issues.push('Unsupported story version.');
  if (!STYLES.has(story.style)) issues.push('Unknown style.');
  if (!Number.isFinite(story.duration) || story.duration <= 0) issues.push('Duration must be positive.');
  if (!Array.isArray(story.characters)) issues.push('Characters must be an array.');
  if (!Array.isArray(story.props)) issues.push('Props must be an array.');
  const cast = Array.isArray(story.characters) ? story.characters : [];
  const props = Array.isArray(story.props) ? story.props : [];
  const ids = new Set();
  for (const entry of [...cast, ...props]) {
    if (!entry || typeof entry.id !== 'string' || !idPattern.test(entry.id)) issues.push('Each character and prop needs a valid stable id.');
    else if (ids.has(entry.id)) issues.push(`Duplicate id: ${entry.id}.`);
    else ids.add(entry.id);
  }
  const characters = new Set(cast.map(x => x?.id));
  const objects = new Set(props.map(x => x?.id));
  const beats = Array.isArray(story.beats) ? story.beats : [];
  if (!beats.length) issues.push('At least one beat is required.');
  let previousEnd = 0;
  for (const [index, beat] of beats.entries()) {
    const label = `Beat ${index + 1}`;
    if (!beat || !Number.isFinite(beat.start) || !Number.isFinite(beat.end) || beat.start < 0 || beat.end <= beat.start || beat.end > story.duration) {
      issues.push(`${label} has invalid timing.`); continue;
    }
    if (beat.start < previousEnd) issues.push(`${label} overlaps the previous beat.`);
    previousEnd = beat.end;
    if (!Array.isArray(beat.actions)) { issues.push(`${label} needs an actions array.`); continue; }
    for (const action of beat.actions) {
      if (!action || !ACTIONS.has(action.type)) { issues.push(`${label} has an unsupported action.`); continue; }
      if (action.actor && !characters.has(action.actor)) issues.push(`${label} references unknown character ${action.actor}.`);
      if (action.prop && !objects.has(action.prop)) issues.push(`${label} references unknown prop ${action.prop}.`);
      if (['attach','detach'].includes(action.type) && (!action.actor || !action.prop)) issues.push(`${label} attachment needs an actor and prop.`);
      if (action.at !== undefined && (!Number.isFinite(action.at) || action.at < beat.start || action.at >= beat.end)) issues.push(`${label} action is outside its beat.`);
    }
  }
  return issues;
}

function assertStory(story) {
  const issues = validateStory(story);
  if (issues.length) throw new Error(issues.join(' '));
  return story;
}

module.exports = { VERSION, STYLES, ACTIONS, validateStory, assertStory };
