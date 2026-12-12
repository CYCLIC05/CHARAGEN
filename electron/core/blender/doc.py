# doc.py — 3D Documentary look module (v1).
# Style facts from the reference study (docs/CREATORIZE-REFERENCE-STUDY.md):
# black / white / grey plus ONE saturated red; hard single key lights; deep
# blacks and haze; a grey matte cast; posed static characters in dioramas
# ("poses make or break it"); deliberate slow camera moves; restrained faces.
#
# The documentary cast has NO ink shells: matte grey mannequins, which also
# avoids the inverted-hull piercing artifacts studied while building the toon
# look. Poses are absolute per-part transforms applied on top of the part's
# base transform, so a pose is a named, reusable, per-shot choice exactly like
# the reference's pose tokens (stand_neutral, lean_on_desk, ...).
import bpy, math, mathutils

import cz  # reuse reset_scene, configure_render, camera helpers, env clearing

# --- palette (greys + the one red) ---
INK_BLACK = (0.035, 0.033, 0.038)
GREY_DARK = (0.13, 0.13, 0.14)
GREY_MID = (0.42, 0.42, 0.44)
GREY_LIGHT = (0.72, 0.72, 0.73)
GREY_CAST = (0.58, 0.58, 0.60)   # the cast's matte grey skin/clothing tone
RED = (0.72, 0.07, 0.05)         # the single saturated accent

# --- matte materials ---
def doc_mat(name, color, rough=0.9):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    # Blender 5.2: metallic input name varies; set if present.
    if 'Metallic' in bsdf.inputs:
        bsdf.inputs['Metallic'].default_value = 0.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def glow_mat(name, color, strength=8.0):
    """Emissive material for screens, lamps and lit map marks."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return mat

def doc_prim(name, kind, loc, scale, color, rough=0.9):
    """One matte primitive (no ink shell). Mirrors cz.prim's interface."""
    if kind == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=28, ring_count=18, location=loc)
    elif kind == 'box':
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    elif kind == 'cylinder':
        bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=1, vertices=24, location=loc)
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(radius1=1, depth=1, vertices=20, location=loc)
    elif kind == 'plane':
        bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    else:
        raise ValueError(f'unsupported primitive {kind!r}')
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(doc_mat(name + '-m', color, rough))
    return obj

# --- the grey cast ---
def doc_character(char_id, tone=GREY_CAST, scale=1.0):
    """Matte grey mannequin, same part layout as the toon character so camera
    framing helpers work unchanged. Facial marks are darker grey, subtle."""
    def p(name, kind, loc, scale, color):
        return doc_prim(f'{char_id}-{name}', kind, loc, scale, color)
    parts = {}
    parts['body'] = p('body', 'sphere', (0, 0, 0.95), (0.5, 0.38, 0.6), tone)
    # Limbs are cylinders along their LENGTH axis (z): scale = (radius, radius, length).
    parts['leg-l'] = p('leg-l', 'cylinder', (-0.17, 0, 0.3), (0.1, 0.1, 0.6), GREY_DARK)
    parts['leg-r'] = p('leg-r', 'cylinder', (0.17, 0, 0.3), (0.1, 0.1, 0.6), GREY_DARK)
    parts['arm-l'] = p('arm-l', 'cylinder', (-0.6, 0, 0.92), (0.085, 0.085, 0.5), tone)
    parts['arm-r'] = p('arm-r', 'cylinder', (0.6, 0, 0.92), (0.085, 0.085, 0.5), tone)
    parts['head'] = p('head', 'sphere', (0, 0, 1.92), (0.4, 0.38, 0.42), tone)
    eye_y, eye_z = -0.29, 1.98
    parts['eye-l'] = p('eye-l', 'sphere', (-0.14, eye_y, eye_z), (0.075, 0.04, 0.09), GREY_DARK)
    parts['eye-r'] = p('eye-r', 'sphere', (0.14, eye_y, eye_z), (0.075, 0.04, 0.09), GREY_DARK)
    parts['mouth'] = p('mouth', 'box', (0, -0.34, 1.78), (0.12, 0.03, 0.02), GREY_DARK)
    for part in parts.values():
        part['base_loc'] = tuple(part.location)
        part['base_rot'] = tuple(part.rotation_euler)
        part['base_scale'] = tuple(part.scale)
    root = bpy.data.objects.new(char_id + '-root', None)
    bpy.context.scene.collection.objects.link(root)
    for part in parts.values():
        part.parent = root
    root.scale = (scale, scale, scale)
    return {'root': root, 'parts': parts}

