# Blender toon film renderer - the reference app's core recipe (toon shading,
# brush-weight ink outlines, soft EEVEE light with contact shadows, dressed set,
# gentle camera). Reads CREATORIZE_FILM (JSON with beats + fps + resolution) and
# renders frames to CREATORIZE_OUT. Original scene, primitives only.
import bpy, os, json, math, mathutils

with open(os.environ['CREATORIZE_FILM'], encoding='utf-8') as fh:
    FILM = json.load(fh)
OUT = os.environ['CREATORIZE_OUT']
FPS = int(FILM.get('fps', 12))
W = int(FILM.get('width', 540))
H = int(FILM.get('height', 960))

scene = bpy.context.scene
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.worlds):
    for x in list(block):
        if x.users == 0:
            block.remove(x)

def toon_mat(name, color, shadow=0.62):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    diff = nt.nodes.new('ShaderNodeBsdfDiffuse')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.4
    ramp.color_ramp.elements[0].color = (color[0]*shadow, color[1]*shadow, color[2]*shadow, 1)
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = (*color, 1)
    nt.links.new(diff.outputs['BSDF'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], out.inputs['Surface'])
    return mat

def ink_material():
    mat = bpy.data.materials.get('ink') or bpy.data.materials.new('ink')
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.045, 0.04, 0.05, 1)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    mat.use_backface_culling = True
    return mat

INK = ink_material()

def prim(name, kind, loc, scale, color, ink=0.028):
    if kind == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=32, ring_count=20, location=loc)
    elif kind == 'box':
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    elif kind == 'cylinder':
        bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=1, vertices=28, location=loc)
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(radius1=1, depth=1, vertices=24, location=loc)
    elif kind == 'plane':
        bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(toon_mat(name + '-m', color))
    if ink > 0:
        shell = obj.copy()
        shell.data = obj.data.copy()
        shell.name = name + '-ink'
        bpy.context.collection.objects.link(shell)
        shell.parent = obj
        shell.matrix_parent_inverse = obj.matrix_world.inverted()
        solid = shell.modifiers.new('Solidify', 'SOLIDIFY')
        solid.thickness = ink
        solid.offset = 1.0
        solid.use_flip_normals = True
        shell.data.materials.clear()
        shell.data.materials.append(INK)
        shell.visible_shadow = False
    return obj

def character(name, loc, shirt, skin=(0.95, 0.78, 0.6), scale=1.0):
    x, y, z = loc
    parts = {}
    parts['body'] = prim(f'{name}-body', 'sphere', (x, y, z + 0.95*scale), (0.52*scale, 0.4*scale, 0.62*scale), shirt, 0.024)
    parts['leg-l'] = prim(f'{name}-leg-l', 'cylinder', (x - 0.18*scale, y, z + 0.32*scale), (0.11*scale, 0.62*scale, 0.11*scale), (0.16, 0.2, 0.32), 0.018)
    parts['leg-r'] = prim(f'{name}-leg-r', 'cylinder', (x + 0.18*scale, y, z + 0.32*scale), (0.11*scale, 0.62*scale, 0.11*scale), (0.16, 0.2, 0.32), 0.018)
    parts['arm-l'] = prim(f'{name}-arm-l', 'cylinder', (x - 0.56*scale, y, z + 0.95*scale), (0.09*scale, 0.5*scale, 0.09*scale), shirt, 0.016)
    parts['arm-r'] = prim(f'{name}-arm-r', 'cylinder', (x + 0.56*scale, y, z + 0.95*scale), (0.09*scale, 0.5*scale, 0.09*scale), shirt, 0.016)
    parts['head'] = prim(f'{name}-head', 'sphere', (x, y, z + 1.95*scale), (0.42*scale, 0.4*scale, 0.42*scale), skin, 0.024)
    # Face: eyes + pupils + brows + mouth, on -y face (camera side varies per shot).
    eye_y, eye_z = y - 0.3*scale, z + 2.02*scale
    parts['eye-l'] = prim(f'{name}-eye-l', 'sphere', (x - 0.15*scale, eye_y, eye_z), (0.09*scale, 0.05*scale, 0.11*scale), (0.97, 0.96, 0.93), 0)
    parts['eye-r'] = prim(f'{name}-eye-r', 'sphere', (x + 0.15*scale, eye_y, eye_z), (0.09*scale, 0.05*scale, 0.11*scale), (0.97, 0.96, 0.93), 0)
    parts['pupil-l'] = prim(f'{name}-pupil-l', 'sphere', (x - 0.15*scale, eye_y - 0.035*scale, eye_z), (0.04*scale, 0.03*scale, 0.05*scale), (0.08, 0.07, 0.08), 0)
    parts['pupil-r'] = prim(f'{name}-pupil-r', 'sphere', (x + 0.15*scale, eye_y - 0.035*scale, eye_z), (0.04*scale, 0.03*scale, 0.05*scale), (0.08, 0.07, 0.08), 0)
    parts['brow-l'] = prim(f'{name}-brow-l', 'box', (x - 0.15*scale, eye_y - 0.02*scale, eye_z + 0.13*scale), (0.16*scale, 0.03*scale, 0.035*scale), (0.25, 0.18, 0.12), 0)
    parts['brow-r'] = prim(f'{name}-brow-r', 'box', (x + 0.15*scale, eye_y - 0.02*scale, eye_z + 0.13*scale), (0.16*scale, 0.03*scale, 0.035*scale), (0.25, 0.18, 0.12), 0)
    parts['mouth'] = prim(f'{name}-mouth', 'box', (x, eye_y - 0.01*scale, z + 1.78*scale), (0.14*scale, 0.03*scale, 0.03*scale), (0.2, 0.12, 0.1), 0)
    return parts

