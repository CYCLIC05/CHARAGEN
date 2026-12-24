'use strict';

const CAMERA_PRESETS = Object.freeze({
  wide: Object.freeze({ position: [0, 3.4, 12], target: [0, 1, 0] }),
  medium: Object.freeze({ position: [0, 2.45, 7.6], target: [0, 1, 0] }),
  close: Object.freeze({ position: [0, 2.2, 6.2], target: [0, 1.2, 0] }),
  'two-shot': Object.freeze({ position: [0, 2.7, 9], target: [0, 1, 0] }),
});

function resolveCameraForShot(camera) {
  const config = typeof camera === 'string'
    ? { preset: camera }
    : camera && typeof camera === 'object' && !Array.isArray(camera)
      ? camera
      : {};
  const hasPath = Array.isArray(config.path);
  if (config.preset !== undefined && !Object.hasOwn(CAMERA_PRESETS, config.preset)) {
    throw new Error(`Unknown camera preset: ${config.preset}`);
  }
  if (hasPath && ['preset', 'position', 'target', 'move', 'push'].some(key => config[key] !== undefined)) {
    throw new Error('Camera path cannot be combined with preset, explicit framing, move, or push');
  }
  const presetName = config.preset || (hasPath ? null : 'medium');
  const preset = presetName ? CAMERA_PRESETS[presetName] : null;
  if (!preset && !hasPath) throw new Error(`Unknown camera preset: ${presetName}`);
  const position = Array.isArray(config.position) ? config.position : preset?.position;
  const target = Array.isArray(config.target) ? config.target : preset?.target;
  const result = {};
  if (position) result.position = [...position];
  if (target) result.target = [...target];
  if (config.move !== undefined) result.move = config.move;
  if (config.push !== undefined) result.push = config.push;
  if (config.lens !== undefined) result.lens = config.lens;
  if (Array.isArray(config.path)) {
    result.path = config.path.map(key => ({
      at: key.at,
      position: [...key.position],
      target: [...key.target],
    }));
  }
  return result;
}

module.exports = { CAMERA_PRESETS, resolveCameraForShot };
