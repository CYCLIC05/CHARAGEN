---
name: youtube-style-cloner
description: Turn any YouTube video or channel into exact character, environment, lighting, props and branding reference sheets, then register them as rigged 2D/3D assets in a library that animation picks from. Use when Samuel gives a YouTube link, channel @handle/name, or local video and asks for character/style/reference sheets, assets, rigs, or animation shots. The host agent (Antigravity native for vision/image generation, OpenCode for coding/rigging) drives the MCP tools — no external API keys, everything free.
---

# YouTube Style Cloner — Antigravity skill

## Top rule: exact reproduction, any animation style

Generate sheets for **any video animation it sees, exactly how it was in
the video**. Not "inspired by", not redesigned:

- No beautifying, no proportion changes, no outfit simplification, no
  medium conversion. A flat stick character stays flat even inside a 3D
  environment; a voxel character stays voxel; clay stays clay.
- Any style is in scope: 2D flat vector, cel/anime, stick figure, pixel
  art, voxel, 3D stylized/realistic, clay/stop-motion, paper cutout,
  hybrid character-vs-environment, or anything else. Medium fields in
  `master_sheet.json` are open descriptors — never normalise an unusual
  style into a familiar one.
- Capture and obey the exact rendering traits: proportions in
  head-units, line weight and colour, shading model, texture/grain,
  eye and mouth construction, face features (mustache, hair, glasses,
  hat), outfit details and exact hex colours, environment construction,
  lighting direction, temperature and shadow hardness.
- **Face rule: every expression keeps the face features (mustache,
  hair, glasses)** — identical in hero, turnaround and all expression
  busts; only mouth, brows and eyelids change.
- Use multiple source keyframes per character/location as references.
  Generate the hero panel first, verify it against the source, and lock
  it as the identity anchor for every other panel.
- Exact reproduction is for videos Samuel owns or has permission to use.
  If he gives you someone else's video, say so and ask before cloning it.

## Workflow

### 1. Ingest (CLI does the mechanical work)

```bash
pip install -r requirements.txt   # once; includes yt-dlp; ffmpeg must be installed
python main.py youtube "<video URL | channel URL | @handle | channel name>"
# channel input: latest video by default; --count 3 for three,
# --tab shorts for Shorts, --list-only to just list.
# Local file instead: python main.py run-all my-video.mp4
```

If a plain channel name resolves to candidates, show Samuel the list the
CLI prints and confirm it picked the right channel before downloading
more than the latest video. Downloads are capped at 1080p.

This creates `workspace/<video-id>/` with keyframes clustered by
recurring location (`01_raw_frames/clusters/location_01/...`),
character-crop candidates, palette, a template `master_sheet.json`, and
`agent_task.md` — **read `agent_task.md` and follow it**; it is the
per-video packet for the steps below.

### 2. See the characters (you are the vision model)

View every keyframe and crop candidate. Identify every recurring
character, every recurring location (note its cluster label), recurring
props, and channel logo/branding if it actually appears. Judge character
medium and environment medium independently (hybrid is common: flat 2D
character on 3D background). Fill `02_metadata/master_sheet.json`
(characters[], environments[], props[], branding, rendering_traits)
following `prompts/01_vlm_analyzer.txt`, then:

```bash
python main.py analyze <video-id> --provider validate
python main.py generate <video-id>
```

Fix every validation error and TODO; never invent details not in frames.

### 3. Generate the sheet set (you are the image generator)

`generate` renders a prompt per panel under
`03_reference_sheets/prompts/` and lists expected paths in
`sheet_manifest.json`:

- **Character sheet per character** — hero large left; turnaround
  front/3-4/side/back top-right; 4 expression busts middle-right;
  signature-detail close-up + palette bar bottom-right.
- **Environment sheet per location** — empty plate + wide/close/reverse
  angle variants, no characters.
- **Lighting sheet, props sheet, branding/logo sheet** (logo only if
  present in the video).

For each character: generate the **hero first**, verify it (step 4),
then generate the remaining panels attaching the source keyframes AND
the verified hero as references. Save every panel at its exact expected
path. Re-run `python main.py generate <video-id>` to stitch panels into
finished sheets in the layout above.

### 4. Verify exactly — scored source comparison, no silent drift

