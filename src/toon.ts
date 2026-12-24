import * as THREE from 'three';

export type RenderLook={ink?:boolean;grade?:boolean;shadows?:boolean;fog?:boolean};
type CameraPathKey={at:number;position:[number,number,number];target:[number,number,number]};
type CameraSettings={position?:[number,number,number];target?:[number,number,number];move?:[number,number,number]|'push'|'truck'|'static';push?:number;lens?:number;path?:CameraPathKey[]};
type ShotLighting={key:string;keyIntensity:number;hemisphere:string;ground:string;hemisphereIntensity:number};

const SHOT_LIGHTING:Record<string,ShotLighting>={
  daylight:{key:'#fff0d4',keyIntensity:2.2,hemisphere:'#ffffff',ground:'#7c796f',hemisphereIntensity:1.8},
  night:{key:'#b5caff',keyIntensity:.8,hemisphere:'#8799bd',ground:'#1e2534',hemisphereIntensity:.9},
  snow:{key:'#f1f8ff',keyIntensity:1.9,hemisphere:'#e5f3ff',ground:'#9eb6c5',hemisphereIntensity:1.7},
  rain:{key:'#b6c8d0',keyIntensity:.9,hemisphere:'#8d9da4',ground:'#333d42',hemisphereIntensity:1},
  sunset:{key:'#ffac72',keyIntensity:2,hemisphere:'#f5b69a',ground:'#674d4a',hemisphereIntensity:1.35},
  moonlight:{key:'#a8bbef',keyIntensity:.65,hemisphere:'#7b8db9',ground:'#202837',hemisphereIntensity:.8},
  sunrise:{key:'#ffd0a0',keyIntensity:1.8,hemisphere:'#f1c1a0',ground:'#67544d',hemisphereIntensity:1.25},
  'sci-fi-blue':{key:'#80caff',keyIntensity:1.45,hemisphere:'#7db5d4',ground:'#152935',hemisphereIntensity:1.1},
};
const LEGACY_SHOT_LIGHTING:Record<string,string>={'golden-hour':'sunset','bright-day':'daylight',overcast:'rain'};

export const easeInOutCubic=(t:number)=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;

export function applyShotLighting(name:string|undefined,key:THREE.DirectionalLight,hemisphere:THREE.HemisphereLight){
  const preset=name?SHOT_LIGHTING[LEGACY_SHOT_LIGHTING[name]||name]:undefined;
  if(!preset){
    key.color.set(0xffffff);
    key.intensity=2.4;
    hemisphere.color.set(0xffffff);
    hemisphere.groundColor.set(0x8493a0);
    hemisphere.intensity=2;
    return;
  }
  key.color.set(preset.key);
  key.intensity=preset.keyIntensity;
  hemisphere.color.set(preset.hemisphere);
  hemisphere.groundColor.set(preset.ground);
  hemisphere.intensity=preset.hemisphereIntensity;
}

const targets=new WeakMap<THREE.WebGLRenderer,THREE.WebGLRenderTarget>();
const quadMaterials=new WeakMap<THREE.WebGLRenderer,THREE.ShaderMaterial>();
const quadGeometries=new WeakMap<THREE.WebGLRenderer,THREE.PlaneGeometry>();

