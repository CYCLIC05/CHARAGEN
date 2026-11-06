const {app}=require('electron');
const path=require('node:path');const fs=require('node:fs');
const root=path.resolve('.runtime-test/local-styles-ui');fs.mkdirSync(root,{recursive:true});app.setPath('userData',root);
let seen=false;
app.on('browser-window-created',(_e,win)=>{if(seen)return;seen=true;win.webContents.once('did-finish-load',async()=>{
  try{
    await win.webContents.executeJavaScript("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('New project'))?.click()");
    await new Promise(r=>setTimeout(r,500));
    await win.webContents.executeJavaScript("document.querySelector('.style-trigger')?.click()");
    await new Promise(r=>setTimeout(r,500));
    fs.writeFileSync(path.join(root,'picker.png'),(await win.webContents.capturePage()).toPNG());
  }catch(e){fs.writeFileSync(path.join(root,'error.txt'),String(e.stack||e));}
  app.exit();
});});
require('./main.cjs');