def _apply(part, spec):
    """Apply one pose entry: optional loc offset, rot degrees, scale factors."""
    loc, rot, scl = spec
    part.location = tuple(part['base_loc'][k] + (loc[k] if loc else 0) for k in range(3))
    part.rotation_euler = tuple(
        part['base_rot'][k] + (math.radians(rot[k]) if rot else 0) for k in range(3))
    part.scale = tuple(part['base_scale'][k] * (scl[k] if scl else 1) for k in range(3))

# --- the pose library (pose tokens; one pose per character per shot) ---
# Limb poses are SKELETON TARGETS, not euler guesses: each limb is aimed from
# an explicit root point (shoulder/hip) to an explicit free end (hand/knee)
# with a track quaternion, so poses are always connected and readable. The
# character's face is at local -y ("forward"). Non-limb parts (body, head)
# use [loc offset, rot degrees, scale multiplier] entries. Every pose is
# verified on a pose-sheet render (scripts/doc-pose-sheet.cjs).
import mathutils

ARM_ROOT_Z = 1.15   # standing shoulder height (top of the arm cylinder)
LEG_ROOT_Z = 0.58   # standing hip height (top of the leg cylinder)

def _P(sx, sy, sz, hx, hy, hz):
    return {'root': (sx, sy, sz), 'end': (hx, hy, hz)}

POSES = {
    'stand_neutral': {},
    'weight_on_one_leg': {
        'body': ([0, 0, -0.02], [0, 4, 0], None),
        'leg-l': _P(-0.17, 0, LEG_ROOT_Z, -0.28, -0.04, 0.0),
        'leg-r': _P(0.17, 0, LEG_ROOT_Z, 0.1, -0.08, 0.02),
        'head': ([0, 0, 0], [0, 3, 0], None),
    },
    'arms_folded': {
        'arm-l': _P(-0.55, 0.02, ARM_ROOT_Z, 0.1, -0.5, 0.95),
        'arm-r': _P(0.55, 0.02, ARM_ROOT_Z, -0.1, -0.5, 0.95),
        'head': ([0, 0, 0], [3, 0, 0], None),
    },
    'lean_on_desk': {
        'body': ([0, 0, -0.02], [9, 0, 0], None),
        'arm-l': _P(-0.55, 0.0, ARM_ROOT_Z, -0.35, -0.6, 0.74),
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.35, -0.6, 0.74),
        'head': ([0, 0, 0], [7, 0, 0], None),
    },
    'sit_upright': {
        'body': ([0, 0, -0.06], [0, 0, 0], None),
        'leg-l': _P(-0.17, 0, 0.45, -0.17, -0.6, 0.42),
        'leg-r': _P(0.17, 0, 0.45, 0.17, -0.6, 0.42),
        'arm-l': _P(-0.55, -0.05, 0.97, -0.62, -0.1, 0.55),
        'arm-r': _P(0.55, -0.05, 0.97, 0.62, -0.1, 0.55),
    },
    'sit_forearms_on_desk': {
        'body': ([0, 0, -0.06], [5, 0, 0], None),
        'leg-l': _P(-0.17, 0, 0.45, -0.17, -0.6, 0.42),
        'leg-r': _P(0.17, 0, 0.45, 0.17, -0.6, 0.42),
        'arm-l': _P(-0.55, -0.05, 0.97, -0.35, -0.62, 0.73),
        'arm-r': _P(0.55, -0.05, 0.97, 0.35, -0.62, 0.73),
        'head': ([0, 0, 0], [5, 0, 0], None),
    },
    'hold_paper': {
        'arm-l': _P(-0.55, 0.0, ARM_ROOT_Z, -0.14, -0.56, 1.05),
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.14, -0.56, 1.05),
        'head': ([0, 0, 0], [14, 0, 0], None),
    },
    'point': {
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.55, -0.78, 1.05),
        'arm-l': _P(-0.55, 0.0, ARM_ROOT_Z, -0.63, -0.08, 0.72),
        'head': ([0, 0, 0], [6, 0, 0], None),
    },
    'talk_open_hands': {
        'arm-l': _P(-0.55, 0.0, ARM_ROOT_Z, -0.75, -0.42, 1.02),
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.75, -0.42, 1.02),
        'head': ([0, 0, 0], [0, 0, -3], None),
    },
    'hold_low': {
        'arm-l': _P(-0.55, 0.0, ARM_ROOT_Z, -0.42, -0.45, 0.8),
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.42, -0.45, 0.8),
        'head': ([0, 0, 0], [12, 0, 0], None),
    },
    'whisper': {
        'head': ([0, 0, 0], [4, 0, 14], None),
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.28, -0.35, 1.5),
        'body': ([0, -0.02, 0], [0, -5, 0], None),
    },
    'hand_over_mouth': {
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.18, -0.34, 1.52),
        'head': ([0, 0, 0], [9, 0, -4], None),
    },
    'listen': {
        'head': ([0, 0, 0], [3, 0, -6], None),
        'arm-l': _P(-0.55, 0.0, ARM_ROOT_Z, -0.63, -0.1, 0.7),
        'arm-r': _P(0.55, 0.0, ARM_ROOT_Z, 0.3, -0.28, 1.32),
    },
}

