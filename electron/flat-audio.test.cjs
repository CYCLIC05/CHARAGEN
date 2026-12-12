const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const test = require('node:test');
const assert = require('node:assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creatorize-audio-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true })); // every run used to leave a folder in %TEMP%

const scene = () => ({
  kit: 'flat',
  worlds: { room: { set: 'room', props: [] }, field: { set: 'field', props: [] } },
  shots: [
    { id: 's1', duration: 4, sentences: [0, 0], flat: { world: 'room', mood: 'interior_warm', fx: [{ type: 'sparkle', at: 1, position: [0.5, 0, 2] }], crowds: [] } },
    { id: 's2', duration: 5, sentences: [1, 1], flat: { world: 'field', mood: 'noon', transition: 'cut', fx: [{ type: 'dust', at: 2, position: [1, 0, 2] }], crowds: [{ cast: 'crowd', pose: 'march' }] } },
    { id: 's3', duration: 3, sentences: [2, 2], flat: { world: 'field', mood: 'golden', transition: 'glide', fx: [{ type: 'rain', at: 0 }] , crowds: [] } },
  ],
});

test('cues: transitions, fx, stomps, flashes and beds', () => {
  const flat = require('./flat-audio.cjs');
  const { cues, duration } = flat.plan(scene());
  assert.equal(duration, 12);
  const at = (t, sound) => cues.find(c => c.kind === 'event' && c.sound === sound && Math.abs(c.t - t) < 0.01);
  assert.ok(at(4, 'sharpWhoosh'), 'a hard cut gets a short whip');
  assert.ok(at(4, 'flashBoom'), 'the first hard cut after the hook gets the flash swell');
  assert.ok(!cues.find(c => c.kind === 'event' && c.sound === 'joinWhoosh' && c.t === 9), 'a glide in the same place is silent (owner: the whoosh on camera moves was too noisy)');
  assert.ok(at(1, 'chime') && at(6, 'puff'), 'fx events land at shot offset + at');
  assert.ok(cues.filter(c => c.sound === 'stomp').length >= 9, 'marching crowd stomps every half second');
  assert.ok(cues.some(c => c.sound === 'murmur'), 'a crowd shot gets a murmur');
  const beds = cues.filter(c => c.kind === 'bed');
  assert.deepEqual(beds.map(b => b.class), ['room', 'outdoor', 'rain'], 'interior room tone, dry outdoor air, then one rain bed over the wet shot');
});

test('stem: writes a 48 kHz stereo wav that ffprobe can open', () => {
  const flat = require('./flat-audio.cjs');
  const out = path.join(dir, 'stem');
  fs.mkdirSync(out, { recursive: true });
  const { spawnSync } = require('node:child_process');
  return flat.renderSceneAudio(scene(), out).then(async wav => {
    assert.ok(wav && wav.endsWith('sfx.wav'), 'returns the stem path');
    assert.ok(fs.existsSync(path.join(out, 'audio', 'sfx-cues.md')), 'cue sheet written');
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=sample_rate,channels,duration', '-of', 'json', wav], { encoding: 'utf8' });
    const info = JSON.parse(probe.stdout).streams[0];
    assert.equal(info.sample_rate, '48000');
    assert.equal(info.channels, 2);
    assert.ok(Number(info.duration) >= 12.9, 'the stem covers the whole scene');
    assert.ok(fs.readFileSync(path.join(out, 'audio', 'sfx-meta.json'), 'utf8').includes('"signature"'), 'signature cached');
  });
});

test('cache: rerunning with the same scene reuses the stem, a changed scene rebuilds', async () => {
  const flat = require('./flat-audio.cjs');
  const a = path.join(dir, 're'), checked = path.join(dir, 're', 'audio', 'sfx.wav');
  fs.mkdirSync(a, { recursive: true });
  await flat.renderSceneAudio(scene(), a);
  const before = fs.readFileSync(checked);
  const again = await flat.renderSceneAudio(scene(), a);
  assert.equal(again, checked);
  assert.equal(fs.readFileSync(checked).length, before.length, 'file untouched on cache hit');
  const edited = scene();
  edited.shots[2].duration = 4.5;
  await flat.renderSceneAudio(edited, a);
  assert.ok(fs.readFileSync(checked).length > before.length, 'rebuilt stem is longer');
});

test('determinism: a fresh module copy builds a byte-identical stem', async () => {
  const fsAny = fs;
  const first = path.join(dir, 'd1'), second = path.join(dir, 'd2');
  fsAny.mkdirSync(first, { recursive: true }); fsAny.mkdirSync(second, { recursive: true });
  const freshSrc = fsAny.readFileSync(path.join(__dirname, 'flat-audio.cjs'), 'utf8');
  fsAny.writeFileSync(path.join(first, 'flat-audio-fresh.cjs'), freshSrc);
  fsAny.writeFileSync(path.join(second, 'flat-audio-fresh.cjs'), freshSrc);
  const run = dirOut => require(path.join(dirOut, 'flat-audio-fresh.cjs')).renderSceneAudio(scene(), dirOut);
  await run(first); await run(second);
  const a = fsAny.readFileSync(path.join(first, 'audio', 'sfx.wav')), b = fsAny.readFileSync(path.join(second, 'audio', 'sfx.wav'));
  assert.equal(a.length, b.length);
  assert.deepEqual([...a.subarray(44)], [...b.subarray(44)], 'samples identical');
});

test('guards: empty scenes return null, flat only', async () => {
  const flat = require('./flat-audio.cjs');
  assert.equal(await flat.renderSceneAudio(null, dir), null);
  assert.equal(await flat.renderSceneAudio({ kit: 'classic', shots: [{ duration: 3 }] }, dir), null);
  const empty = await flat.renderSceneAudio({ kit: 'flat', shots: [] }, dir);
  assert.equal(empty, null);
});
