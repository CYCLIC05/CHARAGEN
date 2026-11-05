const test = require('node:test');
const assert = require('node:assert');
const paint = require('./paint.cjs');

const words = 'one two three four five six seven eight nine ten'.split(' ').map((text, i) => ({ text, start: i * 0.5, end: i * 0.5 + 0.4 }));

test('paint plan: unknown menu values fall back, scenes are timed to words', () => {
  const plan = {
    cast: [{ id: 'Dan', shirt: 'plaid', hat: 'sombrero', gear: ['jetpack', 'backpack'] }],
    scenes: [
      { from: 3, bg: 'moon-base', title: 'start', items: [{ at: 4, type: 'char', who: 'dan', x: 30, pose: 'moonwalk', face: 'scared', faces: [{ at: 6, face: 'dead' }] }, { at: 99, type: 'prop', kind: 'unicorn' }] },
      { from: 6, bg: 'ocean', items: [{ at: 7, type: 'text', style: 'warning', text: 'sharks' }, { at: 8, type: 'photo', query: 'Great white shark' }] },
    ],
  };
  const scene = paint.buildScene(plan, { words }, 5.5);
  assert.equal(scene.kit, 'paint');
  assert.equal(scene.format, 'wide');
  assert.equal(scene.shots.length, 2);
  assert.equal(scene.shots[0].duration, 3); // first scene starts at 0 and ends on word 6
  const [ch, prop] = scene.shots[0].paint.items;
  assert.equal(scene.shots[0].paint.bg, 'white');
  assert.equal(ch.pose, 'stand');
  assert.equal(ch.face, 'scared');
  assert.equal(ch.at, 2);
  assert.deepEqual(ch.faces, [{ at: 0.5, value: 'dead' }]); // clamped inside the scene, relative to the entrance
  assert.equal(prop.kind, 'question');
  assert.ok(prop.at < scene.shots[0].duration);
  assert.deepEqual(scene.cast.dan.gear, ['backpack']);
  assert.equal(scene.cast.dan.hat, 'none');
  assert.equal(scene.shots[1].paint.items[0].text, 'SHARKS');
  assert.equal(scene.shots[1].paint.items[1].type, 'photo');
  assert.equal(paint.buildScene(plan, { words }, 5.5, () => {}, { format: 'vertical' }).format, 'vertical');
});

test('paint check: flags off-frame and heavily overlapping items', () => {
  const scene = { kit: 'paint', format: 'wide', shots: [{ id: 's1', duration: 3, paint: { bg: 'white', items: [
    { at: 0, type: 'prop', kind: 'sun', x: 98, y: 50, scale: 1 },
    { at: 0, type: 'photo', x: 50, y: 50, scale: 1 }, { at: 0.5, type: 'prop', kind: 'skull', x: 52, y: 50, scale: 1 },
  ] } }] };
  const issues = paint.checkScene(scene).map(i => i.issue).join(' | ');
  assert.match(issues, /runs off the frame/);
  assert.match(issues, /overlap/);
});

test('paint long video: planned in sentence-aligned parts, cast carried over, one persistent timeline', async () => {
  const long = Array.from({ length: 1000 }, (_, i) => ({ text: i % 10 === 9 ? 'end.' : 'word', start: i * 0.4, end: i * 0.4 + 0.3 }));
  const prompts = [];
  const plan = await paint.planChunks({ words: long, direction: '', extract: JSON.parse, ask: async prompt => {
    prompts.push(prompt); const offset = Number(/Scene 1 starts at (\d+)/.exec(prompt)[1]);
    return JSON.stringify({ cast: [{ id: 'dan', shirt: 'red' }, { id: `p${prompts.length}`, shirt: 'blue' }], scenes: [{ from: offset, bg: 'sky-mountains', items: [{ at: offset + 2, type: 'char', who: 'dan' }] }, { from: offset + 50, bg: 'ocean', items: [{ at: 99999, type: 'text', text: 'late' }] }] });
  } });
  assert.equal(prompts.length, paint.chunks(long).length);
  assert.ok(prompts.length >= 3);
  assert.match(prompts[1], /The cast already exists/);
  assert.match(prompts[1], /"dan"/);
  assert.equal(plan.cast.filter(c => c.id === 'dan').length, 1);
  const scene = paint.buildScene(plan, { words: long }, 400);
  assert.equal(scene.shots.length, prompts.length * 2);
  assert.ok(Math.abs(scene.shots.reduce((t, s) => t + s.duration, 0) - 400) < 0.01);
  for (const s of scene.shots) for (const it of s.paint.items) assert.ok(it.at < s.duration, 'items stay inside their scene');
});
