'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { planFromScript, validateDocumentaryPlan } = require('./documentary-spec.cjs');

// Turn a reviewed narration into a reproducible Three.js Documentary Depth film.
// This deliberately uses clearly labeled procedural illustrations; it never presents them as archive evidence.
function buildFilmSource(plan, title, topic = '') {
  const data = JSON.stringify(plan.shots.map((s) => {const asset=(plan.assets||[]).find(item=>(s.assetIds||[]).includes(item.id));const source=asset&&(plan.sources||[]).find(item=>item.id===asset.sourceId);return { id: s.id, start: s.start, end: s.end, text: s.narration, mode: s.mode, image: s.image || null, sourceLabel: source?`${source.title} · ${source.creator} · ${source.license}`:'' };})).replace(/</g, '\\u003c');
  const safeTitle = JSON.stringify(String(title || 'Documentary').slice(0, 120)).replace(/</g, '\\u003c');
  const ocean = /ocean|sea|marine|underwater|deep.?water|abyss|whale|coral/i.test(`${topic} ${title} ${plan.shots.map(s=>s.narration).join(' ')}`);
  return `import { THREE, bindToHyperFrames, depthMaterial } from "./assets/vendor/launch.js";
const SHOTS = ${data}; const TITLE = ${safeTitle}; const OCEAN = ${ocean};
function labelTexture(heading, body, mode) {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 700; const x = c.getContext('2d');
  x.fillStyle = mode === 'reconstruction' ? '#182126' : '#eee4cf'; x.fillRect(0,0,c.width,c.height);
  x.strokeStyle = mode === 'reconstruction' ? '#d9b66e' : '#806b4d'; x.lineWidth = 12; x.strokeRect(22,22,c.width-44,c.height-44);
  x.fillStyle = mode === 'reconstruction' ? '#e5d7b7' : '#30291f'; x.font = 'bold 42px sans-serif'; x.fillText(heading.toUpperCase().slice(0,70),64,100);
  x.font = '32px sans-serif'; const words=body.split(/\\s+/); let line='', y=170;
  for(const word of words){const next=line?line+' '+word:word;if(x.measureText(next).width>1040){x.fillText(line,64,y);line=word;y+=44;if(y>570)break;}else line=next;} if(line&&y<=610)x.fillText(line,64,y);
  x.fillStyle='#a43b2f'; x.font='bold 25px sans-serif'; x.fillText(mode==='reconstruction'?'ILLUSTRATIVE RECONSTRUCTION':'STORYBOARD VISUAL — SOURCE MATERIAL NOT SUPPLIED',64,646);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace; return tex;
}
export async function film(stage, tl) {
  const T=THREE; stage.bg.set(OCEAN?'#071820':'#111719'); stage.scene.background=stage.bg;
  stage.scene.add(new T.HemisphereLight('#d8e0e4','#241a12',1.6));
  const key=new T.DirectionalLight('#ffe8c4',3.2); key.position.set(-3,6,5); stage.scene.add(key);
  const fill=new T.DirectionalLight('#9db6c7',1.2); fill.position.set(4,2,-3); stage.scene.add(fill);
  const duration=SHOTS.at(-1)?.end||10; const cam=stage.cam; Object.assign(cam,{x:0,y:1.2,z:7,tx:0,ty:0,tz:0,focus:-1});
  const textureCache=new Map();
  const loadTexture=(file)=>{if(!textureCache.has(file)){const loader=new T.TextureLoader();textureCache.set(file,new Promise((resolve,reject)=>loader.load('/assets/'+file,resolve,undefined,reject)));}return textureCache.get(file);};
  for(let i=0;i<SHOTS.length;i++){
    const s=SHOTS[i];
    const g=new T.Group(); g.visible=false; stage.scene.add(g);
    const mat=(color,roughness=.8)=>new T.MeshStandardMaterial({color,roughness});
    const box=(w,h,d,color,x,y,z,rz=0)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(color));m.position.set(x,y,z);m.rotation.z=rz;g.add(m);return m;};
    if(s.image){
      let texture=await loadTexture(s.image);
      texture.colorSpace=T.SRGBColorSpace;
      if(s.sourceLabel){const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=675;const ctx=canvas.getContext('2d');ctx.drawImage(texture.image,0,0,canvas.width,canvas.height);const shade=ctx.createLinearGradient(0,565,0,675);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.86)');ctx.fillStyle=shade;ctx.fillRect(0,565,canvas.width,110);ctx.fillStyle='#fff';ctx.font='bold 20px sans-serif';ctx.shadowColor='#000';ctx.shadowBlur=4;ctx.fillText(('SOURCE: '+s.sourceLabel).slice(0,150),32,645,1135);texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;}
      const bg=new T.Mesh(new T.PlaneGeometry(16,9),new T.MeshBasicMaterial({map:texture,depthWrite:false}));bg.position.set(0,0,-6.5);bg.userData.depthMat=depthMaterial(null);bg.userData.depthMat.uniforms.fixedZ.value=6.5;g.add(bg);
    } else if(s.mode==='archive_table'){
      box(5.3,.18,3.6,'#35271d',0,-.62,0);
      box(2.5,.055,1.72,'#e5d9be',-.55,-.48,.05,-.07);
      box(1.55,.06,1.25,'#c6b995',1.18,-.45,-.25,.13);
      box(.95,.045,.72,'#ded2b3',.2,-.42,1.05,-.16);
      for(let p=0;p<8;p++){const pin=new T.Mesh(new T.SphereGeometry(.035,10,8),mat(p%2?'#b18b4c':'#9b4439'));pin.position.set(-1.45+(p%4)*.83,-.405,-.48+Math.floor(p/4)*.65);g.add(pin);}
    } else if(s.mode==='map') {
      box(5.2,.09,3.55,'#ddcfad',0,-.52,0);
      const path=new T.LineCurve3(new T.Vector3(-1.8,-.45,1.1),new T.Vector3(1.6,-.45,-1.0));
      const pts=path.getPoints(40); const geo=new T.BufferGeometry().setFromPoints(pts); g.add(new T.Line(geo,new T.LineBasicMaterial({color:'#a33d31'})));
      for(let p=0;p<5;p++){const pin=new T.Mesh(new T.SphereGeometry(.055,12,8),mat('#a33d31'));pin.position.set(-1.5+p*.72,-.34,.8-p*.43);g.add(pin);}
      for(let ring=0;ring<5;ring++){const loop=new T.Mesh(new T.TorusGeometry(.34+ring*.24,.012,4,64),new T.MeshBasicMaterial({color:ring%2?'#8c8067':'#b3a17e'}));loop.rotation.x=Math.PI/2;loop.position.set(-.5,-.455,.05);g.add(loop);}
    } else if(OCEAN) {
      const seabed=new T.Mesh(new T.PlaneGeometry(16,16,40,40),mat('#182d32'));seabed.rotation.x=-Math.PI/2;seabed.position.y=-1.05;g.add(seabed);
      for(let r=0;r<15;r++){const rock=new T.Mesh(new T.DodecahedronGeometry(.25+((r*7)%5)*.09,1),mat(['#294047','#34454a','#25373c'][r%3]));rock.position.set(-3.8+(r*1.37)%7,-.72,-2+(r%5)*.58);rock.scale.y=.55;g.add(rock);}
      for(let c=0;c<5;c++){const x=-3.1+c*1.42,z=-1.45+(c%2)*.42;const trunk=new T.Mesh(new T.CylinderGeometry(.035,.11,1.05,7),mat(c%2?'#a65b55':'#d0785a'));trunk.position.set(x,-.28,z);g.add(trunk);for(let b=0;b<3;b++){const branch=new T.Mesh(new T.CylinderGeometry(.018,.04,.48,6),trunk.material);branch.position.set(x+(b-1)*.16,.02,z);branch.rotation.z=(b-1)*.48;g.add(branch);}}
      for(let f=0;f<3;f++){const fish=new T.Group();const body=new T.Mesh(new T.SphereGeometry(.62,24,16),mat(['#2f8493','#d29a52','#537f85'][f]));body.scale.set(1,.42,.48);fish.add(body);const tail=new T.Mesh(new T.ConeGeometry(.25,.42,3),mat('#b8d2cb'));tail.position.x=-.68;tail.rotation.z=Math.PI/2;fish.add(tail);const eye=new T.Mesh(new T.SphereGeometry(.055,12,8),new T.MeshBasicMaterial({color:'#fff4dc'}));eye.position.set(.42,.11,.41);fish.add(eye);fish.position.set(-1.15+f*1.05,.15+(f%2)*.52,-.25-f*.4);fish.rotation.y=(f-1)*.24;g.add(fish);tl.fromTo(fish.position,{x:fish.position.x-.45},{x:fish.position.x+.45,duration:Math.max(1,(s.end-s.start)*.82),ease:'sine.inOut',yoyo:true,repeat:-1},s.start);}
      const jelly=new T.Group();const bell=new T.Mesh(new T.SphereGeometry(.47,20,14,0,Math.PI*2,0,Math.PI*.62),new T.MeshStandardMaterial({color:'#55bfc1',emissive:'#1b8f9b',emissiveIntensity:1.3,transparent:true,opacity:.86,roughness:.25}));bell.scale.set(1,.75,1);jelly.add(bell);for(let t=0;t<7;t++){const curve=new T.CatmullRomCurve3([new T.Vector3(-.36+t*.12,-.18,0),new T.Vector3(-.4+t*.13,-.5,.06),new T.Vector3(-.45+t*.14,-.82,.11)]);const tendril=new T.Mesh(new T.TubeGeometry(curve,14,.018,5,false),new T.MeshBasicMaterial({color:'#52c4c7'}));jelly.add(tendril);}jelly.position.set(.48,.55,-.5);g.add(jelly);
      const glow=new T.PointLight('#55ccd2',9,5);glow.position.set(.3,1.5,.6);g.add(glow);
    } else {
      // A small layered 3D reconstruction set: terrain, faceted structures and a readable focal form.
      const terrain=new T.Mesh(new T.CylinderGeometry(2.5,2.8,.45,9,1),mat('#4b5146')); terrain.position.y=-.92; g.add(terrain);
      for(let b=0;b<7;b++){const h=.5+((i*17+b*13)%11)/10,w=.35+((b%3)*.12);const building=new T.Mesh(new T.BoxGeometry(w,h,w),mat(['#68716c','#89735d','#59646a'][b%3]));building.position.set(-1.55+(b%4)*1.0,-.55+h/2,-.75+Math.floor(b/4)*1.0);building.rotation.y=(b%2)*.16;g.add(building);}
      const subject=new T.Mesh(new T.IcosahedronGeometry(.42,1),mat('#d4ad67'));subject.position.set(.25,-.02,.15);g.add(subject);
      const light=new T.PointLight('#e5bd76',18,5); light.position.set(.25,1.1,.4);g.add(light);
    }
    const start=s.start,end=s.end; tl.set(g,{visible:true},start); tl.set(g,{visible:false},end);
    if(s.mode!=='reconstruction'){
      const paper=new T.Mesh(new T.PlaneGeometry(2.2,1.3),new T.MeshBasicMaterial({map:labelTexture(i===0?TITLE:'Field Notes '+String(i+1).padStart(2,'0'),s.text,s.mode),side:T.DoubleSide}));
      paper.rotation.x=-Math.PI/2; paper.position.set(0,-.425,.04); g.add(paper);
    }
    const tabletop=s.mode!=='reconstruction';
    const framing=s.camera?.framing||'medium';
    const base=tabletop?(framing==='overhead'?{x:0,y:7.2,z:4.2,tx:0,ty:-.5,tz:0,focus:-1}:framing==='wide'?{x:0,y:5.4,z:7.4,tx:0,ty:-.5,tz:0,focus:-1}:framing==='close'?{x:(i%2?-.12:.12),y:4.2,z:4.9,tx:0,ty:-.5,tz:0,focus:-1}:{x:0,y:4.8,z:6.0,tx:0,ty:-.5,tz:0,focus:-1}):framing==='close'?{x:0,y:1.25,z:5.5,tx:0,ty:.15,tz:0,focus:-1}:framing==='wide'?{x:0,y:1.5,z:8.0,tx:0,ty:.15,tz:0,focus:-1}:{x:(i%2?-.5:.5),y:1.05,z:6.5,tx:0,ty:.15,tz:0,focus:-1};
    const move=s.camera?.move||'slow_push_in';
    const delta=move==='slow_pull_out'?1.0:move==='pan_left'||move==='pan_right'?.65:move==='tilt_up'||move==='tilt_down'?.3:move==='slow_push_in'?.75:0;
    const target={...base,z:base.z+(move==='slow_pull_out'?delta:move==='slow_push_in'?-delta:0),x:base.x+(move==='pan_right'?delta:move==='pan_left'?-delta:0),y:base.y+(move==='tilt_up'?delta:move==='tilt_down'?-delta:0)};
    tl.set(cam,base,start);
    tl.to(cam,{...target,duration:Math.max(.25,(end-start)*.72),ease:'power2.inOut'},start+.1);
    if(i<SHOTS.length-1)tl.to(cam,{z:6.7,duration:.24,ease:'power1.in'},Math.max(start,end-.28));
  }
  stage.scene.traverse(o=>{if(o.isMesh&&!o.userData.depthMat)o.userData.depthMat=depthMaterial(null);});
  await bindToHyperFrames(stage,tl);
}
`;
}

