import * as THREE from 'three';

// Order matters. The reference tutorial's first attempt blurred after the ink in the same step and lost every line.
// Here ink is composited first, then depth of field softens only what is out of focus.
const vertex = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

const inkGrade = `
varying vec2 vUv;
uniform sampler2D beauty; uniform sampler2D normals; uniform sampler2D depth;
uniform vec2 texel; uniform float near; uniform float far; uniform float lineWidth; uniform float exposure;
uniform vec3 shadowTint; uniform vec3 highlightTint; uniform float saturation; uniform float contrast; uniform float floorLevel;
uniform float ao;

float linear(float d){ float z=d*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
vec3 encode(vec3 c){ c=max(c,vec3(0.)); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }

void main(){
  vec3 color=encode(texture2D(beauty,vUv).rgb*exposure);

  // Colour first: saturated, contrasty, warm highlights and cool shadows, and never pure black.
  float l=luma(color);
  color=mix(vec3(l),color,saturation);
  color=clamp((color-.5)*contrast+.5,0.,1.);
  l=luma(color);
  color=mix(color,color*(shadowTint*.55+.55),(1.-smoothstep(.04,.5,l))*.75);
  color+=highlightTint*smoothstep(.55,1.,l);
  color=max(color,floorLevel+shadowTint*floorLevel);

  // Ink: edges of the 3D world, found from depth and normals, so lines follow geometry rather than brightness.
  vec2 d=texel*lineWidth;
  vec4 n0=texture2D(normals,vUv);
  vec4 nL=texture2D(normals,vUv-vec2(d.x,0.)),nR=texture2D(normals,vUv+vec2(d.x,0.));
  vec4 nD=texture2D(normals,vUv-vec2(0.,d.y)),nU=texture2D(normals,vUv+vec2(0.,d.y));
  // Characters are stamped black in this pass. Real normals are never black, and characters keep their drawn outlines.
  float character=step(.1,min(min(length(n0.rgb),length(nL.rgb)),min(length(nR.rgb),min(length(nD.rgb),length(nU.rgb)))));
  float z0=linear(texture2D(depth,vUv).r);
  float zL=linear(texture2D(depth,vUv-vec2(d.x,0.)).r),zR=linear(texture2D(depth,vUv+vec2(d.x,0.)).r);
  float zD=linear(texture2D(depth,vUv-vec2(0.,d.y)).r),zU=linear(texture2D(depth,vUv+vec2(0.,d.y)).r);
  float normalEdge=length(nL.rgb-nR.rgb)+length(nD.rgb-nU.rgb);
  float depthEdge=(abs(zL-z0)+abs(zR-z0)+abs(zD-z0)+abs(zU-z0))/max(z0,.001);
  // Plane depth changes evenly with distance, so compare against the second difference to avoid false lines.
  float flatness=abs(zL+zR-2.*z0)+abs(zD+zU-2.*z0);
  depthEdge=min(depthEdge,flatness/max(z0,.001)*2.);
  float edge=max(smoothstep(.34,.72,normalEdge),smoothstep(.028,.09,depthEdge));
  edge*=1.-smoothstep(50.,110.,z0)*.75;
  edge*=character;
  // Ambient occlusion (optional): darken creases, corners and the ground under furniture, so objects sit in the room.
  // 12 depth samples on a spiral, sized in screen space by distance; a sample nearer to the camera occludes.
  if(ao>0.){
    float occ=0.; float radius=clamp(150./max(z0,.5),4.,32.);
    // The local depth slope: a flat floor or wall seen at an angle must not occlude itself.
    float gx=(zR-zL)/(2.*lineWidth), gy=(zU-zD)/(2.*lineWidth);
    for(int i=0;i<12;i++){
      float a=float(i)*2.399963, r=(float(i)+1.)/12.;
      vec2 o=vec2(cos(a),sin(a))*r*radius*texel;
      float zs=linear(texture2D(depth,vUv+o).r);
      vec2 px=o/texel; float dz=(z0+gx*px.x+gy*px.y)-zs;
      occ+=smoothstep(.06,.3,dz)*(1.-smoothstep(.7,2.4,dz));
    }
    float shade=1.-ao*clamp(occ/12.*1.8,0.,.6)*(1.-smoothstep(40.,90.,z0));
    color*=mix(1.,shade,character);
  }
  color=mix(color,vec3(.075,.06,.11),edge*.94);
  gl_FragColor=vec4(color,1.);
}`;

