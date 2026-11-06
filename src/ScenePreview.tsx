import { useEffect, useRef } from 'react';
import { drawRoblox2Caption, type StoryCaption } from './flat/roblox2-captions';
import * as THREE from 'three';
import type { Scene, Shot, Element3D } from './types';
import { renderPolished, cameraGlide, sceneFog, castable, configureLook, type RenderLook } from './toon';
import { FlatEngine, type FlatScene, type FlatShot } from './flat/engine';
import { PaintEngine, PAINT_SIZE, type PaintScene } from './paint/engine';
import { LowPolyEngine, type LpScene } from './lowpoly/engine';
import { ScpEngine, SCP_SIZE, type ScpScene } from './scp/engine';
import { Build3dEngine, type BScene } from './build3d/engine';
import { drawGraphics, type GraphicScene } from './intelligence/graphics';

function GraphicsPreview({scene,time}:{scene:Scene;time:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const ctx=canvas.current?.getContext('2d');if(ctx)drawGraphics(ctx,scene as unknown as GraphicScene,time,720,1280);},[scene,time]);
  return <div className="scene-preview" style={{display:'flex',alignItems:'center',justifyContent:'center',background:'#0b0b0f'}}><canvas ref={canvas} width={720} height={1280} style={{maxWidth:'100%',maxHeight:'100%',aspectRatio:'9 / 16'}}/></div>;
}

