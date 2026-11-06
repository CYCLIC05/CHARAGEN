const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const f = require('./flat3.cjs');

const rig = fs.readFileSync(path.join(__dirname, '..', 'src', 'flat', 'rig.ts'), 'utf8');
const kit3 = fs.readFileSync(path.join(__dirname, '..', 'src', 'flat', 'kit3.ts'), 'utf8');
const words = n => Array.from({ length: n }, (_, i) => ({ text: `w${i}${i % 7 === 6 ? '.' : ''}`, start: i * 0.4, end: i * 0.4 + 0.33 }));
const built = (plan, n = 40) => f.buildScene(plan, { words: words(n) }, n * 0.4 + 0.5);

test('every face in the menu is drawn by the rig', () => {
  for (const face of f.FACES) assert.ok(new RegExp(`(^|\\s|')${face.replace('-', '\\-')}'?: \\{`, 'm').test(rig), `rig is missing face ${face}`);
});

test('every kit prop and story object has a builder', () => {
  const types = new Set([...Object.values(f.KITS).flatMap(k => k.props.map(p => p.type)), ...Object.keys(f.OBJECTS), 'post']);
  for (const type of types) {
    // Real 3D models are built by src/flat/models.ts; their glTF file must be in public/models.
    if (type.startsWith('model:')) { const id = type.slice(6); assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'public', 'models', 'polyhaven', id, id + '.gltf')), `missing model file for ${type}`); continue; }
    assert.ok(kit3.includes(`case '${type}'`), `kit3.ts has no builder for ${type}`);
  }
});

test('every kit names its marks, slots, lights, bounds and establishing view', () => {
  for (const [id, kit] of Object.entries(f.KITS)) {
    assert.ok(Object.keys(kit.marks).length >= 4, `${id} marks`);
    assert.ok(Object.keys(kit.slots).length >= 3, `${id} slots`);
    for (const light of kit.lights) assert.ok(f.LIGHTS[light], `${id} light ${light}`);
    assert.ok(kit.bounds && kit.establish, `${id} bounds/establish`);
  }
});

test('a broken plan falls back to safe defaults instead of failing', () => {
  const plan = f.sanitizePlan({ cast: [{ id: 'A', body: 'plaid' }, { id: 'b', body: 'teal' }, { id: 'c', body: 'teal' }, { id: 'd' }, { id: 'e' }],
    places: [{ id: 'x', kit: 'moon-base', light: 'disco', objects: [{ id: 'o', type: 'laser', slot: 'nowhere' }, { id: 'n', type: 'newspaper', text: 'HELLO', slot: 'nowhere' }] }],
    shots: [{ place: 'nope', from: 30, framings: [{ at: 99, move: 'dolly-zoom', on: 'ghost' }], faces: [{ at: 1, who: 'ghost', face: 'happy' }] }, { place: 'x', from: 30 }] }, 40);
  assert.strictEqual(plan.cast.length, 5); // up to 8 cast members are kept (2026-11-05)
  assert.strictEqual(new Set(plan.cast.map(c => c.body)).size, 5, 'body colours are unique');
  assert.strictEqual(plan.places[0].kit, 'front-room');
  assert.ok(f.KITS['front-room'].lights.includes(plan.places[0].light));
  assert.deepStrictEqual(plan.places[0].objects.map(o => o.type), ['newspaper']);
  assert.strictEqual(plan.shots.length, 1, 'duplicate start words collapse');
  assert.strictEqual(plan.shots[0].from, 0, 'the first shot starts at word 0');
  assert.strictEqual(plan.shots[0].framings[0].move, 'hold');
  assert.strictEqual(plan.shots[0].faces.length, 0);
});

test('shots and face changes land on their words', () => {
  const scene = built({ cast: [{ id: 'a', body: 'red' }], places: [{ id: 'p', kit: 'office', light: 'interior' }, { id: 'q', kit: 'house-bedroom', light: 'night' }],
    shots: [{ place: 'p', from: 0, who: [{ id: 'a', mark: 'desk' }], faces: [{ at: 5, who: 'a', face: 'shocked' }] }, { place: 'q', from: 20, who: [{ id: 'a', mark: 'bed' }] }] });
  assert.strictEqual(scene.shots.length, 2);
  assert.ok(Math.abs(scene.shots[0].duration - 20 * 0.4) < 1e-6, 'shot 1 ends where shot 2 starts');
  const face = scene.shots[0].flat.characters[0].expressions[0];
  assert.strictEqual(face.value, 'shocked');
  assert.ok(Math.abs(face.at - 5 * 0.4) < 1e-6, 'face swaps on its cue word');
  assert.strictEqual(scene.shots.reduce((t, s) => t + s.duration, 0).toFixed(2), (40 * 0.4 + 0.5).toFixed(2), 'shots cover the whole voiceover');
  assert.strictEqual(scene.shots[1].flat.transition, 'cut', 'a new place is a cut');
  assert.strictEqual(scene.shots[1].flat.mood, 'moon');
});