def set_mood(parts, mood):
    # Brows tilt + mouth shape carry the emotion.
    bl, br, mo = parts['brow-l'], parts['brow-r'], parts['mouth']
    if mood == 'worried':
        bl.rotation_euler = (0, 0, math.radians(-14)); br.rotation_euler = (0, 0, math.radians(14))
        mo.scale = (0.1, 0.03, 0.022); mo.rotation_euler = (math.radians(6), 0, 0)
    elif mood == 'smile':
        bl.rotation_euler = (0, 0, math.radians(6)); br.rotation_euler = (0, 0, math.radians(-6))
        mo.scale = (0.16, 0.03, 0.03); mo.rotation_euler = (math.radians(-14), 0, 0)
    elif mood == 'shocked':
        bl.rotation_euler = (0, 0, 0); br.rotation_euler = (0, 0, 0)
        bl.location.z += 0.03; br.location.z += 0.03
        mo.scale = (0.09, 0.03, 0.05)
    else:
        bl.rotation_euler = (0, 0, math.radians(-4)); br.rotation_euler = (0, 0, math.radians(4))
        mo.scale = (0.13, 0.03, 0.024); mo.rotation_euler = (0, 0, 0)

# --- Set: small town park at golden hour ---
prim('ground', 'plane', (0, 0, 0), (26, 26, 1), (0.42, 0.58, 0.3), 0)
prim('path', 'box', (0, -2.2, 0.012), (7.5, 1.7, 0.02), (0.82, 0.76, 0.62), 0)
for i, (tx, ty) in enumerate([(-5.2, -1.5), (5.6, -2.2), (-4.2, 3.4), (6.2, 2.8)]):
    prim(f'trunk-{i}', 'cylinder', (tx, ty, 0.85), (0.16, 0.16, 0.85), (0.4, 0.28, 0.18), 0.014)
    prim(f'leaf-{i}', 'sphere', (tx, ty, 2.1), (1.15, 1.15, 1.0), (0.32, 0.55, 0.24), 0.02)
    prim(f'leafb-{i}', 'sphere', (tx + 0.5, ty + 0.3, 1.6), (0.75, 0.75, 0.65), (0.28, 0.5, 0.22), 0.016)
prim('bench-seat', 'box', (2.2, -2.2, 0.42), (1.5, 0.5, 0.08), (0.72, 0.55, 0.38), 0.014)
prim('bench-back', 'box', (2.2, -2.42, 0.75), (1.5, 0.08, 0.55), (0.72, 0.55, 0.38), 0.014)
prim('lamp', 'cylinder', (-2.6, -2.6, 1.5), (0.06, 0.06, 1.5), (0.2, 0.22, 0.25), 0.012)
prim('lamp-head', 'sphere', (-2.6, -2.6, 2.35), (0.18, 0.18, 0.14), (0.95, 0.85, 0.6), 0.012)
for i, (hx, hy) in enumerate([(-9.5, -7), (-6.8, -8.2), (8.6, -7.6), (11.2, -6.6)]):
    prim(f'house-{i}', 'box', (hx, hy, 1.7), (2.6, 2.2, 3.4), (0.88, 0.84, 0.76), 0.018)
    prim(f'roof-{i}', 'cone', (hx, hy, 4.1), (2.1, 1.9, 1.2), (0.55, 0.25, 0.2), 0.016)