For **every** panel, view it side by side with its source keyframe and
score each check 0–5 (5 = indistinguishable from the source):
face features, proportions, outfit, palette, line/shading, medium.
A panel passes only when **every check scores ≥ 4**.

```bash
python main.py verify-log <video-id> record --sheet character_officer \
  --panel expression_happy --status pass \
  --score face_features=5 --score proportions=5 --score outfit=5 \
  --score palette=4 --score line_shading=5 --score medium=5
python main.py verify-log <video-id> record --sheet character_officer \
  --panel expression_happy --status fail \
  --score face_features=2 \
  --correction "mustache missing and hat badge simplified; restore both exactly as source"
```

On fail: regenerate **only that panel**, appending the correction note
naming the exact drift to its prompt, then re-check and log the new
attempt. Cap: **3 regenerations** per panel. A panel still failing
after the cap is flagged **NOT EXACT** in `report.html` — report it to
Samuel as not exact; never silently accept drift, and never mark a
panel pass that you have not compared with the source.

### 5. Save and exit cleanly

```bash
python main.py report <video-id>
python main.py verify-log <video-id> status   # 0 all pass, 2 fail/not-exact, 3 pending
```

Open/show `workspace/<video-id>/report.html` (source keyframes beside
generated sheets, palette, spec, scored verification log). Summarise:
sheets made, panels regenerated, anything flagged not exact or pending.

### Final phase: asset library + rigging + shot picking

After verification, register the cast as reusable assets so animation
picks from the library instead of regenerating identity:

```bash
python main.py assets build <video-id>   # or MCP build_asset_library
python main.py assets list --type character
python main.py plan-shot --character "<name>" --pose point \
  --environment "<location>" --action "..."
```

- Characters get rig2d (FK bones/pivots/part slots + prompts,
  expressions/mouths, starter poses, previews) and rig3d (skeleton
  from spec proportions, IK, facial anchors, turnaround refs, free
  Blender script). Generate missing rig parts from the prompts
  (transparent PNG, exact style, face features locked) and save them
  with MCP `save_asset_part`.
- Environments get parallax layers (+ Blender blockout for 3D); props
  get attach points + held/rest/detail variants.
- `plan_shot` fails loudly on missing/unverified assets — never
  regenerate a character to fit a shot. `--allow-unverified` only when
  Samuel accepts a NOT EXACT flag on the shot.
- 3D honesty: the rig package keeps a modelled character consistent;
  modelling the exact mesh in Blender is the agent/artist step.
- OpenCode (inside Antigravity) is preferred for coding/rigging/
  library work; Antigravity's native agent for seeing keyframes and
  generating images. Same MCP server, same asset_library/. Config
  shapes differ: Antigravity mcpServers map vs OpenCode mcp key in
  opencode.json — never paste one into the other.

Then stop — do not start variations or a new video unless Samuel asks.
Keeping the skill as it is and exiting is always a valid finish.

## Hard rules

- No API keys in files or chat, ever. Gemini/OpenAI/ComfyUI/CLIP/ArcFace
  adapters exist (`--provider ...`) but the default flow above needs
  none of them; never fake a result when a tool/key is missing.
- `master_sheet.json` is the single source of truth; validate after
  every edit; never overwrite Samuel's hand edits without `--force`.
- Character and environment mediums route independently; never collapse
  hybrid into one style, and never convert a character's medium to match
  its environment.
- After any code change: `python -m unittest discover tests`.

- Frontend: `python main.py serve` -> http://127.0.0.1:8765 (stdlib only, offline). Samuel tests there: paste YouTube link/channel or upload, view keyframe canvas, edit/validate spec, upload panels, stitch, score source comparison, download zip. Muse has no direct connection into Antigravity; this project + skill is the bridge, and Muse can run the same pipeline in chat when Samuel sends a video/link.

## If you cannot generate images (OpenCode/Copilot)
Use the Muse generation loop: ingest, fill/save the spec if you can
see keyframes, call `export_generation_pack`, and hand Samuel the zip
path — Muse in chat generates character sheets, environments,
objects/props and lighting variants (day/night/snow/rain) from the
pack's GENERATE_ME.md. When Samuel brings back Muse's return zip,
call `import_generated_panels`, report missing/extra/renamed exactly,
record verdicts with `verify_record` from Muse's scores (panels land
pending-review, never auto-pass), then `build_asset_library` + rigs.
Antigravity's native agent generating in-place is the alternative.
