// Original, deterministic render specimens. These are not automatic story plans.
const fs=require('node:fs');
const path=require('node:path');
const out=path.resolve(process.argv[2]||'.runtime-test/local-graphics');
fs.mkdirSync(out,{recursive:true});
const scenes={
  arcade:{kit:'graphics',style:'arcade-motiongraphics',shots:[
    {title:'The challenge',duration:3,text:'A tiny garden begins',number:'LEVEL 01',visual:'garden'},
    {title:'The reward',duration:3,text:'Three seeds take root',number:'03',visual:'garden'}]},
  editorial:{kit:'graphics',style:'motion-graphics-v3',shots:[
    {title:'The idea',duration:3,text:'A garden in the city',kind:'title'},
    {title:'The change',duration:3,text:'Small spaces grow big ideas',number:'03',kind:'counter'}]}
};
for(const [name,scene] of Object.entries(scenes))fs.writeFileSync(path.join(out,`${name}.json`),JSON.stringify(scene,null,2));
console.log(`Wrote original specimens to ${out}`);
