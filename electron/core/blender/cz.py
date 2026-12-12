# cz.py — Creatorize Blender helper API v1 (engine: blender-toon).
# The validated vocabulary behind USS v1 / 3D Cartoon Shorts. Scripts produced
# by the director may only build scenes through these helpers, so every value
# has already passed USS validation and every feature listed in
# electron/core/uss.cjs capabilities() is real.
#
# Look recipe (proven on this machine): EEVEE toon ramps with a hard
# terminator, inverted-hull ink outlines, sun + fill + sky light, DOF, gentle
# push-in on every shot (never hold still), idle body motion, per-shot moods.
import bpy, math, mathutils, os

# --- lighting presets (USS vocabulary: golden-hour, bright-day, overcast, night) ---
LIGHTS = {
    'golden-hour': dict(sun=6.5, sun_color=(1.0, 0.83, 0.62), sun_rot=(52, 0, 38),
                        fill=55, fill_color=(0.75, 0.82, 1.0), fill_loc=(-5, -6, 4),
                        sky=(0.45, 0.65, 0.98), sky_strength=0.6),
    'bright-day': dict(sun=9.0, sun_color=(1.0, 0.97, 0.9), sun_rot=(48, 0, 30),
                       fill=70, fill_color=(0.8, 0.88, 1.0), fill_loc=(-5, -6, 4),
                       sky=(0.55, 0.72, 1.0), sky_strength=0.85),
    'overcast': dict(sun=2.5, sun_color=(0.95, 0.95, 1.0), sun_rot=(55, 0, 20),
                     fill=85, fill_color=(0.72, 0.76, 0.82), fill_loc=(-5, -6, 5),
                     sky=(0.62, 0.65, 0.72), sky_strength=0.7),
    'night': dict(sun=0.6, sun_color=(0.5, 0.6, 1.0), sun_rot=(50, 0, 40),
                  fill=14, fill_color=(0.4, 0.5, 0.85), fill_loc=(-5, -6, 4),
                  sky=(0.03, 0.05, 0.12), sky_strength=0.4),
}

# --- scene reset ---
def reset_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras,
                  bpy.data.lights, bpy.data.worlds):
        for x in list(block):
            if x.users == 0:
                block.remove(x)

# --- toon materials + ink outlines ---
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
    mat = bpy.data.materials.new('ink')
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

INK = None  # created lazily so importing cz.py is side-effect free

def prim(name, kind, loc, scale, color, ink=0.028):
    """One toon-shaded primitive with an optional inverted-hull ink shell."""
    global INK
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
    else:
        raise ValueError(f'unsupported primitive {kind!r}')
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(toon_mat(name + '-m', color))
    if ink > 0:
        if INK is None:
            INK = ink_material()
        shell = obj.copy()
        shell.data = obj.data.copy()
        shell.name = name + '-ink'
        bpy.context.collection.objects.link(shell)
        shell.parent = obj
        # matrix_world is stale until the view layer updates; without this the
        # parent inverse is wrong and the shell inherits the object's scale
        # twice (rendering as black fill instead of a contour).
        bpy.context.view_layer.update()
        shell.matrix_parent_inverse = obj.matrix_world.inverted()
        # Inverted hull: flipped-normal solidify shell, backface-culled, so only
        # the grazing band around the silhouette draws. Do not enlarge the shell
        # beyond the solidify thickness: an extra scale breaks the culling trick
        # (verified by probe) and renders the shell as dark fill.
        solid = shell.modifiers.new('Solidify', 'SOLIDIFY')
        solid.thickness = ink
        solid.offset = 1.0
        solid.use_flip_normals = True
        shell.data.materials.clear()
        shell.data.materials.append(INK)
        shell.visible_shadow = False
    return obj

