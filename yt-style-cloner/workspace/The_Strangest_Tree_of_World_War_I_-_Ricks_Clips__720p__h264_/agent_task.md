# Agent task — YouTube Style Cloner

You (the Antigravity agent) are the vision model and the image generator for this run. No external API keys are needed. Follow `.agents/skills/youtube-style-cloner/SKILL.md` in the project root.

**TOP RULE — EXACT REPRODUCTION: generate the sheet exactly how it was in the video, for any animation style it sees. No beautifying, no proportion changes, no outfit simplification, no medium conversion (a flat stick character stays flat even inside a 3D environment). Capture and obey the exact rendering traits: proportions in head-units, line weight and colour, shading model, texture/grain, eye and mouth construction, face features (mustache, hair, glasses, hat), outfit details and exact hex colours, environment construction, lighting direction, temperature and shadow hardness. Use multiple source keyframes per character/location as references, generate the hero panel first, verify it against the source, and lock it as the identity anchor for every other panel.**

Exact reproduction is for videos Samuel owns or has permission to use.

- Source: C:\Users\OWNER\Downloads\The Strangest Tree of World War I - Ricks Clips (720p, h264).mp4
- Workspace: `The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_/` (this folder)
- Scenes detected: 14 · keyframes kept: 12
- Palette: #392E38 #311B1C #EEE5D7 #AB7E57 #AEB5C9

## 1. Look at the keyframes and identify

Keyframes are clustered by recurring location:

