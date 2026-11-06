const test=require('node:test');
const assert=require('node:assert/strict');
const {buildLocalStyle,partition}=require('./local-style-planner.cjs');
const timing={words:[{text:'A',start:0,end:.2},{text:'garden',start:.25,end:.6},{text:'grows.',start:.7,end:1},{text:'Three',start:1.2,end:1.5},{text:'seeds.',start:1.6,end:2}]};

for(const name of ['Roblox Shorts','Arcade Motion Graphics','Editorial Motion Graphics'])test(`${name} builds locally from timed narration`,()=>{
  const scene=buildLocalStyle(name,timing,2.5);
  assert.equal(scene.shots.length,2);
  assert.ok(Math.abs(scene.shots.reduce((n,s)=>n+s.duration,0)-2.5)<.001);
  if(name==='Roblox Shorts')assert.match(scene.report[0].issue,/generic character/);
  else {assert.equal(scene.kit,'graphics');assert.equal(scene.shots[0].visual,'abstract');assert.equal(scene.shots[1].visual,'seed');assert.equal(scene.shots[1].text,'Three seeds.');}
});
test('keeps every timed word and refuses invalid timing',()=>{
  assert.deepEqual(partition(timing.words,2.5).flatMap(g=>g.words.map(w=>w.text)),timing.words.map(w=>w.text));
  assert.throws(()=>buildLocalStyle('Arcade Motion Graphics',{words:[]},2),/time a voiceover/);
  assert.throws(()=>buildLocalStyle('Arcade Motion Graphics',{words:[{text:'bad',start:3,end:4}]},2),/invalid/);
});
