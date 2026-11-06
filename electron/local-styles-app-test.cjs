// Isolated desktop integration test; never touches the owner's app workspace.
const {app}=require('electron');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve('.runtime-test/three-style-app-test',String(Date.now()));
fs.mkdirSync(root,{recursive:true});
app.setPath('userData',root);
let started=false;
app.on('browser-window-created',(_event,win)=>{
  if(started)return;
  started=true;
  win.webContents.once('did-finish-load',async()=>{
    try{
      const voice=path.resolve('.runtime-test/three-style-e2e/voice.wav');
      const script='A seed waits in a garden. One day a flower grows.';
      for(const style of ['Roblox Shorts','Arcade Motion Graphics','Editorial Motion Graphics']){
        const input={title:`Test ${style}`,topic:'A seed in a garden',style,quality:'Standard',duration:1,channel:'',directions:'',script,voiceFile:voice,format:'vertical'};
        const project=await win.webContents.executeJavaScript(`window.creatorize.create(${JSON.stringify(input)})`);
        await win.webContents.executeJavaScript(`window.creatorize.runStage(${JSON.stringify(project.id)},'align')`);
        const built=await win.webContents.executeJavaScript(`window.creatorize.runStage(${JSON.stringify(project.id)},'build')`);
        if(!built.scene?.shots?.length)throw new Error(`${style}: no scenes`);
        const exported=await win.webContents.executeJavaScript(`window.creatorize.runStage(${JSON.stringify(project.id)},'render',{fps:10,captions:true,srt:false})`);
        if(!exported.export_path||!fs.existsSync(exported.export_path))throw new Error(`${style}: export missing`);
        fs.appendFileSync(path.join(root,'results.jsonl'),JSON.stringify({style,shots:built.scene.shots.length,export:exported.export_path})+'\n');
      }
      app.exit(0);
    }catch(error){fs.writeFileSync(path.join(root,'error.txt'),String(error.stack||error));app.exit(1);}
  });
});
require('./main.cjs');