- **location_01** (`01_raw_frames/clusters/location_01/`): keyframe_000.jpg, keyframe_001.jpg, keyframe_002.jpg, keyframe_003.jpg, keyframe_004.jpg, keyframe_006.jpg, keyframe_007.jpg, keyframe_008.jpg, keyframe_010.jpg, keyframe_011.jpg
- **location_02** (`01_raw_frames/clusters/location_02/`): keyframe_005.jpg
- **location_03** (`01_raw_frames/clusters/location_03/`): keyframe_009.jpg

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
python main.py analyze The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_ --provider validate
python main.py generate The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_
```

## 3. Generate the sheets

`generate` has rendered a prompt per panel under `03_reference_sheets/prompts/`. For each panel below:

1. Read the panel prompt file.
2. Generate the HERO panel first for each character, verify it against the source (step 4), and lock it as the identity anchor: attach BOTH the source keyframes (use several, varied poses/angles) AND the verified hero as references for every other panel.
3. Generate each panel image with your built-in image generation, attaching the listed source keyframe(s) as reference.
4. Save it at the exact expected path.

### Mustached spiked-helmet commander — character sheet  (`character_mustached-spiked-helmet-commander`)

- Finished sheet: `03_reference_sheets/character_mustached-spiked-helmet-commander_sheet.png`
- Source keyframes: keyframe_007.jpg, keyframe_008.jpg, keyframe_009.jpg, keyframe_011.jpg
- `hero` (Hero pose): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/hero_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/hero.png`
- `turnaround_front` (Turnaround — front): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/turnaround_front_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/turnaround_front.png`
- `turnaround_3q` (Turnaround — 3/4): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/turnaround_3q_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/turnaround_3q.png`
- `turnaround_side` (Turnaround — side profile): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/turnaround_side_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/turnaround_side.png`
- `turnaround_back` (Turnaround — back): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/turnaround_back_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/turnaround_back.png`
- `expression_neutral` (Expression — neutral): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/expression_neutral_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/expression_neutral.png`
- `expression_happy` (Expression — happy): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/expression_happy_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/expression_happy.png`
- `expression_angry` (Expression — angry): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/expression_angry_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/expression_angry.png`
- `expression_shocked` (Expression — shocked): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/expression_shocked_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/expression_shocked.png`
- `signature_detail` (Signature detail close-up): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/signature_detail_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/signature_detail.png`
- `palette_bar` (Palette bar): prompt `03_reference_sheets/prompts/character_mustached-spiked-helmet-commander/palette_bar_prompt.txt` → save to `03_reference_sheets/panels/character_mustached-spiked-helmet-commander/palette_bar.png`

### Trench patrol soldiers — character sheet  (`character_trench-patrol-soldiers`)

- Finished sheet: `03_reference_sheets/character_trench-patrol-soldiers_sheet.png`
- Source keyframes: keyframe_001.jpg, keyframe_002.jpg, keyframe_003.jpg, keyframe_004.jpg, keyframe_006.jpg, keyframe_008.jpg
- `hero` (Hero pose): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/hero_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/hero.png`
- `turnaround_front` (Turnaround — front): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/turnaround_front_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/turnaround_front.png`
- `turnaround_3q` (Turnaround — 3/4): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/turnaround_3q_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/turnaround_3q.png`
- `turnaround_side` (Turnaround — side profile): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/turnaround_side_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/turnaround_side.png`
- `turnaround_back` (Turnaround — back): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/turnaround_back_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/turnaround_back.png`
- `expression_neutral` (Expression — neutral): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/expression_neutral_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/expression_neutral.png`
- `expression_happy` (Expression — happy): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/expression_happy_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/expression_happy.png`
- `expression_angry` (Expression — angry): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/expression_angry_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/expression_angry.png`
- `expression_shocked` (Expression — shocked): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/expression_shocked_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/expression_shocked.png`
- `signature_detail` (Signature detail close-up): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/signature_detail_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/signature_detail.png`
- `palette_bar` (Palette bar): prompt `03_reference_sheets/prompts/character_trench-patrol-soldiers/palette_bar_prompt.txt` → save to `03_reference_sheets/panels/character_trench-patrol-soldiers/palette_bar.png`

### Sword-bearing olive-uniform soldier — character sheet  (`character_sword-bearing-olive-uniform-soldier`)

- Finished sheet: `03_reference_sheets/character_sword-bearing-olive-uniform-soldier_sheet.png`
- Source keyframes: keyframe_000.jpg
- `hero` (Hero pose): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/hero_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/hero.png`
- `turnaround_front` (Turnaround — front): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/turnaround_front_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/turnaround_front.png`
- `turnaround_3q` (Turnaround — 3/4): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/turnaround_3q_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/turnaround_3q.png`
- `turnaround_side` (Turnaround — side profile): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/turnaround_side_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/turnaround_side.png`
- `turnaround_back` (Turnaround — back): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/turnaround_back_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/turnaround_back.png`
- `expression_neutral` (Expression — neutral): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/expression_neutral_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/expression_neutral.png`
- `expression_happy` (Expression — happy): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/expression_happy_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/expression_happy.png`
- `expression_angry` (Expression — angry): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/expression_angry_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/expression_angry.png`
- `expression_shocked` (Expression — shocked): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/expression_shocked_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/expression_shocked.png`
- `signature_detail` (Signature detail close-up): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/signature_detail_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/signature_detail.png`
- `palette_bar` (Palette bar): prompt `03_reference_sheets/prompts/character_sword-bearing-olive-uniform-soldier/palette_bar_prompt.txt` → save to `03_reference_sheets/panels/character_sword-bearing-olive-uniform-soldier/palette_bar.png`

### Blasted tree and open trench battlefield — environment sheet  (`environment_blasted-tree-and-open-trench-battlefield`)

- Finished sheet: `03_reference_sheets/environment_blasted-tree-and-open-trench-battlefield_sheet.png`
- Source keyframes: keyframe_000.jpg, keyframe_001.jpg, keyframe_002.jpg, keyframe_003.jpg, keyframe_004.jpg, keyframe_006.jpg, keyframe_010.jpg, keyframe_011.jpg
- `empty_plate` (Empty environment plate): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/empty_plate_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/empty_plate.png`
- `angle_wide` (Wide establishing angle): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/angle_wide_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/angle_wide.png`
- `angle_close` (Close detail angle): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/angle_close_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/angle_close.png`
- `angle_reverse` (Reverse angle): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/angle_reverse_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/angle_reverse.png`
- `lighting_day` (Lighting variant — day): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/lighting_day_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/lighting_day.png`
- `lighting_night` (Lighting variant — night): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/lighting_night_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/lighting_night.png`
- `lighting_snow` (Lighting variant — snow): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/lighting_snow_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/lighting_snow.png`
- `lighting_rain` (Lighting variant — rain): prompt `03_reference_sheets/prompts/environment_blasted-tree-and-open-trench-battlefield/lighting_rain_prompt.txt` → save to `03_reference_sheets/panels/environment_blasted-tree-and-open-trench-battlefield/lighting_rain.png`

### Wooden field command room — environment sheet  (`environment_wooden-field-command-room`)

