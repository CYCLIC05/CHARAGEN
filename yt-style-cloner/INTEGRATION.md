# Integration guide — MCP first (free), REST second

Samuel: you do **not** need money or paid APIs for any of this. The
primary integration is **MCP**, and the whole default path is free
tools. The REST API further down is secondary, for when your own app
wants to call the algorithm directly — also free and local.

One honest note up front: **Muse the personal agent has no embeddable
API** — you can't put me inside your app. What you integrate is this
project's algorithm, and the *seeing + image generation* is done by
whatever agent/model you already have access to: the Antigravity agent
(free tier) via MCP, or later, optionally, a paid provider. Nothing
below requires paying for anything.

Exact reproduction is for videos you own or have permission to use.

---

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

## 1. MCP — the primary path (zero cost)

`mcp_server.py` is a Model Context Protocol server over stdio,
implemented with the Python standard library only — no MCP SDK to
install, no keys, nothing paid. Any MCP host agent (Antigravity free
tier, Claude Code, Cursor, …) calls its tools to run the algorithm
locally with free yt-dlp/ffmpeg/Pillow, while **the host agent itself
does the vision and image generation** at no extra cost.

### Setup in Antigravity (2 minutes)

1. Unzip the project, then in a terminal inside the folder:
   ```bash
   python -m venv .venv
   # Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```
   (You also need [ffmpeg](https://ffmpeg.org/download.html) installed —
   free. Python 3.10+.)
2. Add the server to Antigravity's MCP config at
   `~/.gemini/config/mcp_config.json` (in the IDE you can also open it
   via the agent panel **… → MCP Servers → Manage MCP Servers → View
   raw config**). Paste-ready entries are in
   [`mcp_config.example.json`](mcp_config.example.json) — replace the
   folder path with where you unzipped the project:

   **macOS / Linux**
   ```json
   {
     "mcpServers": {
       "yt-style-cloner": {
         "command": "/Users/YOU/yt-style-cloner/.venv/bin/python",
         "args": ["/Users/YOU/yt-style-cloner/mcp_server.py"]
       }
     }
   }
   ```

   **Windows**
   ```json
   {
     "mcpServers": {
       "yt-style-cloner": {
         "command": "C:\\Users\\YOU\\yt-style-cloner\\.venv\\Scripts\\python.exe",
         "args": ["C:\\Users\\YOU\\yt-style-cloner\\mcp_server.py"]
       }
     }
   }
   ```

   If you didn't make a `.venv`, use your system `python` /
   `python.exe` as the command instead. The same `mcpServers` shape
   works in other MCP hosts (Claude Code, Cursor, …) — stdio transport,
   no env vars needed.
3. Restart/reload Antigravity so it picks up the server, then give the
   agent this one instruction:

   > Use the yt-style-cloner MCP tools. Go through this YouTube
   > video/channel: **<paste video URL, channel @handle, or channel
   > name>**. Ingest it, look at the keyframes, and create the full
   > sheet set — character sheet per character (hero, turnaround,
   > expressions, signature detail, palette), environment sheet per
   > location, lighting, props, and branding if a logo appears —
   > exactly how it was in the video, whatever the animation style.
   > Every expression keeps the face features (mustache, hair,
   > glasses). Generate the hero panel first, verify it against the
   > source, lock it as the identity anchor, verify every other panel
   > with verify_record, regenerate anything that drifts, flag
   > anything still not exact, then build the report and show me
   > report.html.

That's it. No keys, no billing, no cloud.

### MCP tools (27)

| Tool | What it does |
|---|---|
| `ingest_youtube` | Video URL / @handle / channel name → download (free yt-dlp, ≤1080p), scenes, sharpest keyframes, location clusters, palette, template spec + prompts. Returns `workspace_id` |
| `ingest_file` | Same for a local video/image/frame folder |
| `list_workspaces` | Existing workspaces |
| `get_workspace` | Ingest/clusters/palette, spec, manifest, prompts, keyframes, sheets, panels, verification, agent_task |
| `get_keyframes` | **See the source**: metadata + MCP image content blocks (base64 JPEG, downscaled, 6 by default, max 12) + contact-sheet path |
| `get_spec` / `save_spec` | Read / save+validate `master_sheet.json`. Refuses to overwrite a filled spec unless `force=true` |
| `render_prompts` | All sheet/panel prompts + exactness rules |
| `get_sheet_manifest` | Sheets/panels, expected paths, source keyframes, identity anchors, character palettes |
| `save_panel` | Save a generated panel (base64 or local path) to its expected path, auto-stitch. Path-traversal safe |
| `stitch_sheets` | Stitch panels into finished sheets + report |
| `verify_record` / `verify_status` | Scored source-comparison per panel (0–5, pass only if all ≥4, max 3 regenerations → NOT EXACT) |
| `build_report` | Rebuild `report.html` canvas |
| `export_workspace_zip` | Zip the workspace (source video excluded) |
| `build_asset_library` | **Final phase:** register sheets as versioned assets + rig2d/rig3d, env layers, prop packages |
| `list_assets` / `search_assets` / `get_asset` | Browse/search the library by type, tag, medium, name |
| `make_rig2d` | (Re)build 2D FK rig: bones, pivots, part slots + prompts, expressions/mouths, poses, previews |
| `make_rig3d` | (Re)build 3D rig package: skeleton from proportions, IK, facial anchors, Blender script |
| `save_asset_part` | Save a generated part/expression/layer/variant into an asset; re-renders previews |
| `plan_shot` | Pick verified assets for a shot; fails loudly on missing/unverified; emits manifest + locked prompt |
| `export_asset_pack` / `import_asset_pack` | Move the library (or named assets) as a zip |
| `export_generation_pack` | **Muse handoff step 1:** lean zip (keyframes/spec/prompts/GENERATE_ME.md) Samuel uploads to Muse in chat |
| `import_generated_panels` | **Muse handoff step 4:** import Muse return zip/folder, stitch, report missing/extra/renamed, pending-review |

The flow the host agent follows: `ingest_*` → `get_keyframes` (see) →
`save_spec` → `render_prompts` → generate panels itself (hero first,
identity anchor) → `save_panel` → `verify_record` per panel →
`build_report` → **`build_asset_library`** (assets + rigs) → generate
rig parts → `save_asset_part` → **`plan_shot`** for every animation
shot, picking verified assets from the library.

### Final phase — asset library, rigging, shot picking

This is the consistency layer, like Creatorize: frames become assets
once, rigged for 2D and 3D, and animation picks from the library
instead of regenerating (and drifting) every shot.

- **Assets**: `asset_library/index.json` + `assets/<asset_id>/asset.json`
  per character/environment/lighting/prop/branding sheet — stable id,
  version (content-hash; rebuilds bump only on change, old versions
  archived), source workspace/video, character vs environment medium
  separately, style spec, palette, identity anchor, sheet/panel paths,
  verification status, tags.
- **2D rig** (`rig2d/rig.json`): FK bone hierarchy (root → hips →
  spine → chest → neck → head, arms/hands, legs/feet, prop/hat/face
  attach points), pivots, layered part slots with z-order and a
  generation prompt per separated transparent part (exact style, face
  features locked), expression + mouth-shape slots, proportions from
  the spec's head-units, starter poses (idle, walk cycle keys, point,
  hold prop, wave) as joint rotations, and Pillow pose previews —
  placeholder capsules until real parts are saved, then composited
  parts. Previews prove the rig, not the art.
