"""Rig packages for library assets — 2D FK rig, 3D skeleton + Blender
script, environment layers/blockout, prop attach points.

Everything here is algorithmic and free: proportions are parsed from the
spec the host agent filled in, part/layer generation prompts are rendered
for the host agent (Antigravity/OpenCode) to generate with its own image
tools, and the Blender scripts run in free Blender. Nothing here calls a
paid API, and nothing here models a character by magic — the 3D package
gives rig + proportions + turnaround references so the agent/artist model
stays consistent with the source.
"""
from __future__ import annotations

import json
import math
import re
import shutil
from pathlib import Path

from common import PipelineError, read_json, slugify, write_json
from config.schemas import EXACTNESS_RULE, FACE_FEATURES_RULE

HEX_RE = re.compile(r"#[0-9A-Fa-f]{6}\b")


# ------------------------------------------------------------- proportions

def parse_head_units(text: str, medium: str = "") -> tuple[float, bool]:
    """Head-units from spec proportions text. Returns (units, estimated)."""
    match = re.search(r"(\d+(?:\.\d+)?)\s*(?:heads?\s*(?:tall|high)?|head[- ]units?)",
                      str(text or ""), re.IGNORECASE)
    if match:
        units = float(match.group(1))
        if 1.2 <= units <= 9.0:
            return units, False
    m = str(medium).lower()
    if "stick" in m:
        return 2.2, True
    if "voxel" in m or "clay" in m or "chibi" in str(text).lower():
        return 3.0, True
    if "anime" in m:
        return 6.0, True
    if "3d" in m or "realistic" in m:
        return 7.0, True
    return 4.0, True


def proportions_model(entry: dict, medium: str = "") -> dict:
    """Parametric body proportions from head-units.

    Normalised character height = 1.0 (2D: y down from top of head;
    3D: z up from ground). Limb lengths are derived, and flagged as
    estimates the agent should correct from the hero panel if the source
    proportions differ — exactness still comes from the sheet.
    """
    text = str(entry.get("proportions", ""))
    head_units, estimated = parse_head_units(text, medium)
    head_h = 1.0 / head_units
    neck = min(0.04, head_h * 0.25)
    # Torso share shrinks as the head grows (2.2-head stick figure:
    # head ~45%, torso ~25%, legs ~26%; 7-head: torso ~28%, legs ~55%).
    torso = max(0.16, min(0.30, 0.30 - head_h * 0.12))
    legs = 1.0 - head_h - neck - torso
    if legs < 0.18:                                    # very big head
        torso = max(0.14, 1.0 - head_h - neck - 0.18)
        legs = 1.0 - head_h - neck - torso
    thigh = legs * 0.55
    shin = legs * 0.45
    upper_arm = max(0.09, torso * 0.72)
    forearm = upper_arm * 0.88
    hand = max(0.035, head_h * 0.30)
    head_w = min(0.46, head_h * (0.95 if head_units < 3.5 else 0.72))
    shoulder_w = max(0.15, min(0.36, head_w * 0.75))
    hip_w = shoulder_w * 0.55
    return {
        "head_units": head_units,
        "head_units_estimated": estimated,
        "proportions_text": text,
        "height": 1.0,
        "head_height": round(head_h, 4),
        "head_width": round(head_w, 4),
        "neck": round(neck, 4),
        "torso": round(torso, 4),
        "leg_total": round(legs, 4),
        "thigh": round(thigh, 4),
        "shin": round(shin, 4),
        "upper_arm": round(upper_arm, 4),
        "forearm": round(forearm, 4),
        "hand": round(hand, 4),
        "shoulder_width": round(shoulder_w, 4),
        "hip_width": round(hip_w, 4),
        "note": ("Lengths derived from head-units in the spec; correct "
                 "against the identity-anchor hero panel if the source "
                 "differs. Never change the character to fit the rig — "
                 "fit the rig to the character."),
    }


def _style_lock(asset: dict) -> str:
    entry = asset.get("style_spec") or {}
    medium = asset.get("medium") or {}
    bits = [f"character medium: {medium.get('character_medium', '')}",
            f"environment medium: {medium.get('environment_medium', '')}"]
    for field in ("rendering_traits", "proportions", "face_features",
                  "outfit_and_accessories", "signature_detail",
                  "setting", "architecture_and_props", "description"):
        if entry.get(field):
            bits.append(f"{field}: {entry[field]}")
    palette = asset.get("palette") or []
    if palette:
        bits.append("exact palette: " + ", ".join(palette))
    return "\n".join(bits)


def _part_prompt(asset: dict, part_label: str, instruction: str,
                 face: bool = False) -> str:
    anchor = (asset.get("identity_anchor") or {}).get("path")
    lines = [
        f"Generate ONE separated rig part for {asset.get('name')}: "
        f"{part_label}.",
        instruction,
        "Transparent PNG background, single part only, centred, no other "
        "body parts, no text, no watermark, no drop shadow.",
        "Use the identity-anchor hero panel"
        + (f" ({anchor})" if anchor else "")
        + " and the source keyframes as the locked design reference.",
        "STYLE LOCK (exact, no redesign, no medium conversion):",
        _style_lock(asset),
    ]
    if face:
        lines.append(f"FACE RULE: {FACE_FEATURES_RULE} — identical "
                     "mustache, hair, glasses, hat, eyes and skin tone; "
                     "only mouth, brows and eyelids may change.")
    lines.append(EXACTNESS_RULE)
    return "\n".join(lines)


# ------------------------------------------------------------------ 2D rig

