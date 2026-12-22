"""Unit + end-to-end tests for the no-API-key core. Run: python -m pytest tests/
or: python -m unittest discover tests"""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from common import (dominant_palette, histogram_similarity, load_stage,  # noqa: E402
                    render_prompt, sharpness, stitch_grid, unfilled_placeholders)
from config.schemas import (SchemaError, template_sheet, todo_fields,  # noqa: E402
                            validate_master_sheet)

ingest_mod = load_stage("01_ingest.py")
analyze_mod = load_stage("02_analyze.py")
generate_mod = load_stage("03_generate_sheets.py")
verify_mod = load_stage("04_verify.py")
variations_mod = load_stage("05_variations.py")

GOOD_SHEET = {
    "character_medium": "3D_stylized",
    "environment_medium": "2D_painted",
    "character_spec": {
        "archetype": "voxel adventurer", "proportions": "3 heads tall",
        "line_art": "none", "shading_style": "soft PBR subsurface",
        "face_and_hair": "green eyes, orange ponytail, skin #F2C49B",
        "outfit_and_accessories": "red scarf #C1272D, green tunic, cyan sword"},
    "environment_spec": {
        "setting": "painted forest clearing",
        "architecture_and_props": "flat trees, grass blocks",
        "camera_lens": "35mm eye-level", "texture_detail": "painterly flat"},
    "lighting_spec": {
        "key_light": "warm key from upper left", "rim_and_fill": "cool rim",
        "shadow_quality": "soft ambient occlusion",
        "dominant_hex_palette": ["#C1272D", "#3F7A3A", "#53D8E8"]},
}


def make_frame(path: Path, colour, detail=True):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (320, 240), colour)
    if detail:
        draw = ImageDraw.Draw(img)
        for x in range(0, 320, 16):
            draw.line([(x, 0), (x, 240)], fill=(0, 0, 0), width=2)
        draw.ellipse([110, 60, 210, 180], fill=(255, 255, 255), outline=(0, 0, 0), width=4)
    img.save(path)
    return path


class SchemaTests(unittest.TestCase):
    def test_good_sheet_and_hybrid_routing(self):
        sheet = validate_master_sheet(GOOD_SHEET)
        self.assertTrue(sheet.is_hybrid)
        self.assertEqual(sheet.character_branch, "3d")

    def test_bad_sheet_lists_all_errors(self):
        bad = {"character_medium": "", "environment_medium": "3D_stylized",
               "character_spec": {}, "environment_spec": {},
               "lighting_spec": {"dominant_hex_palette": ["red"]}}
        with self.assertRaises(SchemaError) as ctx:
            validate_master_sheet(bad)
        message = str(ctx.exception)
        self.assertIn("character_medium", message)
        self.assertIn("character_spec.archetype", message)
        self.assertIn("dominant_hex_palette", message)

    def test_template_has_todos(self):
        sheet = validate_master_sheet(template_sheet(["#112233"]))
        self.assertGreater(len(todo_fields(sheet)), 5)


class ImageCoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_sharpness_and_palette_and_stitch(self):
        sharp = make_frame(self.tmp / "sharp.png", (200, 40, 40))
        from PIL import Image, ImageFilter
        Image.open(sharp).filter(ImageFilter.GaussianBlur(6)).save(self.tmp / "blur.png")
        self.assertGreater(sharpness(sharp), sharpness(self.tmp / "blur.png"))

        palette = dominant_palette([sharp], colours=3)
        self.assertTrue(all(c.startswith("#") and len(c) == 7 for c in palette))

        grid = stitch_grid([sharp, sharp, sharp, sharp], self.tmp / "grid.png",
                           columns=2, cell=(100, 100), gap=10)
        with Image.open(grid) as img:
            self.assertEqual(img.size, (230, 230))
        self.assertAlmostEqual(histogram_similarity(sharp, sharp), 1.0, places=5)

    def test_prompt_rendering(self):
        template = ("{character_spec.proportions} | {dominant_hex_palette} | "
                    "{new_action_and_expression} | {missing.field}")
        rendered = render_prompt(template, GOOD_SHEET,
                                 extra={"new_action_and_expression": "running"})
        self.assertIn("3 heads tall", rendered)
        self.assertIn("#C1272D, #3F7A3A, #53D8E8", rendered)
        self.assertIn("running", rendered)
        self.assertEqual(unfilled_placeholders(rendered), ["missing.field"])


@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg required for video ingest test")
class EndToEndTests(unittest.TestCase):
    def test_synthetic_video_pipeline(self):
        tmp = Path(tempfile.mkdtemp())
        # Two 2-second colour scenes with a hard cut between them.
        video = tmp / "synthetic.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error",
             "-f", "lavfi", "-i", "color=c=red:s=320x240:r=10:d=2",
             "-f", "lavfi", "-i", "color=c=blue:s=320x240:r=10:d=2",
             "-filter_complex", "[0][1]concat=n=2:v=1:a=0",
             "-c:v", "libx264", "-pix_fmt", "yuv420p", str(video)],
            check=True)

        # Point the workspace at a temp dir via settings override.
        settings = {"ingest": {"sample_fps": 2.0, "max_candidates": 60,
                               "max_keyframes": 12, "scene_threshold": 0.35,
                               "min_sharpness": 5.0},
                    "output": {"workspace_dir": str(tmp / "workspace")}}
        # workspace_for joins PROJECT_ROOT / rel; an absolute rel wins in pathlib.
        report = ingest_mod.ingest(str(video), settings=settings, video_id="synthetic")
        self.assertGreaterEqual(report["scenes_detected"], 2)
        self.assertGreaterEqual(len(report["keyframes"]), 2)
        self.assertTrue(report["dominant_hex_palette"])

        result = analyze_mod.analyze("synthetic", "manual", settings=settings)
        self.assertTrue(Path(result["path"]).exists())
        self.assertTrue(result["todo_fields"])

        # Fill the sheet like a human/agent would, then validate + generate.
        Path(result["path"]).write_text(json.dumps(GOOD_SHEET), encoding="utf-8")
        validated = analyze_mod.analyze("synthetic", "validate", settings=settings)
        self.assertEqual(validated["todo_fields"], [])
        self.assertTrue(validated["hybrid"])

        generated = generate_mod.generate("synthetic", "none", settings=settings)
        self.assertEqual(generated["character_branch"], "3d")
        self.assertEqual(generated["environment_branch"], "2d")
        prompt_text = Path(generated["prompt_paths"]["character_sheet"]).read_text()
        self.assertIn("3 heads tall", prompt_text)
        self.assertTrue(Path(generated["images"]["keyframe_contact_sheet"]).exists())

        manifest = variations_mod.variations(
            "synthetic", ["running, laughing"], settings=settings)
        variation_prompt = Path(manifest["variations"][0]["prompt_path"]).read_text()
        self.assertIn("running, laughing", variation_prompt)
        self.assertIn("hybrid contrast", variation_prompt)

        keyframe = report["keyframes"][0]["keyframe"]
        verified = verify_mod.verify("synthetic", keyframe, settings=settings)
        self.assertEqual(verified["metric"], "histogram")
        self.assertAlmostEqual(verified["score"], 1.0, places=4)
        self.assertTrue(verified["passed"])
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
