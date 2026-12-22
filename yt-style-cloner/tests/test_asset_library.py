"""Asset library + rigging + shot planner + OpenCode host tests."""
import base64
import io
import json
import os
import py_compile
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

import asset_library  # noqa: E402
import rigs  # noqa: E402
import shot_planner  # noqa: E402
from common import PipelineError, write_json  # noqa: E402
from config.schemas import validate_master_sheet  # noqa: E402
from sheet_set import build_sheet_manifest  # noqa: E402

SPEC = {
    "character_medium": "stick_figure",
    "environment_medium": "3D_stylized",
    "character_spec": {
        "archetype": "WWI German officer",
        "proportions": "2.2 heads tall, oversized round head",
        "line_art": "thick black outline",
        "shading_style": "flat cel fills",
        "face_and_hair": "white face, thick black mustache",
        "outfit_and_accessories": "blue-grey tunic #5E6E7A, red collar "
                                  "#A51F2D, gold buttons #D9A62E",
    },
    "environment_spec": {
        "setting": "underground dugout HQ",
        "architecture_and_props": "plank walls, shelves, map table, "
                                  "hanging bulb",
        "camera_lens": "vertical close-up",
        "texture_detail": "wood grain",
    },
    "lighting_spec": {
        "key_light": "warm lantern key from upper right",
        "rim_and_fill": "soft fill",
        "shadow_quality": "soft shadows",
        "dominant_hex_palette": ["#372C35", "#A5AFC8", "#2E1A1A",
                                 "#5976AD", "#E9E4DD"],
    },
    "characters": [{
        "name": "German Officer",
        "archetype": "stern officer",
        "proportions": "2.2 heads tall, oversized round head, stick limbs",
        "face_features": "white round face, thick black downturned "
                         "mustache, dot eyes, no glasses",
        "outfit_and_accessories": "blue-grey tunic #5E6E7A, red collar "
                                  "#A51F2D, gold buttons #D9A62E, black "
                                  "pickelhaube #1E1E24",
        "signature_detail": "pickelhaube with gold spike",
        "expressions": ["neutral", "happy", "angry", "shocked"],
        "rendering_traits": "flat 2D stick figure in 3D environment",
        "source_keyframes": ["keyframe_008.jpg"],
    }],
    "environments": [{
        "name": "German dugout HQ",
        "setting": "underground dugout headquarters",
        "architecture_and_props": "plank walls, shelves, pinned papers, "
                                  "map table, hanging bulb",
        "camera_lens": "vertical interior close-up",
        "texture_detail": "wood grain planks",
        "rendering_traits": "3D stylized render, warm lamplight",
        "source_keyframes": ["keyframe_008.jpg"],
    }],
    "props": [{"name": "Lantern", "description": "warm glowing lantern "
                                                 "#D9A62E",
               "owner": "German Officer"}],
    "branding": {"present": False, "name": "", "description": ""},
}


def _png_bytes(colour=(90, 110, 122)):
    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGBA", (64, 64), colour + (255,)).save(buf, format="PNG")
    return buf.getvalue()


