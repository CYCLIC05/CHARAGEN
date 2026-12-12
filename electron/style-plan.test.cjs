const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./style-plan.cjs');

const W = (text, start, end) => ({ text, start, end });
const words = [W('In', 0, 0.2), W('1956,', 0.2, 0.9), W('a', 0.9, 1), W('ship', 1, 1.3), W('left.', 1.3, 1.6), W('1.', 1.8, 2.1), W('Not', 2.1, 2.3), W('2.', 2.3, 2.6), W('Done.', 2.8, 3.1)];
const sentences = ['In 1956, a ship left.', 'One. Not two.', 'Done.'];

test('sentenceSpans aligns Whisper digits with spelled-out script words', () => {
  const s = P.sentenceSpans(words, sentences);
  assert.equal(s.length, 3);
  assert.deepEqual(s.map(x => x.words.length), [5, 3, 1]);
  assert.equal(s[1].start, 1.8);
  assert.equal(s[2].start, 2.8);
});

test('captions use the script words, not what Whisper heard', () => {
  const heard = [W('Auto', 0, 0.3), W('shrugs.', 0.3, 0.8), W('Flower', 1, 1.3), W('dust.', 1.3, 1.6)];
  const s = P.sentenceSpans(heard, ['Otto shrugs.', 'Flour dust.']);
  assert.deepEqual(s.flatMap(x => x.words.map(w => w.text)), ['Otto', 'shrugs.', 'Flour', 'dust.']);
});

test('sentenceSpans without a script splits on end punctuation', () => {
  assert.equal(P.sentenceSpans(words).length, 4);
});

test('resolveAt handles seconds, sentences, words, offsets and sentence ends', () => {
  const s = P.sentenceSpans(words, sentences);
  assert.equal(P.resolveAt({ t: 4 }, s), 4);
  assert.equal(P.resolveAt({ sentence: 0, word: 'ship' }, s), 1);
  assert.equal(P.resolveAt({ sentence: 1, offset: -0.1 }, s), 1.7);
  assert.equal(P.resolveAt({ sentenceEnd: 0 }, s), 1.6);
  assert.throws(() => P.resolveAt({ sentence: 0, word: 'zebra' }, s), /not in sentence/);
});

test('sequence orders units and closes the last one at the duration', () => {
  const seq = P.sequence([{ at: 2 }, { at: 0 }, { at: 1 }], 5);
  assert.deepEqual(seq.map(u => [u.start, u.end]), [[0, 1], [1, 2], [2, 5]]);
});

test('faceKitPlan carries poses forward, applies speaker overrides and adds whip whooshes', () => {
  const story = {
    cast: [{ id: 'a' }, { id: 'b' }],
    beats: [
      { at: { t: 0 }, cam: { style: 'push' }, poses: { a: 'idle', b: 'idle' } },
      { at: { sentence: 1 }, cam: { style: 'whip' }, poses: { a: 'shrug' } },
    ],
    speak: [{ who: 'b', at: { sentence: 2 } }],
  };
  const s = P.sentenceSpans(words, sentences), plan = P.faceKitPlan(story, s, words, 3.5);
  assert.equal(plan.beats[1].poses.b, 'idle');
  assert.equal(plan.beats[1].start, 1.8);
  assert.equal(plan.words.find(w => w.text === 'Done.').speaker, 'b');
  assert.ok(plan.sfx.some(e => e.type === 'whoosh' && e.t === 1.8));
});

test('synthSfx writes a valid 48 kHz mono WAV of the right length', () => {
  const wav = P.synthSfx([{ t: 0.1, type: 'pop' }, { t: 0.3, type: 'whoosh' }], 1);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal(wav.length, 44 + 2 * 48000 * 2);
});
