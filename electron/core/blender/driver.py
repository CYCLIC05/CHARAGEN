# driver.py — walks a validated USS document and renders every frame.
# Inputs arrive via the environment: CREATORIZE_USS (json path), CREATORIZE_OUT
# (frame output dir), optional CREATORIZE_SAMPLES (EEVEE sample count).
# The USS style selects the look module: '3d-cartoon-shorts' uses the toon
# look (cz.py), '3d-documentary' uses the documentary look (doc.py).
import bpy, json, os, sys, math

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import cz  # noqa: E402

with open(os.environ['CREATORIZE_USS'], encoding='utf-8') as fh:
    USS = json.load(fh)
OUT = os.environ['CREATORIZE_OUT']
FPS = int(USS['fps'])
SAMPLES = int(os.environ.get('CREATORIZE_SAMPLES', '24'))
STYLE = USS.get('style', '3d-cartoon-shorts')
# Resumable render: walk the whole timeline for deterministic scene state but
# skip the render call for frames already written by an earlier run.
START_FRAME = int(os.environ.get('CREATORIZE_START_FRAME', '0'))

cz.reset_scene()
cz.configure_render(int(USS['width']), int(USS['height']), FPS, SAMPLES)

IS_DOC = STYLE == '3d-documentary'
if IS_DOC:
    import doc
    DOC_LENS = 40
    cam = cz.make_camera(lens=DOC_LENS, dof=False)
else:
    cam = cz.make_camera()
cam.data.dof.use_dof = os.environ.get('CREATORIZE_DOF') == '1'

actors = {}
for ch in USS['characters']:
    if IS_DOC:
        actors[ch['id']] = doc.doc_character(ch['id'], scale=ch.get('scale', 1.0))
    else:
        actors[ch['id']] = cz.character(
            ch['id'],
            shirt=tuple(ch.get('shirt', (0.85, 0.36, 0.26))),
            skin=tuple(ch.get('skin', (0.95, 0.78, 0.6))),
            scale=ch.get('scale', 1.0),
        )

current_env = None
frame_index = 0
for shot in USS['shots']:
    # Environment swap only happens at a cut in a continuous timeline.
    env = next(e for e in USS['environments'] if e['id'] == shot['environment'])
    env_key = (env['kind'], env.get('backdrop'))
    if env_key != current_env:
        if IS_DOC:
            doc.build_environment(env['kind'])
        else:
            backdrop = os.path.join(OUT, env['backdrop']) if env.get('backdrop') else None
            cz.build_environment(env['kind'], backdrop)
        current_env = env_key

    cast = shot.get('cast', [])
    cast_ids = {entry['character'] for entry in cast}
    # Hide everyone not in this shot. Actor roots are empties — hide_render
    # on an empty does NOT hide its children, so every part is hidden.
    for cid, actor in actors.items():
        hidden = cid not in cast_ids
        for part in actor['parts'].values():
            part.hide_render = hidden
            part.hide_viewport = hidden
    present = []
    actions = {}
    cast_xs = []
    cast_zs = []
    for entry in cast:
        actor = actors[entry['character']]
        at = tuple(entry.get('at', (0, 0, 0)))
        cz.place_actor(actor, at=at, face=entry.get('face', 0))
        if IS_DOC:
            doc.set_pose(actor, entry.get('pose', 'stand_neutral'))
        else:
            cz.set_mood(actor, entry.get('mood', 'neutral'))
            actions[entry['character']] = {
                'action': entry.get('action', 'idle'),
                'start_frame': round(float(entry.get('actionAt', 0)) * FPS),
            }
        cast_xs.append(at[0])
        cast_zs.append(doc.head_world_z(actor) if IS_DOC else cz.head_world_z(actor))
        present.append(actor)

    # Camera: preset framing (computed from the cast actually present) or an
    # explicit position/target; optional lens, move type and push amount.
    cam_spec = shot.get('camera', 'wide')
    push = 0.05
    move = 'push'
    if isinstance(cam_spec, dict) and 'position' in cam_spec and 'target' in cam_spec:
        push_target = cz._aim(cam, tuple(cam_spec['position']), tuple(cam_spec['target']))
        push = cam_spec.get('push', 0.05)
        move = cam_spec.get('move', 'push')
    else:
        preset = cam_spec if isinstance(cam_spec, str) else cam_spec.get('preset', 'wide')
        push_target = cz.frame_shot(cam, preset, present)
        if isinstance(cam_spec, dict):
            push = cam_spec.get('push', 0.05)
            move = cam_spec.get('move', 'push')
    if isinstance(cam_spec, dict) and cam_spec.get('lens'):
        cam.data.lens = cam_spec['lens']
    elif IS_DOC:
        cam.data.lens = DOC_LENS

    if IS_DOC:
        # The single hard key rakes across this shot's cast, wherever it is.
        if cast_xs:
            origin = ((min(cast_xs) + max(cast_xs)) / 2,
                      present[0]['root'].location.y,
                      sum(cast_zs) / len(cast_zs))
        else:
            # Empty shots light a step deeper than the world center so a
            # door or wall at dead center is grazed, not blown out.
            origin = (0, 2.0, 1.4)
        doc.apply_lighting(shot.get('lighting', 'single-key'), origin)

    # Focus where the subjects actually are, not at a fixed distance.
    cam.data.dof.focus_distance = (push_target - cam.location).length

    frame0 = round(shot['start'] * FPS)
    frames = max(2, round((shot['end'] - shot['start']) * FPS))
    cam_home = cam.location.copy()  # framed position; the move eases from here
    for f in range(frames):
        t = f / frames
        if IS_DOC:
            doc.animate_frame(present, t, frame_index, cam_home, push_target, cam,
                              move=move, push=push)
        else:
            cz.animate_frame(present, t, f, cam_home, push_target, cam,
                             push, actions)
        bpy.context.scene.frame_set(frame0 + f)
        bpy.context.scene.render.filepath = os.path.join(OUT, f'f{frame_index:05d}.png')
        if frame_index >= START_FRAME:
            bpy.ops.render.render(write_still=True)
        frame_index += 1

print(f'CREATORIZE_USS_DONE frames={frame_index} fps={FPS}')