LIMB_RADIUS = {'arm-l': 0.085, 'arm-r': 0.085, 'leg-l': 0.1, 'leg-r': 0.1}

def _aim_limb(part, root_at, end_at):
    """Stretch the limb cylinder from its root joint (its +z end) to the free
    end (its -z end): center at the midpoint, +z axis aimed back at the root,
    length = the joint distance."""
    key = next((k for k in LIMB_RADIUS if part.name.endswith(k)), None)
    rad = LIMB_RADIUS.get(key, 0.1)
    root = mathutils.Vector(root_at)
    end = mathutils.Vector(end_at)
    d = end - root
    part.location = tuple((root + end) / 2)
    part.scale = (rad, rad, max(0.15, d.length))
    if d.length < 1e-6:
        part.rotation_euler = (0, 0, 0)
    else:
        part.rotation_euler = (-d).to_track_quat('Z', 'Y').to_euler()

def set_pose(actor, pose):
    parts = actor['parts']
    for part in ('body', 'leg-l', 'leg-r', 'arm-l', 'arm-r', 'head'):
        p = parts[part]
        p.location = p['base_loc']
        p.rotation_euler = p['base_rot']
        p.scale = p['base_scale']
    for part, spec in POSES.get(pose, {}).items():
        if part not in parts:
            continue
        if isinstance(spec, dict) and 'root' in spec:
            _aim_limb(parts[part], spec['root'], spec['end'])
        else:
            _apply(parts[part], spec)
    # Snapshot the posed transforms so per-frame life animates around the
    # pose instead of resetting it.
    for part, p in parts.items():
        p['pose_loc'] = tuple(p.location)
        p['pose_rot'] = tuple(p.rotation_euler)

def place_actor(actor, at=(0, 0, 0), face=0.0):
    cz.place_actor(actor, at=at, face=face)

def head_world_z(actor):
    return cz.head_world_z(actor)

# --- documentary lighting: ONE hard key, deep blacks, optional red ---
def _aim_obj(obj, loc, target):
    """Place and aim an object's -Z axis at a target (same math as cameras)."""
    obj.location = loc
    d = mathutils.Vector((target[0] - loc[0], target[1] - loc[1], target[2] - loc[2]))
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

