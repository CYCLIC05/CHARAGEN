import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Scene, Shot, Element3D } from './types';
import { renderPolished, cameraGlide, sceneFog, castable, configureLook, applyShotLighting, applyElementMotion, type RenderLook } from './toon';
import { drawStickmanFrame } from './style-renderers/stickman';
import { drawVoxFrame } from './style-renderers/vox';
import { drawFlatFrame } from './style-renderers/flat';
import { createSpriteCharacter, updateSpriteCharacter, type SpriteCharacterInstance } from './sprite-character';
import { proceduralTexture } from './procedural-textures';
import { createCoffeeMug } from './procedural-props';
import { loadLibraryModel, createModelInstance, createFallbackInstance, updateModelInstance, preparePropAttachment, updatePropAttachment, type ModelInstance, type PropAttachmentRuntime } from './model-assets';

function BoardPreview({scene,time}:{scene:Scene;time:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const ctx=canvas.current?.getContext('2d');if(!ctx)return;if(scene.kit==='vox-collage')drawVoxFrame(ctx,scene,time,720,1280);else drawFlatFrame(ctx,scene,time,720,1280);},[scene,time]);
  return <div className="scene-preview" style={{display:'flex',alignItems:'center',justifyContent:'center',background:'#101210'}}><canvas ref={canvas} width={720} height={1280} style={{maxWidth:'100%',maxHeight:'100%',aspectRatio:'9 / 16'}}/></div>;
}

function StickmanPreview({scene,time}:{scene:Scene;time:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const ctx=canvas.current?.getContext('2d');if(!ctx)return;drawStickmanFrame(ctx,scene,time,720,1280);},[scene,time]);
  return <div className="scene-preview" style={{display:'flex',alignItems:'center',justifyContent:'center',background:'#0d0c0e'}}><canvas ref={canvas} width={720} height={1280} style={{maxWidth:'100%',maxHeight:'100%',aspectRatio:'9 / 16'}}/></div>;
}

export function shotAt(scene:Scene,time:number):{shot:Shot|null;local:number;index:number} {
  let offset=0;
  for (let i=0;i<scene.shots.length;i++){const shot=scene.shots[i];if(time<offset+shot.duration || i===scene.shots.length-1)return {shot,local:Math.max(0,time-offset),index:i};offset+=shot.duration;}
  return {shot:null,local:0,index:-1};
}
export const sceneDuration=(scene:Scene)=>scene.shots.reduce((sum,s)=>sum+(Number(s.duration)||0),0);

export const flatLook:RenderLook={ink:true,grade:true,shadows:true,fog:true};
const defaultLook:RenderLook=flatLook;

function DocumentaryPreview({scene,time}:{scene:Scene;time:number}){
  // The real film page, live: the timeline time is sent to it and it paints that moment.
  const filmDir=(scene as unknown as {filmDir?:string}).filmDir;
  const [url,setUrl]=useState<string|null>(null);
  const frame=useRef<HTMLIFrameElement>(null),host=useRef<HTMLDivElement>(null);
  useEffect(()=>{let live=true;setUrl(null);if(filmDir&&window.creatorize?.documentaryPreview)window.creatorize.documentaryPreview(filmDir).then(u=>{if(live)setUrl(u);}).catch(()=>{});return()=>{live=false;};},[filmDir]);
  useEffect(()=>{frame.current?.contentWindow?.postMessage({seek:time},'*');},[time,url]);
  return <div className="scene-preview" ref={host} style={{position:'relative',overflow:'hidden',background:'#06161b'}}>
    {url?<iframe ref={frame} src={url} title="Documentary preview" onLoad={()=>frame.current?.contentWindow?.postMessage({seek:time},'*')} style={{position:'absolute',left:'50%',top:'50%',width:1920,height:1080,border:0,transform:'translate(-50%,-50%) scale(0.35)',pointerEvents:'none'}}/>:null}
    <div className="preview-label">{scene.shots[0]?.title} · live preview</div></div>;
}

export default function ScenePreview(props:{scene:Scene;time:number;onSelect?:(id:string)=>void;look?:RenderLook}){
  if(props.scene.kit==='stickman'&&props.scene.shots.length)return <StickmanPreview scene={props.scene} time={props.time}/>;
  if((props.scene.kit==='vox-collage'||props.scene.kit==='flat-explainer')&&props.scene.shots.length)return <BoardPreview scene={props.scene} time={props.time}/>;
  if((props.scene.kit as string)==='documentary'&&props.scene.shots.length)return <DocumentaryPreview scene={props.scene} time={props.time}/>;
  return <StandardPreview {...props}/>;
}

