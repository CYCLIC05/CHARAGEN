#!/usr/bin/env python3
"""Demo the final phase end-to-end, free and offline:

    python demo_asset_library.py [--library DIR]

Builds the asset library from the bundled sample-adventurer workspace
(and the Ricks Clips test workspace workspace/uvpU0esVoKc if present),
generates rig2d/rig3d packages + pose previews, shows the shot planner
REFUSING unverified assets, then plans one sample shot with
allow_unverified (flagged NOT EXACT, because those demo panels were
never scored pass) and exports an asset pack.

Nothing here needs keys or paid APIs. Blender scripts are generated and
compile-checked; running them needs free Blender installed.
"""
from __future__ import annotations

import argparse
import py_compile
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

import asset_library  # noqa: E402
import shot_planner  # noqa: E402
from common import PipelineError  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--library", default=str(ROOT / "asset_library_demo"))
    args = parser.parse_args()
    library = Path(args.library)

    workspaces = ["sample-adventurer"]
    if (ROOT / "workspace" / "uvpU0esVoKc").is_dir():
        workspaces.append("uvpU0esVoKc")
    for workspace_id in workspaces:
        result = asset_library.build_library(workspace_id,
                                             library_dir=library)
        print(f"\n== {workspace_id} -> {len(result['registered'])} assets ==")
        for row in result["registered"]:
            print(f"  {row['asset_id']} v{row['version']} "
                  f"[{row['action']}] verification="
                  f"{row['verification_status']}")

    officer = None
    try:
        officer = asset_library.get_asset("German Officer",
                                          library_dir=library)
    except PipelineError:
        pass
    character = officer or asset_library.get_asset(
        asset_library.list_assets(library_dir=library,
                                  asset_type="character")["assets"][0]
        ["asset_id"], library_dir=library)
    folder = Path(character["folder"])
    print(f"\nRig packages for {character['name']}:")
    print(f"  2D: {folder / 'rig2d' / 'rig.json'}")
    print(f"  previews: {sorted(p.name for p in (folder / 'rig2d' / 'previews').glob('*.png'))}")
    scripts = sorted((folder / "rig3d").glob("build_*_rig.py"))
    for script in scripts:
        py_compile.compile(str(script), doraise=True)
        print(f"  3D Blender script (compile-checked): {script}")

    shot = {
        "shot_id": "demo-shot",
        "action": f"{character['name']} points, determined",
        "camera": "vertical close-up, eye-level",
        "characters": [{"asset": character["asset_id"], "pose": "point",
                        "expression": "angry"}],
    }
    envs = asset_library.list_assets(library_dir=library,
                                     asset_type="environment")["assets"]
    if envs:
        shot["environment"] = envs[-1]["asset_id"]
    print("\nShot planner gate (demo assets are unverified on purpose):")
    try:
        shot_planner.plan_shot(shot, library_dir=library)
        print("  UNEXPECTED: planned without verification")
    except PipelineError as exc:
        print(f"  refused as designed: {exc}")
    manifest = shot_planner.plan_shot(shot, library_dir=library,
                                      allow_unverified=True)
    print(f"  planned with allow_unverified, flagged_not_exact="
          f"{manifest['flagged_not_exact']}")
    print(f"  manifest: {manifest['manifest_path']}")
    print(f"  prompt:   {manifest['prompt_path']}")

    pack = asset_library.export_pack(library.parent / "asset_pack_demo.zip",
                                     library_dir=library)
    print(f"\nAsset pack: {pack['zip_path']} ({pack['bytes']} bytes, "
          f"{len(pack['asset_ids'])} assets)")
    print("\nNext: verify panels pass, rebuild the library, and plan_shot "
          "will pick the assets without the NOT EXACT flag.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