# Rest-pose joint layout, normalised (x: 0..1 across, y: 0 top .. 1 ground).
def _rest_joints(p: dict) -> dict[str, tuple[float, float]]:
    cx = 0.5
    head_top = 0.0
    head_c = head_top + p["head_height"] / 2
    neck_top = head_top + p["head_height"]
    chest_y = neck_top + p["neck"] + p["torso"] * 0.22
    spine_y = neck_top + p["neck"] + p["torso"] * 0.60
    hips_y = neck_top + p["neck"] + p["torso"]
    shoulder_y = chest_y
    sx = p["shoulder_width"] / 2
    hx = p["hip_width"] / 2
    arm_drop = 0.86          # rest arms angle slightly out from the body
    joints = {
        "root": (cx, 1.0),
        "hips": (cx, hips_y),
        "spine": (cx, spine_y),
        "chest": (cx, chest_y),
        "neck": (cx, neck_top),
        "head": (cx, head_c),
        "head_top": (cx, head_top),
    }
    for side, sign in (("L", -1), ("R", 1)):
        shoulder = (cx + sign * sx, shoulder_y)
        elbow = (shoulder[0] + sign * p["upper_arm"] * 0.35,
                 shoulder[1] + p["upper_arm"] * arm_drop)
        wrist = (elbow[0] + sign * p["forearm"] * 0.22,
                 elbow[1] + p["forearm"] * 0.94)
        hand_tip = (wrist[0] + sign * p["hand"] * 0.2,
                    wrist[1] + p["hand"])
        hip = (cx + sign * hx, hips_y)
        knee = (hip[0] + sign * 0.008, hips_y + p["thigh"])
        ankle = (knee[0], knee[1] + p["shin"])
        toe = (ankle[0] + sign * 0.035, min(1.0, ankle[1] + 0.018))
        joints[f"shoulder.{side}"] = shoulder
        joints[f"elbow.{side}"] = elbow
        joints[f"wrist.{side}"] = wrist
        joints[f"hand_tip.{side}"] = hand_tip
        joints[f"hip.{side}"] = hip
        joints[f"knee.{side}"] = knee
        joints[f"ankle.{side}"] = ankle
        joints[f"toe.{side}"] = toe
    return joints


# bone: (name, parent_bone, head_joint, tail_joint, slot or None)
_BONES_2D = [
    ("root", None, "root", "hips", None),
    ("hips", "root", "hips", "spine", "hips_outfit"),
    ("spine", "hips", "spine", "chest", "torso_outfit"),
    ("chest", "spine", "chest", "neck", "torso_outfit"),
    ("neck", "chest", "neck", "head", None),
    ("head", "neck", "head", "head_top", "head"),
    ("upper_arm.L", "chest", "shoulder.L", "elbow.L", "upper_arm.L"),
    ("forearm.L", "upper_arm.L", "elbow.L", "wrist.L", "forearm.L"),
    ("hand.L", "forearm.L", "wrist.L", "hand_tip.L", "hand.L"),
    ("upper_arm.R", "chest", "shoulder.R", "elbow.R", "upper_arm.R"),
    ("forearm.R", "upper_arm.R", "elbow.R", "wrist.R", "forearm.R"),
    ("hand.R", "forearm.R", "wrist.R", "hand_tip.R", "hand.R"),
    ("thigh.L", "hips", "hip.L", "knee.L", "thigh.L"),
    ("shin.L", "thigh.L", "knee.L", "ankle.L", "shin.L"),
    ("foot.L", "shin.L", "ankle.L", "toe.L", "foot.L"),
    ("thigh.R", "hips", "hip.R", "knee.R", "thigh.R"),
    ("shin.R", "thigh.R", "knee.R", "ankle.R", "shin.R"),
    ("foot.R", "shin.R", "ankle.R", "toe.R", "foot.R"),
]

_SLOT_DEFS = [
    # slot, bone, z_order, size (w,h normalised), prompt instruction, face?
    ("head", "head", 60, (0.30, 0.30),
     "The complete head only, front view: face, hair/hat exactly as in "
     "the hero panel, cut cleanly at the neck.", True),
    ("hair_hat", "head", 65, (0.32, 0.18),
     "Hair and/or hat/headwear only, front view, shaped to sit on the "
     "head slot without covering the face features.", True),
    ("torso_outfit", "chest", 40, (0.34, 0.34),
     "Torso and outfit only (chest to hips), front view, arms removed "
     "at the shoulders, legs removed at the hips.", False),
    ("hips_outfit", "hips", 35, (0.30, 0.16),
     "Hips/pelvis outfit piece only (belt, skirt, trouser top), front "
     "view.", False),
    ("upper_arm.L", "upper_arm.L", 30, (0.12, 0.24),
     "Left upper arm with its sleeve/outfit, pointing down, pivot at "
     "the shoulder end.", False),
    ("forearm.L", "forearm.L", 31, (0.11, 0.22),
     "Left forearm with sleeve/cuff, pointing down, pivot at the elbow "
     "end.", False),
    ("hand.L", "hand.L", 32, (0.10, 0.12),
     "Left hand only, relaxed open pose, pivot at the wrist.", False),
    ("upper_arm.R", "upper_arm.R", 50, (0.12, 0.24),
     "Right upper arm with its sleeve/outfit, pointing down, pivot at "
     "the shoulder end.", False),
    ("forearm.R", "forearm.R", 51, (0.11, 0.22),
     "Right forearm with sleeve/cuff, pointing down, pivot at the elbow "
     "end.", False),
    ("hand.R", "hand.R", 52, (0.10, 0.12),
     "Right hand only, relaxed open pose, pivot at the wrist.", False),
    ("thigh.L", "thigh.L", 20, (0.14, 0.26),
     "Left thigh/upper leg with trouser/outfit, pointing down, pivot "
     "at the hip end.", False),
    ("shin.L", "shin.L", 21, (0.12, 0.24),
     "Left shin/lower leg with outfit, pointing down, pivot at the "
     "knee end.", False),
    ("foot.L", "foot.L", 22, (0.14, 0.08),
     "Left foot/boot only, side-front view, pivot at the ankle.", False),
    ("thigh.R", "thigh.R", 24, (0.14, 0.26),
     "Right thigh/upper leg with trouser/outfit, pointing down, pivot "
     "at the hip end.", False),
    ("shin.R", "shin.R", 25, (0.12, 0.24),
     "Right shin/lower leg with outfit, pointing down, pivot at the "
     "knee end.", False),
    ("foot.R", "foot.R", 26, (0.14, 0.08),
     "Right foot/boot only, side-front view, pivot at the ankle.", False),
    ("signature_prop", "hand.R", 55, (0.30, 0.30),
     "The signature prop only, held angle, grip point at the lower "
     "third so it can attach to the hand.", False),
]

MOUTH_SHAPES = ("closed", "smile", "open", "o_shape", "teeth_gritted",
                "frown", "talk_a", "talk_e", "talk_o")


