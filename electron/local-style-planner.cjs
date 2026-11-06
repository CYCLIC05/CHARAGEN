'use strict';
const {compileRobloxStory}=require('./roblox-local-director.cjs');

const STYLE_NAMES={'Roblox Shorts':'roblox-shorts','Arcade Motion Graphics':'arcade-motiongraphics','Editorial Motion Graphics':'motion-graphics-v3'};

function partition(words,duration){
  if(!Array.isArray(words)||!words.length)throw new Error('Add and time a voiceover before building.');
  if(!Number.isFinite(duration)||duration<=0)throw new Error('Voiceover duration is unavailable.');
  for(let i=0;i<words.length;i++){
    const w=words[i];
    if(!w || typeof w.text!=='string'||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<w.start||w.end>duration+.05||(i&&w.start<words[i-1].start))throw new Error('Word timings are invalid. Time the voiceover again.');
  }
  const groups=[];let first=0;
  for(let i=0;i<words.length;i++){
    const next=words[i+1],elapsed=words[i].end-words[first].start;
    if(!next||/[.!?]["'”’)]*$/.test(words[i].text)||i-first>=8||elapsed>=4.5){
      groups.push({first,last:i,start:groups.length?words[first].start:0,end:next?next.start:duration,words:words.slice(first,i+1)});first=i+1;
    }
  }
  if(groups.some(g=>g.end-g.start<.5))throw new Error('Some words are too close together for separate scenes. Review the word timing.');
  return groups;
}
function subject(words){
  const text=words.map(w=>w.text).join(' ').toLowerCase();
  if(/\b(flower|flowers|plant|plants|tree|trees)\b/.test(text))return 'garden';
  if(/\b(seed|seeds)\b/.test(text))return 'seed';
  if(/\b(clock|time|hour|hours|minute|minutes|day|days|year|years)\b/.test(text))return 'clock';
  if(/\b(money|coin|coins|cost|price|dollar|dollars|pay|paid)\b/.test(text))return 'money';
  return 'abstract';
}
function createGraphics(style,groups,duration){
  const shots=groups.map((g,i)=>({id:`shot-${i+1}`,title:`Scene ${i+1}`,duration:g.end-g.start,
    text:g.words.map(w=>w.text).join(' '),words:g.words.map(w=>({text:w.text,start:w.start-g.start,end:w.end-g.start})),visual:subject(g.words),
    number:g.words.find(w=>/\d/.test(w.text))?.text||'',kind:i%2?'counter':'title'}));
  return {kit:'graphics',style,format:'vertical',shots,report:[],duration};
}
function createRoblox(groups,words,duration){
  // Limited local staging: narration becomes readable captions and a reacting character.
  // The app reports that detailed actions and story props require further work.
  const story={version:1,style:'roblox-shorts',duration,environment:{kit:'kitchen',light:'noon'},
    characters:[{id:'narrator',name:'Alex',mark:'front-left',body:'teal',hair:'short'}],props:[],
    beats:groups.map(g=>({start:g.start,end:g.end,actors:['narrator'],focus:'narrator',description:g.words.map(w=>w.text).join(' '),
      actions:[{type:'react',actor:'narrator',face:/\?/.test(g.words.at(-1).text)?'confused':'neutral'}]}))};
  const {scene}=compileRobloxStory(story,{words,duration});
  scene.report=[{shot:1,issue:'Testing mode: the local director uses a generic character and room. It does not yet stage story-specific actions or props.'}];
  scene.localTesting=true;
  return scene;
}
function buildLocalStyle(style,timing,duration){
  const id=STYLE_NAMES[style];if(!id)throw new Error('Unknown local testing style.');
  const groups=partition(timing?.words,duration);
  return id==='roblox-shorts'?createRoblox(groups,timing.words,duration):createGraphics(id,groups,duration);
}
module.exports={STYLE_NAMES,partition,subject,buildLocalStyle};
