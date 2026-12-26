# Decisions

## 2026-12-24 — Vendor the NoCodeHack animation engine source

- Add the Python/ModernGL engine source under `vendor/animation-engine/` so a fresh clone preserves the previously ignored standalone prototype.
- Preserve upstream commit `6f317821e63c1afcaac873d3973aebe5cab3b87d`, Apache-2.0 `LICENSE`, `NOTICE`, Fredoka OFL notice/font, and Python requirements.

## 2026-12-24 — Connect ModernGL as a selectable renderer

- Keep Three.js as the default and add ModernGL as an explicit 3D Cartoon Shorts renderer option.
- The Electron adapter validates USS, generates a trusted `scene.py`, converts narration to MP3/word timing, creates a managed Python venv when needed, and invokes the vendored engine.
- Preserve existing build, preview, verify, fix, export, and project-file behavior. ModernGL projects store their USS and preview path; final export routes through the adapter.
- The adapter uses the vendored engine's Python API and a repository-owned export bridge because the upstream CLI's final true-peak guard rejected its own rendered proof. Keep the bridge limited to trusted generated scenes.
- Current capability limit: ModernGL supports the three code-built friend identities and approximates the supplied environment vocabulary. Unsupported catalog GLBs and other engine features must be reported rather than silently ignored.

## 2026-12-24 — Phase 0 bridge proof approved

- A real UI build of `3D Cartoon Shorts` selected ModernGL, produced a rendered preview, and exported an MP4 through the app. The proof scene has two shots over 4.233 seconds and uses the Teal Friend code-built identity.
- The UI export is H.264/AAC, 1080×1920, 30 fps, 4.233 seconds. Start/middle/end frames were inspected from the exported MP4.
- On the Intel i5-8350U / 8 GB / Intel UHD 620 machine, direct adapter measurements for the same 4.233-second scene were:
  - draft 540×960: 50.839 seconds, 12.011 seconds per video second, 378.9 MB peak process RAM;
  - final 1080×1920: 111.129 seconds, 26.251 seconds per video second, 472.0 MB peak process RAM.
- Codex's unsupported user-configured `gpt-6.1-terra` model blocked the UI build. The app now invokes Codex with `--ignore-user-config`, allowing the account's supported default model to run without changing the user's global Codex config.
- The owner approved the exported MP4 quality and timing. ModernGL is now the default renderer for 3D Cartoon Shorts; Three.js and Blender remain explicit transition options.

## 2026-12-24 — Phase 1 authored-cast benchmark pending approval

- Added Spec v2 character fields for head ratio, body/leg lengths, costume style, face style, accessories, and silhouette. Added six authored cast specs: Teal, Stripe, Sash, Ember, Moss, and Nova.
- Added painted expression atlases for neutral, smile, surprised, squint, determined, blink, and sad, with identity locked by CharacterSpec. Added word-timed talking mouth control.
- Added code-built costume/accessory geometry, numeric acting curves, planted-foot motion, joint clamps, and explicit actions for idle/talk/walk/wave/point/slap-fall/sit/pick-up/throw/look-at/head-turn/reaction/blink/jolt.
- The 19.163-second, 4-shot benchmark uses all six characters, seven expressions, and 13 implemented actions. The final MP4 is 1080×1920, 30 fps, H.264/AAC.
- Measured on Intel i5-8350U / 8 GB / Intel UHD 620: 644.070 seconds final render, 33.61 seconds per video second, 520.2 MB peak process RAM. QA passed: six head-ratio bands, 12 present-character/shot identity checks, 12 face checks, 51-word caption sync, and 0.000020 px maximum foot slip.
- This is a benchmark proof, not owner approval of quality. Do not start Phase 2 until the owner watches the MP4 and approves the benchmark.

## 2026-12-26 — Add Character Pack 1 to the authored cast

- Integrate the 12 supplied `CharacterSpec` recipes exactly: Kemi, Tunde, Sade, Bola, Funmi, Chidi, Ngozi, Emeka, Halima, Yusuf, Lola, and Segun.
- Preserve the existing three friends and the six-character Phase 1 cast. The app catalog now exposes 18 code-built authored identities.
- Register all 18 ids in the ModernGL adapter. Unknown catalog assets remain explicit errors; no unknown asset silently falls back to a style.
- Keep the supplied reference sheet as a visual guide only. Do not bundle the image or create image-backed character cutouts.

## 2026-12-24 — Keep the gravity benchmark scoped to the supplied hook

- Use the existing Three.js preview/export path for the supplied four-second gravity-hook beat. A code-built open mug should expose its coffee surface, and the camera should show enough of the opening for the prop to read clearly.
- The hook render is a manually authored visual proof with one-off local narration, not evidence that the full script-to-director workflow is complete. Keep the remaining story and production voice-provider path unclaimed until separately supplied and tested.

## Superseded 2026-12-24 — Prove one Three.js animation path before expanding engines

- Superseded by the locked ModernGL flagship direction. The owner did not approve Three.js-first expansion or a Python-as-reference role.
- ModernGL is the flagship renderer. Three.js remains an explicit transition option, not the production target.

## 2026-12-24 — Keep only the supplied code-built cast and build sheet-derived environments

- Use the supplied character sheets as design references for procedural code-drawn Teal Friend, Stripe Friend, and Sash Friend. Do not bundle the character images as cutouts or expression overlays; keep the original source images untouched.
- Offer only those three code-built characters for new builds. Build reusable local geometry for the supplied city/taxi, storefront, spacecraft/control-room, and WWI battlefield/trench environment sheets, with their day/night/snow/rain, sunrise/sunset/moonlight, and sci-fi lighting variants connected to both preview and export.
- Keep older non-sheet character/environment render paths out of new-build capabilities while retaining legacy rendering where needed for saved projects. Preserve user projects and outputs; do not delete unrelated installed GLB assets.

## Superseded 2026-12-23 — Direct character-art integration experiment

- A trial bundled supplied character cutouts and expression crops. The owner clarified that the sheets are references for code-built characters, not app artwork; the trial files and image-backed renderer path were removed on 2026-12-24. The source images remain untouched.

## 2026-12-23 — Use the bundled code assets for the requested short

- Superseded by the later request to integrate the supplied source characters directly into the app. The previous standalone `skier`/`dew`/`ren` render is a separate prototype, not the requested app-integrated result.
- Preserve its original Apache-2.0 `LICENSE` and `NOTICE`; do not represent that prototype as the app's selected cast.
- Preserve the bundled Apache-2.0 `LICENSE` and `NOTICE`. Do not call a voice API without supplied audio or explicit authorization; this render uses a silent placeholder with locally generated score and sound cues.

## 2026-12-23 — Add validated camera paths to 3D Cartoon Shorts

- Let the shot director express a motivated continuous camera move as 2..12 shot-local world-space position/target keys, beginning at zero and ending at shot duration. Reject malformed, unordered, out-of-range, or conflicting path settings before render.
- Keep camera paths limited to the Three.js 3D Cartoon Shorts adapter and run them through the same deterministic camera evaluator in preview and export. They are fixed camera landmarks, not automatic subject tracking; other styles remain unchanged.
- Apply the tutorial's staging and timing lessons only. Do not reuse its scenes, characters, assets, prompts, or footage.

## 2026-12-23 — Connect verified visual-direction guidance to script and scene planning

