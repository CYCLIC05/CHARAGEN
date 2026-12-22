# Agent task — YouTube Style Cloner

You (the Antigravity agent) are the vision model and the image generator for this run. No external API keys are needed. Follow `.agents/skills/youtube-style-cloner/SKILL.md` in the project root.

**TOP RULE — EXACT REPRODUCTION: generate the sheet exactly how it was in the video, for any animation style it sees. No beautifying, no proportion changes, no outfit simplification, no medium conversion (a flat stick character stays flat even inside a 3D environment). Capture and obey the exact rendering traits: proportions in head-units, line weight and colour, shading model, texture/grain, eye and mouth construction, face features (mustache, hair, glasses, hat), outfit details and exact hex colours, environment construction, lighting direction, temperature and shadow hardness. Use multiple source keyframes per character/location as references, generate the hero panel first, verify it against the source, and lock it as the identity anchor for every other panel.**

Exact reproduction is for videos Samuel owns or has permission to use.

- Source: /home/hatch/workspace/your_files/character-sheet/character-sheet.webp
- Workspace: `sample-adventurer/` (this folder)
- Scenes detected: 1 · keyframes kept: 1
- Palette: #F6F5F3 #E6E1DC #998E85 #2D221E #5B5C59

## 1. Look at the keyframes and identify

View every image in `01_raw_frames/` (and the character-crop candidates in `01_raw_frames/crops/`). Identify:

- every recurring character (name/role, proportions, face features,
  outfit + hex colours, signature detail, expressions seen)
- every recurring location (name, setting, architecture/props,
  camera, textures) — note the cluster label for each
- recurring props and who carries them
- channel logo/branding, only if it actually appears
- character medium and environment medium INDEPENDENTLY, as open style descriptors for ANY animation style (stick figure, pixel art, voxel, clay/stop-motion, paper cutout, anime cel, 2D, 3D, hybrid character-vs-environment) plus exact rendering_traits: proportions in head-units, line weight/colour, shading model, texture/grain, eye/mouth construction, face features (mustache, hair, glasses, hat), outfit hex colours, environment construction, lighting direction/temperature/shadow hardness

## 2. Fill the spec

Write your findings into `02_metadata/master_sheet.json` following `prompts/01_vlm_analyzer.txt` (characters[], environments[], props[], branding). Then validate:

```bash
python main.py analyze sample-adventurer --provider validate
python main.py generate sample-adventurer
```

## 3. Generate the sheets

`generate` has rendered a prompt per panel under `03_reference_sheets/prompts/`. For each panel below:

1. Read the panel prompt file.
2. Generate the HERO panel first for each character, verify it against the source (step 4), and lock it as the identity anchor: attach BOTH the source keyframes (use several, varied poses/angles) AND the verified hero as references for every other panel.
3. Generate each panel image with your built-in image generation, attaching the listed source keyframe(s) as reference.
4. Save it at the exact expected path.

### young voxel adventurer hero — character sheet  (`character_young-voxel-adventurer-hero`)

- Finished sheet: `03_reference_sheets/character_young-voxel-adventurer-hero_sheet.png`
- `hero` (Hero pose): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/hero_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/hero.png`
- `turnaround_front` (Turnaround — front): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/turnaround_front_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/turnaround_front.png`
- `turnaround_3q` (Turnaround — 3/4): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/turnaround_3q_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/turnaround_3q.png`
- `turnaround_side` (Turnaround — side profile): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/turnaround_side_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/turnaround_side.png`
- `turnaround_back` (Turnaround — back): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/turnaround_back_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/turnaround_back.png`
- `expression_neutral` (Expression — neutral): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/expression_neutral_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/expression_neutral.png`
- `expression_happy` (Expression — happy): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/expression_happy_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/expression_happy.png`
- `expression_angry` (Expression — angry): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/expression_angry_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/expression_angry.png`
- `expression_shocked` (Expression — shocked): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/expression_shocked_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/expression_shocked.png`
- `signature_detail` (Signature detail close-up): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/signature_detail_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/signature_detail.png`
- `palette_bar` (Palette bar): prompt `03_reference_sheets/prompts/character_young-voxel-adventurer-hero/palette_bar_prompt.txt` → save to `03_reference_sheets/panels/character_young-voxel-adventurer-hero/palette_bar.png`

### neutral studio backdrop — environment sheet  (`environment_neutral-studio-backdrop`)