# --- characters (primitive mannequin cast, USS v1 fields: shirt, skin, scale) ---
def character(char_id, shirt, skin=(0.95, 0.78, 0.6), scale=1.0):
    """Builds the mannequin at the world origin and returns its root + parts.
    The root empty carries per-shot placement and face yaw; parts stay in
    local space so per-shot placement never drifts."""
    parts = {}
    # Keep the current character material surfaces visible in EEVEE. The
    # inverted-hull shells added a dark fill on the face/camera side in actual
    # story renders (despite passing the isolated outline probe), obscuring the
    # cast. Facial features remain crisp and readable without the shell.
    parts['body'] = prim(f'{char_id}-body', 'sphere', (0, 0, 0.95), (0.52, 0.4, 0.62), shirt, 0)
    parts['neck'] = prim(f'{char_id}-neck', 'cylinder', (0, 0, 1.48), (0.18, 0.18, 0.2), shirt, 0)
    parts['leg-l'] = prim(f'{char_id}-leg-l', 'cylinder', (-0.18, 0, 0.32), (0.11, 0.62, 0.11), (0.16, 0.2, 0.32), 0)
    parts['leg-r'] = prim(f'{char_id}-leg-r', 'cylinder', (0.18, 0, 0.32), (0.11, 0.62, 0.11), (0.16, 0.2, 0.32), 0)
    parts['arm-l'] = prim(f'{char_id}-arm-l', 'cylinder', (-0.64, 0, 0.95), (0.09, 0.5, 0.09), shirt, 0)
    parts['arm-r'] = prim(f'{char_id}-arm-r', 'cylinder', (0.64, 0, 0.95), (0.09, 0.5, 0.09), shirt, 0)
    parts['head'] = prim(f'{char_id}-head', 'sphere', (0, 0, 1.95), (0.42, 0.4, 0.42), skin, 0)
    # Face sits on -y (the camera side for the default framing). Facial parts
    # may poke at most ~0.012 beyond the head surface: less than the head's ink
    # shell (0.024), so they never pierce it — piercing shells speckles at
    # grazing angles (verified by probe).
    eye_y, eye_z = -0.365, 2.02
    parts['eye-l'] = prim(f'{char_id}-eye-l', 'sphere', (-0.15, eye_y, eye_z), (0.105, 0.055, 0.12), (0.97, 0.96, 0.93), 0)
    parts['eye-r'] = prim(f'{char_id}-eye-r', 'sphere', (0.15, eye_y, eye_z), (0.105, 0.055, 0.12), (0.97, 0.96, 0.93), 0)
    parts['pupil-l'] = prim(f'{char_id}-pupil-l', 'sphere', (-0.15, eye_y - 0.06, eye_z), (0.045, 0.032, 0.06), (0.08, 0.07, 0.08), 0)
    parts['pupil-r'] = prim(f'{char_id}-pupil-r', 'sphere', (0.15, eye_y - 0.06, eye_z), (0.045, 0.032, 0.06), (0.08, 0.07, 0.08), 0)
    parts['brow-l'] = prim(f'{char_id}-brow-l', 'box', (-0.15, -0.39, eye_z + 0.15), (0.18, 0.035, 0.04), (0.25, 0.18, 0.12), 0)
    parts['brow-r'] = prim(f'{char_id}-brow-r', 'box', (0.15, -0.39, eye_z + 0.15), (0.18, 0.035, 0.04), (0.25, 0.18, 0.12), 0)
    parts['mouth'] = prim(f'{char_id}-mouth', 'box', (0, -0.405, 1.84), (0.16, 0.04, 0.035), (0.2, 0.12, 0.1), 0)
    # Remember base transforms so moods set absolute values (no accumulation).
    for p in parts.values():
        p['base_loc'] = tuple(p.location)
        p['base_rot'] = tuple(p.rotation_euler)
        p['base_scale'] = tuple(p.scale)
    root = bpy.data.objects.new(char_id + '-root', None)
    bpy.context.scene.collection.objects.link(root)
    for name, p in parts.items():
        p.parent = root
    root.scale = (scale, scale, scale)
    return {'root': root, 'parts': parts}

def _reset(part):
    part.location = part['base_loc']
    part.rotation_euler = part['base_rot']
    part.scale = part['base_scale']

def set_mood(actor, mood):
    """Brow tilt + mouth shape carry the emotion. USS moods:
    neutral, smile, worried, shocked."""
    bl, br, mo = actor['parts']['brow-l'], actor['parts']['brow-r'], actor['parts']['mouth']
    for p in (bl, br, mo):
        _reset(p)
    if mood == 'worried':
        bl.rotation_euler = (0, 0, math.radians(-14)); br.rotation_euler = (0, 0, math.radians(14))
        mo.scale = (0.1, 0.04, 0.022); mo.rotation_euler = (math.radians(6), 0, 0)
    elif mood == 'smile':
        bl.rotation_euler = (0, 0, math.radians(6)); br.rotation_euler = (0, 0, math.radians(-6))
        mo.scale = (0.16, 0.04, 0.03); mo.rotation_euler = (math.radians(-14), 0, 0)
    elif mood == 'shocked':
        # Keep the brow lift small so brows stay inside the head's ink shell.
        bl.location = (bl['base_loc'][0], bl['base_loc'][1], bl['base_loc'][2] + 0.015)
        br.location = (br['base_loc'][0], br['base_loc'][1], br['base_loc'][2] + 0.015)
        mo.scale = (0.09, 0.04, 0.05)
    else:  # neutral
        bl.rotation_euler = (0, 0, math.radians(-4)); br.rotation_euler = (0, 0, math.radians(4))
        mo.scale = (0.13, 0.04, 0.024)

