'use strict';

const ACTIONS = Object.freeze([
  'idle', 'talk', 'walk', 'wave', 'sit_down', 'jolt', 'blink',
]);
const CONTROLS = 'mood, gaze, body/head rotation, hand/foot positions, root offset';

const CODE_BUILT_CHARACTERS = Object.freeze([
  {
    id: 'creatorize/teal-friend',
    name: 'Teal Friend',
    preset: 'teal-friend',
    source: 'Creatorize',
    pack: 'Code-built Friends',
    kind: 'character',
    format: 'procedural',
    procedural: true,
    skinned: false,
    actions: ACTIONS,
    controls: CONTROLS,
  },
  {
    id: 'creatorize/stripe-friend',
    name: 'Stripe Friend',
    preset: 'stripe-friend',
    source: 'Creatorize',
    pack: 'Code-built Friends',
    kind: 'character',
    format: 'procedural',
    procedural: true,
    skinned: false,
    actions: ACTIONS,
    controls: CONTROLS,
  },
  {
    id: 'creatorize/sash-friend',
    name: 'Sash Friend',
    preset: 'sash-friend',
    source: 'Creatorize',
    pack: 'Code-built Friends',
    kind: 'character',
    format: 'procedural',
    procedural: true,
    skinned: false,
    actions: ACTIONS,
    controls: CONTROLS,
  },
]);

const CHARACTERS_BY_ID = new Map(CODE_BUILT_CHARACTERS.map(character => [character.id, character]));

function getCodeBuiltCharacter(id) {
  return typeof id === 'string' ? CHARACTERS_BY_ID.get(id) || null : null;
}

function isCodeBuiltCharacter(id) {
  return !!getCodeBuiltCharacter(id);
}

function supportsCodeBuiltAction(id, action) {
  const character = getCodeBuiltCharacter(id);
  return !!character && character.actions.includes(action);
}

module.exports = {
  CODE_BUILT_CHARACTERS,
  getCodeBuiltCharacter,
  isCodeBuiltCharacter,
  supportsCodeBuiltAction,
};