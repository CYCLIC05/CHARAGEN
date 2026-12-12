'use strict';

// Click-to-change editing: the configured assistant patches the scene JSON
// from a plain-language instruction. Durations, word timings and narration are
// protected unless the instruction explicitly asks for them; generated image
// assets never leave the app (their data URLs are stripped from the prompt and
// re-attached afterwards).

const ai = require('./ai.cjs');
const schemas = require('./style-schemas.cjs');

function extractJson(text) {
  const clean = String(text || '').trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  try { return JSON.parse(clean); } catch {}
  const start = clean.indexOf('{'), end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
  throw new Error('The assistant did not return a JSON scene.');
}

// Replaces heavy data URLs with short placeholders the model cannot corrupt.
function stripAssets(scene) {
  const assets = Array.isArray(scene?.plan?.assets) ? scene.plan.assets : null;
  if (!assets || !assets.length) return { scene, assets: null };
  const light = { ...scene, plan: { ...scene.plan, assets: assets.map((asset, index) => ({ ...asset, src: `__ASSET_${index}__` })) } };
  return { scene: light, assets };
}
function restoreAssets(scene, assets) {
  if (!assets || !Array.isArray(scene?.plan?.assets)) return scene;
  const restored = scene.plan.assets.map((asset, index) => assets[index] ? { ...asset, src: assets[index].src } : asset);
  return { ...scene, plan: { ...scene.plan, assets: restored } };
}

async function editScene(provider, scene, instruction, dir, onLog = () => {}, selection = {}) {
  const editorial = scene?.style === 'motion-graphics-v3';
  const scope = selection.shotId ? `The user selected shot "${selection.shotId}"${selection.elementId ? ` element "${selection.elementId}"` : ''}; focus the change there unless the instruction says otherwise.` : 'The instruction may apply to the whole video.';
  const vocab = editorial ? [
    'This is an editorial style scene. Beats may set:',
    `- "device": one of ${schemas.EDITORIAL_DEVICES.join(', ')}`,
    `- "action": one of ${schemas.EDITORIAL_ACTIONS.join(', ')}`,
    '- "image": optional short generation prompt (max 220 characters) for photographic scene art',
  ].join('\n') : 'Keep the scene structure and element types that the existing renderer supports.';
  const prompt = [
    'You are editing the scene plan of a locally rendered video. Apply the user instruction to the JSON scene below and return the complete patched scene.',
    'Hard rules: keep every shot id, duration, word timing ("plan.words") and narration text exactly as provided unless the instruction explicitly asks to change timing, length or narration. Never invent renderer features that are not already present in the JSON.',
    scope,
    vocab,
    'Return ONLY the complete patched JSON scene object, no prose, no markdown fences.',
    '',
    'Current scene JSON:',
    JSON.stringify(stripAssets(scene).scene),
    '',
    `User instruction: ${instruction}`,
  ].join('\n');
  const raw = await ai.runAI(provider, prompt, dir, onLog);
  const patched = restoreAssets(extractJson(raw), stripAssets(scene).assets);
  if (!patched || !Array.isArray(patched.shots) || !patched.shots.length) throw new Error('The assistant returned a scene without shots.');
  return patched;
}

module.exports = { editScene, stripAssets, restoreAssets, extractJson };
