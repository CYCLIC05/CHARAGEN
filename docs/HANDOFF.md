# Handoff

## One Style Only (`3D Cartoon Shorts`) — 2026-12-28

- Completed:
  - `src/StylePicker.tsx`: Restricted `styleNames` / `styleDescriptions` / `previewImages` to **only** `3D Cartoon Shorts` (removed `Stick Stories`, `Roblox Story Shorts`, `Pixel Art`, `Vox Collage`, `Flat Explainer`, `3D Documentary` from the picker).
  - `src/App.tsx`: `CreateModal` defaults to `3D Cartoon Shorts` + Vertical `9:16`; `Overview` quick-starts, `Build` modal (`ModernGL` default, `Three.js` fallback), and `Export` modal cleaned of Documentary/Blender/deleted-kit paths; `stageAction()` fails clearly if an old project uses a removed kit.
  - `src/ScenePreview.tsx`: Replaced `DocumentaryPreview` / `StickmanPreview` / `BoardPreview` branches with an explicit removed-kit message.
  - `src/RoutinePanel.tsx` & `src/SettingsPanel.tsx`: Switched `createTopic` to `3D Cartoon Shorts` (`vertical`) and replaced the Blender card with `ModernGL Cartoon Engine`.
  - `electron/main.cjs`: `runStage()` fails loudly for any `project.style !== '3D Cartoon Shorts'` naming the removed kit, never silently converting old projects.
- Verified: `npm run typecheck`, `npm run build`, and `npm test` (`122` passed, `1` skipped, `0` failed); packaging Windows app via `.\package-app.ps1`.

## Acting + Story-Matched Environment (`ship-deck` / `open-sea`) + Draft Preview — 2026-12-28

- Completed:
  - **Fix 1 (`electron/animation-engine-scene.py`)**: Rewrote `action_pose()` with time-based motion curves for all USS actions (`idle` breathing/glance/blink, `talk` word-timed nods + arm gestures + listener tracking/nods, `wave` oscillation + head tilt, `walk`, `jolt`/`reaction` anticipation->recoil->settle, `point` raise/hold/lower, `sit_down` transition + hand brace, `look_at`/`head_turn`). Raised `close` preset target/distance.
  - **Fix 2 (`vendor/animation-engine/engine/environments/ship.py`, `registry.py`, `model.frag.glsl`, `electron/core/uss.cjs`, `electron/animation-engine.cjs`)**: Built `ship-deck` v1 (wooden deck planks `k44`, bulwark rails, aft quarterdeck, ship wheel, cargo hatch, mast + rigging + limp/full sail, casks, crates, coiled ropes, buckets, lanterns) and `open-sea` v1 (ocean shader `k26` with `calm`/`swell`/`storm` and `furled`/`full` sail parameters). Removed silent alias fallbacks (`storefront`/`street`/`alpine`).
  - **Fix 3 (`electron/animation-engine.cjs`)**: Switched `buildPreview()` to `draft` (`540×960`); `exportFinal()` remains `1080×1920`.
- Proof (`103.889s` doldrums sailors script on `open-sea` / `ship-deck`, 15 beat-driven shots, `sunset` -> `night`, word-timed captions):
  - **`540×960` draft preview**: `461.91s` (~7.7 min), `509.3 MB` peak Python RAM (`draft.mp4`).
  - **`1080×1920` final export**: `2430.26s` (~40.5 min), `513.7 MB` peak Python RAM (`app-final.mp4`).
- Observed in inspected frames: `ship-deck` + `open-sea` + dusk->night lighting + expressions/squall jolt read cleanly; `close` preset with `push` (`s09`, `s15`) still grazes the top of Diego's cap at the top edge (needs `z ~ 4.9` for full headroom).
- Status: Stopped for Samuel's judgment on the doldrums proof and approval to proceed with **One Style Only: `3D Cartoon Shorts`** cleanup.

## Phase A — Building/Environment Registry, Adapter Wiring & Alpine Village — 2026-12-26

- Completed:
  - Added `vendor/animation-engine/engine/environments/registry.py` (`BUILDINGS` v1: `house`, `shop`, `tower`, `bridge`, `lantern`, `pine`, `bell`, `frost`, `bank`; `ENVIRONMENTS` v1: `alpine-village`, `alpine`, `city-street`, `storefront`, `street`, `park`; `get_building()`, `get_environment()`, `build_environment()`).
  - Removed silent `bank()`/`pine()` substitution in `electron/animation-engine.cjs` and `electron/animation-engine-scene.py`; unknown environment IDs now fail loudly naming the unknown ID and registered options.
  - Added `alpine-village` to `electron/core/uss.cjs` (`3d-cartoon-shorts` `environmentKinds`).
  - Implemented `alpine_village(m, offset=0.0, snow=True)` (contoured alpine terrain + river gorge + mountain ridges, `bridge`, `tower`, `house`/`shop` rows, `lantern`, `pine`, `bank`).
- Proof render (full-stack `animationEngine.buildPreview`, `540×960`, 30 fps, 2.0s / 60 frames, `sunset`/dusk lighting, `Kemi` & `Tunde` for scale): `45.90s` render time, `499.6 MB` peak Python RAM on `i5-8350U / 8 GB / Intel UHD 620`.
- Verified: `npm run typecheck` passed; `npm test` = 121 passed, 1 skipped, 0 failed (including new Phase A registry/fail-loud test).
- Status: Stopped after Phase A proof for Samuel's judgment before starting Phase B (`hotel()`).

## Character Pack 1 visual alignment & shader fixes — 2026-12-26

