"""v2 tests: YouTube input, clustering, sheet set, exactness rules,
scored verification, report, synthetic hybrid end-to-end."""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from common import load_stage  # noqa: E402
from config.schemas import (EXACTNESS_RULE, FACE_FEATURES_RULE,  # noqa: E402
                            medium_branch, validate_master_sheet)
import youtube_input  # noqa: E402
from report import build_report  # noqa: E402
from sheet_set import (build_sheet_manifest, init_verification_log,  # noqa: E402
                       record_verification, write_agent_task)

ingest_mod = load_stage("01_ingest.py")
analyze_mod = load_stage("02_analyze.py")
generate_mod = load_stage("03_generate_sheets.py")

# Hybrid exactly like Samuel's screenshot: flat stick officer, 3D ship.
HYBRID_SHEET = {
    "character_medium": "stick_figure",
    "environment_medium": "3D_stylized",
    "character_spec": {
        "archetype": "stern officer", "proportions": "2.5 heads tall",
        "line_art": "uniform 4px solid black outline",
        "shading_style": "completely flat unshaded fills",
        "face_and_hair": "white round head, black mustache, glasses",
        "outfit_and_accessories": "navy officer uniform #1D3557, cap with gold badge #E9C46A"},
    "environment_spec": {
        "setting": "ship deck at sea", "architecture_and_props": "wooden deck, mast, railings",
        "camera_lens": "wide-angle 24mm, slight low angle",
        "texture_detail": "3D rendered wood grain, soft shadows"},
    "lighting_spec": {
        "key_light": "bright daylight sun from upper right, neutral temperature",
        "rim_and_fill": "sky-blue fill", "shadow_quality": "soft shadows on deck",
        "dominant_hex_palette": ["#1D3557", "#E9C46A", "#FFFFFF", "#8B5E34", "#87CEEB"]},
    "characters": [{
        "name": "The Officer", "archetype": "stern police officer",
        "proportions": "2.5 heads tall, stick-thin black limbs, oversized circular head",
        "face_features": "black mustache, no visible hair under cap, round glasses, dot eyes, skin #FFFFFF",
        "outfit_and_accessories": "navy uniform #1D3557, gold buttons, black belt",
        "signature_detail": "officer cap with gold winged badge",
        "rendering_traits": "flat 2D stick figure, uniform 4px black outline, "
                            "unshaded fills, simple dot eyes and line mouth",
        "expressions": ["neutral", "happy", "angry", "shocked"],
        "source_keyframes": ["keyframe_000.jpg", "keyframe_001.jpg"]}],
    "environments": [
        {"name": "Ship deck", "setting": "wooden ship deck, daytime",
         "architecture_and_props": "planks, mast, railings, sea and sky",
         "camera_lens": "24mm low angle", "texture_detail": "3D wood grain",
         "rendering_traits": "3D rendered environment, soft global illumination",
         "source_keyframes": ["keyframe_000.jpg"]},
        {"name": "Castle wall at night", "setting": "stone castle wall, night",
         "architecture_and_props": "battlements, torches, tower, moon",
         "camera_lens": "35mm eye-level", "texture_detail": "3D stone texture",
         "rendering_traits": "3D rendered, warm torch light vs blue night",
         "source_keyframes": ["keyframe_001.jpg"]}],
    "props": [{"name": "Officer cap", "description": "navy cap, gold badge #E9C46A",
               "owner": "The Officer"}],
    "branding": {"present": True, "name": "Rick's Clips",
                 "description": "white 3D block letter R, black outline, red background #E63946"},
}