test('the camera keeps each subject\'s face in frame and above the captions, in every kit', () => {
  for (const [kitId, kit] of Object.entries(f.KITS)) {
    for (const mark of Object.keys(kit.marks)) {
      for (const move of ['push-in', 'face-close', 'low-hero']) {
        const scene = built({ cast: [{ id: 'a', body: 'red' }], places: [{ id: 'p', kit: kitId, light: kit.lights[0] }],
          shots: [{ place: 'p', from: 0, who: [{ id: 'a', mark }], framings: [{ at: 0, move, on: 'a' }] }] }, 12);
        const shot = scene.shots[0], ch = shot.flat.characters[0];
        const head = [ch.position[0], f.BODY.headY - (ch.pose === 'sit' ? f.BODY.sitDrop : 0), ch.position[2]];
        for (const key of shot.flat.camera) {
          const p = f.project(key, head);
          assert.ok(p.z > 0.5, `${kitId}/${mark}/${move}: camera in front of the face`);
          assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95, `${kitId}/${mark}/${move}: face in frame (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
          assert.ok(p.y > -0.2, `${kitId}/${mark}/${move}: face above the caption band (${p.y.toFixed(2)})`);
          const b = kit.bounds;
          assert.ok(key.position[0] >= b.x[0] - 0.01 && key.position[0] <= b.x[1] + 0.01 && key.position[2] <= b.z[1] + 0.01, `${kitId}/${mark}/${move}: camera inside the set`);
        }
      }
    }
  }
});

test('an insert frames its story object with the text readable', () => {
  const scene = built({ places: [{ id: 'p', kit: 'office', light: 'interior', objects: [{ id: 'n', type: 'newspaper', text: 'BANK ROBBED', slot: 'desk' }, { id: 'c', type: 'calendar', text: '1925', slot: 'wall-left' }] }],
    shots: [{ place: 'p', from: 0, framings: [{ at: 0, move: 'insert', on: 'object:n' }, { at: 6, move: 'insert', on: 'object:c' }] }] }, 12);
  for (const key of scene.shots[0].flat.camera) {
    assert.ok(key.position[1] <= f.KITS.office.bounds.y[1], 'camera below the ceiling');
    assert.ok(Math.hypot(...key.position.map((v, i) => v - key.target[i])) < 4, 'close enough to read');
  }
});

test('characters far apart get a single-character shot instead of a tiny two-shot', () => {
  const scene = built({ cast: [{ id: 'a', body: 'red' }, { id: 'b', body: 'teal' }], places: [{ id: 'p', kit: 'front-room', light: 'candle' }],
    shots: [{ place: 'p', from: 0, who: [{ id: 'a', mark: 'armchair' }, { id: 'b', mark: 'door' }], framings: [{ at: 0, move: 'two-shot', on: 'a+b' }] }] }, 12);
  assert.strictEqual(scene.shots[0].flat.camera[0].on, 'a');
  assert.strictEqual(scene.report.length, 0);
});

test('mouths move only on words inside a speaking line', () => {
  const scene = built({ cast: [{ id: 'a', body: 'red' }], places: [{ id: 'p', kit: 'office', light: 'interior' }],
    shots: [{ place: 'p', from: 0, who: [{ id: 'a', mark: 'desk' }], lines: [{ who: 'a', from: 3, to: 6 }] }] }, 12);
  const ch = scene.shots[0].flat.characters[0];
  assert.deepStrictEqual(ch.syllables, [1.2, 1.6, 2, 2.4]);
});

test('captions show 1-3 words and break at punctuation', () => {
  const caps = f.captionsFrom([{ text: 'They', start: 0, end: 0.2 }, { text: 'buried', start: 0.2, end: 0.5 }, { text: 'him.', start: 0.5, end: 0.8 }, { text: 'Then', start: 1, end: 1.2 }, { text: 'it', start: 1.2, end: 1.3 }, { text: 'rang', start: 1.3, end: 1.6 }, { text: 'again', start: 1.6, end: 1.9 }]);
  assert.deepStrictEqual(caps.map(c => c.text), ['They buried him.', 'Then it rang', 'again']);
});

test('occlusion test sees a prop between camera and face', () => {
  const box = { min: [-0.5, 0, -0.5], max: [0.5, 2, 0.5] };
  assert.ok(f.segmentHits([0, 1, 5], [0, 1, -5], box));
  assert.ok(!f.segmentHits([3, 1, 5], [3, 1, -5], box));
});

test('prompts stay small: the plan prompt is the style, the menus and the words', () => {
  const prompt = f.planPrompt({ direction: 'none', words: words(160) });
  assert.ok(prompt.length < 16000, `plan prompt is ${prompt.length} characters`);
  assert.ok(prompt.includes('Numbered script') && prompt.includes('159:w159'));
});
