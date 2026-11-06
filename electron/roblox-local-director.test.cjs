const test=require('node:test');
const assert=require('node:assert/strict');
const {compileRobloxStory}=require('./roblox-local-director.cjs');

function specimen(){
  return {story:{version:1,style:'roblox-shorts',duration:4,
    environment:{kit:'kitchen',light:'noon'},
    characters:[{id:'mika',name:'Mika',mark:'front-left',body:'teal'}],
    props:[{id:'key',type:'key',slot:'table'}],
    beats:[{start:0,end:2,actors:['mika'],focus:'mika',actions:[{type:'react',actor:'mika',face:'surprised'},{type:'attach',actor:'mika',prop:'key',hand:'right',at:1}]},
      {start:2,end:4,actors:['mika'],focus:'mika',actions:[{type:'point',actor:'mika'}]}]},
    timing:{words:[{text:'Look',start:0,end:.8},{text:'key',start:1,end:1.8},{text:'there',start:2,end:2.8},{text:'now',start:3,end:3.8}]}};
}
test('compiles a structured story locally with a stable held prop',()=>{
  const {story,timing}=specimen(), result=compileRobloxStory(story,timing);
  assert.equal(result.scene.shots.length,2);
  assert.equal(result.scene.attachments[0].prop,'key');
  assert.equal(result.scene.attachments[0].start,1);
  assert.equal(result.scene.attachments[0].end,4);
  assert.ok(result.scene.worlds['local-world'].props.some(p=>p.id==='key'));
});
test('refuses unsupported actions and timing instead of inventing a substitute',()=>{
  const {story,timing}=specimen();story.beats[0].actions=[{type:'run',actor:'mika'}];
  assert.throws(()=>compileRobloxStory(story,timing),/not implemented/);
  story.beats[0].actions=[{type:'point',actor:'mika',at:.5}];
  assert.throws(()=>compileRobloxStory(story,timing),/No timed word/);
});
test('rejects props attached twice without being released',()=>{
  const {story,timing}=specimen();story.beats[1].actions=[{type:'attach',actor:'mika',prop:'key',hand:'left'}];
  assert.throws(()=>compileRobloxStory(story,timing),/already attached/);
});
test('does not pretend a held prop can be placed down',()=>{
  const {story,timing}=specimen();story.beats[1].actions=[{type:'detach',actor:'mika',prop:'key'}];
  assert.throws(()=>compileRobloxStory(story,timing),/not implemented/);
});
