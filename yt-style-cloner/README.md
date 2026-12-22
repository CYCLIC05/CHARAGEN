# YouTube Style Cloner & Reference Sheet Pipeline — v2.3 (Muse generation loop + asset library + rigging)

Give it a YouTube video, a channel, or a local file. It goes through the
video, sees the characters, and creates sheets containing characters,
environments, lighting, props and channel branding — **exactly how they
were in the video, whatever the animation style**: 2D flat vector,
cel/anime, stick figure, pixel art, voxel, 3D, clay/stop-motion, paper
cutout, or hybrid (flat 2D character inside a 3D environment, like the
officer on the castle wall / ship deck).

**Top rule — exact reproduction.** No beautifying, no proportion
changes, no outfit simplification, no medium conversion. The spec
captures the exact rendering traits (proportions in head-units, line
weight/colour, shading model, texture/grain, eye/mouth construction,
face features — mustache, hair, glasses, hat — outfit hex colours,
environment construction, lighting direction/temperature/shadow
hardness), the hero panel is generated first and locked as the identity
anchor, and every panel is scored side-by-side against its source
keyframe. Panels that drift are regenerated with a correction note
(max 3 times) or flagged **NOT EXACT** in the report — never silently
accepted. Face rule: **every expression keeps the face features
(mustache, hair, glasses)**.

> **Rights note:** exact reproduction is for videos you own or have
> permission to use. Downloading or recreating someone else's
> character/style can infringe their rights — when in doubt, use your
> own footage.

## Muse generation loop

Samuel's division of labour: **his AI (OpenCode/Copilot in Antigravity)
breaks videos into frames; Muse in chat generates the character
sheets, environments, objects/props and lighting variants (day, night,
snow, rain); Samuel carries the zip between the two.** OpenCode/Copilot
cannot generate images and Muse is not exposed inside it — the MCP
server does not generate images either. This loop makes the handoff one
command each way, free, no keys.

**Lighting/weather variants are first-class panels.** Every environment
sheet and the lighting sheet include `lighting_day`, `lighting_night`,
`lighting_snow` and `lighting_rain` panels: same environment geometry,
composition, camera and style, only lighting/weather changes.
Character sheets stay as-is. Configure in the spec with top-level
`"lighting_variants": ["day", "night", "snow", "rain"]` (add
`"sunset"` / `"golden_hour"` when the video suggests them), or per
environment. Environment assets carry their variants in the library.

### The exact 4 steps

**Step 1 — OpenCode ingests + exports the pack.** Paste to OpenCode:

```text
Use the yt-style-cloner MCP tools. Ingest this video/channel: <paste video URL, channel @handle, or channel name>. Look at the keyframes if your model can see images and fill/save the spec (save_spec); if you cannot see them, say so plainly and leave the template. Then call export_generation_pack for the workspace and tell me the exact zip path, workspace_id, panel count and lighting variants. Stop there — Muse in chat generates the images, I carry the zip to it.
```

**Step 2 — Upload the pack zip to Muse in chat** with this exact
message:

```text
Muse, this zip is a generation pack from my yt-style-cloner. My AI in Antigravity broke the video into frames; you generate the images. Read GENERATE_ME.md inside, look at every keyframe, and generate all the character sheets, environments, objects/props and lighting variants (day, night, snow, rain) exactly as they were in the video — every expression keeps the face features (mustache, hair, glasses), hero panel first as identity anchor. Return one zip of panels with the exact filenames listed, plus VERIFICATION_NOTES.md with your per-panel scores. Flag anything NOT EXACT instead of silently accepting drift.
```

**Step 3 — Muse returns one zip** (`<workspace_id>-generated-panels.zip`):
panels at exact filenames `panels/<sheet_id>/<panel_id>.png` plus
`VERIFICATION_NOTES.md` with per-panel scores (anything failing flagged
NOT EXACT). The pack's `GENERATE_ME.md` tells Muse all of this:
exactness rules, hero-first identity anchor, every expression keeps the
face features (mustache, hair, glasses), character vs environment
medium separate, lighting variants, scoring, return format.

