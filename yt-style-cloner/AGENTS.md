# Project rules for coding agents (Antigravity etc.)

- This is Samuel's YouTube Style Cloner v2. Read README.md first. When
  Samuel gives a YouTube link, channel @handle/name, or local video and
  wants sheets, follow `.agents/skills/youtube-style-cloner/SKILL.md`
  and the per-video `workspace/<id>/agent_task.md` packet.
- **Top rule — exact reproduction, any animation style:** generate
  sheets for any video animation exactly how it was in the video. No
  beautifying, no proportion changes, no outfit simplification, no
  medium conversion (a flat stick character stays flat even inside a 3D
  environment). Mediums are open descriptors (stick figure, pixel art,
  voxel, clay/stop-motion, paper cutout, anime cel, 2D, 3D, hybrid...);
  capture exact rendering traits: proportions in head-units, line
  weight/colour, shading model, texture/grain, eye/mouth construction,
  face features (mustache, hair, glasses, hat), outfit hex colours,
  environment construction, lighting direction/temperature/shadow
  hardness. Face rule: every expression keeps the face features
  (mustache, hair, glasses).
- In Antigravity the agent itself is the vision model and image
  generator: the full flow (youtube ingest -> view keyframes -> fill
  master_sheet.json -> generate panels hero-first with the hero locked
  as identity anchor -> scored source-comparison verification -> report)
  must keep working with NO external API keys.
- Verification is strict: score every panel side-by-side against its
  source keyframe (face features, proportions, outfit, palette,
  line/shading, medium; 0-5, pass only if all >= 4), log it with
  `verify-log`, regenerate only failing panels with a correction note
  naming the drift, max 3 regenerations, then flag NOT EXACT in the
  report — never silently accept drift.
- API keys come from environment variables only (GEMINI_API_KEY,
  OPENAI_API_KEY, COMFYUI_URL). Never write keys into files, settings, or
  code, and never ask Samuel to paste a key into chat. External services
  are optional adapters; missing key/tool = clear error, never a faked
  result.
- YouTube bot check ("sign in to confirm you're not a bot"): yt-dlp
  calls auto-retry with alternative player clients, then with cookies
  if YT_CLONER_COOKIES_FROM_BROWSER (chrome/edge/firefox/brave) or
  YT_CLONER_COOKIES_FILE is set in the MCP environment. Relay the
  error's fix steps to Samuel (update yt-dlp in the venv, set the env
  var + restart, close the browser on Windows if locked, or manual
  download + ingest_file). NEVER ask Samuel for cookie values or a
  cookies.txt — cookies stay on his machine.
- `master_sheet.json` is the single source of truth. Validate every
  change with `python main.py analyze <id> --provider validate`; never
  overwrite a hand-edited sheet without --force.
- Character medium and environment medium route independently
  (2D/3D/hybrid). Do not collapse them into one style flag.
- Stage files keep their numbered names (src/01_ingest.py …
  05_variations.py) and are loaded via importlib. Shared code goes in
  src/common.py; sheet set/verification/agent packet in src/sheet_set.py;
  YouTube input in src/youtube_input.py; HTML canvas in src/report.py.
  Final phase (asset library + rigging + shot picking) lives in
  src/asset_library.py, src/rigs.py, src/shot_planner.py: sheets ->
  verify -> build_asset_library -> rig2d/rig3d -> plan_shot picks
  verified assets only; missing/unverified fails loudly, never
  regenerate identity silently. 3D honesty: rig package = rig +
  proportions + turnaround refs + Blender script; modelling the exact
  mesh is the agent/artist step.
- After any code change run: `python -m unittest discover tests`
- Only help clone styles from videos Samuel owns or has permission to
  use. Exact reproduction especially needs his rights/permission.

- **MCP is the primary integration and everything default is FREE.**
  Samuel has no money for paid APIs yet and works with free tools:
  never require a paid API/key in the default path; flag paid
  providers (Gemini/OpenAI/Meta Model API) as optional-later only.
  `mcp_server.py` (or `python main.py mcp`) is a stdlib-only MCP stdio
  server (27 tools: ingest, get_keyframes with image blocks, spec,
  prompts, save_panel, verify, report, zip, plus the final phase —
  build_asset_library, list/search/get_asset, make_rig2d, make_rig3d,
  save_asset_part, plan_shot, export/import_asset_pack) so the host
  agent does vision + image generation itself. Samuel uses OpenCode
  inside Antigravity: hybrid is preferred — OpenCode for
  coding/rigging/library/Blender-script work, Antigravity's native
  agent for seeing keyframes and generating panels (OpenCode free
  models may be text-only, no native image generation). Both share the
  same MCP server + asset_library/. Config shapes differ and must not
  be pasted into each other: Antigravity = mcpServers map in
  ~/.gemini/config/mcp_config.json; OpenCode = mcp key in project
  opencode.json, type local, command as array (Windows variant in
  opencode.windows.example.json). The MCP server is local code; it
  does not connect the host to Muse personally. REST /api/v1 + clients
  are secondary (see INTEGRATION.md, openapi.json). Muse the personal
  agent has no embeddable API.
- Frontend: `python main.py serve` -> http://127.0.0.1:8765 (stdlib only, offline). Samuel tests there: paste YouTube link/channel or upload, view keyframe canvas, edit/validate spec, upload panels, stitch, score source comparison, download zip. Muse has no direct connection into Antigravity; this project + skill is the bridge, and Muse can run the same pipeline in chat when Samuel sends a video/link.

## Muse generation loop (Samuel's division of labour)
- Samuel's AI (OpenCode/Copilot) breaks videos into frames; Muse in
  chat generates sheets/environments/objects/lighting variants
  (day/night/snow/rain); Samuel carries the zip. One command each way:
  `export_generation_pack` -> upload to Muse -> `import_generated_panels`.
- Imported panels are pending-review, never auto-passed; verdicts come
  from Muse's VERIFICATION_NOTES via `verify_record`.
- Lighting variants are first-class panels on environment + lighting
  sheets (same geometry/composition/style, only lighting/weather
  changes), configurable via spec `lighting_variants`, carried by
  environment assets in the library. Character sheets unchanged.
- Antigravity-native-agent in-place generation is the alternative path.