class YoutubeInputTests(unittest.TestCase):
    def test_parse_all_kinds(self):
        cases = {
            "https://www.youtube.com/watch?v=abc123XYZ_-": "video",
            "https://youtu.be/abc123XYZ_-": "video",
            "https://www.youtube.com/shorts/abc123XYZ_-": "video",
            "youtube.com/watch?v=abc123XYZ_-": "video",
            "https://www.youtube.com/@RickClips": "channel_handle",
            "https://www.youtube.com/@RickClips/videos": "channel_handle",
            "@RickClips": "channel_handle",
            "https://www.youtube.com/channel/UCBR8-60-B28hp2BmDPdntcQ": "channel_id",
            "https://www.youtube.com/c/RickClips": "channel_url",
            "Rick's Clips": "channel_name",
        }
        for text, kind in cases.items():
            self.assertEqual(youtube_input.parse_youtube_input(text)["kind"],
                             kind, text)
        short = youtube_input.parse_youtube_input(
            "https://www.youtube.com/shorts/abc123XYZ_-")
        self.assertTrue(short["is_short"])
        with self.assertRaises(Exception):
            youtube_input.parse_youtube_input("https://example.com/video")

    def test_download_command_capped_1080(self):
        cmd = youtube_input.download_command(
            "https://www.youtube.com/watch?v=abc123XYZ_-", Path("/tmp/x"))
        joined = " ".join(cmd)
        self.assertIn("height<=1080", joined)
        self.assertIn("--no-playlist", joined)

    def test_channel_name_ranking_exact_first(self):
        candidates = [
            {"channel": "Unrelated", "handle": "@unrelated",
             "verified": True, "followers": 99_000_000},
            {"channel": "YouTube Music", "handle": "@YouTubeMusic",
             "verified": True, "followers": 50_000_000},
            {"channel": "YouTube", "handle": "@YouTube",
             "verified": True, "followers": 46_900_000},
        ]
        ranked = youtube_input.rank_channel_candidates("YouTube", candidates)
        self.assertEqual(ranked[0]["channel"], "YouTube")

    def test_resolve_channel_mocked_ytdlp(self):
        calls = []

        def runner(cmd):
            calls.append(cmd)
            joined = " ".join(cmd)
            if "results?search_query" in joined:
                payload = {"entries": [
                    {"id": "UCother", "title": "Other", "channel": "Other",
                     "channel_id": "UCother",
                     "channel_url": "https://www.youtube.com/channel/UCother",
                     "url": "https://www.youtube.com/channel/UCother",
                     "uploader_id": "@Other", "channel_is_verified": True,
                     "channel_follower_count": 999},
                    {"id": "UCrick", "title": "Rick's Clips",
                     "channel": "Rick's Clips", "channel_id": "UCrick",
                     "channel_url": "https://www.youtube.com/channel/UCrick",
                     "url": "https://www.youtube.com/channel/UCrick",
                     "uploader_id": "@RickClips",
                     "channel_is_verified": False,
                     "channel_follower_count": 10}]}
            else:
                payload = {"channel": "Rick's Clips", "entries": [
                    {"id": "vid12345678", "title": "Latest clip",
                     "url": "https://www.youtube.com/watch?v=vid12345678",
                     "duration": 42},
                    {"id": "vid87654321", "title": "Older clip",
                     "url": "https://www.youtube.com/watch?v=vid87654321",
                     "duration": 30}]}
            return SimpleNamespace(returncode=0, stdout=json.dumps(payload),
                                   stderr="")

        resolved = youtube_input.resolve_input("Rick's Clips", count=1,
                                               runner=runner)
        self.assertEqual(resolved["channel"]["channel"], "Rick's Clips")
        self.assertEqual(len(resolved["channel"]["candidates"]), 2)
        self.assertEqual(resolved["videos"][0]["video_id"], "vid12345678")
        self.assertTrue(any("--flat-playlist" in " ".join(c) for c in calls))


class ExactnessTests(unittest.TestCase):
    def test_open_style_descriptor_and_routing(self):
        for medium, branch in [("stick_figure", "2d"), ("pixel_art", "2d"),
                               ("paper_cutout", "2d"), ("anime_cel", "2d"),
                               ("voxel", "3d"), ("clay_stop_motion", "3d"),
                               ("3D_realistic", "3d"), ("2D_flat_vector", "2d")]:
            self.assertEqual(medium_branch(medium), branch, medium)
        sheet = validate_master_sheet(HYBRID_SHEET)
        self.assertTrue(sheet.is_hybrid)
        self.assertEqual(sheet.character_branch, "2d")
        self.assertEqual(sheet.environment_branch, "3d")
        self.assertTrue(sheet.has_branding)
        # Unknown style descriptor is accepted, not forced into a category.
        odd = json.loads(json.dumps(HYBRID_SHEET))
        odd["character_medium"] = "felt_puppet_stop_motion"
        self.assertEqual(validate_master_sheet(odd).character_branch, "3d")

    def test_exactness_rules_in_prompts_skill_and_checklist(self):
        for prompt in (ROOT / "prompts").glob("*.txt"):
            text = prompt.read_text()
            self.assertIn("EXACT REPRODUCTION", text, prompt.name)
            self.assertIn("no medium conversion", text, prompt.name)
        skill = (ROOT / ".agents/skills/youtube-style-cloner/SKILL.md").read_text()
        agents = (ROOT / "AGENTS.md").read_text()
        readme = (ROOT / "README.md").read_text()
        for doc in (skill, agents, readme):
            flat = " ".join(doc.split())
            self.assertIn("exactly how it was in the video", flat)
            self.assertIn(FACE_FEATURES_RULE, flat)
            self.assertIn("mustache, hair, glasses", flat)
        self.assertIn("identity anchor", skill)
        self.assertIn("NOT EXACT", skill)
        self.assertIn("owns or has permission", skill)

        sheet = validate_master_sheet(HYBRID_SHEET)
        manifest = build_sheet_manifest(sheet, ROOT)
        self.assertEqual(manifest["exactness_rule"], EXACTNESS_RULE)
        kinds = [s["kind"] for s in manifest["sheets"]]
        self.assertEqual(kinds, ["character", "environment", "environment",
                                 "lighting", "props", "branding"])
        character = manifest["sheets"][0]
        panel_ids = [p["panel_id"] for p in character["panels"]]
        self.assertEqual(panel_ids[0], "hero")
        self.assertIn("signature_detail", panel_ids)
        self.assertIn("palette_bar", panel_ids)
        hero = character["panels"][0]
        self.assertIsNone(hero["identity_anchor"])
        self.assertTrue(character["panels"][1]["identity_anchor"]
                        .endswith("hero.png"))
        for panel in character["panels"]:
            self.assertIn(FACE_FEATURES_RULE, panel["prompt"])
            self.assertIn("EXACT REPRODUCTION", panel["prompt"])
            self.assertIn("stick-thin black limbs", panel["prompt"])


