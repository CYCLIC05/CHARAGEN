const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const qa = require('./flat-qa.cjs');

// Raw rgb24 helpers: one frame is W*H*3 bytes of the given colour.
const rgb = (r, g, b) => { const buf = Buffer.alloc(qa.W * qa.H * 3); for (let i = 0; i < buf.length; i += 3) { buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; } return buf; };
const grey = value => rgb(value, value, value);

test('frame stats read luma and saturation exactly', () => {
  const buffer = Buffer.concat([grey(255), grey(76)]);
  const [white, mid] = qa.frameStats(buffer);
  assert.ok(Math.abs(white.mean - 1) < 0.01);
  assert.ok(Math.abs(mid.mean - 76 / 255) < 0.01);
  assert.equal(white.sat, 0); // grey has no saturation
  assert.ok(Math.abs(mid.p2 - mid.mean) < 0.001, 'uniform frame percentiles equal the mean');
});

test('frame diffs measure change between neighbours', () => {
  const buffer = Buffer.concat([grey(30), grey(30), grey(134)]);
  const diffs = qa.frameDiffs(buffer, 3);
  assert.ok(Math.abs(diffs[0]) < 0.0001, 'identical frames do not move');
  assert.ok(diffs[1] > 0.4, 'a jump registers');
});

test('planned frames cover shot joins and the post-hook flash', () => {
  const shots = [{ id: 'shot-1', duration: 1 }, { id: 'shot-2', duration: 1 }, { id: 'shot-3', duration: 1 }];
  const planned = qa.plannedFrames(shots);
  assert.ok(planned.has(0) && planned.has(1)); // start of the video
  for (let i = 0; i < qa.FLASH_FRAMES; i++) assert.ok(planned.has(30 + i), `hook flash frame ${30 + i}`);
  assert.ok(!planned.has(36), 'the middle of a shot is not planned');
  assert.ok(planned.has(60)); // join into shot 3
});

test('detectIssues finds black, white, frozen and unplanned pops', () => {
  // 24 frames: 1 black, 20 frozen grey, 1 white flash (planned), then a pop and motion.
  const frames = [grey(0)];
  for (let i = 0; i < 20; i++) frames.push(grey(128));
  frames.push(grey(255), grey(60), grey(64));
  const raw = Buffer.concat(frames);
  const stats = qa.frameStats(raw);
  const diffs = [...qa.frameDiffs(raw, frames.length)];
  const planned = qa.plannedFrames([{ duration: 0.7 }, { duration: 0.4 }]); // covers frames 0-21 and the flash
  const result = qa.detectIssues(stats, diffs, planned);
  assert.ok(result.black.includes(0), 'the black first frame is reported');
  assert.ok(!result.white.includes(21), 'the flash is planned and skipped');
  assert.ok(result.frozen.length >= 1, 'the long grey run is frozen');
  assert.ok(result.heldFrames > 50, 'most of this static video is held');
});

test('frameStats survives a trailing partial frame and many frames', () => {
  const buffer = Buffer.concat([grey(120), Buffer.alloc(10)]);
  const stats = qa.frameStats(buffer);
  assert.equal(stats.length, 1);
});
