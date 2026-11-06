'use strict';
// Compile an explicitly authored story; this does not infer actions from prose.
const {assertStory}=require('./story-model.cjs');
const roblox=require('./roblox.cjs');

function compileRobloxStory(story,timing){
  assertStory(story);
  if(story.style!=='roblox-shorts')throw new Error('This director only supports Roblox shorts.');
  const env=story.environment;
  if(!env || !roblox.KITS[env.kit] || !roblox.KITS[env.kit].lights.includes(env.light))throw new Error('Choose a supported environment and light.');
  const kit=roblox.KITS[env.kit], words=timing?.words;
  if(!Array.isArray(words)||!words.length || words.some((w,i)=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<w.start||(i>0&&w.start<words[i-1].start)))throw new Error('Valid ordered word timing is required.');
  if(words.at(-1).end>story.duration+0.021)throw new Error('Word timing must fit the story duration.');
  if(Math.abs(story.beats[0].start)>0.001)throw new Error('The first beat must start at zero.');
  const wordAt=t=>{if(Math.abs(t)<0.001)return 0;const index=words.findIndex(w=>Math.abs(w.start-t)<0.021);if(index<0)throw new Error(`No timed word at ${t}s.`);return index;};
  const cast=story.characters.map(c=>{
    if(!kit.marks[c.mark])throw new Error(`Unknown character mark: ${c.mark}.`);
    if(!roblox.COLOURS[c.body])throw new Error(`Unknown character colour: ${c.body}.`);
    return {id:c.id,name:c.name||c.id,body:c.body,hair:c.hair||'none'};
  });
  const characters=new Map(story.characters.map(c=>[c.id,c]));
  const objects=story.props.map(p=>{
    if(!roblox.OBJECTS[p.type]||!kit.slots[p.slot])throw new Error(`Unsupported prop or slot: ${p.id}.`);
    return {id:p.id,type:p.type,slot:p.slot,text:p.text||''};
  });
  const attachmentEvents=[];
  const shots=story.beats.map((beat,index)=>{
    if(index>0 && Math.abs(story.beats[index-1].end-beat.start)>0.021)throw new Error('Beats must be contiguous.');
    const from=wordAt(beat.start), ids=beat.actors;
    if(!Array.isArray(ids)||!ids.length||ids.some(id=>!characters.has(id)))throw new Error(`Beat ${index+1} needs known actors.`);
    if(!ids.includes(beat.focus))throw new Error(`Beat ${index+1} focus must be an actor in the shot.`);
    const who=ids.map(id=>({id,mark:characters.get(id).mark}));
    const acts=[],faces=[];
    for(const action of beat.actions){
      if(action.actor && !ids.includes(action.actor))throw new Error(`Beat ${index+1} action actor must be in the shot.`);
      const time=action.at??beat.start;
      if(action.type==='attach'||action.type==='detach'){
        if(action.type==='detach')throw new Error('Detach and placing a held prop are not implemented yet.');
        if(action.type==='attach'&&!['left','right'].includes(action.hand))throw new Error('Attach needs a left or right hand.');
        attachmentEvents.push({...action,at:time});
      }else if(action.type==='react'){
        if(!action.actor||!roblox.FACES.includes(action.face))throw new Error('Reaction requires a supported face.');
        faces.push({at:wordAt(time),who:action.actor,face:action.face});
      }else if(['hold','point','wave','sit'].includes(action.type)){
        if(!action.actor)throw new Error(`${action.type} requires an actor.`);
        acts.push({at:wordAt(time),who:action.actor,act:action.type});
      }else throw new Error(`Action not implemented by this director: ${action.type}.`);
    }
    return {from,place:'local-world',beat:beat.description||'',who,framings:[{at:from,on:beat.focus,move:'hold'}],acts,faces};
  });
  if(Math.abs(story.beats.at(-1).end-story.duration)>0.021)throw new Error('Beats must cover the story duration.');
  attachmentEvents.sort((a,b)=>a.at-b.at);
  const active=new Map(), attachments=[];
  for(const event of attachmentEvents){
    if(event.type==='attach'){
      if(active.has(event.prop))throw new Error(`Prop ${event.prop} is already attached.`);
      active.set(event.prop,event);
    }
  }
  for(const [prop,event] of active)attachments.push({prop,character:event.actor,world:'local-world',hand:event.hand,start:event.at,end:story.duration,pickupDuration:0.35});
  const plan={cast,places:[{id:'local-world',kit:env.kit,light:env.light,objects}],shots};
  const scene=roblox.buildScene(plan,timing,story.duration);
  // The adapter asks for held framing; discard the legacy compiler's automatic camera drift.
  for(const shot of scene.shots)shot.flat.camera=shot.flat.camera.filter(key=>!key.motion);
  scene.attachments=attachments;
  return {plan,scene};
}
module.exports={compileRobloxStory};
