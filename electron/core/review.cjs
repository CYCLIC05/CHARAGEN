'use strict';

const fs = require('node:fs');
const path = require('node:path');

function readReviewFrames(projectDir, sceneKit, verification) {
  if (!verification) throw new Error('Review the scene before opening its frame board.');
  if (sceneKit !== 'three-uss') throw new Error('The rendered frame board is currently available for 3D Cartoon Shorts.');

  const root = path.resolve(projectDir, 'verification');
  const manifestPath = path.join(root, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error('Review frames are missing. Run Review frames again.');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!Array.isArray(manifest) || manifest.length === 0 || manifest.length > 600) {
    throw new Error('The review frame manifest is invalid.');
  }

  const byShot = new Map();
  for (const frame of manifest) {
    if (!frame || typeof frame.shotId !== 'string' || !Number.isFinite(frame.time) || typeof frame.file !== 'string') {
      throw new Error('The review frame manifest contains an invalid entry.');
    }
    const file = path.resolve(frame.file);
    if (!file.startsWith(`${root}${path.sep}`) || !fs.existsSync(file)) {
      throw new Error('A review frame is missing or outside the project review folder.');
    }
    if (path.extname(file).toLowerCase() !== '.jpg') throw new Error('Review frames must be JPEG images.');
    const frames = byShot.get(frame.shotId) || [];
    frames.push({ time: frame.time, file });
    byShot.set(frame.shotId, frames);
  }

  return [...byShot.entries()].map(([shotId, frames]) => {
    frames.sort((a, b) => a.time - b.time);
    const frame = frames[Math.floor(frames.length / 2)];
    return {
      shotId,
      time: frame.time,
      dataUrl: `data:image/jpeg;base64,${fs.readFileSync(frame.file).toString('base64')}`,
    };
  });
}

module.exports = { readReviewFrames };