function createNativeFilm(projectDir, { script, title, topic = '', duration, sources = [], claims = [], assets = [], voicePath } = {}) {
  const text=String(script||'').trim(); if(!text) throw new Error('Add or write the documentary narration before building.');
  const filmDir=path.join(projectDir,'film'); fs.mkdirSync(path.join(filmDir,'film'),{recursive:true});
  fs.mkdirSync(path.join(filmDir,'_world'),{recursive:true});
  const plan=planFromScript(text,Number(duration));
  plan.sources=sources.map((source,index)=>({...source,id:String(source.id||`source-${index+1}`),title:String(source.title||source.name||`Source ${index+1}`),creator:String(source.creator||'unknown'),license:String(source.license||'unknown'),accessedAt:String(source.accessedAt||new Date().toISOString())}));
  plan.claims=claims;
  plan.assets=assets;
  for(const asset of assets){const file=path.resolve(projectDir,asset.path);if(!file.startsWith(path.resolve(projectDir)+path.sep)||!fs.existsSync(file))throw new Error(`Documentary source image is missing: ${asset.title||asset.id}.`);}
  plan.assets=assets;
  for(const shot of plan.shots){const spoken=shot.narration.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();shot.claimIds=plan.claims.filter(claim=>{if(claim.shotId===shot.id)return true;const statement=String(claim.text||'').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();return statement.length>=12&&spoken.includes(statement);}).map(claim=>claim.id);const asset=assets.find(item=>item.shotId===shot.id);if(asset){shot.assetIds=[asset.id];shot.image=path.basename(asset.path);}}
  validateDocumentaryPlan(plan);
  fs.writeFileSync(path.join(filmDir,'film','film.js'),buildFilmSource(plan,title,topic));
  fs.writeFileSync(path.join(filmDir,'_world','events.json'),JSON.stringify({duration:Number(duration),events:plan.shots.map(s=>({id:s.id,t:s.start}))},null,2));
  fs.writeFileSync(path.join(filmDir,'_world','world.json'),JSON.stringify({title:String(title||'Documentary'),illustrative:true},null,2));
  fs.writeFileSync(path.join(projectDir,'documentary-plan.json'),JSON.stringify(plan,null,2));
  if(voicePath&&fs.existsSync(voicePath)){const out=path.join(filmDir,'audio','mix');fs.mkdirSync(out,{recursive:true});fs.copyFileSync(voicePath,path.join(out,'mix.wav'));}
  return {filmDir,plan};
}

function attachShotImages(projectDir, plan, title, topic, plates) {
  const byId=new Map(plates.map(x=>[x.id,x.file]));
  for(const shot of plan.shots)shot.image=shot.image||byId.get(shot.id)||null;
  fs.writeFileSync(path.join(projectDir,'documentary-plan.json'),JSON.stringify(plan,null,2));
  fs.writeFileSync(path.join(projectDir,'film','film','film.js'),buildFilmSource(plan,title,topic));
}

module.exports={createNativeFilm,attachShotImages,buildFilmSource};