- Finished sheet: `03_reference_sheets/environment_wooden-field-command-room_sheet.png`
- Source keyframes: keyframe_007.jpg, keyframe_008.jpg, keyframe_009.jpg
- `empty_plate` (Empty environment plate): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/empty_plate_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/empty_plate.png`
- `angle_wide` (Wide establishing angle): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/angle_wide_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/angle_wide.png`
- `angle_close` (Close detail angle): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/angle_close_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/angle_close.png`
- `angle_reverse` (Reverse angle): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/angle_reverse_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/angle_reverse.png`
- `lighting_day` (Lighting variant — day): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/lighting_day_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/lighting_day.png`
- `lighting_night` (Lighting variant — night): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/lighting_night_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/lighting_night.png`
- `lighting_snow` (Lighting variant — snow): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/lighting_snow_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/lighting_snow.png`
- `lighting_rain` (Lighting variant — rain): prompt `03_reference_sheets/prompts/environment_wooden-field-command-room/lighting_rain_prompt.txt` → save to `03_reference_sheets/panels/environment_wooden-field-command-room/lighting_rain.png`

### Framed battlefield-display insert — environment sheet  (`environment_framed-battlefield-display-insert`)

- Finished sheet: `03_reference_sheets/environment_framed-battlefield-display-insert_sheet.png`
- Source keyframes: keyframe_005.jpg
- `empty_plate` (Empty environment plate): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/empty_plate_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/empty_plate.png`
- `angle_wide` (Wide establishing angle): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/angle_wide_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/angle_wide.png`
- `angle_close` (Close detail angle): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/angle_close_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/angle_close.png`
- `angle_reverse` (Reverse angle): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/angle_reverse_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/angle_reverse.png`
- `lighting_day` (Lighting variant — day): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/lighting_day_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/lighting_day.png`
- `lighting_night` (Lighting variant — night): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/lighting_night_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/lighting_night.png`
- `lighting_snow` (Lighting variant — snow): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/lighting_snow_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/lighting_snow.png`
- `lighting_rain` (Lighting variant — rain): prompt `03_reference_sheets/prompts/environment_framed-battlefield-display-insert/lighting_rain_prompt.txt` → save to `03_reference_sheets/panels/environment_framed-battlefield-display-insert/lighting_rain.png`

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

### Props sheet  (`props`)

- Finished sheet: `03_reference_sheets/props_sheet.png`
- `blasted-cut-tree` (Prop — Blasted cut tree): prompt `03_reference_sheets/prompts/props/blasted-cut-tree_prompt.txt` → save to `03_reference_sheets/panels/props/blasted-cut-tree.png`
- `trench-parapets-and-sandbags` (Prop — Trench parapets and sandbags): prompt `03_reference_sheets/prompts/props/trench-parapets-and-sandbags_prompt.txt` → save to `03_reference_sheets/panels/props/trench-parapets-and-sandbags.png`
- `barbed-wire-defenses` (Prop — Barbed-wire defenses): prompt `03_reference_sheets/prompts/props/barbed-wire-defenses_prompt.txt` → save to `03_reference_sheets/panels/props/barbed-wire-defenses.png`
- `field-map-table` (Prop — Field map table): prompt `03_reference_sheets/prompts/props/field-map-table_prompt.txt` → save to `03_reference_sheets/panels/props/field-map-table.png`
- `curved-sword` (Prop — Curved sword): prompt `03_reference_sheets/prompts/props/curved-sword_prompt.txt` → save to `03_reference_sheets/panels/props/curved-sword.png`
- `framed-battlefield-display` (Prop — Framed battlefield display): prompt `03_reference_sheets/prompts/props/framed-battlefield-display_prompt.txt` → save to `03_reference_sheets/panels/props/framed-battlefield-display.png`

When all panels for a character exist, re-run `python main.py generate The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_` — it stitches them into the screenshot layout (hero left, turnaround top-right, expressions middle-right, signature detail + palette bottom-right).

## 4. Verify every panel against the source (tightened check)

Rule: **every expression keeps the face features (mustache, hair, glasses)** — identical mustache, hair, glasses, eyes and skin tone in every panel; only mouth, brows and eyelids change between expressions.

For EACH panel, view it side by side with its source keyframe and SCORE every check 0-5 (5 = indistinguishable from the source): face features, proportions, outfit, palette, line/shading, medium (2D/3D/hybrid preserved, no medium conversion). A panel passes only when every check scores >= 4. Record the verdict with scores:

```bash
python main.py verify-log The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_ record --sheet <sheet_id> --panel <panel_id> --status pass --score face_features=5 --score proportions=5 --score outfit=5 --score palette=4 --score line_shading=5 --score medium=5
python main.py verify-log The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_ record --sheet <sheet_id> --panel <panel_id> --status fail --correction "what drifted and what to fix"
```

On fail: regenerate ONLY that panel with a correction note naming the exact drift (e.g. 'mustache missing, proportions stretched to 4 heads, cap badge simplified') appended to its prompt, re-check, and log the new attempt — up to 3 regenerations. A panel still failing after the cap is flagged NOT EXACT in report.html; never silently accept drift. Do not accept a panel you have not compared with the source.

## 5. Save and exit cleanly

```bash
python main.py report The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_
python main.py verify-log The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_ status
```

Open `report.html` to show Samuel the canvas: source keyframes beside the generated sheets, palette, spec and verification log. Summarise what passed, what was regenerated, and anything still pending — then stop. Do not start variations unless asked.