def apply_lighting(preset, origin=(0, 0, 0)):
    """Presets receive the shot's subject origin so the single key always
    rakes across the cast. The world is near-black in every preset."""
    world = bpy.data.worlds.new('doc-world')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.012, 0.012, 0.014, 1)
    bg.inputs['Strength'].default_value = 1.0
    bpy.context.scene.world = world

    # HARD light is the reference's signature and it is also cheap: small
    # shadow sources give sharp shadows and almost no EEVEE speckle.
    def spot(name, energy, loc, target, color=(1, 1, 1), angle=6, size=0.25, blend=0.25):
        data = bpy.data.lights.new(name, 'SPOT')
        data.energy = energy
        data.spot_size = math.radians(angle * 4)
        data.spot_blend = blend
        data.shadow_soft_size = size
        data.color = color
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        _aim_obj(obj, loc, target)
        return obj

    # Remove the previous shot's lamps: they accumulate otherwise, and an
    # office key leaking into a corridor shot flattens its blacks.
    for stale in list(bpy.data.objects):
        if stale.type == 'LIGHT' and stale.name.startswith(('key', 'fill', 'bounce', 'lamp-glow')):
            bpy.data.objects.remove(stale, do_unlink=True)

    sx, sy, sz = origin
    # Aim at the chest, not the head: heads blow out, torsos stay readable.
    tx, ty, tz = sx, sy, max(0.9, sz - 0.55)
    if preset == 'single-key':        # hard raking key from upper left
        spot('key', 3600, (sx - 3.4, sy - 4.2, sz + 3.6), (tx, ty, tz), angle=7)
    elif preset == 'lamp':            # warm/red desk-lamp key
        spot('key', 1400, (sx - 1.6, sy - 1.4, sz + 1.9), (tx, ty, tz),
             color=(1.0, 0.55, 0.34), angle=10, size=0.5, blend=0.4)
        lamp = bpy.data.lights.new('lamp-glow', 'POINT')
        lamp.energy = 28
        lamp.color = (1.0, 0.45, 0.25)
        lamp.shadow_soft_size = 0.12
        obj = bpy.data.objects.new('lamp-glow', lamp)
        bpy.context.scene.collection.objects.link(obj)
        obj.location = (sx - 1.6, sy - 1.4, sz + 1.9)
    elif preset == 'screen':          # RED RIM from behind-right: the cast
        # stays grey, red only kisses their edges (the reference's rule that
        # red is an accent, not a skin tint).
        spot('key', 1400, (sx + 2.8, sy + 2.8, sz + 1.6), (tx, ty, tz),
             color=(1.0, 0.14, 0.08), angle=9, size=0.3, blend=0.55)
        # a weak neutral bounce so silhouettes read against the blacks
        spot('bounce', 260, (sx - 2.6, sy - 3.6, sz + 2.4), (tx, ty, tz),
             color=(0.8, 0.8, 0.85), angle=12, size=0.5, blend=0.7)
    elif preset == 'window':          # hard sun through a window
        sun = bpy.data.lights.new('key', 'SUN')
        sun.energy = 5.5
        sun.angle = math.radians(2)
        sun.color = (1.0, 0.96, 0.9)
        obj = bpy.data.objects.new('key', sun)
        bpy.context.scene.collection.objects.link(obj)
        obj.rotation_euler = (math.radians(58), 0, math.radians(52))
    elif preset == 'overhead':        # a tight pool centered on the cast
        # Lamps sit just under 3.0 so a corridor's 3.4 ceiling never blocks
        # them. The cone is narrow and STEEP so the pool's center lands on
        # the subject (a shallow aim throws the pool past them, leaving a
        # silhouette) and walls stay black instead of catching splash.
        spot('key', 380, (sx, sy - 0.8, 3.0), (sx, sy, 0.9),
             angle=8, size=0.12, blend=0.3)
        spot('fill', 250, (sx, sy + 2.5, 3.0), (sx, sy + 4.0, 0.5),
             angle=8, size=0.2, blend=0.4)
    else:
        raise ValueError(f'unsupported documentary lighting preset {preset!r}')

# --- dioramas (each rebuilt per shot; env- prefix for clean swaps) ---
def _add_light_obj(name, kind, loc, energy, color, size=0.3):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    data.shadow_soft_size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    return obj

def _diorama_office():
    doc_prim('env-floor', 'plane', (0, 0, 0), (14, 14, 1), GREY_DARK, 0.95)
    doc_prim('env-wall', 'box', (0, 4.6, 2.4), (14, 0.3, 4.8), (0.2, 0.2, 0.21), 0.95)
    # desk
    doc_prim('env-desk-top', 'box', (0, 0.6, 0.72), (3.4, 1.2, 0.07), (0.16, 0.15, 0.16), 0.8)
    for lx in (-1.5, 1.5):
        doc_prim(f'env-desk-leg-{lx}', 'box', (lx, 0.6, 0.36), (0.08, 1.0, 0.72), GREY_DARK)
    # red desk lamp (the accent)
    doc_prim('env-lamp-base', 'cylinder', (-1.2, 0.4, 0.79), (0.09, 0.09, 0.02), GREY_DARK)
    doc_prim('env-lamp-arm', 'cylinder', (-1.05, 0.32, 1.05), (0.02, 0.02, 0.34), GREY_DARK)
    doc_prim('env-lamp-head', 'cone', (-0.95, 0.28, 1.2), (0.11, 0.11, 0.14), (0.5, 0.1, 0.08), 0.6)
    doc_prim('env-lamp-bulb', 'sphere', (-0.95, 0.28, 1.12), (0.05, 0.05, 0.04), RED, 0.4)
    _add_light_obj('env-lamp-light', 'POINT', (-0.95, 0.28, 1.1), 22, (1.0, 0.42, 0.22), 0.1)
    # papers on desk
    for i, (px, py, rotz) in enumerate([(0.3, 0.45, 8), (0.7, 0.7, -14), (-0.3, 0.75, 3)]):
        doc_prim(f'env-paper-{i}', 'box', (px, py, 0.765), (0.42, 0.3, 0.006),
                 (0.78, 0.77, 0.75), 0.85)
        # match the parts rotation API: plain euler assignment
    # filing cabinet
    doc_prim('env-cabinet', 'box', (2.6, 3.4, 0.65), (0.9, 0.6, 1.3), (0.24, 0.24, 0.25), 0.85)
    # chairs, pushed to the sides so they never block the shot
    for cx in (-2.4, 2.4):
        doc_prim(f'env-chair-seat-{cx}', 'box', (cx, -1.4, 0.45), (0.5, 0.5, 0.06), (0.18, 0.18, 0.19))
        doc_prim(f'env-chair-back-{cx}', 'box', (cx, -1.64, 0.75), (0.5, 0.06, 0.55), (0.18, 0.18, 0.19))