# Characters
nico = character('nico', (0.4, 0.2, 0), (0.85, 0.36, 0.26))
bro = character('bro', (1.9, -0.6, 0), (0.3, 0.5, 0.72), scale=0.96)
set_mood(nico, 'worried')
set_mood(bro, 'smile')
bro['head'].rotation_euler = (0, 0, math.radians(-24))

# --- Light + sky ---
sun = bpy.data.lights.new('sun', 'SUN')
sun.energy = 6.5
sun.angle = math.radians(7)
sun.color = (1.0, 0.83, 0.62)
sun_obj = bpy.data.objects.new('sun', sun)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (math.radians(52), 0, math.radians(38))
fill = bpy.data.lights.new('fill', 'AREA')
fill.energy = 55
fill.size = 6
fill.color = (0.75, 0.82, 1.0)
fill_obj = bpy.data.objects.new('fill', fill)
scene.collection.objects.link(fill_obj)
fill_obj.location = (-5, -6, 4)
fill_obj.rotation_euler = (math.radians(55), 0, math.radians(-30))

world = bpy.data.worlds.new('sky')
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.45, 0.65, 0.98, 1)
bg.inputs['Strength'].default_value = 0.6
scene.world = world

# --- Camera ---
cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 42
cam_data.dof.use_dof = True
cam_data.dof.focus_distance = 6.0
cam_data.dof.aperture_fstop = 2.8
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

def aim(cam_obj, loc, target):
    cam_obj.location = loc
    d = (target[0] - loc[0], target[1] - loc[1], target[2] - loc[2])
    import mathutils
    rot = mathutils.Vector(d).to_track_quat('-Z', 'Y')
    cam_obj.rotation_euler = rot.to_euler()
    return mathutils.Vector(target)

# --- Animate + render ---
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = W
scene.render.resolution_y = H
scene.render.fps = FPS
scene.render.image_settings.file_format = 'PNG'
scene.eevee.taa_render_samples = 24
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'

beats = FILM['beats']
total_frames = 0
frame_index = 0
for bi, beat in enumerate(beats):
    dur = beat['end'] - beat['start']
    frames = max(2, round(dur * FPS))
    set_mood(nico, beat.get('mood', 'neutral'))
    # Camera per beat: angles cycle wide -> medium -> close -> two-shot.
    if bi % 4 == 0:
        cam_target = aim(cam, (0.4 + 2.4, -7.2, 2.4), (0.4, 0.2, 1.7))
    elif bi % 4 == 1:
        cam_target = aim(cam, (-1.6, -4.4, 2.2), (0.4, 0.2, 1.9))
    elif bi % 4 == 2:
        cam_target = aim(cam, (0.9, -3.8, 2.15), (0.4, 0.2, 2.0))
    else:
        cam_target = aim(cam, (1.15, -3.6, 2.1), (1.1, 0.0, 1.7))
    for f in range(frames):
        t = f / frames
        # Camera push-in per beat (never hold still): ease toward the target.
        push = 1 - 0.05 * t
        cam.location = (cam.location - cam_target) * push + cam_target
        scene.frame_set(frame_index + 1)
        # Idle body motion + head turn.
        bob = math.sin((frame_index) * 0.35) * 0.012
        nico['head'].location.z = 0.4*0 + 1.95*1 + bob
        nico['head'].rotation_euler = (0, 0, math.sin(frame_index * 0.2) * 0.12)
        nico['body'].location.z = 0.95 + bob * 0.6
        bro['head'].rotation_euler = (0, 0, math.radians(-24) + math.sin(frame_index * 0.16) * 0.1)
        scene.render.filepath = os.path.join(OUT, f'f{frame_index:05d}.png')
        bpy.ops.render.render(write_still=True)
        frame_index += 1
    total_frames += frames
print(f'CREATORIZE_FILM_DONE frames={frame_index} fps={FPS}')
