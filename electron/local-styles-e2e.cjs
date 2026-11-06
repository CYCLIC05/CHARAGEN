// Local end-to-end fixture: existing narration -> cleaning -> Whisper -> three scene files.
const fs=require('node:fs');
const path=require('node:path');
const {cleanAudio,alignAudio,probeDuration}=require('./media.cjs');
const {buildLocalStyle}=require('./local-style-planner.cjs');
const dir=path.resolve(process.argv[2]||'.runtime-test/three-style-e2e');
const narration='A seed waits in a garden. One day a flower grows.';
(async()=>{
  const cleaned=await cleanAudio(path.join(dir,'voice.wav'),dir,()=>{},'ffmpeg','ffprobe');
  const timing=await alignAudio(cleaned.clean,dir,path.resolve('tools/whisper/whisper-cli.exe'),path.resolve('tools/whisper/ggml-base.en.bin'),()=>{},undefined,narration);
  const duration=await probeDuration(cleaned.clean);
  fs.writeFileSync(path.join(dir,'timing.json'),JSON.stringify(timing,null,2));
  for(const [id,name] of [['roblox','Roblox Shorts'],['arcade','Arcade Motion Graphics'],['editorial','Editorial Motion Graphics']]){
    const scene=buildLocalStyle(name,timing,duration);
    fs.writeFileSync(path.join(dir,`${id}.json`),JSON.stringify(scene,null,2));
    console.log(`${name}: ${scene.shots.length} scenes, ${duration.toFixed(2)} seconds`);
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
