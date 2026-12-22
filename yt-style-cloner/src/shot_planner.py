"""Shot planner — animation picks from the asset library.

Given a shot description, resolve every character/environment/prop from
the library, FAIL LOUDLY on missing or unverified assets (never
regenerate identity silently — that is where consistency dies), and emit
a shot manifest + generation/render prompt locking identity anchors,
palette, medium routing, rig pose and environment layers.
"""
from __future__ import annotations

import json
from pathlib import Path

from common import PipelineError, read_json, slugify, write_json
from config.schemas import EXACTNESS_RULE, FACE_FEATURES_RULE
import asset_library
import rigs


def _gate(asset: dict, allow_unverified: bool, warnings: list) -> None:
    status = (asset.get("verification") or {}).get("status", "unverified")
    anchor = asset.get("identity_anchor") or {}
    problems = []
    if status != "verified":
        problems.append(f"verification status is {status!r}, not 'verified'")
    if asset.get("type") == "character" and not anchor.get("exists"):
        problems.append("identity-anchor hero panel is missing")
    if not problems:
        return
    message = (f"Asset {asset['asset_id']} ({asset['name']}) is not "
               f"shot-ready: {'; '.join(problems)}. Verify its panels "
               "against the source (verify_record) and rebuild the "
               "library, or pass allow_unverified=true to plan anyway "
               "with the shot flagged NOT EXACT / UNVERIFIED.")
    if not allow_unverified:
        raise PipelineError(message)
    warnings.append(message)


def _pose_for(asset: dict, folder: Path, pose_name: str) -> dict:
    rig_path = folder / "rig2d" / "rig.json"
    poses = rigs.starter_poses()
    if rig_path.is_file():
        poses = read_json(rig_path).get("poses") or poses
    if pose_name not in poses:
        raise PipelineError(
            f"Unknown pose {pose_name!r} for {asset['asset_id']}. "
            f"Available: {', '.join(sorted(poses))}. Add poses to "
            "rig2d/poses.json using library bone names.")
    return poses[pose_name]


def plan_shot(shot: dict, library_dir=None,
              allow_unverified: bool = False, write: bool = True) -> dict:
    if not isinstance(shot, dict):
        raise PipelineError("shot must be an object: {characters: [...], "
                            "environment: ..., action: ..., camera: ...}")
    root = asset_library.library_root(library_dir)
    warnings: list[str] = []
    shot_id = slugify(shot.get("shot_id") or shot.get("name")
                      or shot.get("action") or "shot")
    action = str(shot.get("action") or shot.get("description") or "")
    camera = str(shot.get("camera") or "eye-level medium shot")

    characters = []
    for item in shot.get("characters") or []:
        if isinstance(item, str):
            item = {"asset": item}
        ref = item.get("asset") or item.get("asset_id") or item.get("name")
        if not ref:
            raise PipelineError("Each character needs asset/asset_id/name.")
        asset = asset_library.resolve_asset(ref, root, asset_type="character")
        _gate(asset, allow_unverified, warnings)
        folder = asset_library._asset_dir(root, asset["asset_id"])
        pose_name = item.get("pose") or "idle"
        pose = _pose_for(asset, folder, pose_name)
        expression = item.get("expression") or pose.get("expression") \
            or "neutral"
        characters.append({
            "asset_id": asset["asset_id"], "name": asset["name"],
            "version": asset["version"],
            "identity_anchor": asset.get("identity_anchor"),
            "sheet": asset.get("sheet"),
            "palette": asset.get("palette"),
            "medium": asset.get("medium"),
            "style_spec": asset.get("style_spec"),
            "pose": pose_name, "pose_data": pose,
            "expression": expression,
            "position": item.get("position") or "centre frame",
            "verification_status":
                (asset.get("verification") or {}).get("status"),
            "rig2d": "rig2d/rig.json" if (folder / "rig2d/rig.json").is_file()
                     else None,
            "rig3d": "rig3d/rig.json" if (folder / "rig3d/rig.json").is_file()
                     else None,
            "folder": str(folder),
        })
    if not characters:
        raise PipelineError("Shot needs at least one character asset.")

    environment = None
    env_ref = shot.get("environment")
    if isinstance(env_ref, dict):
        env_ref = env_ref.get("asset") or env_ref.get("asset_id") \
            or env_ref.get("name")
    if env_ref:
        asset = asset_library.resolve_asset(env_ref, root,
                                            asset_type="environment")
        _gate(asset, allow_unverified, warnings)
        folder = asset_library._asset_dir(root, asset["asset_id"])
        env_package = asset.get("environment_package") or {}
        environment = {
            "asset_id": asset["asset_id"], "name": asset["name"],
            "version": asset["version"], "medium": asset.get("medium"),
            "palette": asset.get("palette"),
            "style_spec": asset.get("style_spec"),
            "layers": env_package.get("layers") or [],
            "camera_spec": env_package.get("camera") or "",
            "lighting": env_package.get("lighting") or {},
            "verification_status":
                (asset.get("verification") or {}).get("status"),
            "folder": str(folder),
        }

    props = []
    for item in shot.get("props") or []:
        if isinstance(item, str):
            item = {"asset": item}
        ref = item.get("asset") or item.get("asset_id") or item.get("name")
        asset = asset_library.resolve_asset(ref, root, asset_type="prop")
        _gate(asset, allow_unverified, warnings)
        props.append({
            "asset_id": asset["asset_id"], "name": asset["name"],
            "attach_to": item.get("attach_to") or "hand.R",
            "variant": item.get("variant") or "held",
            "palette": asset.get("palette"),
            "verification_status":
                (asset.get("verification") or {}).get("status"),
        })

    lighting = None
    if shot.get("lighting"):
        asset = asset_library.resolve_asset(shot["lighting"], root,
                                            asset_type="lighting")
        lighting = {"asset_id": asset["asset_id"],
                    "style_spec": asset.get("style_spec"),
                    "palette": asset.get("palette")}

    flagged = bool(warnings)
    manifest = {
        "version": 1, "shot_id": shot_id, "action": action,
        "camera": camera, "characters": characters,
        "environment": environment, "props": props, "lighting": lighting,
        "allow_unverified": allow_unverified,
        "flagged_not_exact": flagged,
        "warnings": warnings,
        "consistency_rule": ("Pick identity from the library: identity "
                             "anchors, palettes, medium routing and rig "
                             "poses below are locked. Do not redesign or "
                             "regenerate a character to fit the shot."),
        "face_features_rule": FACE_FEATURES_RULE,
        "exactness_rule": EXACTNESS_RULE,
    }
    manifest["prompt"] = _shot_prompt(manifest)
    if write:
        out_dir = root / "shots" / shot_id
        write_json(out_dir / "shot_manifest.json", manifest)
        (out_dir / "shot_prompt.txt").write_text(
            manifest["prompt"] + "\n", encoding="utf-8")
        manifest["manifest_path"] = str(out_dir / "shot_manifest.json")
        manifest["prompt_path"] = str(out_dir / "shot_prompt.txt")
    return manifest


