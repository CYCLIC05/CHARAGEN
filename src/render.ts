import * as THREE from 'three';
import type { Scene, Shot, Element3D } from './types';
import { shotAt } from './ScenePreview';
import { configureLook, renderPolished, cameraGlide, sceneFog, castable, applyShotLighting, applyElementMotion, type RenderLook } from './toon';
import { drawStickmanFrame } from './style-renderers/stickman';
import { drawVoxFrame } from './style-renderers/vox';
import { drawFlatFrame } from './style-renderers/flat';
import { createSpriteCharacter, updateSpriteCharacter, type SpriteCharacterInstance } from './sprite-character';
import { proceduralTexture } from './procedural-textures';
import { createCoffeeMug } from './procedural-props';
import { loadLibraryModel, createModelInstance, createFallbackInstance, updateModelInstance, preloadSceneModels, preparePropAttachment, updatePropAttachment, type ModelInstance, type PropAttachmentRuntime } from './model-assets';
// Reused 2D compositing surface for the canvas styles; allocating a canvas per
// frame stalled long exports with GC pressure.
let paintCanvas:HTMLCanvasElement|null=null;
function paintSurface(w:number,h:number){if(!paintCanvas)paintCanvas=document.createElement('canvas');if(paintCanvas.width!==w||paintCanvas.height!==h){paintCanvas.width=w;paintCanvas.height=h;}return paintCanvas;}

