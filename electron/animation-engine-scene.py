import json
from dataclasses import replace

import numpy as np

from engine.animation import gesture, walk
from engine.camera import Shot
from engine.cast import get_character
from engine.characters import CharacterSpec, pose
from engine.core import V, ease, lerp, rot, sat
from engine.environments import bank, house, pine, terrain
from engine.scene import Scene

USS = json.loads(__USS_JSON__)
WORDS = json.loads(__WORDS_JSON__)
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
        axis = np.linspace(offset - 12, offset + 12, 65)
        terrain(m, axis, axis, lambda x, z: 0)
        kind = env["kind"]
        if kind in ("city-street", "storefront", "street"):
            bank(m, V(offset, 0, -4), (2.8, .7, 1.2))
            house(m, V(offset + 4, 0, -5), w=7, h=6, c=.55, shop=True)
        elif kind in ("taxi-interior", "command-center", "spacecraft-restroom", "spacecraft-cockpit", "room"):
            bank(m, V(offset, 0, -3), (3.2, .8, 1.1))
        elif kind in ("wwi-no-mans-land", "wwi-trench", "alpine", "park"):
            for x in (-6, 0, 6):
                pine(m, V(offset + x, 0, -4), 5, phase=x)
            bank(m, V(offset, 0, -5), (3.5, .7, 1))
        else:
            bank(m, V(offset, 0, -4), (2.5, .6, 1))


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


def talking(t):
    return any(w["s"] <= t < w["e"] for w in WORDS)


def default_hands(origin, A, target=None):
    left = origin + A @ V(-0.50, 1.52, 0.10)
    right = origin + A @ V(0.50, 1.52, 0.10)
    if target is not None:
        right = np.asarray(target, dtype=float)
    return [left, right]


def action_pose(m, t, spec, origin, yaw, action, action_at, expression, target, travel=None, at=None):
    local = max(0.0, t - action_at)
    A = rot(yaw)
    if action == "walk":
        cadence = 2.3
        stride = .75
        if travel:
            destination = np.asarray(travel["to"], dtype=float)
            duration = max(.001, travel["duration"])
            delta = destination - np.asarray(at or [0, 0, 0], dtype=float)
            distance = float(np.linalg.norm(delta))
            yaw = np.arctan2(delta[0], delta[2]) if distance > 1e-6 else yaw
            stride = distance / max(.001, duration * cadence)
        return walk(m, min(local, travel["duration"] if travel else local), spec, origin,
                    yaw=yaw, stride=stride, cadence=cadence,
                    wave=gesture(t, action_at, action_at + .5),
                    expression=expression, id=spec.name)
    if action == "sit" or action == "sit_down":
        feet = [(origin + V(-.18, 0, .22), None), (origin + V(.18, 0, .22), None)]
        return pose(m, t, spec, origin + V(0, -.34, 0), yaw=yaw, lean=.18,
                    feet=feet, bob=.03, expression=expression, id=spec.name)
    if action == "slap_fall":
        phase = sat(local / 1.2)
        feet = [(origin + V(-.16, 0, .12), None), (origin + V(.16, 0, .12), None)]
        hands = default_hands(origin, A)
        hands[0] = origin + A @ V(-.82, 1.76, .26)
        hands[1] = origin + A @ V(.86 + .28 * np.sin(phase * np.pi), 1.86, .36)
        return pose(m, t, spec, origin + V(0, -.28 * phase, 0), yaw=yaw,
                    turn=.62 * phase, lean=-.18 * phase, bank=-.52 * phase,
                    bob=-.28 * phase, feet=feet, hands=hands,
                    expression=expression, id=spec.name)
    if action == "point":
        hands = default_hands(origin, A, target)
        return pose(m, t, spec, origin, yaw=yaw, turn=.18,
                    hands=hands, expression=expression, id=spec.name)
    if action == "look_at" or action == "head_turn":
        turn = np.clip(np.arctan2(target[0] - origin[0], target[2] - origin[2]), -.8, .8)
        return pose(m, t, spec, origin, yaw=yaw, turn=turn,
                    nod=.08, expression=expression, id=spec.name)
    if action == "reaction":
        return pose(m, t, spec, origin, yaw=yaw, turn=.24,
                    nod=.16, bob=.09, expression=expression, id=spec.name)
    if action == "blink":
        return pose(m, t, spec, origin, yaw=yaw, expression="blink", id=spec.name)
    if action == "jolt":
        return pose(m, t, spec, origin, yaw=yaw, nod=.12, bob=.16,
                    expression=expression, id=spec.name)
    if action == "talk":
        return pose(m, t, spec, origin, yaw=yaw, nod=.12, bob=.08,
                    expression=expression, id=spec.name)
    if action == "wave":
        hands = default_hands(origin, A)
        hands[1] = origin + A @ V(.75, 2.70, .32)
        return pose(m, t, spec, origin, yaw=yaw, turn=.28,
                    hands=hands, expression=expression, id=spec.name)
    if action in ("throw", "pick_up"):
        hands = default_hands(origin, A)
        hands[1] = origin + A @ V(.72, 2.55, .30)
        return pose(m, t, spec, origin, yaw=yaw, turn=.32,
                    hands=hands, expression=expression, id=spec.name)
    return pose(m, t, spec, origin, yaw=yaw,
                bob=.02 * np.sin(t * 2), expression=expression, id=spec.name)


