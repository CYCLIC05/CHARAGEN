import * as THREE from 'three';

export type RenderLook={ink?:boolean;grade?:boolean;shadows?:boolean;fog?:boolean};

export const easeInOutCubic=(t:number)=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;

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

export function castable(mesh:THREE.Mesh,look:RenderLook){
  if(look.shadows){mesh.castShadow=true;mesh.receiveShadow=true;}
}

export function cameraGlide(shot:{duration:number;camera?:{position?:[number,number,number];target?:[number,number,number];move?:[number,number,number]}},local:number,camera:THREE.PerspectiveCamera){
  const from=new THREE.Vector3(...(shot.camera?.position||[0,3,10]));
  const target=new THREE.Vector3(...(shot.camera?.target||[0,0,0]));
  const to=shot.camera?.move?new THREE.Vector3(...shot.camera.move):from.clone().lerp(target,.08);
  const t=easeInOutCubic(Math.min(1,Math.max(0,local/Math.max(.001,shot.duration||1))));
  camera.position.lerpVectors(from,to,t);
  camera.lookAt(target);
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