function Build3dPreview({scene,time}:{scene:Scene;time:number}){
  const host=useRef<HTMLDivElement>(null),timeRef=useRef(time);
  timeRef.current=time;
  const current=shotAt(scene,time),wide=(scene as unknown as BScene).format==='wide';
  useEffect(()=>{
    const node=host.current;if(!node)return;
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
    Object.assign(renderer.domElement.style,{position:'absolute',top:'0',left:'50%',height:'100%',width:'auto',aspectRatio:wide?'16 / 9':'9 / 16',transform:'translateX(-50%)'});
    node.appendChild(renderer.domElement);
    const engine=new Build3dEngine(renderer);let frame=0,last=-1;
    const fit=()=>{const h=Math.min(wide?720:960,Math.max(320,Math.round(node.clientHeight*Math.min(window.devicePixelRatio,1.5))));engine.setSize(Math.round(wide?h*16/9:h*9/16),h);last=-1;};
    fit();engine.setScene(scene as unknown as BScene);
    const resize=new ResizeObserver(fit);resize.observe(node);
    const draw=()=>{if(timeRef.current!==last){last=timeRef.current;engine.renderFrame(last);}frame=requestAnimationFrame(draw);};
    draw();
    return()=>{cancelAnimationFrame(frame);resize.disconnect();renderer.dispose();node.removeChild(renderer.domElement);};
  },[scene,wide]);
  return <div className="scene-preview" ref={host} style={{position:'relative',background:'#0b0b0f'}}>{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}

function ScpPreview({scene,time}:{scene:Scene;time:number}){
  const ref=useRef<HTMLCanvasElement>(null),timeRef=useRef(time);
  timeRef.current=time;
  const current=shotAt(scene,time);
  useEffect(()=>{
    const e=new ScpEngine();e.setScene(scene as unknown as ScpScene);let frame=0,last=-1,live=true;
    const draw=()=>{const c=ref.current;if(c&&timeRef.current!==last){last=timeRef.current;e.render(c.getContext('2d')!,c.width,c.height,last);}if(live)frame=requestAnimationFrame(draw);};
    draw();return()=>{live=false;cancelAnimationFrame(frame);};
  },[scene]);
  return <div className="scene-preview" style={{position:'relative',background:'#0b0b0f',display:'flex',alignItems:'center',justifyContent:'center'}}><canvas ref={ref} width={SCP_SIZE.width} height={SCP_SIZE.height} style={{maxWidth:'100%',maxHeight:'100%',aspectRatio:'16 / 9'}}/>{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}

// Low poly scenes: the same three.js engine as the export, at a preview size.
function LowPolyPreview({scene,time}:{scene:Scene;time:number}){
  const host=useRef<HTMLDivElement>(null),timeRef=useRef(time);
  timeRef.current=time;
  const current=shotAt(scene,time);
  useEffect(()=>{
    const node=host.current;if(!node)return;
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;
    Object.assign(renderer.domElement.style,{position:'absolute',top:'0',left:'50%',height:'100%',width:'auto',aspectRatio:'9 / 16',transform:'translateX(-50%)'});
    node.appendChild(renderer.domElement);
    const engine=new LowPolyEngine(renderer);
    const fit=()=>{const h=Math.min(960,Math.max(320,Math.round(node.clientHeight*Math.min(window.devicePixelRatio,1.5))));engine.setSize(Math.round(h*9/16),h);last=-1;};
    let frame=0,last=-1;fit();engine.setScene(scene as unknown as LpScene);
    const resize=new ResizeObserver(fit);resize.observe(node);
    const draw=()=>{if(timeRef.current!==last){last=timeRef.current;engine.renderFrame(last);}frame=requestAnimationFrame(draw);};
    draw();
    return()=>{cancelAnimationFrame(frame);resize.disconnect();renderer.dispose();node.removeChild(renderer.domElement);};
  },[scene]);
  return <div className="scene-preview" ref={host} style={{position:'relative',background:'#0b0b0f'}}>{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}

// MS Paint scenes: the same 2D engine as the export, drawn at a preview size.
function PaintPreview({scene,time}:{scene:Scene;time:number}){
  const ref=useRef<HTMLCanvasElement>(null),engine=useRef<PaintEngine|null>(null),timeRef=useRef(time);
  timeRef.current=time;
  const vertical=(scene as unknown as PaintScene).format==='vertical',size=PAINT_SIZE[vertical?'vertical':'wide'];
  const current=shotAt(scene,time);
  useEffect(()=>{
    const e=new PaintEngine();engine.current=e;let frame=0,last=-1,live=true;
    e.setScene(scene as unknown as PaintScene).then(()=>{last=-1;});
    const draw=()=>{const c=ref.current;if(c&&timeRef.current!==last){last=timeRef.current;e.render(c.getContext('2d')!,c.width,c.height,last);}if(live)frame=requestAnimationFrame(draw);};
    draw();
    return()=>{live=false;cancelAnimationFrame(frame);};
  },[scene]);
  return <div className="scene-preview" style={{position:'relative',background:'#0b0b0f',display:'flex',alignItems:'center',justifyContent:'center'}}><canvas ref={ref} width={size.width} height={size.height} style={{maxWidth:'100%',maxHeight:'100%',aspectRatio:vertical?'9 / 16':'16 / 9'}}/>{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}

export function shotAt(scene:Scene,time:number):{shot:Shot|null;local:number;index:number} {
  let offset=0;
  for (let i=0;i<scene.shots.length;i++){const shot=scene.shots[i];if(time<offset+shot.duration || i===scene.shots.length-1)return {shot,local:Math.max(0,time-offset),index:i};offset+=shot.duration;}
  return {shot:null,local:0,index:-1};
}
export const sceneDuration=(scene:Scene)=>scene.shots.reduce((sum,s)=>sum+(Number(s.duration)||0),0);
export const flatLook:RenderLook={ink:true,grade:true,shadows:true,fog:true};
const defaultLook:RenderLook=flatLook;

// Same engine as the export, so what plays here is what renders. Drawn smaller than 1080p to stay responsive.
function FlatPreview({scene,time}:{scene:Scene;time:number}){
  const host=useRef<HTMLDivElement>(null),timeRef=useRef(time);
  timeRef.current=time;
  const current=shotAt(scene,time);
  useEffect(()=>{
    const node=host.current;if(!node)return;
    const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
    Object.assign(renderer.domElement.style,{position:'absolute',top:'0',left:'50%',height:'100%',width:'auto',aspectRatio:'9 / 16',transform:'translateX(-50%)'});
    node.appendChild(renderer.domElement);
    const overlay=document.createElement('canvas');
    Object.assign(overlay.style,{position:'absolute',top:'0',left:'50%',height:'100%',width:'auto',aspectRatio:'9 / 16',transform:'translateX(-50%)',pointerEvents:'none'});
    node.appendChild(overlay);
    const overlayCtx=overlay.getContext('2d')!;
    const engine=new FlatEngine(renderer);
    let frame=0,last=-1;
    const fit=()=>{const height=Math.min(960,Math.max(320,Math.round(node.clientHeight*Math.min(window.devicePixelRatio,1.5))));const width=Math.round(height*9/16);engine.setSize(width,height);overlay.width=width;overlay.height=height;last=-1;};
    fit();engine.setScene(scene as FlatScene).then(()=>{last=-1;});
    const resize=new ResizeObserver(fit);resize.observe(node);
    const draw=()=>{
      if(timeRef.current!==last){
        last=timeRef.current;engine.renderFrame(last);
        overlayCtx.clearRect(0,0,overlay.width,overlay.height);
        if(scene.style==='roblox2')drawRoblox2Caption(overlayCtx,overlay.width,overlay.height,(scene as Scene & {captions?:StoryCaption[]}).captions||[],last);
      }
      frame=requestAnimationFrame(draw);
    };
    draw();
    return()=>{cancelAnimationFrame(frame);resize.disconnect();engine.dispose();renderer.dispose();node.removeChild(renderer.domElement);node.removeChild(overlay);};
  },[scene]);
  return <div className="scene-preview" ref={host} style={{position:'relative',background:'#0b0b0f'}}>{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}

export default function ScenePreview(props:{scene:Scene;time:number;onSelect?:(id:string)=>void;look?:RenderLook}){
  if(props.scene.kit==='graphics'&&props.scene.shots.length)return <GraphicsPreview scene={props.scene} time={props.time}/>;
  if(props.scene.kit==='build3d'&&props.scene.shots.length)return <Build3dPreview scene={props.scene} time={props.time}/>;
  if(props.scene.kit==='scp'&&props.scene.shots.length)return <ScpPreview scene={props.scene} time={props.time}/>;
  if(props.scene.kit==='lowpoly'&&props.scene.shots.length)return <LowPolyPreview scene={props.scene} time={props.time}/>;
  if(props.scene.kit==='paint'&&props.scene.shots.length)return <PaintPreview scene={props.scene} time={props.time}/>;
  return props.scene.kit==='flat'&&props.scene.shots.length?<FlatPreview scene={props.scene} time={props.time}/>:<StandardPreview {...props}/>;
}

function StandardPreview({scene,time,onSelect,look=defaultLook}:{scene:Scene;time:number;onSelect?:(id:string)=>void;look?:RenderLook}) {
  const host=useRef<HTMLDivElement>(null),timeRef=useRef(time),selectRef=useRef(onSelect);
  timeRef.current=time;selectRef.current=onSelect;
  const current=shotAt(scene,time);
  useEffect(()=>{
    const node=host.current;if(!node||!scene.shots.length)return;
    const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(node.clientWidth,node.clientHeight);    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.type=THREE.PCFShadowMap;node.appendChild(renderer.domElement);
    const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,node.clientWidth/node.clientHeight,.1,100);
    const keyLight=new THREE.DirectionalLight(0xffffff,2.4);keyLight.position.set(5,9,6);keyLight.shadow.camera.left=-20;keyLight.shadow.camera.right=20;keyLight.shadow.camera.top=20;keyLight.shadow.camera.bottom=-20;
    world.add(new THREE.HemisphereLight(0xffffff,0x8493a0,2));world.add(keyLight);
    configureLook(world,renderer,keyLight,look);
    const group=new THREE.Group();world.add(group);
    const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();
    let activeIndex=-1,objects:{mesh:THREE.Object3D;data:Element3D}[]=[];
    const clear=()=>{group.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.geometry.dispose();(obj.material as THREE.Material).dispose();}if(obj instanceof THREE.Sprite){(obj.material as THREE.SpriteMaterial).map?.dispose();(obj.material as THREE.Material).dispose();}});group.clear();objects=[];};
    const setShot=(shot:Shot)=>{
      clear();world.background=new THREE.Color(shot.background||'#dce8e8');world.fog=sceneFog(shot,look);
      const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),new THREE.MeshStandardMaterial({color:shot.background||'#dce8e8',roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-1.8;floor.receiveShadow=!!look.shadows;group.add(floor);
      shot.elements.forEach(item=>{
        if(!item?.id||!Array.isArray(item.position))return;
        let geometry:THREE.BufferGeometry;
        if(item.type==='sphere')geometry=new THREE.SphereGeometry(.7,24,16);
        else if(item.type==='cylinder')geometry=new THREE.CylinderGeometry(.55,.55,1.4,24);
        else if(item.type==='cone')geometry=new THREE.ConeGeometry(.7,1.5,24);
        else geometry=new THREE.BoxGeometry(1.4,1.4,1.4);
        const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:item.color||'#90adb5',roughness:.76,metalness:.04}));
        mesh.position.set(...item.position);mesh.scale.set(...(item.scale||[1,1,1]));if(item.rotation)mesh.rotation.set(...item.rotation);mesh.userData.id=item.id;group.add(mesh);objects.push({mesh,data:item});castable(mesh,look);
        if(item.text){const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#263238';ctx.font='bold 60px Arial';ctx.textAlign='center';ctx.fillText(item.text.slice(0,42),512,135,930);const texture=new THREE.CanvasTexture(canvas);const label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));label.position.copy(mesh.position).add(new THREE.Vector3(0,1.25,0));label.scale.set(5,1.25,1);group.add(label);}
      });
    };
    const onClick=(event:MouseEvent)=>{const rect=renderer.domElement.getBoundingClientRect();mouse.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(mouse,camera);const hit=raycaster.intersectObjects(objects.map(o=>o.mesh))[0];if(hit)selectRef.current?.(hit.object.userData.id);};
    renderer.domElement.addEventListener('click',onClick);
    const resize=new ResizeObserver(()=>{if(!node.clientWidth||!node.clientHeight)return;camera.aspect=node.clientWidth/node.clientHeight;camera.updateProjectionMatrix();renderer.setSize(node.clientWidth,node.clientHeight);});resize.observe(node);
    let frame=0;
    const draw=()=>{const {shot,index,local}=shotAt(scene,timeRef.current);if(shot&&index!==activeIndex){setShot(shot);activeIndex=index;}objects.forEach(({mesh,data})=>{if(data.motion==='spin')mesh.rotation.y=local*.65;if(data.motion==='bob')mesh.position.y=data.position[1]+Math.sin(local*2)*.16;if(data.motion==='slide')mesh.position.x=data.position[0]+Math.sin(local*.7)*.35;});if(shot)cameraGlide(shot,local,camera);renderPolished(renderer,world,camera,look);frame=requestAnimationFrame(draw);};draw();
    return()=>{cancelAnimationFrame(frame);resize.disconnect();renderer.domElement.removeEventListener('click',onClick);clear();renderer.dispose();node.removeChild(renderer.domElement);};
  },[scene,look]);
  return <div className="scene-preview" ref={host}>{!current.shot&&<div className="preview-empty"><span className="preview-mark">✦</span><strong>No scenes yet</strong><span>Build scenes with Claude to preview your video here.</span></div>}{current.shot&&<div className="preview-label">{current.shot.title}</div>}</div>;
}
