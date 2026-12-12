'use strict';

// Scene builders for the channel-derived styles (docs/CHANNEL-STYLES.md).
// Deterministic fallbacks: the agent path (style-build-agent.cjs) art-directs
// when a CLI is available; this planner guarantees a renderable scene either way.

const IDS = Object.freeze({
  'Stick Stories': 'stickman',
  'Roblox Story Shorts': 'roblox-3d',
  'Pixel Art': 'pixel-art',
  'Vox Collage': 'vox-collage',
  'Flat Explainer': 'flat-explainer',
});

// Channel recipe (stickman-xj1W): black sphere-head stickman with a minimal
// expressive face, rim-lit against blurred cinematic backdrops, game-style HUD
// counters, simulator/time-loop premises. Focus varies wide/medium/close; the
// camera never holds still.
const MOODS = ['neutral', 'worried', 'smile', 'shocked', 'sad', 'angry'];
const LOCATIONS = [
  { id: 'city-dusk', label: 'CITY / DUSK' },
  { id: 'window-night', label: 'APARTMENT / NIGHT' },
  { id: 'office', label: 'OFFICE / DAY' },
  { id: 'street', label: 'STREET / RAIN' },
];

function moodFor(text, index) {
  const t = text.toLowerCase();
  if (/loop|again|repeat|same|forever|every day/.test(t)) return 'worried';
  if (/sudden|crash|break|die|what|error|wrong|glitch/.test(t)) return 'shocked';
  if (/win|free|escape|finally|love|happy|together/.test(t)) return 'smile';
  if (/lost|alone|gone|never|cry|goodbye/.test(t)) return 'sad';
  if (/angry|fight|hate|revenge|blame/.test(t)) return 'angry';
  return MOODS[index % 2 === 0 ? 0 : 1];
}

function splitStory(script) {
  const lines = String(script || '').replace(/\r/g, '').split(/\n+/).flatMap(line => line.split(/(?<=[.!?])\s+/)).map(x => x.trim()).filter(Boolean);
  return lines.length ? lines : [String(script || '').trim()].filter(Boolean);
}

