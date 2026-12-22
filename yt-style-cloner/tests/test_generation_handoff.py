"""Muse generation handoff loop tests.

Samuel's division of labour: OpenCode/Copilot breaks videos into
frames (MCP, proven), Muse in chat generates character sheets /
environments / objects / lighting variants (day/night/snow/rain),
Samuel carries the zip both ways.
"""
import io
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "tests"))

import asset_library  # noqa: E402
import generation_handoff  # noqa: E402
from common import write_json  # noqa: E402
from config.schemas import validate_master_sheet  # noqa: E402
from sheet_set import build_sheet_manifest  # noqa: E402
from test_asset_library import SPEC, _png_bytes  # noqa: E402


def make_workspace(base: Path, spec=None) -> Path:
    (base / "01_raw_frames").mkdir(parents=True, exist_ok=True)
    (base / "02_metadata").mkdir(parents=True, exist_ok=True)
    from PIL import Image
    for i in range(3):
        Image.new("RGB", (320, 240), (40 + i * 40, 60, 90)).save(
            base / "01_raw_frames" / f"keyframe_{i:03d}.jpg")
    write_json(base / "02_metadata" / "master_sheet.json", spec or SPEC)
    write_json(base / "02_metadata" / "ingest_report.json", {
        "title": "Test", "channel": "Test", "source": "test",
        "scenes_detected": 3,
        "dominant_hex_palette": SPEC["lighting_spec"]
        ["dominant_hex_palette"],
        "clusters": [{"label": "location_01",
                      "keyframes": ["01_raw_frames/keyframe_000.jpg"]}],
        "keyframes": [{"keyframe": "01_raw_frames/keyframe_000.jpg"}],
    })
    # A fake source video that must never enter the pack.
    (base / "00_source").mkdir(exist_ok=True)
    (base / "00_source" / "video.mp4").write_bytes(b"not a real video")
    return base


class LightingVariantTests(unittest.TestCase):
    def test_default_variants_in_manifest_and_prompts(self):
        manifest = build_sheet_manifest(validate_master_sheet(SPEC), ROOT)
        self.assertEqual(manifest["lighting_variants"],
                         ["day", "night", "snow", "rain"])
        for kind in ("environment", "lighting"):
            sheet = next(s for s in manifest["sheets"]
                         if s["kind"] == kind)
            ids = [p["panel_id"] for p in sheet["panels"]]
            for variant in ("day", "night", "snow", "rain"):
                self.assertIn(f"lighting_{variant}", ids)
            snow = next(p for p in sheet["panels"]
                        if p["panel_id"] == "lighting_snow")
            self.assertEqual(snow["lighting_variant"], "snow")
            self.assertIn("same environment geometry", snow["prompt"])
            self.assertIn("ONLY the lighting and weather", snow["prompt"])
        character = next(s for s in manifest["sheets"]
                         if s["kind"] == "character")
        self.assertFalse(any(p["panel_id"].startswith("lighting_")
                             for p in character["panels"]))

    def test_variants_configurable_in_spec(self):
        spec = json.loads(json.dumps(SPEC))
        spec["lighting_variants"] = ["day", "sunset", "raining"]
        spec["environments"][0]["lighting_variants"] = ["night",
                                                        "golden hour"]
        manifest = build_sheet_manifest(validate_master_sheet(spec), ROOT)
        env = next(s for s in manifest["sheets"]
                   if s["kind"] == "environment")
        env_ids = [p["panel_id"] for p in env["panels"]]
        self.assertIn("lighting_night", env_ids)       # per-env wins
        self.assertIn("lighting_golden_hour", env_ids)
        self.assertNotIn("lighting_snow", env_ids)
        lighting = next(s for s in manifest["sheets"]
                        if s["kind"] == "lighting")
        light_ids = [p["panel_id"] for p in lighting["panels"]]
        self.assertIn("lighting_sunset", light_ids)    # top-level set
        self.assertIn("lighting_rain", light_ids)      # alias normalized

    def test_environment_asset_carries_variants(self):
        tmp = Path(tempfile.mkdtemp())
        ws = make_workspace(tmp / "ws")
        # Fabricate every panel so registration copies variant images.
        manifest = build_sheet_manifest(validate_master_sheet(SPEC), ws)
        for sheet in manifest["sheets"]:
            for panel in sheet["panels"]:
                dest = ws / panel["expected_image"]
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(_png_bytes())
        library = tmp / "library"
        asset_library.build_library("test-ws", library_dir=library,
                                    workspace_base=ws)
        env = asset_library.get_asset("German dugout HQ",
                                      library_dir=library)
        variants = {v["variant"]: v for v in env["lighting_variants"]}
        self.assertEqual(sorted(variants),
                         ["day", "night", "rain", "snow"])
        self.assertTrue(all(v["exists"] for v in variants.values()))
        self.assertTrue((Path(env["folder"])
                         / variants["snow"]["path"]).is_file())
        summary = next(a for a in asset_library.list_assets(
            library_dir=library)["assets"]
            if a["asset_id"] == env["asset_id"])
        self.assertIn("snow", summary["lighting_variants"])
        lighting = asset_library.get_asset("lighting_lighting",
                                           library_dir=library)
        self.assertEqual(len(lighting["lighting_variants"]), 4)
        character = asset_library.get_asset("German Officer",
                                            library_dir=library)
        self.assertEqual(character["lighting_variants"], [])


class HandoffTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.ws = make_workspace(self.tmp / "ws")

    def export(self):
        return generation_handoff.export_generation_pack(
            "test-ws", dest_path=self.tmp / "pack.zip",
            workspace_base=self.ws)

    def test_export_pack_contents_and_generate_me(self):
        result = self.export()
        self.assertFalse(result["source_video_included"])
        self.assertEqual(result["lighting_variants"],
                         ["day", "night", "snow", "rain"])
        with zipfile.ZipFile(result["zip_path"]) as zf:
            names = zf.namelist()
            generate_me = zf.read("GENERATE_ME.md").decode()
            pack = json.loads(zf.read("generation_pack.json"))
        for expected in ("GENERATE_ME.md", "generation_pack.json",
                         "master_sheet.json", "sheet_manifest.json",
                         "agent_task.md", "palette.json",
                         "keyframes/contact_sheet.jpg",
                         "keyframes/keyframe_000.jpg",
                         "VERIFICATION_NOTES_TEMPLATE.md"):
            self.assertIn(expected, names)
        self.assertFalse(any(n.endswith(".mp4") for n in names))
        self.assertTrue(any(n.startswith("prompts/") for n in names))
        # GENERATE_ME completeness: rules, hero-first, face features,
        # medium separation, variants, scoring, exact return format.
        for needle in ("mustache, hair, glasses", "Hero first",
                       "identity anchor", "medium are separate",
                       "lighting_day", "lighting_night", "lighting_snow",
                       "lighting_rain", "NOT EXACT", "pending-review",
                       "VERIFICATION_NOTES.md",
                       "panels/<sheet_id>/<panel_id>.png",
                       "test-ws-generated-panels.zip"):
            self.assertIn(needle, generate_me)
        for row in pack["panels"]:
            self.assertIn(row["return_path"], generate_me)
        self.assertEqual(pack["panels"], result["panels"])
        self.assertIn("GENERATE_ME.md", result["message_to_claude"])

    def test_import_roundtrip_missing_extra_and_pending_review(self):
        result = self.export()
        rows = result["panels"]
        return_zip = self.tmp / "return.zip"
        with zipfile.ZipFile(return_zip, "w") as zf:
            for row in rows[:-1]:  # one panel missing on purpose
                zf.writestr(row["return_path"], _png_bytes())
            zf.writestr("panels/character_wrong/hero-final-v2.png",
                        _png_bytes())  # renamed/extra
            zf.writestr(rows[0]["return_path"].replace(".png", ".jpg"),
                        _png_bytes())  # duplicate of first panel
            zf.writestr("notes.txt", "hello")  # extra non-image
            zf.writestr("VERIFICATION_NOTES.md",
                        "# scores\nhero: all 5, pass\n")
        imported = generation_handoff.import_generated_panels(
            "test-ws", return_zip, workspace_base=self.ws)
        self.assertEqual(imported["imported_count"], len(rows) - 1)
        self.assertEqual(imported["missing_from_return"],
                         [rows[-1]["return_path"]])
        self.assertEqual(len(imported["extra_or_renamed"]), 2)
        renamed = next(r for r in imported["extra_or_renamed"]
                       if "hero-final" in r["file"])
        self.assertTrue(renamed["suggestion"].endswith("/hero.png"))
        self.assertEqual(len(imported["duplicates"]), 1)
        # Stitched sheets exist; imported panels pending-review, no pass.
        self.assertTrue(imported["stitched_sheets"])
        for rel in imported["stitched_sheets"].values():
            self.assertTrue((self.ws / rel).is_file())
        summary = imported["verification_summary"]
        self.assertEqual(summary["pending_review"], len(rows) - 1)
        self.assertEqual(summary["pass"], 0)
        log = json.loads((self.ws / "02_metadata"
                          / "verification_log.json").read_text())
        hero = next(p for p in log["panels"] if p["panel_id"] == "hero")
        self.assertEqual(hero["status"], "pending_review")
        self.assertTrue(all(v is None for v in hero["scores"].values()))
        notes = Path(imported["verification_notes"]).read_text()
        self.assertIn("hero: all 5", notes)
        # Lighting variant panels landed at exact expected paths.
        env_sheet = next(s for s in json.loads(
            (self.ws / "03_reference_sheets"
             / "sheet_manifest.json").read_text())["sheets"]
            if s["kind"] == "environment")
        snow = next(p for p in env_sheet["panels"]
                    if p["panel_id"] == "lighting_snow")
        self.assertTrue((self.ws / snow["expected_image"]).is_file())

    def test_import_folder_and_traversal_rejected(self):
        result = self.export()
        folder = self.tmp / "return-folder"
        for row in result["panels"][:2]:
            dest = folder / row["return_path"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(_png_bytes())
        imported = generation_handoff.import_generated_panels(
            "test-ws", folder, workspace_base=self.ws)
        self.assertEqual(imported["imported_count"], 2)
        evil = self.tmp / "evil.zip"
        with zipfile.ZipFile(evil, "w") as zf:
            zf.writestr("../escape.png", _png_bytes())
            zf.writestr("panels/../../escape2.png", _png_bytes())
        imported = generation_handoff.import_generated_panels(
            "test-ws", evil, workspace_base=self.ws)
        self.assertEqual(imported["imported_count"], 0)
        self.assertEqual(len(imported["rejected"]), 2)
        self.assertFalse((self.tmp / "escape.png").exists())

    def test_mcp_handshake_27_tools_and_real_call(self):
        # Real call against the bundled sample workspace (export only;
        # dest in tmp so the sample is not polluted beyond manifest
        # refresh, which generate already performs).
        dest = self.tmp / "sample-pack.zip"
        msgs = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize",
             "params": {"protocolVersion": "2024-11-05",
                        "capabilities": {},
                        "clientInfo": {"name": "test", "version": "1"}}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call",
             "params": {"name": "export_generation_pack",
                        "arguments": {
                            "workspace_id": "sample-adventurer",
                            "dest_path": str(dest)}}},
        ]
        payload = "\n".join(json.dumps(m) for m in msgs) + "\n"
        out = subprocess.run([sys.executable, str(ROOT / "mcp_server.py")],
                             input=payload, capture_output=True,
                             text=True, timeout=60, cwd=ROOT)
        responses = [json.loads(line) for line in out.stdout.splitlines()
                     if line.strip()]
        tools = next(r for r in responses if r.get("id") == 2)
        names = [t["name"] for t in tools["result"]["tools"]]
        self.assertEqual(len(names), 27)
        self.assertIn("export_generation_pack", names)
        self.assertIn("import_generated_panels", names)
        call = next(r for r in responses if r.get("id") == 3)
        self.assertFalse(call["result"]["isError"], call)
        result = json.loads(call["result"]["content"][0]["text"])
        self.assertTrue(Path(result["zip_path"]).is_file())
        self.assertGreater(result["panel_count"], 0)
        self.assertEqual(result["lighting_variants"],
                         ["day", "night", "snow", "rain"])


if __name__ == "__main__":
    unittest.main()
