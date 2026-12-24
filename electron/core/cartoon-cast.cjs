'use strict';

const { getCodeBuiltCharacter } = require('./code-built-characters.cjs');

function colorHex(color) {
  const values = Array.isArray(color) ? color : [0.55, 0.38, 0.28];
  return `#${values.map(value => Math.max(0, Math.min(255, Math.round(value * 255))).toString(16).padStart(2, '0')).join('')}`;
}

function characterElement(character, entry, shotId) {
  const [x, y, z] = entry.at || [0, 0, 0];
  const face = Number(entry.face) || 0;
  const scale = Number(character.scale) || 1;
  const action = entry.action || 'idle';
  const actionAt = entry.travel?.startAt ?? (Number(entry.actionAt) || 0);
  const codeCharacter = getCodeBuiltCharacter(character.asset);
  const model = typeof character.asset === 'string' && character.asset.length > 0 && !codeCharacter;
  const element = {
    id: `${shotId}-${character.id}-${codeCharacter ? 'code' : model ? 'model' : 'sprite'}`,
    type: codeCharacter ? 'code-character' : model ? 'model' : 'sprite-character',
    position: [x, y, z],
    scale: [scale, scale, scale],
    color: colorHex(character.shirt),
    skin: colorHex(character.skin),
    action,
    actionAt,
    travel: entry.travel,
  };

  if (codeCharacter) {
    element.asset = character.asset;
    element.characterPreset = codeCharacter.preset;
    element.rotation = [0, face * Math.PI / 180, 0];
    element.facing = Math.sign(Math.sin(face * Math.PI / 180));
    element.mood = entry.mood || 'neutral';
    const controls = entry.controls || character.controls;
    if (Array.isArray(controls)) element.controls = controls;
  } else if (model) {
    element.asset = character.asset;
    element.rotation = [0, face * Math.PI / 180, 0];
  } else {
    element.mood = entry.mood || 'neutral';
    element.facing = Math.sign(Math.sin(face * Math.PI / 180));
  }

  return element;
}

module.exports = { characterElement };
