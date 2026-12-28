import json
from dataclasses import replace

import numpy as np

from engine.animation import gesture, walk
from engine.camera import Shot
from engine.cast import get_character
from engine.characters import CharacterSpec, pose
from engine.core import V, ease, lerp, rot, sat
from engine.environments import build_environment
from engine.scene import Scene

USS = json.loads(__USS_JSON__)  # pyrefly: ignore[unknown-name]
WORDS = json.loads(__WORDS_JSON__)  # pyrefly: ignore[unknown-name]
ENVIRONMENT_OFFSET = 24


def rgb(value):
    return "#" + "".join(f"{round(max(0, min(1, c)) * 255):02x}" for c in value)


def character_spec(ch):
    spec = get_character(ch.get("asset"))
    if spec is None:
        spec = CharacterSpec(ch["name"], "plain", expression="neutral")
    return replace(
        spec,
        name=ch["name"],
        skin=rgb(ch["skin"]) if "skin" in ch else spec.skin,
        body=rgb(ch["shirt"]) if "shirt" in ch else spec.body,
        head_ratio=ch.get("head_ratio", spec.head_ratio),
        body_length=ch.get("body_length", spec.body_length),
        leg_length=ch.get("leg_length", spec.leg_length),
        silhouette=ch.get("silhouette", spec.silhouette),
    )


SPECS = {ch["id"]: character_spec(ch) for ch in USS["characters"]}
ENVIRONMENT_INDEX = {env["id"]: i for i, env in enumerate(USS["environments"])}


def environment_offset(env_id):
    return ENVIRONMENT_INDEX[env_id] * ENVIRONMENT_OFFSET


def world(m):
    for i, env in enumerate(USS["environments"]):
        offset = i * ENVIRONMENT_OFFSET
        kwargs = {"snow": bool(env.get("snow", env["kind"] != "open-sea"))}
        if env["kind"] == "open-sea":
            kwargs["sea_state"] = env.get("seaState", "calm")
            kwargs["sail"] = env.get("sail", "furled")
        build_environment(m, env["kind"], offset=offset, **kwargs)


def mood_expression(mood):
    return {
        "neutral": "neutral",
        "smile": "smile",
        "surprised": "surprised",
        "squint": "squint",
        "determined": "determined",
        "blink": "blink",
        "sad": "sad",
        "worried": "sad",
        "shocked": "surprised",
    }.get(mood, "neutral")


def active_word(t):
    for w in WORDS:
        if w["s"] <= t < w["e"]:
            return w
    return None


def talking(t):
    return active_word(t) is not None


def word_pulse(t):
    w = active_word(t)
    if not w:
        return 0.0
    dur = max(0.06, w["e"] - w["s"])
    u = sat((t - w["s"]) / dur)
    return float(np.sin(u * np.pi))


def periodic_blink(t, seed=0.0, expr="neutral"):
    cycle = (t + seed * 1.37) % 3.4
    return "blink" if cycle < 0.14 else expr


def default_hands(origin, A, t=0.0, seed=0.0):
    breath = 0.025 * np.sin(t * 2.4 + seed)
    sway = 0.02 * np.cos(t * 1.7 + seed)
    left = origin + A @ V(-0.50 - sway, 1.48 + breath, 0.12)
    right = origin + A @ V(0.50 + sway, 1.48 - breath, 0.12)
    return [left, right]


