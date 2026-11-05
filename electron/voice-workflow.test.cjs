const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createVoiceWorkflow}=require('./voice-workflow.cjs');
function fixture({providerTiming=false,configured=true,failStage='',slowStage=''}={}){
  let project={id:'p',voice_path:'C:/voice.wav',audio_cleaned:false,timing:null};
  const calls=[],events=[];
  const flow=createVoiceWorkflow({getProject:()=>project,canTime:()=>configured,broadcast:event=>events.push(event),runStage:async(id,stage,options,signal)=>{
    calls.push(stage);
    if(stage===slowStage)await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    if(stage===failStage)throw Error('Provider unavailable');
    if(stage==='voice'){project.voice_path='C:/generated.wav';project.audio_cleaned=false;if(providerTiming)project.timing={words:[{text:'Hello',start:0,end:1}]};}
    if(stage==='sound')project.audio_cleaned=true;
    if(stage==='align')project.timing={words:[{text:'Hello',start:0,end:1}]};
  }});
  return {flow,calls,events,project,configure:()=>configured=true};
}
async function done(flow){for(let i=0;i<20&&flow.active('p');i++)await new Promise(setImmediate);assert.equal(flow.active('p'),false);return flow.get('p');}
test('imported recording progresses through cleaning and real word timing',async()=>{
  const f=fixture();f.flow.start('p',{provider:'recording'});const end=await done(f.flow);
  assert.deepEqual(f.calls,['sound','align']);assert.equal(end.status,'complete');assert.deepEqual(end.steps,['complete','complete','complete']);
});
test('ElevenLabs timing is reused without Whisper',async()=>{
  const f=fixture({providerTiming:true,configured:false});f.flow.start('p',{provider:'elevenlabs'});
  assert.equal((await done(f.flow)).status,'complete');assert.deepEqual(f.calls,['voice','sound']);
});
test('missing timing setup retains cleaned audio and resumes without repeating completed work',async()=>{
  const f=fixture({configured:false});f.flow.start('p',{provider:'recording'});
  assert.equal((await done(f.flow)).status,'needs_setup');assert.equal(f.project.audio_cleaned,true);assert.equal(f.project.timing,null);
  f.configure();f.flow.resume('p');assert.equal((await done(f.flow)).status,'complete');assert.deepEqual(f.calls,['sound','align']);
});
test('unchecked preparation does not claim clean or timed audio',async()=>{
  const f=fixture();f.flow.start('p',{provider:'recording',prepare:false});const end=await done(f.flow);
  assert.deepEqual(f.calls,[]);assert.deepEqual(end.steps,['complete','not_requested','not_requested']);
});
test('Stop aborts the running step and never starts timing',async()=>{
  const f=fixture({slowStage:'sound'});f.flow.start('p',{provider:'recording'});
  f.flow.stop('p');assert.equal((await done(f.flow)).status,'stopped');assert.deepEqual(f.calls,['sound']);
});
test('failed generation resumes generation rather than silently reusing an old recording',async()=>{
  const f=fixture({failStage:'voice'});f.flow.start('p',{provider:'elevenlabs',voiceId:'selected'});
  assert.equal((await done(f.flow)).status,'failed');f.flow.resume('p');await done(f.flow);assert.deepEqual(f.calls,['voice','voice']);
});
test('backend retains running state independently of a dialog subscription',async()=>{
  const f=fixture({slowStage:'sound'});f.flow.start('p',{provider:'recording'});
  assert.equal(f.flow.get('p').status,'running');assert.throws(()=>f.flow.start('p',{}),/already running/);
  f.flow.stop('p');await done(f.flow);
});