def starter_poses() -> dict:
    """FK poses: joint rotations in degrees (positive = clockwise on
    screen, y-down canvas). Root offset is in normalised height units."""
    def pose(rotations, expression="neutral", root=(0.0, 0.0)):
        return {"rotations": rotations, "expression": expression,
                "root_offset": list(root)}
    return {
        "idle": pose({"upper_arm.L": 4, "upper_arm.R": -4,
                      "forearm.L": 6, "forearm.R": -6}),
        "walk_contact_l": pose(
            {"thigh.L": 20, "shin.L": -6, "foot.L": 4,
             "thigh.R": -16, "shin.R": -14, "foot.R": -8,
             "upper_arm.L": -18, "upper_arm.R": 18,
             "forearm.L": -10, "forearm.R": -14, "hips": 3, "chest": -3}),
        "walk_passing": pose(
            {"thigh.L": 4, "shin.L": -20, "thigh.R": -4, "shin.R": 8,
             "upper_arm.L": 4, "upper_arm.R": -4,
             "forearm.L": 14, "forearm.R": 14}, root=(0.0, -0.012)),
        "walk_contact_r": pose(
            {"thigh.R": -20, "shin.R": 6, "foot.R": -4,
             "thigh.L": 16, "shin.L": 14, "foot.L": 8,
             "upper_arm.R": 18, "upper_arm.L": -18,
             "forearm.R": -10, "forearm.L": -14, "hips": -3, "chest": 3}),
        "point": pose({"upper_arm.R": -82, "forearm.R": -4,
                       "hand.R": 0, "upper_arm.L": 10, "forearm.L": 16,
                       "chest": -6, "head": -4}, expression="happy"),
        "hold_prop": pose({"upper_arm.R": -38, "forearm.R": -52,
                           "upper_arm.L": 8, "forearm.L": 12,
                           "chest": -4}, expression="neutral"),
        "wave": pose({"upper_arm.R": -150, "forearm.R": -18,
                      "upper_arm.L": 6, "forearm.L": 10, "head": 5},
                     expression="happy"),
    }


def build_rig2d(asset: dict, asset_dir: Path) -> dict:
    """Write rig2d/ (rig.json, part prompts, poses, previews)."""
    if asset.get("type") != "character":
        raise PipelineError(
            f"make_rig2d needs a character asset, got "
            f"{asset.get('type')!r} ({asset.get('asset_id')}).")
    entry = asset.get("style_spec") or {}
    medium = (asset.get("medium") or {}).get("character_medium", "")
    props = proportions_model(entry, medium)
    joints = _rest_joints(props)
    rig_dir = Path(asset_dir) / "rig2d"
    (rig_dir / "parts").mkdir(parents=True, exist_ok=True)
    (rig_dir / "expressions").mkdir(parents=True, exist_ok=True)
    (rig_dir / "prompts").mkdir(parents=True, exist_ok=True)
    (rig_dir / "previews").mkdir(parents=True, exist_ok=True)

    bones = []
    for name, parent, head_j, tail_j, slot in _BONES_2D:
        head, tail = joints[head_j], joints[tail_j]
        bones.append({
            "name": name, "parent": parent,
            "head_joint": head_j, "tail_joint": tail_j,
            "head": [round(head[0], 4), round(head[1], 4)],
            "tail": [round(tail[0], 4), round(tail[1], 4)],
            "length": round(math.dist(head, tail), 4),
            "pivot": [round(head[0], 4), round(head[1], 4)],
            "slot": slot,
        })
    attach = {
        "prop_attach.R": {"bone": "hand.R",
                          "position": [round(joints["wrist.R"][0], 4),
                                       round(joints["wrist.R"][1], 4)]},
        "prop_attach.L": {"bone": "hand.L",
                          "position": [round(joints["wrist.L"][0], 4),
                                       round(joints["wrist.L"][1], 4)]},
        "hat_attach": {"bone": "head",
                       "position": [0.5, round(props["head_height"] * 0.18, 4)]},
        "face_anchor": {"bone": "head",
                        "position": [0.5, round(props["head_height"] * 0.55, 4)]},
    }
    slots = []
    for slot, bone, z, size, instruction, face in _SLOT_DEFS:
        part_rel = f"rig2d/parts/{slot}.png"
        prompt = _part_prompt(asset, slot, instruction, face=face)
        (rig_dir / "prompts" / f"{slot}_prompt.txt").write_text(
            prompt + "\n", encoding="utf-8")
        bone_row = next(b for b in bones if b["name"] == bone)
        slots.append({
            "slot": slot, "bone": bone, "z_order": z,
            "pivot": bone_row["pivot"],
            "size": [size[0], round(size[1] * (0.6 + props["head_height"]), 4)]
            if slot == "head" else list(size),
            "part_path": part_rel,
            "part_exists": (Path(asset_dir) / part_rel).is_file(),
            "prompt_path": f"rig2d/prompts/{slot}_prompt.txt",
            "prompt": prompt,
        })
    expressions = entry.get("expressions") or ["neutral", "happy",
                                               "angry", "shocked"]
    expression_slots = []
    for name in expressions:
        rel = f"rig2d/expressions/{slugify(name)}.png"
        prompt = _part_prompt(
            asset, f"expression face — {name}",
            f"The complete head with the {name} expression only: mouth, "
            "brows and eyelids change, everything else identical to the "
            "identity anchor.", face=True)
        (rig_dir / "prompts" / f"expression_{slugify(name)}_prompt.txt"
         ).write_text(prompt + "\n", encoding="utf-8")
        expression_slots.append({
            "expression": name, "slot": "head", "path": rel,
            "exists": (Path(asset_dir) / rel).is_file(), "prompt": prompt})
    mouth_slots = []
    for name in MOUTH_SHAPES:
        rel = f"rig2d/expressions/mouth_{name}.png"
        mouth_slots.append({
            "mouth_shape": name, "path": rel,
            "exists": (Path(asset_dir) / rel).is_file(),
            "prompt": _part_prompt(
                asset, f"mouth shape — {name}",
                f"Mouth only, {name.replace('_', ' ')} shape, drawn in "
                "the exact mouth construction of the source, positioned "
                "to overlay the head slot.", face=True)})
    poses = starter_poses()
    rig = {
        "version": 1, "kind": "rig2d",
        "asset_id": asset.get("asset_id"), "name": asset.get("name"),
        "coordinate_system": ("normalised character space: x 0..1 across, "
                              "y 0 top of head .. 1 ground; rotations in "
                              "degrees, positive clockwise on screen"),
        "proportions": props,
        "joints": {k: [round(v[0], 4), round(v[1], 4)]
                   for k, v in joints.items()},
        "bones": bones,
        "attach_points": attach,
        "slots": slots,
        "expressions": expression_slots,
        "mouth_shapes": mouth_slots,
        "poses": poses,
        "pose_format": ("{rotations: {bone: degrees}, expression: name, "
                        "root_offset: [x, y]} — FK only; a pose names "
                        "library bones, it never redesigns the character"),
        "face_features_rule": FACE_FEATURES_RULE,
        "exactness_rule": EXACTNESS_RULE,
        "next_step": ("Host agent: generate each missing part from its "
                      "prompt (transparent PNG, exact style, face "
                      "features locked) and save it with save_asset_part; "
                      "previews re-render with real parts. Placeholder "
                      "previews prove the rig, not the art."),
    }
    write_json(rig_dir / "rig.json", rig)
    write_json(rig_dir / "poses.json", poses)
    previews = {}
    for pose_name in ("idle", "walk_contact_l", "point", "hold_prop"):
        out = rig_dir / "previews" / f"{pose_name}.png"
        render_pose_preview(rig, poses[pose_name], out,
                            asset_dir=Path(asset_dir))
        previews[pose_name] = f"rig2d/previews/{pose_name}.png"
    rig["previews"] = previews
    write_json(rig_dir / "rig.json", rig)
    return {"rig_path": "rig2d/rig.json", "bones": len(bones),
            "slots": len(slots), "expressions": len(expression_slots),
            "mouth_shapes": len(mouth_slots), "poses": list(poses),
            "previews": previews, "proportions": props}