function buildStickmanScene(project, duration) {
  const sentences = splitStory(project.script);
  if (!sentences.length) throw new Error('Add the narration script before building this style.');
  const words = (project.timing?.words || []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  const durationSeconds = Math.max(1, Number(duration) || Number(project.duration) * 60 || 30);
  const weights = sentences.map(text => Math.max(1, text.split(/\s+/).length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let elapsed = 0;
  const beats = sentences.map((text, index) => {
    const start = elapsed;
    const end = index === sentences.length - 1 ? durationSeconds : elapsed + durationSeconds * weights[index] / totalWeight;
    elapsed = end;
    return {
      id: `beat-${String(index + 1).padStart(2, '0')}`,
      start, end, text,
      mood: moodFor(text, index),
      focus: index % 3 === 2 ? 'close' : index % 3 === 1 ? 'medium' : 'wide',
      location: LOCATIONS[Math.min(LOCATIONS.length - 1, Math.floor(index / Math.max(2, Math.ceil(sentences.length / LOCATIONS.length))))].id,
      actions: [{ type: 'hold', actor: 'figure' }],
    };
  });
  const story = {
    version: 1, style: 'stickman', duration: durationSeconds,
    title: project.title || project.topic,
    characters: [{ id: 'figure' }], props: [{ id: 'hud-counter' }],
    words, beats,
  };
  const { assertStory } = require('./story-model.cjs');
  assertStory(story);
  return {
    kit: 'stickman', style: 'stickman', format: 'vertical',
    duration: durationSeconds, plan: story,
    shots: beats.map(beat => ({
      id: beat.id, title: beat.text.slice(0, 72), duration: Math.max(0.1, beat.end - beat.start),
      background: '#12100e', elements: [], narration: beat.text,
    })),
  };
}

// Roblox 3D (channel recipe, Three.js variant): blocky avatars and suburban
// sets built from primitive elements on the generic Three render path, with
// word-synced captions. Runs without a GPU.
function robloxAvatar(x, z, torso, head = '#f5d7a8') {
  const at = (id, type, position, scale, color) => ({ id, type, position, scale, color });
  return [
    at('torso', 'box', [x, 1.55, z], [0.9, 1.1, 0.5], torso),
    at('arm-l', 'box', [x - 0.62, 1.6, z], [0.3, 1.0, 0.45], torso),
    at('arm-r', 'box', [x + 0.62, 1.6, z], [0.3, 1.0, 0.45], torso),
    at('leg-l', 'box', [x - 0.24, 0.5, z], [0.36, 1.0, 0.45], '#2a3a55'),
    at('leg-r', 'box', [x + 0.24, 0.5, z], [0.36, 1.0, 0.45], '#2a3a55'),
    at('head', 'cylinder', [x, 2.55, z], [0.55, 0.55, 0.5], head),
    at('eye-l', 'box', [x - 0.13, 2.62, z + 0.31], [0.07, 0.09, 0.02], '#17181c'),
    at('eye-r', 'box', [x + 0.13, 2.62, z + 0.31], [0.07, 0.09, 0.02], '#17181c'),
    at('mouth', 'box', [x, 2.42, z + 0.31], [0.18, 0.05, 0.02], '#17181c'),
  ];
}
function buildRobloxScene(project, duration) {
  const sentences = splitStory(project.script);
  if (!sentences.length) throw new Error('Add the narration script before building this style.');
  const words = (project.timing?.words || []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  const durationSeconds = Math.max(1, Number(duration) || Number(project.duration) * 60 || 30);
  const weights = sentences.map(text => Math.max(1, text.split(/\s+/).length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let elapsed = 0;
  const shirts = ['#3a7bd5', '#c94f7c', '#57b06b', '#d69e3a'];
  const beats = sentences.map((text, index) => {
    const start = elapsed;
    const end = index === sentences.length - 1 ? durationSeconds : elapsed + durationSeconds * weights[index] / totalWeight;
    elapsed = end;
    const wide = index % 3 !== 2;
    const elements = [
      ...robloxAvatar(-1.6, 0, shirts[index % shirts.length]),
      ...(index % 2 ? robloxAvatar(1.7, -0.8, shirts[(index + 1) % shirts.length]) : []),
      { id: 'ground', type: 'box', position: [0, -0.4, 0], scale: [14, 0.3, 10], color: '#57a83f' },
      { id: 'house-body', type: 'box', position: [0, 1.6, -4.5], scale: [5, 3.2, 3], color: '#efe6d4' },
      { id: 'house-roof', type: 'box', position: [0, 3.5, -4.5], scale: [5.6, 0.5, 3.6], color: '#8c3b32' },
      { id: 'fence-1', type: 'box', position: [-3, 0.8, 2.5], scale: [4, 0.9, 0.18], color: '#f2f2ec' },
      { id: 'fence-2', type: 'box', position: [3, 0.8, 2.5], scale: [4, 0.9, 0.18], color: '#f2f2ec' },
    ];
    return {
      id: `beat-${String(index + 1).padStart(2, '0')}`,
      start, end, text,
      actor: 'figure', actions: [{ type: index % 2 ? 'point' : 'hold', actor: 'figure' }],
      elements,
      camera: wide ? { position: [0, 5.5, 20], target: [0, 2, -1] } : { position: [2, 4.2, 15], target: [-1, 2.2, 0] },
    };
  });
  const story = {
    version: 1, style: 'roblox-3d', duration: durationSeconds,
    title: project.title || project.topic,
    characters: [{ id: 'figure' }], props: [{ id: 'house' }],
    words, beats,
  };
  const { assertStory } = require('./story-model.cjs');
  assertStory(story);
  return {
    kit: 'roblox-3d', style: 'roblox-3d', format: 'vertical',
    duration: durationSeconds, plan: story,
    shots: beats.map(beat => ({
      id: beat.id, title: beat.text.slice(0, 72), duration: Math.max(0.1, beat.end - beat.start),
      background: '#7ec4ef', camera: beat.camera, elements: beat.elements, narration: beat.text,
    })),
  };
}

// Hi-Bit Documentary (channel recipe): dense high-detail pixel scenes drawn at
// low resolution and upscaled; named things appear on their word. Wide format.
function buildHiBitScene(project, duration) {
  const sentences = splitStory(project.script);
  if (!sentences.length) throw new Error('Add the narration script before building this style.');
  const words = (project.timing?.words || []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  const durationSeconds = Math.max(1, Number(duration) || Number(project.duration) * 60 || 30);
  const weights = sentences.map(text => Math.max(1, text.split(/\s+/).length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let elapsed = 0;
  const beats = sentences.map((text, index) => {
    const start = elapsed;
    const end = index === sentences.length - 1 ? durationSeconds : elapsed + durationSeconds * weights[index] / totalWeight;
    elapsed = end;
    return {
      id: `beat-${String(index + 1).padStart(2, '0')}`,
      start, end, text, actor: 'figure',
      sceneType: ['lab', 'circuit', 'screen'][index % 3],
      focus: index % 3 === 2 ? 'close' : index % 3 === 1 ? 'medium' : 'wide',
      actions: [{ type: 'hold', actor: 'figure' }],
    };
  });
  const story = {
    version: 1, style: 'hi-bit', duration: durationSeconds,
    title: project.title || project.topic,
    characters: [{ id: 'figure' }], props: [{ id: 'facts' }],
    words, beats,
  };
  const { assertStory } = require('./story-model.cjs');
  assertStory(story);
  return {
    kit: 'hi-bit', style: 'hi-bit', format: 'wide',
    duration: durationSeconds, plan: story,
    shots: beats.map(beat => ({
      id: beat.id, title: beat.text.slice(0, 72), duration: Math.max(0.1, beat.end - beat.start),
      background: '#0b1016', elements: [], narration: beat.text,
    })),
  };
}

// Pixel art (their built-in description: "Three.js scenes rendered as crisp
// low-res pixel art"): bright blocky element scenes on the generic Three path;
// the render page downsamples/upsamples for the chunky pixel finish.
function buildElementScene(project, duration, style) {
  const sentences = splitStory(project.script);
  if (!sentences.length) throw new Error('Add the narration script before building this style.');
  const words = (project.timing?.words || []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  const durationSeconds = Math.max(1, Number(duration) || Number(project.duration) * 60 || 30);
  const weights = sentences.map(text => Math.max(1, text.split(/\s+/).length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let elapsed = 0;
  const palettes = [['#e8623c', '#3aa0d8', '#57b06b'], ['#d8a53a', '#7a56c9', '#3aa0d8'], ['#57b06b', '#e8623c', '#d8a53a']];
  const beats = sentences.map((text, index) => {
    const start = elapsed;
    const end = index === sentences.length - 1 ? durationSeconds : elapsed + durationSeconds * weights[index] / totalWeight;
    elapsed = end;
    const pal = palettes[index % palettes.length];
    const elements = [
      { id: 'ground', type: 'box', position: [0, -0.5, 0], scale: [16, 0.4, 12], color: '#57a83f' },
      { id: 'house', type: 'box', position: [-2, 1.4, -4], scale: [2.6, 2.8, 2.6], color: pal[0] },
      { id: 'roof', type: 'cone', position: [-2, 3.6, -4], scale: [2.2, 1.4, 2.2], color: '#8c3b32' },
      { id: 'tree-trunk', type: 'cylinder', position: [2.4, 0.9, -3], scale: [0.4, 1.6, 0.4], color: '#7a5230' },
      { id: 'tree-top', type: 'cone', position: [2.4, 2.6, -3], scale: [1.4, 2.2, 1.4], color: pal[2] },
      { id: 'sun', type: 'sphere', position: [5, 6.5, -8], scale: [1.1, 1.1, 1.1], color: '#ffd45e' },
      { id: 'hero-body', type: 'box', position: [0.4, 1.35, 1.5], scale: [0.9, 1.3, 0.5], color: pal[1] },
      { id: 'hero-head', type: 'box', position: [0.4, 2.45, 1.5], scale: [0.75, 0.7, 0.5], color: '#f5d7a8' },
    ];
    return {
      id: `beat-${String(index + 1).padStart(2, '0')}`,
      start, end, text, actor: 'hero',
      actions: [{ type: 'hold', actor: 'hero' }],
      elements,
      camera: { position: [index % 2 ? 2.5 : -2.5, 4.2, 12], target: [0, 2, -1] },
    };
  });
  const story = {
    version: 1, style, duration: durationSeconds,
    title: project.title || project.topic,
    characters: [{ id: 'hero' }], props: [{ id: 'house' }],
    words, beats,
  };
  const { assertStory } = require('./story-model.cjs');
  assertStory(story);
  return {
    kit: style, style, format: 'vertical',
    duration: durationSeconds, plan: story,
    shots: beats.map(beat => ({
      id: beat.id, title: beat.text.slice(0, 72), duration: Math.max(0.1, beat.end - beat.start),
      background: '#7ec4ef', camera: beat.camera, elements: beat.elements, narration: beat.text,
    })),
  };
}

// Broadsheet/flat board styles (Vox collage: "newspaper cut-out collage
// explainers on one broadsheet page"; Flat explainer: "bright flat-vector
// science explainers with your own character"): the renderer reads beats and
// draws scene vocabulary from a small per-style kit; planners only cut timing.
function buildBoardScene(project, duration, style) {
  const sentences = splitStory(project.script);
  if (!sentences.length) throw new Error('Add the narration script before building this style.');
  const words = (project.timing?.words || []).map(word => ({ text: word.text, start: word.start, end: word.end }));
  const durationSeconds = Math.max(1, Number(duration) || Number(project.duration) * 60 || 30);
  const weights = sentences.map(text => Math.max(1, text.split(/\s+/).length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let elapsed = 0;
  const beats = sentences.map((text, index) => {
    const start = elapsed;
    const end = index === sentences.length - 1 ? durationSeconds : elapsed + durationSeconds * weights[index] / totalWeight;
    elapsed = end;
    return {
      id: `beat-${String(index + 1).padStart(2, '0')}`,
      start, end, text, actor: 'host',
      layout: style === 'vox-collage' ? ['headline', 'cutout', 'stat', 'quote'][index % 4] : ['intro', 'diagram', 'character', 'result'][index % 4],
      actions: [{ type: 'hold', actor: 'host' }],
    };
  });
  const story = {
    version: 1, style, duration: durationSeconds,
    title: project.title || project.topic,
    characters: [{ id: 'host' }], props: [{ id: 'board' }],
    words, beats,
  };
  const { assertStory } = require('./story-model.cjs');
  assertStory(story);
  return {
    kit: style, style, format: 'vertical',
    duration: durationSeconds, plan: story,
    shots: beats.map(beat => ({
      id: beat.id, title: beat.text.slice(0, 72), duration: Math.max(0.1, beat.end - beat.start),
      background: style === 'vox-collage' ? '#efe7d8' : '#f7f4ec', elements: [], narration: beat.text,
    })),
  };
}

function buildStyleScene(styleName, project, duration) {
  const style = IDS[styleName];
  if (!style) throw new Error(`No pipeline is registered for ${styleName} yet. See docs/CHANNEL-STYLES.md for the catalog.`);
  if (style === 'stickman') return buildStickmanScene(project, duration);
  if (style === 'roblox-3d') return buildRobloxScene(project, duration);
  if (style === 'pixel-art') return buildElementScene(project, duration, 'pixel-art');
  if (style === 'vox-collage') return buildBoardScene(project, duration, 'vox-collage');
  if (style === 'flat-explainer') return buildBoardScene(project, duration, 'flat-explainer');
  throw new Error(`No builder for ${style}.`);
}

module.exports = { IDS, buildStyleScene, splitStory, moodFor, LOCATIONS };