- **3D rig** (`rig3d/rig.json` + `build_<name>_rig.py`): skeleton
  joints scaled from the same proportions, IK chains for arms/legs,
  facial anchors (eyes, mustache, glasses bridge, hat/hair attach),
  turnaround reference slots, and a free-Blender script that builds
  the armature, IK targets/poles, reference planes, optional blockout
  mesh, camera + light, and exports `.blend` + `.glb`. **Honest
  limit:** modelling the exact 3D character from frames is the
  agent/artist step in Blender; the package gives rig + proportions +
  references so that model stays consistent. It does not magically
  model the character.
- **Environments**: foreground/midground/background parallax layers
  with prompts + factors, camera/lighting spec, and for 3D sets a
  Blender blockout script (ground, named set-piece boxes from the
  spec, camera + lighting rig). **Props**: attach points
  (hand.R/L, back, ground) + held/rest/detail variant slots.
- **Shot picking** (`plan_shot`): shot JSON in → assets resolved from
  the library → **missing/unverified assets fail loudly** (or
  `allow_unverified=true` plans with the shot flagged NOT EXACT /
  UNVERIFIED) → `asset_library/shots/<shot_id>/shot_manifest.json` +
  `shot_prompt.txt` locking identity anchors, palette, medium routing
  (flat character stays flat in a 3D environment), rig pose rotations,
  expression face rule and environment layers.