def fk_positions(rig: dict, pose: dict) -> dict[str, tuple[float, float]]:
    """Forward kinematics: rest joints + cumulative bone rotations."""
    joints = {k: tuple(v) for k, v in rig["joints"].items()}
    rotations = (pose or {}).get("rotations") or {}
    root_off = (pose or {}).get("root_offset") or [0.0, 0.0]
    bones = rig["bones"]
    by_name = {b["name"]: b for b in bones}
    # cumulative angle per bone (ancestors first — bones are ordered so)
    cumulative: dict[str, float] = {}
    for bone in bones:
        parent_angle = cumulative.get(bone["parent"], 0.0)
        cumulative[bone["name"]] = parent_angle + float(
            rotations.get(bone["name"], 0.0))
    # joint parents: a joint moves with the bone that ends at it
    joint_bone = {b["tail_joint"]: b for b in bones}
    posed: dict[str, tuple[float, float]] = {}

    def place(joint: str) -> tuple[float, float]:
        if joint in posed:
            return posed[joint]
        bone = joint_bone.get(joint)
        if bone is None:                       # root
            posed[joint] = (joints[joint][0] + root_off[0],
                            joints[joint][1] + root_off[1])
            return posed[joint]
        head_pos = place(bone["head_joint"])
        # the head joint itself may be offset from its parent bone's tail
        # (e.g. shoulder off chest): keep that rest offset, rotated by the
        # parent bone's cumulative angle.
        parent = by_name.get(bone["parent"])
        if parent is not None:
            rest_off = (joints[bone["head_joint"]][0]
                        - joints[parent["tail_joint"]][0],
                        joints[bone["head_joint"]][1]
                        - joints[parent["tail_joint"]][1])
            if rest_off != (0.0, 0.0):
                ang = math.radians(cumulative[parent["name"]])
                rx = rest_off[0] * math.cos(ang) - rest_off[1] * math.sin(ang)
                ry = rest_off[0] * math.sin(ang) + rest_off[1] * math.cos(ang)
                anchor = place(parent["tail_joint"])
                head_pos = (anchor[0] + rx, anchor[1] + ry)
                posed[bone["head_joint"]] = head_pos
        vec = (joints[bone["tail_joint"]][0] - joints[bone["head_joint"]][0],
               joints[bone["tail_joint"]][1] - joints[bone["head_joint"]][1])
        ang = math.radians(cumulative[bone["name"]])
        rx = vec[0] * math.cos(ang) - vec[1] * math.sin(ang)
        ry = vec[0] * math.sin(ang) + vec[1] * math.cos(ang)
        posed[joint] = (head_pos[0] + rx, head_pos[1] + ry)
        return posed[joint]

    for joint in joints:
        place(joint)
    return posed