def action_pose(
    m,
    t,
    spec,
    origin,
    yaw,
    action,
    action_at,
    expression,
    target,
    travel=None,
    at=None,
    speaker_origin=None,
    seed=0.0,
):
    local = max(0.0, t - action_at)
    A = rot(yaw)
    hands = default_hands(origin, A, t, seed)
    expr = periodic_blink(t, seed, expression)

    if action == "walk":
        cadence = 2.3
        stride = 0.75
        if travel:
            destination = np.asarray(travel["to"], dtype=float)
            duration = max(0.001, travel["duration"])
            delta = destination - np.asarray(at or [0, 0, 0], dtype=float)
            distance = float(np.linalg.norm(delta))
            yaw = np.arctan2(delta[0], delta[2]) if distance > 1e-6 else yaw
            stride = distance / max(0.001, duration * cadence)
        return walk(
            m,
            min(local, travel["duration"] if travel else local),
            spec,
            origin,
            yaw=yaw,
            stride=stride,
            cadence=cadence,
            wave=gesture(t, action_at, action_at + 0.5),
            expression=expr,
            id=spec.name,
        )

    if action in ("sit", "sit_down"):
        # Smooth drop transition with hand brace
        u = ease(0.0, 0.55, local)
        brace = np.sin(sat(local / 0.55) * np.pi)
        feet = [(origin + V(-0.18, 0, 0.22 * u), None), (origin + V(0.18, 0, 0.22 * u), None)]
        hands[0] = origin + A @ V(-0.48, 1.45 - 0.28 * u + 0.05 * brace, 0.14 + 0.12 * u)
        hands[1] = origin + A @ V(0.48, 1.45 - 0.28 * u + 0.05 * brace, 0.14 + 0.12 * u)
        breath = 0.02 * np.sin(t * 2.2 + seed)
        return pose(
            m,
            t,
            spec,
            origin + V(0, -0.34 * u, 0),
            yaw=yaw,
            lean=0.18 * u + 0.02 * np.sin(t * 1.4),
            nod=0.04 * np.sin(t * 1.8 + seed),
            feet=feet,
            hands=hands,
            bob=0.03 * u + breath,
            expression=expr,
            id=spec.name,
        )

    if action == "slap_fall":
        phase = sat(local / 1.2)
        feet = [(origin + V(-0.16, 0, 0.12), None), (origin + V(0.16, 0, 0.12), None)]
        hands[0] = origin + A @ V(-0.82, 1.76, 0.26)
        hands[1] = origin + A @ V(0.86 + 0.28 * np.sin(phase * np.pi), 1.86, 0.36)
        return pose(
            m,
            t,
            spec,
            origin + V(0, -0.28 * phase, 0),
            yaw=yaw,
            turn=0.62 * phase,
            lean=-0.18 * phase,
            bank=-0.52 * phase,
            bob=-0.28 * phase,
            feet=feet,
            hands=hands,
            expression=expression,
            id=spec.name,
        )

    if action == "point":
        # Smooth raise -> micro-motion hold -> smooth lower
        up_u = ease(0.0, 0.40, local)
        down_u = ease(2.2, 2.7, local)
        amt = up_u * (1.0 - down_u)
        tgt = np.asarray(target, dtype=float)
        aim_dir = tgt - (origin + V(0, 1.8, 0))
        look_turn = float(np.clip(np.arctan2(aim_dir[0], max(0.3, aim_dir[2])) - yaw, -0.7, 0.7))
        look_nod = float(np.clip(-aim_dir[1] * 0.08, -0.32, 0.25))
        raised_r = tgt if np.linalg.norm(aim_dir) < 4.5 else (origin + A @ V(0.38, 2.25, 0.85))
        hands[1] = lerp(hands[1], raised_r + V(0, 0.04 * np.sin(t * 4.0), 0), amt)
        hands[0] = origin + A @ V(-0.52, 1.50 + 0.04 * np.sin(t * 2.5), 0.14)
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=look_turn * amt,
            nod=look_nod * amt,
            lean=0.06 * amt,
            hands=hands,
            expression=expr,
            id=spec.name,
        )

    if action in ("look_at", "head_turn"):
        u = ease(0.0, 0.45, local)
        dx = target[0] - origin[0]
        dz = target[2] - origin[2]
        turn = float(np.clip(np.arctan2(dx, dz) - yaw, -0.78, 0.78))
        nod = float(np.clip(-(target[1] - 2.0) * 0.10, -0.28, 0.24))
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=turn * u + 0.05 * np.sin(t * 1.9 + seed),
            nod=nod * u + 0.03 * np.cos(t * 2.3 + seed),
            hands=hands,
            bob=0.025 * np.sin(t * 2.2 + seed),
            expression=expr,
            id=spec.name,
        )

    if action in ("jolt", "reaction"):
        # Anticipation (0..0.12s) -> recoil (0.12..0.38s) -> overshoot settle (0.38..1.1s)
        if local < 0.12:
            u = local / 0.12
            lean_v, bob_v, turn_v = 0.08 * u, -0.05 * u, -0.10 * u
            lift = -0.04 * u
        elif local < 0.38:
            u = (local - 0.12) / 0.26
            lean_v, bob_v, turn_v = lerp(0.08, -0.24, u), lerp(-0.05, 0.18, u), lerp(-0.10, 0.26, u)
            lift = 0.45 * u
        else:
            decay = np.exp(-3.2 * (local - 0.38))
            osc = np.cos(7.5 * (local - 0.38)) * decay
            lean_v, bob_v, turn_v = -0.20 * osc, 0.14 * osc, 0.22 * osc
            lift = 0.42 * decay
        hands[0] = origin + A @ V(-0.56 - 0.14 * lift, 1.50 + 0.55 * lift, 0.18 + 0.12 * lift)
        hands[1] = origin + A @ V(0.56 + 0.14 * lift, 1.50 + 0.55 * lift, 0.18 + 0.12 * lift)
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=turn_v,
            lean=lean_v,
            nod=-0.16 * max(0.0, lift),
            bob=bob_v + 0.02 * np.sin(t * 2.2),
            hands=hands,
            expression=expression if local < 0.9 else expr,
            id=spec.name,
        )

    if action == "blink":
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=0.06 * np.sin(t * 1.4 + seed),
            nod=0.04 * np.sin(t * 2.1 + seed),
            hands=hands,
            bob=0.025 * np.sin(t * 2.2 + seed),
            expression="blink" if local < 0.22 else expr,
            id=spec.name,
        )

    if action == "talk":
        pulse = word_pulse(t)
        speak = 1.0 if talking(t) else 0.0
        g_l = 0.18 * np.sin(t * 5.2 + seed) * (0.35 + 0.65 * speak)
        g_r = 0.24 * np.cos(t * 4.4 + seed) * (0.35 + 0.65 * speak)
        hands[0] = origin + A @ V(-0.50 - 0.06 * speak, 1.54 + 0.22 * g_l + 0.12 * pulse, 0.18 + 0.18 * speak)
        hands[1] = origin + A @ V(0.50 + 0.08 * speak, 1.62 + 0.26 * g_r + 0.16 * pulse, 0.20 + 0.22 * speak)
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=0.10 * np.sin(t * 2.3 + seed),
            nod=0.11 * pulse + 0.04 * np.sin(t * 3.8 + seed),
            lean=0.05 * np.sin(t * 1.8 + seed),
            bob=0.04 * pulse + 0.025 * np.sin(t * 2.5 + seed),
            hands=hands,
            expression=expr,
            id=spec.name,
        )

    if action == "wave":
        # Smooth raise + oscillating wave + head tilt
        env_u = ease(0.0, 0.30, local)
        osc = np.sin(local * 9.5) * 0.28 * env_u
        hands[1] = origin + A @ V(0.68 + osc, 1.55 + 1.05 * env_u + 0.08 * np.cos(local * 9.5), 0.24)
        hands[0] = origin + A @ V(-0.52, 1.50 + 0.03 * np.sin(t * 2.5), 0.14)
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=0.18 * env_u,
            bank=0.08 * np.sin(local * 4.5) * env_u,
            nod=0.05 * np.sin(local * 5.0) * env_u,
            bob=0.03 * np.sin(t * 3.2),
            hands=hands,
            expression=expr,
            id=spec.name,
        )

    if action in ("throw", "pick_up"):
        u = ease(0.0, 0.45, local)
        swing = np.sin(sat(local / 0.65) * np.pi)
        hands[1] = origin + A @ V(0.65, 1.55 + 0.85 * swing, 0.25 + 0.45 * u)
        return pose(
            m,
            t,
            spec,
            origin,
            yaw=yaw,
            turn=0.30 * swing,
            lean=0.15 * swing,
            hands=hands,
            expression=expr,
            id=spec.name,
        )

    # Idle: living breathing, weight shift, occasional glance toward active speaker, periodic blink
    glance = 0.08 * np.sin(t * 1.1 + seed)
    if speaker_origin is not None:
        dx = speaker_origin[0] - origin[0]
        dz = speaker_origin[2] - origin[2]
        glance += float(np.clip(np.arctan2(dx, dz) - yaw, -0.45, 0.45)) * 0.65
    listener_nod = 0.05 * word_pulse(t) if speaker_origin is not None else 0.0
    return pose(
        m,
        t,
        spec,
        origin,
        yaw=yaw,
        turn=glance,
        nod=listener_nod + 0.03 * np.sin(t * 1.9 + seed),
        lean=0.03 * np.sin(t * 1.3 + seed),
        bob=0.028 * np.sin(t * 2.4 + seed),
        hands=hands,
        expression=expr,
        id=spec.name,
    )