const lens = `
varying vec2 vUv;
uniform sampler2D image; uniform sampler2D depth;
uniform vec2 texel; uniform float near; uniform float far; uniform float focus; uniform float range; uniform float maxBlur;
uniform vec2 whip; uniform float vignette; uniform float grain; uniform float seed;
float linear(float d){ float z=d*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
void main(){
  vec3 color;
  if(dot(whip,whip)>.000001){
    color=vec3(0.);
    for(int i=0;i<24;i++) color+=texture2D(image,vUv+whip*(float(i)/23.-.5)).rgb;
    color/=24.;
  }else{
    float z=linear(texture2D(depth,vUv).r);
    float far_=smoothstep(0.,1.,(z-focus-1.2)/(range*2.4));
    float near_=smoothstep(0.,1.,(focus*.45-z)/(focus*.45+.001))*.6;
    float coc=clamp(max(far_,near_),0.,1.);
    color=texture2D(image,vUv).rgb;
    if(coc>.02){
      vec3 sum=color; float total=1.;
      float radius=coc*maxBlur;
      for(int i=1;i<=24;i++){
        float f=float(i)/24.;
        float a=float(i)*2.399963;
        vec2 o=vec2(cos(a),sin(a))*sqrt(f)*radius*texel;
        vec2 uv=vUv+o;
        float sz=linear(texture2D(depth,uv).r);
        // Sharp foreground must not bleed into the blur of the background.
        float w=sz<z-.6?clamp(max((sz-focus)/range,0.),0.,1.):1.;
        sum+=texture2D(image,uv).rgb*w; total+=w;
      }
      color=sum/total;
    }
  }
  // Glow: bright lamps, windows, screens and the sun bloom softly, as in the reference.
  vec3 glow=vec3(0.);
  for(int i=0;i<16;i++){
    float a=float(i)*2.399963, rr=(float(i)+1.)/16.;
    vec2 o=vec2(cos(a),sin(a))*sqrt(rr)*texel*28.;
    vec3 c=texture2D(image,vUv+o).rgb;
    glow+=max(c-vec3(.86),vec3(0.))*(1.-rr*.6);
  }
  color+=glow*.22;
  float v=smoothstep(.42,.95,distance(vUv,vec2(.5)));
  color*=1.-vignette*v;
  if(grain>0.){ float n=fract(sin(dot(vUv*vec2(1733.,977.)+seed,vec2(12.9898,78.233)))*43758.5453); color+=(n-.5)*grain; }
  gl_FragColor=vec4(color,1.);
}`;

export type GradeParams = { exposure: number; shadowTint: THREE.Color; highlightTint: THREE.Color; saturation: number; contrast: number; floorLevel: number };