def animate(m, t):
    for shot in USS["shots"]:
        if not shot["start"] <= t < shot["end"]:
            continue
        offset = environment_offset(shot["environment"])
        actors = {}
        for entry in shot["cast"]:
            spec = SPECS[entry["character"]]
            at = entry.get("at", [0, 0, 0])
            origin = V(at[0] + offset, at[1], at[2])
            action = entry.get("action", "idle")
            action_at = shot["start"] + entry.get("actionAt", 0)
            yaw = np.deg2rad(entry.get("face", 0))
            expression = mood_expression(entry.get("mood", "neutral"))
            target = entry.get("target", [0, 1.5, 0])
            m.uniforms["talk"] = 1.0 if action == "talk" and talking(t) else 0.0
            head, axes = action_pose(m, t, spec, origin, yaw, action, action_at, expression, target,
                                     entry.get("travel"), at)
            hands = default_hands(origin, rot(yaw), target if action == "point" else None)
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
            m.box(pos, (.30, .012, .22), 44, 0)


def camera_key(shot, key, lens):
    offset = environment_offset(shot["environment"])
    position = tuple(float(x) for x in key["position"])
    target = tuple(float(x) for x in key["target"])
    return (shot["start"] + key["at"], (position[0] + offset, position[1], position[2]),
            (target[0] + offset, target[1], target[2]),
            2 * np.degrees(np.arctan(18 / lens)) if lens else 55)


def camera_keys(shot):
    camera = shot.get("camera", "wide")
    if isinstance(camera, str):
        camera = {"preset": camera}
    if camera.get("path"):
        return [camera_key(shot, key, camera.get("lens")) for key in camera["path"]]
    preset = camera.get("preset", "wide")
    presets = {
        "wide": ((0, 3.2, 8), (0, 1.2, 0), 55),
        "medium": ((0, 2.6, 5.5), (0, 1.2, 0), 50),
        "close": ((0, 2.1, 3.2), (0, 1.45, 0), 42),
        "two-shot": ((0, 3.2, 7), (0, 1.2, 0), 55),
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
        push = max(0, min(.15, camera.get("push", .08)))
        end_eye = tuple(eye[i] + (aim[i] - eye[i]) * push for i in range(3))
    elif move == "truck":
        end_eye = (eye[0] + .8, eye[1], eye[2])
        end_aim = (aim[0] + .8, aim[1], aim[2])
    return [(shot["start"], eye, aim, fov), (shot["end"], end_eye, end_aim, fov)]


LIGHTS = {
    "daylight": "noon", "night": "night", "snow": "alpine", "rain": "dusk",
    "sunset": "dusk", "moonlight": "night", "sunrise": "dawn",
    "sci-fi-blue": "night", "golden-hour": "dawn", "bright-day": "noon",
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

scene = Scene(length=USS["shots"][-1]["end"], fps=30, shots=shots,
              world=world, animate=animate, cast=tuple(SPECS.values()), cues=())
scene.character_names = {ch["id"]: ch["name"] for ch in USS["characters"]}
