'use strict';

const fs = require('node:fs');
const path = require('node:path');
const blender = require('./blender.cjs');

function blenderScript(shots, title, ocean, samples) {
  const data = JSON.stringify({ shots: shots.map(({ id, mode, narration }, index) => ({ id, mode, narration, index })), title, ocean, samples });
  return `import bpy, math, json, os, random
from mathutils import Vector
D=json.loads(${JSON.stringify(data)})
OUT=os.environ['CREATORIZE_OUT']
random.seed(17)
def mat(name,color,rough=.7,metal=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    return m
def cube(name,loc,scale,ma,bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(ma)
    if bevel:
        mod=o.modifiers.new('soft worn edges','BEVEL');mod.width=bevel;mod.segments=3;o.modifiers.new('weighted corner normals','WEIGHTED_NORMAL')
    return o
def uv(name,loc,scale,ma,seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=20,radius=1,location=loc);o=bpy.context.object;o.name=name;o.scale=scale;o.data.materials.append(ma);bpy.ops.object.shade_smooth();return o
def fin(name,vertices,ma):
    mesh=bpy.data.meshes.new(name+' mesh');mesh.from_pydata(vertices,[],[tuple(range(len(vertices)))]);mesh.materials.append(ma);o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);return o
def aim(o,target): o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def area(name,loc,target,color,power,size):
    bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.name=name;l.data.energy=power;l.data.color=color;l.data.shape='DISK';l.data.size=size;aim(l,target);return l
def setup(index,mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='BLENDER_EEVEE';s.eevee.taa_render_samples=D['samples'];s.render.resolution_x=1280;s.render.resolution_y=720;s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';s.view_settings.exposure=0;s.view_settings.gamma=1
    w=bpy.data.worlds.new('documentary atmosphere');w.use_nodes=True;w.node_tree.nodes['Background'].inputs['Color'].default_value=(.008,.018,.026,1);w.node_tree.nodes['Background'].inputs['Strength'].default_value=.22;s.world=w
    bpy.ops.object.camera_add(location=(0,4.5,8));cam=bpy.context.object;aim(cam,(0,0,0));cam.data.lens=48;cam.data.dof.use_dof=True;cam.data.dof.focus_distance=(cam.location-Vector((0,0,0))).length;cam.data.dof.aperture_fstop=8;s.camera=cam
    s.render.image_settings.color_depth='8';s.render.film_transparent=False
    return s,cam
def desk_scene(index,mode,shot):
    s,cam=setup(index,mode);wood=mat('dark walnut',(.075,.042,.025),.37);paper=mat('aged ivory paper',(.68,.59,.42),.84);ink=mat('red archival ink',(.35,.045,.025),.6);brass=mat('aged brass',(.34,.22,.075),.28,.68)
    cube('archive table',(0,0,-.45),(12,8,.34),wood,.12)
    if mode=='map':
        cube('raised paper map',(0,0,-.235),(8,5.5,.055),paper,.035)
        for n in range(7):
            bpy.ops.curve.primitive_bezier_circle_add(radius=1+n*.28,location=(-.8,.1,-.195));c=bpy.context.object;c.name='printed topographic contour';c.scale=(1.05,.72,1);c.data.bevel_depth=.009;c.data.bevel_resolution=2;c.data.materials.append(mat('map contour '+str(n),(.36,.30,.20),.75))
        cu=bpy.data.curves.new('red route','CURVE');cu.dimensions='3D';cu.bevel_depth=.027;cu.bevel_resolution=3;sp=cu.splines.new('BEZIER');sp.bezier_points.add(3)
        for p,co in zip(sp.bezier_points,[(-3,1.8,-.17),(-1.4,.9,-.16),(.7,-.4,-.16),(3,-1.5,-.17)]):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
        ob=bpy.data.objects.new('marked expedition route',cu);s.collection.objects.link(ob);cu.materials.append(ink)
        for x,y in [(-3,1.8),(-1.4,.9),(.7,-.4),(3,-1.5)]:uv('brass map pin',(x,y,-.13),(.09,.09,.1),brass,16)
    else:
        for i,(x,y,ang) in enumerate([(-1.1,.2,-.12),(1.1,-.35,.17),(.1,1.45,-.18)]):
            p=cube('separate archive document',(x,y,-.23),(2.6,1.8,.045),paper,.025);p.rotation_euler[2]=ang
            # Fine printed lines and a restrained seal make this read as a physical source artifact, not a floating UI card.
            for row in range(5):cube('faded document rule',(x-.72,y-.43+row*.16,-.197),(1.36,.018,.008),ink if row==0 else mat('faded type '+str(i)+'-'+str(row),(.31,.27,.20),.9),0)
            uv('paper seal',(x+.82,y+.48,-.19),(.15,.15,.025),ink,20)
        for i in range(18):
            x=random.uniform(-5,5);y=random.uniform(-3.4,3.4);uv('brass fastener',(x,y,-.20),(.035,.035,.025),brass,12)
    area('large warm archive key',(-3,2,5),(0,0,0),(1,.74,.47),900,5);area('cool edge fill',(4,-2,3),(0,0,0),(.34,.55,.72),420,4)
    cam.location=(0,-.7,10);aim(cam,(0,0,0));cam.data.lens=42;cam.data.dof.focus_distance=(cam.location-Vector((0,0,0))).length;cam.data.dof.aperture_fstop=11
    return s
def ocean_scene(index,shot):
    s,cam=setup(index,'reconstruction');deep=mat('abyssal blue',(.012,.065,.083),.42);rock=mat('basalt reef',(.035,.105,.12),.82);coral=mat('rust red coral',(.43,.12,.07),.52);teal=mat('bioluminescent cyan',(.03,.36,.43),.22,.12);gold=mat('submersible titanium',(.65,.32,.055),.3,.72)
    ground=cube('rocky ocean floor',(0,0,-1.85),(22,11,.5),rock,.18)
    for i in range(34):
        x=random.uniform(-8,8);y=random.uniform(-5,5);r=random.uniform(.18,.62);o=uv('eroded basalt',(x,y,-1.05+r*.28),(r,r*random.uniform(.7,1.7),r*.6),rock,20);o.rotation_euler[2]=random.random()
    for c in range(11):
        x=-7+c*1.38;y=random.uniform(-3.8,-1.8);h=random.uniform(.55,1.55)
        bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=.11,radius2=.025,depth=h,location=(x,y,-1.05+h/2));o=bpy.context.object;o.name='soft coral stalk';o.data.materials.append(coral if c%3==0 else teal)
        for b in range(3):
            bpy.ops.mesh.primitive_cone_add(vertices=7,radius1=.05,radius2=.012,depth=h*.42,location=(x+(.16 if b%2 else -.16),y,-.72+h*.58));br=bpy.context.object;br.name='branching coral';br.data.materials.append(o.data.materials[0]);br.rotation_euler[1]=.42 if b%2 else -.42
    # Three-dimensional fish with an ellipsoid body, dorsal fin, paired pectoral fins and forked tail.
    for f in range(4):
        x=-3.4+f*2.15;y=-2.2-(f%2)*1.35;z=.1+(f%2)*.8;coat=teal if f%2 else gold;fish=uv('reef fish',(x,y,z),(.82,.34,.38),coat,40)
        fin('forked caudal fin',[(x-.62,y,z),(x-1.22,y,z+.38),(x-1.04,y-.025,z),(x-1.22,y,z-.38)],teal)
        fin('dorsal fin',[(x-.35,y,z+.3),(x-.08,y,z+.68),(x+.3,y,z+.32)],coral)
        fin('pectoral fin',[(x+.05,y-.25,z-.02),(x+.36,y-.48,z-.32),(x+.43,y-.3,z+.12)],gold)
        uv('catchlight eye',(x+.53,y-.29,z+.08),(.075,.035,.075),mat('eye ivory '+str(f),(.8,.8,.69),.18),16)
        for gill in range(2):
            bpy.ops.mesh.primitive_torus_add(major_radius=.12,minor_radius=.012,major_segments=16,minor_segments=6,location=(x+.22+gill*.1,y-.32,z),rotation=(math.pi/2,0,0));bpy.context.object.name='gill detail'
    # Expedition ROV as a scale cue, with housings, thrusters and two focused lamps.
    rov=cube('research ROV',(1.8,-4.5,-.35),(1.7,.85,.72),gold,.18)
    for x in [1.25,2.35]:
        uv('glass viewport',(x,-4.94,-.32),(.23,.08,.18),teal,24)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.19,depth=.32,location=(x,-4.5,-.78),rotation=(math.pi/2,0,0));bpy.context.object.name='ROV thruster';bpy.context.object.data.materials.append(deep)
    for x in [1.25,2.35]:
        bpy.ops.object.light_add(type='SPOT',location=(x,-4.95,-.32));lamp=bpy.context.object;lamp.name='ROV searchlight';lamp.data.energy=260;lamp.data.color=(.42,.82,1);lamp.data.spot_size=math.radians(72);lamp.data.spot_blend=.65;aim(lamp,(x,-.55,-1.0))
    # Suspended particulate and subtle volumetric depth.
    for i in range(55):
        x=random.uniform(-8,8);y=random.uniform(-6,4);z=random.uniform(-1,4);r=random.uniform(.012,.035);uv('suspended marine snow',(x,y,z),(r,r,r),teal,8)
    area('cold shaft from surface',(-3,2,6),(0,0,-1),(.28,.7,1),1450,5);area('soft cyan rim',(5,-2,2),(0,0,-1),(.05,.42,.62),800,4)
    s.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.004,.025,.04,1)
    cam.location=(0,-15,2.8);aim(cam,(0,0,.05));cam.data.lens=38;cam.data.dof.use_dof=True;cam.data.dof.focus_distance=(cam.location-Vector((0,-2,.1))).length;cam.data.dof.aperture_fstop=8
    return s
for sh in D['shots']:
    s=desk_scene(sh['index'],sh['mode'],sh) if sh['mode'] in ('archive_table','map') else (ocean_scene(sh['index'],sh) if D['ocean'] else desk_scene(sh['index'],'archive_table',sh))
    s.render.filepath=os.path.join(OUT,'doc-shot-%02d.png'%sh['index']);bpy.ops.render.render(write_still=True)
    print('Rendered Blender documentary plate',sh['index']+1,sh['mode'],flush=True)
`;
}