def _diorama_corridor():
    doc_prim('env-floor', 'box', (0, 0, 0.01), (4.4, 18, 0.02), (0.34, 0.34, 0.35), 0.9)
    # walls read at ~0.3 albedo so the single overhead pool can model them
    doc_prim('env-wall-l', 'box', (-2.2, 0, 1.7), (0.3, 18, 3.4), (0.31, 0.31, 0.32), 0.95)
    doc_prim('env-wall-r', 'box', (2.2, 0, 1.7), (0.3, 18, 3.4), (0.31, 0.31, 0.32), 0.95)
    doc_prim('env-ceiling', 'box', (0, 0, 3.4), (4.4, 18, 0.2), (0.1, 0.1, 0.11), 0.95)
    for i, z in enumerate((-4, 0, 4)):
        doc_prim(f'env-door-{i}', 'box', (0, z + 4, 1.0), (1.1, 0.08, 2.0), (0.36, 0.35, 0.36), 0.9)
    for i, z in enumerate((-6, -2, 2, 6)):
        doc_prim(f'env-tube-{i}', 'cylinder', (0, z, 3.28), (0.05, 0.5, 0.05), (0.85, 0.83, 0.8))
        mat = glow_mat(f'env-tube-glow-{i}', (0.85, 0.82, 0.72), 6)
        bpy.data.objects[f'env-tube-{i}'].data.materials.clear()
        bpy.data.objects[f'env-tube-{i}'].data.materials.append(mat)
        # the tubes are real fixtures: each carries a small light so the
        # corridor recedes with pools even where the key doesn't reach
        _add_light_obj(f'env-tube-light-{i}', 'POINT', (0, z, 3.1), 35,
                       (0.9, 0.86, 0.75), 0.15)

def _diorama_room():
    doc_prim('env-floor', 'plane', (0, 0, 0), (12, 12, 1), (0.24, 0.23, 0.24), 0.95)
    doc_prim('env-wall-back', 'box', (0, 4.5, 2.5), (12, 0.2, 5), (0.26, 0.26, 0.27), 0.95)
    doc_prim('env-wall-left', 'box', (-6, 0, 2.5), (0.2, 12, 5), (0.24, 0.24, 0.25), 0.95)
    doc_prim('env-window', 'plane', (0, 4.38, 2.4), (2.4, 1.7, 1), (0.8, 0.78, 0.72))
    mat = glow_mat('env-window-glow', (0.8, 0.78, 0.72), 5)
    bpy.data.objects['env-window'].data.materials.clear()
    bpy.data.objects['env-window'].data.materials.append(mat)
    doc_prim('env-table', 'box', (1.8, 1.2, 0.45), (1.7, 0.9, 0.06), (0.3, 0.26, 0.22), 0.85)
    for lx in (1.1, 2.5):
        doc_prim(f'env-table-leg-{lx}', 'box', (lx, 1.2, 0.21), (0.07, 0.7, 0.42), GREY_DARK)
    doc_prim('env-cup', 'cylinder', (1.5, 1.1, 0.56), (0.08, 0.08, 0.16), (0.6, 0.09, 0.07), 0.6)

