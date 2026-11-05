// Original deterministic camera/acting specimen. No AI, no reference content, no existing project writes.
// node electron/flat3-benchmark.cjs [output directory]
const fs = require('node:fs');
const path = require('node:path');
const f = require('./flat3.cjs');
const out = path.resolve(process.argv[2] || '.runtime-test/story-first');
fs.mkdirSync(out, { recursive: true });
const text = 'Mina arrived early for the office inspection. The clerk looked nervous. His desk looked unusually tidy today. He insisted that everything was running perfectly on time. Mina thought about that for a moment. Then she smiled and pointed at the notice. The office was closed. He had passed an inspection of absolutely nothing.';
const words = text.split(' ').map((text, i) => ({ text, start: i / 3, end: (i + 0.85) / 3 }));
const plan = {
  cast: [{ id: 'mina', name: 'Mina', body: 'teal', hat: 'beret' }, { id: 'clerk', name: 'Clerk', body: 'maroon', accessories: ['bowtie'] }],
  places: [{ id: 'office', kit: 'office', light: 'interior', objects: [{ id: 'notice', type: 'sign-board', text: 'CLOSED', slot: 'wall-left' }] }],
  shots: [
    { from: 0, place: 'office', beat: 'An inspector arrives; a nervous clerk draws attention.', who: [{ id: 'mina', mark: 'front-left' }, { id: 'clerk', mark: 'desk' }],
      framings: [{ at: 0, on: 'mina', move: 'hold' }, { at: 8, on: 'clerk', move: 'face-close' }],
      faces: [{ at: 0, who: 'mina', face: 'determined' }, { at: 0, who: 'clerk', face: 'nervous' }, { at: 10, who: 'clerk', face: 'worried' }] },
    { from: 12, place: 'office', beat: 'A clerk tries to look confident.', who: [{ id: 'clerk', mark: 'desk' }],
      framings: [{ at: 12, on: 'clerk', move: 'push-in' }, { at: 22, on: 'clerk', move: 'face-close' }],
      faces: [{ at: 12, who: 'clerk', face: 'sheepish' }, { at: 19, who: 'clerk', face: 'proud' }], acts: [{ at: 19, who: 'clerk', act: 'shrug' }] },
    { from: 27, place: 'office', beat: 'The inspector notices the obvious loophole.', who: [{ id: 'mina', mark: 'front-left' }],
      framings: [{ at: 27, on: 'mina', move: 'hold' }, { at: 34, on: 'mina', move: 'face-close' }, { at: 41, on: 'object:notice', move: 'insert', join: 'cut' }, { at: 47, on: 'mina', move: 'hold', join: 'cut' }],
      faces: [{ at: 27, who: 'mina', face: 'thinking' }, { at: 34, who: 'mina', face: 'knowing' }, { at: 47, who: 'mina', face: 'deadpan' }], acts: [{ at: 36, who: 'mina', act: 'point' }] },
  ],
};
// Mechanical staging specimen with synthetic word times; not a finished voiced film or a style approval.
const scene = f.buildScene(plan, { words }, words.length / 3, console.log);
fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify(scene, null, 2));
fs.writeFileSync(path.join(out, 'timing.json'), JSON.stringify({ words }, null, 2));
fs.writeFileSync(path.join(out, 'review-times.json'), JSON.stringify(f.reviewTimes(scene)));
console.log(JSON.stringify({ out, duration: words.length / 3, issues: scene.report, times: f.reviewTimes(scene) }));