async function renderDocumentaryPlates(blenderBin, projectDir, plan, title, topic, onLog = () => {}, signal, quality='Standard') {
  const filmDir=path.resolve(projectDir,'film');const outDir=path.resolve(filmDir,'_world');fs.mkdirSync(outDir,{recursive:true});
  const file=path.join(filmDir,'film','documentary_blender.py');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const representatives=[...new Map(plan.shots.map((shot,index)=>[shot.mode,{...shot,index}])).values()];
  for(const shot of representatives)fs.rmSync(path.join(outDir,`doc-shot-${String(shot.index).padStart(2,'0')}.png`),{force:true});
  const samples=quality==='Faster'?8:quality==='Verified'?24:quality==='Ultra'?32:16;
  fs.writeFileSync(file,blenderScript(representatives,title,/ocean|sea|marine|underwater|deep.?water|abyss|whale|coral/i.test(`${topic} ${title} ${plan.shots.map(s=>s.narration).join(' ')}`),samples));
  await blender.runBlenderScript(blenderBin,file,outDir,onLog,signal);
  const first=new Map(representatives.map(shot=>[shot.mode,shot.index]));
  const plates=plan.shots.map(shot=>({id:shot.id,file:`doc-shot-${String(first.get(shot.mode)).padStart(2,'0')}.png`}));
  const missing=plates.filter(p=>!fs.existsSync(path.join(outDir,p.file)));
  if(missing.length)throw new Error(`Blender did not create expected image plates: ${missing.map(p=>p.file).join(', ')}`);
  return plates;
}

module.exports={renderDocumentaryPlates};