def render_pose_preview(rig: dict, pose: dict, out_path,
                        asset_dir: Path | None = None,
                        size: int = 640) -> Path:
    """Composite saved parts (or placeholder capsules) into a pose PNG.

    Placeholders are deliberate: the preview proves pivots/FK before any
    art exists. Real parts are pasted rotated around their bone pivot.
    """
    from PIL import Image, ImageDraw

    posed = fk_positions(rig, pose)
    img = Image.new("RGBA", (size, size), (245, 245, 245, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    pad = size * 0.08
    span = size - pad * 2

    def px(point):
        return (pad + point[0] * span, pad + point[1] * span)

    # ground line
    gy = px((0.5, 1.0))[1]
    draw.line([(pad * 0.4, gy), (size - pad * 0.4, gy)],
              fill=(180, 180, 180, 255), width=2)
    palette = ["#C75124", "#3F7A3A", "#5976AD", "#D9A62E", "#A51F2D",
               "#53D8E8", "#6B4630", "#7A8288"]
    slots = {s["slot"]: s for s in rig.get("slots", [])}
    bones = sorted(rig["bones"],
                   key=lambda b: (slots.get(b.get("slot") or "", {})
                                  .get("z_order", 0)))
    cumulative = {}
    rotations = (pose or {}).get("rotations") or {}
    for bone in rig["bones"]:
        cumulative[bone["name"]] = cumulative.get(bone["parent"], 0.0) \
            + float(rotations.get(bone["name"], 0.0))
    for i, bone in enumerate(bones):
        head = px(posed[bone["head_joint"]])
        tail = px(posed[bone["tail_joint"]])
        slot = slots.get(bone.get("slot") or "")
        part = None
        if slot and asset_dir is not None:
            candidate = Path(asset_dir) / slot["part_path"]
            if candidate.is_file():
                part = candidate
        if part is not None:
            piece = Image.open(part).convert("RGBA")
            w = max(8, int(slot["size"][0] * span))
            h = max(8, int(slot["size"][1] * span))
            piece = piece.resize((w, h))
            piece = piece.rotate(-cumulative[bone["name"]], expand=True,
                                 resample=Image.BILINEAR)
            mid = ((head[0] + tail[0]) / 2, (head[1] + tail[1]) / 2)
            img.alpha_composite(piece, (int(mid[0] - piece.width / 2),
                                        int(mid[1] - piece.height / 2)))
            draw = ImageDraw.Draw(img, "RGBA")
            continue
        colour = palette[i % len(palette)]
        rgb = tuple(int(colour[j:j + 2], 16) for j in (1, 3, 5))
        torso_w = rig["proportions"].get("shoulder_width", 0.24) * 0.98
        width = max(5, int(span * (torso_w if bone["name"] in
                                   ("spine", "chest", "hips") else 0.035)))
        if bone["name"] == "head":
            hw = rig["proportions"]["head_width"] * span / 2
            hh = rig["proportions"]["head_height"] * span / 2
            cx, cy = px(posed["head"])
            draw.ellipse([cx - hw, cy - hh, cx + hw, cy + hh],
                         fill=rgb + (215,), outline=(30, 30, 30, 255),
                         width=2)
        elif bone["name"] != "root":
            draw.line([head, tail], fill=rgb + (215,), width=width)
            r = width / 2
            draw.ellipse([tail[0] - r, tail[1] - r, tail[0] + r,
                          tail[1] + r], fill=rgb + (215,))
    for joint, point in posed.items():
        x, y = px(point)
        draw.ellipse([x - 3, y - 3, x + 3, y + 3],
                     fill=(20, 20, 20, 255))
    # prop attach marker
    if "wrist.R" in posed:
        x, y = px(posed["wrist.R"])
        draw.ellipse([x - 7, y - 7, x + 7, y + 7],
                     outline=(165, 31, 45, 255), width=2)
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(out_path)
    return out_path


# ------------------------------------------------------------------ 3D rig

def _joints_3d(p: dict, height_m: float = 1.7) -> dict[str, list[float]]:
    """Skeleton joints in metres, Blender axes: x right, y back, z up."""
    def z(y_down: float) -> float:
        return round((1.0 - y_down) * height_m, 4)
    joints2d = _rest_joints(p)
    joints = {}
    for name, (x, y) in joints2d.items():
        joints[name] = [round((x - 0.5) * height_m, 4), 0.0, z(y)]
    # arms slightly forward (T-pose-ish A-pose is the rest in 2D layout);
    # keep z from the 2D rest so proportions match the sheet.
    joints["head_top"][2] = round(height_m, 4)
    return joints


def build_rig3d(asset: dict, asset_dir: Path,
                height_m: float = 1.7) -> dict:
    if asset.get("type") != "character":
        raise PipelineError(
            f"make_rig3d needs a character asset, got "
            f"{asset.get('type')!r} ({asset.get('asset_id')}).")
    entry = asset.get("style_spec") or {}
    medium = (asset.get("medium") or {}).get("character_medium", "")
    props = proportions_model(entry, medium)
    joints = _joints_3d(props, height_m)
    rig_dir = Path(asset_dir) / "rig3d"
    (rig_dir / "refs").mkdir(parents=True, exist_ok=True)

    bones = []
    for name, parent, head_j, tail_j, _slot in _BONES_2D:
        bones.append({
            "name": name, "parent": parent,
            "head": joints[head_j], "tail": joints[tail_j],
            "length_m": round(math.dist(joints[head_j], joints[tail_j]), 4),
        })
    head_c = joints["head"]
    head_h_m = props["head_height"] * height_m
    face_anchors = {
        "eye.L": [round(-props["head_width"] * height_m * 0.18, 4),
                  round(-props["head_width"] * height_m * 0.42, 4),
                  round(head_c[2] + head_h_m * 0.08, 4)],
        "eye.R": [round(props["head_width"] * height_m * 0.18, 4),
                  round(-props["head_width"] * height_m * 0.42, 4),
                  round(head_c[2] + head_h_m * 0.08, 4)],
        "nose": [0.0, round(-props["head_width"] * height_m * 0.48, 4),
                 round(head_c[2] - head_h_m * 0.05, 4)],
        "mouth": [0.0, round(-props["head_width"] * height_m * 0.44, 4),
                  round(head_c[2] - head_h_m * 0.22, 4)],
        "mustache": [0.0, round(-props["head_width"] * height_m * 0.46, 4),
                     round(head_c[2] - head_h_m * 0.14, 4)],
        "glasses_bridge": [0.0,
                           round(-props["head_width"] * height_m * 0.46, 4),
                           round(head_c[2] + head_h_m * 0.10, 4)],
        "hat_attach": [0.0, 0.0, round(head_c[2] + head_h_m * 0.42, 4)],
        "hair_attach": [0.0, round(props["head_width"] * height_m * 0.2, 4),
                        round(head_c[2] + head_h_m * 0.3, 4)],
    }
    ik_chains = [
        {"name": "arm.L", "bones": ["upper_arm.L", "forearm.L"],
         "end_effector": "hand.L", "pole_offset": [0.0, 0.45, 0.0]},
        {"name": "arm.R", "bones": ["upper_arm.R", "forearm.R"],
         "end_effector": "hand.R", "pole_offset": [0.0, 0.45, 0.0]},
        {"name": "leg.L", "bones": ["thigh.L", "shin.L"],
         "end_effector": "foot.L", "pole_offset": [0.0, -0.5, 0.0]},
        {"name": "leg.R", "bones": ["thigh.R", "shin.R"],
         "end_effector": "foot.R", "pole_offset": [0.0, -0.5, 0.0]},
    ]
    # turnaround reference slots; copy panels registered on the asset
    panels = {p["panel_id"]: p for p in asset.get("panels", [])}
    refs = []
    for view, panel_id in (("front", "turnaround_front"),
                           ("three_quarter", "turnaround_3q"),
                           ("side", "turnaround_side"),
                           ("back", "turnaround_back"),
                           ("hero", "hero")):
        rel = f"rig3d/refs/{view}.png"
        panel = panels.get(panel_id) or {}
        src = Path(asset_dir) / panel.get("path", "") \
            if panel.get("path") else None
        exists = False
        if src is not None and src.is_file():
            shutil.copyfile(src, Path(asset_dir) / rel)
            exists = True
        refs.append({"view": view, "panel_id": panel_id, "path": rel,
                     "exists": exists})
    rig = {
        "version": 1, "kind": "rig3d",
        "asset_id": asset.get("asset_id"), "name": asset.get("name"),
        "height_m": height_m,
        "coordinate_system": "Blender: x right, y back, z up, metres; "
                             "character faces -y",
        "proportions": props,
        "joints": joints,
        "bones": bones,
        "ik_chains": ik_chains,
        "facial_anchors": face_anchors,
        "turnaround_refs": refs,
        "palette": asset.get("palette") or [],
        "honest_note": ("This package is the rig, proportions and "
                        "turnaround references. Modelling the exact 3D "
                        "character from the frames is the agent/artist "
                        "step in Blender — the script builds the armature "
                        "+ reference planes + optional blockout so that "
                        "model stays consistent; it does not magically "
                        "model the character."),
        "face_features_rule": FACE_FEATURES_RULE,
        "exactness_rule": EXACTNESS_RULE,
    }
    write_json(rig_dir / "rig.json", rig)
    script_name = f"build_{slugify(asset.get('name') or 'character')}_rig.py"
    (rig_dir / script_name).write_text(
        blender_character_script(asset, rig), encoding="utf-8")
    (rig_dir / "README.md").write_text(
        f"# {asset.get('name')} — 3D rig package\n\n"
        f"{rig['honest_note']}\n\n"
        "Run in free Blender:\n\n"
        f"    blender --background --python {script_name} -- "
        "--blockout\n\n"
        f"Outputs `{slugify(asset.get('name') or 'character')}.blend` and "
        "`.glb` beside the script. Reference planes load from `refs/` "
        "when those turnaround panels exist.\n",
        encoding="utf-8")
    return {"rig_path": "rig3d/rig.json",
            "blender_script": f"rig3d/{script_name}",
            "bones": len(bones), "ik_chains": [c["name"] for c in ik_chains],
            "facial_anchors": list(face_anchors),
            "turnaround_refs": refs, "proportions": props,
            "honest_note": rig["honest_note"]}


def blender_character_script(asset: dict, rig: dict) -> str:
    config = {
        "asset_id": rig["asset_id"], "name": rig["name"],
        "height_m": rig["height_m"], "bones": rig["bones"],
        "ik_chains": rig["ik_chains"],
        "facial_anchors": rig["facial_anchors"],
        "turnaround_refs": rig["turnaround_refs"],
        "palette": rig["palette"],
    }
    return '''#!/usr/bin/env python3
"""Blender rig builder for __NAME__ (generated by yt-style-cloner).

Free Blender only. Builds the armature with the library proportions,
IK target/pole empties, turnaround reference planes (when refs exist),
an optional blockout mesh, camera + light, then saves .blend and
exports .glb.

    blender --background --python __SCRIPT__ -- [--blockout] [--out DIR]

Honest scope: this builds the RIG and references. Modelling the exact
character mesh from the turnaround is the artist/agent step — the rig
and proportions keep that model consistent with the source sheet.
Face rule: every expression keeps the face features (mustache, hair,
glasses); facial anchors mark where those features attach.
"""
import json
import math
import os
import sys

CONFIG = json.loads(r\'\'\'__CONFIG__\'\'\')
SLUG = "".join(c if c.isalnum() else "_" for c in CONFIG["name"].lower())


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.dirname(os.path.abspath(__file__))
    blockout = "--blockout" in argv
    if "--out" in argv:
        out = argv[argv.index("--out") + 1]
    return out, blockout


def clear_scene(bpy):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.armatures,
                       bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def build_armature(bpy):
    arm_data = bpy.data.armatures.new(CONFIG["name"] + "_rig")
    arm_obj = bpy.data.objects.new(CONFIG["name"] + "_rig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    edit_bones = {}
    for bone in CONFIG["bones"]:
        eb = arm_data.edit_bones.new(bone["name"])
        eb.head = bone["head"]
        eb.tail = bone["tail"]
        if math.dist(bone["head"], bone["tail"]) < 0.01:
            eb.tail = [bone["head"][0], bone["head"][1],
                       bone["head"][2] + 0.05]
        edit_bones[bone["name"]] = eb
    for bone in CONFIG["bones"]:
        if bone["parent"] in edit_bones:
            edit_bones[bone["name"]].parent = edit_bones[bone["parent"]]
            edit_bones[bone["name"]].use_connect = False
    bpy.ops.object.mode_set(mode="POSE")
    return arm_obj


def add_ik(bpy, arm_obj):
    bones = {b["name"]: b for b in CONFIG["bones"]}
    for chain in CONFIG["ik_chains"]:
        end = bones[chain["bones"][-1]]["tail"]
        target = bpy.data.objects.new("IK_" + chain["name"], None)
        target.empty_display_type = "SPHERE"
        target.empty_display_size = 0.06
        target.location = end
        bpy.context.collection.objects.link(target)
        pole = bpy.data.objects.new("POLE_" + chain["name"], None)
        pole.empty_display_type = "PLAIN_AXES"
        pole.empty_display_size = 0.08
        mid = bones[chain["bones"][0]]["tail"]
        pole.location = [mid[i] + chain["pole_offset"][i] for i in range(3)]
        bpy.context.collection.objects.link(pole)
        pose_bone = arm_obj.pose.bones[chain["bones"][-1]]
        constraint = pose_bone.constraints.new(type="IK")
        constraint.target = target
        constraint.pole_target = pole
        constraint.chain_count = len(chain["bones"])
    bpy.ops.object.mode_set(mode="OBJECT")


def add_facial_anchors(bpy, arm_obj):
    for name, pos in CONFIG["facial_anchors"].items():
        empty = bpy.data.objects.new("anchor_" + name, None)
        empty.empty_display_type = "PLAIN_AXES"
        empty.empty_display_size = 0.03
        empty.location = pos
        bpy.context.collection.objects.link(empty)
        empty.parent = arm_obj
        empty.parent_type = "BONE"
        empty.parent_bone = "head"


def add_reference_planes(bpy, base_dir):
    height = CONFIG["height_m"]
    placements = {
        "front": ((0.0, 0.35, height / 2), (math.radians(90), 0, 0)),
        "back": ((0.0, -0.35, height / 2),
                 (math.radians(90), 0, math.radians(180))),
        "side": ((0.35, 0.0, height / 2),
                 (math.radians(90), 0, math.radians(90))),
        "three_quarter": ((-0.45, 0.3, height / 2),
                          (math.radians(90), 0, math.radians(-35))),
        "hero": ((-0.9, 0.35, height / 2), (math.radians(90), 0, 0)),
    }
    for ref in CONFIG["turnaround_refs"]:
        path = os.path.join(base_dir, ref["path"].split("/", 1)[-1]
                            if ref["path"].startswith("rig3d/")
                            else ref["path"])
        if not os.path.isfile(path):
            print("reference missing, skipped:", ref["view"], path)
            continue
        location, rotation = placements.get(
            ref["view"], ((0.0, 0.4, height / 2),
                          (math.radians(90), 0, 0)))
        bpy.ops.mesh.primitive_plane_add(size=height, location=location,
                                         rotation=rotation)
        plane = bpy.context.active_object
        plane.name = "ref_" + ref["view"]
        material = bpy.data.materials.new("ref_" + ref["view"])
        material.use_nodes = True
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        tex = nodes.new(type="ShaderNodeTexImage")
        tex.image = bpy.data.images.load(path)
        emission = nodes.new(type="ShaderNodeEmission")
        links.new(tex.outputs["Color"], emission.inputs["Color"])
        links.new(emission.outputs["Emission"],
                  nodes["Material Output"].inputs["Surface"])
        plane.data.materials.append(material)
        plane.display_type = "TEXTURED"


def _segment_object(bpy, name, head, tail, radius):
    mid = [(head[i] + tail[i]) / 2 for i in range(3)]
    length = max(math.dist(head, tail), 0.02)
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=length,
                                        location=mid)
    obj = bpy.context.active_object
    obj.name = name
    direction = [tail[i] - head[i] for i in range(3)]
    obj.rotation_mode = "QUATERNION"
    from mathutils import Vector
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(
        Vector(direction).normalized())
    return obj


def add_blockout(bpy, arm_obj):
    radii = {"head": 0.16, "chest": 0.17, "spine": 0.15, "hips": 0.15}
    for bone in CONFIG["bones"]:
        if bone["name"] in ("root", "neck"):
            continue
        radius = radii.get(bone["name"], 0.055)
        obj = _segment_object(bpy, "blockout_" + bone["name"],
                              bone["head"], bone["tail"], radius)
        obj.parent = arm_obj
        obj.parent_type = "BONE"
        obj.parent_bone = bone["name"]


def add_camera_light(bpy):
    height = CONFIG["height_m"]
    bpy.ops.object.camera_add(location=(0.0, -height * 2.2, height * 0.62),
                              rotation=(math.radians(88), 0, 0))
    bpy.context.scene.camera = bpy.context.active_object
    bpy.ops.object.light_add(type="SUN", location=(2.0, -2.0, 4.0),
                             rotation=(math.radians(50), 0,
                                       math.radians(35)))
    bpy.context.active_object.data.energy = 3.0


def main():
    import bpy
    out_dir, blockout = parse_args()
    base_dir = os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out_dir, exist_ok=True)
    clear_scene(bpy)
    arm_obj = build_armature(bpy)
    add_ik(bpy, arm_obj)
    add_facial_anchors(bpy, arm_obj)
    add_reference_planes(bpy, base_dir)
    if blockout:
        add_blockout(bpy, arm_obj)
    add_camera_light(bpy)
    blend_path = os.path.join(out_dir, SLUG + ".blend")
    glb_path = os.path.join(out_dir, SLUG + ".glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB")
    print("saved", blend_path)
    print("exported", glb_path)


if __name__ == "__main__":
    main()
'''.replace("__NAME__", str(asset.get("name") or "character")) \
   .replace("__SCRIPT__", f"build_{slugify(asset.get('name') or 'character')}_rig.py") \
   .replace("__CONFIG__", json.dumps(config))


# ------------------------------------------------------- environment + prop

def build_environment_package(asset: dict, asset_dir: Path,
                              lighting_spec: dict | None = None) -> dict:
    if asset.get("type") != "environment":
        raise PipelineError("Environment package needs an environment "
                            f"asset, got {asset.get('type')!r}.")
    entry = asset.get("style_spec") or {}
    env_dir = Path(asset_dir) / "environment"
    (env_dir / "layers").mkdir(parents=True, exist_ok=True)
    (env_dir / "prompts").mkdir(parents=True, exist_ok=True)
    layers = []
    for layer, factor, instruction in (
            ("background", 0.6,
             "Farthest plate only: sky/backdrop/distant set, no foreground "
             "objects, no characters."),
            ("midground", 1.0,
             "Main set plate at character depth: the architecture/ground "
             "the character stands in, no characters."),
            ("foreground", 1.25,
             "Nearest framing elements only (edges of frame), transparent "
             "centre so characters stay visible, no characters.")):
        rel = f"environment/layers/{layer}.png"
        prompt = _part_prompt(asset, f"{layer} parallax layer", instruction)
        (env_dir / "prompts" / f"{layer}_prompt.txt").write_text(
            prompt + "\n", encoding="utf-8")
        layers.append({"layer": layer, "parallax_factor": factor,
                       "path": rel,
                       "exists": (Path(asset_dir) / rel).is_file(),
                       "prompt_path": f"environment/prompts/{layer}_prompt.txt",
                       "prompt": prompt})
    package = {
        "version": 1, "kind": "environment_package",
        "asset_id": asset.get("asset_id"), "name": asset.get("name"),
        "medium": asset.get("medium"),
        "layers": layers,
        "camera": entry.get("camera_lens", ""),
        "lighting": lighting_spec or {},
        "lighting_variants": asset.get("lighting_variants") or [],
        "setting": entry.get("setting", ""),
        "architecture_and_props": entry.get("architecture_and_props", ""),
        "exactness_rule": EXACTNESS_RULE,
        "note": ("Layer plates are generated by the host agent from the "
                 "prompts and saved with save_asset_part; parallax "
                 "factors are starting points for 2D compositing. A flat "
                 "character stays flat in this environment if that is "
                 "how the source was — mediums route independently."),
    }
    branch = (asset.get("medium") or {}).get("environment_branch")
    if branch == "3d":
        script_name = f"build_{slugify(asset.get('name') or 'environment')}_blockout.py"
        (env_dir / script_name).write_text(
            blender_environment_script(asset, lighting_spec or {}),
            encoding="utf-8")
        package["blender_blockout_script"] = f"environment/{script_name}"
    write_json(env_dir / "environment.json", package)
    return package


def _set_pieces(entry: dict) -> list[str]:
    text = str(entry.get("architecture_and_props", ""))
    pieces = []
    for chunk in re.split(r"[,;]", text):
        name = re.sub(r"[^A-Za-z0-9 ]", "", chunk).strip()
        name = " ".join(name.split()[:4])
        if len(name) >= 3 and name.lower() not in (
                "and", "with", "the"):
            pieces.append(name)
        if len(pieces) >= 8:
            break
    return pieces or ["main set piece"]


def blender_environment_script(asset: dict, lighting_spec: dict) -> str:
    config = {
        "name": asset.get("name"), "asset_id": asset.get("asset_id"),
        "set_pieces": _set_pieces(asset.get("style_spec") or {}),
        "camera": (asset.get("style_spec") or {}).get("camera_lens", ""),
        "lighting": lighting_spec,
        "palette": asset.get("palette") or [],
    }
    return '''#!/usr/bin/env python3
"""Blender environment blockout for __NAME__ (generated, free Blender).

    blender --background --python __SCRIPT__ -- [--out DIR]

Stub by design: ground plane, named boxes for the key set pieces from
the spec, camera + sun/area lighting approximating the lighting spec.
The exact modelled set is the agent/artist step; this blockout locks
layout, scale and light direction so shots stay consistent.
"""
import json
import math
import os
import sys

CONFIG = json.loads(r\'\'\'__CONFIG__\'\'\')
SLUG = "".join(c if c.isalnum() else "_" for c in CONFIG["name"].lower())


def main():
    import bpy
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out_dir = os.path.dirname(os.path.abspath(__file__))
    if "--out" in argv:
        out_dir = argv[argv.index("--out") + 1]
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, 0))
    bpy.context.active_object.name = "ground"
    pieces = CONFIG["set_pieces"]
    for i, name in enumerate(pieces):
        angle = (i / max(len(pieces), 1)) * math.tau
        radius = 3.2 + (i % 3)
        height = 1.2 + (i % 4) * 0.7
        bpy.ops.mesh.primitive_cube_add(
            size=1.0,
            location=(math.cos(angle) * radius, math.sin(angle) * radius,
                      height / 2))
        box = bpy.context.active_object
        box.name = "set_" + "_".join(name.lower().split())
        box.scale = (1.4, 1.0, height)
        box.rotation_euler = (0, 0, -angle)
    bpy.ops.object.camera_add(location=(0.0, -9.0, 2.6),
                              rotation=(math.radians(84), 0, 0))
    bpy.context.scene.camera = bpy.context.active_object
    key = str(CONFIG["lighting"].get("key_light", "")).lower()
    warm = any(w in key for w in ("warm", "sunset", "golden", "lamp",
                                  "lantern"))
    bpy.ops.object.light_add(type="SUN", location=(4.0, -3.0, 6.0),
                             rotation=(math.radians(55), 0,
                                       math.radians(30)))
    sun = bpy.context.active_object
    sun.data.energy = 3.5
    sun.data.color = (1.0, 0.82, 0.62) if warm else (0.78, 0.86, 1.0)
    bpy.ops.object.light_add(type="AREA", location=(-4.0, -4.0, 3.0),
                             rotation=(math.radians(70), 0,
                                       math.radians(-40)))
    bpy.context.active_object.data.energy = 250.0
    blend_path = os.path.join(out_dir, SLUG + "_blockout.blend")
    glb_path = os.path.join(out_dir, SLUG + "_blockout.glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB")
    print("saved", blend_path)
    print("exported", glb_path)


if __name__ == "__main__":
    main()
'''.replace("__NAME__", str(asset.get("name") or "environment")) \
   .replace("__SCRIPT__",
            f"build_{slugify(asset.get('name') or 'environment')}_blockout.py") \
   .replace("__CONFIG__", json.dumps(config))


def build_prop_package(asset: dict, asset_dir: Path) -> dict:
    if asset.get("type") != "prop":
        raise PipelineError(f"Prop package needs a prop asset, got "
                            f"{asset.get('type')!r}.")
    prop_dir = Path(asset_dir) / "prop"
    (prop_dir / "variants").mkdir(parents=True, exist_ok=True)
    (prop_dir / "prompts").mkdir(parents=True, exist_ok=True)
    variants = []
    for variant, instruction in (
            ("held", "The prop in held/gripped angle, grip point visible, "
                     "ready to attach to prop_attach.R/L."),
            ("rest", "The prop at rest on the ground, three-quarter view."),
            ("detail", "Detail close-up of materials/markings, exact "
                       "colours.")):
        rel = f"prop/variants/{variant}.png"
        prompt = _part_prompt(asset, f"prop variant — {variant}", instruction)
        (prop_dir / "prompts" / f"{variant}_prompt.txt").write_text(
            prompt + "\n", encoding="utf-8")
        variants.append({"variant": variant, "path": rel,
                         "exists": (Path(asset_dir) / rel).is_file(),
                         "prompt": prompt})
    package = {
        "version": 1, "kind": "prop_package",
        "asset_id": asset.get("asset_id"), "name": asset.get("name"),
        "owner": (asset.get("style_spec") or {}).get("owner", ""),
        "attach_points": {
            "hand.R": "character rig prop_attach.R (grip)",
            "hand.L": "character rig prop_attach.L (grip)",
            "back": "character chest bone, offset behind torso",
            "ground_rest": "environment ground plane, rest variant",
        },
        "variants": variants,
        "exactness_rule": EXACTNESS_RULE,
    }
    write_json(prop_dir / "prop.json", package)
    return package