def _shot_prompt(manifest: dict) -> str:
    lines = [
        f"ANIMATION SHOT {manifest['shot_id']}: {manifest['action']}",
        f"Camera: {manifest['camera']}.",
        "CONSISTENCY LOCK: every character/environment/prop below is "
        "picked from the asset library. Use the identity-anchor hero "
        "panel and sheet as locked references; do not redesign, "
        "re-proportion, simplify outfits, or convert mediums.",
    ]
    if manifest["flagged_not_exact"]:
        lines.append("WARNING — NOT EXACT / UNVERIFIED ASSETS IN THIS "
                     "SHOT: " + " | ".join(manifest["warnings"]))
    for char in manifest["characters"]:
        medium = char.get("medium") or {}
        lines += [
            "",
            f"CHARACTER {char['name']} (asset {char['asset_id']} "
            f"v{char['version']}, verification "
            f"{char['verification_status']}):",
            f"- Identity anchor: {(char.get('identity_anchor') or {}).get('path')} "
            f"in {char['folder']}; sheet: {(char.get('sheet') or {}).get('path')}",
            f"- Medium routing: character {medium.get('character_medium')} "
            f"({medium.get('character_branch')}) inside environment "
            f"{medium.get('environment_medium')} "
            f"({medium.get('environment_branch')})"
            + (" — HYBRID: a flat character stays flat in a 3D "
               "environment, exactly as in the source."
               if medium.get("hybrid") else "."),
            f"- Palette (exact): {', '.join(char.get('palette') or [])}",
            f"- Style spec: {json.dumps(char.get('style_spec') or {})}",
            f"- Rig pose {char['pose']!r}: rotations "
            f"{json.dumps(char['pose_data'].get('rotations') or {})} "
            f"(FK degrees on library bones; rig2d {char.get('rig2d')}, "
            f"rig3d {char.get('rig3d')})",
            f"- Expression: {char['expression']}. FACE RULE: "
            f"{FACE_FEATURES_RULE} — identical mustache, hair, glasses, "
            "hat, eyes, skin tone; only mouth/brows/eyelids change.",
            f"- Position: {char['position']}",
        ]
    env = manifest.get("environment")
    if env:
        layers = ", ".join(
            f"{layer['layer']} (parallax {layer['parallax_factor']}, "
            f"{layer['path']}, exists={layer['exists']})"
            for layer in env.get("layers") or [])
        lines += [
            "",
            f"ENVIRONMENT {env['name']} (asset {env['asset_id']} "
            f"v{env['version']}, verification "
            f"{env['verification_status']}):",
            f"- Style spec: {json.dumps(env.get('style_spec') or {})}",
            f"- Layers back-to-front: {layers or 'use sheet plate'}",
            f"- Camera spec: {env.get('camera_spec')}",
            f"- Lighting: {json.dumps(env.get('lighting') or {})}",
        ]
    for prop in manifest.get("props") or []:
        lines.append(
            f"PROP {prop['name']} (asset {prop['asset_id']}): "
            f"{prop['variant']} variant attached to {prop['attach_to']}, "
            f"palette {', '.join(prop.get('palette') or [])}.")
    if manifest.get("lighting"):
        lines.append(f"LIGHTING asset {manifest['lighting']['asset_id']}: "
                     f"{json.dumps(manifest['lighting'].get('style_spec') or {})}")
    lines += ["", EXACTNESS_RULE]
    return "\n".join(lines)