**Step 4 — OpenCode imports + verifies + builds the library.** Paste to
OpenCode:

```text
Use the yt-style-cloner MCP tools. I have Muse's return zip at <paste path to *-generated-panels.zip> for workspace <workspace_id>. Call import_generated_panels, then report exactly: imported panels, missing panels, extra/renamed files, duplicates or rejected images, and the verification summary. Panels land pending-review — do not auto-pass them. Read VERIFICATION_NOTES.md from the return and record each verdict with verify_record using Muse's scores, regenerating nothing yourself. Then build_asset_library, make the rigs, build the report, and show me report.html and the asset list. Animation picks from the library with plan_shot — never regenerate identity.
```

Import validates filenames against the manifest, stitches sheets, and
reports missing / extra-or-renamed / duplicate / rejected files instead
of failing silently. Imported panels land **pending-review — never
auto-passed**; final verdicts are recorded with `verify_record` from
Muse's scores. CLI equivalents:
`python main.py export-generation-pack <workspace_id>` and
`python main.py import-generated-panels <workspace_id> <return.zip>`.

**Alternative path (clearly labelled):** Antigravity's native agent can
generate the panels itself in-place (`get_keyframes` → generate →
`save_panel` → `verify_record`) — same manifest, same exactness bar,
no zip carried. Use it when that agent is connected and generating
well; the Muse loop above is the default for OpenCode/Copilot.

## MCP — primary integration (free, no keys, no paid APIs)

Working with free tools? This is the path. `mcp_server.py` exposes the
whole algorithm as MCP tools (stdlib only, nothing to buy): add it to
Antigravity's `~/.gemini/config/mcp_config.json` using the paste-ready
entries in [`mcp_config.example.json`](mcp_config.example.json), and the
Antigravity agent (free tier) does the seeing and image generation
itself while the tools run yt-dlp/ffmpeg locally. Full guide, exact
config snippets, the one instruction to give Antigravity, the
free-tools audit, and the secondary REST API for your own app:
**[INTEGRATION.md](INTEGRATION.md)**.

## Final phase — asset library + rigging (animation picks, never regenerates)

Sheets are not the end. Once panels verify, every character, environment,
lighting setup, prop and branding sheet becomes a **versioned library
asset** with a stable `asset_id`, identity anchor (hero panel), palette,
medium routing, verification status and tags — stored in `asset_library/`
(`index.json` + one folder per asset). Characters get **rig packages**:
a 2D FK rig (bones, pivots, layered part slots with generation prompts,
expression/mouth slots, starter poses, pose previews) and a 3D rig
(skeleton scaled from the spec proportions, IK chains, facial anchors for
eyes/mustache/glasses/hat, turnaround refs, and a free-Blender script that
builds the armature + reference planes + optional blockout and exports
`.blend`/`.glb`). Environments get foreground/midground/background
parallax layers (+ a Blender blockout script for 3D sets); props get
attach points and held/rest/detail variants.

Animation then **picks from the library**: `plan_shot` resolves assets by
id/name, **fails loudly on missing or unverified assets** instead of
regenerating identity (that is where consistency dies), and emits a shot
manifest + prompt locking identity anchors, palette, medium routing (a
flat character stays flat in a 3D environment), rig pose and environment
layers. That is the Creatorize-style consistency: build the cast once,
reuse it every shot.

```bash
python main.py assets build <video-id>     # sheets -> library + rigs
python main.py assets list --type character
python main.py assets search officer
python main.py rig2d character_german-officer
python main.py rig3d character_german-officer
python main.py plan-shot --file examples/sample_shot.json
python demo_asset_library.py               # offline demo, no keys
```

Honest limits: exact 3D modelling from frames is the agent/artist step in
Blender — the package gives rig + proportions + references so the model
stays consistent, it does not magically model the character. Rig part
images are generated by the host agent from the included prompts and saved
back with `save_asset_part`; until then pose previews use placeholders that
prove the rig, not the art.

## Frontend — test it together (algorithm + web app, built here)