def _diorama_map():
    """The map beat: a lit wall map with the one red mark."""
    doc_prim('env-floor', 'plane', (0, 0, 0), (14, 14, 1), GREY_DARK, 0.95)
    doc_prim('env-wall', 'box', (0, 4.6, 2.4), (14, 0.3, 4.8), (0.2, 0.2, 0.21), 0.95)
    doc_prim('env-map', 'box', (0, 4.4, 2.3), (3.6, 0.06, 2.4), (0.75, 0.74, 0.72), 0.85)
    # red route drawn on the map (a thin emissive bar — the accent)
    doc_prim('env-map-route', 'box', (-0.4, 4.36, 2.3), (1.9, 0.02, 0.05), RED)
    mat = glow_mat('env-map-route-glow', RED, 4)
    bpy.data.objects['env-map-route'].data.materials.clear()
    bpy.data.objects['env-map-route'].data.materials.append(mat)
    doc_prim('env-map-dot', 'sphere', (0.9, 4.34, 2.55), (0.05, 0.05, 0.05), RED)
    bpy.data.objects['env-map-dot'].data.materials.clear()
    bpy.data.objects['env-map-dot'].data.materials.append(glow_mat('env-map-dot-glow', RED, 4))
    doc_prim('env-lectern', 'box', (0, 2.6, 0.9), (1.1, 0.6, 1.8), (0.26, 0.25, 0.26), 0.85)

def _diorama_street():
    doc_prim('env-road', 'box', (0, 0, 0.01), (24, 7, 0.02), (0.16, 0.16, 0.17), 0.95)
    doc_prim('env-sidewalk', 'box', (0, -4.4, 0.02), (24, 2.2, 0.04), (0.34, 0.34, 0.35), 0.9)
    for i, (bx, bw) in enumerate([(-7, 3.4), (-1.5, 4.2), (4.5, 3.6)]):
        doc_prim(f'env-building-{i}', 'box', (bx, 4.5, 3.0), (bw, 3.5, 6.0), (0.14, 0.14, 0.15), 0.95)
        # one red lit window per building — the accent at night. A thin box
        # protruding from the facade (a raw plane lies flat in XY), emissive
        # so it reads RED instead of blowing to white under the key.
        doc_prim(f'env-bwin-{i}', 'box', (bx + bw * 0.15, 2.72, 2.6), (0.5, 0.04, 0.7), RED)
        bpy.data.objects[f'env-bwin-{i}'].data.materials.clear()
        bpy.data.objects[f'env-bwin-{i}'].data.materials.append(glow_mat(f'env-bwin-glow-{i}', RED, 3))

def _diorama_void():
    doc_prim('env-floor', 'plane', (0, 0, 0), (30, 30, 1), GREY_DARK, 0.95)

DOC_BUILDERS = {
    'office': _diorama_office,
    'corridor': _diorama_corridor,
    'room': _diorama_room,
    'map': _diorama_map,
    'street': _diorama_street,
    'void': _diorama_void,
}

def build_environment(kind):
    for obj in list(bpy.data.objects):
        if obj.name.startswith('env-'):
            bpy.data.objects.remove(obj, do_unlink=True)
    DOC_BUILDERS[kind]()

# --- camera moves: slow push, slow truck, or near-static ---
def aim_camera(cam, loc, target):
    return cz._aim(cam, loc, target)

def move_camera(cam, home, target, t, move, amount=0.06):
    """Per-frame camera position for shot-local time t (0..1)."""
    if move == 'truck':
        d = target - home
        side = d.cross(mathutils.Vector((0, 0, 1))).normalized()
        return home + side * (d.length * amount * t)
    if move == 'static':
        return home + (target - home) * (0.015 * t)   # barely-there drift
    return home + (target - home) * (amount * t)      # push (default)

# --- per-frame life: the camera always moves, the cast breathes ---
def animate_frame(actors, t, frame_index, cam_home, push_target, cam, move='push', push=0.06):
    """One frame of camera move + subtle life. Documentary life is minimal:
    a breathing head bob and a micro head sway around the posed transforms."""
    cam.location = move_camera(cam, cam_home, push_target, t, move, push)
    for actor in actors:
        head = actor['parts']['head']
        bob = math.sin(frame_index * 0.3) * 0.008
        head.location.z = head['pose_loc'][2] + bob
        head.rotation_euler.z = head['pose_rot'][2] + math.sin(frame_index * 0.17) * 0.05

