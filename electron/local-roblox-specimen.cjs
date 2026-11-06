// An original test of local cast, expression, staging and camera. It does not use an AI service.
const fs = require('node:fs');
const path = require('node:path');
const roblox = require('./roblox.cjs');

function makeSpecimen() {
  const lines = [
    'Mika finds a mysterious key in the kitchen.',
    'Tari thinks the tiny key opens a treasure chest.',
    'Mika points toward the cupboard and smiles.',
    'The key opens a box of tea bags.'
  ];
  let count = 0;
  const starts = lines.map(line => { const start = count; count += line.split(/\s+/).length; return start; });
  const words = lines.join(' ').split(/\s+/).map((text, i) => ({text, start:i * 0.35, end:i * 0.35 + 0.3}));
  const plan = {
    cast: [{id:'mika', name:'Mika', body:'teal', hair:'short'}, {id:'tari', name:'Tari', body:'purple', hair:'bun'}],
    places: [{id:'kitchen', kit:'kitchen', light:'noon', objects:[{id:'key',type:'key',slot:'table'}]}],
    shots: [
      {from:starts[0], place:'kitchen', beat:'Mika notices a mysterious key.', who:[{id:'mika',mark:'front-left'}], framings:[{at:starts[0],on:'object:key',move:'insert'},{at:starts[0]+3,on:'mika',move:'hold',join:'cut'}], faces:[{at:starts[0],who:'mika',face:'surprised'}]},
      {from:starts[1], place:'kitchen', beat:'Tari imagines a treasure.', who:[{id:'tari',mark:'front-right'}], framings:[{at:starts[1],on:'tari',move:'hold'}], faces:[{at:starts[1],who:'tari',face:'excited'}]},
      {from:starts[2], place:'kitchen', beat:'Mika points toward the cupboard.', who:[{id:'mika',mark:'front-left'}], framings:[{at:starts[2],on:'mika',move:'hold'}], faces:[{at:starts[2],who:'mika',face:'happy'}], acts:[{at:starts[2],who:'mika',act:'point'}]},
      {from:starts[3], place:'kitchen', beat:'A modest discovery gets a reaction.', who:[{id:'tari',mark:'front-right'}], framings:[{at:starts[3],on:'tari',move:'face-close'}], faces:[{at:starts[3],who:'tari',face:'confused'}]}
    ]
  };
  return {plan, timing:{words, duration:count * 0.35}, scene:roblox.buildScene(plan,{words},count * 0.35)};
}

if (require.main === module) {
  const dir = path.resolve(process.argv[2] || '.runtime-test/local-roblox');
  fs.mkdirSync(dir,{recursive:true});
  const data = makeSpecimen();
  for (const [name, value] of Object.entries(data)) fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(value,null,2));
  console.log(JSON.stringify({shots:data.scene.shots.length,report:data.scene.report}));
}
module.exports = {makeSpecimen};