**Plainly: Muse cannot connect directly into your Antigravity.** There
is no connector for that. This project is the bridge: the algorithm and
frontend are built here, you run and test them in Antigravity (or
anywhere), and the Antigravity agent fills the spec and generates panels
between frontend steps using the included skill. Muse can also run the
same pipeline here when you send a video or link in chat.

Exact test flow:

1. Unzip `yt-style-cloner.zip`; in Antigravity **Open Folder** →
   `yt-style-cloner` (or just use any terminal).
2. Install once and start the frontend:
   ```bash
   python -m venv .venv
   # Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   python main.py serve
   ```
3. Open **http://127.0.0.1:8765** — dark canvas, input panel left,
   keyframes/sheets centre, spec + prompts + verification right.
4. Paste a YouTube video URL, channel @handle, or channel name and
   click **Run** (or **List only** to check channel resolution first),
   or upload a video/image file. Watch the progress log.
   You should see: keyframes clustered by location, palette swatches,
   a template spec, rendered prompts, and `agent_task.md`.
5. Ask the Antigravity agent (paste-ready instruction below) to view
   the keyframes, fill `master_sheet.json`, and generate the panels —
   or edit the spec yourself in the frontend editor and **Save +
   validate** (errors are shown, prompts re-render).
6. Upload generated panels in the canvas (or let the agent save them to
   the expected paths), click **Stitch / refresh sheets**, then compare
   each panel side-by-side with its source keyframe and score the
   exactness checklist (face features mustache/hair/glasses,
   proportions, outfit, palette, line/shading, medium). Fail = correction
   note + regenerate that panel only (max 3, then flagged NOT EXACT).
7. Open `report.html` for the finished canvas, or **Download workspace
   zip** to share the whole run.

The frontend is Python stdlib only (`http.server` + vanilla HTML/CSS/JS,
no CDN, works offline) and binds localhost by default.

## Use it in Antigravity (the main flow — no API keys)

In Antigravity, the agent itself is the vision model and the image
generator, so nothing external is needed:

1. Unzip `yt-style-cloner.zip`, then in Antigravity **Open Folder** →
   `yt-style-cloner`.