- Keep the reusable study in `docs/visual-direction/`; load only the concise script-hook and scene-directing guides into 3D Cartoon Shorts script/build prompts. The installed app must package those runtime documents with the code that reads them.
- Continue to treat validated USS as the director/renderer boundary. Camera movement is limited to implemented presets, explicit framing, push, truck, static, and validated timed paths; do not prompt for automatic subject tracking or undocumented moves.
- Use the cited screenwriting, cinematography, continuity, and cinematographer interview sources as practical heuristics, not guaranteed quality claims. Require rendered-preview review because schema validation cannot prove readable staging or emotional impact.

## 2026-12-22 — Prototype the open-source ModernGL engine before integration

- Compare its local, code-built 3D characters, lighting, camera and quality checks through an isolated prototype before changing Creatorize's renderer or UI. Do not copy the full engine into the app until the owner reviews the result and chooses an integration path.
- Prototype source: `nocodehack/animation-engine`, commit `6f317821e63c1afcaac873d3973aebe5cab3b87d`, Apache-2.0. Preserve its LICENSE and NOTICE if redistributing the engine; its bundled Fredoka font has a separate OFL license. The prototype uses no voice API or key.

## 2026-12-22 — Build the supplied animation characters in code

- For the owner's requested three-character animation, treat the supplied sheets as design references, not character cutouts to animate. Build characters with procedural geometry and code-driven poses, then compare rendered frames with the corresponding reference before expanding the cast.
- This is scoped to the requested animation experiment; it does not change the app-wide 3D Cartoon Shorts direction or authorize integrating the isolated renderer. The first striped-character pass uses the prototype engine's `CharacterSpec`/`knit` style and still needs proportion and footwear refinement.
- The owner chose a reusable code/render bundle at `out/premade-assets/characters/stripe-friend/`, including the engine source and required notices. It is not a GLB and is not indexed in the app's premade asset pool.
- The earlier cutout-sprite snowball clip was rejected by the owner and is superseded, not an accepted result.
- On 2026-12-23, built the remaining teal left character and brown-haired navy/orange-sash right character as separate procedural ModernGL scenes under `out/premade-assets/characters/`, using a shared source/license bundle and matching-pose comparison boards. All three are first-pass code/render assets; keep them out of the app cast catalog until a compatible adapter exists and likenesses are reviewed.

## 2026-12-23 — Study camera and slap staging from supplied clips

- Use the supplied character turnaround and slap/fall videos only to study orientation, staging, timing, and camera language. Apply those lessons to original procedural scenes; do not reuse their footage, source characters, or assets.
- The Teal/Stripe study now uses a wide setup, a closer impact/reaction shot, full-body turns, and a low follow camera for the fall. It remains an isolated prototype, not an app renderer or automatic directing feature.

## 2026-12-22 — Select the cast automatically from the generated script

- After script generation, the 3D Cartoon director automatically matches visible characters to suitable animated GLBs in the configured cast catalog, stores the exact asset ID in USS, and reuses it across shots. The owner does not manually choose characters. Only actions listed for each asset are directed; if nothing fits, retain the original built-in character fallback.
- Implement this in phases: first enable automatic selection and rendering for the existing animated GLB pool; later add the code-built Stripe Friend and other procedural characters after they have a compatible app asset/renderer adapter. The current Python/ModernGL bundle is not yet a selectable app asset.

## 2026-12-22 — Agent-directed renderer selection as a future target

- The app should eventually support both its Three.js renderer and the Python/ModernGL engine. The agent may select or recommend a renderer per scene based on scene needs; a capability-aware app resolver must validate that choice, report unsupported features, and provide an explicit fallback or user override.
- Keep the app and project data as the orchestrator. Pass a validated, engine-neutral scene description to renderer adapters rather than executing unrestricted agent-authored code. Use one renderer per scene by default; combine renderers only when a scene explicitly needs layered or cross-engine composition.
- This is a product direction, not an integration authorization or a verified implementation. The prototype currently proves only a 540×960 Windows render; same-scene visual/performance comparison, packaging, and macOS support remain untested.

## 2026-12-22 — Apply the animation-engine tutorial as technical study

- Apply general techniques only: align shot events to recorded word timings, specify camera movement with timed landmarks, prototype the hardest shot early, and turn recurring visual critiques into measurable checks paired with human review.
- Treat the video's renderer comparison and performance claims as hypotheses. Compare equivalent scenes on Creatorize's target hardware before selecting an engine.
- Do not copy the creator's stories, characters, assets, prompts, or signature visuals. The tutorial does not authorize renderer integration, make coding agents a runtime requirement, or change the validated-scene-data architecture. Study notes: `docs/ANIMATION-ENGINE-TUTORIAL-STUDY.md`.

## 2026-12-22 — Code-driven patrol animation without rigging

- For the requested five-second soldier wave, keep the supplied head and torso as static source-art textures and compute limb positions and hand motion directly from scene time. Do not use the earlier FK rig, a skeleton, deforming cutouts or image-to-video.
- Keep this as a flat sprite in the local Three.js trench scene. The delivered render is 100 frames at 20 fps, with MP4 and GIF exports. This supersedes the earlier rig-based approach for this animation only.

## 2026-12-22 — Keep Muse verification pending and render a source-art 2D rig pose

- Record all 71 Muse scores and notes, but keep every panel and all 13 library assets pending human review. Muse's 24 “pass” and 47 “NOT EXACT” labels are preserved as Muse verdicts, not automatic approvals.
- For the patrol soldier, use cleaned head/torso cutouts from the supplied hero art plus separate FK-driven limb parts matching its simple line style; the inspected five-frame wave preview uses the smiling identity-anchor face. Other character art remains unsplit.
- The generated 3D rig packages are armature/reference packages only; they do not contain modeled characters. Pending assets must not be used by `plan_shot` until reviewed and approved.

## 2026-12-21 — Local yt-style-cloner MCP server

- Implemented the local MCP server as a stdlib-only Python stdio JSON-RPC 2.0 process (`yt-style-cloner/mcp_server.py`) with the exact 25-tool surface requested; project pipeline modules are imported lazily and all diagnostics go to stderr so stdout stays valid JSON-RPC.
- Asset library lives under `yt-style-cloner/workspace/_asset_library/` (`library.json`, `assets/<id>/v<N>/`, `shots/`, `exports/`); versions are fingerprinted from metadata, files and prompt. Asset tools never fabricate missing results and preserve the exact-reproduction and face-feature rules.
- Registered with OpenCode via repo-root `opencode.json` (`mcp.<name>`, `type: "local"`, absolute venv Python command array, `enabled: true`, numeric timeout) and with Antigravity in `%USERPROFILE%\.gemini\config\mcp_config.json`, preserving existing entries. No API keys or secrets are stored in either config.
- Verified by handshake, tool listing, existing unit tests, an isolated 25-tool self-test, and one live OpenCode `list_workspaces` call. No commit was made because the owner did not authorize one and the worktree contains unrelated changes.

## 2026-12-17 — Correct the Ricks Clips animation target

- The owner clarified that the first animation target is a flat 2D character staged inside a dimensional 3D world, not fully modeled 3D characters. The recent KayKit 3D-character benchmark followed the wrong target and must not be presented or packaged as the requested result.
- Keep the existing Three.js environment, camera and export pipeline, but render an original 2D cutout/vector character as a depth-aware layer within the 3D scene. Start with one character and one simple readable action; do not expand to multi-character contact choreography until this vertical slice is visually convincing.
- Preserve the existing `3D Cartoon Shorts` UI/style identifier for project compatibility. Reference videos guide broad staging and animation principles only; keep all new character art and scene content original.