def animate(m, t):
    for shot in USS["shots"]:
        if not shot["start"] <= t < shot["end"]:
            continue
        offset = environment_offset(shot["environment"])
        actors = {}
        speaker_origin = None
        for entry in shot["cast"]:
            if entry.get("action") == "talk":
                at = entry.get("at", [0, 0, 0])
                speaker_origin = V(at[0] + offset, at[1], at[2])
                break

        for idx, entry in enumerate(shot["cast"]):
            spec = SPECS[entry["character"]]
            at = entry.get("at", [0, 0, 0])
            origin = V(at[0] + offset, at[1], at[2])
            action = entry.get("action", "idle")
            action_at = shot["start"] + entry.get("actionAt", 0)
            yaw = np.deg2rad(entry.get("face", 0))
            expression = mood_expression(entry.get("mood", "neutral"))
            target = entry.get("target", [0, 1.5, 0])
            m.uniforms["talk"] = 1.0 if action == "talk" and talking(t) else 0.0
            head, axes = action_pose(
                m,
                t,
                spec,
                origin,
                yaw,
                action,
                action_at,
                expression,
                target,
                entry.get("travel"),
                at,
                speaker_origin=None if action == "talk" else speaker_origin,
                seed=idx * 1.9,
            )
            hands = default_hands(origin, rot(yaw), t, idx * 1.9)
            actors[entry["character"]] = {"head": head, "axes": axes, "hands": hands}

        for prop in shot.get("props", []):
            release = shot["start"] + prop["releaseAt"]
            hand = prop["hand"]
            hand_index = 0 if hand == "left" else 1
            holder = actors[prop["character"]]["hands"][hand_index]
            if t < release:
                pos = holder + np.asarray(prop["offset"], dtype=float)
            elif t < release + prop["flightDuration"]:
                phase = sat((t - release) / prop["flightDuration"])
                pos = lerp(holder, np.asarray(prop["landing"], dtype=float), phase)
            else:
                pickup = prop.get("pickup")
                if pickup and t >= shot["start"] + pickup["startAt"]:
                    pickup_index = 0 if pickup["hand"] == "left" else 1
                    pos = actors[pickup["character"]]["hands"][pickup_index]
                    pos = pos + np.asarray(pickup["offset"], dtype=float)
                else:
                    pos = np.asarray(prop["landing"], dtype=float)
            m.box(pos, (0.30, 0.012, 0.22), 44, 0)


