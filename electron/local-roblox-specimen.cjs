// An original test of local cast, expression, staging and camera. It does not use an AI service.
const fs = require('node:fs');
const path = require('node:path');
const {compileRobloxStory} = require('./roblox-local-director.cjs');

function makeSpecimen() {
  const lines = [
    'Mika finds a mysterious key in the kitchen.',
    'Tari thinks the tiny key opens a treasure chest.',
    'Mika points toward the cupboard and smiles.',
    'Tari wonders what the key might open.'
  ];
  let count = 0;
  const starts = lines.map(line => { const start = count; count += line.split(/\s+/).length; return start; });
  const words = lines.join(' ').split(/\s+/).map((text, i) => ({text, start:i * 0.35, end:i * 0.35 + 0.3}));
  const clock=i=>Math.round(i*.35*1000)/1000;
  const story={version:1,style:'roblox-shorts',duration:clock(count),environment:{kit:'kitchen',light:'noon'},
    characters:[{id:'mika',name:'Mika',body:'teal',hair:'short',mark:'front-left'},{id:'tari',name:'Tari',body:'purple',hair:'bun',mark:'front-right'}],
    props:[{id:'key',type:'key',slot:'table'}],
    beats:[
      {start:0,end:clock(starts[1]),actors:['mika'],focus:'mika',description:'Mika notices a key.',actions:[{type:'react',actor:'mika',face:'surprised'},{type:'attach',actor:'mika',prop:'key',hand:'right',at:clock(3)}]},
      {start:clock(starts[1]),end:clock(starts[2]),actors:['mika','tari'],focus:'tari',description:'Tari imagines a treasure.',actions:[{type:'react',actor:'tari',face:'excited'}]},
      {start:clock(starts[2]),end:clock(starts[3]),actors:['mika'],focus:'mika',description:'Mika points.',actions:[{type:'point',actor:'mika'},{type:'react',actor:'mika',face:'happy'}]},
      {start:clock(starts[3]),end:clock(count),actors:['mika','tari'],focus:'tari',description:'Tari wonders about the key.',actions:[{type:'react',actor:'tari',face:'confused'}]}
    ]};
  const timing={words,duration:story.duration};
  const {plan,scene}=compileRobloxStory(story,timing);
  // Leave enough space around Mika's hand and held object in this specimen.
  for (const shot of scene.shots) for (const camera of shot.flat.camera || []) if (camera.on === 'mika') camera.fov=52;
  scene.attachments[0].offset=[0.08,0,0.15];
  return {story,plan,timing,scene};
}

if (require.main === module) {
  const dir = path.resolve(process.argv[2] || '.runtime-test/local-roblox');
  fs.mkdirSync(dir,{recursive:true});
  const data = makeSpecimen();
  for (const [name, value] of Object.entries(data)) fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(value,null,2));
  console.log(JSON.stringify({shots:data.scene.shots.length,report:data.scene.report}));
}
module.exports = {makeSpecimen};