export class FlatPost {
  private beauty: THREE.WebGLRenderTarget;
  private normals: THREE.WebGLRenderTarget;
  private inked: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private inkMaterial: THREE.ShaderMaterial;
  private lensMaterial: THREE.ShaderMaterial;
  private normalMaterial = new THREE.MeshNormalMaterial();
  width = 0; height = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    const target = () => new THREE.WebGLRenderTarget(4, 4);
    this.beauty = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.normals = target();
    this.normals.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.inked = target();
    this.inkMaterial = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: inkGrade, depthTest: false, depthWrite: false,
      uniforms: { beauty: { value: null }, normals: { value: null }, depth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 300 }, lineWidth: { value: 1 }, exposure: { value: 1 }, shadowTint: { value: new THREE.Color() }, highlightTint: { value: new THREE.Color() }, saturation: { value: 1 }, contrast: { value: 1 }, floorLevel: { value: 0.03 }, ao: { value: 0 } },
    });
    this.lensMaterial = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: lens, depthTest: false, depthWrite: false,
      uniforms: { image: { value: null }, depth: { value: null }, texel: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 300 }, focus: { value: 5 }, range: { value: 12 }, maxBlur: { value: 8 }, whip: { value: new THREE.Vector2() }, vignette: { value: 0.1 }, grain: { value: 0 }, seed: { value: 0 } },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.inkMaterial);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.beauty.setSize(width, height); this.normals.setSize(width, height); this.inked.setSize(width, height);
  }

  render(world: THREE.Scene, camera: THREE.PerspectiveCamera, masks: { beautyLayers: number[]; maskLayer: number }, grade: GradeParams, lens: { focus: number; whip: THREE.Vector2; ink?: number; blur?: number; vignette?: number; grain?: number; seed?: number; ao?: number }, output: THREE.WebGLRenderTarget | null = null) {
    const r = this.renderer;
    const scale = Math.min(this.width, this.height) / 1080;

    camera.layers.disableAll(); for (const l of masks.beautyLayers) camera.layers.enable(l);
    r.setRenderTarget(this.beauty); r.setClearColor(0x000000, 1); r.clear();
    r.render(world, camera);

    // World normals and depth for the ink, with characters stamped into alpha so they keep their own drawn outlines.
    // A coloured scene.background force-clears on every render, which would wipe the world before the mask pass.
    const background = world.background; world.background = null;
    const fog = world.fog; world.fog = null;
    const lights: THREE.Object3D[] = [];
    world.traverse(o => { if ((o as THREE.Light).isLight && o.visible) { lights.push(o); o.visible = false; } });
    r.setRenderTarget(this.normals); r.setClearColor(0x8080ff, 1); r.clear();
    const shadowAuto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    camera.layers.disableAll(); camera.layers.enable(0);
    world.overrideMaterial = this.normalMaterial;
    r.render(world, camera);
    world.overrideMaterial = null;
    const autoClear = r.autoClear; r.autoClear = false;
    camera.layers.disableAll(); camera.layers.enable(masks.maskLayer);
    r.render(world, camera);
    r.autoClear = autoClear;
    r.shadowMap.autoUpdate = shadowAuto;
    for (const o of lights) o.visible = true;
    world.fog = fog;
    world.background = background;

    const ink = this.inkMaterial.uniforms;
    ink.beauty.value = this.beauty.texture; ink.normals.value = this.normals.texture; ink.depth.value = this.normals.depthTexture;
    ink.texel.value.set(1 / this.width, 1 / this.height); ink.near.value = camera.near; ink.far.value = camera.far;
    const inkAmount = lens.ink ?? 1;
    ink.lineWidth.value = inkAmount > 0 ? Math.max(1.2, 2.7 * scale * inkAmount) : 0; ink.exposure.value = grade.exposure;
    ink.shadowTint.value.copy(grade.shadowTint); ink.highlightTint.value.copy(grade.highlightTint);
    ink.saturation.value = grade.saturation; ink.contrast.value = grade.contrast; ink.floorLevel.value = grade.floorLevel; ink.ao.value = lens.ao ?? 0;
    this.quad.material = this.inkMaterial;
    r.setRenderTarget(this.inked); r.render(this.quadScene, this.quadCamera);

    const l = this.lensMaterial.uniforms;
    l.image.value = this.inked.texture; l.depth.value = this.normals.depthTexture;
    l.texel.value.set(1 / this.width, 1 / this.height); l.near.value = camera.near; l.far.value = camera.far;
    l.focus.value = lens.focus; l.range.value = Math.max(4, lens.focus * 1.7); l.maxBlur.value = 6.5 * scale * (lens.blur ?? 1);
    l.whip.value.copy(lens.whip); l.vignette.value = lens.vignette ?? 0.1; l.grain.value = lens.grain ?? 0; l.seed.value = lens.seed ?? 0;
    this.quad.material = this.lensMaterial;
    r.setRenderTarget(output); r.render(this.quadScene, this.quadCamera);
  }

  // Shots join with a short dissolve: both frames are finished images, mixed on screen.
  private frames = [new THREE.WebGLRenderTarget(4, 4), new THREE.WebGLRenderTarget(4, 4)];
  private mixMaterial = new THREE.ShaderMaterial({
    vertexShader: vertex, depthTest: false, depthWrite: false,
    fragmentShader: 'varying vec2 vUv;uniform sampler2D a;uniform sampler2D b;uniform float t;void main(){gl_FragColor=vec4(mix(texture2D(a,vUv).rgb,texture2D(b,vUv).rgb,t),1.);}',
    uniforms: { a: { value: null }, b: { value: null }, t: { value: 0 } },
  });
  frameTarget(i: 0 | 1) {
    const target = this.frames[i];
    if (target.width !== this.width || target.height !== this.height) target.setSize(this.width, this.height);
    return target;
  }
  blend(t: number) {
    const u = this.mixMaterial.uniforms;
    u.a.value = this.frames[0].texture; u.b.value = this.frames[1].texture; u.t.value = t;
    this.quad.material = this.mixMaterial;
    this.renderer.setRenderTarget(null); this.renderer.render(this.quadScene, this.quadCamera);
  }

  // A white flash: the finished frame mixed toward solid white, used after the hook (a 4-frame flash in the reference).
  private whiteTexture = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  flash(t: number) {
    const u = this.mixMaterial.uniforms;
    u.a.value = this.frames[0].texture; u.b.value = this.whiteTexture; u.t.value = t;
    this.quad.material = this.mixMaterial;
    this.renderer.setRenderTarget(null); this.renderer.render(this.quadScene, this.quadCamera);
  }

  dispose() {
    for (const f of this.frames) f.dispose();
    this.mixMaterial.dispose();
    this.beauty.dispose(); this.normals.dispose(); this.inked.dispose();
    this.inkMaterial.dispose(); this.lensMaterial.dispose(); this.normalMaterial.dispose();
  }
}