## 2026-12-17 — Implement the first 2D-in-3D character slice

- New 3D Cartoon Shorts builds render original CanvasTexture sprites in the existing Three.js set, preview and export paths. The current action slice is deterministic idle/talk movement, walk travel, simple crouch, jolt and blink; sprite travel does not require a rigged model.
- Keep optional premade rigged models for legacy scene compatibility and prop-contact validation, but do not offer model-based cast or handoff cues in the new sprite build prompt. The inspected smoke frames prove a functional renderer path only; they do not establish quality parity.

## 2026-12-17 — Make rendered review visible and keep its limits explicit

- Add a real Review stage for projects with an implemented verifier. For 3D Cartoon Shorts, save three deterministic stills per shot and show the middle still in a Studio frame board; selecting it seeks the project timeline. Scene edits invalidate the prior review.
- Automated checks only flag unusually dark frames. They do not grade story clarity, acting, staging, or animation quality; the interface must make that limitation explicit.
- Use an original, isolated render to measure the current Three.js baseline. CC0 rigged assets can supply consistent models, but the inspected two-shot result still has simple set geometry, imperfect framing, in-place motion, and no contact choreography. Treat quality parity as unproven.
- Windows packaging now stages the new build and retains the prior Orbital Desk install as a timestamped rollback folder. It refuses to terminate a running app and does not delete the previous installation during update.

## 2026-12-17 — Use future animation videos as technical study, not training data

- The owner plans to provide more animation and UI videos later. Analyze their general production techniques—timing, staging, camera, character motion, environments, editing, and workflow—and use those observations to improve original local systems and the existing interface.
- The target is comparable animation capability and visual quality, including the ability to produce similarly sophisticated kinds of motion and scenes with original characters, stories, and assets. Treat quality parity as an aspiration to measure through rendered results, not a guarantee.
- Do not train or fine-tune models on the videos, reproduce their exact shots, or copy protected characters/assets. Aim for original work informed by technical study, not a duplicate of another app's output.
- The initial pause on implementation was superseded when the owner approved an original benchmark and visible render-review workflow. Keep subsequent implementation focused on measured gaps from inspected output.

## 2026-12-17 — Make provider use, YouTube analytics, and pipeline order explicit

- Provider presence means only that a CLI is installed. Settings now labels selection as the provider for future AI-assisted stages and offers an explicit one-request model test; tests run in an isolated temporary directory with Claude tools disabled, Codex read-only, and OpenCode in plan mode. Do not equate selection or installation with a successful model response.
- YouTube remains user-authorized OAuth. Extend the existing scopes and APIs to show channel lifetime totals plus recent 28-day analytics, daily views, and top videos; keep the existing per-upload insights. Require the owner to approve sign-in in Google's browser and show reconnect/API errors instead of claiming connection success.
- Replace the decorative Pipelines floorplan with a numbered three-phase, nine-stage board that reports ready, queued, running, waiting, failed, and completed states from the existing routine run. Keep run setup, inspector, and project data intact.

## 2026-12-17 — Timed rigged prop contacts in the Three.js cartoon path

- Reuse local CC0 rigged GLB characters and their existing `Throw` / `PickUp` clips; do not generate character geometry or rigs for this feature. USS v1 validates shot-local release, flight, landing, optional pickup, and hand-local position/rotation offsets.
- Share deterministic attachment evaluation between the live Three.js preview and the offscreen export renderer so arbitrary frame seeking and final output use the same scene behavior. Missing action clips, models, or hand bones are reported rather than silently treated as successful contacts.
- Keep this renderer approach limited to compatible 3D styles. 2D and collage styles need their own contact/motion implementations while reusing scene timing concepts; this slice is experimental and is not a quality-parity claim.
- Verified with tests, typecheck, production build, and sampled offscreen render frames. Hand/prop clearance still needs review in original scenes, especially where a rig already holds a shield or weapon.

## 2026-12-12 — Rebrand visible UI to Orbital Desk while preserving package identity

- Renamed the user-facing brand to **Orbital Desk** (`index.html`, `src/App.tsx`, `src/SettingsPanel.tsx`, `src/RoutinePanel.tsx`) and differentiated section names (`Overview`, `Autopilot`, `Studio`, `Visual Kits`, `Vault`, `Playbook`, `Covers`, `Pipelines`, `Exports`) while keeping the dark studio layout.
- Preserved `package.json` (`creatorize-desktop`), `package-app.ps1` output path, and `window.creatorize` IPC channels so existing user projects under `%APPDATA%` remain accessible.

## 2026-12-05 — Berserk and Library pages added

- Added **Berserk** and **Library** to the primary sidebar navigation in `src/App.tsx`, using new `Flame` and `Library` icons in `src/icons.tsx` and matching neutral dark styles in `src/styles.css`.
- **Berserk** creates real projects via `desktop.create` + `desktop.runStage(..., 'script')` (with optional attached audio, style picker, and `Faster builds` toggle) or routes `"fix"` / `"review"` prompts to `desktop.runStage(..., 'fix')` on the latest project, rather than simulating an unimplemented multi-agent autopilot loop.
- **Library** indexes existing workspace project shots/environments, voice/music tracks, and imported 3D models (`scene.modelAssets`) with search and category filters (`All`, `Environments`, `Audio & Music`, `3D Models`), linking directly into each source project.

## 2026-12-04 — UI refresh from latest 5 Creatorize videos

- Studied the latest 5 Creatorize videos on YouTube (`mH1NfJFjn3U`, `SCayPLZm3pM`, `_XllAGyvdd8`, `3GBXb8x3HEo`, `A8C_Sw-wNok`) and aligned `src/App.tsx` and `src/styles.css` with the observed layout and visual system: neutral dark zinc/charcoal surfaces (`#0d0d0f`–`#1a1a1f`), white primary buttons (`#f4f4f6`), emerald completion indicators (`#34d399`), Pipeline-first left panel with 8-segment progress bar and active next-stage card, scene passes (`Camera angles`, `Environment overhaul`, `Add post processing`, `Shading pass`) placed under `Scenes built` instead of a separate top workflow bar, `Chat | History` assistant tabs, and a stepped Build quality slider.
- Preserved all existing Electron IPC contracts and renderer capabilities; `Solid | Look` in the transport bar reflects whether a rendered video/preview is active rather than claiming an unimplemented live Blender viewport switch.

## 2026-11-27 — Consistency strategy: rigged 3D cast is the backbone

- Keep the deterministic Blender/USS path as the consistency mechanism. Do not use end-to-end AI video generation for characters; fixed geometry and code-driven camera/pose/light data prevent the frame-to-face/outfit drift that diffusion video produces.
- Our current cast is generated from parameters per project/shot, not loaded from a persistent pre-rigged mesh library. After productizing the documentary producer, the next product layer is a versioned local Library of reusable cast, rig, set, pose and scene-recipe assets with IDs referenced by shot plans.
- Google Flow remains an optional background/prop source through manual PNG import. Its Asset Binder, multi-angle reference sheets, saved voices, ingredient locking and last-frame chaining are not implemented and must not be claimed as connected.

## 2026-11-17 — Retire the Blender mannequin from new 3D Cartoon builds