def place_actor(actor, at=(0, 0, 0), face=0.0):
    """World placement + face yaw for this shot. at is the feet position."""
    actor['root'].location = at
    actor['shot_at'] = tuple(at)
    actor['root'].rotation_euler = (0, 0, math.radians(face))

def head_world_z(actor):
    """Head height in world space, for camera framing."""
    return actor['root'].location.z + 1.95 * actor['root'].scale.z

# --- environments (USS kinds: park, street, room, empty) ---
def _ground():
    prim('env-ground', 'plane', (0, 0, 0), (30, 30, 1), (0.42, 0.58, 0.3), 0)

def env_park():
    _ground()
    prim('env-path', 'box', (0, -2.2, 0.012), (7.5, 1.7, 0.02), (0.82, 0.76, 0.62), 0)
    for i, (tx, ty) in enumerate([(-5.2, -1.5), (5.6, -2.2), (-4.2, 3.4), (6.2, 2.8)]):
        prim(f'env-trunk-{i}', 'cylinder', (tx, ty, 0.85), (0.16, 0.16, 0.85), (0.4, 0.28, 0.18), 0.014)
        prim(f'env-leaf-{i}', 'sphere', (tx, ty, 2.1), (1.15, 1.15, 1.0), (0.32, 0.55, 0.24), 0.02)
        prim(f'env-leafb-{i}', 'sphere', (tx + 0.5, ty + 0.3, 1.6), (0.75, 0.75, 0.65), (0.28, 0.5, 0.22), 0.016)
    prim('env-bench-seat', 'box', (2.2, -2.2, 0.42), (1.5, 0.5, 0.08), (0.72, 0.55, 0.38), 0.014)
    prim('env-bench-back', 'box', (2.2, -2.42, 0.75), (1.5, 0.08, 0.55), (0.72, 0.55, 0.38), 0.014)
    prim('env-lamp', 'cylinder', (-2.6, -2.6, 1.5), (0.06, 0.06, 1.5), (0.2, 0.22, 0.25), 0.012)
    prim('env-lamp-head', 'sphere', (-2.6, -2.6, 2.35), (0.18, 0.18, 0.14), (0.95, 0.85, 0.6), 0.012)
    for i, (hx, hy) in enumerate([(-9.5, -7), (-6.8, -8.2), (8.6, -7.6), (11.2, -6.6)]):
        prim(f'env-house-{i}', 'box', (hx, hy, 1.7), (2.6, 2.2, 3.4), (0.88, 0.84, 0.76), 0.018)
        prim(f'env-roof-{i}', 'cone', (hx, hy, 4.1), (2.1, 1.9, 1.2), (0.55, 0.25, 0.2), 0.016)

def env_street():
    prim('env-road', 'box', (0, 0, 0.01), (30, 6, 0.02), (0.3, 0.31, 0.34), 0)
    prim('env-sidewalk', 'box', (0, -4.2, 0.02), (30, 2.4, 0.04), (0.75, 0.73, 0.68), 0)
    for i, (bx, bw) in enumerate([(-8, 3.2), (-2.5, 4.0), (3.5, 3.4), (9.5, 4.2)]):
        prim(f'env-building-{i}', 'box', (bx, 3.5, 2.6), (bw, 4, 5.2), (0.82, 0.78, 0.72), 0.02)
    for i, lx in enumerate([-6, 0, 6]):
        prim(f'env-lamp-{i}', 'cylinder', (lx, -3.6, 1.6), (0.07, 0.07, 1.6), (0.2, 0.22, 0.25), 0.012)
        prim(f'env-lamph-{i}', 'sphere', (lx, -3.6, 3.2), (0.2, 0.2, 0.14), (0.95, 0.9, 0.65), 0.012)

def env_room():
    prim('env-floor', 'plane', (0, 0, 0), (12, 12, 1), (0.78, 0.68, 0.55), 0)
    prim('env-rug', 'box', (0, -0.5, 0.012), (5, 3.4, 0.02), (0.62, 0.32, 0.28), 0)
    prim('env-wall-back', 'box', (0, 4.5, 2.5), (12, 0.2, 5), (0.85, 0.82, 0.75), 0.016)
    prim('env-wall-left', 'box', (-6, 0, 2.5), (0.2, 12, 5), (0.8, 0.77, 0.7), 0.016)
    prim('env-window', 'plane', (0, 4.38, 2.6), (2.6, 1.8, 1), (0.75, 0.88, 1.0), 0)
    prim('env-table', 'box', (2.2, 1.5, 0.45), (1.8, 1.0, 0.9), (0.6, 0.42, 0.28), 0.014)
    prim('env-cup', 'cylinder', (2.0, 1.4, 1.0), (0.09, 0.09, 0.18), (0.9, 0.35, 0.3), 0.012)