class VerificationLogTests(unittest.TestCase):
    def test_scored_log_and_retry_cap(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            sheet = validate_master_sheet(HYBRID_SHEET)
            manifest = build_sheet_manifest(sheet, tmp)
            log = init_verification_log(tmp, manifest)
            self.assertGreater(log["summary"]["total"], 20)
            self.assertEqual(log["summary"]["pending"], log["summary"]["total"])

            log = record_verification(
                tmp, "character_the-officer", "hero", "pass",
                scores={"face_features": 5, "proportions": 5, "outfit": 5,
                        "palette": 4, "line_shading": 5, "medium": 5})
            entry = next(e for e in log["panels"] if e["panel_id"] == "hero")
            self.assertEqual(entry["status"], "pass")
            self.assertAlmostEqual(entry["score_average"], 4.83, places=2)

            # A low score overrides a claimed pass.
            log = record_verification(
                tmp, "character_the-officer", "expression_happy", "pass",
                scores={"face_features": 2})
            entry = next(e for e in log["panels"]
                         if e["panel_id"] == "expression_happy")
            self.assertEqual(entry["status"], "fail")
            self.assertEqual(entry["checks"]["face_features"], "fail")

            # Initial fail + 3 regenerations still failing = not_exact.
            for _ in range(3):
                log = record_verification(
                    tmp, "character_the-officer", "expression_happy", "fail",
                    correction_note="mustache missing",
                    scores={"face_features": 2})
            entry = next(e for e in log["panels"]
                         if e["panel_id"] == "expression_happy")
            self.assertEqual(entry["status"], "not_exact")
            self.assertEqual(log["summary"]["not_exact"], 1)
            self.assertFalse(log["summary"]["all_passed"])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


def _hybrid_frame(path: Path, bg_top, bg_bottom, cap_colour):
    """2D stick officer on a gradient '3D' background."""
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (480, 360))
    draw = ImageDraw.Draw(img)
    for y in range(360):
        ratio = y / 359
        colour = tuple(int(bg_top[i] + (bg_bottom[i] - bg_top[i]) * ratio)
                       for i in range(3))
        draw.line([(0, y), (480, y)], fill=colour)
    for x in range(0, 480, 48):  # deck planks / stone blocks
        draw.line([(x, 260), (x - 40, 360)], fill=(60, 40, 25), width=3)
    draw.rectangle([0, 260, 480, 360], outline=(60, 40, 25), width=2)
    # Stick officer: round white head, cap, mustache, glasses, navy body.
    draw.ellipse([195, 60, 285, 150], fill=(255, 255, 255),
                 outline=(0, 0, 0), width=4)
    draw.pieslice([190, 35, 290, 105], 180, 360, fill=cap_colour,
                  outline=(0, 0, 0), width=4)
    draw.ellipse([215, 95, 232, 112], outline=(0, 0, 0), width=3)
    draw.ellipse([248, 95, 265, 112], outline=(0, 0, 0), width=3)
    draw.arc([222, 118, 258, 140], 20, 160, fill=(0, 0, 0), width=5)
    draw.rectangle([215, 150, 265, 235], fill=(29, 53, 87),
                   outline=(0, 0, 0), width=4)
    draw.line([(215, 170), (175, 215)], fill=(0, 0, 0), width=5)
    draw.line([(265, 170), (305, 215)], fill=(0, 0, 0), width=5)
    draw.line([(228, 235), (222, 300)], fill=(0, 0, 0), width=5)
    draw.line([(252, 235), (258, 300)], fill=(0, 0, 0), width=5)
    img.save(path)
    return path