- New 3D Cartoon Shorts builds always use the Three.js USS adapter. The build dialog presents Three.js as the engine, and the quality copy no longer claims Blender sampling. Blender remains in the separate Documentary pipeline; legacy Blender cartoon projects remain readable/exportable for compatibility but are not used by new builds.
- Removed the locally generated action/mannequin preview frames and their temporary Blender smoke scripts from `.runtime-test/creatorize-opus-study/`. Kept the owner-supplied tutorial samples and written technical observations.
- Updated the studio palette toward charcoal and deep teal with coral action accents, based on the reviewed Creatorize UI frames. This UI polish does not improve the renderer's visual quality by itself.
- The next visual iteration must replace the simple Three.js primitive cast and generic sets with an original, designed cast/set kit, then render and inspect a fresh short. Do not claim Creatorize quality parity.

## 2026-11-17 — Measured acting for the original 3D Cartoon Shorts kit

- Use the Creatorize tutorial's measured motion ideas as technical study: brisk gait timing, contact-driven sit/bounce, a fast surprise reaction, discrete blink/face changes, and an eased camera push. Keep the character design, animation, scripts, sets and props original.
- Expand the validated 3D Cartoon action vocabulary with `walk`, `sit_down`, `jolt`, and `blink`; implement deterministic motion in Blender and simple matching motion in the Three.js scene renderer. Build quality now adds style-specific direction and self-check language to the shot-planning prompt.
- This is an acting/timing slice, not a quality parity claim. Rounded mannequin characters, sparse procedural environments, no contact-aware prop system, and no word-timed action cues remain gaps. Study notes: `docs/CREATORIZE-CARTOON-BUILD-STUDY.md`.

## 2026-11-17 — Originality and creator identity from the Ricks Clips strategy video

- Use the owner-provided tutorial as technical and product research. Study its general principles: question-led hooks, recurring identity, clear cause/effect, specific camera viewpoints, and continuous iteration. Do not copy its creator's characters, scripts, assets, or signature visual combinations.
- Explore channel-level tools for identity consistency and repetition checks across the user's own catalog. Treat viral performance as an experiment measured against that creator's baseline, not a promised outcome or a claimed recommendation-system formula.
- Full notes: `docs/RICKCLIPS-ORIGINALITY-STUDY.md`.

## 2026-11-16 — Remove Lemo-Opuscar integration entirely

- Removed Lemo-Opuscar from the style picker, renderer, Electron IPC, build/mix/verify/edit/export paths, packaging scripts, and repository vendor assets. Existing Lemo project files are preserved as data, but the app no longer opens or renders them.
- Removed the built-in sample film from the home/project UI so the workspace opens on the owner's real projects.
- Removed the Projects page's folder/ZIP import controls because they only displayed unsupported/not-yet-available messages. Keep import out of the UI until a real general-purpose import workflow exists.
- The Styles page now reflects the same supported picker list. Current rendering paths remain experimental and must not be presented as quality-parity engines.

## 2026-11-16 — Simplified production settings and 3D render controls

- Removed the Image provider selector and the voice-provider, graphics-mode, manual Blender-path and Whisper-path/model controls from Settings. Existing saved values are preserved; this change removes the UI controls without deleting stored credentials or project data.
- Simplified the voiceover chooser to a recording or local computer voice; removed the unused ElevenLabs, Fish Audio and Gemini voice choices after removing their setup fields.
- Added a 3D engine choice: Blender or the existing Three.js/WebGL renderer. Three.js converts validated 3D Cartoon Shorts scene plans to a native vertical scene; Blender retains the USS renderer and supports imported Flow environment PNGs. The Three.js route is a lighter, simpler geometric style, not a replacement for Blender's feature set.
- Added Faster, Standard, Verified and Ultra build levels. They control shot budgets (8/10/14/18), Three.js export frame rates (18/24/30/30), and Blender render samples (8/12/16/24). These settings affect local planning/render effort; they are not equivalent to Creatorize's internal Ultra Edit agent workflow.
- Flow workflow: each 3D build saves `flow-shot-prompts.txt`; Settings opens Flow, and a Blender 3D project can import downloaded PNG environment images and refresh its preview. Google's documented Flow flow is browser-based; no supported direct Flow job API was found, so this is a prompt/download/import bridge rather than automatic authenticated Flow generation.
- `npm.cmd run build`, Electron `node --check` for main/preload/render, and `package-app.ps1` passed. Installed app at `%LOCALAPPDATA%\Programs\Creatorize`. No test suite or hands-on desktop walkthrough was run. The Three.js cast remains simple geometry; visual quality still needs improvement.

## 2026-11-16 — Ricks Clips spear-and-shield audio-match build

