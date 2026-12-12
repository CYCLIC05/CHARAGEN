const {BrowserWindow}=require('electron');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');

let sharedWindow=null,sharedReady=false,queue=Promise.resolve();
function createShared(){
  // No sandbox: the offscreen renderer must read the app's own files (dist, styles, models, tools).
  // On Windows a sandboxed renderer is refused read access to the install directory and Electron aborts
  // before rendering. The window stays offscreen, headless and isolated from node, so this is safe.
  sharedWindow=new BrowserWindow({show:false,width:1280,height:720,webPreferences:{offscreen:true,backgroundThrottling:false,sandbox:false}});
  sharedReady=false;
}
async function reloadShared(window){
  const url=process.env.VITE_DEV_SERVER_URL;
  if(url)await window.loadURL(new URL('/render.html',url).toString());
  else await window.loadFile(path.join(__dirname,'..','dist','render.html'));
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
    if(await window.webContents.executeJavaScript('window.creatorizeRenderReady===true').catch(()=>false))break;
    await new Promise(resolve=>setTimeout(resolve,30));
  }
  if(!await window.webContents.executeJavaScript('window.creatorizeRenderReady===true').catch(()=>false))throw new Error('Renderer fonts or frame engine did not finish loading.');
  sharedReady=true;
}
async function withRenderer(scene,fn,captionWords=[],vertical=false,look={}){
  const run=async()=>{
    try{
      if(!sharedWindow||sharedWindow.isDestroyed())createShared();
      if(!sharedReady)await reloadShared(sharedWindow);
      const window=sharedWindow;
      await window.webContents.executeJavaScript(`window.setCreatorizeScene(${JSON.stringify(scene)})`);
      await window.webContents.executeJavaScript(`window.setCreatorizeCaptions(${JSON.stringify(captionWords)},${JSON.stringify(vertical)})`);
      await window.webContents.executeJavaScript(`window.setCreatorizeLook(${JSON.stringify(look||{})})`);
      return await fn(async(time,format='jpeg')=>{
        const data=await window.webContents.executeJavaScript(`window.renderCreatorizeFrame(${Number(time)},${JSON.stringify(format)})`);
        return Buffer.from(data.slice(data.indexOf(',')+1),'base64');
      });
    }catch(error){
      const victim=sharedWindow;sharedWindow=null;sharedReady=false;
      setTimeout(()=>{try{victim?.destroy();}catch{}},250);
      throw error;
    }
  };
  const chained=queue.then(run);
  queue=chained.catch(()=>{});
  return chained;
}
async function measureFrame(){
  if(!sharedWindow||sharedWindow.isDestroyed())return null;
  return sharedWindow.webContents.executeJavaScript('window.measureCreatorizeFrame?window.measureCreatorizeFrame():null');
}
async function renderKeyframes(scene,dir,onProgress=()=>{},look={}){
  if(!scene.shots?.length)throw new Error('Build scenes before verification.');
  const folder=path.join(dir,'verification');fs.mkdirSync(folder,{recursive:true});
  const manifest=[];let offset=0;
  await withRenderer(scene,async frame=>{
    for(let i=0;i<scene.shots.length;i++){
      const shot=scene.shots[i];
      for(const [j,fraction] of [0.2,0.5,0.8].entries()){
        const time=offset+shot.duration*fraction;
        const file=path.join(folder,`shot-${String(i+1).padStart(3,'0')}-${j+1}.jpg`);
        fs.writeFileSync(file,await frame(time,'jpeg'));
        const stats=await measureFrame();
        manifest.push(stats?{shotId:shot.id,time,file,stats}:{shotId:shot.id,time,file});
      }
      offset+=shot.duration;onProgress((i+1)/scene.shots.length);
    }
  },[],false,look);
  fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(manifest,null,2));
  return manifest;
}
async function renderFrames(scene,dir,times){
  const results=[];
  await withRenderer(scene,async frame=>{
    for(const time of times){
      const file=path.join(dir,`frame-${String(Math.round(time*1000)).padStart(7,'0')}.jpg`);
      fs.writeFileSync(file,await frame(time,'jpeg'));
      results.push({time,file,stats:await measureFrame()});
    }
  },['flat3','roblox','roblox2','paint','flat2','cartoon3d','lowpoly','scp','build3d','doc3d'].includes(scene.style)?(scene.captions||[]):[]);
  return results;
}
async function exportMp4(scene,dir,audio,onProgress=()=>{},fps=30,options={}){
  if(!scene.shots?.length)throw new Error('Build scenes before exporting.');
  const duration=scene.shots.reduce((sum,shot)=>sum+Number(shot.duration||0),0);
  if(!duration)throw new Error('Scene duration must be positive.');
  // The flat kit renders natively at 9:16, so it is never cropped and is always saved as the main video.
  const native=['flat','lowpoly','roblox-comparison','roblox-shorts','arcade-motiongraphics','motion-graphics-v3','face-kit','vox-collage','stickman','roblox-3d','three-uss'].includes(scene.kit)||(scene.kit==='build3d'&&scene.format!=='wide'),paintKit=scene.kit==='paint'||scene.kit==='scp'||(scene.kit==='build3d'&&scene.format==='wide');
  const file=path.join(dir,options.vertical&&!native&&!paintKit?'video-vertical.mp4':'video.mp4'),temp=path.join(dir,'video-exporting.mp4');
  const args=['-y','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0'];
  const hasVoice=!!(audio&&fs.existsSync(audio)),hasMusic=!!(options.music&&fs.existsSync(options.music)),hasSfx=!!(options.sfx&&fs.existsSync(options.sfx));
  if(hasVoice)args.push('-i',audio);
  if(hasMusic)args.push('-stream_loop','-1','-i',options.music);
  if(hasSfx)args.push('-i',options.sfx);
  if(options.vertical&&!native&&!paintKit)args.push('-vf','crop=405:720:437:0,scale=1080:1920:flags=lanczos');
  if(native)args.push('-vf','scale=1080:1920:flags=lanczos');
  args.push('-c:v','libx264','-preset',native||paintKit?'medium':'ultrafast','-crf',native||paintKit?'18':'20','-pix_fmt','yuv420p');
  // Reference loudness target: -14 LUFS, heavily compressed.
  const loudness=options.loudness?`,loudnorm=I=${options.loudness}:LRA=3:TP=-1.5`:'';
  if(hasVoice&&hasMusic){
    if(hasSfx){
      // The music is ducked by the voice (the reference mix is keyed from word timing; the level ride is fine here),
      // the SFX stem sits at its synthesized level, and everything sums without amix attenuation.
      args.push('-filter_complex',`[1:a]apad,atrim=duration=${duration},asplit=2[voice][duckkey];[2:a]volume=0.34,apad,atrim=duration=${duration}[main];[main][duckkey]sidechaincompress=threshold=0.03:ratio=8:attack=120:release=600[duck];[3:a]apad,atrim=duration=${duration}[sfx];[voice][duck][sfx]amix=inputs=3:duration=first:normalize=0${loudness}[mix]`,'-map','0:v','-map','[mix]');
    }else{
      args.push('-filter_complex',`[1:a]apad,atrim=duration=${duration}[voice];[2:a]volume=0.14,apad,atrim=duration=${duration}[music];[voice][music]amix=inputs=2:duration=first:dropout_transition=0${loudness}[mix]`,'-map','0:v','-map','[mix]');
    }
  }else if(hasVoice&&hasSfx){
    args.push('-filter_complex',`[1:a]apad,atrim=duration=${duration}[voice];[2:a]apad,atrim=duration=${duration}[sfx];[voice][sfx]amix=inputs=2:duration=first:normalize=0${loudness}[mix]`,'-map','0:v','-map','[mix]');
  }else if(hasVoice&&!hasMusic&&!hasSfx)args.push('-map','0:v','-map','1:a','-af',`apad${loudness}`);
  else if(hasMusic)args.push('-filter_complex',`[1:a]volume=0.14,apad,atrim=duration=${duration}${loudness}[music]`,'-map','0:v','-map','[music]');
  else if(hasSfx)args.push('-filter_complex',`[1:a]apad,atrim=duration=${duration}${loudness}[sfx]`,'-map','0:v','-map','[sfx]');
  if(hasVoice||hasMusic||hasSfx)args.push('-c:a','aac','-b:a','192k','-ar','48000','-ac','2','-t',String(duration)); // standard 48 kHz stereo: loudnorm upsamples, and many players stay silent on 96 kHz mono
  // ffmpeg ignores -vf when -filter_complex is present, which silently dropped the 1080x1920 upscale whenever
  // music or sound effects were mixed. Fold the video filter into the same graph instead.
  const vfAt=args.indexOf('-vf'),fcAt=args.indexOf('-filter_complex');
  if(vfAt>=0&&fcAt>=0){
    const vf=args[vfAt+1];args.splice(vfAt,2);
    const fc=args.indexOf('-filter_complex');args[fc+1]=`[0:v]${vf}[vout];`+args[fc+1];
    const mapAt=args.findIndex((v,i)=>v==='-map'&&args[i+1]==='0:v');if(mapAt>=0)args[mapAt+1]='[vout]';
  }
  args.push('-movflags','+faststart',temp);
  try{
    await withRenderer(scene,async frame=>{
      const child=spawn('ffmpeg',args,{windowsHide:true});let errors='';
      child.stderr.on('data',chunk=>errors+=chunk.toString().slice(-2000));
      const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error(errors||`ffmpeg exited ${code}`)));});
      const total=Math.ceil(duration*fps);
      try{
        for(let i=0;i<total;i++){
          const data=await frame(Math.min(duration-0.001,i/fps));
          if(!child.stdin.write(data))await new Promise((resolve,reject)=>{
            const cleanup=()=>{child.stdin.off('drain',onDrain);child.stdin.off('error',onError);};
            const onDrain=()=>{cleanup();resolve();};
            const onError=error=>{cleanup();reject(error);};
            child.stdin.once('drain',onDrain);child.stdin.once('error',onError);
          });
          if(i%fps===0)onProgress(i/total);
        }
        child.stdin.end();await done;
      }catch(error){child.kill();throw error;}
    },options.captionWords||[],!!options.vertical,options.look||{});
    fs.rmSync(file,{force:true});fs.renameSync(temp,file);onProgress(1);return file;
  }catch(error){fs.rmSync(temp,{force:true});throw error;}
}
module.exports={renderKeyframes,renderFrames,exportMp4,withRenderer};