const fragmentShader=`
varying vec2 vUv;
uniform sampler2D tex;uniform vec2 texel;uniform float ink;uniform float grade;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 tap(vec2 uv){return texture2D(tex,uv).rgb;}
void main(){
  vec3 c=tap(vUv);
  float tl=lum(tap(vUv+vec2(-texel.x,0.))),tr=lum(tap(vUv+vec2(texel.x,0.)));
  float tt=lum(tap(vUv+vec2(0.,-texel.y))),tb=lum(tap(vUv+vec2(0.,texel.y)));
  float edge=smoothstep(.06,.30,abs(tr-tl)+abs(tb-tt))*ink;
  if(grade>.5){
    float l=lum(c);
    c=clamp((c-.5)*1.07+.5,0.,1.);
    c+=vec3(.05,.02,-.01)*smoothstep(.55,1.,l);
    c+=vec3(-.02,0.,.07)*pow(1.-smoothstep(0.,.45,l),1.5);
    c=clamp(c,.02,.985);
  }
  c=mix(c,vec3(.015,.012,.02),min(edge,1.));
  c*=1.-.14*smoothstep(.4,.85,distance(vUv,vec2(.5)));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;
const vertexShader=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export function configureLook(world:THREE.Scene,renderer:THREE.WebGLRenderer,light:THREE.DirectionalLight,look:RenderLook){
  if(look.shadows){
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    light.castShadow=true;
    light.shadow.mapSize.set(1024,1024);
    const fill=new THREE.DirectionalLight(0x9ab6e0,.9);
    fill.position.set(-6,2.5,-4);
    world.add(fill);
  }
}

export function sceneFog(shot:{background?:string},look:RenderLook){
  if(!look.fog)return null;
  return new THREE.Fog(new THREE.Color(shot.background||'#dce8e8'),13,42);
}

export function applyElementMotion(mesh:THREE.Object3D,data:{position:[number,number,number];scale?:[number,number,number];rotation?:[number,number,number];motionStart?:number;motion?:string;id?:string},local:number){
  local=Math.max(0,local-Number(data.motionStart||0));
  const p=data.position,r=data.rotation||[0,0,0],motion=data.motion||'none';
  mesh.position.set(p[0],p[1],p[2]);mesh.rotation.set(r[0],r[1],r[2]);if(data.scale)mesh.scale.set(data.scale[0],data.scale[1],data.scale[2]);
  if(motion==='spin')mesh.rotation.y+=local*.65;
  else if(motion==='bob')mesh.position.y+=Math.sin(local*2)*.16;
  else if(motion==='float'){
    const t=Math.min(1,Math.max(0,local/.75)),rise=t*t*(3-2*t);
    mesh.position.x+=rise*.14;
    mesh.position.y+=rise*.95+Math.sin(local*3)*.035*rise;
  }
  else if(motion==='slide')mesh.position.x+=Math.sin(local*.7)*.35;
  else if(motion==='walk-bob')mesh.position.y+=Math.abs(Math.sin(local*Math.PI*4.36))*.11;
  else if(motion==='walk-leg-left'||motion==='walk-leg-right'||motion==='walk-arm-left'||motion==='walk-arm-right'){
    const phase=Math.sin(local*Math.PI*4.36),reverse=motion.endsWith('right')? -1:1;
    mesh.rotation.z+=phase*reverse*(motion.includes('arm')?.34:.48);
    mesh.position.x+=phase*reverse*.04;
  }else if(motion==='sit-body'||motion==='sit-head'||motion==='sit-limb'){
    const t=Math.min(1,Math.max(0,local/.32)),settle=t*t*(3-2*t),bounce=Math.exp(-Math.pow((local-.46)/.075,2));
    mesh.position.y-=settle*(motion==='sit-head'?.19:motion==='sit-limb'?.08:.22)-bounce*(motion==='sit-body'?.055:.025);
    if(motion==='sit-limb'){const leg=data.id?.includes('leg');mesh.position.z+=settle*(leg?.12:.02);mesh.rotation.z+=(leg?.28:.18)*settle*(data.id?.includes('-1')?-1:1);}
  }else if(motion==='jolt'){
    const impulse=Math.exp(-Math.pow((local-.08)/.045,2));mesh.position.y+=.28*impulse;mesh.rotation.x+=.44*impulse;
  }else if(motion==='blink'&&local>=.08&&local<=.16){mesh.scale.y=.012;}
}

export function castable(mesh:THREE.Object3D,look:RenderLook){
  if(look.shadows)mesh.traverse(object=>{if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;}});
}

function cameraPathVector(path:CameraPathKey[],time:number,field:'position'|'target'){
  let index=1;
  while(index<path.length-1&&path[index].at<time)index++;
  const from=path[index-1],to=path[index],duration=to.at-from.at;
  const u=Math.max(0,Math.min(1,(time-from.at)/duration)),u2=u*u,u3=u2*u;
  const tangent=(a:CameraPathKey,b:CameraPathKey)=>new THREE.Vector3(...b[field]).sub(new THREE.Vector3(...a[field])).divideScalar(b.at-a.at);
  const startTangent=index===1?new THREE.Vector3():tangent(path[index-2],to);
  const endTangent=index===path.length-1?new THREE.Vector3():tangent(from,path[index+1]);
  return new THREE.Vector3(...from[field]).multiplyScalar(2*u3-3*u2+1)
    .addScaledVector(startTangent,(u3-2*u2+u)*duration)
    .addScaledVector(new THREE.Vector3(...to[field]),-2*u3+3*u2)
    .addScaledVector(endTangent,(u3-u2)*duration);
}

export function cameraGlide(shot:{duration:number;camera?:CameraSettings},local:number,camera:THREE.PerspectiveCamera){
  if(shot.camera?.path?.length){
    const path=shot.camera.path;
    const time=Math.max(path[0].at,Math.min(path[path.length-1].at,local));
    camera.position.copy(cameraPathVector(path,time,'position'));
    camera.lookAt(cameraPathVector(path,time,'target'));
  }else{
    const from=new THREE.Vector3(...(shot.camera?.position||[0,3,10]));
    const target=new THREE.Vector3(...(shot.camera?.target||[0,0,0]));
    const movement=shot.camera?.move;
    const to=Array.isArray(movement)?new THREE.Vector3(...movement):from.clone();
    const targetEnd=target.clone();
    if(movement==='truck'){
      const forward=target.clone().sub(from).normalize();
      const right=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0));
      if(right.lengthSq()<1e-8)right.set(1,0,0);else right.normalize();
      const offset=right.multiplyScalar(.35);
      to.add(offset);targetEnd.add(offset);
    }else if(movement!=='static'&&!Array.isArray(movement)){
      const push=Math.max(0,Math.min(.15,shot.camera?.push??.08));
      to.lerp(target,push);
    }
    const t=easeInOutCubic(Math.min(1,Math.max(0,local/Math.max(.001,shot.duration||1))));
    camera.position.lerpVectors(from,to,t);
    camera.lookAt(target.clone().lerp(targetEnd,t));
  }
  const lens=shot.camera?.lens;
  const fov=lens?THREE.MathUtils.radToDeg(2*Math.atan(24/(2*lens))):40;
  if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
}

export function renderPolished(renderer:THREE.WebGLRenderer,world:THREE.Scene,camera:THREE.PerspectiveCamera,look:RenderLook){
  const wc=globalThis as {creatorizePolishLast?:unknown};
  wc.creatorizePolishLast={ink:!!look.ink,grade:!!look.grade,shadows:!!look.shadows,fog:!!look.fog,t:Date.now()};
  if(!look.ink&&!look.grade){renderer.render(world,camera);return;}
  const size=new THREE.Vector2();renderer.getSize(size);
  const width=Math.max(2,Math.round(size.x)),height=Math.max(2,Math.round(size.y));
  let target=targets.get(renderer);
  if(!target||target.width!==width||target.height!==height){
    target?.dispose();
    target=new THREE.WebGLRenderTarget(width,height);
    targets.set(renderer,target);
  }
  let material=quadMaterials.get(renderer);
  if(!material){
    material=new THREE.ShaderMaterial({fragmentShader,vertexShader,depthTest:false,depthWrite:false});
    quadMaterials.set(renderer,material);
  }
  renderer.setRenderTarget(target);
  renderer.render(world,camera);
  renderer.setRenderTarget(null);
  material.uniforms={tex:{value:target.texture},texel:{value:new THREE.Vector2(1/width,1/height)},ink:{value:look.ink?1:0},grade:{value:look.grade?1:0}};
  let geometry=quadGeometries.get(renderer);
  if(!geometry){geometry=new THREE.PlaneGeometry(2,2);quadGeometries.set(renderer,geometry);}
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;
  const scene=new THREE.Scene();scene.add(mesh);
  renderer.render(scene,new THREE.OrthographicCamera(-1,1,1,-1,0,1));
}