- Located the matching original short, [An Unstoppable Spear vs an Unbreakable Shield](https://youtube.com/watch?v=PLe2Gu3FDuA), and built a 45.013-second `3D Cartoon Shorts` project from its spoken script and source audio. App Whisper alignment and the validated USS plan produced 18 shots; four newly generated environment plates were added to the project.
- The full Blender export exposed dark inverted-hull fill on characters. Disabled those ink shells for body/head/limb primitives in `electron/core/blender/cz.py`; this is a renderer correction, not an animation-quality upgrade. Rendered 1,081 frames at 720×1280/24 fps. The delivered MP4 uses the extracted original stereo audio remuxed onto the generated picture.
- Visual review shows the cast is still primitive mannequin geometry, with simple poses and some weak/blank set coverage. The render is a functioning same-audio comparison draft, not a match for Ricks Clips or Creatorize's showcased quality. The app-generated intermediate export has mono cleaned voice; the separate `-Source-Audio.mp4` file uses the original stereo track.
- No test suite was run. Keep this user-requested project and output in the app workspace. Next: (1) improve reusable character silhouettes, clothing and expressive poses, (2) build shot-specific 3D set/prop blocking and camera staging, (3) run another source-audio comparison after those visual changes.

## Screenshot-inspired editor workflow, 2026-11-16

Added a persistent production bar to the existing editor, with working navigation for project setup/build/sound/export and focused review prompts for camera, environment, post and shading. These review buttons seed the existing whole-video AI edit field; they do not imply that each is a separate rendering subsystem. The shot list, pipeline, portrait preview, timeline, assistant review suggestions and undo remain the underlying editor.

## Google Flow UI entry, 2026-11-16

Settings now opens Google Flow in the system browser. This is only the tutorial's browser sign-in step: Critterize does not read that session or submit Flow image jobs. The UI must say so and keep the configured fal/Gemini/ComfyUI provider as the actual scene-art path until a supported integration is built.

## 2026-11-16 — Connect the Creatorize 3D Cartoon Shorts path

- Inferred the selected target as the Creatorize dimensional recreation on the tutorial's right, because that is the 3D look the transcript shows being rendered with Blender. Keep original stories, cast and assets.
- Connected a selectable vertical `3D Cartoon Shorts` style to the existing USS + Blender prototype: CLI agent returns a validated, narration-duration shot plan; up to four optional generated environment plates use the configured image provider; Blender makes a 360×640/12 fps preview; the editor plays/scrubs that preview; per-shot changes validate against the same USS and support scene undo; export rerenders 720×1280/24 fps and muxes narration/music with FFmpeg. Added Blender readiness to Settings.
- Limitations remain material: Flow browser session is not connected; this app path uses the configured fal/Gemini/ComfyUI image provider. The cast is still a primitive mannequin, actions are idle/talk, the shot/environment vocabulary is small, there is no Solid/Look switch, no model/effort/time-limit control, and `Verified`/`Ultra` do not perform the tutorial's Ultra Edit loop. Do not claim visual parity.
- Typecheck and production build passed. Blender/FFmpeg smoke films rendered 24 frames and then 2 frames using a synthetic PNG backdrop; the final frame was visually inspected and the backdrop now fills the frame. No test suite was run. Full app UI/agent flow and a representative AI-backed quality render remain unverified.

## 2026-11-16 — Full-frame Ricks Clips / Creatorize workflow study resumed

- The owner resumed the study after supplying the transcript. Decoded all 32,090 frames (640×360, 30 fps, 17:49.667), compared every adjacent frame after 160×90 grayscale downscale, and generated 321 sequential contact sheets covering every frame. The comparison metric detects temporal pixel changes, not semantic content or animation quality; visually reviewed representative sheets across the complete timeline. No build, tests or app code changes were made.
- Current app audit: local audio cleanup/timing, CLI agent selection, editing and export exist. The visible style picker lacks 3D Cartoon Shorts. The USS/Blender code exists but has no production imports from app code. Flow is not connected; existing image choices are fal.ai, Google AI Studio and ComfyUI. The app's Standard/Verified/Ultra are not the video's Ultra Edit/model-effort/time-limit controls. Details are in `docs/RICKSCLIPS-STYLE-STUDY.md`.
- Keep implementation paused at the architecture decision until the owner selects the target: source look at left or Creatorize 3D recreation at right. The transcript most directly demonstrates recreating the right-hand result. If chosen, integrate the existing prototype as a complete connected path, expand its primitive character/action vocabulary, add shot review/fix/undo, and only then assess visual quality. For Flow testing, connect a user-owned signed-in browser session; never request account credentials. Use original characters and story material.

## 2026-11-16 — Study of Ricks Clips / Creatorize style comparison video

- Studied https://youtu.be/cFBai0twzOA across its 17:49 runtime using 720p frames sampled every 5–10 seconds and a one-second sample of its Creatorize preview. Technical observations are preserved in `docs/RICKSCLIPS-STYLE-STUDY.md`; the downloaded video and frame samples are temporary and are to be deleted after this analysis.
- The video shows two different visual targets side by side (Ricks Clips source and Creatorize's 3D recreation). Before locking a style kit into the engine, get the owner's choice. Current 3D Cartoon Shorts architecture most directly fits the Creatorize recreation on the right.
- The visible result depends on stable stylized character identity, expressive pose/face changes, richly staged subject-specific sets, oversized readable props, portrait framing and narration-timed cuts. Do not use camera movement over one still image as a substitute. These are observations and implementation hypotheses, not reverse-engineered source code.

## 2026-11-13 — 3D Documentary look fixes from the draft look-through (the fix round)

After the first draft of `the-night-the-gate-opened`, a still-frame look-through of all 9 shots produced a fix round, fixed and verified frame-by-frame in the second draft:

- **Overhead lighting is a narrow, steep pool** (32° cone, lamp just under 3.0 so corridor ceilings never block it, aimed at the subject's feet-chest axis). The wide cone painted huge soft ellipses high on walls that read as floating glows, a shallow aim threw the pool past the subject leaving an unintended silhouette, and lamps above a corridor ceiling lit only the ceiling's top. Hard small shadow sources (size ≤ 0.3) are both the reference's signature look and nearly speckle-free in EEVEE.
- **Tight interiors need explicit camera positions.** The `wide` preset pulls back ~8.6 m; in a 4.4 m corridor that puts the camera behind the wall (black frames). Corridor shots in the shot plan now carry explicit `position`/`target` — matching the reference shot plans, which always specify exact placement.
- **Street accent windows are thin emissive red boxes** protruding from facades, not lit planes: plane primitives lie flat in XY, and a lit red surface under the key blows to white.
- **Poses are skeleton targets**: each limb is aimed from shoulder/hip to an explicit hand/knee point with a track quaternion (doc.py `_P`/`_aim_limb`), replacing hand-derived euler guesses that put arms inside the torso. All 13 poses verified on a pose-sheet render.
- **Lighting rules**: stale per-shot lamps are deleted between shots (they accumulated and leaked office keys into later shots); non-cast actors are hidden per part (root-Empty `hide_render` does not hide children); corridor fluorescents carry small point lights so the corridor recedes.
- Throwaway probes deleted after approval of the look: `scripts/doc-probe.cjs`, `scripts/doc-pose-sheet.cjs`, `scripts/tmp-settings-check.cjs`, `.runtime-test/doc-probe|doc-pose-sheet`, `electron/core/blender/probe_ink.py`, stale `__pycache__`.
- `package.json` test glob now includes `electron/core/*.test.cjs` (68 tests: 67 pass, 1 skip, 0 fail; typecheck clean).

## 2026-11-13 — Pivot: 3D Documentary is the first complete style

Owner confirmed (question asked after the reference study): drive **3D Documentary** to the first complete, meaningful end-to-end short, ahead of 3D Cartoon Shorts. The Cartoon Shorts USS/Blender toon core (see below) stays as built work; its pose-vocabulary idea carries over as a named pose library with per-body fitting, per the reference's "poses make or break it" finding. Documentary target shape per the study: narration → silence trim → word timing → beat table → shot plan (diorama + camera + pose tokens + honesty annotations) → cast/assets → per-shot diorama build → still look-through → honest fix → export with sound-design toggle.

## 2026-11-13 — Reference study recorded: Creatorize is an agent harness around a deterministic render loop

Completed the owner-directed study of g russ's build video (youtu.be/x1uKVjBx5Co, Stasi documentary, 27 min; temporary download deleted after study). Findings recorded in `docs/CREATORIZE-REFERENCE-STUDY.md`. Key facts: the product is "your own Claude makes the video" — an agent harness (Fable 5.2 at High effort, Berserk autopilot) driving a deterministic pipeline: voiceover → silence trim → word timing → beat table (named beats with second ranges) → agent shot plan (constrained vocabulary: camera/lens, FIRST FRAME/LAST FRAME placements, pose tokens, honesty annotations) → Meshy cast + Higgsfield textures → per-shot diorama builds by an agentic crew → still-based look-through critique (findings grouped KEEP/POSES/LOOK) → honest fix report → export with sound-design toggle. A local `poses` CLI exposes a 29-pose library, one pose per character, fitted to that body ("poses make or break it").

Implications adopted: (1) the engine core is a validated tool loop around a deterministic renderer — matching our USS + director + Blender/Three plan — not a different render engine; (2) the concrete missing pieces are a named pose library with per-body fitting, a diorama scene builder, still-frame look-through critique, and honest fix reporting; (3) 3D Documentary (posed characters in dioramas, camera moves, hard light) is far more tractable locally than fully animated 3D Cartoon Shorts and is the candidate for the first complete end-to-end demonstrable result, per the owner's priority of reaching a meaningful output soon. Final style-first choice still to be confirmed with the owner.

## 2026-11-13 — Engine-from-scratch build: 3D Cartoon Shorts, Blender final + Three.js preview

The owner directed a from-scratch implementation of the Creatorize backend and animation engine, based on the current creatorize.io product study (site re-fetched 2026-11-13: 3D Cartoon Shorts headline style with Build / Camera angles / Environment overhaul / Post processing / Shading buttons, 5 named cameras, Routines, Berserk autopilot, Meshy cast option; 3D Documentary in beta). Owner selections: build around **3D Cartoon Shorts** first, and use **Blender for final rendering plus a Three.js preview adapter** from the same scene data (the reference's Solid/Look split), which also fits the local Intel UHD 620 iGPU (draft renders low-res, EEVEE export slow but workable — Blender 5.2.3 and FFmpeg are installed and proven).

Architecture: a new `electron/core/` engine behind the preserved UI — versioned Universal Scene Specification (USS), style kits, agent director loop (art-direction + probe-render critique with per-change undo), validated per-shot bpy scripts through a helper API, Three.js deterministic preview, Whisper word timing as the timing anchor, FFmpeg export. Build order: USS schema → Blender helper API + toon look module → director loop → preview adapter → scoped build buttons + undo → audio/export integration → hardening.

## 2026-11-12 — Fast shot-image workflow for documentary quality comparison

- For the next visual comparison, use a small set of polished, subject-specific still images as shot assets, add restrained deterministic camera reframing, captions and edit timing, then encode locally with FFmpeg. This is a simpler asset-led test than building sets from generic 3D primitives.
- The Titanic demo in `out/shot-image-documentary-demo/` is illustrative AI-generated artwork and must be labeled as reconstruction, never as archival evidence. It is a standalone experiment, not yet wired into the app. The output is silent because System.Speech has no usable voice on the current host; restore narration through a working configured provider before treating it as a complete documentary pipeline.
- Keep generated images as project assets and cache them in the eventual app flow. Do not promise equal quality to the supplied references until the owner reviews a representative video.

## 2026-11-12 — Blender plates in the native documentary path

- Added `electron/documentary-blender.cjs`; when Blender is available, Documentary Depth builds render a 1280×720 still per distinct visual mode and reuse those cached plates as film backgrounds. The film keeps deterministic Three.js camera animation and audio muxing. If Blender is unavailable or a plate fails, it falls back to the local procedural scene. This avoids requiring the user to import film source code.
- Verified a Blender 5.2.3 underwater plate (about 90 seconds), loaded it in the documentary Electron renderer (no errors), rendered a five-second 1280×720 H.264 MP4, ran `npm run build`, `npm run typecheck`, and `npm test` (67 pass, 1 skip), packaged and launched the Windows app.
- This is still a prototype: it reuses static generic plates and does not match the supplied videos' custom cast and animated 3D scene quality. Blender plates are illustrative, never historical evidence. Research/source UI, real credited archive assets, Meshy, scene-level Blender motion, shot repair/undo, and a complete in-app export walkthrough remain future work.

## 2026-11-12 — native Documentary Depth generation from script

- Replace the prebuilt-folder requirement for new builds with `electron/documentary-native.cjs`: reviewed narration becomes a validated shot plan and a deterministic Three.js film using the local Documentary renderer. It creates a staged archive desk, a map beat and procedural 3D reconstruction beats. Generated visual cards explicitly say archive source material was not supplied; reconstruction shots are labeled illustrative. Existing folder import remains for compatibility.
- `electron/main.cjs` now routes Documentary Depth build to this native path and uses existing project narration if present. Verified Vite build, TypeScript, the existing test suite, and one generated 8-second Electron frame smoke render. Full MP4 export and the complete desktop UI path have not been exercised.
- Do not imply the reference quality is achieved: sourcing/archive assets, visible research/source review, custom cast assets, shot fixes/undo, and quality export validation remain outstanding. Current renderer output is a procedural storyboard-style first slice.

## 2026-11-12 — versioned documentary shot-plan contract

- Added `electron/documentary-spec.cjs` as the first engine-neutral Documentary Depth contract (version 1). It validates unique source/shot ids, http(s) source URLs, non-overlapping shot timing, supported archive/map/reconstruction modes, camera framing, and source references. It distributes reviewed narration across timed visual beats without inventing source claims.
- The current imported-film build writes and validates `documentary-plan.json`; optional `sources.json` in an imported film folder is kept as source metadata. This is groundwork only: it does not conduct research, create film assets or `film.js`, replace folder import, or provide documentary shot editing.

## 2026-11-12 — Creatorize 3D Documentary references integrated as style guidance

At the owner's direction, downloaded and sampled two public videos from g russ: “Fable 5.2 + Creatorize = Netflix-Level Documentary (Copy Me)” and “Fable 5.2 Just Killed Video Editing (For Real This Time).” Created an original, reusable 3D Documentary style kit with source/evidence, asset provenance, desk-to-reconstruction visual grammar, camera, lighting and review requirements. Wired the kit into Documentary Depth project agent context and updated its picker description. The temporary video files are study material, not app assets. The current app still requires an imported film folder; the style kit does not implement automatic topic/script-to-film generation or documentary repair stages. Meshy and high-quality external cast assets shown in the references remain unintegrated.

## 2026-11-11 — 3D Documentary product workflow

The owner chose Creatorize's 3D Documentary workflow as the next product focus. A project accepts either a topic or a supplied script. For a topic, the app researches it, presents sourced research, drafts a script for owner review, then continues through narration/timing, documentary build, look-through and fixes with undo, and export. The visual format pairs archival photos, maps and papers on a lit desk with 3D reconstructions of the narrated events, in 16:9. Treat the public page as workflow/style reference, not evidence of Creatorize's internal implementation. Do not require users to import a prebuilt film folder for new projects; keep legacy import only for compatibility.

## 2026-11-11 — Modular Critterize architecture and first vertical slice

The owner selected the modular architecture: Electron/React studio; Node application services for projects, assets, agents, jobs, IPC and rendering; provider-neutral AI director responsibilities; a versioned Universal Scene Specification; style kits and engine adapters (Three.js preview, Blender final-quality option, later 2D and motion graphics); render workers; and FFmpeg composition/export. Agents direct validated tools and structured data rather than serving as animation engines or writing unconstrained film pages. Build one complete 3D Documentary path first, then add engines/styles based on measured needs. This supersedes Lemo-Opuscar as the production backend; the subsequent 2026-11-16 decision removes the Lemo implementation entirely.

## 2026-11-11 — Reusable custom Lemo style from channel study

The owner clarified that the requested result is a reusable style reference inside the app's Lemo workflow. Added the original `Dimensional Cartoon Stories` package, with channel-study observations, production guidance and an experimental picker entry. Two frame tests did not reach the desired visual quality; do not label the style a faithful match or production-ready. Continue improving the production system and validate a representative film before claiming parity.

## 2026-11-11 — Channel study for original short

At the owner's request, public Ricks Clips Shorts were downloaded temporarily for visual study, with original characters, story and art for the resulting film. The downloaded videos were removed after study. Portrait rendering uses a screen-safe 405×720 offscreen viewport scaled to 720×1280 until a native-resolution approach is verified.

## 2026-11-11 — Lemo-Opuscar integration direction

The owner selected Lemo-Opuscar as the proposed production backend while retaining the existing Electron/React UI and a Creatorize intelligence/director layer. Integrate incrementally, preserve existing project data, and build a Creatorize-specific character/animation layer. Evaluate Claude Code, Codex and OpenCode independently; model parity and character continuity are unproven. Cloud rendering is a later option. Lemo's MIT code requires retaining its notice; demo media and third-party assets have separate terms. This supersedes the earlier assumption that coding agents must not be runtime production dependencies.

First implementation: a separate `Lemo Film` path accepts agent-authored, self-contained pages using the upstream `DUR`/`READY`/`render(t)` contract. It uses Creatorize's Electron and FFmpeg for isolated frame rendering and audio export; this is a compatibility adapter, not the upstream renderer, tools or style library. Full upstream integration and agent/character validation remain open.

Subsequent work imports the upstream core, production tools and 66 style guides, preserves their licence, connects the guides to the picker and embeds the shared picture utility library. Full tool execution and multi-file/asset workflows remain future integration work; exposing style guides does not prove their visual fidelity.

The next step adds multi-file Lemo pages on a restricted tokenized loopback server, with upstream core and bundled Three.js imports, isolated preview/export, AI editing and cue extraction. Upstream Python audio tools and arbitrary binary project assets remain unconnected.

## 2026-11-11 — Remove reference materials and demos

The owner requested removal of videos, style skills, references and test/demo projects and outputs while keeping the UI functional. The five identified draft demo projects were removed from the app workspace; real user projects remain out of scope. Await the owner's new backend direction. Earlier reference and style-source decisions below are superseded.

## 2026-11-06 — Local original animation engine

Build character, motion, environment and director systems that run locally. Development agents can assist development, but are not required to produce animations. Do not train models or introduce generative image/video services. Keep Three.js unless a benchmark demonstrates a reason to change. Design for the owner's i5-8350U, 8 GB RAM and integrated graphics.

## 2026-11-06 — Clean slate for references

Superseded 2026-11-07: the old references and style-specific generation planners were removed from the active working tree. Use only the current owner-supplied skills and references listed in `docs/STYLES.md`. Keep the UI and existing output/project data intact; use references for technical analysis, not training or copying.

## 2026-11-06 — Repository is the source of truth

Use `AGENTS.md` as the shared instruction file and `CLAUDE.md` as a pointer to it. Store tool-neutral skills in `skills/`, register them in `docs/SKILLS_REGISTRY.md`, record decisions here, and maintain `docs/HANDOFF.md` at session boundaries. Standardize commands in `package.json` and `docs/COMMANDS.md`. Commit working steps when feasible, without including unrelated work or user data.

## 2026-11-06 — Empty project list and style organization

At the owner's request, clear app projects and project files and do not automatically recreate a sample project when the database is empty. The earlier plan to keep twelve style-picker entries and prepare placeholder folders was superseded: retired placeholder folders have been removed, and only supplied current materials remain indexed in `docs/STYLES.md`.

## 2026-11-06 — Retire old selectable styles

The owner subsequently decided to remove the twelve legacy styles from the app's selectable list. Add new styles individually only after the owner provides material and an implementation is visually checked. The later clean-slate request removed their empty placeholder folders as well.

## 2026-11-06 — First three new style sources

The owner supplied Roblox shorts, arcade motion graphics and editorial motion graphics skill packages and a combined preview. Preserve the supplied Markdown as research material; adapted, tool-neutral notes in `skills/` follow our local-engine rules. Analyze references without training models or copying assets. Keep the styles unavailable until original implementations are rendered and inspected.

## 2026-11-06 — Three early app testing styles

Superseded 2026-11-07: earlier prototype pipelines were rejected because they did not follow the supplied methods. Build Roblox, arcade and editorial styles from the owner's supplied packages. The earlier generic Roblox renderer and simple keyword-driven arcade/editorial specimens are not valid implementations. Keep each style out of the picker until its new implementation can be rendered and inspected.

## 2026-11-06 — Documentary Depth runs in the app, locally

The owner supplied the Documentary Depth skill (a Claude Code skill in which an agent writes each film's film.js) and chose to make it a local in-app style instead of a per-film agent workflow. Its engine (MIT-style "ours" licence) is copied to `documentary/engine/` and rendered by Electron itself (offscreen window, `hf-seek` per frame, ffmpeg), not by HyperFrames or WSL. Three.js comes from the app's node_modules (0.186.1 instead of the skill's 0.181.2; the Indianapolis example renders identically to the supplied preview), and GSAP 3.14.2 was added as a dependency. HTML panels need Chromium's `CanvasDrawElement` blink feature. The next step is a local director that builds the film from the script, word timing, places and the owner's own sourced photographs, with the beat table shown for approval as the skill requires. Example films' photographs are test material only.

## 2026-11-07 — Retire old animation references and pipelines

The owner clarified that the old references and generation method must be removed from the active working tree because they interfere with new supplied materials. Old style planners/pipelines, the old Roblox local director and reviewer/repair wiring were removed or disabled. Do not resurrect them from Git history or use them as guidance. Keep the UI and existing project/output data. Shared renderer modules may remain until their live imports can be replaced safely; their presence does not authorize using the retired workflow.

The first new Roblox comparison is an original technical prototype using the owner-supplied avatar and face implementation. Its 8-second silent output is `out/new-roblox-comparison.mp4`. It was frame-inspected and remains visibly rudimentary; it must not be presented as a completed or app-ready style. Arcade and editorial remain unvalidated until built from their new supplied packages.

## 2026-11-07 — Lock supplied styles for persistent app use

The full 224-file Roblox/arcade/editorial source package is preserved at `references/owner-supplied/three-style-pack-v3/`, with a SHA-256 manifest. These files and the adapted `skills/` docs are the persistent source of style knowledge, so future sessions and video projects do not depend on chat history. Each style must become its own app project path with its own local pipeline. Keep all three unavailable until supplied-method original examples are visually checked; match the visual language closely without copying the references' exact scenes, cast or story.

## 2026-11-07 — Ricks Clips–style and Vox-style tests, built locally

- Two new style skills were added: `skills/ricks-clips-style/` (face-kit toon shorts) and `skills/vox-collage/` (archival paper-diorama explainers). Both sources are hash-locked in `docs/VOX-AND-RICKS-SOURCE.sha256`.
- The owner asked for an exact clone of a Ricks Clips short to compare against. We did not clone it, because its characters, story and sets belong to that channel. We measured it instead (`scripts/motion_profile.py`, PySceneDetect, Whisper) and made an original short in the same style to compare with those measurements.
- The Vox package's pipeline uses ElevenLabs API, kie.ai, GPT image and Seedance generation. Those services are not used, in line with the local-only rule. We kept its look, shot formula, named beats and speech-locked clip timing, and render them with `src/vox/collage.js`.
- New kits: `face-kit` (`src/face-kit/short.js`) and `vox-collage` (`src/vox/collage.js`), routed in `src/render.ts` and exported natively at 1080×1920. Test builds come from `electron/style-test-build.cjs`, which runs fully local: Windows voice, Whisper timing and synthesized sound effects.

## 2026-11-07 — Cartoon history style: original hand-drawn vectors

- For the cartoon history explainer (`skills/cartoon-history/`), the owner chose original hand-authored vector art. A licensed kit and a simplified kit were the alternatives.
- Characters are drawn in Canvas2D from parametric vector parts placed on a head sphere and a body volume (`src/history/rig.js`). One drawing set therefore covers every turnaround view.
- The design is our own: a pebble head with small ears, a tiny nose and glinting oval eyes. It is not the reference channel's characters.
- Identity must pass the automatic silhouette test before a character is used in a film.
## 2026-11-07 - Local thumbnail composition

- The Thumbnail Reference control accepts an owner-selected image. Generate thumbnail composes that image, or an exported video frame, with optional text locally at 1280x720. It does not interpret a prompt as an image-generation request or call a generative service. Generated PNGs are saved as new project files so earlier files are preserved.

## 2026-11-07 - Optional assistant-written narration

- At the owner's request, users may ask their selected configured assistant to draft narration for current styles, or paste their own. Scene planning and rendering remain local; using an assistant to write a script is optional. Drafts are presented for review and existing voiceovers must be checked for matching narration.

## 2026-11-07 — Allow generative services; drop the single-machine target

- The owner removed the "no generative image/video services" restriction: the app may generate image, video and voice material where needed to reach reference quality. Chosen scope: AI image generation for art assets (backgrounds, set pieces, cutouts, textures) and AI voice for narration; no end-to-end AI video generation for now. Both cloud APIs (owner-configured keys) and local open models are selectable in Settings. The local deterministic engine (director, timing, layout, motion, compositing, export) stays the core; generated assets are cached and versioned like project assets. AGENTS.md and ARCHITECTURE.md were updated to match.
- The app is no longer tied to the i5-8350U / 8 GB RAM machine. Target ordinary consumer Windows and macOS machines. Replace Windows-only dependencies (SAPI voice, PowerShell packaging, Windows paths, Edge-specific headless tricks) with cross-platform equivalents. macOS distribution starts unsigned (no Apple Developer account); signing/notarization can be added later.

## 2026-11-07 - Blender deferred; revenue first on the Canvas styles

Owner's priority is making money with the current app before upgrading hardware. Blender Phase B is deferred: on the i5-8350U integrated GPU an EEVEE short is an overnight render, and no lighter Blender version or alternative engine matches EEVEE's output (render speed is GPU-bound). The four working Canvas styles (Face-kit, Vox, Editorial, Arcade) are the monetization path now; Blender stays installed with the proven integration (`electron/blender.cjs`, toon test) for Phase B on a GPU machine or after revenue.

## 2026-11-07 - Legacy Canvas engines deleted; app narrowed for the 2-week deadline

With the owner's 2-week deadline and the Blender direction, all retired render engines were removed from the working tree (owner-approved deletion pass): `src/flat/` (13 files), `src/paint/`, `src/lowpoly/`, `src/scp/`, `src/build3d/`, `src/new-roblox/`, the demo comparison renderers (`arcade-demo.ts`, `editorial-demo.ts`, `roblox.ts`), `electron/new-roblox-comparison.cjs`, their tests, and ~30 stray root log/probe scripts. `render.ts`, `ScenePreview.tsx`, `App.tsx` and `types.ts` were rewritten without those branches; tsc, tests (64 pass) and vite build are green. Consequences, accepted knowingly: **Roblox Shorts is out of the picker** (its prototype renderer was the weakest and returns on the Blender pipeline); old flat/paint/lowpoly/scp/build3d projects fall back to the generic Three preview; the three sampleDemo comparison projects lose their dedicated renderers (exported MP4s still play). Remaining renderers: Editorial, Arcade, Face-kit, Vox, Documentary, generic fallback. Root data files (`video.mp4`, `stories/`, `out/`) untouched.

## 2026-11-07 - Blender-driven per-shot pipeline for the 3D style (from reference study)

Frame-level study of the reference app's own tour and demo videos (`docs/CREATORIZE-REFERENCE-STUDY.md`, downloads owner-authorized) shows its quality comes from rendering in **Blender** (EEVEE toon look: ink outlines, contact shadows, DOF, motion blur, colour grade) with **one bpy Python script per shot** authored and critiqued by the assistant in an agentic loop, plus Solid/Look preview split. Our hand-written Canvas2D/WebGL renderers cannot reach that ceiling. Direction: add a Blender-driven pipeline for the flagship 3D style — detect/configure Blender, render headless, assistant-authored per-shot scripts validated by the app — while existing local renderers keep serving the styles they already cover. UI alignment now has measured frames to work from (dark green-black theme, Getting Started progress, per-shot thumbnails with script names, Solid/Look toggle).

## 2026-11-07 - Agent-driven scene build is the quality approach

- The reference product's quality comes from the assistant art-directing every scene at build time inside fixed style vocabularies, not from a better renderer. Creatorize adopts the same approach: for styles with a schema (Editorial first), Build asks the configured CLI assistant to choose each scene's device/action/image requests from the renderer's real vocabulary, while timing stays local (beats snap to measured word spans, never model guesses). Validation rejects unsupported values and falls back to the keyword planner.
- Click-to-change editing is implemented through the existing assistant panel: the `fix` stage for local styles now patches the scene JSON via the assistant (narration, word timings and shot ids protected; generated image assets never leave the app). Each change is recorded in a `scene_edits` table; Undo reverts the last change.
- Image generation providers: fal.ai (cloud), Google AI Studio (cloud) and a local ComfyUI endpoint, selected by `image_provider` in Settings; scene art is generated during Build from assistant prompts and cached per project (`assets/` keyed by prompt hash, embedded as compressed data URLs). `voice_provider` (system/ElevenLabs/Fish/Gemini) selects the Automatic-mode voice; the Windows-only hardcoded system voice is gone.
- macOS: `package-mac.sh` builds an unsigned `Creatorize.app` (same layout as the Windows package); Whisper defaults to a PATH-installed `whisper-cli` with the bundled model on macOS; dev CLI tools use the cross-platform `localSpeech` instead of inline SAPI. The mac script has not been executed (no mac here) and is marked untested.

## 2026-11-07 - Optional research-driven automatic mode

- At the owner's request, automatic mode may use connected YouTube data and the selected assistant to research recent public videos and propose an original concept, then generate a local Windows narration and run the existing local production pipeline. Research is inspiration, not permission to copy assets, titles or stories. Save the sampled sources and distinguish estimated views per day from proof of virality. Never publish automatically; the owner reviews the exported draft. Existing style and local-renderer limitations still apply.
# 2026-11-16 — Creatorize gap analysis and documentary entry point

- Compared the current product with the owner's 15 Creatorize UI screenshots and public product workflow. Findings and staged implementation/acceptance plan: `docs/CREATORIZE-GAP-ANALYSIS.md`.
- Root cause of weak visuals is renderer vocabulary and missing source-linked art/review loops, not a lack of prompt length. Keep the existing deterministic engines while the first complete documentary style slice is built; do not adopt Remotion until licensing and distribution are evaluated.
- Expose the existing `Documentary Depth` native builder as `3D Documentary` in the new-project style picker. The Electron create handler maps that visible name to the existing internal style and forces 16:9. This changes discoverability only; documentary images remain illustrative unless sourced assets are supplied, and documentary verify/fix is still incomplete.

## 2026-11-16 — Screenshot-aligned controls and evidence-linked documentary projects

- Implement the useful screenshot workflows on existing app surfaces instead of replacing the interface: saved gallery thumbnails and channel filtering, voice choices only for credentials already present, thumbnail art using the configured image provider, and persistent routine quality/direction settings.
- Keep the 3D Documentary path on the local renderer. Its version 2 plan carries stable source, claim, asset and shot references; version 1 plans are upgraded for compatibility. Openverse search is limited to commercially licensed results, and imported images retain creator/license/source attribution. The owner remains responsible for verifying the original asset and license.
- Documentary Verify is structural validation, not visual or factual verification. Fix may edit only supported direction fields, preserves evidence and timing, refreshes the full preview, and supports undo. Do not present the quality levels as guaranteed visual quality.
- Screenshot review and implementation status are tracked in `docs/CREATORIZE-GAP-ANALYSIS.md`. Automatic research/fact checking, remote download, per-shot rerender, vision-based review, scheduler graph, and further visual inspection remain open.

# 2026-11-23 — Compact editor UI

Keep the existing charcoal, deep teal and coral studio palette while adapting the editor to the supplied Creatorize UI references: compact navigation, pipeline before shots, central preview and timeline, and an assistant panel. Preserve the existing actions and project data. The active editor still needs visual verification at normal and narrow sizes.

# 2026-11-23 — YouTube connection settings

Keep OAuth client configuration out of the creator-facing Settings UI. Use the owner-provided public desktop client ID as the app default, preserving existing saved IDs, encrypted secrets and tokens for compatibility. Live authorization remains to be verified; do not embed a secret in source.