- Completed: audited all 12 `Character Pack 1` specs (`Kemi`, `Tunde`, `Sade`, `Bola`, `Funmi`, `Chidi`, `Ngozi`, `Emeka`, `Halima`, `Yusuf`, `Lola`, `Segun`) against the supplied character sheet and rendered them in ModernGL before and after fixes.
- Fixed:
  - `vendor/animation-engine/engine/renderer/shaders/model.frag.glsl`: fixed palette stride (`10 * int(seedValue)` instead of `9 * int(seedValue)` and `slot/10`), fixed `faceStyle == 1` UV Y-orientation and `Q.z > 0.05` front-face gating, and routed `faceStyle == 1` outfits to `paintedClothes()` instead of hardcoded ski-resort colors.
  - `vendor/animation-engine/engine/renderer/shaders/costume.glsl`: added `paintedClothes()` using each character's `body`, `clothes`, `hair`, and `hat` palette slots (Kemi's apron, Tunde's yellow V-collar, Funmi's diagonal sash, Halima/Lola's chest stripe, and clean collared plackets + separated chest pockets).
  - `vendor/animation-engine/engine/renderer/__init__.py`: updated `_face_atlas()` to draw transparent-backed brows, eyes, blush, and mouths so sculpted 3D skin and rim lighting read cleanly.
  - `vendor/animation-engine/engine/characters/__init__.py`: aligned 3D geometry for `painted` characters (Halima's pom-pom beanie, Yusuf's slicked-back hair + normal shoes, Emeka's clean shirt, Sade's low hair bun, Tunde's peaked driver cap, Bola's silver-grey side hair tufts, Ngozi's short hair + yellow neck scarf).
  - `vendor/animation-engine/engine/cast.py` & `electron/animation-engine-scene.py`: updated Bola's hair to `#b8bcc4`, gave Funmi `costume_style="sash"` + `accessories=("sash",)`, and preserved catalog `spec.skin`/`spec.body` when USS omits overrides.
- Verified: visually inspected all 4 rendered trios in ModernGL; running `npm test` and `npm run typecheck`.
- Next three tasks: (1) re-verify `g2_bola_funmi_chidi` if desired to confirm Funmi's diagonal sash; (2) test an end-to-end 3D Cartoon Shorts build using Character Pack 1; (3) continue Phase 1 / UI verification.

## Phase 0 proof — ModernGL UI bridge, approved

- Completed: A real UI build selected `3D Cartoon Shorts` → ModernGL, rendered a 2-shot preview, and exported the final MP4 through the app. The project used the Teal Friend code-built identity and a 4.233-second narration.
- Proof: UI preview and export were H.264/AAC at 1080×1920, 30 fps, 4.233 seconds. The owner approved the quality/timing before the proof scratch folder was deleted at the owner's request.
- Measured on Intel i5-8350U / 8 GB / Intel UHD 620:
  - draft 540×960: 50.839 seconds, 12.011 seconds per video second, 378.9 MB peak process RAM;
  - final 1080×1920: 111.129 seconds, 26.251 seconds per video second, 472.0 MB peak process RAM.
- Blocker fixed: Codex's global `gpt-6.1-terra` model was unsupported with the current ChatGPT account. `electron/ai.cjs` now passes `--ignore-user-config` for Codex, so the app uses the account-supported default without changing global Codex configuration.
- Status: The owner approved the exported MP4 quality/timing. ModernGL is now the default renderer for 3D Cartoon Shorts; Three.js and Blender remain explicit transition options.
- Next three tasks: (1) Phase 1 is active; (2) preserve the Phase 0 proof and measured numbers as the baseline; (3) do not change set, director, or generic-layer scope before the Phase 1 gate.

## Phase 1 proof — Authored cast benchmark, pending owner approval

- Completed: Added six authored CharacterSpec casts, Spec v2 proportions/costume/face/accessory/silhouette fields, painted expression atlases, word-timed mouth shapes, code-built costume/accessory geometry, numeric acting curves, planted feet, joint clamps, and the Phase 1 acting vocabulary.
- Proof: The 19.163-second, 4-shot benchmark MP4 and start/middle/end contact sheet were rendered and measured. The proof scratch folder was deleted at the owner's request, so the visual evidence is no longer available in the workspace.
- Measured: 644.070 seconds final render, 33.61 seconds per video second, 520.2 MB peak process RAM. QA passed head ratios for all six characters, 12 present-character/shot identity and face checks, 51-word caption sync, and 0.000020 px maximum foot slip.
- Verified: `npm test` passed (119 passed, 1 skipped), `npm run typecheck`, `npm run build`, focused Phase 1 tests, Python/JavaScript syntax checks, and `git diff --check`.
- Status: Quality is not yet approved and the proof files were removed. Do not begin Phase 2.
- Next three tasks: (1) recreate the Phase 1 proof only if the owner requests it; (2) watch the recreated MP4 and approve or reject quality; (3) if approved, stop and wait for a fresh Phase 2 approval.

## Character Pack 1 integration — 2026-12-26

- Completed: Added the 12 supplied code-built character specs to `vendor/animation-engine/engine/cast.py`, registered all 12 in `electron/core/code-built-characters.cjs`, and added every id to the ModernGL adapter's supported-asset set.
- Exactness: The supplied `test_new_characters.py` passed 12/12. A separate comparison confirmed every supplied style, name, skin, body, clothes, hair, hat, cheek, eyes, mouth, ratio, band, and expression matches the integrated `engine.cast`.
- Catalog: The app now exposes 18 code-built authored characters. The 12 pack identities are grouped under `Character Pack 1`; existing friend identities remain unchanged.
- Proof: A 4-second, 15-character lineup was rendered through the adapter. The MP4 and contact sheet are in the session-state proof folder.
- Next three tasks: (1) open the app tomorrow and verify the 18-character catalog/build path; (2) inspect the lineup proof for hat/hair/costume geometry; (3) correct only named visual mismatches before expanding any other character work.

## Current status — Gravity hook render, 2026-12-24

- Completed: Rendered the supplied 0–4 second hook for “What If Gravity Turned Off for 5 Seconds?” through the existing Three.js renderer. The standalone H.264 export with generated narration is `C:\Users\OWNER\.copilot\session-state\32d46516-dcce-47f4-975d-159f0ac59214\files\gravity-hook\gravity-hook-with-voice.mp4` (1080×1920, 30 fps, 4.364 seconds; AAC mono audio). Rendered stills were inspected, including the resting/open mug, lift, and “5 SECONDS” cut.
- Changed: `src/procedural-props.ts` now builds an open ceramic mug with visible coffee rather than a capped cylinder. The camera angles in the temporary scene were raised to show the mug opening.
- Scope limit: This render covers only the supplied hook line, not the advertised ~42-word/~18-second story. The hook scene and timing were manually authored; local SAPI generated the one-off WAV, so this does not prove the app’s script/voiceover-to-director flow or add SAPI to the production path.
- Verified: `npm test` passed (113 passed, 1 skipped), `npm run typecheck`, `npm run build`, renderer completion, FFprobe stream/dimension/rate/duration checks, and `git diff --check` passed. The existing large `ScenePreview` chunk warning remains.
- In progress: The full benchmark story and automatic in-app directing remain untested; the current scene and media are temporary files in the session folder.
- Blocked: The remaining script beats were not provided. No packaging or commit was performed; the worktree already contains unrelated modifications that were preserved.
- Next three tasks: (1) provide or approve the remaining script beats and voiceover direction; (2) turn the approved full script into a timed scene using the existing Three.js director/preview/export path, then inspect its frames and audio; (3) after that benchmark, decide which measured gaps need work before considering any additional renderer.

## Earlier status — First Three.js interaction proof, 2026-12-24

- Direction: The owner clarified the roles: Three.js can make strong animation, Blender remains appropriate for heavier shots, and the Python prototype is useful visual/design evidence. Do not treat these as competing choices or remove engine-related folders. Prove the existing Three.js path before integrating another renderer.
- Rendered: A manually authored two-shot Teal/Stripe interaction was passed through Creatorize's actual Three.js renderer and encoded at `C:\Users\OWNER\.copilot\session-state\32d46516-dcce-47f4-975d-159f0ac59214\files\threejs-vertical-slice\picture.mp4` (H.264, 1080x1920, 30 fps, 5.4 seconds). The wave and startled reaction are visible; 9 sampled stills were inspected.
- Visual result: Reframing kept both characters visible and thinner limbs/half-lidded eyes better suggest the supplied designs. This is still a rough prototype: the storefront/taxi props compete with the characters, some road props overlap them, and the character proportions/details are not yet a faithful match to the reference sheets. Do not present it as approved quality.
- Scope limit: This proves the renderer can play a small authored scene, not the requested script/voiceover-to-director workflow. The scene was manually authored; no supplied narration, generated script, word timing, or live director request was used. The MP4 has no audio.
- Verified: `npm test` passed (113 passed, 1 skipped); `npm run typecheck`, `npm run build`, focused environment/USS tests, `git diff --check`, and H.264 dimensions/duration checks passed. The existing large `ScenePreview` chunk warning remains.
- In progress: Trace one real script and narration through the existing input, timing, USS/director, preview, and export stages; identify the first stage whose output fails before expanding engines or deleting folders.
- Blocked: No narration input was available for this proof. No app packaging or commit was performed.
- Next three tasks: (1) run the same short from an actual script plus owner-provided voiceover and inspect its shot plan; (2) refine the code-built characters and set staging against the sheets using rendered comparisons; (3) after the Three.js path is accepted, evaluate which specific high-intensity shots justify Blender while keeping Python work as a reference rather than a runtime dependency.

## Earlier status — Code-only supplied cast and sets, 2026-12-24

- Removed the rejected copied character cutouts and expression crops from the app. Teal Friend, Stripe Friend, and Sash Friend remain procedurally drawn and animated in code; only their exact catalog IDs are offered for new code-built cast selection. The original source images were not changed.
- Added code-built city/taxi, crash-counter storefront, taxi cabin, control room, spacecraft restroom/cockpit, and WWI observation-tree/trench environments based on the supplied sheets. New USS capabilities and the director prompt expose these sets and lighting variants; preview and export apply the same shot lighting.
- Legacy non-sheet cast/environment render paths remain only for old scene/project compatibility; existing projects and output folders were preserved.
- Replaced the browser-incompatible CommonJS motion import that caused a blank app page with the shared ESM sampler and declaration.

## Historical standalone prototype — Pineglass code-engine short, 2026-12-23

- Historical output preserved; the 77/Dew/Ren cast and alpine environment are excluded from new app builds.

- Completed: Replaced the rejected generic preview with an original alpine short built from the bundled engine's code presets (`skier`, `dew`, `ren`) and procedural environment builders. Timed ski path, camera shots, guide waves, snow, and sound cues are in `out/premade-assets/characters/interactions/pineglass-first-run/scene.py`.
- Delivered: `out/premade-assets/characters/interactions/pineglass-first-run/out/draft.mp4` is H.264/AAC, 540x960, 30 fps, 20.5 seconds. The scene bundle includes its script, approximate on-screen word timings, silent voice placeholder, README, reviewed stills, and contact sheet. No narration recording or external voice service was used; the engine adds its local score and sound cues.
- Verified: The bundled engine doctor passed on the Intel UHD 620. The final MP4 passed the engine's head/rim, camera, foot-contact, and audio checks; all five camera shots passed, with maximum foot drift 0.000038 px. The encoded video and full contact sheet were inspected.
- Scope/limits: This is a standalone ModernGL prototype, not an in-app scene or renderer integration. The timed words are not synchronized to recorded speech. App tests were not rerun because this step changed only the standalone scene/output and handoff.
- In progress: Await owner review of the exact-engine animation before choosing any app-adapter or integration work.
- Next three tasks: (1) review the MP4 and decide what choreography/framing to refine; (2) provide narration or confirm a no-narration direction; (3) if approved after review, define a compatible app adapter without changing the existing UI or project data.

## Current status — Timed camera paths and winter-lantern short, 2026-12-23

- Completed: Added a cited `docs/visual-direction/` guide set covering hooks, shot design, camera movement, screen direction, review, and source notes. The app reads hook rules into 3D Cartoon Shorts script generation and directing rules into its USS build prompt; Windows packaging includes those runtime docs.
- Completed: Added validated, shot-local `camera.path` keyframes for 3D Cartoon Shorts and connected the same smooth camera evaluator to preview and export. Paths are limited to 2–12 ordered keys spanning the shot and cannot be combined with preset/framing/push/truck settings. They are fixed camera paths, not automatic subject tracking.
- Delivered: Created the original silent procedural Teal/Stripe winter-lantern short in `out/premade-assets/characters/interactions/winter-lantern-run/`, with source, renderer, README, MP4, storyboard, and sampled review frames. The tutorial was used for technical study only; no tutorial footage, characters, assets, script, or audio were reused. The clip is a standalone ModernGL prototype, not an in-app scene.
- Verified: The animation is H.264, 540×960, 30 fps, 7.5 seconds; storyboard and sampled action/catch/reaction frames were inspected. Focused USS/camera tests pass; `npm run typecheck`, `npm run build`, and `git diff --check` pass. Full `npm test`: 98 passed, 2 failed, 1 skipped. The two failures are in pre-existing cast/library worktree changes: code-built character conversion returns a model element, and the cast-menu test finds no Creatorize entries. The production build still reports the existing large `ScenePreview` chunk warning.
- Not run: No live LLM script/build or user voiceover was available, and the installed app was not repackaged.
- In progress: Connect the standalone code-built characters to the app's supported asset/catalog path, then run and inspect a real script-driven scene in the UI.
- Blocked/limits: The code-built characters remain non-selectable ModernGL bundles. Camera paths require the director to provide timed world-space keys; automatic tracking and direct pan/orbit controls remain unsupported.
- Next three tasks: (1) resolve the existing cast-conversion and cast-menu test failures; (2) implement a compatible app adapter/catalog entry for the code-built characters; (3) generate and inspect an in-app script/voice-driven scene with action-appropriate camera paths.

## Current status — Code-built cast interaction, 2026-12-23

- Completed: Built all three characters from the supplied lineup as procedural 3D geometry with code-driven waving poses: Teal Friend (left, curl/tunic/badge), Stripe Friend (middle, knit/stripes), and Sash Friend (right, swept hair/navy tunic/orange sash). Each is a separate bundle in `out/premade-assets/characters/`, with scene source, renderer, metadata, preview, and reference-comparison board. The ModernGL engine source and notices are shared at `_shared-engine/`.
- Completed: Created `code-built-cast-lineup.jpg` from rendered review frames so the three procedural characters can be inspected side by side.
- Completed: Created a two-character procedural interaction in `out/premade-assets/characters/interactions/teal-slaps-stripe/`. It uses full-body turns, a wide establishing shot, a closer slap/reaction shot, and a low camera that follows Stripe's stylized fall.
- Verified: Rendered and sampled the cheek contact and fall frames in the 540×960, 30 fps, 5-second H.264 preview. The final expression is not clearly readable as anger from the current framing. The supplied clips were used only to study staging and camera language; this remains an isolated ModernGL study, not a script-generated or in-app scene.
- Verified: Rendered Teal Friend and Sash Friend from their saved scene scripts. Both clips are H.264, 540×960, 30 fps, 108 frames, 3.6 seconds. Inspected wave-pose comparisons against the corresponding left and right figures in the reference sheet; identifying colors, hair/curl, badge, and sash are represented. All three are first-pass likenesses, not final models or the three-character interaction.
- Completed: The Stripe Friend bundle at `stripe-friend/` retains its self-contained engine source and notices; Teal Friend and Sash Friend reuse the shared source at `_shared-engine/`. These are local code/render bundles, not GLBs and not indexed in the app asset pool.
- Completed: Implemented phase-one automatic cast selection for 3D Cartoon Shorts. The director receives the configured animated-model catalog with supported clips, matches the generated script to a model, and reuses its validated asset ID across shots; the Three.js preview/export path renders it without owner selection. Assets without a supported idle clip are excluded. The default pool has 30 eligible models.
- Verified: The 3D Cartoon cast mapping/catalog tests pass; full `npm test` passed (88 passed, 1 skipped), and `npm run build` passed. No live model request or script-generated in-app render was run.
- Completed: Prototyped `nocodehack/animation-engine` in an isolated checkout and venv; reviewed the owner-supplied tutorial locally and recorded original workflow/measurement lessons in `docs/ANIMATION-ENGINE-TUTORIAL-STUDY.md`. No app renderer/UI was changed and no paid API/key was used.
- Superseded/cleaned: The earlier snowball clip animated image cutouts. The owner rejected that approach, so its test folder was removed; the original supplied images were left untouched.
- Direction requested: No manual cast selection. Base character choice on the generated narration, use supported actions, keep identities stable, and compare code-built characters with their sheets.
- In progress: Compare/refine proportions and details in all three bundles before adding them to the script-driven automatic cast catalog through a compatible Three.js asset/renderer adapter. The incomplete three-character ModernGL draft remains a separate useful choreography experiment.
- Blocked/limits: The three Python/ModernGL character bundles are not GLBs and are not selectable in the app yet. Automatic selection is prompt-driven; no live LLM scene build was run. Same-scene quality/performance comparisons and macOS support remain untested.
- Next three tasks: (1) review/refine the three likenesses in `out/premade-assets/characters/`; (2) define and implement a compatible app adapter/catalog entry for code-built character assets; (3) connect script-derived action/emotion cues to timed poses, then validate an automatic in-app interaction and export.

## Current status — Code-driven patrol wave, 2026-12-22

- Completed: Created a five-second vertical trench animation using the supplied soldier's fixed head/body artwork and code-drawn, time-driven limbs; no skeleton, rig, cutout deformation or image-to-video generation is used. Scene, renderer and exports are in `out/wwi-patrol-soldier-code-wave-20261222-0859/`.
- Verified: Rendered and inspected 100 frames at 20 fps. MP4 is H.264, 720×1280, exactly 5 seconds; GIF is 100 frames and 5000 ms. `npm run build`, `npm run typecheck`, `npm test` (85 passed, 1 skipped) and `git diff --check` passed. No commit was made.
- In progress: Superseded by the request to prototype the ModernGL engine above; the earlier MP4/GIF remain available.
- Blocked: None.
- Next three tasks: (1) review the delivered animation; (2) adjust framing or hand motion if requested; (3) decide whether to reuse the source-texture preset in another scene.

## Current status — Muse panels and patrol-soldier rig, 2026-12-22

- Completed: recorded Muse's scores and notes for all 71 imported panels while keeping every status `pending` (Muse reported 24 “pass” and 47 “NOT EXACT”). Built 13 library assets, all pending review. Added source-derived head/torso cutouts and separate FK limb parts to the patrol-soldier 2D rig; rendered and visually inspected the smile pose and a five-frame FK wave loop at `yt-style-cloner/asset_library/assets/character_trench-patrol-soldiers/rig2d/previews/`. Built the workspace report at `yt-style-cloner/workspace/The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_/report.html`.
- Verified: `verify_status` reports 71 pending, zero pass/fail; all 13 assets are pending; the patrol 2D rig has 18 bones, 19 saved part slots and no missing part files. `python -m unittest discover tests` passed (59 tests). No application source code changed and no commit was made.
- In progress: human review of Muse panels and art-to-source matching. The other two character 2D rigs remain scaffolds without separated art. The 3D packages provide armatures/references/scripts, not modeled 3D characters.
- Blocked: do not use any of the pending assets for animation until reviewed; 47 Muse verdicts are NOT EXACT. No Blender character mesh has been modeled.
- Next three tasks: (1) review pending panels against source keyframes and record human verdicts; (2) prepare art parts for the other character rigs; (3) model and rig a 3D character in Blender only if needed, then rebuild the report and test a shot using approved assets. The earlier FK wave preview was superseded for the requested animation by the no-rig render above.

## Current status — Generated-output cleanup and frame archive, 2026-12-21

- Completed: removed the three selected documentary test-render folders, `out/shot-image-documentary-demo`, and the empty failed `uvpU0esK` workspace. Preserved all other `out` projects and app/UI assets. Removed unused `Quick` and `ChannelDashboard` duration declarations, plus unused CreateModal state setters.
- Delivered: `yt-style-cloner/workspace/_exports/all-frame-workspaces-with-source-video-2026-12-21.zip` contains both populated cloner workspaces and the supplied source MP4 (350 entries; 63 keyframe/crop/cluster image files and 2 contact sheets). Removed the earlier incomplete intermediate archive.
- Verified: `npm run typecheck`, `npm test` (85 passed, 1 skipped), TypeScript `noUnusedLocals`/`noUnusedParameters`, and `git diff --check` all passed.
- In progress: no broader Electron/CommonJS dead-code audit has been performed; preserve those files until unused call paths can be confirmed.
- Blocked: none.
- Next three tasks: (1) audit Electron/CommonJS for provably unused code before any removals; (2) review remaining `out` project renders only if Samuel requests further cleanup; (3) upload the archive to Muse and wait for its returned panels ZIP.

## Current status — Muse generation-pack handoff, 2026-12-21

- Completed: ingested the owner-authorized local video into workspace `The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_`; visually inspected keyframes and saved the 2D-character/3D-environment spec. Exported and verified a generation pack with 12 keyframes, contact sheet, spec, prompts, manifest and `GENERATE_ME.md`; 71 expected panels, including day/night/snow/rain environment and lighting variants. No images were generated here and Muse was not contacted.
- Verified: 14 scenes, 3 location clusters, palette `#392E38 #311B1C #EEE5D7 #AB7E57 #AEB5C9`; the ZIP exists at `yt-style-cloner/workspace/_exports/The_Strangest_Tree_of_World_War_I_-_Ricks_Clips__720p__h264_-generation-pack.zip`. Local-file ingest provided no title/channel metadata.
- In progress: waiting for Samuel to upload the generation-pack ZIP to Muse and return Muse's panels ZIP.
- Blocked: none.
- Next three tasks: (1) import Samuel's returned panels ZIP with `import_generated_panels`; (2) report imported/missing/extra/duplicate/rejected panels and record Muse's scores as pending review; (3) after review, build the asset library, rigs and report.

## Current status — Local yt-style-cloner MCP server, 2026-12-21

- Completed: created `yt-style-cloner/mcp_server.py` (Python stdlib-only stdio JSON-RPC 2.0 server, stderr logging, 25 tools wrapping the existing pipeline modules plus new asset-library, rig, shot-plan and asset-pack functions) and `yt-style-cloner/.venv` from `requirements.txt`. Registered `yt-style-cloner` in `opencode.json` (repo root, local command/args shape) and in `%USERPROFILE%\.gemini\config\mcp_config.json` (preserving existing `context`/`paper` entries). No API keys or secrets were written.
- Verified: existing suite `.venv\Scripts\python.exe -m unittest discover tests` → 17 tests OK; isolated full self-test of all 25 tools, error paths, import/export, rigs, shots, panels, spec and report passed; direct MCP handshake (protocol `2025-11-25`, `yt-style-cloner 2.0.0`, ping OK, `tools/list` = 25); `opencode mcp list` shows `yt-style-cloner connected`; a live OpenCode call to `list_workspaces` returned the existing `sample-adventurer` workspace. ffmpeg/ffprobe 9.0.1 were already installed. `check_first_run.py` and `INTEGRATION.md` do not exist in the repo.
- In progress: none for this task.
- Blocked: none.
- Next three tasks: (1) run one real end-to-end ingest/render flow in the app or via MCP when the owner provides a video; (2) add `check_first_run.py`/`INTEGRATION.md` only if the owner wants them; (3) commit the new MCP server and config changes when the owner authorizes it (no commit was made; worktree also had unrelated pre-existing changes).

## Current status — First 2D-in-3D character slice, 2026-12-17

- Completed: connected original CanvasTexture sprite characters to new 3D Cartoon Shorts builds, live Three.js preview and offscreen export; enabled asset-free walk travel and updated the director prompt to exclude 3D cast/contact beats. Legacy model scenes remain supported.
- Verified: `npm test` (85 passed, 1 skipped), `npm run typecheck`, `npm run build`, and a nine-frame renderer smoke. Inspected frames show the flat character grounded in the dimensional park set, traveling, and settling after the walk. Packaged Orbital Desk at `%LOCALAPPDATA%\Programs\Orbital Desk`; the previous installation is retained as a timestamped sibling backup. This is an experimental baseline, not quality parity. A small accidental line across the face was found in frame inspection and fixed.
- In progress: build and inspect a real original 3D Cartoon Shorts project in Orbital Desk; improve character art and staging from that review.
- Blocked: no AI-generated project or installed-app UI review was run. The temporary smoke used a hand-authored scene; no real project data was changed.
- Next three tasks: (1) open Orbital Desk and render one original one-character/one-action project; (2) review the full shot in the app and refine sprite art/set framing from observed issues; (3) add contact choreography only after the simple action slice is visually convincing.

## Current status — Studio frame review and original animation baseline, 2026-12-17

- Completed: added a Review step to the Studio pipeline and a 3D Cartoon frame board. It shows one midpoint still per shot, displays dark-frame warnings, and seeks the timeline when a still is selected. Scene edits invalidate the saved review. The board does not rate animation quality.
- Verified: `npm test` (82 passed, 1 skipped), `npm run typecheck`, `npm run build`, and the review reader against an isolated six-frame render. Packaged and updated Orbital Desk at `%LOCALAPPDATA%\Programs\Orbital Desk`; installed renderer index and main JS bundle match the workspace build. The previous installation is retained as a timestamped sibling backup. Inspected both benchmark shots; primitive set dressing, imperfect framing, in-place movement, and no contact choreography remain. This is not quality parity.
- In progress: interactively verify Review on a real 3D Cartoon project; the installed workspace showed zero projects and remained on Overview after navigation/New Project input.
- Blocked: owner authorized an original project and AI-assisted build, but the app UI did not respond, so no project or model request was started. A subsequent launch attempt was interrupted and the window was not confirmed. Reopen Orbital Desk or provide a reviewable project before continuing. No commit was made because the worktree already contains unrelated changes.
- Next three tasks: (1) open Orbital Desk and provide a 3D Cartoon project (or continue the authorized temporary build); (2) verify the Review modal and timeline seeking; (3) improve original scene composition and model root-motion/contact, then inspect another short render. No quality-parity claim.

## Current status — Provider proof, YouTube analytics, and ordered Pipelines, 2026-12-17

- Completed: Settings now distinguishes installed CLI from a tested model response, explains that choosing a provider affects later AI-assisted stages, and offers an explicit one-request test. Tests use an isolated temporary directory with provider-specific read-only/tool restrictions. Added account-level YouTube lifetime and recent analytics, daily views, top videos, and reconnect visibility while retaining per-video insights. Replaced the decorative Pipelines floorplan with a numbered 3-phase / 9-stage board driven by existing run progress.
- Verified: `npm test` (79 pass / 1 skip), `npm run typecheck`, `npm run build`, and `git diff --check`; browser-checked the pipeline board, Settings controls, and disconnected YouTube state. No live model request, Google OAuth, or connected-channel analytics was performed.
- In progress: owner must approve YouTube OAuth in Settings or Channels, then verify live account analytics; explicitly test the desired AI provider and use it on a real script/build stage. Later, analyze additional owner-provided animation/UI videos as technical references and turn selected observations into original engine/UI improvements; no training or exact copying.
- Blocked: live YouTube data requires owner sign-in; provider test intentionally consumes one model request and awaits an explicit click. Analytics API availability/account response remains unverified against a connected channel. The Windows packager was not run because it force-stops apps by process name and recursively replaces the installed app directory.
- Next three tasks: (1) connect YouTube in the app and confirm channel totals/recent analytics; (2) run Test model for the chosen CLI, select it, and execute a real AI-assisted stage; (3) run a pipeline and verify stage-state progression with a real project. No commit made.

## Current status — Rigged prop contact slice, 2026-12-17

- Completed: added validated shot-local paper release/landing/optional pickup cues in `electron/core/uss.cjs`; mapped them into the 3D Cartoon USS scene; and shared deterministic hand-position/orientation evaluation between `src/ScenePreview.tsx` and the offscreen export renderer in `src/render.ts`. Missing models, clips, and hand bones emit explicit warnings. Documented that other styles require separate renderer implementations.
- Verified: `npm test` (76 pass / 1 skip), `npm run typecheck`, `npm run build`, and an isolated 3.5-second H.264 export through the offscreen Electron renderer. Inspected sample frames at hold, release, landing, and pickup moments. No full project export or package run; current sample assets have weapon/shield occlusion and do not establish quality parity.
- In progress: test the cue in a real original 3D Cartoon project and refine asset/hand clearance in `electron/main.cjs` and `src/model-assets.ts`.
- Blocked: no infrastructure blocker; the available rigged library's existing held equipment can obscure small paper props.
- Next three tasks: (1) run an original in-app throw/pick-up shot with selected library characters and inspect the complete sequence; (2) improve prop visibility/hand selection where existing gear causes occlusion; (3) render and inspect a full export and measure resource use before extending interaction cues to other styles. No commit made.

## Current status — Pipelines framing & sleek scrollbars, 2026-12-12

- Completed: fixed `Pipelines` isometric floorplan clipping in `src/RoutinePanel.tsx` (`viewBox="-190 -185 955 700"`, `preserveAspectRatio="xMidYMid meet"`) so the entire cutaway studio fits without cropping, increased `.routine-studio` height to `580px` so all 9 `SPACES` fit cleanly without an inner scrollbar, and added global sleek `6px` dark-zinc scrollbar styling in `src/styles.css`.
- Verified: visually inspected the live Electron `Pipelines` screenshot; running `npm test` and `.\package-app.ps1`.
- Next three tasks: (1) swap `public/style-previews/cartoon-3d.jpg` (and any user-uploaded replacements for `pixel-art.jpg`, `stick-stories.jpg`, `vox-collage.jpg`) once quota resets or images are supplied; (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Pro-desktop Overview refinement & Settings redesign, 2026-12-12

- Completed: removed the marketing-style hero, spinning emblem, and generic stat tiles from `Overview` (`src/App.tsx`, `src/styles.css`) and replaced them with a focused desktop studio layout: compact header with inline status line, quick-idea composer + 4 format/workflow quick-starts (`9:16 Short`, `16:9 Documentary`, `From Voiceover`, `Cover Studio`), `Recent projects`, 4-column `Visual Kits` strip, and `Environment & Readiness` + `Workspace Spaces` bottom grid. Also rebuilt `src/SettingsPanel.tsx` earlier in the session.
- Verified: visually inspected the live Electron `Overview` screenshot; running `npm test` and `.\package-app.ps1`.
- Next three tasks: (1) swap `public/style-previews/cartoon-3d.jpg` (and any user-uploaded replacements for `pixel-art.jpg`, `stick-stories.jpg`, `vox-collage.jpg`) once quota resets or images are supplied; (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Settings components redesign & packaging, 2026-12-12

- Completed: rebuilt `src/SettingsPanel.tsx` and `.settings-*` styles in `src/styles.css` with interactive 3-column CLI provider cards (`Claude Code CLI`, `OpenAI Codex CLI`, `OpenCode CLI` with direct `Use provider` / `Active` switching), a `Refresh checks` header action, icon-badged `Local Engine & Storage` cards (`Blender 3D Renderer`, `FFmpeg Audio & Export`, `Whisper Word Timing`, and `Workspace & Asset Pool` with `Refresh pool`), and aligned `Media & Publishing` cards (`Google Flow`, `YouTube Account`).
- Verified: visually inspected the live Electron `Settings` screenshot; running `npm test` and `.\package-app.ps1`.
- Next three tasks: (1) swap `public/style-previews/cartoon-3d.jpg` (and any user-uploaded replacements for `pixel-art.jpg`, `stick-stories.jpg`, `vox-collage.jpg`) once quota resets or images are supplied; (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Orbital Desk logo & Overview redesign, 2026-12-12

- Completed: created the **Orbital Desk** logo (`public/icon.svg`, `public/icon.png`, `public/icon.ico`, and `<OrbitalLogo />` in `src/icons.tsx`) and wired it into the sidebar, HTML favicons, `BrowserWindow` icon (`electron/main.cjs`), and Windows shortcut icons (`package-app.ps1`). Redesigned **Overview** (`src/App.tsx`, `src/styles.css`) with a command hero + interactive quick-idea prompt bar, animated orbital emblem, 4-tile live telemetry strip (`Projects`, `AI Brain`, `Local Engine`, `Asset Pool`), 2-column `Recent projects` + `Visual Kits` quick-launch strip, and `Studio readiness` + quick-space rail.
- Verified: visually inspected the live Electron `Overview` screenshot; running `npm test` and `.\package-app.ps1`.
- Next three tasks: (1) swap `public/style-previews/cartoon-3d.jpg` (and any user-uploaded replacements for `pixel-art.jpg`, `stick-stories.jpg`, `vox-collage.jpg`) once quota resets or images are supplied; (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Vault Automatic Asset Pool simplification & Orbital Desk packaging, 2026-12-12

- Completed: replaced the raw Premade CC0 KayKit asset card grid in `Vault` (`src/App.tsx`) with a single compact `AUTOMATIC ASSET POOL` status strip (`Connected · <counts> · reused automatically during builds` + `Configure folder`), since the engine handles character/set reuse automatically without exposing raw asset cards.
- Verified: `npm run typecheck`, `npm run build`, and `.\package-app.ps1` succeeded (`C:\Users\OWNER\AppData\Local\Programs\Orbital Desk\Orbital Desk.exe`).
- Next three tasks: (1) swap `public/style-previews/cartoon-3d.jpg` (and any user-uploaded replacements for `pixel-art.jpg`, `stick-stories.jpg`, `vox-collage.jpg`) once quota resets or images are supplied; (2) inspect the packaged Orbital Desk app across all tabs; (3) test `Autopilot` and `Pipelines` end-to-end with an active project.

## Current status — Pro Visual Kit artwork & Settings polish, 2026-12-12

- Completed: replaced all SVG placeholder previews in `src/StylePicker.tsx` with bundled offline 16:9 artwork under `public/style-previews/` (6 custom generated images: `stick-stories.jpg`, `roblox-story.jpg`, `pixel-art.jpg`, `vox-collage.jpg`, `flat-explainer.jpg`, `documentary-3d.jpg`; `cartoon-3d.jpg` currently uses a cropped frame from `mH1NfJFjn3U` because `generate_image` hit quota on the 7th call). Updated `src/SettingsPanel.tsx` with matching Orbital Desk monospace dotted-rule section dividers (`AI Brain & CLI Providers`, `Local Engine & Tools` with Blender/FFmpeg/Whisper/Workspace Folder, and `Media & Publishing`) and filter tabs.
- Verified: visually inspected both `Visual Kits` and `Settings` screenshots in Electron; `npm run typecheck`, `npm run build`, `npm test` (74 pass / 1 skip / 0 fail), and `.\package-app.ps1` all succeeded.
- Next three tasks: (1) swap `public/style-previews/cartoon-3d.jpg` for an original generated image once quota resets; (2) inspect the full packaged Orbital Desk app across all tabs; (3) test `Autopilot` and `Pipelines` end-to-end with an active project.

## Current status — Pipelines & Covers UI polish, 2026-12-12

- Completed: rebuilt `Pipelines` (`src/RoutinePanel.tsx`, `src/styles.css`) as a cutaway architectural isometric studio matching the supplied reference: solid back wall with thick edge, warm backlit vertical windows, project marquee screen, green wall equalizer bars, translucent cubicle partitions, chunky matte-slate 3D desks with glowing monitors and cute 4-legged desk-bots, floating colored sparkles, server rack, faceted plants, quiet glass room pills (`1 Desk Lead`, `5 Video`, `9 Analytics`), live CSS ambient animations (bot bobbing, sparkle pulse, equalizer bounce, flowing corridor dashes), and a monospace dotted-rule right inspector (`RUN`, `WAITING ON YOU`, `VIDEOS` with thumbnail box, `SPACES 0/9` with mint-sage progress bars). Also kept the 2-column `Covers` studio.
- Verified: visually inspected both `Pipelines` and `Covers` screenshots in Electron; `npm run typecheck`, `npm run build`, and `npm test` (74 pass / 1 skip / 0 fail) all passed. Temporary screenshots deleted. Packaging via `.\package-app.ps1`.
- Next three tasks: (1) inspect `Pipelines` and `Covers` in the packaged Orbital Desk desktop app; (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Visual Kits, Vault & Playbook UI polish, 2026-12-12

- Completed: captured and audited `Visual Kits`, `Vault`, and `Playbook` screenshots in Electron, then redesigned all three: distinct SVG previews for all 7 kits in `src/StylePicker.tsx` plus format pills (`9:16` / `16:9`) in `src/App.tsx`; always-visible `Refresh vault` / `Configure folder` Premade CC0 Vault panel and header actions in `Vault`; and a 2-column `Playbook` layout (`src/memory.css`, `src/App.tsx`) with one-click `Starter playbook rules`. Temporary screenshots deleted.
- Verified: `npm run typecheck`, `npm run build`, `npm test` (74 pass / 1 skip / 0 fail), and `.\package-app.ps1` Windows packaging.
- Next three tasks: (1) inspect `Visual Kits`, `Vault`, and `Playbook` in the packaged desktop app; (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Rebrand to Orbital Desk & placeholder/sync cleanup, 2026-12-12

- Completed: rebranded visible UI to **Orbital Desk** (`index.html`, `src/App.tsx`, `src/SettingsPanel.tsx`, `src/RoutinePanel.tsx`) while preserving the `package.json` package name and `window.creatorize` IPC bridge so existing user projects remain intact. Differentiated navigation/section names (`Overview`, `Autopilot`, `Studio`, `Visual Kits`, `Vault`, `Playbook`, `Covers`, `Pipelines`, `Exports`; Pipeline spaces `Desk Lead`, `Script`, `Assets`, `Audio`, `Video`, `Review Board`, `Packaging`, `Publishing`, `Analytics`). Removed `"Testing"` / `"· testing"` placeholder labels, wired `Solo Channel | Studio Channel` brand switch to `channelFilter`, made `Solid | Look` an interactive viewport/render toggle in Studio, synced `Autopilot` with the selected project for follow-up script/fix runs, and added `Use kit` + category counts in `Vault`.
- Verified: `npm run typecheck` clean, `npm run build` clean, `npm test` = 74 pass / 1 skip / 0 fail (75 total); packaging Windows app via `.\package-app.ps1`.
- Next three tasks: (1) open the packaged desktop app and verify every renamed tab (`Overview`, `Autopilot`, `Studio`, `Visual Kits`, `Vault`, `Pipelines`, `Settings`); (2) test `Autopilot` and `Pipelines` end-to-end with an active project; (3) resume 3D Documentary / style pipeline work.

## Current status — Routines Spaces Floorplan + Run Inspector UI, 2026-12-12

- Completed: compared `our-routines.png` against Creatorize's `mH1NfJFjn3U` Routines UI (`mH1_45s.png`) and rebuilt `src/RoutinePanel.tsx` + `src/styles.css` into a wall-to-wall 3×3 connected isometric 9-space studio (`Channel Manager`, `Script`, `Assets`, `Audio`, `Video`, `Council`, `Packaging`, `Publishing`, `Insights`) with tall translucent glass walls, chibi 4-legged desk-bots with glowing monitors and sparkles, studio props (equalizers, server racks, plants, warm windows, marquee sign), and a clean right-hand Run Inspector (`RUN` + `+ New run` toggle, `WAITING ON YOU`, `VIDEOS`, expandable `SPACES 0/9`). Temporary study files deleted.
- Verified: `npm run typecheck` clean, `npm run build` clean, `npm test` = 74 pass / 1 skip / 0 fail (75 total), and visually inspected the captured `Routines` screenshot in Electron. Packaging via `.\package-app.ps1`.
- Next three tasks: (1) open the packaged desktop app and review `Routines` and the other updated tabs; (2) wire the existing `electron/core/library` manifest into the Library UI if not yet connected; (3) resume 3D Documentary / style pipeline work.

## Current status — Routines, Settings, Channels, Memory, Thumbnails & Modals UI polish, 2026-12-12

- Completed: updated `src/RoutinePanel.tsx` (live `RoutineRun` stage highlighting on the graph nodes, fixed `createTopic` style from `'3D reconstruction'` to `'3D Documentary'`, 2-column bottom grid for `Find uncovered topics` and `Recent runs`), `src/SettingsPanel.tsx` (category filter tabs `All | AI Brain | Media & Flow | YouTube`, Blender 3D renderer readiness card, fixed `"Critterize"` → `"Creatorize"`), `src/ChannelInsights.tsx` (stat cards + neutral dark retention chart), `src/memory.css` (neutral dark zinc/charcoal surfaces), and `src/styles.css` (neutral dark polish for Routines, Thumbnails canvas/prompt dock, Settings, Channels, Voiceover modal, and all dialogs).
- Verified: `npm run typecheck` clean, `npm run build` clean, `npm test` = 74 pass / 1 skip / 0 fail (75 total); packaging Windows app via `.\package-app.ps1`.
- Next three tasks: (1) open the packaged desktop app and visually inspect Routines, Settings, Channels, Memory, Thumbnails, Berserk, Library, and Editor; (2) wire the existing `electron/core/library` manifest into the Library UI if not yet connected; (3) resume 3D Documentary / style pipeline work.

## Current status — Latest-5 Creatorize UI refresh + Berserk & Library, 2026-12-05

- Completed: studied the latest 5 Creatorize YouTube videos (`mH1NfJFjn3U`, `SCayPLZm3pM`, `_XllAGyvdd8`, `3GBXb8x3HEo`, `A8C_Sw-wNok`) via sampled contact sheets and 720p UI frames (temporary downloads deleted after study). Updated `src/App.tsx`, `src/icons.tsx`, and `src/styles.css` to match the observed Creatorize UI: neutral dark charcoal/zinc theme with high-contrast white primary actions and emerald completion indicators, compact icon-rail sidebar in Editor mode, single-row Editor header with project metadata, Pipeline-first left panel with 8-segment progress bar, highlighted next-stage action card, and inline scene passes (`Camera angles`, `Environment overhaul`, `Add post processing`, `Shading pass`), `Solid | Look` and speed controls in the transport bar, track mixer badges (`M`, `S`, `FX`) and `Live | Rendered` indicator in the timeline, `Chat | History` tabs in the AI assistant panel, stepped dotted Build quality slider, bordered Export option rows, plus **Berserk** (prompt-driven project creation / audio attach / Faster builds toggle / review-and-fix routing) and **Library** (searchable, filterable workspace asset browser for shots/environments, audio/music tracks, and imported 3D models).
- Verified: `npm run typecheck` clean, `npm run build` clean, `npm test` = 67 pass / 1 skip / 0 fail (68 total).
- Not yet run: interactive desktop visual inspection of the updated Editor/Berserk/Library/Build/Export screens and `.\package-app.ps1` Windows packaging.
- Next three tasks: (1) launch `npm run desktop` (or package with `.\package-app.ps1`) and visually inspect Home, Berserk, Library, Editor (9:16 and 16:9), Build modal, and Export modal; (2) add global reusable rig/scene-recipe persistence to Library if desired; (3) resume/check the 3D Documentary productization tasks below.

## Current status — 3D Documentary end-to-end push, 2026-11-27

- Completed: original `3d-documentary` USS kit and Blender builder (`electron/core/uss.cjs`, `doc.py`, `driver.py`), a working standalone producer (`scripts/doc-short.cjs`), a 9-shot draft film with all shots inspected and fixed, and frame-level `--resume` for long renders (`render.cjs`, `driver.py`, producer). `npm test` = 67 pass / 1 skip / 0 fail (68 total); `npm run typecheck` clean. Throwaway probes deleted. All material decisions are in `docs/DECISIONS.md`.
- Added the owner's full capability-list audit to `docs/CREATORIZE-GAP-ANALYSIS.md`: the main missing layers are a real configurable Look system, a global reusable asset/scene-recipe library, automatic research/fact-checking, general sound design, and a scheduled/editable director+routine loop. The documentary producer is still a standalone script, not a UI stage; the stored ElevenLabs key returns 401, so OS voice timing is estimated rather than word-locked.
- In progress: detached final render, PID `18848` (`out/the-night-the-gate-opened/resume.pid`), logs `resume.log` / `resume.err.log`, resuming from frame 70 in `final/frames/` with saved `shot-plan.final.json` and `voice-clean.wav`. Last status: 72/569 frames, Blender alive, no stderr. A background watcher is waiting for the process to exit; do not poll repeatedly.
- Blocked/limits: render is long on Intel UHD 620 (about 4 s/frame) and two host restarts interrupted earlier attempts; resume now protects completed frames. No commit has been authorized; all work remains uncommitted.
- Next three tasks: (1) when the watcher reports completion, inspect every final frame shot-by-shot and fix any regressions; (2) ffprobe the final MP4 for H.264, 1280×720, duration and AAC voice-only audio, then present the film with honest notes; (3) productize `scripts/doc-short.cjs` into `electron/documentary-producer.cjs` with a UI action, then add Whisper word alignment and the reusable rig Library in that order. Recorded in `docs/DECISIONS.md`: fixed 3D rigs + code-driven Blender are the consistency backbone; Flow is optional background/prop only, not a character binder.

## Current status — YouTube settings simplification, 2026-11-23

- Removed the OAuth client ID and secret fields from Settings. The owner-provided public desktop client ID is the fallback in `electron/main.cjs`; existing saved IDs and encrypted secrets remain usable. Settings offers the YouTube connection button without exposing the fields.
- `npm run build`, Electron main syntax check and `npm test` passed (67 passed, 1 skipped). Live Google sign-in has not been tested; a fresh installation may require client-side configuration if Google's token endpoint requires a secret or the OAuth application is restricted. No package or installation made.
- Next three tasks: (1) test YouTube sign-in with the configured OAuth application, (2) finish the editor visual/interaction check, (3) continue the repository and component audit recorded below.

## Current status — repository and UI audit in progress, 2026-11-23

- Restored visible status/error notifications, fixed Renders to list projects with an export path, made editor-rail search/help accessible, corrected garbled UI punctuation and outdated Three.js build copy, removed an unused browser-recording function and unused caption scene objects, and updated the obsolete USS engine test expectation.
- `npm test` passes (67 passed, 1 skipped), `npm run typecheck` passes, and `npm run build` passed before the final copy-only edit. Inspected an isolated Electron project dialog; it shows corrected punctuation. The active editor and full workflows have not yet been visually verified; no package or installation was made.
- Audit is incomplete: `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` identified remaining unused state/parameters. The repository has extensive pre-existing uncommitted changes; preserve them and user data. Next three tasks: (1) complete an isolated editor capture and interaction check, (2) audit remaining pages, IPC and unused code without removing compatibility paths, (3) fix confirmed issues and rerun build, tests and typecheck before packaging.

## Current status — editor UI reference pass, 2026-11-23

- Sampled four frames each from six supplied videos (the seventh is a duplicate documentary download) and reviewed the supplied editor screenshot. Updated `src/App.tsx` and `src/styles.css` with a compact editor rail, pipeline-first panel order and refined production workspace surfaces, retaining the charcoal/teal/coral palette.
- `npm run build` and `npm run typecheck` passed. `npm test` has 66 passes, one skip and one failure: `electron/core/uss.test.cjs:122` expects `blender-toon` while capabilities currently report `threejs`. This predates the UI pass. A temporary Electron screenshot harness reached the project and script dialogs but did not successfully capture the editor; the actual editor layout remains visually unverified. No packaging or installation performed.
- Next three tasks: (1) capture and inspect an active editor at normal and narrow sizes, adjusting layout as needed, (2) reconcile the outdated USS engine expectation, (3) run tests and package after visual verification. Preserve existing uncommitted work and user projects.

## Current status — animation recovery inquiry, 2026-11-23

- Confirmed no Lemo or Opuscar references in the current application source or packaging scripts. The workspace projects directory is empty; a search of the workspace did not find the screenshot caption “Weeks from land.” The screenshot alone does not identify its renderer or establish whether the deleted project can be recovered.
- In progress: identify the screenshot's source and locate any surviving project, export, or backup before restoring an engine. No application code changed or visual rendering tested.
- Next three tasks: (1) ask the owner where the screenshot came from and what was deleted, (2) inspect any identified surviving project or backup, (3) restore the appropriate animation workflow and verify rendered frames if recoverable.

## Current status — Three.js restart and UI palette pass, 2026-11-17

- New 3D Cartoon Shorts builds are forced through Three.js; the selector/default and main-process planner no longer choose Blender. Updated the build dialog styling/copy and the studio palette to charcoal, deep teal, and coral. Blender remains for Documentary and legacy cartoon-project compatibility.
- Deleted only the generated mannequin action frames and the two temporary Blender smoke scripts under `.runtime-test/creatorize-opus-study/`. The supplied tutorial sample frames/audio and analysis notes remain.
- `npm.cmd run build` passed and `package-app.ps1` installed the update to `C:\Users\OWNER\AppData\Local\Programs\Creatorize`. Inspected the installed JS/CSS bundle for the Three.js label and coral palette. A fresh Three.js short has not yet been rendered or visually inspected, and the Three.js character/set design is still rudimentary; no quality-parity claim is warranted.
- Next three tasks: (1) redesign the cast and environments as original authored Three.js assets/components, (2) create a fresh short from a new scene plan and inspect representative frames, (3) refine UI details against the tutorial screenshots and install the verified build.

## Current status — Original 3D Cartoon acting slice, 2026-11-17

- Studied the owner-provided 35:14 Creatorize + Opus tutorial with 8 frames sampled at 5-minute intervals. Its actionable animation notes include a 5–6 frame gait step, a three/five-frame sit settle, a frame-11 contact bounce, a two-frame jolt, discrete blink/face change, and eased camera push. Notes: `docs/CREATORIZE-CARTOON-BUILD-STUDY.md`.
- Added validated `walk`, `sit_down`, `jolt`, and `blink` actions, optional shot-relative `actionAt` timing, shot-local Blender animation, matching simple Three.js body-part motion/basic face, an eased camera push, and quality-specific direction in the planning prompt.
- `npm.cmd run build` passed. Electron main/USS syntax and Python AST parsing passed. Low-resolution Blender smoke frames for each action were inspected; face placement and the jolt neck were adjusted after review. `package-app.ps1` installed the build to `%LOCALAPPDATA%\Programs\Creatorize`, and the installed USS and Three.js bundles were checked for the new action fields. No test suite or full-video export was run. The cast remains a crude mannequin.
- Still open: replace mannequin with an original reusable cast, add articulated/contact-aware props, build detailed layered sets, time expression/action cues to narration words, and inspect a complete short end to end. This slice is not Creatorize quality parity.
- Next three tasks: (1) build torso/limb joints and a reusable original cast look, (2) add one contact-aware prop interaction to the USS and both engine adapters, (3) create and visually review an original 20–30 second film.

## Current status — Ricks Clips originality/virality strategy study, 2026-11-17

- Analyzed the owner-supplied 7:56 tutorial: sampled frames every 10 seconds across the full runtime and transcribed its audio with the bundled Whisper base.en model. Main insights and original style hypotheses: `docs/RICKCLIPS-ORIGINALITY-STUDY.md`.
- The video's useful product lessons concern distinct channel identity, premise/hook clarity, causal interaction, iteration, and avoiding repetitive near-copies. Its view-count and YouTube recommendation explanations were not independently verified. No app code changed in this study.
- Next three tasks: (1) owner selects an original style hypothesis to prototype, (2) map its required character/prop/camera actions to supported renderer features, (3) make one original short and compare creator-entered retention/response against the channel's baseline.

## Current status — Creatorize screenshots and documentary workflow pass, 2026-11-16

- Reviewed all supplied y1–y15 screenshots, Creatorize's public workflow and the current source. Comparison, capability truth table and implementation plan: `docs/CREATORIZE-GAP-ANALYSIS.md`.
- Applied working UI pieces from the screenshots: gallery channel filter/saved thumbnails; 3D Documentary creation in wide format; voice tabs for already configured services; editable quality/directions for routines; thumbnail art generation; and Camera/Environment/Post/Shading actions that run undoable edits.
- Added documentary research records and claim-to-shot/source linking, Openverse licensed-image search and attribution metadata, local image import into a selected shot, version 2 documentary plans with v1 upgrade, quality-to-Blender-sample mapping, structural Verify, and constrained Fix/Undo with preview refresh.
- Latest `npm.cmd run build` passed. Electron documentary/main/preload syntax checks passed. `package-app.ps1` installed the update to `%LOCALAPPDATA%\Programs\Creatorize`; confirmed the installed bundle contains the new research UI. Vite reports the existing ScenePreview chunk over 500 KB. No tests or interactive desktop visual inspection were run.
- Still open: automated sourced research/fact-check, remote image download, per-shot render, visual AI critique, editable/scheduled routine graph, richer character/prop/sets, and screenshot details not yet connected. Current Verify is structural and Fix re-renders the whole preview. Never claim Creatorize quality parity.
- Next three tasks: (1) visually inspect these changes in the installed desktop app, (2) fix layout and workflow issues found during that inspection, (3) build and inspect a short documentary using sourced images and claim-linked shots.

## Current status — Full Lemo removal, 2026-11-16

- Removed Lemo-Opuscar integration from UI, renderer, Electron IPC, build/mix/verify/edit/export paths, packaging scripts, and bundled source/style assets. Removed the in-app sample film and nonfunctional Projects folder/ZIP import buttons. Existing user project folders, exports, and settings were not deleted; Lemo-formatted projects are now unsupported.
- `node --check` passed for Electron main/preload after removal. `npm.cmd run build` and `package-app.ps1` passed; the installed app is at `%LOCALAPPDATA%\Programs\Creatorize`. Installed bundle checks found no Lemo runtime labels, sample film, import placeholder, or vendor directory. No tests or interactive UI walkthrough were run.
- Next: (1) owner reviews the installed app, (2) map the supplied deterministic scene-direction specification to the remaining engine, (3) implement and inspect one working end-to-end scene-direction slice.

## Current status — Flow handoff, 3D engines and settings cleanup, 2026-11-16

- Removed Settings UI for the image-provider selector, voice provider, graphics mode, manual Blender path, and Whisper binary/model paths; saved settings and credentials remain intact. Simplified the voiceover choice to a recording or local computer voice. Settings retains AI CLI connections, Google Flow and YouTube account setup.
- 3D Cartoon Shorts build now offers Blender or Three.js and Faster / Standard / Verified / Ultra. Three.js uses the existing native WebGL scene renderer (8/10/14/18-shot budgets and 18/24/30/30 fps); Blender retains its USS renderer and uses 8/12/16/24 samples. Both take the selected quality into the planning prompt.
- Every 3D build saves a `flow-shot-prompts.txt` set plan. For Blender projects, the build dialog opens Flow and can import downloaded PNGs into the project environments, then refreshes the proxy preview. Google Flow does not expose a supported direct job API in its public workflow docs; image generation happens in Flow itself, followed by download/import.
- `npm.cmd run build`, Electron `node --check` on main/preload/render, and `package-app.ps1` succeeded. Installed to `%LOCALAPPDATA%\Programs\Creatorize`. No tests or visual desktop walkthrough were run. Three.js produces basic geometric characters and sets, so engine selection improves speed/flexibility, not visual quality by itself.
- Next: (1) inspect Settings and both renderer choices in the installed app, (2) run one Three.js comparison build and verify vertical export, (3) use Flow prompt/import on a Blender project and inspect its refreshed background plates.

## Current status — Ricks Clips same-audio comparison draft, 2026-11-16

- Located `An Unstoppable Spear vs an Unbreakable Shield` and created app project `Spear and Shield - Audio Match Test` using its 45.013-second source audio. Whisper timed the narration; Codex produced an 18-shot USS plan; four generated environment plates were attached. Fixed dark character fill by disabling inverted ink shells on body/head/limb primitives in `electron/core/blender/cz.py`.
- Blender rendered the complete 720×1280, 24 fps, 1,081-frame picture; FFmpeg muxed the original stereo source audio into `Spear-and-Shield-Audio-Match-Test-Source-Audio.mp4` in the app project's `out/` folder. ffprobe confirmed 45 seconds, H.264 video and stereo AAC. Inspected frames at 5, 22 and 41 seconds.
- Visual result remains a rough pipeline demo: primitive mannequin characters, very simple acting, and inconsistent environment coverage. It is far below the reference quality. No tests/build/package were run. This is the requested project output; preserve it.
- Next: (1) improve character silhouettes/clothing/expressions, (2) add proper shot-specific 3D props and set blocking/camera staging, (3) render and inspect a revised same-audio comparison. Do not describe the current draft as Creatorize-quality parity.

## Current status — screenshot-inspired editor UI, 2026-11-16

- Added the top production workflow bar (New project, Build, Camera, Environment, Post, Shading, Sound, Export). Project/build/sound/export route to existing actions. Camera/environment/post/shading seed focused review prompts into the existing AI chat and select whole-video scope. Existing shot list, pipeline, preview, timeline, review suggestions and undo remain in place.
- `npm.cmd run build` passed. `package-app.ps1` then replaced the installed app under `%LOCALAPPDATA%\Programs\Creatorize`; verified the installed HTML loads the new JS/CSS bundle and that it contains all workflow tabs plus the earlier Flow UI. No tests or on-screen desktop walkthrough were run.
- Next: open the installed app and visually inspect the workflow bar at normal and narrow window sizes; then adjust any layout issues and continue the real Flow handoff/Solid-Look work.

## Current status — UI workflow update, 2026-11-16

- Added a Settings card for Google Flow with a working Electron action to open Flow in the system browser. The copy explicitly says browser sign-in/session handoff and Flow image jobs are not integrated; configured fal/Gemini/ComfyUI remains the actual scene-art path.
- Added a 3D-specific four-step workflow strip to the build dialog and relabeled the existing `Ultra` build choice as `Ultra Edit · experimental` for this style. It still maps to the current local `Ultra` behavior and is not equivalent to the tutorial's multi-hour Ultra Edit process. Existing vertical format, Blender renderer, scene preview and export flows remain.
- `npm.cmd run build` passed after these changes (TypeScript + Vite). Then `package-app.ps1` replaced the installed app at `%LOCALAPPDATA%\Programs\Creatorize` and refreshed its shortcuts. Verified the installed HTML points at the new bundle and that the bundle contains the Flow card, workflow strip, Blender step and experimental Ultra Edit label. No tests or on-screen desktop walkthrough were run. Vite reports the existing ScenePreview chunk above 500 KB.
- Still missing: actual Flow-to-project image handoff, the tutorial's model/effort/time-limit controls, true Solid/Look renderer switch, and richer cast/sets. Next three tasks: (1) build a supported Flow image handoff or retain current image providers, (2) implement a functional Solid/Look comparison for Blender projects, (3) verify the complete workflow inside the desktop app with an original short.

## Current status — Ricks Clips / Creatorize animation workflow study, 2026-11-16

- Owner resumed the paused task. Downloaded a 360p copy after the 720p source was throttled, decoded all 32,090 frames at 30 fps, measured adjacent-frame change at 160×90, generated 321 sequential 100-frame sheets, and visually reviewed representative sheets across the full duration. This is comprehensive frame processing with distributed visual inspection, not a claim that each tiny frame tile received semantic interpretation. AgentReach is not available in the connected tools; used local yt-dlp/FFmpeg. The user supplied transcript; YouTube auto-captions returned HTTP 429.
- Compared the transcript with current app code. Audio cleanup/timing, CLI selection, scene editing and export exist. 3D Cartoon Shorts is absent from the visible style picker; `electron/core/uss.cjs` and Blender helpers are disconnected prototypes with a primitive mannequin and limited actions. There is no Flow browser connector, Ultra Edit/model-effort/time-limit control, or Solid/Look review toggle. Exact audit and workflow notes are in `docs/RICKSCLIPS-STYLE-STUDY.md` and `docs/DECISIONS.md`.
- Connected the first 3D Cartoon Shorts path: selectable style, agent-authored validated USS plan, optional generated backdrop plates through configured image providers, Blender proxy preview, preview video playback/scrubbing, shot-scoped fixes/undo, final Blender/FFmpeg export and Blender readiness in Settings. `npm run build` passed (includes TypeScript compilation); a separate `npm run typecheck` passed earlier. Blender+FFmpeg smoke films rendered at 24 and 2 frames with a synthetic PNG backdrop; the final frame was visually inspected. No test suite was run and the full desktop UI/agent workflow is not yet verified.
- Remaining material gaps: simple mannequin cast and idle/talk actions, few generic sets, no robust per-shot still gallery or Solid/Look toggle, no model/effort/time-limit controls, and no Google Flow browser connector. Current backgrounds use configured fal/Gemini/ComfyUI if credentials are already set. The render is far below the tutorial's demonstrated quality; do not claim parity.
- Next three tasks: (1) expand the original character/action/prop/environment kit, (2) add a per-shot rendered-still gallery and Solid/Look view, (3) run a representative original narrated build through the desktop UI and compare it with the tutorial's Creatorize-side target. Keep the downloaded reference and contact sheets temporary under `.runtime-test` until the owner accepts the analysis; then delete them.

## Current status — shot-image documentary demo, 2026-11-12

- Created `out/shot-image-documentary-demo/titanic-shot-image-documentary-demo.mp4` as an original 30-second visual workflow comparison: four generated cinematic stills, slow camera reframing, scene labels and timed captions. The images are explicitly illustrative reconstructions, not archival evidence. Supporting assets and a repeatable FFmpeg script are kept beside the video.
- Verified with ffprobe: H.264, 1280×720, 24 fps, 30 seconds. Extracted and visually inspected frames from all four shots; reduced captions after inspection. This is a silent visual demo, not an app-integrated build. Local Windows speech synthesis failed because the host has no usable System.Speech voice; no app build or test suite was run for this demo.
- Next: (1) get owner comparison feedback against the reference videos, (2) if approved, wire the generated-shot workflow into the Documentary UI with optional configured voice, (3) add image provenance/caching and shot regeneration controls.
## Current status — native documentary build slice, 2026-11-12

- New Documentary Depth builds no longer need a prebuilt film folder. `electron/documentary-native.cjs` creates a timed plan and camera-animation film from the reviewed script. When Blender is installed, `electron/documentary-blender.cjs` renders one 1280×720 plate per visual mode (archive desk, map, reconstruction); the Three.js renderer animates camera moves over those plates. Without Blender it uses the procedural Three.js fallback. The build carries project narration into the MP4. Legacy folder import remains available.
- Verified: `npm run build`, `npm run typecheck`, and `npm test` passed (67 pass, 1 skip); Node syntax checks passed. Blender 5.2.3 rendered an underwater plate in about 90 seconds; Electron loaded it with zero renderer errors; a 5-second 1280×720 H.264 MP4 rendered and was opened for owner review. Packaged and launched the refreshed Windows app under `%LOCALAPPDATA%\Programs\Creatorize`.
- Visual output remains below the provided references: current Blender sets use procedural generic assets and still plates with camera moves, not custom cast models or animated scene geometry. Research/source display and claim linking, real credited archive assets, custom cast assets (Meshy unintegrated), per-shot fix/undo, narration captions, and a full in-app project/export walkthrough remain unfinished. Next: (1) connect evidence-backed research records to visible script/source review and shot claims, (2) add reusable sourced assets and a subject-specific Blender scene vocabulary with 3D camera animation, (3) build a 30-second narration-backed short, inspect every shot, and implement shot-level repair/undo.

## Current status — Creatorize 3D Documentary reference study, 2026-11-12

- At the owner's request, downloaded and sampled both supplied g russ videos across their runtimes. Created `styles/documentary-depth/STYLE.md` and `REFERENCES.md`, registered observations in `docs/STYLES.md`, updated the `Documentary Depth` picker description and added the guide to that project's agent context in `electron/main.cjs`.
- Reference findings: the quality depends on a long explicit brief, source-backed narration and real archive material, custom/high-quality cast assets, deliberate 3D camera paths and lighting, and a substantial look-through/repair pass. One shown 64.6-second sample took about 38 minutes to build, 10.5 minutes to revise, and about an hour to export on the creator's machine. Meshy access and high-quality cast assets are not integrated here. YouTube captions returned HTTP 429; sampled visual study only.
- Temporary video files, sampled frames and the downloaded analysis utility were removed after study. Only the two source links and original observations remain. No tests/build/package were run.
- Current documentary backend still requires importing a pre-authored film folder. Next: (1) define the minimum documentary scene/evidence specification and asset provenance, (2) implement research and reviewed script-to-shot-plan generation, (3) connect the plan to supported 3D scene building plus shot-level review/fix/undo and export. Preserve the existing UI and evaluate Blender/Meshy only as concrete engine/assets needs arise.

## Current status — 3D Documentary direction, 2026-11-11

- Owner selected the modular Critterize architecture and the 3D Documentary vertical slice. Electron/React remains the studio; Node coordinates project/assets/agent/job/render services; AI directs validated tools; a versioned Universal Scene Specification connects style kits to compatible engines; render workers and FFmpeg produce/export the film. Three.js is the preview/light-scene option, Blender is evaluated for final 3D quality, and 2D/motion-graphics/cloud are later. Roles are logical, not one agent each. This supersedes Lemo as the assumed backend; recorded in `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`.
- Documentary flow: enter a topic or supply a script; research and show sources for a topic; draft a reviewable script; then voice/timing, build, look-through/fix with undo, and export. Visual target: archival material on a lit desk plus 3D event reconstructions in 16:9.
- Current app code has a documentary renderer, preview and sound mix, but `documentary:import` requires a prebuilt film folder and `buildDocumentary` expects authored `film.js`, world/events data, word timing, and per-line voice files. The documentary `verify`/`fix`/`script` stages explicitly reject generation and edits. Therefore topic/script-to-film is not implemented yet. No implementation or verification was performed in this handoff update.
- Next: (1) define and validate the minimum versioned documentary scene/evidence specification and engine capabilities, (2) implement sourced research plus reviewable script drafting and preserve the paste-script path, (3) produce an end-to-end desk-to-3D documentary with shot-level review/edit/undo and measured render performance.

## Current status — reusable custom Lemo style, 2026-11-11

- Owner clarified that the goal was a reusable style in Lemo, not merely a one-off animation. Added `styles/lemo-custom/dimensional-cartoon-stories/STYLE.md`, `REFERENCES.md` and metadata; registered `Lemo: Dimensional Cartoon Stories` in both catalogs, wired the custom guide to the app's Lemo build path, and installed the Windows package. The existing UI labels it experimental.
- Two 30-second source/frames tests used real Codex and the custom guide. First had blank faces and occluded shots; second restored faces but remains visually sparse, has limited acting and an obstructed shot. Neither meets the channel reference or the new guide's quality bar; no representative video was presented as approved. Style guide is a reusable reference, not a verified animation engine or a fully integrated upstream custom-style workflow.
- Added immediate detection of missing film scripts and support for fenced JSON. `npm test` passed (67 pass, 1 skipped), `npm run typecheck` and `npm run build` passed. Installed package contains the guide and matching backend catalog. Existing broad worktree changes remain uncommitted.
- Next: (1) implement reusable expressive 2D puppet rigs and denser lit 3D sets with contact-aware posing, (2) render and inspect an original sample against the reference quality bar, (3) verify the style end to end from the actual UI and request owner review. Full upstream Lemo integration remains incomplete.

## Current status — original harbor short, 2026-11-11

- Owner authorized study of Ricks Clips and requested a 30-second short. Downloaded and inspected sampled frames from two public Shorts; removed downloaded reference videos afterwards. Study observations and links are in `out/the-lantern-bridge/study-notes.md`.
- Created and opened `out/the-lantern-bridge/the-bell-under-the-bridge.mp4`: original 30-second vertical 3D harbor story with system narration and two simple bell tones; final source and narration are alongside it. Examined frames from multiple scenes and fixed obstructed cameras. ffprobe confirmed 720×1280, 24 fps, 30 seconds with audio. It is materially simpler than the references and uses 3D characters rather than their flat expressive characters; do not describe it as a close match. No music was added.
- Fixed Windows portrait captures in `electron/lemo-render.cjs`: use a 405×720 frameless offscreen viewport upscaled to 720×1280, avoiding display work-area clamping and side bars; this reduces detail versus native portrait rendering. `npm test` (65 pass, 1 skip), `npm run typecheck` passed, Windows app packaged. Existing broad changes are uncommitted.
- Next: (1) get owner feedback on the short, (2) improve character expressiveness, rich backgrounds and native portrait render resolution, (3) continue unfinished Lemo audio and asset integration.

## Current status — low-poly film, 2026-11-11

- Owner requested a low-poly animation. Created and opened `out/low-poly-island/the-island-that-woke.mp4`, an original 13.3-second narrated 3D island film generated with Codex and the Lemo Low-poly Isometric Island guide. Inspected opening and late frames; ffprobe confirms 1280×720 picture and audio. Film source and narration are in the same output folder. This is a standalone output, not an app project; quality has not been compared to the upstream demo.
- Full Lemo integration remains incomplete as documented below. Next: (1) get owner feedback on the low-poly film, (2) integrate the upstream audio runtime, (3) support user assets and upstream review tools. Existing worktree changes remain uncommitted.

## Current status — video opened, 2026-11-11

- Owner asked to see the earlier deleted test video. Recreated a similar short Red Paper-cut film with Codex and system narration, and opened `.runtime-test/lemo-view/paper-boat.mp4` in the default player. It is a new rendition, not the deleted original. Kept it for viewing at the owner's request.
- In progress: full Lemo integration remains incomplete as detailed below. Next: (1) integrate upstream audio runtime, (2) add binary assets and review tools, (3) test more styles and AI providers. Existing worktree changes remain uncommitted.

## Current status — in-app Lemo test, 2026-11-11

- Ran an isolated app test: created a Red Paper-cut project, generated local narration, built its film with real Codex, inspected the editor preview, and exported an MP4 containing non-silent narration. The test project and outputs were removed.
- Fixed Lemo exports to use exact 1280×720 or 720×1280 dimensions, and corrected the export dialog to show 24 fps and disable unsupported Lemo options. Re-exported and verified 1280×720 at 24 fps with audio. `npm test` passed (65 pass, 1 skip), `npm run typecheck` and `npm run build` passed; Windows package installed.
- Still incomplete: upstream Lemo Python audio, sound design and mastering, project-owned binary assets, upstream renderer/review commands, custom styles, macOS and other providers. The observed test covers one short style and Codex, not all 66 styles. Existing broad worktree changes remain uncommitted.
- Next: (1) integrate Python audio dependencies and production tools, (2) add controlled binary assets and upstream reviews, (3) test longer and character-driven films plus other providers.

## Current status — multi-file Lemo, 2026-11-11

- Connected agent-authored multi-file HTML/JS/CSS film projects to build, timeline preview, export, frame review and AI editing/undo. `electron/lemo-server.cjs` serves film text plus the pinned Lemo core and bundled Three.js from a tokenized local origin; `electron/lemo-render.cjs` loads it in an isolated Electron window. Lemo `window.EV` cues are saved in `events.json` but are not synthesized. Earlier single-page projects remain supported.
- Tested: `npm test` (65 pass, 1 skip), `npm run typecheck`, `npm run build`, a hand-authored multi-file film importing Lemo and Three, and a real Codex-generated two-second Red Paper-cut film through isolated rendering and iframe preview; inspected both frames. Installed the Windows package. Tests did not exercise the entire app UI, narration in this new path, review/edit, or other agents. Temporary film artifacts removed.
- Still incomplete: upstream Python voice, procedural effects, score, mixing/mastering and review commands are not integrated; Python is not installed as a usable system executable here. Imported user assets/binary project files, custom-style workflow, upstream renderer itself and macOS are untested or unsupported. Existing app voice/music export remains available. Do not claim full Lemo integration.
- Next: (1) provide cross-platform Python/dependency setup and integrate Lemo audio tools, (2) support project-owned binary assets and upstream review/render commands, (3) run complete UI tests with narration, editing, Claude/OpenCode and character continuity. Existing unrelated worktree changes remain uncommitted.

## Current status — Lemo library and styles, 2026-11-11

- Owner asked to connect every aspect. Imported upstream revision `9eb7739a0fca4c6990fe966cb8b87b1930f7193a` into `vendor/lemo-opuscar` (core, tools, documentation, 66 style guides, MIT licence, core asset licences; no demos). Both packaging scripts include the library. The picker offers the 66 guides experimentally; the selected guide and director guide go to the AI. `electron/lemo-contract.cjs` embeds upstream `core/lib.js` utilities into the film page.
- Verified `npm test` (63 pass, 1 skip), `npm run typecheck`, `npm run build`; a real Codex-generated two-second film was rendered with the embedded core utilities and a frame inspected. This test did not use the complete app UI, a selected upstream style, or audio. Windows package installed; test film artifacts removed.
- Not complete: the current adapter still demands a self-contained HTML page and does not execute upstream production commands, multi-file film projects, audio synthesis/mixing, external assets, fonts, WebGL/Three imports, review tools or custom-style workflow. Some offered guides require those features or user-supplied evidence; their results are unverified. Claude/OpenCode, macOS and real character continuity remain untested. Do not describe the integration as complete.
- Next: (1) design an isolated multi-file project and controlled library/asset server, (2) integrate upstream renderer, audio/voice tools and dependency setup across Windows/macOS, (3) exercise selected styles and all providers end to end with real narration. Existing broad worktree changes are uncommitted.

## Current status — Lemo compatibility path installed, 2026-11-11

- Added `Lemo Film` to the style picker and connected selected-agent film generation, live timeline preview and MP4 export with existing narration/music. `electron/lemo-contract.cjs` defines the prompt and checks output; `electron/lemo-render.cjs` uses a sandboxed isolated Electron page, network restrictions and streamed FFmpeg frames. Generated documents are stored with project scene data.
- Verified: `npm test` (62 passed, 1 skipped), `npm run typecheck`, `npm run build`; a hand-authored two-second page rendered to MP4 with audio and an inspected frame. Windows package installed using `package-app.ps1`. Test artifacts removed. No real AI-generated build or full UI workflow has been tested.
- Limitations: this is a Lemo-compatible page adapter, not integration of upstream Lemo core, tools, styles or assets. It accepts only self-contained pages and has no established character system; model parity, preview behavior across films, editing, captions burned into frames, and macOS remain unverified. Lemo exports explicitly reject 4K, stems and clips. Existing worktree changes remain uncommitted.
- Next: (1) test a real Codex build and UI preview/export with narration, (2) integrate pinned upstream tools/styles with licences and validate Windows/macOS dependencies, (3) develop recurring characters and test Claude/OpenCode separately.

## Current status — Lemo direction, 2026-11-11

- Owner selected `lemomo-ai/lemo-opuscar` as the proposed production backend, keeping the UI and a Creatorize director, with a custom character layer. Direction recorded in `docs/DECISIONS.md` and `docs/ARCHITECTURE.md`.
- Reviewed upstream README, technique, package metadata, page renderer and MIT licence; pinned inspected upstream revision `9eb7739a0fca4c6990fe966cb8b87b1930f7193a` in a partial temporary clone. `electron/lemo-contract.cjs` now supplies provider-neutral film instructions and validates response structure and page metadata; its 3 tests pass. The HTML restrictions in the prompt are not a security boundary.
- In progress: this contract is not wired into the app and does not execute or render films. Implement an isolated browser runner that enforces file/network restrictions, validates the live page and reports errors, then connect preview and streaming export with audio. No upstream files or demo assets have been shipped; no visual output or real-agent compatibility was tested.
- Next: (1) implement and test the isolated runner and integration, (2) render and inspect an original film through the UI including audio, (3) test character continuity and Claude, Codex and OpenCode independently. Existing worktree changes remain uncommitted.

## Current status — 2026-11-11

- Owner requested a clean slate: removed downloaded reference material, style skills, generated test/demo output folders and five identified app demo projects; kept the UI and existing engine code pending new instructions. Prior style-reference instructions below are historical and superseded.
- Verified: `npm.cmd run build` passed after cleanup. The installed application was not repackaged or interactively checked. In progress: await the owner's next backend direction.
- Limitations: cleanup covers the project workspace and identified Creatorize app data, not arbitrary files elsewhere on the device. Existing broad worktree changes predate this session; no commit was authorized.
- Next: (1) receive the owner's backend design, (2) define the implementation scope, (3) implement and verify it through the preserved UI.

## Current status - 2026-11-07 (later: agent-driven build + generative assets)

Direction change (owner-approved, see `docs/DECISIONS.md`): generative image/voice services are now allowed where they raise quality; the app targets ordinary Windows and macOS machines (no single-machine spec). After studying the reference product (creatorize.io), the quality gap was diagnosed as planning, not rendering: the reference has the assistant art-direct every scene at build time. Implemented this session, all below is new:

- `electron/style-schemas.cjs` + `electron/style-build-agent.cjs`: agent-authored Editorial builds. The configured CLI assistant picks per-scene device/action/image requests from the renderer's real vocabulary; beats snap to measured word spans; validation rejects unsupported values; fallback to the keyword planner. Wired into `main.cjs` `runStage('build')` for local styles. Unit-tested with a mocked assistant (`style-build-agent.test.cjs`); a real in-app agent build has not been run yet.
- `src/style-renderers/editorial.ts`: explicit `beat.device` selection (registry maps the 16 device names to the existing drawing functions, keyword fallback) and a new `imageDevice` that draws generated scene art framed with the editorial entrance motion.
- `electron/image-gen.cjs`: image providers fal.ai Flux (queue/poll), Google AI Studio image, local ComfyUI (auto-discovers the first checkpoint); per-project cache `assets/<hash>.png` + manifest. Build stage generates art for beats that request it and embeds compressed data URLs in `plan.assets`. IPC `image:generate`.
- Click-to-change: `electron/scene-edit.cjs` + the `fix` stage for local styles now patch the scene via the assistant (existing chat panel UI works; narration/word-timing/ids protected; image data URLs stripped from the prompt and re-attached). `scene_edits` table + `scene:undo` IPC + an Undo button in the editor.
- Settings: `image_provider` (fal/Gemini/ComfyUI), `voice_provider` (system/ElevenLabs/Fish/Gemini), `comfyui_url` added; Automatic mode uses the selected voice provider instead of hardcoded Windows SAPI. `src/App.tsx` copy updated.
- macOS: `package-mac.sh` (unsigned .app, mirrors package-app.ps1; NOT executed - no mac available). Whisper default on macOS is a PATH `whisper-cli` + bundled model; `style-build.cjs`/`history-test-render.cjs` now use cross-platform `localSpeech` instead of inline SAPI.
- Verified: `npm.cmd run build`, `npx tsc -b`, `node --test electron/*.test.cjs` (67 pass, 1 pre-existing skip). First real agent build ran successfully via `scripts/agent-editorial-demo.cjs` (real Codex art direction, system test voice, Whisper timing, 35 s, 8 scenes, all devices in-vocabulary and frame-inspected): output `.runtime-test/agent-editorial-demo/video.mp4` (includes voice and sound design; disposable). NOT yet done: real image generation (needs a provider key in the running app), in-app agent build through the app UI, mac build execution, and the UI restructure (Phase 5) which needs owner-supplied screenshots of the reference app because videos cannot be watched by the agent. Known renderer limits seen in the demo: the vector boat carries a baked-in medical red cross, and person/list scenes fall back to generic cards - the agent's image prompts (recorded per beat) are the intended fix once a key is configured.

## Blender toon film pipeline working (2026-11-07, latest)

- Owner saw the primitive Canvas renders, rejected them, and directed using the installed Blender now (reversing the earlier deferral). Built `scripts/blender-toon-film.py` + `scripts/blender-film-demo.cjs`: the full reference recipe on original geometry - toon ramps, inverted-hull ink outlines, dressed park set at golden hour, sun+fill+sky, DOF, a character with real face (eyes/pupils/brows/mouth) whose mood changes per beat, second character for two-shots, 4 camera angles with per-beat push-in, 540x960 @ 12fps draft renders, ffmpeg mux with voice.
- Debugged in three render cycles: (1) env var passed a path where JSON was expected; (2) a leftover placeholder line reset the camera to the origin every frame (the gray frames); (3) `target` scope + missing mathutils import; (4) **Blender 5's default AgX view transform was desaturating the whole film** - set `view_transform='Standard'`. v3 (Standard transform + stronger golden-hour sun) is the current look: `.runtime-test/blender-film/video.mp4` (14.2s, video+audio verified).
- Honest gap vs the channel reference: characters still bare primitives (no hair/clothing detail), set density low, ink outlines too subtle at draft scale, camera framing conservative. The pipeline is proven; the gap is art direction, which iterates on this same script. Next: character design pass (hair, clothing shapes, bigger facial features), set dressing density, ink thickness up, then a 1080x1920/24fps render once the look is approved at draft scale.

## Five style drafts in the app (2026-11-07)

- Owner instruction executed: Hi-Bit Documentary removed from the picker (renderer file deleted; GPU styles never added). Picker is now the owner-listed catalog subset we can run on this PC: **Stick Stories, Roblox Story Shorts, Pixel Art, Vox Collage, Flat Explainer** (+ Documentary Depth, needs a film folder). Style IDs renamed to match their catalog names (display names = IDS keys); `story-model.cjs` registers pixel-art/vox-collage/flat-explainer.
- Three new renderers + planners, all frame-verified: **Pixel Art** (element scenes on the generic Three path with a 180x320 nearest-neighbor pixel finish + word captions - first attempt drew black because the branch short-circuited before the Three render; fixed by compositing after render), **Vox Collage** (one broadsheet page: columns, masthead, halftone cut-outs with hard shadows, red circle accents, stat layout, camera push), **Flat Explainer** (bright flat-vector palettes, recurring host character with moods, diagram/speech-bubble/check-ring layouts). Guidelines written: `docs/references/{pixel-art,vox-collage,flat-explainer}/STYLE.md`.
- Editor timeline lanes renamed to their editor's labels: Picture / Narration / Effects / Voice / Music. Deeper editor polish from `editor.png` (build-stage tabs, agent step cards, export result card) queued.
- **Five one-minute Draft projects inserted in the app** (system test voice + Whisper timing, ~50-59 s each, scene built so the editor previews live; owner reviews and exports): draft-stick-gravity "What If Gravity Took a Day Off" (Stick Stories), draft-roblox-captain "The Bacon Hair Captain" (Roblox Story Shorts), draft-pixel-blackout "The Blackout in Pixel City" (Pixel Art), draft-vox-vending "Why Japans Vending Machines Never Break" (Vox Collage), draft-flat-sky "Why the Sky Is Blue" (Flat Explainer). DB verified: exactly these 5 Draft rows. Exported check renders for each style also exist under `.runtime-test/style-demos/`.
- Known v1 limits (next quality pass): Roblox avatars lack walk cycles; Vox layouts could use more cut-out variety; Pixel block size (180x320) is a taste call; Flat diagram text is fixed at 8 words.

## Three confident styles, researched demos (2026-11-07)

- Confidence analysis per the owner's ask: Stickman ✅ (shipped), **Roblox 3D ✅ new** (Three.js variant per the channel's own tutorial - blocky avatars, suburban sets, no GPU needed), **Hi-Bit Documentary ✅ v1 new** (pixel-canvas scenes, their 26-min format, wide 16:9), 3D Cartoon Shorts + 3D Informational ❌ (Blender, GPU-deferred). All four are in the picker: Stickman, Roblox 3D, Hi-Bit Documentary, Documentary Depth.
- New renderers/planners: `electron/style-scenes.cjs` gained `buildRobloxScene` (primitive avatars with box eyes/mouth faces, house/fence/yard sets, wide/medium cameras sized for the portrait FOV) and `buildHiBitScene` (lab/circuit/screen scene types); `src/style-renderers/hibit.ts` draws low-res 320x180 pixel scenes upscaled crisp with scene labels and progress. `electron/render.cjs` native-kit list gained stickman + roblox-3d (1080x1920 upscale).
- **Fixed a long-standing silent bug**: generic-path captions never rendered (the WebGL sprite overlay was invisible after the post-processing pass - camera/sprite geometry issue). Captions now composite in 2D over the finished frame with flicker-free word hold through Whisper micro-gaps. Verified by direct page probe (`withRenderer` exported for probing).
- Online topic research per niche (WebSearch): time-loop POV shorts (Ifverse 174K views/2wks), Brookhaven family stories (emotional/twist formats), retro hardware-limits documentaries. Three original demos rendered and frame-inspected with researched topics and system voice: `.runtime-test/style-demos/stickman/video.mp4` ("Fifty Mornings"), `roblox/video.mp4` ("The New Kid in Brookhaven"), `hibit/video.mp4` ("A Camera in 2 Kilobytes"). Verified: tsc clean, 59 tests, build green; packaged and relaunched (packager force-closed the running app).

## Owner UI screenshots applied (2026-11-07)

- Owner supplied 15 screenshots of the real app (`C:\Users\OWNER\Downloads\Creatorize clone UI\y1-y15.png`) - used directly this time instead of video frames. Applied: Projects header exact wording ("Every project is a folder in your workspace with its own history."), Import folder + Import .zip buttons, pipeline action labels Run/Run, editor chip "Saved locally · git history", **neutral near-black palette** (their UI is not green-tinted; green stays only for status/checks), 16:9 project covers with duration badge. Verified by browser screenshot of the built bundle; packaged and relaunched.
- Remaining UI deltas, cataloged from the screenshots and queued: Script modal (tabs Narration/Research & sources, word count, Rewrite with Claude, Copy for TTS), Voiceover modal stats row (duration/words/characters/sections + "then clean and time" checkbox), Build modal ("Build the video with Claude" with direction + Build extras checkboxes), Thumbnails as an infinite canvas with prompt nodes (big build), Routines as a node graph (big build). Their built-in style list in these videos (Pixel art, Vox, Flat explainer, MS Paint stick figures, 3D reconstruction) is the older app generation - our channel-derived catalog stands per the owner's deletion instruction.

## Old process purged; channel-derived Stickman live (2026-11-07)

- Owner instruction executed fully: the old-reference-derived RENDERERS are gone too — `src/face-kit`, `src/vox`, `src/history`, `src/style-renderers/arcade.ts + editorial.ts + fonts.css + assets/`, `electron/style-build.cjs`, `electron/vox-director.cjs`, `electron/history-*`, `electron/voice-make.cjs`, `stories/`, old demo drivers, `scripts/import-style-comparisons.cjs`. Picker now: **Stickman** (working) + Documentary Depth (needs film folder). App.tsx helpers updated; main.tsx fonts.css import removed. Nothing in the tree derives from the old supplied references.
- New channel-derived pipeline shipped and verified end to end: `electron/style-scenes.cjs` (Stickman deterministic planner: mood/focus/location per beat, snapped to word spans), `electron/style-schemas.cjs` (stickman mood/focus/location vocabulary), `electron/style-build-agent.cjs` retargeted (agent art-directions Stickman scenes when a CLI is configured), `src/style-renderers/stickman.ts` (sphere-head figure, minimal mood faces, orange rim glow, cached blurred cinematic backdrops with bokeh per location, LIVES HUD, word-synced captions with live-word highlight, camera push per beat, focus wide/medium/close). Smoke render "Fifty Loops" (7 shots, 25 s export) frame-inspected: `.runtime-test/stickman-demo/video.mp4`.
- New style references written for any AI/developer to execute: `docs/references/<style>/STYLE.md + PROCESS.md` for stickman, 3d-cartoon-shorts, 3d-informational, roblox-3d, hi-bit-documentary — each derived only from the channel frame study, with quality bars and the build loop. AGENTS.md mandates comparing output to the channel videos.
- Projects reset again (the 4 Canvas demo projects used deleted renderers): only `documentary-starter` remains. Packaging force-closed the running app (4 processes) per its design; app repackaged and relaunched with Stickman in the picker.
- Verified: tsc clean, 59 tests pass (old-process tests deleted with their code), vite build green, fresh-bundle export frame-checked.

## Old references deleted; channel-only style knowledge (2026-11-07)

- Owner instruction executed: ALL old style-reference material deleted from the tree — `skills/` (whole directory), `references/*` packages (three-style pack, vox-setup, ricks-clips, cartoon-history study, documentary-depth, supplied-notes, three-styles-preview.mp4), and the hash-lock/study docs. Only `references/owner-supplied/creatorize-study/` (the channel downloads + frames) remains. All deleted files were git-tracked and stay recoverable from history. tsc clean, 64 tests pass, build green after deletion.
- New single source of style truth: `docs/CHANNEL-STYLES.md`, built purely from both channels. Catalog: 3D Cartoon Shorts (EEVEE toon), 3D Informational/Realistic (Zack D, realistic EEVEE, green part-flash on its word), Roblox 3D (blocky avatars, long agentic builds), Stickman (sphere-head minimal face, rim glow, blurred cinematic backdrops, HUD counters, per-character ElevenLabs voices via `[Name]:` line prefixes), Faceless Documentaries (Hi-Bit pixel engine, research-first `FACTS.md` with H/M source confidence flags), five named cameras (Dread Cuts, One Take, Found Footage, The Watcher, Through the Steel). AGENTS.md now mandates channel comparison before any style is called done.
- Kept deliberately (owner decision pending): the four Canvas renderers (Editorial, Arcade, Face-kit, Vox) still power the picker styles and the four fresh demo projects — they are the only income-capable path until the channel styles land; the Blender pipeline (deferred, GPU-bound) is the engine for the channel's 3D catalog. Deleting the renderers now would leave the app with zero working styles.
- Next: owner picks the first channel style to implement (recommendation: Stickman — it is 2D-compatible with our current stack and needs no GPU, unlike the 3D catalog; the Hi-Bit documentary engine is the second 2D-compatible option).

## UI polish + project reset (2026-11-07)

- Owner-approved UI comparison pass (their frame f-020 vs our screenshot): Home headline is now "Welcome back.", Getting started has a green progress bar with "N of M" count, sidebar gained a white "+ New project" button, cards use 14px radii. Verified by browser screenshot of the built bundle. Layout/structure was already matching; the palette came from the earlier reskin.
- Owner-approved project wipe: deleted all 7 existing project rows (projects/jobs/scene_edits/routine_runs) and project folders, then recreated one project per current style from the demo builds via `electron/add-project.cjs`: `face-kit-one-loaf` (One Loaf, Ready+MP4), `vox-the-stripes` (Ready+MP4), `arcade-garden-seed` (Ready+MP4), `editorial-floating-shelf` (Ready+MP4), plus `documentary-starter` (Draft - needs an owner-supplied film folder to build). DB verified: 5 rows; app repackaged and relaunched.
- Verified: 64 tests pass, tsc clean.

## Style demos + Blender deferral (2026-11-07)

- Owner wants to make money first, upgrade PC later, and asked to defer Blender. Decision recorded in DECISIONS: Blender Phase B is deferred; revenue focus on the four working Canvas styles. Blender stays installed (no cost); `electron/blender.cjs` + the proven toon test remain ready for Phase B when a GPU machine is available. Honest numbers: no lighter Blender version or alternative matches EEVEE quality (speed is GPU-bound, not version-bound); on this i5-8350U iGPU a 30 s 1080x1920 short is an overnight render (~3-5 h at 15 fps on twos, 32 samples) - viable for one-off drafts, not daily volume.
- Demo videos rendered for every currently renderable style, voice = system test voice, Whisper-timed, all frame-inspected (contact sheets in each folder): `.runtime-test/style-demos/face-kit/video.mp4` (58 s, bakery toon short - strongest of the four), `vox/video.mp4` (barcode documentary, 89 s build), `arcade/video.mp4` (pixel garden, gray-to-green world change, new `scripts/canvas-style-demo.cjs` driver), `editorial/video.mp4` (agent-directed Floating Shelf).
- Fixed a bug I introduced earlier: `style-build.cjs makeVoice` was missing `await` on localSpeech, so the CLI built without a voice file.
- Vox story `the-box.vox.json` fails with the system voice ("Word /five|5/ not in sentence 2" - time-reference validation vs Whisper alignment); `the-stripes.vox.json` works. Known limit: system-voice mispronunciations can break time refs; ElevenLabs voices include timestamps and avoid this.
- Status/plan: ready-to-monetize drafts = Face-kit, Vox, Editorial, Arcade (all need a real voice for release). Missing styles: Roblox Shorts (rebuild on Blender - deferred), Documentary Depth (needs owner-supplied film folder: photos/narration), 3D Cartoon Shorts (Blender - deferred until GPU).

## UI reskin + perf + repackage (2026-11-07)

- Reskinned the app to the measured Creatorize palette (green-black surfaces `#0f110d`/`#151813`, green accent family, white primary pill buttons `#f2f4ee`, gold status) via a full palette mapping over `src/styles.css` - layout and class names unchanged. **Visually verified in a real browser screenshot** (vite preview of the built bundle at 4199px viewport): sidebar sections, hero, Getting Started rows now match the reference's look family. Layout-level deltas vs the reference (Welcome-back headline wording, Premium chip, editor Solid/Look toggle) remain for the Phase-D polish pass.
- Perf fix: `render.ts` now reuses one cached compositing canvas for Editorial/Arcade frames instead of allocating a canvas per rendered frame (GC stalls during long exports).
- tsc clean, 64 tests pass. Repackaged with `package-app.ps1` (verified installed CSS contains the new palette; preload carries the new IPC) and relaunched; owner can see the reskin live.

## Creator-channel technique study + second cleanup (2026-11-07)

- Downloaded two videos from the creator's channel (@thegruss-i8w, owner-authorized): the Blender masterclass (`zack-blender-UtYKuSbQPVA.mp4`) and the 180-second style breakdown (`zack-180s-zTvyR0P-L4M.mp4`); frames extracted and studied. Technique rules recorded in `docs/CREATORIZE-REFERENCE-STUDY.md` addendum: never hold still (camera push per cut + motion blur), mannequin-basic-shape characters, the sky trick, per-beat storyboard images as build targets with per-shot enriched notes, per-shot probe renders the agent inspects, project-level model/effort/image-gen settings.
- Second cleanup pass (owner-approved): deleted `electron/new-style-specimens.cjs` (fed the removed demo renderers), `electron/flat-render-test.cjs`, `electron/tmp-probe9/10.cjs`, empty `src/intelligence/`. The other "unreferenced" electron files are documented developer tools (add-project, app-drive, ui-shot, retime-plan, fetch-models CC0, documentary tools, scene-export, style-build, voice-make, preview-render-server, local-styles-ui-test) - kept deliberately. His own pricing page still lists the engines we deleted (Pixel/Flat/Paint/LowPoly/3D reconstruction), validating the cut.
- Verified after cleanup: tsc clean, 64 tests pass, build green.

## Deadline cleanup + 2-week plan (2026-11-07)

- Owner set a 2-week deadline and asked what to delete. Owner-approved deletion pass executed (see DECISIONS): removed `src/flat|paint|lowpoly|scp|build3d|new-roblox`, demo renderers, `electron/new-roblox-comparison.cjs`, their tests, root junk (~14.7k lines out, 81 files). render.ts/ScenePreview.tsx/App.tsx/types.ts rewritten; **tsc clean, 64 tests pass, vite build green**. Roblox Shorts removed from the picker (returns on Blender). Kept: Editorial, Arcade, Face-kit, Vox, Documentary renderers + generic fallback; stories/out/references untouched.
- Two-week plan (Blender first, per owner's quality-first call): Days 1-3 Phase B toon-look module (contact shadows, DOF, motion blur, grade, dressed-set helpers) + character/prop helpers in bpy; Days 4-8 Phase C per-shot script generation (assistant writes s01.py… in a validated helper API, render+thumbnail loop, Solid/Look preview data path); Days 9-11 Phase D app integration (style in picker as "3D Cartoon Shorts", editor shot thumbnails + .py names, export through Blender frames → ffmpeg); Days 12-14 hardening + UI reskin against the measured reference frames + one full original short end to end.
- Blockers/risks: EEVEE needs a GPU - works headless on this machine (~4 s/frame 540x960, 32 samples; real 1080x1920 films will take minutes per shot, matching the reference's stated 15-50 min/minute); no mac verification; assistant quota limits agentic critique loops.

## Phase A: Blender foundation proven (2026-11-07)

- Owner approved installing Blender and prioritizing quality. Blender 5.2.3 LTS installed via winget (`C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`) - the same major version the reference product uses.
- `electron/blender.cjs`: Blender binary resolver (settings `blender_bin` override, then known install locations, win+mac), version check, headless `--background --factory-startup --python` runner with `CREATORIZE_OUT` env handoff. `blender_bin` added to the settings whitelist and SettingsPanel.
- `scripts/blender-toon-test.py`: first EEVEE toon look proof - toon color ramp (hard terminator), sun + area fill, sky world, and **inverted-hull ink outlines** (solidify + flipped normals + backface-culled black material, parented so animation follows; Freestyle linesets no longer exist in Blender 5.2). Renders 3 rotated frames at 540x960 in ~4 s/frame on this integrated-GPU machine, headless. Frames inspected: clean silhouettes, ink lines follow rotation. Output: `.runtime-test/blender-toon/toon-0*.png`.
- API notes for 5.2: engine enum is `BLENDER_EEVEE` (not `_NEXT`); ColorRamp input is `Fac`; `scene.render.use_freestyle` exists but linesets are gone - use inverted hull. These are encoded in the test script and `electron/blender.cjs` docs.
- Verified: tsc clean, 67 tests pass. Not yet wired into the app (next phases): toon look module with contact shadows/DOF/grade (the reference's full recipe), per-shot bpy script generation by the assistant with validation, Solid/Look preview and export integration, shot thumbnails in the editor.

## Reference study breakthrough (2026-11-07)

- Owner asked for a real quality diagnosis and authorized downloading reference videos. Installed yt-dlp (Python 3.14 at `C:\Users\OWNER\AppData\Local\Python\pythoncore-3.14-64\python.exe`; note `python` is not on PATH) and downloaded two getcreatorize videos into `references/owner-supplied/creatorize-study/` (git-ignored): the Full App Tour (KXE7ZY1ymO0) and a 3D short tutorial (2-2tUdv9cqs). Frames extracted to `tour-frames/` and `demo-frames/` and inspected.
- Finding (full details in `docs/CREATORIZE-REFERENCE-STUDY.md`): the reference renders in **Blender** (EEVEE toon recipe) with **one bpy Python script per shot** (s01.py…) authored/critiqued by the assistant over hundreds of steps; Solid viewport preview in-app, EEVEE export; quality tiers cost hours. Our hand-written Canvas renderers are the quality bottleneck, exactly as the owner suspected. Decision recorded in `docs/DECISIONS.md`: add a Blender-driven per-shot pipeline for the flagship 3D style.
- The owner's earlier "trash" editorial demo stands as a draft; the path to reference quality is the Blender pipeline, not more Canvas tuning. UI now has measured frames for the visual pass (dark green-black theme, Getting Started progress rows, shot thumbnails + script names, Solid/Look toggle, quality-tier modal copy).
- Next: Phase A - Blender integration foundation (detect/install Blender, settings path, headless bpy runner, first toon test render); then toon look module, per-shot script generation, app integration. Also pending: UI visual alignment against extracted frames; thumbnail image generation wiring.

## Packaging update (2026-11-07)

- Added Settings > Graphics (GPU/Software, `graphics_mode`); software mode disables hardware acceleration before app ready by reading the setting directly from the settings DB at startup. Owner closed the running app; packaged with `package-app.ps1` and verified the install: new electron modules (`style-build-agent.cjs`, `image-gen.cjs`, `scene-edit.cjs`, `style-schemas.cjs`), preload `image:generate`/`scene:undo`, and the UI bundle contains the Image/Voice provider cards, Graphics card, ComfyUI field and the editor Undo button. App relaunched.
- UI-vs-reference assessment: the workflow shape already matches the reference (Getting Started on Home, Channels kanban Building>Review>Ready>Scheduled>Published, click-to-change assistant panel, Thumbnails, Routines). A pixel-level visual match still requires owner-supplied screenshots/screen recordings of the reference app (videos cannot be watched by the agent); do not claim "identical UI".

## Previous status - 2026-11-07

The Editorial Motion Graphics renderer is implemented in the app and available for new scripted projects. Its comparison project and MP4 are present in the app; the app has been packaged and opened. Build and the required automated checks passed. A second script was preview-rendered only, so performance across arbitrary new scripts still needs a complete alternate-script export and owner review. The Claude comparison is a silent local visual study with estimated timing because the supplied original narration/alignment and referenced media bundle are absent. Do not describe it as an exact remake or as production-proven. The dated notes below are historical; the latest correction pass below supersedes earlier Arcade/Editorial status notes.

## Current direction

The repository is the source of truth. Use the owner-supplied study packages, skills, example code and three-panel preview. The owner now wants three separate comparison remakes matching those supplied demo animations. Keep the Electron/React UI and local rendering approach. Do not train models or introduce generative AI services.

## Completed

- 2026-11-07: Studied the owner-supplied cartoon history reference (https://youtu.be/EHLI2WZUtXs; local study copy `references/owner-supplied/study-EHLI2WZUtXs/`, video git-ignored, hashes in `docs/HISTORY-STUDY-SOURCE.sha256`). Wrote `skills/cartoon-history/STYLE.md` (measured: camera static 68-97%, drawings on twos at 60 fps, median shot 2.5-5.7 s) and `skills/cartoon-history/PLAN.md` (five-system plan: director, character, motion, environment, director intelligence, plus engine; milestones M1-M6). Nothing built. The art libraries (rig parts, sets, props) are the deciding quality factor; the owner must choose hand-drawn vectors, a licensed kit, or a simpler kit.
- Removed the retired built-in style definitions and old style-specific generation planners from the working tree, including the legacy Roblox pipeline that was being reused incorrectly.
- Removed placeholder reference/skill documents for the retired styles. Kept the new owner-supplied Roblox, arcade, and motion-graphics materials and their study notes. Kept the separately supplied Documentary Depth package.
- Copied the complete 224-file owner-supplied Roblox/arcade/editorial package to `references/owner-supplied/three-style-pack-v3/` and created a per-file SHA-256 lock at `docs/THREE-STYLE-SOURCE.sha256`.
- Removed the generic keyword-driven arcade/editorial planner and its app rendering route because it did not use the supplied method. The supplied-method versions are not ready for the picker yet.
- Disabled the retired Roblox testing style in the picker/build routes; the supplied avatar/face comparison remains a rough developer proof only.
- Removed old reviewer and repair-loop wiring from `electron/main.cjs`.
- Added a small, original Roblox comparison scene using the owner-provided avatar/face implementation at `src/new-roblox/`. Render output: `out/new-roblox-comparison.mp4` (8 seconds, silent). The scene is a technical prototype, not a recreation of the reference video's characters or story.
- The final comparison frame was inspected. Characters and a flower render, but the scene remains basic: limited movement, weak composition and no reference-level set/action detail. This is not ready to release as a usable style.
- 2026-11-07: Re-read all three supplied `SKILL.md` files and inspected their example code plus the three-panel preview contact sheets. The three targets are the pizza-family Roblox short, “How Mario Was Born” (Arcade), and the first 30 seconds of “How Claude Was Born” (Editorial). Replaced the three unrelated generated specimen stories with these source-demo stories in `electron/new-style-specimens.cjs` and tagged them with `plan.sampleDemo`.
- 2026-11-07: Wired the Roblox renderer to `template/src/films/pizza.js` and the supplied Roblox template world/overlay; wired Arcade to the supplied `film.js`, sample word timing and kit. Exported 30-second, 1080×1920, 30 fps comparison MP4s to `out/three-style-comparisons/` and opened them in VLC for owner review. Both source timelines render locally. The V3 MP4 is named `03-editorial-how-claude-was-born-study-NOT-EXACT.mp4`; it is a crude stand-in, not an exact remake.
- The V3 package lacks the example's referenced `assets/` and `work/` data: real portrait/video cut-outs, captured pages and OCR boxes, brand assets, narration and word alignment. The supplied V3 skill requires these for the real-material, moving-person, word-synchronous design. Do not call the present canvas sketch a faithful V3 remake or make it selectable as a ready style. Ask the owner to provide the missing example media/timing bundle; meanwhile inspect the two runnable remakes with the owner and record their requested changes.
- 2026-11-07: The earlier Arcade/Editorial frames shown to the owner were weak generic placeholders; they are not animation remakes. The old Roblox video is also an unrelated 8-second draft, not the supplied pizza-family demo. Do not present these as deliverables.
- `npm run build` passed; `npm test` passed 45 tests with 1 skipped before the final docs refresh. Re-run the required checks before shipping.
- 2026-11-07: Added skill notes `skills/ricks-clips-style/STYLE.md` from an owner-pasted transcript of a breakdown video (https://youtu.be/vb9stJo7PsY). They cover the face kit, cast in D units, on-ones timing, face-on-sphere caching, the camera, shading and performance. Registered in `docs/SKILLS_REGISTRY.md` and `docs/STYLES.md`. Notes only; nothing implemented or measured, and the numbers are the video's claims.
- 2026-11-07 (later): Downloaded the owner's Ricks Clips reference short for local study only (`references/owner-supplied/ricks-clips-VKsamN3Fk4U/`; the mp4 is git-ignored) and measured it with PySceneDetect, the new `scripts/motion_profile.py` (OpenCV optical flow) and Whisper. Results are in `skills/ricks-clips-style/STYLE.md`.
- Copied the owner's Vox package to `references/owner-supplied/vox-setup/` and hash-locked it with the reference in `docs/VOX-AND-RICKS-SOURCE.sha256`. Wrote `skills/vox-collage/STYLE.md`, adapted to local rendering only.
- Added kits `face-kit` (`src/face-kit/short.js`, Three.js) and `vox-collage` (`src/vox/collage.js`, Canvas 2.5D), routed in `src/render.ts` and the native export list in `electron/render.cjs`. Outputs: `out/face-kit-test/`, `out/vox-test/`. Frames were inspected after each fix.
- 2026-11-07 (final): Videos are now made from story files (`stories/*.json`) by `electron/style-build.cjs`, which accepts the owner's MP3 through `--audio`. Planning logic is in `electron/style-plan.cjs`: script-to-Whisper alignment with number normalization, time references, sound effects. It is covered by `electron/style-plan.test.cjs` (6 tests). The runbooks for the next video are `skills/ricks-clips-style/MAKE-A-VIDEO.md` and `skills/vox-collage/MAKE-A-VIDEO.md`.
- The owner asked for an exact 1:1 clone of the Ricks Clips short. It was declined because it would copy that channel's characters, story and narration. Instead, `stories/one-loaf-long.face-kit.json` is an original timing-locked twin: 57.7 s, cuts at the reference's measured times, matched shot grammar (wide, prop ECU, MCU, spotlight freeze, hands insert, 27 s reframed take, montage, exterior), one-word captions, about 4.2 words/s. Output: `out/twin-test/`. A side-by-side comparison with measurements is in `out/twin-test/compare/`.
- Not done: neither kit is in the style picker, because the app's script-to-scene stages do not plan these kits automatically; a story file is still authored per video, per the runbooks. The in-app preview (`ScenePreview.tsx`) does not route the new kits. The face kit draws 7 of the skill's 9 post effects (no chromatic aberration or ambient occlusion).
- Packaged the cleaned app to the existing install location. Confirmed the installed `resources/app/electron` contains `new-roblox-comparison.cjs` and does not contain `roblox.cjs`, `roblox-local-director.cjs`, or `flat3.cjs`.

## Latest comparison status (2026-11-07)

- Exported the three 30-second, 1080×1920, 30 fps comparison MP4s under `out/three-style-comparisons/`. Roblox and Arcade use the supplied runnable sample code and assets; neither output is a crop or copy of the composite reference MP4. Editorial is only a hand-drawn local study because its V3 media/timing inputs were omitted.
- Updated the installed app from this workspace after `npm.cmd run build` and `node --test electron/*.test.cjs` (42 passed, 1 skipped). Replaced the single prior app project, per the owner's clean-slate instruction, with three ready comparison projects in `%APPDATA%\creatorize-desktop\workspace\projects\comparison-*`. Each project stores `out/video.mp4`, `scene.json`, and `PROVENANCE.md` with source paths and hashes. Verify the database contains exactly those three rows; the Projects and Renders pages list them.
- User requested that the Editorial study be opened in VLC; it was launched separately. If the user cannot see it, reopen with a quoted single file path containing the literal full path to `03-editorial-how-claude-was-born-study-NOT-EXACT.mp4`.
- Still pending: user review of the two runnable sample remakes, exact V3 media/timing inputs, requested revisions, and final in-app visual validation. Do not say all three styles are ready; V3 is incomplete and no approval to keep style content has been given.

## Important limits

- Some shared legacy renderer modules remain because preview/export and other extant work import them. They are not part of the new Roblox comparison path, but a complete shared-renderer replacement has not happened.
- The optional isolated desktop smoke-test process exited without writing its expected results file, so that run is inconclusive. The process list showed Creatorize instances already running; rerun the app smoke test after resolving the instance/startup issue if a desktop workflow check is needed.
- Old files may still exist in Git history, ignored test/output folders, and previous exports. No history rewrite or broad output/project deletion was performed. The user asked to remove old references and pipelines from the active working tree; retain personal project/output data unless asked otherwise.
- Roblox comparison output is a rough proof, not a claim that the reference style is implemented. Arcade and editorial are also not validated implementations of their supplied methods.
- `scripts/reference_analysis.py` is a developer tool (FFmpeg, OpenCV, PySceneDetect); it is not yet available through the app UI and its measurements need human interpretation.

## Face-kit / Vox status (2026-11-07, end of session)

- Twin vs reference, measured (`out/twin-test/compare/comparison.json`):
  - all 13 reference hard cuts land at the same timestamps (median offset 0.00 s);
  - duration is 57.73 s in both;
  - camera static is 36.5% against 26%;
  - repeated frames are 3.1% against 1.8%;
  - saturation is 124 against 113 and brightness 184 against 169 (ours slightly brighter).
- Remaining gaps:
  - 26 detected cuts against 13: fast reframes register as cuts;
  - whips measure 2.1 per minute against 8.3;
  - sets are simpler than the reference's;
  - the test voice is a Windows voice.
- Characters now have ink outlines, matching the reference.
- The side-by-side video is `out/twin-test/compare/side-by-side.mp4`. It contains the reference, so keep it local and do not commit it.
- Packaged the app. Added projects `face-kit-one-loaf`, `face-kit-one-loaf-bakery` and `vox-the-box` next to the three comparison projects, then reopened the app. `npm test`: 48 pass, 1 skipped; `tsc -b` clean.

- Performance (2026-11-07): the face-kit character layer now renders on a second transparent WebGL canvas composited with `drawImage`, replacing `readRenderTargetPixels` plus a JavaScript row flip, which stalled each frame by 30–45 ms. Frame time inside the renderer fell from about 60–80 ms to about 15–25 ms after warm-up; frames were inspected and look the same. The installed app still has the previous renderer until `.\package-app.ps1` runs again.
- Temp leaks fixed: `flat-audio.test.cjs` now deletes its folder (it had left 85 `creatorize-audio-*` folders in %TEMP%). `style-build.cjs` and `scene-export.cjs` sweep their own leftovers older than an hour on start. The leftover folders already in %TEMP% were not deleted: that sweep was blocked by the permission check and is the owner's call.

- Look rebuild (2026-11-07, after the owner rejected the twin's look): matched frames against the reference showed tiny facial features, hats instead of hair, pill bodies, a 26° lens and bare blurred sets.
  - Fixed: bigger lidded eyes, thick brows and teeth-band mouths; hair styles; flared shirts with collar, tag and badge; a 45° default lens; even ink outlines on characters and set pieces; lighter blur; textured counter; original posters.
  - Re-exported `out/twin-test/` and `out/face-kit-test/`; the side-by-side is rebuilt. Corrections are recorded in `skills/ricks-clips-style/STYLE.md`.
  - Remaining gap: set density and lighting, and no cut-away aside set.
- Blocked: `npm run typecheck` fails because `src/style-renderers/editorial.ts` was replaced by `editorial-demo.ts` (by another session at 04:31) while `src/render.ts` and `src/ScenePreview.tsx` still import `./style-renderers/editorial`. The app was **not** repackaged; package once that work is finished.
- The workspace was reset to the three comparison projects after the face-kit and Vox projects were added. They were not re-added; ask the owner first.

## In progress / next three tasks

1. Owner review of the Editorial comparison video in the app: `Comparison - Editorial Motion Graphics: How Claude Was Born`.
2. Run a complete new-script Editorial production with the owner's narration and aligned timing; inspect for consistency across all scenes.
3. Continue comparison review and fixes for the supplied Roblox and Arcade projects.

## Cartoon history style: milestone M1 (2026-11-07)

- The owner chose hand-drawn original vectors for the art (see `docs/DECISIONS.md`).
- Built `src/history/rig.js`, a Canvas2D vector rig. Parts live on a head sphere and a body volume, so one drawing set renders any yaw: front, three-quarter, side (70°) and back.
- Face kit: 8 eyes, 8 brows, 12 mouths, 5 extras and 20 named expressions.
- Identity kit: hair, beards, headgear (laurel, crown, crested helmet, hood, broad-brim hat), costumes, builds, capes and props.
- Original cast of 6 (consul, legionary, queen, merchant, chieftain, oracle).
- Sheets: `out/history-m1/{turnaround,expressions,cast,scale}.png`, drawn by `out/history-m1/sheets.html` via headless Edge with `--allow-file-access-from-files`.
- The automatic silhouette test passes (30 pairs; most similar queen/oracle, IoU 0.85; fail threshold 0.88).
- The owner approved the M1 look and asked to proceed (2026-11-07).
- M2 built:
  - `src/history/motion.js`: 23 key poses; drawings on twos at 60 fps; snap with overshoot; a walk with fixed footsteps; lip sync from word timing; blinks only in silent holds.
  - Rig additions: lean, head tilt, body rotation for falls, walk bob, pinned feet, sword blade angle, smear trails. Arms are drawn at least 60° toward profile so gestures read at three-quarter angles.
  - Tests: `electron/history-test-render.cjs <walk|fight|poses> out/history-m2` gives `walk.mp4` (local voice, Whisper captions, footsteps) and `fight.mp4` (block, thrust, knock-back, knock-out, sound effects) plus `poses.jpg`.
  - Measured: planted-foot drift 0 px; average frame 2–3 ms (one 306 ms first-frame spike); repeated frames 78–85%, above the reference's 22–51%, because of the locked test camera and long holds.
- Not done: the rig and motion are not routed into `render.ts` or the app preview; there are no painted sets yet (M3).
- Motion fixes after the owner's review request (2026-11-07):
  - two-bone legs with knees bending toward the facing direction;
  - a settling step when a walk stops, with feet then kept planted (no pop into the talk pose);
  - the chieftain tips over during the knock-back flight;
  - cape flutter as a living part during holds.
- Re-measured: foot drift 0 px; repeated frames walk 62% and fight 50%; average frame 2–3 ms (spikes 35–112 ms).
- The owner approved the M2 motion and asked for M3 (2026-11-07).
- M3 built:
  - `src/history/sets.js`: `PaintedSet` with five mood sets (temple/drama-sunset, forest/danger-forest, camp/defeat-rain, throne/court-interior, citywall/triumph-day). Cached oversize layers, parallax push, per-mood particles, brush-texture finish, vignette.
  - `src/history/map.js`: `ExtrudedMap`, hand-authored simplified outlines (no downloaded geodata), extruded slabs, coastal rim, region pop on conquest, `project()` for characters and labels.
  - Tests: `out/history-m3/test.html` scenes `sets`, `reel` and `map`, rendered with `electron/history-test-render.cjs <scene> out/history-m3 out/history-m3/test.html` (the script now takes a page path, writes stills, and mixes page-requested sound cues).
  - Outputs: `out/history-m3/sets.jpg`, `reel.mp4`, `map.mp4`.
- Known gaps:
  - Characters sit small in wide set frames; framing is M4.
  - The map's outlines are deliberately coarse.
  - The first map frame takes about 0.9 s while the shaders compile.
  - Nothing is routed into the app yet.
- Next: owner review of the M3 outputs, then M4 (director: story file, shot rules, camera, text, pacing) per `skills/cartoon-history/PLAN.md`.

## Verification before shipping

Follow `AGENTS.md`: run one build/export at a time, inspect rendered frames, run `node --test electron/*.test.cjs` and `npx tsc -b`, then package with `.\package-app.ps1` when the style is genuinely ready. Never describe a prototype as reference quality.

## Editor playback and layout repair (2026-11-07)

- Fixed editor overflow so the editor surface can scroll on short windows; reserved viewport space for the vertical preview, transport, and timeline. Shorts previews stay inside a 9:16 stage.
- Completed projects now resolve their saved MP4 through a project-scoped IPC call and play that MP4 in the editor with native video controls. The transport Play/Pause, seek time, speed, mute, and loop controls are connected to the video element. Live scene preview remains for projects without an export.
- All three comparison projects have existing MP4 exports and their scenes report `format=vertical`; sampled the Roblox MP4 at 1 second and confirmed a nonblank rendered frame.
- `npm.cmd run build` passed, `npx.cmd tsc -b --pretty false` passed, and `node --test electron/*.test.cjs` passed (48 passed, 1 skipped). Packaged to `%LOCALAPPDATA%\Programs\Creatorize` and launched.
- Live desktop screenshot verification is still unavailable because the local device screenshot helper references a missing `C:\Users\OWNER\youtube automation\device-mcp\windows.ps1`. Ask the owner to verify the running editor window; do not claim live UI inspection was completed.

## Editorial completion update (2026-11-07)

- Implemented a reusable local Canvas renderer in `src/style-renderers/editorial.ts`; it uses scene beats, story keywords, semantic vector illustrations, layered paper/document layouts, camera drift and available word onsets. The style is available through the app's Editorial Motion Graphics picker and local project build path.
- Completed and frame-inspected the dedicated 30-second Editorial comparison renderer in `src/style-renderers/editorial-demo.ts`. Fixed the title/document overlap, lower-third/footer collision and the final constitution card layout.
- Exported a locally rendered 1080x1920, 30 fps MP4 to `out/three-style-comparisons/03-editorial-how-claude-was-born-editorial-study.mp4` and updated only the existing Editorial comparison project in AppData. Other project rows and folders were left untouched. The project is packaged in the installed app.
- Smoke-rendered a different flood/market script through the generic renderer to confirm it is not locked to the Claude sample. This was a frame preview, not a full alternate-script export, so do not claim arbitrary-script consistency is proven.
- The comparison is a locally created visual study, not an exact remake or a copy of source video frames. The supplied V3 package omits the referenced `assets/` and `work/`, original narration and word alignment. The project uses estimated timing and has no narration. Locally stored portraits are for private study; rights need review before publication.
- Verification after the renderer changes: `npm.cmd run build` passed; `node --test electron/*.test.cjs` passed (49 passed, 1 skipped); `npx.cmd tsc -b --pretty false` completed without errors. Packaged with `package-app.ps1` and launched the installed app. Live UI inspection remains unavailable through the missing screenshot helper; the exported frames were inspected directly.
- Next decision: owner reviews the in-app video, then provide a real script/voiceover for a full alternate-script consistency export. Do not call Editorial production-proven until that review and render pass.
## Three-style draft check (2026-11-07)

- Created three original 30-second app drafts with editable scenes and estimated word timing: `The Great Topping Switch` (Roblox Shorts, 9 scenes), `The Last Garden Seed` (Arcade Motion Graphics, 9 scenes), and `The Library That Stayed Open` (Editorial Motion Graphics, 11 scenes).
- Rendered and inspected three still frames per project. The scene previews are populated and distinct by renderer. The Arcade draft was written around the supplied pixel runner/collectible vocabulary; the Roblox draft fits the current kitchen/pizza set.
- All three projects remain `Draft`; `export_path` is empty, and no video export was created. They require real voiceover timing before an export.
- App database verification shows six total projects: the existing three comparison projects plus these three drafts. Restarted the installed app so the Projects list reloads them.
## Arcade and Editorial correction pass (2026-11-07)

- Re-read the owner-supplied Arcade and Editorial skill/NOTES/device files and compared the two 30-second draft scripts to their current renderer frames.
- Arcade had been a generic runner/seed background unrelated to the draft wording. `src/style-renderers/arcade.ts` now changes into a pixel park when the story is about a garden, stages a desaturated-to-green world change, animates seed collection and planting, updates the persistent level/progress/seed HUD, reveals dialogue from timing, and uses a tile wipe at beat changes.
- Editorial repeated its team illustration for library events. `src/style-renderers/editorial.ts` now routes library beats to story-specific original drawings: closing notice, petition page, market stand, council plan and returning bookshelves. Increased the evidence-device size for clearer preview reading.
- Re-rendered and inspected Arcade at 1, 9, 15, 22 and 28 seconds and Editorial at 1, 4, 8, 12, 17, 22 and 28 seconds. No video was exported. Both remain the original Draft projects with empty export paths.
- `npm.cmd run build` passed and `node --test electron/*.test.cjs` passed (49 passed, 1 skipped). Packaged the updated workspace and reopened the installed app; scene draft rows and scripts remain in AppData.
- Limits: Arcade still lacks the supplied sample's real-material inserts, broad transition vocabulary and style-specific sound design. Editorial devices are original vectors rather than real cut-outs/pages. This correction makes the drafts more story-coherent, but does not prove production consistency or a perfect reference match.
## Style inventory review (2026-11-07)

- Reconciled the seven current styles listed in `docs/STYLES.md` and `docs/SKILLS_REGISTRY.md` against the later implementation updates above. This was a documentation review; no renderer changes or new tests were made.
- In progress: cartoon history M3 needs owner review, then M4 in `skills/cartoon-history/PLAN.md`. Editorial needs a full alternate-script export and review. Roblox and Arcade comparison reviews and fixes remain open.
- Known limitation: status entries in the style registry are partly stale; the detailed updates above are newer. Next tasks remain the three reviews and implementation steps listed here.

## Style review (2026-11-07)

- Reviewed sampled contact sheets from the existing Roblox, Arcade and Editorial comparison exports, Ricks Clips twin, Vox test, Cartoon History M3 reel, and the supplied Documentary Depth preview. This is a still-frame review, not a full motion/audio or in-app workflow test; the Documentary preview is supplied reference material, not proof of an original production.
- Findings: Roblox and Arcade comparison samples show the supplied visual vocabulary but do not prove arbitrary-script production. Editorial has coherent typography and layouts, but the comparison lacks original narration/alignment and the alternate script has only frame previews. Ricks has recognizable cartoon staging but simple sets and needs app planning/preview integration. Vox has readable paper graphics but limited asset variety and needs app planning/preview integration. History has readable characters and environments but wide framing leaves figures small; M4 and app integration are pending. Documentary needs a script-driven director and original sourced assets; a supplied example alone does not establish end-to-end readiness.
- In progress: `skills/cartoon-history/PLAN.md` M4 remains the next implementation after M3 review; Editorial needs a full alternate-script export; Roblox and Arcade need new-script end-to-end validation. No renderer, project data, tests, or package changed during this review.

## Cartoon History director foundation (2026-11-07)

- Added `electron/history-director.cjs`: converts explicitly timed, authored clauses to shots and reports unsupported set, action and camera values; rejects invalid or overlapping timing. Focused tests in `electron/history-director.test.cjs` pass (2 tests). It does not interpret scripts, render, or integrate with the app.
- In progress: extend `electron/history-director.cjs` to accept aligned narration and produce the M4 clause/camera plan, then connect history preview/export and verify an original complete film. Other missing styles still need their own app planning and preview routes, complete renders and reference comparisons. No styles were added to the picker or declared ready, and no package was shipped.
- Next three tasks: finish and test the history director; connect history to preview/export; integrate the face-kit and Vox authored plans into the app without inventing unsupported story actions. Full suite and typecheck are required before shipping.

## Face-kit and Vox editor preview foundation (2026-11-07)

- `src/ScenePreview.tsx` now routes existing authored face-kit and Vox scene plans to the same seekable renderers used by export, with renderer cleanup on unmount. This is a source-level integration; it has not been visually inspected in the running app. Existing exports continue to use their existing playback route.
- `npm.cmd run build` and `npm.cmd run typecheck` passed; `npm.cmd test` passed 51 tests with 1 skipped. The app was not packaged. No project data changed.
- In progress: validate the preview with real authored scenes in an isolated app session, then build and test script-to-scene planning before exposing the styles in the picker. Cartoon History still needs its rendering and app routes; Documentary Depth still requires a film folder. No style is proven reference-quality by this change.
- Next three tasks: visually inspect both new preview routes; implement and test a bounded in-app planner for face-kit and Vox; connect Cartoon History planning, preview and export. Then run full new-script exports and compare with references before shipping.

## Vox local planner prototype (2026-11-07)

- Added `electron/vox-director.cjs` and tests. It groups timed narration into clips, uses supplied words for timed headlines and selects a small set of named cutouts only when mentioned. Hooked the testing style into `electron/style-scenes.cjs` and the source picker, with preview from the preceding update. This is a limited typography-first prototype, not reference-quality or a finished app workflow.
- Rendered and inspected three frames and exported a seven-second silent local sample at `.runtime-test/vox-director-frames/video.mp4`. This does not test real voice alignment, app UI or a full story. The export exposed accumulating stdin error listeners; `electron/render.cjs` now removes the paired listener after each drain, but the fix needs an export retest.
- `npm.cmd run build` passed; `npm.cmd test` passed 54 tests, 1 skipped. Typecheck ran as part of build; rerun explicit typecheck before shipping. Installed app was not changed or packaged; existing project data preserved.
- In progress: validate Vox in the actual app with voice and export, improve coverage, and compare its complete output to the supplied style. Face-kit needs an in-app director; Cartoon History needs director completion, preview and export; Documentary Depth needs an in-app script director. Roblox, Arcade and Editorial need complete new-script validation. No claim of perfection is supported.
- Next three tasks: retest export listener cleanup and Vox in-app end-to-end; implement face-kit planning and complete its app workflow; finish Cartoon History director/render integration, then continue Documentary Depth and reference comparisons.

## Google/YouTube OAuth preparation (2026-11-07)

- Owner wants end users to connect their own YouTube channels and upload from Creatorize. Existing `electron/youtube.cjs` includes browser OAuth with PKCE, loopback callback and resumable upload; `electron/main.cjs` stores credentials/tokens via safeStorage. Current configuration requires a desktop client ID/secret in Settings; it is not yet a verified, bundled one-click product experience or tested here with a real channel.
- Owner needs a Google Cloud project, enabled YouTube Data API v3 and Desktop OAuth client, plus a test user. Public rollout may require Google's OAuth verification. Existing requested scopes also include YouTube read and analytics; review minimum scopes and UI needs before release. Do not request passwords or tokens in chat.
- In progress: await owner-provided project/client setup, implement and test connection/upload and channel-selection behavior, then continue the seven-style integrations and visual checks above. No OAuth settings, tokens, channel data or app code changed in this review.
- Next three tasks: configure a test OAuth client; exercise connect and private upload only with explicit user authorization; complete the missing animation-style workflows and reference reviews.

## OAuth configuration and app repair start (2026-11-07)

- Saved the owner-supplied YouTube desktop client ID and Windows-encrypted client secret in the installed app's settings database; temporary credential input was deleted. No tokens, sign-in, upload or channel authorization were performed. Google Cloud API, test user and consent settings remain unverified.
- `electron/main.cjs` now skips unavailable automatic verify/pack stages in local-style routines and logs those omissions; this change has not been exercised in an end-to-end routine. Replaced the external image-service thumbnail stage with FFmpeg extraction from an exported project video; `src/App.tsx` provides a frame-saving page. A frame extracted from the local Vox test video was visually inspected. The real app workflow has not been exercised.
- `npm.cmd run build`, `npm.cmd run typecheck` and `npm.cmd test` passed (54 passed, 1 skipped). Source changes were not packaged or installed; installed app still has the old thumbnail and routine implementation. No commits were made because the working tree contains broad pre-existing changes.
- In progress: test thumbnail extraction and routine execution through the app, implement remaining missing animation styles and end-to-end tests, review other controls and resolve their actual functionality. Next three tasks: isolated app workflow verification; finish missing style planners and preview/export routes; audit and repair remaining UI sections and reference quality. Preserve existing projects and outputs.

## Isolated app workflow test (2026-11-07)

- Owner explicitly asked to fix rather than disable unfinished controls. Removed the earlier routine-stage skipping: local-style Verify now renders sample frames and checks for unusually dark output; Pack prepares the supplied project title and script. This is a limited technical check, not an automated judgment of visual quality. Local-style Fix remains unavailable and must be implemented; the prior thumbnail redesign also removed the reference/prompt controls, which must be restored as functional local features in line with the owner request and no generative services rule.
- Started the actual Electron app with an isolated userData directory under `.runtime-test/ui-smoke-profile`. Clicked Thumbnails, selected a disposable project, clicked Save current frame, and confirmed and visually inspected its image. Fixed portrait preview height and JPEG MIME handling afterward. Started a separate Vox routine from its UI: it built scenes, checked frames, exported a two-second MP4 and made a package, reaching complete 8/8. Inputs were synthetic audio and prewritten timing, not genuine speech alignment; inspected a generated frame. User projects were not modified.
- Read-only settings check confirms the installed app has a client ID and encrypted secret but no YouTube token. Channel authorization, OAuth sign-in and upload remain untested. Do not claim OAuth is connected.
- `npm.cmd run build`, `npm.cmd test` (54 pass, 1 skipped), and `npm.cmd run typecheck` passed. Source changes have not been packaged or installed. Next three tasks: restore and implement thumbnail reference/prompt controls locally; implement local Fix and finish the remaining app controls; complete all seven style pipelines and full voice-to-export tests. Then verify OAuth with the owner's interactive sign-in and package when ready. No commit made.

## Thumbnail reference and generation repair (2026-11-07)

- Restored Reference and Generate thumbnail controls in `src/ThumbnailPanel.tsx`. Reference selects a local PNG/JPEG/WebP (up to 12 MB); alternatively use the editor's current exported-video frame. Optional text is composited locally on a 1280x720 PNG, saved as a new project file via validated IPC in `electron/main.cjs` / `electron/preload.cjs`. No generative service is used. Reference selection is temporary; the resulting thumbnail is persisted.
- Tested in an isolated running Electron app: activated the reference button, supplied a test image through the file input, entered text, generated and inspected the preview; also generated and saved a new thumbnail from the video-frame path. The native OS file-picker dialog itself was not manually operated. `npm.cmd run build`, `npm.cmd test` (54 passed, 1 skipped) and `npm.cmd run typecheck` passed.
- Packaged and installed with `package-app.ps1`; confirmed installed preload includes thumbnail IPC. Existing projects and outputs were preserved. Installed app UI was not manually inspected after packaging. The package also contains the prior workspace's experimental Vox and routine changes; those are not claims that all styles are complete.
- In progress: finish and validate all seven animation style workflows, restore/repair other unfinished app controls including local Fix, and confirm YouTube OAuth with the owner's interactive sign-in. Next three tasks: continue style integration; exercise real voice-to-export workflows; audit remaining UI controls and channel connection. No commit made due to the broad pre-existing working-tree changes.

## Provider preference (2026-11-07)

- At the owner's request, changed the installed app's saved `ai_provider` setting from Claude to Codex and read it back as `codex`. No project, OAuth or animation data changed. Creatorize was not running at the time; it will read the setting when opened.
- Remaining work: complete and validate all seven style workflows, repair other unfinished controls, and verify YouTube sign-in interactively. Next: support the owner's chosen animation test, review its output, and continue the remaining integrations. No commit was made for this settings-only change.

## Optional Codex script writing (2026-11-07)

- At the owner's request, restored script drafting for current styles: `electron/main.cjs` calls the selected assistant, saves the resulting narration and broadcasts it; `src/App.tsx` enables Write with Codex and the new-project assistant option. The script prompt requests only spoken narration, distinguishes fiction from factual topics, and does not claim research. Local scene rendering remains independent of the assistant.
- Tested by clicking Write with Codex in a disposable Vox project in the isolated running app using the real configured Codex: the job completed, saved a 495-character fictional script and showed it in the editor. `npm.cmd run build`, `npm.cmd test` (54 pass, 1 skipped) and `npm.cmd run typecheck` passed. Existing user projects were not changed.
- Installation pending: the real Creatorize app is still open, and `package-app.ps1` forcibly closes it. Asked owner to save work and close Creatorize before packaging; do not force-close an active project. Source changes are not installed yet. Exact next step: once Creatorize is closed, run `.\package-app.ps1` and verify installed files; then owner can use Write with Codex. No commit made due to pre-existing working-tree changes.
- After installation, continue all-style integration, remaining UI controls and interactive YouTube authorization. If an existing project already has voice audio, generated narration must be reviewed and the voice replaced or retimed to match.

## Codex script fix installed (2026-11-07)

- Owner closed Creatorize and authorized proceeding. Ran `package-app.ps1` successfully and confirmed the installed main process contains the script-writing and draft-event changes. The real Codex isolated-app test and automated checks are recorded immediately above. User can reopen Creatorize and choose Write with Codex; installed UI was not re-tested after packaging.
- Remaining: owner test with their animation, complete the other style pipelines and app controls, then verify YouTube sign-in. No commit made.

## Research-driven automatic mode prototype (2026-11-07)

- Owner requested a Create Project automatic mode that studies comparable YouTube content and makes an original animation. Added recent YouTube search (90 days), transparent views-per-day ranking and source records in `electron/auto-research.cjs` / `electron/youtube.cjs`; exact duplicate titles are rejected, but originality and quality still require human review. `electron/main.cjs` persists research and starts a routine: assistant chooses concept and narration, Windows TTS creates voice, local Whisper aligns words, existing style builds and exports. Nothing is uploaded automatically. `src/App.tsx` exposes Automatic mode and `src/RoutinePanel.tsx` exposes saved research.
- Tested UI in an isolated running app: without YouTube connection, it failed clearly with the connect-account instruction. A separate isolated end-to-end test mocked YouTube results and assistant responses; it completed all stages including real Windows TTS, Whisper alignment and video export. Inspected a Vox frame. Live YouTube search and real assistant research have not been tested end-to-end because the owner's channel is not authorized. Results are a search sample; views/day do not prove virality. The four current script-built styles are supported as prototypes; Documentary Depth still requires a prepared film folder, and the three missing styles remain unintegrated. Local style quality and coverage are not proven.
- `npm.cmd run build`, `npm.cmd test` (56 pass, 1 skipped) and `npm.cmd run typecheck` passed. Update is not installed: Creatorize remains open and the installer forcibly closes it. Asked owner to save and close before packaging. Next: when closed run `.\package-app.ps1`; have owner connect YouTube; perform a real research-to-export test and continue missing styles. No commit made due to existing broad worktree changes.

- Additionally inspected the Automatic mode form in the isolated app (`.runtime-test/auto-form-ui.png`); the mode control and connection requirements are visible. The installed Creatorize process remained open after the close request, so no packaging was attempted.

## Automatic mode installed; Roblox research seed (2026-11-07)

- Owner asked to proceed and named Offline Hearts for Roblox research. Roblox auto mode now samples the most recent public videos from `@Offline_Hearts` plus broader YouTube search, keeps up to six per group, de-duplicates, and ranks by estimated views/day; the source channel and selected video records are saved. Exact matching titles are rejected; this cannot guarantee originality. Channel identity was cross-checked against the owner's supplied reference material and public search.
- `npm.cmd run build`, `npm.cmd test` (57 pass, 1 skipped), and `npm.cmd run typecheck` passed. `package-app.ps1` completed and installed files include the research module and channel seed. Prior simulated end-to-end test covered Vox, not the newly added live Roblox channel search. Owner's YouTube account still has no OAuth token; real live research and channel connection remain untested. No auto-upload occurs.
- Next: owner connects YouTube in Settings; run a real research-to-export test with Roblox and inspect its quality; finish missing styles and remaining controls. No commit was made due to pre-existing worktree changes.
# Current status — Creatorize research and 3D Documentary UI entry point, 2026-11-16

- Reviewed the supplied y1–y15 screenshots, Creatorize public workflow, and current source. Full findings, feature truth table, causes of weak output, staged implementation sequence and acceptance criteria: `docs/CREATORIZE-GAP-ANALYSIS.md`.
- Added `3D Documentary` to the style picker. Electron maps it to internal `Documentary Depth` and stores new projects as wide 16:9. This exposes the native local builder; it does not improve its illustrative imagery or add source resolution/review-fix. Build dialog still contains stale copy and should be corrected before owner-facing packaging.
- `npm.cmd run build` passed and `package-app.ps1` installed the updated app at `%LOCALAPPDATA%\Programs\Creatorize`. No tests or interactive visual walkthrough were run. Vite still reports the existing ScenePreview chunk above 500 KB.
- Next three tasks: (1) correct the documentary create/build UI copy and make the wide-format selection explicit, (2) implement the first versioned documentary direction/evidence schema, (3) resolve/cache cited assets and connect one-shot review/fix/undo.