CLI equivalents: `python main.py assets build|list|search|get|export|import`,
`python main.py rig2d|rig3d <asset>`, `python main.py plan-shot ...`,
and `python demo_asset_library.py` for an offline demo. Library folder
defaults to `asset_library/` (override `--library` or
`YT_STYLE_CLONER_LIBRARY_DIR`).

You can also run the server by hand to check it starts:
`python mcp_server.py` or `python main.py mcp` (it speaks JSON-RPC on
stdout; logs go to stderr; Ctrl+C to stop). In normal use your MCP
host spawns it for you — you never run it manually.

### OpenCode inside Antigravity — yes, hybrid is the best setup

Samuel uses OpenCode inside Antigravity. Prefer it? **Yes — as a
hybrid, because the two agents are good at different halves:**

| Job | Who | Why |
|---|---|---|
| Coding, rigging, library/shot work, Blender scripts, debugging | **OpenCode** | Drives MCP tools and code well; this is text/tool work |
| Seeing keyframes, judging panels, generating sheet/part images | **Antigravity native agent** | Built-in vision + image generation on the free tier; OpenCode free models may be text-only and OpenCode has no native image generation |

Both hosts call the **same MCP server** and share the **same
`asset_library/` folder**, so assets stay consistent whichever agent
touches them. Everything stays free; no keys required.

**Config shapes differ — do not paste one into the other.**
Antigravity uses an `mcpServers` map in
`~/.gemini/config/mcp_config.json` (see
[`mcp_config.example.json`](mcp_config.example.json)). OpenCode uses an
`mcp` key in a project-level `opencode.json`, `type: "local"`, and
`command` as an **array**. This project ships
[`opencode.json`](opencode.json) ready for macOS/Linux:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "yt-style-cloner": {
      "type": "local",
      "command": [".venv/bin/python", "mcp_server.py"],
      "enabled": true,
      "timeout": 600000
    }
  }
}
```

Windows: copy [`opencode.windows.example.json`](opencode.windows.example.json)
over `opencode.json` — the only difference is the venv interpreter path
(`.venv\Scripts\python.exe`). Paths are relative to the project folder,
so open the unzipped `yt-style-cloner` folder as the project and create
the `.venv` first (setup above); the 600000 ms timeout gives long
ingest tool calls room. If OpenCode runs from a different folder, use
absolute paths to the `.venv` Python and `mcp_server.py` instead.

One honest note, same as before: this MCP server is **local code** the
host agent calls. It does not connect Antigravity or OpenCode to Muse
personally — the seeing/generating is done by whichever host agent you
already have, and the algorithm/library/rigs live in this project.

### Free-tools audit (the whole default path costs ₦0)

| Piece | Tool | Cost |
|---|---|---|
| Algorithm runtime | Python 3.10+ stdlib | Free |
| YouTube download/metadata | yt-dlp | Free |
| Frame extraction | ffmpeg | Free |
| Images/palette/stitching | Pillow + numpy | Free |
| MCP transport | This server, stdlib JSON-RPC | Free |
| Vision (seeing characters) | Antigravity agent, free tier | Free |
| Image generation (panels) | Antigravity agent, free tier | Free |
| Frontend canvas / REST sidecar | This project, localhost | Free |
| Asset library, rigs, shot planner | This project (Pillow previews) | Free |
| 3D rig/blockout scripts | Blender | Free |
| Coding/rigging agent | OpenCode (free models) via MCP | Free |

Optional **later** upgrades — clearly **not required**, ignore until
you have money and a reason: Gemini/OpenAI keys for API analysis/image
generation (`GEMINI_API_KEY` / `OPENAI_API_KEY` env vars), local
ComfyUI (free but needs a GPU/workflow), Meta Model API
(dev.meta.ai, Muse Wonder) called from your app as an analysis
provider. Keys, if you ever use them, go in environment variables
only — never in files or chat.

---

## 2. REST API — secondary, for your own app

When your Creatorize-inspired app should drive the algorithm itself
(your UI, your buttons), run the same project as a **localhost
sidecar** — local-first, like Creatorize:

```
Your app UI (Electron / Tauri / web)
        │  HTTP JSON, localhost only
        ▼
yt-style-cloner sidecar  (python main.py serve, 127.0.0.1:8765)
        │  spawns
        ▼
yt-dlp + ffmpeg  ──►  workspace/<video-id>/ files (keyframes, spec,
                      prompts, panels, sheets, report.html)
        ▲
        │  vision + image generation: YOUR agent/model access
        │  (Antigravity via MCP, or later an API key you choose)
