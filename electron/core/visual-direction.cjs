'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PROMPT_FILES = Object.freeze({
  hooks: 'SCRIPT-HOOKS.md',
  scene: 'SCENE-DIRECTING.md',
});

function readPromptGuidance(section, appRoot) {
  const file = PROMPT_FILES[section];
  if (!file) throw new Error(`Unknown visual-direction prompt section: ${section}`);
  if (typeof appRoot !== 'string' || !appRoot.trim()) throw new Error('The app root is required to load visual-direction guidance.');
  const guidancePath = path.join(appRoot, 'docs', 'visual-direction', file);
  const guidance = fs.readFileSync(guidancePath, 'utf8').trim();
  if (!guidance) throw new Error(`Visual-direction guidance is empty: ${guidancePath}`);
  return guidance;
}

module.exports = { readPromptGuidance };