ENV_BUILDERS = {'park': env_park, 'street': env_street, 'room': env_room, 'empty': _ground}

def _image_backdrop(image_path):
    if not image_path or not os.path.isfile(image_path):
        return
    image = bpy.data.images.load(image_path, check_existing=True)
    mat = bpy.data.materials.new('env-backdrop-image')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emission = nt.nodes.new('ShaderNodeEmission')
    texture = nt.nodes.new('ShaderNodeTexImage')
    texture.image = image
    nt.links.new(texture.outputs['Color'], emission.inputs['Color'])
    nt.links.new(emission.outputs[0], out.inputs['Surface'])
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 12.0, 17.0))
    plane = bpy.context.object
    plane.name = 'env-backdrop-image'
    plane.scale = (19.0, 34.0, 1)
    plane.rotation_euler = (math.radians(90), 0, 0)
    plane.data.materials.append(mat)
    plane.visible_shadow = False

def build_environment(kind, backdrop_path=None):
    """Swaps the dressed set. Called per shot when the environment changes,
    which in a continuous cut only ever happens at a cut."""
    for obj in list(bpy.data.objects):
        if obj.name.startswith('env-'):
            bpy.data.objects.remove(obj, do_unlink=True)
    ENV_BUILDERS[kind]()
    _image_backdrop(backdrop_path)

# --- lighting ---
def apply_lighting(preset):
    spec = LIGHTS[preset]
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = spec['sun']
    sun.angle = math.radians(7)
    sun.color = spec['sun_color']
    sun_obj = bpy.data.objects.new('sun', sun)
    bpy.context.scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = tuple(math.radians(a) for a in spec['sun_rot'])
    fill = bpy.data.lights.new('fill', 'AREA')
    fill.energy = spec['fill']
    fill.size = 6
    fill.color = spec['fill_color']
    fill_obj = bpy.data.objects.new('fill', fill)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.location = spec['fill_loc']
    fill_obj.rotation_euler = (math.radians(55), 0, math.radians(-30))
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*spec['sky'], 1)
    bg.inputs['Strength'].default_value = spec['sky_strength']
    bpy.context.scene.world = world