def make_workspace(base: Path, verified: bool = True) -> Path:
    (base / "02_metadata").mkdir(parents=True, exist_ok=True)
    (base / "03_reference_sheets").mkdir(parents=True, exist_ok=True)
    write_json(base / "02_metadata" / "master_sheet.json", SPEC)
    manifest = build_sheet_manifest(validate_master_sheet(SPEC), base)
    write_json(base / "03_reference_sheets" / "sheet_manifest.json",
               manifest)
    panels = []
    for sheet in manifest["sheets"]:
        for panel in sheet["panels"]:
            dest = base / panel["expected_image"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(_png_bytes())
            panels.append({
                "sheet_id": sheet["sheet_id"],
                "panel_id": panel["panel_id"],
                "status": "pass" if verified else "pending",
                "scores": {"face_features": 5, "proportions": 5,
                           "outfit": 5, "palette": 5, "line_shading": 5,
                           "medium": 5, "source_comparison": 5}
                if verified else None,
                "correction_note": "",
            })
        sheet_dest = base / sheet["output_image"]
        sheet_dest.parent.mkdir(parents=True, exist_ok=True)
        sheet_dest.write_bytes(_png_bytes((55, 44, 53)))
    write_json(base / "02_metadata" / "verification_log.json",
               {"version": 2, "panels": panels})
    return base


class AssetLibraryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.ws = make_workspace(self.tmp / "ws")
        self.library = self.tmp / "library"

    def build(self, verified=True):
        return asset_library.build_library(
            "test-ws", library_dir=self.library, workspace_base=self.ws)

    def test_registration_ids_stable_and_versioning(self):
        first = self.build()
        ids = [r["asset_id"] for r in first["registered"]]
        self.assertIn("character_german-officer", ids)
        self.assertIn("environment_german-dugout-hq", ids)
        self.assertIn("prop_lantern", ids)
        self.assertIn("lighting_lighting", ids)
        officer = asset_library.get_asset("German Officer",
                                          library_dir=self.library)
        self.assertEqual(officer["version"], 1)
        self.assertEqual(officer["verification"]["status"], "verified")
        self.assertTrue(officer["identity_anchor"]["exists"])
        self.assertIn("#A51F2D", officer["palette"])
        self.assertTrue(officer["medium"]["hybrid"])
        # rebuild unchanged: same ids, same version
        second = self.build()
        self.assertTrue(all(r["action"] == "unchanged"
                            for r in second["registered"]))
        self.assertEqual(asset_library.get_asset(
            "character_german-officer", library_dir=self.library)["version"],
            1)
        # change the spec: version bumps, old version archived
        spec = json.loads((self.ws / "02_metadata" / "master_sheet.json")
                          .read_text())
        spec["characters"][0]["outfit_and_accessories"] += " #123456"
        write_json(self.ws / "02_metadata" / "master_sheet.json", spec)
        self.build()
        officer = asset_library.get_asset("character_german-officer",
                                          library_dir=self.library)
        self.assertEqual(officer["version"], 2)
        self.assertTrue((Path(officer["folder"]) / "versions" / "v1.json")
                        .is_file())

    def test_search_list_get(self):
        self.build()
        self.assertEqual(asset_library.list_assets(
            library_dir=self.library, asset_type="character")["count"], 1)
        hits = asset_library.search_assets("officer",
                                           library_dir=self.library)
        self.assertTrue(any(a["asset_id"] == "character_german-officer"
                            for a in hits["assets"]))
        hits = asset_library.search_assets("", library_dir=self.library,
                                           medium="stick_figure")
        self.assertGreaterEqual(hits["count"], 1)
        with self.assertRaises(PipelineError):
            asset_library.get_asset("No Such Character",
                                    library_dir=self.library)

    def test_export_import_roundtrip(self):
        self.build()
        pack = self.tmp / "pack.zip"
        result = asset_library.export_pack(pack, library_dir=self.library)
        self.assertGreater(result["bytes"], 0)
        other = self.tmp / "other-library"
        imported = asset_library.import_pack(pack, library_dir=other)
        self.assertEqual(imported["asset_count"], result["asset_ids"]
                         .__len__())
        officer = asset_library.get_asset("German Officer",
                                          library_dir=other)
        self.assertTrue((Path(officer["folder"]) / "rig2d" / "rig.json")
                        .is_file())

    def test_rig2d_hierarchy_pivots_poses_preview(self):
        self.build()
        officer = asset_library.get_asset("German Officer",
                                          library_dir=self.library)
        rig = json.loads((Path(officer["folder"]) / "rig2d" / "rig.json")
                         .read_text())
        bones = {b["name"]: b for b in rig["bones"]}
        for name in ("root", "hips", "spine", "chest", "neck", "head",
                     "upper_arm.L", "forearm.R", "hand.R", "thigh.L",
                     "shin.R", "foot.L"):
            self.assertIn(name, bones)
            self.assertEqual(len(bones[name]["pivot"]), 2)
        self.assertEqual(bones["head"]["parent"], "neck")
        self.assertEqual(bones["forearm.R"]["parent"], "upper_arm.R")
        self.assertIn("prop_attach.R", rig["attach_points"])
        slot_names = [s["slot"] for s in rig["slots"]]
        self.assertIn("signature_prop", slot_names)
        head_slot = next(s for s in rig["slots"] if s["slot"] == "head")
        self.assertIn("mustache, hair, glasses", head_slot["prompt"])
        self.assertEqual(rig["proportions"]["head_units"], 2.2)
        for pose in ("idle", "walk_contact_l", "walk_passing",
                     "walk_contact_r", "point", "hold_prop"):
            self.assertIn(pose, rig["poses"])
        # FK moves the pointing hand up/right vs idle
        idle = rigs.fk_positions(rig, rig["poses"]["idle"])
        point = rigs.fk_positions(rig, rig["poses"]["point"])
        self.assertLess(point["wrist.R"][1], idle["wrist.R"][1])
        self.assertGreater(point["wrist.R"][0], idle["wrist.R"][0])
        # placeholder preview renders non-blank
        from PIL import Image
        preview = Path(officer["folder"]) / rig["previews"]["point"]
        img = Image.open(preview).convert("RGB")
        self.assertGreater(len(set(img.getdata())), 5)
        # saving a real part re-renders and marks the slot
        result = asset_library.save_asset_part(
            "German Officer", "head", data=_png_bytes((255, 255, 255)),
            library_dir=self.library)
        self.assertTrue((Path(officer["folder"]) / result["path"]).is_file())
        rig = json.loads((Path(officer["folder"]) / "rig2d" / "rig.json")
                         .read_text())
        self.assertTrue(next(s for s in rig["slots"]
                             if s["slot"] == "head")["part_exists"])

    def test_rig3d_scaling_and_blender_script_compiles(self):
        self.build()
        officer = asset_library.get_asset("German Officer",
                                          library_dir=self.library)
        rig = json.loads((Path(officer["folder"]) / "rig3d" / "rig.json")
                         .read_text())
        # 2.2 head-units at 1.7 m: head is big, total height exact
        self.assertAlmostEqual(rig["joints"]["head_top"][2], 1.7, places=3)
        head_h = rig["joints"]["head_top"][2] - rig["joints"]["neck"][2]
        self.assertAlmostEqual(head_h, 1.7 / 2.2, delta=0.02)
        self.assertEqual({c["name"] for c in rig["ik_chains"]},
                         {"arm.L", "arm.R", "leg.L", "leg.R"})
        for anchor in ("eye.L", "mustache", "glasses_bridge", "hat_attach"):
            self.assertIn(anchor, rig["facial_anchors"])
        self.assertTrue(all(r["exists"] for r in rig["turnaround_refs"]))
        scripts = list((Path(officer["folder"]) / "rig3d")
                       .glob("build_*_rig.py"))
        self.assertEqual(len(scripts), 1)
        py_compile.compile(str(scripts[0]), doraise=True)
        text = scripts[0].read_text()
        self.assertIn("export_scene.gltf", text)
        self.assertIn("save_as_mainfile", text)
        self.assertIn("does not magically", rig["honest_note"])

    def test_environment_layers_blockout_and_prop_package(self):
        self.build()
        env = asset_library.get_asset("German dugout HQ",
                                      library_dir=self.library)
        package = env["environment_package"]
        self.assertEqual([layer["layer"] for layer in package["layers"]],
                         ["background", "midground", "foreground"])
        self.assertIn("warm lantern", json.dumps(package["lighting"]))
        script = Path(env["folder"]) / package["blender_blockout_script"]
        py_compile.compile(str(script), doraise=True)
        self.assertIn('"map table"', script.read_text())
        self.assertIn('"set_" + "_".join(name.lower().split())',
                      script.read_text())
        prop = asset_library.get_asset("Lantern", library_dir=self.library)
        self.assertIn("hand.R", prop["prop_package"]["attach_points"])
        self.assertEqual([v["variant"]
                          for v in prop["prop_package"]["variants"]],
                         ["held", "rest", "detail"])

    def test_shot_planner_resolves_verified_and_locks_identity(self):
        self.build()
        manifest = shot_planner.plan_shot({
            "shot_id": "officer-points",
            "action": "points at the map",
            "camera": "vertical close-up",
            "characters": [{"asset": "German Officer", "pose": "point",
                            "expression": "angry"}],
            "environment": "German dugout HQ",
            "props": [{"asset": "Lantern", "attach_to": "hand.L"}],
        }, library_dir=self.library)
        self.assertFalse(manifest["flagged_not_exact"])
        self.assertIn("flat character stays flat", manifest["prompt"])
        self.assertIn("mustache, hair, glasses", manifest["prompt"])
        self.assertIn("#A51F2D", manifest["prompt"])
        self.assertTrue(Path(manifest["manifest_path"]).is_file())
        self.assertTrue(Path(manifest["prompt_path"]).is_file())

    def test_shot_planner_rejects_missing_and_unverified(self):
        self.build()
        with self.assertRaises(PipelineError):
            shot_planner.plan_shot({
                "characters": [{"asset": "British Tommy"}],
            }, library_dir=self.library)
        # unverified workspace: gate refuses, allow_unverified flags
        ws2 = make_workspace(self.tmp / "ws2", verified=False)
        library2 = self.tmp / "library2"
        asset_library.build_library("test-ws2", library_dir=library2,
                                    workspace_base=ws2)
        with self.assertRaises(PipelineError) as ctx:
            shot_planner.plan_shot({
                "characters": [{"asset": "German Officer"}],
                "environment": "German dugout HQ",
            }, library_dir=library2)
        self.assertIn("not shot-ready", str(ctx.exception))
        manifest = shot_planner.plan_shot({
            "characters": [{"asset": "German Officer"}],
            "environment": "German dugout HQ",
        }, library_dir=library2, allow_unverified=True)
        self.assertTrue(manifest["flagged_not_exact"])
        self.assertIn("NOT EXACT", manifest["prompt"])


class McpAndHostConfigTests(unittest.TestCase):
    def test_mcp_lists_new_tools_and_real_call(self):
        tmp = Path(tempfile.mkdtemp())
        ws = make_workspace(tmp / "ws")
        library = tmp / "library"
        asset_library.build_library("test-ws", library_dir=library,
                                    workspace_base=ws)
        env = dict(os.environ, YT_STYLE_CLONER_LIBRARY_DIR=str(library))
        messages = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize",
             "params": {"protocolVersion": "2024-11-05", "capabilities": {},
                        "clientInfo": {"name": "test", "version": "1"}}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call",
             "params": {"name": "search_assets",
                        "arguments": {"query": "officer"}}},
            {"jsonrpc": "2.0", "id": 4, "method": "tools/call",
             "params": {"name": "plan_shot",
                        "arguments": {
                            "action": "points",
                            "characters": [{"asset": "German Officer",
                                            "pose": "point"}],
                            "environment": "German dugout HQ"}}},
        ]
        proc = subprocess.run(
            [sys.executable, str(ROOT / "mcp_server.py")],
            input="\n".join(json.dumps(m) for m in messages) + "\n",
            capture_output=True, text=True, timeout=60, env=env)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        responses = [json.loads(line) for line in proc.stdout.splitlines()
                     if line.strip()]
        tools = responses[1]["result"]["tools"]
        names = [t["name"] for t in tools]
        self.assertEqual(len(names), 27)
        for name in ("build_asset_library", "list_assets", "search_assets",
                     "get_asset", "make_rig2d", "make_rig3d",
                     "save_asset_part", "plan_shot", "export_asset_pack",
                     "import_asset_pack"):
            self.assertIn(name, names)
        search = json.loads(responses[2]["result"]["content"][0]["text"])
        self.assertTrue(any(a["asset_id"] == "character_german-officer"
                            for a in search["assets"]))
        plan = json.loads(responses[3]["result"]["content"][0]["text"])
        self.assertFalse(plan["flagged_not_exact"])

    def test_opencode_config_shape_differs_from_antigravity(self):
        opencode = json.loads((ROOT / "opencode.json").read_text())
        self.assertNotIn("mcpServers", opencode)
        server = opencode["mcp"]["yt-style-cloner"]
        self.assertEqual(server["type"], "local")
        self.assertIsInstance(server["command"], list)
        self.assertTrue(server["command"][0].endswith(".venv/bin/python"))
        self.assertEqual(server["command"][1], "mcp_server.py")
        self.assertTrue(server["enabled"])
        self.assertGreaterEqual(server["timeout"], 60000)
        windows = json.loads(
            (ROOT / "opencode.windows.example.json").read_text())
        win_cmd = windows["mcp"]["yt-style-cloner"]["command"]
        self.assertIn(".venv\\Scripts\\python.exe", win_cmd[0])
        antigravity = json.loads((ROOT / "mcp_config.example.json")
                                 .read_text())
        self.assertIn("mcpServers", json.dumps(antigravity))
        self.assertNotIn("mcpServers", json.dumps(opencode))


if __name__ == "__main__":
    unittest.main()
