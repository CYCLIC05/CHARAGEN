const test = require('node:test');
const assert = require('node:assert');
const x = require('./export-extras.cjs');

test('srt captions use HH:MM:SS,mmm stamps and number every caption', () => {
  const text = x.srtText([{ text: 'They buried him.', start: 0, end: 0.8 }, { text: 'Then it rang', start: 61.25, end: 62 }]);
  assert.strictEqual(text, '1\n00:00:00,000 --> 00:00:00,800\nThey buried him.\n\n2\n00:01:01,250 --> 00:01:02,000\nThen it rang\n');
});

test('captions fall back to 3-word groups from the timed words', () => {
  const groups = x.captionGroups({}, [{ text: 'a', start: 0, end: 0.1 }, { text: 'b', start: 0.1, end: 0.2 }, { text: 'c', start: 0.2, end: 0.3 }, { text: 'd', start: 0.3, end: 0.4 }]);
  assert.deepStrictEqual(groups.map(g => g.text), ['a b c', 'd']);
});

test('YouTube chapters start at 0:00, last 10 seconds or more, and need three parts', () => {
  const scene = { shots: [{ title: 'Hook', duration: 4 }, { title: 'Street', duration: 9 }, { title: 'Parlour', duration: 12 }, { title: 'Office', duration: 11 }, { title: 'Twist', duration: 6 }] };
  assert.strictEqual(x.chapterText(scene), '0:00 Hook\n0:13 Parlour\n0:25 Office');
  assert.strictEqual(x.chapterText({ shots: [{ title: 'A', duration: 5 }, { title: 'B', duration: 5 }] }), '');
});

test('edl lines clips up back to back on a 30 fps timeline', () => {
  const edl = x.edlText('demo', [{ file: 'C:/a/01-hook.mp4', duration: 2 }, { file: 'C:/a/02-street.mp4', duration: 1.5 }]);
  assert.match(edl, /001 {2}AX {7}V {5}C {8}00:00:00:00 00:00:02:00 00:00:00:00 00:00:02:00/);
  assert.match(edl, /002 {2}AX {7}V {5}C {8}00:00:00:00 00:00:01:15 00:00:02:00 00:00:03:15/);
  assert.match(edl, /FROM CLIP NAME: 02-street\.mp4/);
});

test('file names are safe on Windows', () => {
  assert.strictEqual(x.safeFileName('What: the "Grave" Bell?.mp4'), 'What-the-Grave-Bell');
  assert.strictEqual(x.safeFileName('   '), 'video');
});
