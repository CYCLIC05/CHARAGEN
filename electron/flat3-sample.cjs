// Eight-second original sample, built locally with no AI calls and no existing project edits.
const fs = require('node:fs');
const path = require('node:path');
const f = require('./flat3.cjs');
const dir = path.resolve(process.argv[2] || 'out/flat-explainer-sample');
fs.mkdirSync(dir, { recursive: true });
const text = 'This office charged five dollars per question. Seriously? asked Mina. The clerk smiled. That will be five dollars.';
const tokens = text.split(' ');
const words = tokens.map((text, i) => ({ text, start: i * 8 / tokens.length, end: (i + 0.88) * 8 / tokens.length }));
const plan = {
  cast: [{ id: 'mina', name: 'Mina', body: 'teal', hat: 'beret', hair: 'none' },
    { id: 'clerk', name: 'Clerk', body: 'maroon', accessories: ['bowtie'], hair: 'bald_ring' }],
  places: [{ id: 'office', kit: 'office', light: 'interior', objects: [{ id: 'fee', type: 'sign-board', text: 'QUESTIONS: $5', slot: 'wall-left' }] }],
  shots: [
    { from: 0, place: 'office', beat: 'An absurd fee is posted as an official office rule.',
      who: [{ id: 'clerk', mark: 'desk' }, { id: 'mina', mark: 'front-left' }],
      framings: [{ at: 0, on: 'object:fee', move: 'insert', purpose: 'Read the absurd price immediately.' }],
      faces: [{ at: 0, who: 'clerk', face: 'deadpan' }, { at: 0, who: 'mina', face: 'skeptical' }] },
    { from: 7, place: 'office', beat: 'Mina questions the rule, unknowingly triggering the charge.',
      who: [{ id: 'clerk', mark: 'desk' }, { id: 'mina', mark: 'front-left' }],
      framings: [{ at: 7, on: 'mina', move: 'push-in', purpose: 'Read her disbelief.' }],
      faces: [{ at: 7, who: 'mina', face: 'skeptical' }, { at: 9, who: 'mina', face: 'worried' }],
      acts: [{ at: 7, who: 'mina', act: 'shrug' }], lines: [{ who: 'mina', from: 7, to: 7 }] },
    { from: 10, place: 'office', beat: 'The clerk counts the question and names the fee.',
      who: [{ id: 'clerk', mark: 'desk' }, { id: 'mina', mark: 'front-left' }],
      framings: [{ at: 10, on: 'clerk', move: 'face-close', purpose: 'His pleased reaction is the payoff.' }],
      faces: [{ at: 10, who: 'clerk', face: 'knowing' }, { at: 12, who: 'clerk', face: 'grin' }],
      acts: [{ at: 13, who: 'clerk', act: 'point' }], lines: [{ who: 'clerk', from: 13, to: 17 }] },
  ],
};
const scene = f.buildScene(plan, { words }, 8, console.log);
fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
fs.writeFileSync(path.join(dir, 'script.txt'), text);
fs.writeFileSync(path.join(dir, 'timing.json'), JSON.stringify({ words }, null, 2));
fs.writeFileSync(path.join(dir, 'sample-info.json'), JSON.stringify({ title: 'The Question Fee', seconds: 8, fps: 30, original: true, aiCalls: 0, times: f.reviewTimes(scene) }, null, 2));
console.log(JSON.stringify({ dir, issues: scene.report, shots: scene.shots.map(s => ({ duration: s.duration, camera: s.flat.camera })) }));
