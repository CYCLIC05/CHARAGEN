'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readReviewFrames } = require('./review.cjs');

function withReviewFiles(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creatorize-review-'));
  const verification = path.join(dir, 'verification');
  fs.mkdirSync(verification);
  const files = [1, 2, 3].map(index => {
    const file = path.join(verification, `frame-${index}.jpg`);
    fs.writeFileSync(file, `frame-${index}`);
    return file;
  });
  fs.writeFileSync(path.join(verification, 'manifest.json'), JSON.stringify(files.map((file, index) => ({
    shotId: index < 2 ? 's01' : 's02',
    time: index + 0.5,
    file,
  }))));
  try {
    run(dir, files);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('returns one middle review still per shot as an image data URL', () => {
  withReviewFiles((dir) => {
    const frames = readReviewFrames(dir, 'three-uss', { summary: 'checked' });
    assert.deepEqual(frames.map(frame => frame.shotId), ['s01', 's02']);
    assert.strictEqual(frames[0].time, 1.5);
    assert.strictEqual(frames[0].dataUrl, `data:image/jpeg;base64,${Buffer.from('frame-2').toString('base64')}`);
  });
});

test('rejects review frames that escape the project folder', () => {
  withReviewFiles((dir, files) => {
    const manifestPath = path.join(dir, 'verification', 'manifest.json');
    const outside = path.join(dir, 'outside.jpg');
    fs.writeFileSync(outside, 'outside');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest[0].file = outside;
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(() => readReviewFrames(dir, 'three-uss', { summary: 'checked' }), /outside the project review folder/);
  });
});

test('requires a completed 3D Cartoon review and its manifest', () => {
  withReviewFiles((dir) => {
    assert.throws(() => readReviewFrames(dir, 'three-uss', null), /Review the scene/);
    assert.throws(() => readReviewFrames(dir, 'documentary', { summary: 'checked' }), /3D Cartoon Shorts/);
  });
});