@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg required")
class SyntheticHybridEndToEndTests(unittest.TestCase):
    def test_hybrid_pipeline_to_report(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            frames = tmp / "frames"
            frames.mkdir()
            # Scene A: ship deck (day). Scene B: castle night. Scene A again
            # -> clustering must reunite the two ship keyframes.
            _hybrid_frame(frames / "f0.png", (135, 206, 235), (70, 110, 160),
                          (29, 53, 87))
            _hybrid_frame(frames / "f1.png", (135, 206, 235), (70, 110, 160),
                          (29, 53, 87))
            _hybrid_frame(frames / "f2.png", (15, 20, 60), (40, 35, 80),
                          (29, 53, 87))
            _hybrid_frame(frames / "f3.png", (15, 20, 60), (40, 35, 80),
                          (29, 53, 87))
            _hybrid_frame(frames / "f4.png", (135, 206, 235), (70, 110, 160),
                          (29, 53, 87))
            settings = {"ingest": {"sample_fps": 2.0, "max_candidates": 60,
                                   "max_keyframes": 12,
                                   "scene_threshold": 0.35,
                                   "cluster_threshold": 0.72,
                                   "crops_per_keyframe": 3,
                                   "min_sharpness": 5.0},
                        "output": {"workspace_dir": str(tmp / "workspace")}}
            report = ingest_mod.ingest(str(frames), settings=settings,
                                       video_id="hybrid")
            self.assertGreaterEqual(report["scenes_detected"], 3)
            self.assertEqual(len(report["clusters"]), 2,
                             [c["label"] for c in report["clusters"]])
            base = Path(report["workspace"])
            self.assertTrue((base / "agent_task.md").exists())
            self.assertTrue(list((base / "01_raw_frames" / "crops").glob("*.jpg")))
            self.assertTrue((base / "01_raw_frames" / "clusters"
                             / "location_01").is_dir())
            task = (base / "agent_task.md").read_text()
            self.assertIn("EXACT REPRODUCTION", task)
            self.assertIn(FACE_FEATURES_RULE, task)

            analyze_mod.analyze("hybrid", "manual", settings=settings)
            sheet_path = base / "02_metadata" / "master_sheet.json"
            sheet_path.write_text(json.dumps(HYBRID_SHEET), encoding="utf-8")
            validated = analyze_mod.analyze("hybrid", "validate",
                                            settings=settings)
            self.assertTrue(validated["hybrid"])

            generated = generate_mod.generate("hybrid", "none",
                                              settings=settings)
            self.assertEqual(generated["sheets"],
                             ["character_the-officer", "environment_ship-deck",
                              "environment_castle-wall-at-night", "lighting",
                              "props", "branding"])
            manifest = json.loads(Path(generated["manifest_path"]).read_text())
            self.assertIn("exactness_rule", manifest)
            for entry in manifest["sheets"]:
                for panel in entry["panels"]:
                    prompt_file = (base / "03_reference_sheets" / "prompts"
                                   / entry["sheet_id"]
                                   / f"{panel['panel_id']}_prompt.txt")
                    self.assertTrue(prompt_file.exists(), prompt_file)

            # Fake panels = copies of a keyframe, purely to test stitching
            # and report wiring (not presented as generated art).
            keyframe = Path(report["keyframes"][0]["keyframe"])
            from PIL import Image
            for entry in manifest["sheets"]:
                for panel in entry["panels"]:
                    dest = base / panel["expected_image"]
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    Image.open(keyframe).save(dest)
            generated = generate_mod.generate("hybrid", "none",
                                              settings=settings)
            self.assertIn("character_the-officer", generated["images"])
            with Image.open(generated["images"]["character_the-officer"]) as img:
                self.assertEqual(img.size, (1600, 1000))

            log = record_verification(
                base, "character_the-officer", "hero", "pass",
                scores={"face_features": 5, "proportions": 5, "outfit": 5,
                        "palette": 5, "line_shading": 5, "medium": 5})
            self.assertEqual(log["summary"]["pass"], 1)

            report_path = build_report("hybrid", settings=settings)
            html_text = report_path.read_text()
            self.assertIn("EXACT REPRODUCTION", html_text)
            self.assertIn("NOT EXACT", html_text)
            self.assertIn("face_features: 5", html_text)
            # Every local src/href in the report must resolve.
            refs = re.findall(r'(?:src|href)="([^"]+)"', html_text)
            self.assertTrue(refs)
            for ref in refs:
                if ref.startswith(("http://", "https://", "#")):
                    continue
                self.assertTrue((base / ref).exists(), ref)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