# --- camera framing (USS presets computed from the actual cast) ---
def make_camera(lens=42, dof=True, focus=6.0, fstop=2.8):
    data = bpy.data.cameras.new('cam')
    data.lens = lens
    data.dof.use_dof = dof
    data.dof.focus_distance = focus
    data.dof.aperture_fstop = fstop
    cam = bpy.data.objects.new('cam', data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    return cam

def _aim(cam, loc, target):
    cam.location = loc
    d = mathutils.Vector((target[0] - loc[0], target[1] - loc[1], target[2] - loc[2]))
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return mathutils.Vector(target)

def frame_shot(cam, preset, actors):
    """Aims the camera for this shot. Presets frame the actors who are
    actually present, so the same preset works anywhere in the world.
    Empty shots (documentary streets, corridors) frame the world center.
    Returns the push target vector used by the per-frame push-in."""
    if not actors:
        actors = []
    if not actors:
        fallback = {'wide': ((0, -8.6, 2.6), (0, 0, 1.4)),
                    'medium': ((0, -5.8, 2.3), (0, 0, 1.5)),
                    'close': ((0, -4.8, 2.2), (0, 0, 1.55)),
                    'two-shot': ((0, -7.2, 2.4), (0, 0, 1.4))}[preset]
        return _aim(cam, fallback[0], fallback[1])
    xs = [a['root'].location.x for a in actors]
    zs = [head_world_z(a) for a in actors]
    cx = sum(xs) / len(xs)
    cz = sum(zs) / len(zs)
    sep = (max(xs) - min(xs)) if len(xs) > 1 else 0.0
    # Portrait 9:16 needs more distance than landscape at the same lens.
    if preset == 'wide':
        target = _aim(cam, (cx + 2.4, -8.6, 2.6), (cx, 0, cz - 0.35))
    elif preset == 'medium':
        target = _aim(cam, (cx - 2.0, -5.8, 2.3), (cx, 0, cz - 0.25))
    elif preset == 'close':
        target = _aim(cam, (cx + 0.5, -4.8, 2.2), (cx, 0, cz - 0.15))
    elif preset == 'two-shot':
        dist = max(4.8, sep * 1.6 + 3.2)
        target = _aim(cam, (cx + 0.75, -dist, 2.2), (cx, 0, cz - 0.45))
    else:
        raise ValueError(f'unsupported camera preset {preset!r}')
    return target

# --- per-frame life (never hold still) ---
def animate_frame(actors, t, frame_index, cam_home, push_target, cam, push=0.05, actions=None):
    """Deterministic shot-local acting and an eased camera push."""
    eased = t * t * (3.0 - 2.0 * t)
    cam.location = cam_home + (push_target - cam_home) * (push * eased)
    for actor in actors:
        cue = (actions or {}).get(actor['root'].name.replace('-root', ''), 'idle')
        if isinstance(cue, dict):
            action = cue.get('action', 'idle')
            frame_index = max(0, frame_index - int(cue.get('start_frame', 0)))
        else:
            action = cue
        parts = actor['parts']
        for name in ('body', 'neck', 'leg-l', 'leg-r', 'arm-l', 'arm-r', 'head'):
            _reset(parts[name])
        if action == 'talk':
            _reset(parts['mouth'])
        if action == 'blink':
            for name in ('eye-l', 'eye-r', 'pupil-l', 'pupil-r'):
                _reset(parts[name])
        root = actor['root']
        bob = math.sin(frame_index * 0.35) * (0.016 if action == 'talk' else 0.012)
        if action == 'walk':
            phase = frame_index * (2.0 * math.pi / 5.5)
            stride = math.sin(phase)
            bob = abs(math.sin(phase)) * 0.07
            parts['leg-l'].rotation_euler[1] = stride * 0.55
            parts['leg-r'].rotation_euler[1] = -stride * 0.55
            parts['arm-l'].rotation_euler[1] = -stride * 0.42
            parts['arm-r'].rotation_euler[1] = stride * 0.42
            root.location.x = actor.get('shot_at', tuple(root.location))[0] + math.sin(phase * 0.5) * 0.035
        elif action == 'sit_down':
            # Three-frame hip settle, five-frame knee follow, contact bounce
            # at frame 11, matching the timing measurements in the tutorial.
            hip = min(1.0, max(0.0, frame_index / 3.0))
            knee = min(1.0, max(0.0, frame_index / 5.0))
            bounce = math.exp(-((frame_index - 11.0) / 1.8) ** 2) * 0.055
            parts['body'].location.z -= 0.22 * hip - bounce
            parts['head'].location.z -= 0.19 * hip - bounce * 0.65
            parts['neck'].location.z -= 0.19 * hip - bounce * 0.6
            parts['leg-l'].location.x -= 0.12 * knee
            parts['leg-r'].location.x += 0.12 * knee
            parts['leg-l'].rotation_euler[1] = -0.32 * knee
            parts['leg-r'].rotation_euler[1] = 0.32 * knee
            parts['arm-l'].rotation_euler[1] = -0.24 * hip
            parts['arm-r'].rotation_euler[1] = 0.24 * hip
        elif action == 'jolt':
            impulse = math.exp(-((frame_index - 2.0) / 1.1) ** 2)
            parts['head'].rotation_euler[0] = 0.44 * impulse
            parts['head'].location.z += 0.28 * impulse
            parts['neck'].location.z += 0.16 * impulse
            parts['body'].location.z += 0.08 * impulse
            parts['arm-l'].rotation_euler[1] = -0.7 * impulse
            parts['arm-r'].rotation_euler[1] = 0.7 * impulse
        head = parts['head']
        head.location.z = head['base_loc'][2] + bob if action not in ('sit_down', 'jolt') else head.location.z
        if action not in ('sit_down', 'jolt'):
            parts['neck'].location.z = parts['neck']['base_loc'][2] + bob * 0.75
        if action not in ('sit_down', 'jolt'):
            head.rotation_euler = (0, 0, math.sin(frame_index * 0.2) * 0.12)
            parts['body'].location.z = parts['body']['base_loc'][2] + bob * 0.6
        if action == 'talk':
            mouth = parts['mouth']
            open_amt = abs(math.sin(frame_index * 0.9))
            mouth.scale = (0.14, 0.04, 0.03 + 0.05 * open_amt)
        elif action == 'blink' and frame_index in (2, 3):
            for name in ('eye-l', 'eye-r', 'pupil-l', 'pupil-r'):
                parts[name].scale.z = 0.012

# --- render settings ---
def configure_render(width, height, fps, samples=24):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.fps = fps
    scene.render.image_settings.file_format = 'PNG'
    scene.eevee.taa_render_samples = samples
    # Blender 5's default AgX desaturates the whole film; keep the toon colors.
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