const canvas=document.getElementById('frame') as HTMLCanvasElement;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(1280,720,false);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,1280/720,.1,100);
const captionCanvas=document.createElement('canvas');captionCanvas.width=1024;captionCanvas.height=128;
const keyLight=new THREE.DirectionalLight(0xffffff,2.4);keyLight.position.set(5,9,6);keyLight.shadow.camera.left=-20;keyLight.shadow.camera.right=20;keyLight.shadow.camera.top=20;keyLight.shadow.camera.bottom=-20;
const hemisphereLight=new THREE.HemisphereLight(0xffffff,0x8493a0,2);world.add(hemisphereLight);world.add(keyLight);
const group=new THREE.Group();world.add(group);
let scene:Scene={shots:[]},active=-1,objects:{mesh:THREE.Object3D;data:Element3D;model?:ModelInstance;sprite?:SpriteCharacterInstance;attachment?:PropAttachmentRuntime}[]=[],captionWords:{text:string;start:number;end:number}[]=[],captionVertical=false,look:RenderLook={};
let shotToken=0;
function clear(){group.traverse(obj=>{if(obj.userData?.shared)return;if(obj instanceof THREE.Mesh){obj.geometry.dispose();(obj.material as THREE.Material).dispose();}if(obj instanceof THREE.Sprite){(obj.material as THREE.SpriteMaterial).map?.dispose();(obj.material as THREE.Material).dispose();}});group.clear();objects=[];}
async function loadShot(shot:Shot){
  const token=++shotToken;
  clear();world.background=new THREE.Color(shot.background||'#dce8e8');world.fog=sceneFog(shot,look);applyShotLighting(shot.lighting,keyLight,hemisphereLight);
  const floorMap=proceduralTexture(shot.floorTexture?`floor-${shot.floorTexture}`:undefined);
  const floorMaterial=new THREE.MeshStandardMaterial({color:floorMap?'#ffffff':shot.floorColor||shot.background||'#dce8e8',...(floorMap?{map:floorMap}:{}),roughness:1});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),floorMaterial);
  floor.rotation.x=-Math.PI/2;floor.position.y=-.42;floor.receiveShadow=!!look.shadows;group.add(floor);
  for(const item of shot.elements||[]){
    if(item.type==='sprite-character'||item.type==='code-character'){
      const sprite=createSpriteCharacter(item);
      group.add(sprite.group);objects.push({mesh:sprite.group,data:item,sprite});
      continue;
    }
    if(!item?.id||!Array.isArray(item.position)||item.type==='model')continue;
    let mesh:THREE.Object3D;
    if(item.type==='mug')mesh=createCoffeeMug(item.color||'#f5ead7');
    else{
      let geometry:THREE.BufferGeometry;
      if(item.type==='sphere')geometry=new THREE.SphereGeometry(.7,24,16);
      else if(item.type==='cylinder')geometry=new THREE.CylinderGeometry(.55,.55,1.4,24);
      else if(item.type==='tapered-cylinder')geometry=new THREE.CylinderGeometry(.42,.58,1.4,24,1,false);
      else if(item.type==='capsule')geometry=new THREE.CapsuleGeometry(.44,.48,6,16);
      else if(item.type==='cone')geometry=new THREE.ConeGeometry(.7,1.5,24);
      else geometry=new THREE.BoxGeometry(1.4,1.4,1.4);
      const texture=proceduralTexture(item.texture);
      const material=new THREE.MeshStandardMaterial({color:item.texture?'#ffffff':item.color||'#90adb5',...(texture?{map:texture}:{}),roughness:item.texture==='brick'?.93:.76,metalness:.04});
      mesh=new THREE.Mesh(geometry,material);
    }
    mesh.position.set(...item.position);mesh.scale.set(...(item.scale||[1,1,1]));if(item.rotation)mesh.rotation.set(...item.rotation);group.add(mesh);objects.push({mesh,data:item});castable(mesh,look);
    if(item.text){const labelCanvas=document.createElement('canvas');labelCanvas.width=1024;labelCanvas.height=256;const ctx=labelCanvas.getContext('2d')!;ctx.fillStyle='#fff4d8';ctx.font='bold 60px Arial';ctx.textAlign='center';ctx.fillText(item.text.slice(0,42),512,155,930);const texture=new THREE.CanvasTexture(labelCanvas);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));label.position.copy(mesh.position).add(new THREE.Vector3(...(item.labelOffset||[0,1.25,0])));label.scale.set(...(item.labelScale||[5,1.25]),1);group.add(label);}
  }
  const modelItems=(shot.elements||[]).filter(item=>item.type==='model'&&item.asset);
  if(modelItems.length){
    const built=await Promise.all(modelItems.map(async item=>{
      try{
        const master=await loadLibraryModel(item.asset!);
        return {item,instance:createModelInstance(master,item)};
      }catch(error){
        console.warn(`Premade model ${item.asset} could not be loaded; using the primitive fallback.`,error);
        return {item,instance:createFallbackInstance(item)};
      }
    }));
    if(token!==shotToken)return; // a newer shot/scene took over while the models loaded
    for(const {item,instance} of built){group.add(instance.wrapper);objects.push({mesh:instance.wrapper,data:item,model:instance});if(['throw','pick_up'].includes(item.action||'')&&!instance.actionAvailable)console.warn(`Rigged model ${item.asset} does not contain a clip for the requested ${item.action} action.`);}
  }
  for(const object of objects)if(object.data.attachment)object.attachment=preparePropAttachment(object.data,objects);
}
declare global { interface Window { setCreatorizeScene:(value:Scene)=>void|Promise<unknown>; setCreatorizeLook:(value:RenderLook)=>void; setCreatorizeCaptions:(words:{text:string;start:number;end:number}[],vertical?:boolean)=>void; renderCreatorizeFrame:(time:number,format?:'jpeg'|'png')=>string|Promise<string>; measureCreatorizeFrame:()=>unknown; creatorizeRenderReady:boolean } }
window.setCreatorizeScene=(value:Scene)=>{scene=value;active=-1;shotToken++;
  preloadSceneModels((value.shots||[]).map(shot=>shot.elements||[]));
  if(value.kit==='stickman'||value.kit==='roblox-3d'||value.kit==='pixel-art'||value.kit==='three-uss'){
    renderer.setSize(720,1280,false);camera.aspect=720/1280;camera.updateProjectionMatrix();return;
  }
  if(['vox-collage','flat-explainer'].includes(value.kit||'')){renderer.setSize(720,1280,false);return;}
  renderer.setSize(1280,720,false);camera.aspect=1280/720;camera.updateProjectionMatrix();
};
window.measureCreatorizeFrame=()=>null;
window.setCreatorizeLook=(value:RenderLook)=>{look=value||{};active=-1;world.children.filter(child=>child!==keyLight&&child!==hemisphereLight&&child!==group).forEach(child=>world.remove(child));configureLook(world,renderer,keyLight,look);};
window.setCreatorizeCaptions=(words,vertical=false)=>{captionWords=Array.isArray(words)?words:[];captionVertical=vertical;};
window.renderCreatorizeFrame=async (time:number,format='jpeg')=>{
  if(scene.kit==='stickman'){
    const surface=paintSurface(720,1280);
    const ctx=surface.getContext('2d')!;
    drawStickmanFrame(ctx,scene,time,720,1280);
    return surface.toDataURL(format==='png'?'image/png':'image/jpeg',.93);
  }
  if(scene.kit==='vox-collage'||scene.kit==='flat-explainer'){
    const surface=paintSurface(720,1280);
    const ctx=surface.getContext('2d')!;
    if(scene.kit==='vox-collage')drawVoxFrame(ctx,scene,time,720,1280);
    else drawFlatFrame(ctx,scene,time,720,1280);
    return surface.toDataURL(format==='png'?'image/png':'image/jpeg',.93);
  }
  const {shot,index,local}=shotAt(scene,time);
  if(!shot)throw new Error('Scene has no shots.');
  if(index!==active){active=index;await loadShot(shot);}
  for(const {data,model,sprite} of objects){if(model)updateModelInstance(model,data,local);else if(sprite)updateSpriteCharacter(sprite,data,local);}
  for(const {mesh,data,model,sprite,attachment} of objects)if(!model&&!sprite){applyElementMotion(mesh,data,local);if(attachment)updatePropAttachment(mesh,data,attachment,local);}
  cameraGlide(shot,local,camera);
  renderPolished(renderer,world,camera,(look as {ink?:boolean;grade?:boolean})||{});
  if(captionWords.length){
    // Whisper word timings have micro-gaps; hold the caption through them so it
    // never flickers: the active word is the last one that started, kept ~0.6s.
    let index=-1;
    for(let i=0;i<captionWords.length;i++){if(time>=captionWords[i].start-0.05)index=i;else break;}
    if(index>=0&&time<=captionWords[index].end+0.6){
      const groupSize=captionVertical?3:5,first=Math.floor(index/groupSize)*groupSize;
      const caption=captionWords.slice(first,first+groupSize).map(word=>word.text).join(' ').slice(0,110);
      const ctx=captionCanvas.getContext('2d')!;ctx.clearRect(0,0,1024,128);
      ctx.save();ctx.font=`bold ${captionVertical?58:44}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=10;ctx.strokeStyle='#14191a';ctx.fillStyle='#fffdf4';ctx.shadowColor='#0008';ctx.shadowBlur=12;
      ctx.strokeText(caption,512,64,captionVertical?650:1000);ctx.fillText(caption,512,64,captionVertical?650:1000);ctx.restore();
      // Composite in 2D over the finished frame (the WebGL sprite overlay
      // silently failed after the post-processing pass).
      const surface=paintSurface(canvas.width,canvas.height);
      const s2=surface.getContext('2d')!;
      s2.drawImage(canvas,0,0);
      const cw=canvas.width*0.92,ch=cw*128/1024;
      s2.drawImage(captionCanvas,(canvas.width-cw)/2,Math.round(canvas.height*(captionVertical?0.78:0.12)),cw,ch);
      return surface.toDataURL(format==='png'?'image/png':'image/jpeg',.9);
    }
  }
  if(scene.kit==='pixel-art'){
    // Chunky pixel finish: draw the rendered WebGL frame small, upscale nearest-neighbor.
    const small=document.createElement('canvas');small.width=180;small.height=320;
    const sm=small.getContext('2d')!;sm.imageSmoothingEnabled=true;sm.drawImage(canvas,0,0,180,320);
    const surface=paintSurface(720,1280);
    const rctx=surface.getContext('2d')!;
    rctx.imageSmoothingEnabled=false;rctx.clearRect(0,0,720,1280);rctx.drawImage(small,0,0,720,1280);
    if(captionWords.length){
      let pi=-1;
      for(let i=0;i<captionWords.length;i++){if(time>=captionWords[i].start-0.05)pi=i;else break;}
      if(pi>=0&&time<=captionWords[pi].end+0.6){
        rctx.font='800 30px Arial';rctx.textAlign='center';rctx.textBaseline='middle';
        rctx.fillStyle='#14191a';rctx.fillText(captionWords[pi].text,362,1206,600);
        rctx.fillStyle='#fffdf4';rctx.fillText(captionWords[pi].text,360,1204,600);
      }
    }
    return surface.toDataURL(format==='png'?'image/png':'image/jpeg',.93);
  }
  return canvas.toDataURL(format==='png'?'image/png':'image/jpeg',.88);
};
window.creatorizeRenderReady=false;

void Promise.all([
  document.fonts.load('12px "Inter"'),document.fonts.load('700 30px Inter'),document.fonts.ready,
]).then(()=>{window.creatorizeRenderReady=true;});