function StandardPreview({scene,time,onSelect,look=defaultLook}:{scene:Scene;time:number;onSelect?:(id:string)=>void;look?:RenderLook}) {
  const host=useRef<HTMLDivElement>(null),timeRef=useRef(time),selectRef=useRef(onSelect);
  timeRef.current=time;selectRef.current=onSelect;
  const current=shotAt(scene,time);
  type PreviewObject={mesh:THREE.Object3D;data:Element3D;model?:ModelInstance;sprite?:SpriteCharacterInstance;attachment?:PropAttachmentRuntime};
  useEffect(()=>{
    const node=host.current;if(!node||!scene.shots.length)return;
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(node.clientWidth,node.clientHeight);    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.type=THREE.PCFShadowMap;node.appendChild(renderer.domElement);
    const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,node.clientWidth/node.clientHeight,.1,100);
    const keyLight=new THREE.DirectionalLight(0xffffff,2.4);keyLight.position.set(5,9,6);keyLight.shadow.camera.left=-20;keyLight.shadow.camera.right=20;keyLight.shadow.camera.top=20;keyLight.shadow.camera.bottom=-20;
    const hemisphereLight=new THREE.HemisphereLight(0xffffff,0x8493a0,2);world.add(hemisphereLight);world.add(keyLight);
    configureLook(world,renderer,keyLight,look);
    const group=new THREE.Group();world.add(group);
    const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();
    let activeIndex=-1,shotToken=0,objects:PreviewObject[]=[];
    const clear=()=>{group.traverse(obj=>{if(obj.userData?.shared)return;if(obj instanceof THREE.Mesh){obj.geometry.dispose();(obj.material as THREE.Material).dispose();}if(obj instanceof THREE.Sprite){(obj.material as THREE.SpriteMaterial).map?.dispose();(obj.material as THREE.Material).dispose();}});group.clear();objects=[];};
    const setShot=async(shot:Shot)=>{
      const token=++shotToken;
      clear();world.background=new THREE.Color(shot.background||'#dce8e8');world.fog=sceneFog(shot,look);applyShotLighting(shot.lighting,keyLight,hemisphereLight);
      const floorMap=proceduralTexture(shot.floorTexture?`floor-${shot.floorTexture}`:undefined);const floorMaterial=new THREE.MeshStandardMaterial({color:floorMap?'#ffffff':shot.floorColor||shot.background||'#dce8e8',...(floorMap?{map:floorMap}:{}),roughness:1});const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),floorMaterial);floor.rotation.x=-Math.PI/2;floor.position.y=-.42;floor.receiveShadow=!!look.shadows;group.add(floor);
      shot.elements.forEach(item=>{
        if(item.type==='sprite-character'||item.type==='code-character'){
          const sprite=createSpriteCharacter(item);
          group.add(sprite.group);objects.push({mesh:sprite.group,data:item,sprite});
          return;
        }
        if(!item?.id||!Array.isArray(item.position)||item.type==='model')return;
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
          const texture=proceduralTexture(item.texture);const material=new THREE.MeshStandardMaterial({color:item.texture?'#ffffff':item.color||'#90adb5',...(texture?{map:texture}:{}),roughness:item.texture==='brick'?.93:.76,metalness:.04});mesh=new THREE.Mesh(geometry,material);
        }
        mesh.position.set(...item.position);mesh.scale.set(...(item.scale||[1,1,1]));if(item.rotation)mesh.rotation.set(...item.rotation);mesh.userData.id=item.id;group.add(mesh);objects.push({mesh,data:item});castable(mesh,look);
        if(item.text){const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#fff4d8';ctx.font='bold 60px Arial';ctx.textAlign='center';ctx.fillText(item.text.slice(0,42),512,155,930);const texture=new THREE.CanvasTexture(canvas);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));label.position.copy(mesh.position).add(new THREE.Vector3(...(item.labelOffset||[0,1.25,0])));label.scale.set(...(item.labelScale||[5,1.25]),1);group.add(label);}
      });
      const modelItems=shot.elements.filter(item=>item.type==='model'&&item.asset);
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
        if(token!==shotToken)return; // a newer shot replaced this one while the models loaded
        for(const {item,instance} of built){instance.wrapper.userData.id=item.id;group.add(instance.wrapper);objects.push({mesh:instance.wrapper,data:item,model:instance});if(['throw','pick_up'].includes(item.action||'')&&!instance.actionAvailable)console.warn(`Rigged model ${item.asset} does not contain a clip for the requested ${item.action} action.`);}
      }
      for(const object of objects)if(object.data.attachment)object.attachment=preparePropAttachment(object.data,objects);
    };
    const onClick=(event:MouseEvent)=>{const rect=renderer.domElement.getBoundingClientRect();mouse.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(mouse,camera);const hit=raycaster.intersectObjects(objects.map(o=>o.mesh))[0];if(hit)selectRef.current?.(hit.object.userData.id);};
    renderer.domElement.addEventListener('click',onClick);
    const resize=new ResizeObserver(()=>{if(!node.clientWidth||!node.clientHeight)return;camera.aspect=node.clientWidth/node.clientHeight;camera.updateProjectionMatrix();renderer.setSize(node.clientWidth,node.clientHeight);});resize.observe(node);
    let frame=0;
    const draw=()=>{const {shot,index,local}=shotAt(scene,timeRef.current);if(shot&&index!==activeIndex){activeIndex=index;void setShot(shot);}objects.forEach(({data,model,sprite})=>{if(model)updateModelInstance(model,data,local);else if(sprite)updateSpriteCharacter(sprite,data,local);});objects.forEach(object=>{if(object.model||object.sprite)return;applyElementMotion(object.mesh,object.data,local);if(object.attachment)updatePropAttachment(object.mesh,object.data,object.attachment,local);});if(shot)cameraGlide(shot,local,camera);renderPolished(renderer,world,camera,look);frame=requestAnimationFrame(draw);};draw();
    return()=>{shotToken++;cancelAnimationFrame(frame);resize.disconnect();renderer.domElement.removeEventListener('click',onClick);clear();renderer.dispose();node.removeChild(renderer.domElement);};
  },[scene,look]);
  return <div className="scene-preview" ref={host}>{!current.shot&&<div className="preview-empty"><span className="preview-mark">✦</span><strong>No scenes yet</strong><span>Build scenes with Claude to preview your video here.</span></div>}{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}