def camera_key(shot, key, lens):
    offset = environment_offset(shot["environment"])
    position = tuple(float(x) for x in key["position"])
    target = tuple(float(x) for x in key["target"])
    return (
        shot["start"] + key["at"],
        (position[0] + offset, position[1], position[2]),
        (target[0] + offset, target[1], target[2]),
        2 * np.degrees(np.arctan(18 / lens)) if lens else 55,
    )


def camera_keys(shot):
    camera = shot.get("camera", "wide")
    if isinstance(camera, str):
        camera = {"preset": camera}
    if camera.get("path"):
        return [camera_key(shot, key, camera.get("lens")) for key in camera["path"]]
    preset = camera.get("preset", "wide")
    presets = {
        "wide": ((0, 3.2, 8.2), (0, 1.4, 0), 55),
        "medium": ((0, 2.55, 5.6), (0, 1.55, 0), 50),
        "close": ((0, 2.30, 4.1), (0, 1.80, 0), 42),
        "two-shot": ((0, 2.9, 6.8), (0, 1.5, 0), 52),
    }
    eye, aim, fov = presets[preset]
    if camera.get("position") and camera.get("target"):
        eye = tuple(camera["position"])
        aim = tuple(camera["target"])
    if camera.get("lens"):
        fov = 2 * np.degrees(np.arctan(18 / camera["lens"]))
    offset = environment_offset(shot["environment"])
    eye = (eye[0] + offset, eye[1], eye[2])
    aim = (aim[0] + offset, aim[1], aim[2])
    end_eye, end_aim = eye, aim
    move = camera.get("move")
    if move == "push":
        push = max(0, min(0.15, camera.get("push", 0.08)))
        end_eye = tuple(eye[i] + (aim[i] - eye[i]) * push for i in range(3))
    elif move == "truck":
        end_eye = (eye[0] + 0.8, eye[1], eye[2])
        end_aim = (aim[0] + 0.8, aim[1], aim[2])
    return [(shot["start"], eye, aim, fov), (shot["end"], end_eye, end_aim, fov)]


LIGHTS = {
    "daylight": "noon",
    "night": "night",
    "snow": "alpine",
    "rain": "dusk",
    "sunset": "dusk",
    "moonlight": "night",
    "sunrise": "dawn",
    "sci-fi-blue": "night",
    "golden-hour": "dawn",
    "bright-day": "noon",
    "overcast": "dusk",
}

shots = [
    Shot(shot["id"], shot["start"], camera_keys(shot),
         light=LIGHTS.get(shot.get("lighting", "daylight"), "noon"),
         shadow=((0, 0, 0), 24))
    for shot in USS["shots"]
]
for shot in shots:
    source = next(item for item in USS["shots"] if item["id"] == shot.name)
    shot.cast_ids = [entry["character"] for entry in source["cast"]]

scene = Scene(
    length=USS["shots"][-1]["end"],
    fps=30,
    shots=shots,
    world=world,
    animate=animate,
    cast=tuple(SPECS.values()),
    cues=(),
)
scene.character_names = {ch["id"]: ch["name"] for ch in USS["characters"]}