2. Install once in Antigravity's terminal (Python 3.10+ and
   [ffmpeg](https://ffmpeg.org/download.html) required):
   ```bash
   python -m venv .venv
   # Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   python -m unittest discover tests
   ```
3. Paste this instruction to the Antigravity agent, with your link or
   channel name:

   > Use the youtube-style-cloner skill in this project. Go through
   > this YouTube video/channel: **<paste video URL, channel @handle,
   > or channel name>**. See the characters and create the full sheet
   > set — character sheet per character (hero, turnaround,
   > expressions, signature detail, palette), environment sheet per
   > location, lighting, props, and branding if a logo appears —
   > exactly how it was in the video, whatever the animation style.
   > Every expression keeps the face features (mustache, hair,
   > glasses). Verify every panel against the source keyframe with the
   > scored checklist, regenerate anything that drifts, flag anything
   > still not exact, build the report, then build_asset_library so
   > every character/environment/prop becomes a rigged library asset,
   > and show me report.html and the asset list. Animation picks from
   > the library with plan_shot — never regenerate identity.

The skill lives at `.agents/skills/youtube-style-cloner/SKILL.md` and
`AGENTS.md` carries the same rules, so the agent picks them up
automatically. Each run also writes `workspace/<video-id>/agent_task.md`,
the per-video packet it works from.

## CLI equivalents

```bash
# YouTube: video URL, channel URL/@handle, or plain channel name.
# Channel input takes the latest video by default.
python main.py youtube "https://www.youtube.com/watch?v=VIDEO_ID"
python main.py youtube "@SomeChannel" --count 3
python main.py youtube "Rick's Clips"              # channel name search
python main.py youtube "@SomeChannel" --tab shorts # Shorts tab
python main.py youtube "@SomeChannel" --list-only  # resolve only, no download

# Local video / frames / image:
python main.py run-all my-video.mp4
python main.py run-all frames/ --video-id my-style

# Stages and checks:
python main.py ingest my-video.mp4
python main.py analyze my-video --provider validate
python main.py generate my-video            # sheet set, prompts, stitch, report
python main.py verify-log my-video status   # 0 pass / 2 fail / 3 pending
python main.py verify-log my-video record --sheet character_officer \
  --panel hero --status pass --score face_features=5 --score proportions=5 \
  --score outfit=5 --score palette=4 --score line_shading=5 --score medium=5
python main.py verify my-video panel.png --panel character_officer/hero
python main.py report my-video              # rebuild report.html
python main.py variations my-video --action "running, laughing"

# Final phase: asset library + rigging + shot picking
python main.py assets build my-video       # register assets + rigs
python main.py assets list --type character
python main.py assets search officer --medium stick_figure
python main.py assets get character_german-officer
python main.py assets export --dest asset_pack.zip
python main.py assets import asset_pack.zip
python main.py rig2d character_german-officer
python main.py rig3d character_german-officer
python main.py plan-shot --character "German Officer" --pose point \
  --expression angry --environment "German dugout HQ" \
  --action "points at the map"   # fails if assets unverified;
                                 # --allow-unverified flags NOT EXACT
python demo_asset_library.py     # offline demo from the sample
```

Downloads are capped at 1080p (Shorts included). A plain channel name
is searched and re-ranked (exact match, then verified, then followers);
the CLI prints the candidates so you can confirm it picked the right
channel — if not, re-run with the exact @handle.

## What a run produces (`workspace/<video-id>/`)

| Path | What's in it |
|---|---|
| `01_raw_frames/` | Sharpest keyframe per scene, `clusters/location_XX/` per recurring location, `crops/` character-crop candidates |
| `02_metadata/` | `ingest_report.json`, `master_sheet.json` (the spec), `verification_log.json` (scored per-panel source comparison) |
| `03_reference_sheets/` | `sheet_manifest.json`, per-sheet + per-panel prompts, generated panels, stitched sheets, palette swatches, contact sheet |
| `04_variations/` | Variation prompts + manifest |
| `agent_task.md` | The packet the Antigravity agent follows |
| `report.html` | The canvas: source keyframes beside generated sheets, palette, spec, scored verification log — open in a browser |

Sheet layout per character matches the reference canvas: hero large on
the left; turnaround front/3-4/side/back top-right; 4 expression busts
middle-right; signature-detail close-up + palette bar bottom-right.
Environment sheets are empty plates plus angle variants (no characters).

A finished v1 sample is included: `workspace/sample-adventurer/`.

## What needs which key (nothing, for the Antigravity flow)

| Feature | Needs |
|---|---|
| Antigravity-agent flow (ingest, see characters, generate, verify) | **No keys** — yt-dlp + ffmpeg only |
| VLM analysis via API instead of the agent (optional later upgrade, never required) | `GEMINI_API_KEY` or `OPENAI_API_KEY` (`analyze --provider gemini|openai`) |
| Image generation via API instead of the agent (optional later) | `OPENAI_API_KEY`, or local ComfyUI + your workflow JSON |
| CLIP / ArcFace numeric verification | `pip install torch transformers` / `insightface onnxruntime` (see `requirements-optional.txt`) |

Keys are read from environment variables only — never put them in
files, settings, or chat. The default histogram metric is a local
colour check, not identity verification; the scored source comparison
in `verification_log.json` is the required exactness check.
For YouTube downloads, yt-dlp may want a JS runtime (deno) or some
formats can be missing; metadata/channel listing works without one.

## Settings & layout

`config/settings.yaml` — download cap, channel count/tab, sampling,
scene/cluster thresholds, models, similarity threshold, regeneration
cap. No secrets in there, ever.

```
.agents/skills/youtube-style-cloner/  SKILL.md — the Antigravity workflow
config/    settings.yaml, schemas.py (open style descriptors, exactness rules)
prompts/   01 analyzer · 02 2D sheet · 03 3D sheet · 04 variations ·
           05 environment · 06 lighting · 07 props · 08 branding · 09 panel
src/       01_ingest · 02_analyze · 03_generate_sheets · 04_verify ·
           05_variations · youtube_input · sheet_set · report · common ·
           asset_library · rigs · shot_planner (final phase) ·
           generation_handoff (Muse generation loop)
main.py    CLI (mcp, serve, youtube, run-all, per-stage, verify-log, report)
mcp_server.py  MCP stdio server — PRIMARY free integration (27 tools)
mcp_config.example.json  paste-ready Antigravity MCP config (mcpServers)
opencode.json  OpenCode project config (mcp key — different shape!)
opencode.windows.example.json  OpenCode config, Windows venv paths
demo_asset_library.py  offline final-phase demo (sample -> library -> shot)
examples/sample_shot.json  example plan-shot input
asset_library/  generated library (index.json + assets/<id>/, not shipped)
INTEGRATION.md  MCP first (free), REST sidecar second, builder prompt
openapi.json    REST /api/v1 contract (also served at /api/v1/openapi.json)
clients/   javascript/yt-cloner-client.ts · python/yt_cloner_client.py
app.py     frontend entry point (same as `python main.py serve`)
frontend/  index.html + app.css + app.js (offline, no CDN)
tests/     unittest suite incl. synthetic hybrid-video end-to-end test
workspace/ per-video outputs (sample-adventurer/ included)
```

## Troubleshooting: YouTube says "sign in to confirm you're not a bot"

Sometimes YouTube flags the connection and yt-dlp fails with
`Sign in to confirm you're not a bot`. This is YouTube, not your link.
The tool now retries automatically, in this order, for every YouTube
request (video download and channel lookup alike):

1. normal request
2. alternative player clients (`android,ios,tv`)
3. your own YouTube sign-in cookies, if you configured them below

If all attempts fail, the error message lists what was tried and the
fixes. The fixes, easiest first:

**Fix 1 — update yt-dlp** (often enough on its own). In the
`yt-style-cloner` folder:

```text
Windows:   .venv\Scripts\python -m pip install -U yt-dlp
Mac/Linux: .venv/bin/python -m pip install -U yt-dlp
```

Then restart OpenCode/Antigravity (so the MCP server reloads) and run
the same ingest again.

**Fix 2 — let yt-dlp use your browser sign-in.** Set the environment
variable `YT_CLONER_COOKIES_FROM_BROWSER` to the browser where you are
signed into YouTube: `chrome`, `edge`, `firefox`, or `brave`. yt-dlp
reads the cookies locally on your machine; nothing is uploaded, and
this project never sees, stores, or logs cookie values. **Never paste
cookies into chat or into any file in this project.**

For OpenCode, add an `environment` field to the server entry in
`opencode.json` (keep your existing `command` line exactly as it is —
on Windows it must stay `.venv\Scripts\python.exe`):

```json
{
  "mcp": {
    "yt-style-cloner": {
      "type": "local",
      "command": [".venv\\Scripts\\python.exe", "mcp_server.py"],
      "environment": { "YT_CLONER_COOKIES_FROM_BROWSER": "chrome" },
      "enabled": true,
      "timeout": 600000
    }
  }
}
```

For Antigravity's own agent, add an `env` field to the server entry in
`~/.gemini/config/mcp_config.json`:

```json
{
  "mcpServers": {
    "yt-style-cloner": {
      "command": "C:\\Users\\YOU\\yt-style-cloner\\.venv\\Scripts\\python.exe",
      "args": ["C:\\Users\\YOU\\yt-style-cloner\\mcp_server.py"],
      "env": { "YT_CLONER_COOKIES_FROM_BROWSER": "chrome" }
    }
  }
}
```

Restart OpenCode/Antigravity after editing, then retry the ingest. On
Windows, if yt-dlp says the cookie database is locked, close that
browser completely first, then retry.

Alternative: export a `cookies.txt` from your browser yourself and set
`YT_CLONER_COOKIES_FILE` to its full path instead (same `environment` /
`env` fields). Keep that file outside this project folder and never
share it — it is a sign-in credential.

**Fix 3 — skip YouTube entirely.** Download the video yourself in your
browser and give the local file to `ingest_file` (or
`python main.py ingest <file>`). Everything after download works the
same.