Your app's agent/model layer
```

Start it: `python main.py serve` (options `--host`, `--port`).
Health/capabilities: `GET /api/v1/health`. Full contract:
[`openapi.json`](openapi.json), also served at
`GET /api/v1/openapi.json`. Legacy `/api/*` routes still work for the
bundled frontend; **`/api/v1/*` is the contract to build against.**

### Endpoints

| Method + path | Purpose |
|---|---|
| `GET /api/v1/health` | Version, tools present (ffmpeg/yt-dlp), providers configured (env presence only, never key values) |
| `GET /api/v1/openapi.json` | OpenAPI 3 spec |
| `POST /api/v1/youtube/resolve` | Resolve URL/@handle/channel name, no download |
| `POST /api/v1/jobs` | Create job from YouTube input → `202 {job_id, poll}` |
| `POST /api/v1/jobs/upload?name=clip.mp4` | Create job from uploaded file (raw body) |
| `GET /api/v1/jobs/{job_id}` | Job: status, stage, progress log, `workspace_id`, result, error |
| `GET /api/v1/workspaces` | List workspaces |
| `GET /api/v1/workspaces/{id}` | Detail: clusters, palette, spec, manifest, prompts, keyframes, sheets, verification |
| `GET/POST /api/v1/workspaces/{id}/spec` | Get / save+validate spec (re-renders prompts) |
| `POST /api/v1/workspaces/{id}/analyze` | manual / validate / gemini / openai |
| `POST /api/v1/workspaces/{id}/generate` | Prompts + stitch (`provider: none\|openai\|comfyui`) |
| `POST /api/v1/workspaces/{id}/stitch` | Stitch supplied panels |
| `POST /api/v1/workspaces/{id}/panels/{sheet}/{panel}?name=hero.png` | Upload one panel (raw image body), auto-stitch |
| `POST /api/v1/workspaces/{id}/verify` | Record scored verdict for a panel |
| `GET /api/v1/workspaces/{id}/verification` | Verification log + summary |
| `GET /api/v1/workspaces/{id}/report` | `report.html` (`?format=json` for a pointer) |
| `GET /api/v1/workspaces/{id}/file?path=…` | One workspace file (traversal-safe) |
| `GET /api/v1/workspaces/{id}/zip` | Workspace zip (source video excluded) |

Errors are consistent JSON: `{"error": {"code": "bad_request",
"message": "…"}}` with codes `bad_request`, `validation_error`,
`unauthorized`, `forbidden`, `not_found`, `internal_error`.

**Auth (optional):** off by default for local dev. Set
`YT_CLONER_API_TOKEN` in the sidecar's environment and every `/api/*`
route except health/openapi requires `Authorization: Bearer <token>`.
Generate a random token in your app, pass it to the sidecar process
env, and send the same value from your UI/backend. Never commit it.

**CORS:** localhost origins (`localhost`, `127.0.0.1`, `::1`, any
port) are allowed so Electron/Tauri/web dev apps can call in. For
anything stricter, set `YT_CLONER_CORS_ORIGINS` to a comma-separated
list of exact extra origins, keep the sidecar bound to `127.0.0.1`,
and turn the bearer token on. Do not expose the sidecar to the public
internet — it is a local tool, not a hosted service.

### Spawning the sidecar from your app

- **Electron:** in the main process, `child_process.spawn(pythonPath,
  ["main.py", "serve", "--port", "8765"], { cwd: clonerDir, env })`,
  wait for `GET /api/v1/health` to answer, kill the child on quit.
  Bundle the project folder (and ideally a Python runtime) with your
  app, or detect a system Python 3.10+ on first run.
- **Tauri:** same idea via `tauri-plugin-shell` sidecar/command, or
  spawn from Rust with `std::process::Command`. Health-check, then
  call the API from the webview (CORS already allows localhost).
- **Plain web backend:** run the sidecar next to your server and proxy
  `/api/v1/*` from your backend so the browser never talks to it
  directly; keep the token server-side.

Pick a free port (try 8765, fall back if busy) and pass it to both the
sidecar and your client. Clients are ready-made:
[`clients/javascript/yt-cloner-client.ts`](clients/javascript/yt-cloner-client.ts)
(typed, fetch, no deps — Electron/Tauri/web) and
[`clients/python/yt_cloner_client.py`](clients/python/yt_cloner_client.py)
(stdlib only). Both mirror the full flow: create job → poll → spec/
prompts → upload panel → verify → download zip.

### Frontend canvas vs your own UI

Two options, both free: (a) embed/open the bundled canvas at
`http://127.0.0.1:8765/` (iframe/webview) for keyframes, spec editing,
panel upload and scoring; or (b) build your own UI in your app's style
on the API — keyframe/sheet images come from
`/workspaces/{id}/file?path=…`, everything else is JSON. Option (b) is
the long-term Creatorize-like feel; (a) gets you testing today.

### Workspace layout contract

```
workspace/<video-id>/
  01_raw_frames/       keyframe_*.jpg, clusters/location_XX/, crops/
  02_metadata/         ingest_report.json, master_sheet.json,
                       verification_log.json
  03_reference_sheets/ sheet_manifest.json, prompts/, panels/,
                       *_sheet.png, palette_swatches.png, contact sheet
  04_variations/       variation prompts + manifest
  agent_task.md        per-video agent packet
  report.html          canvas: source beside sheets + verification
```

`master_sheet.json` is the single source of truth. Treat workspace
files as the data contract: your app can read them directly too, but
prefer the API so validation/stitching/report stay consistent.

---

## 3. Paste-ready prompt for your AI builder / Antigravity

Give this to the builder working on your app (it protects your
existing UI — backend wiring only):

> Integrate the yt-style-cloner project (in this repo/folder) into my
> app as a local sidecar. Do NOT redesign or rebuild my existing UI —
> keep every screen and component as it is; only add the wiring.
> Primary path is MCP and everything must stay free: no paid APIs, no
> API keys required anywhere in the default flow. Register the MCP
> server from mcp_config.example.json (command = the project .venv
> python, args = [mcp_server.py]) so the agent can call
> ingest_youtube, get_keyframes, save_spec, render_prompts,
> save_panel, verify_record and build_report. The agent does vision
> and image generation itself. Secondary path: spawn
> `python main.py serve` on 127.0.0.1 (free port, health-check
> GET /api/v1/health, kill on app quit) and call the REST API using
> clients/javascript/yt-cloner-client.ts — create job, poll, show
> keyframes/clusters/palette/spec/prompts in my existing UI, upload
> panels, record verification scores, download the zip. Follow
> INTEGRATION.md and openapi.json exactly. Exactness rules are
> non-negotiable: sheets exactly how they were in the video, any
> animation style, every expression keeps the face features
> (mustache, hair, glasses), hero panel first as identity anchor,
> scored source comparison per panel, NOT EXACT flagging instead of
> silent acceptance. Keys, if ever added later, come from environment
> variables only. Test end-to-end with one Short and show me the
> report before calling it done.

## Troubleshooting: YouTube says "sign in to confirm you're not a bot"

yt-dlp can be bot-checked by YouTube (`Sign in to confirm you're not a
bot`), especially from flagged IPs. Every yt-dlp call in this project —
video download, channel search, channel listing, metadata — now goes
through one fallback chain in `src/youtube_input.py`:

1. normal request
2. retry with alternative player clients
   (`--extractor-args youtube:player_client=android,ios,tv`)
3. if cookies are configured, retry with cookies + alternative clients

Non-bot-check errors (private video, unavailable, …) still fail
immediately, unchanged. If the whole chain fails, the error names each
attempt tried and gives the fixes below in plain English.

**Fix 1 — update yt-dlp.** In the `yt-style-cloner` folder:
Windows `.venv\Scripts\python -m pip install -U yt-dlp`,
Mac/Linux `.venv/bin/python -m pip install -U yt-dlp`.
Restart OpenCode/Antigravity, retry the same ingest.

**Fix 2 — cookies from your own browser (free, local).** Set
`YT_CLONER_COOKIES_FROM_BROWSER` to `chrome`, `edge`, `firefox`, or
`brave` (the browser signed into YouTube; optional profile suffix like
`chrome:Default`). The value is validated against yt-dlp's supported
browsers. Or set `YT_CLONER_COOKIES_FILE` to a `cookies.txt` you
exported yourself (must exist; browser setting wins if both are set).
Cookie values are never read, stored, or logged by this code — yt-dlp
reads them on Samuel's machine only. **Never paste cookies into chat,
config files, or this project; a cookies.txt is a sign-in credential,
keep it outside the project folder.**

OpenCode (`opencode.json`, keep the existing Windows `command`):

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

Antigravity (`~/.gemini/config/mcp_config.json`):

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

Restart the host after editing. On Windows, close the browser first if
yt-dlp reports a locked cookie database. The same env vars work for
plain CLI use (`python main.py youtube <input>` inherits your shell
environment).

**Fix 3 — manual download.** Download the video in the browser and use
`ingest_file` with the local path; no YouTube request is made.
