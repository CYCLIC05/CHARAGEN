import * as THREE from 'three';
import { drawRoblox2Caption, type StoryCaption } from './flat/roblox2-captions';
import type { Scene, Shot, Element3D } from './types';
import { shotAt } from './ScenePreview';
import { configureLook, renderPolished, cameraGlide, sceneFog, castable, type RenderLook } from './toon';
import { FlatEngine, isFlatScene, FLAT_RENDER_SIZE, type FlatScene, type FlatShot } from './flat/engine';
import { PaintEngine, PAINT_SIZE, type PaintScene } from './paint/engine';
import { LowPolyEngine, LP_SIZE, type LpScene } from './lowpoly/engine';
import { ScpEngine, SCP_SIZE, type ScpScene } from './scp/engine';
import { Build3dEngine, B3_SIZE, type BScene } from './build3d/engine';
import { drawGraphics, type GraphicScene } from './intelligence/graphics';
let b3:Build3dEngine|null=null,b3Active=false;
let scp:ScpEngine|null=null,scpActive=false;
let lp:LowPolyEngine|null=null,lpActive=false;

const canvas=document.getElementById('frame') as HTMLCanvasElement;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1280,720,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,1280/720,.1,100);
const captionCanvas=document.createElement('canvas');captionCanvas.width=1024;captionCanvas.height=128;
const captionTexture=new THREE.CanvasTexture(captionCanvas);
const captionScene=new THREE.Scene(),captionCamera=new THREE.OrthographicCamera(0,1280,720,0,-1,1);
const captionSprite=new THREE.Sprite(new THREE.SpriteMaterial({map:captionTexture,transparent:true,depthTest:false}));captionSprite.position.set(640,100,0);captionSprite.scale.set(1024,128,1);captionScene.add(captionSprite);
const keyLight=new THREE.DirectionalLight(0xffffff,2.4);keyLight.position.set(5,9,6);keyLight.shadow.camera.left=-20;keyLight.shadow.camera.right=20;keyLight.shadow.camera.top=20;keyLight.shadow.camera.bottom=-20;
world.add(new THREE.HemisphereLight(0xffffff,0x8493a0,2));world.add(keyLight);
const group=new THREE.Group();world.add(group);
let scene:Scene={shots:[]},active=-1,objects:{mesh:THREE.Object3D;data:Element3D}[]=[],captionWords:{text:string;start:number;end:number}[]=[],captionVertical=false,look:RenderLook={};
function clear(){group.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.geometry.dispose();(obj.material as THREE.Material).dispose();}if(obj instanceof THREE.Sprite){(obj.material as THREE.SpriteMaterial).map?.dispose();(obj.material as THREE.Material).dispose();}});group.clear();objects=[];}
function loadShot(shot:Shot){
  clear();world.background=new THREE.Color(shot.background||'#dce8e8');world.fog=sceneFog(shot,look);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),new THREE.MeshStandardMaterial({color:shot.background||'#dce8e8',roughness:1}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-1.8;floor.receiveShadow=!!look.shadows;group.add(floor);
  for(const item of shot.elements||[]){
    if(!item?.id||!Array.isArray(item.position))continue;
    let geometry:THREE.BufferGeometry;
    if(item.type==='sphere')geometry=new THREE.SphereGeometry(.7,24,16);
    else if(item.type==='cylinder')geometry=new THREE.CylinderGeometry(.55,.55,1.4,24);
    else if(item.type==='cone')geometry=new THREE.ConeGeometry(.7,1.5,24);
    else geometry=new THREE.BoxGeometry(1.4,1.4,1.4);
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:item.color||'#90adb5',roughness:.76,metalness:.04}));
    mesh.position.set(...item.position);mesh.scale.set(...(item.scale||[1,1,1]));if(item.rotation)mesh.rotation.set(...item.rotation);group.add(mesh);objects.push({mesh,data:item});castable(mesh,look);
    if(item.text){const labelCanvas=document.createElement('canvas');labelCanvas.width=1024;labelCanvas.height=256;const ctx=labelCanvas.getContext('2d')!;ctx.fillStyle='#263238';ctx.font='bold 60px Arial';ctx.textAlign='center';ctx.fillText(item.text.slice(0,42),512,135,930);const texture=new THREE.CanvasTexture(labelCanvas);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));label.position.copy(mesh.position).add(new THREE.Vector3(0,1.25,0));label.scale.set(5,1.25,1);group.add(label);}
  }
}
declare global { interface Window { setCreatorizeScene:(value:Scene)=>void|Promise<unknown>; setCreatorizeLook:(value:RenderLook)=>void; setCreatorizeCaptions:(words:{text:string;start:number;end:number}[],vertical?:boolean)=>void; renderCreatorizeFrame:(time:number,format?:'jpeg'|'png')=>string; measureCreatorizeFrame:()=>unknown; creatorizeRenderReady:boolean } }
let flat:FlatEngine|null=null,flatActive=false,flatScene:FlatScene|null=null;
function flatShotAt(scene:FlatScene,time:number){
  let offset=0;
  for(let i=0;i<scene.shots.length;i++){
    const shot=scene.shots[i],duration=Number(shot.duration)||0;
    if(time<offset+duration||i===scene.shots.length-1)return {shot,local:Math.max(0,time-offset)};
    offset+=duration;
  }
  return {shot:null,local:0};
}
function drawFlatCaption(time:number,width:number,height:number){
  const word=captionWords.find(item=>time>=item.start&&time<=item.end);if(!word)return;
  const ctx=captionCanvas.getContext('2d')!;ctx.clearRect(0,0,1024,128);
  ctx.font='900 88px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=14;ctx.strokeStyle='#14121a';ctx.fillStyle='#ffffff';
  ctx.strokeText(word.text,512,64,980);ctx.fillText(word.text,512,64,980);captionTexture.needsUpdate=true;
  captionCamera.left=0;captionCamera.right=width;captionCamera.top=height;captionCamera.bottom=0;captionCamera.updateProjectionMatrix();
  captionSprite.position.set(width/2,height*.3,0);captionSprite.scale.set(width*.86,width*.86/8,1);
  renderer.autoClear=false;renderer.clearDepth();renderer.render(captionScene,captionCamera);renderer.autoClear=true;
}
let captionFrame:HTMLCanvasElement|null=null;
function flatCaptionFrame(time:number,format:string){
  captionFrame??=document.createElement('canvas');captionFrame.width=canvas.width;captionFrame.height=canvas.height;
  const ctx=captionFrame.getContext('2d')!;ctx.drawImage(canvas,0,0);
  const word=captionWords.find(item=>time>=item.start&&time<=item.end);
  if(flatScene?.style==='roblox2'){drawRoblox2Caption(ctx,captionFrame.width,captionFrame.height,captionWords as StoryCaption[],time);return captionFrame.toDataURL(format==='png'?'image/png':'image/jpeg',.95);}
  if(word){const w=captionFrame.width,k=Math.min(w,captionFrame.height)*(w>captionFrame.height?.62:.86)/1024;ctx.font=`900 ${88*k}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=14*k;ctx.strokeStyle='#14121a';ctx.fillStyle='#ffffff';const y=captionFrame.height*(b3Active?(captionFrame.width>captionFrame.height?.9:.74):lpActive?.66:flatScene?.style==='roblox'?.17:flatScene?.style==='flat2'?.6:.7);ctx.strokeText(word.text,w/2,y,980*k);ctx.fillText(word.text,w/2,y,980*k);}
  return captionFrame.toDataURL(format==='png'?'image/png':'image/jpeg',.95);
}
// MS Paint scenes draw on a plain 2D canvas (no WebGL); captions go on top of the same canvas.
let paint:PaintEngine|null=null,paintActive=false,paintCanvas:HTMLCanvasElement|null=null;
function paintFrame(time:number,format:string){
  const ctx=paintCanvas!.getContext('2d')!;const W=paintCanvas!.width,H=paintCanvas!.height;
  (scpActive?scp!:paint!).render(ctx,W,H,time);
  const word=captionWords.find(item=>time>=item.start&&time<=item.end);
  if(word){const k=Math.min(W,H)/1080;ctx.font=`900 ${Math.round(64*k)}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=12*k;ctx.strokeStyle='#14121a';ctx.fillStyle='#ffffff';const y=H*(W>H?.9:.38);ctx.strokeText(word.text,W/2,y,W*.9);ctx.fillText(word.text,W/2,y,W*.9);}
  return paintCanvas!.toDataURL(format==='png'?'image/png':'image/jpeg',.93);
}
window.setCreatorizeScene=(value:Scene)=>{scene=value;active=-1;
  if(value.kit==='graphics'){paintActive=false;flatActive=false;flatScene=null;lpActive=false;b3Active=false;scpActive=false;return;}
  paintActive=(value as {kit?:string}).kit==='paint';
  lpActive=(value as {kit?:string}).kit==='lowpoly';
  scpActive=(value as {kit?:string}).kit==='scp';
  b3Active=(value as {kit?:string}).kit==='build3d';
  if(b3Active){const size=B3_SIZE[(value as unknown as BScene).format==='wide'?'wide':'vertical'];b3??=new Build3dEngine(renderer);b3.setSize(size.width,size.height);const ready=b3.setScene(value as unknown as BScene);flatActive=false;flatScene=null;paintActive=false;lpActive=false;scpActive=false;return ready;}
  if(scpActive){paintCanvas??=document.createElement('canvas');paintCanvas.width=SCP_SIZE.width;paintCanvas.height=SCP_SIZE.height;scp??=new ScpEngine();scp.setScene(value as unknown as ScpScene);paint??=new PaintEngine();paintActive=true;flatActive=false;flatScene=null;lpActive=false;return;}
  if(lpActive){lp??=new LowPolyEngine(renderer);lp.setSize(LP_SIZE.width,LP_SIZE.height);lp.setScene(value as unknown as LpScene);flatActive=false;flatScene=null;paintActive=false;return;}
  if(paintActive){const size=PAINT_SIZE[(value as unknown as PaintScene).format==='vertical'?'vertical':'wide'];paintCanvas??=document.createElement('canvas');paintCanvas.width=size.width;paintCanvas.height=size.height;paint??=new PaintEngine();flatActive=false;flatScene=null;return paint.setScene(value as unknown as PaintScene);}
  flatActive=isFlatScene(value as FlatScene);
  flatScene=flatActive?value as FlatScene:null;
  if(flatActive){
    flat??=new FlatEngine(renderer);
    const size=FLAT_RENDER_SIZE.vertical;flat.setSize(size.width,size.height);return flat.setScene(value as FlatScene);
  }else if(flat||lp||b3){renderer.setSize(1280,720,false);camera.aspect=1280/720;camera.updateProjectionMatrix();captionCamera.left=0;captionCamera.right=1280;captionCamera.top=720;captionCamera.bottom=0;captionCamera.updateProjectionMatrix();captionSprite.position.set(640,100,0);captionSprite.scale.set(1024,128,1);}
};
window.measureCreatorizeFrame=()=>flatActive&&flat?flat.measure():null;
window.setCreatorizeLook=(value:RenderLook)=>{look=value||{};active=-1;world.children.filter(child=>child!==keyLight&&child!==group).forEach(child=>world.remove(child));configureLook(world,renderer,keyLight,look);};
window.setCreatorizeCaptions=(words,vertical=false)=>{captionWords=Array.isArray(words)?words:[];captionVertical=vertical;};
window.renderCreatorizeFrame=(time:number,format='jpeg')=>{
  if(scene.kit==='graphics'){
    paintCanvas??=document.createElement('canvas');paintCanvas.width=720;paintCanvas.height=1280;
    const ctx=paintCanvas.getContext('2d')!;drawGraphics(ctx,scene as unknown as GraphicScene,time,720,1280);
    const word=captionWords.find(item=>time>=item.start&&time<=item.end);
    if(word){ctx.save();ctx.font='900 44px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=9;ctx.strokeStyle='#14121a';ctx.fillStyle='#ffffff';ctx.strokeText(word.text,360,1100,650);ctx.fillText(word.text,360,1100,650);ctx.restore();}
    return paintCanvas.toDataURL(format==='png'?'image/png':'image/jpeg',.93);
  }
  if(paintActive&&paint)return paintFrame(time,format);
  if(b3Active&&b3){b3.renderFrame(time);if(captionWords.length)return flatCaptionFrame(time,format);return canvas.toDataURL(format==='png'?'image/png':'image/jpeg',.95);}
  if(lpActive&&lp){lp.renderFrame(time);if(captionWords.length)return flatCaptionFrame(time,format);return canvas.toDataURL(format==='png'?'image/png':'image/jpeg',.95);}
  if(flatActive&&flat){
    flat.renderFrame(time);
    // Captions are painted on a 2D copy of the finished frame; drawing them through WebGL broke the post passes.
    if(captionWords.length)return flatCaptionFrame(time,format);
    return canvas.toDataURL(format==='png'?'image/png':'image/jpeg',.95);
  }
  const {shot,index,local}=shotAt(scene,time);
  if(!shot)throw new Error('Scene has no shots.');
  if(index!==active){loadShot(shot);active=index;}
  for(const {mesh,data} of objects){
    if(data.motion==='spin')mesh.rotation.y=local*.65;
    if(data.motion==='bob')mesh.position.y=data.position[1]+Math.sin(local*2)*.16;
    if(data.motion==='slide')mesh.position.x=data.position[0]+Math.sin(local*.7)*.35;
  }
  cameraGlide(shot,local,camera);
  renderPolished(renderer,world,camera,(look as {ink?:boolean;grade?:boolean})||{});
  if(captionWords.length){
    const index=captionWords.findIndex(word=>time>=word.start&&time<=word.end);
    if(index>=0){
      const groupSize=captionVertical?3:5,first=Math.floor(index/groupSize)*groupSize;
      const caption=captionWords.slice(first,first+groupSize).map(word=>word.text).join(' ').slice(0,110);
      const ctx=captionCanvas.getContext('2d')!;ctx.clearRect(0,0,1024,128);
      ctx.save();ctx.font='bold 44px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=10;ctx.strokeStyle='#14191a';ctx.fillStyle='#fffdf4';ctx.shadowColor='#0008';ctx.shadowBlur=12;
      ctx.strokeText(caption,512,64,captionVertical?380:1000);ctx.fillText(caption,512,64,captionVertical?380:1000);ctx.restore();captionTexture.needsUpdate=true;
      renderer.autoClear=false;renderer.clearDepth();renderer.render(captionScene,captionCamera);renderer.autoClear=true;
    }
  }
  return canvas.toDataURL(format==='png'?'image/png':'image/jpeg',.88);
};
window.creatorizeRenderReady=true;