- Finished sheet: `03_reference_sheets/environment_neutral-studio-backdrop_sheet.png`
- `empty_plate` (Empty environment plate): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/empty_plate_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/empty_plate.png`
- `angle_wide` (Wide establishing angle): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/angle_wide_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/angle_wide.png`
- `angle_close` (Close detail angle): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/angle_close_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/angle_close.png`
- `angle_reverse` (Reverse angle): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/angle_reverse_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/angle_reverse.png`
- `lighting_day` (Lighting variant — day): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/lighting_day_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/lighting_day.png`
- `lighting_night` (Lighting variant — night): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/lighting_night_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/lighting_night.png`
- `lighting_snow` (Lighting variant — snow): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/lighting_snow_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/lighting_snow.png`
- `lighting_rain` (Lighting variant — rain): prompt `03_reference_sheets/prompts/environment_neutral-studio-backdrop/lighting_rain_prompt.txt` → save to `03_reference_sheets/panels/environment_neutral-studio-backdrop/lighting_rain.png`

### Lighting sheet  (`lighting`)

- Finished sheet: `03_reference_sheets/lighting_sheet.png`
- `key_only` (Key light only): prompt `03_reference_sheets/prompts/lighting/key_only_prompt.txt` → save to `03_reference_sheets/panels/lighting/key_only.png`
- `key_fill` (Key + fill): prompt `03_reference_sheets/prompts/lighting/key_fill_prompt.txt` → save to `03_reference_sheets/panels/lighting/key_fill.png`
- `full_lighting` (Full lighting with rim): prompt `03_reference_sheets/prompts/lighting/full_lighting_prompt.txt` → save to `03_reference_sheets/panels/lighting/full_lighting.png`
- `palette_groups` (Palette groups): prompt `03_reference_sheets/prompts/lighting/palette_groups_prompt.txt` → save to `03_reference_sheets/panels/lighting/palette_groups.png`
- `lighting_day` (Lighting variant — day): prompt `03_reference_sheets/prompts/lighting/lighting_day_prompt.txt` → save to `03_reference_sheets/panels/lighting/lighting_day.png`
- `lighting_night` (Lighting variant — night): prompt `03_reference_sheets/prompts/lighting/lighting_night_prompt.txt` → save to `03_reference_sheets/panels/lighting/lighting_night.png`
- `lighting_snow` (Lighting variant — snow): prompt `03_reference_sheets/prompts/lighting/lighting_snow_prompt.txt` → save to `03_reference_sheets/panels/lighting/lighting_snow.png`
- `lighting_rain` (Lighting variant — rain): prompt `03_reference_sheets/prompts/lighting/lighting_rain_prompt.txt` → save to `03_reference_sheets/panels/lighting/lighting_rain.png`

When all panels for a character exist, re-run `python main.py generate sample-adventurer` — it stitches them into the screenshot layout (hero left, turnaround top-right, expressions middle-right, signature detail + palette bottom-right).

## 4. Verify every panel against the source (tightened check)

Rule: **every expression keeps the face features (mustache, hair, glasses)** — identical mustache, hair, glasses, eyes and skin tone in every panel; only mouth, brows and eyelids change between expressions.

For EACH panel, view it side by side with its source keyframe and SCORE every check 0-5 (5 = indistinguishable from the source): face features, proportions, outfit, palette, line/shading, medium (2D/3D/hybrid preserved, no medium conversion). A panel passes only when every check scores >= 4. Record the verdict with scores:

```bash
python main.py verify-log sample-adventurer record --sheet <sheet_id> --panel <panel_id> --status pass --score face_features=5 --score proportions=5 --score outfit=5 --score palette=4 --score line_shading=5 --score medium=5
python main.py verify-log sample-adventurer record --sheet <sheet_id> --panel <panel_id> --status fail --correction "what drifted and what to fix"
```

On fail: regenerate ONLY that panel with a correction note naming the exact drift (e.g. 'mustache missing, proportions stretched to 4 heads, cap badge simplified') appended to its prompt, re-check, and log the new attempt — up to 3 regenerations. A panel still failing after the cap is flagged NOT EXACT in report.html; never silently accept drift. Do not accept a panel you have not compared with the source.

## 5. Save and exit cleanly

```bash
python main.py report sample-adventurer
python main.py verify-log sample-adventurer status
```

Open `report.html` to show Samuel the canvas: source keyframes beside the generated sheets, palette, spec and verification log. Summarise what passed, what was regenerated, and anything still pending — then stop. Do not start variations unless asked.
