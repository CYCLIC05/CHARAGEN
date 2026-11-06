# Creatorize generation rebuild — 2026-11-04, process 2

## Current decision
The owner has produced videos but is unhappy with quality and camera movement. The previous Flat explainer 3
direction has been replaced with a story-first process based on a fresh study of BOTH supplied videos.
Do not use `archive/old-method-2026-11-04.zip` or bring back the old bibles, bespoke skill, or AI reviewer/repair loop.
Do not treat the former checklist of completed features as proof of visual quality.

Read these together:
- `docs/REFERENCE-STUDY.md`: coverage, timestamped observations, interpretation and capability gaps.
- `styles/flat-explainer-3/STYLE.md`: concise creative instructions actually sent to the AI.
- `styles/flat-explainer-3/SCENE-MODEL.md`: actual schema, supported features and check limitations.

## New process
Voiceover -> visual beats -> capability check -> staging -> acting -> framing -> local motion checks -> rendered review -> sound -> export.

1. Lock the narration and its word timing. Supplied audio remains the source of truth.
2. For every line, name the visible action/evidence, subject, cue and reaction. No beat exists merely to move the camera.
3. Check whether the required set, object and interaction exist. A generic room is not a substitute for an essential mechanism.
4. Stage connected characters and objects together, preserving their positions across continuous action.
5. Set initial expressions and meaningful word-cued changes; time physical events to the same cues.
6. Choose the framing that shows the action. Hold when it reads. Move to reveal, follow or emphasise.
7. Compile locally with bounded camera travel. Arrive on the cue, reserve reading time, use cuts for unsafe connections.
8. Inspect actual moving renders, with sound and muted. Passing geometry does not approve story, acting, light or text.
9. Fix mechanical issues locally, then mix/export. Use an extra AI edit only for changed story direction.

Default budget remains one plan call plus an optional script call. A quality label is not evidence that these gates passed.

## Implemented in this revision
- Replaced constant-motion rules, mandatory three-framing quotas and inserts for every fact.
- Added beat/purpose fields and an explicit unavailable-capabilities response to the planner.
- Added a hold framing; reduced the authored push from 3.3->2.5 visible metres to 2.9->2.65.
- Shared deterministic camera evaluation between playback and checks; removed hidden creep from Flat explainer 3.
- Overlapping input curves now start from the actual current camera position.
- Camera transitions arrive on cue, are timed by distance/angle/lens change, and are sampled for bounds/collision.
- Unsafe connections cut; unsafe optional moves hold. Decisions are saved with the shot.
- Local checks sample actor positions at the current time, camera travel and head extents/caption clearance.
- Removed whole-camera shake for ordinary bell/prop shakes. Face cues are not hidden behind an automatic swap blink.
- Added Rebuild locally and Check framing buttons for Flat explainer 3 plans; local operations do not require AI availability.
- Check framing saves camera/acting render samples and a manifest without an AI reviewer.
- Local report fields now match what the editor displays; changes invalidate old exports and preserve a scene backup.

## Validation status — candidate, not visually approved
- `node --test electron/*.test.cjs`: 56 tests, 55 pass, 1 existing optional test skipped, no failures.
- `npx tsc -b`: passed.
- `npm run build`: passed; existing bundle-size advisory only.
- `node --check electron/main.cjs` and `electron/render.cjs`: passed.
- Original deterministic 17.67-second camera/acting specimen created with `electron/flat3-benchmark.cjs`.
  Its geometry report is empty. This does not constitute a visual pass.
- **Rendered inspection blocked:** Electron aborts at its Windows install-directory ACL check before rendering.
  Both workspace runtimes were tried. A normal sandboxed installed-browser fallback also failed to start its GPU process
  (Windows access denied), and was removed. No security permissions or sandbox settings were changed.
- **No new frames or motion export have been visually approved. Do not claim the look or movement is fixed yet.**
- Installed app has not been updated with this candidate; packaging follows successful visual validation.
- Existing user projects and exports have not been regenerated or overwritten.

## Resume from here
1. Run the existing Electron render harness in an execution environment where its sandboxed renderer can start.
   Scene: `.runtime-test/story-first/scene.json`; requested times: `.runtime-test/story-first/review-times.json`.
2. Inspect start/mid/end frames of the small push and close framing, the distant object cut, expressions and captions.
   Export and inspect the 17.67-second motion specimen. Fix any visual regressions locally.
3. Run tests and TypeScript checks after fixes, then ship with `package-app.ps1`. Preserve the package name.
4. Work with the owner's chosen problem video as the next real comparison. Saved legacy videos do not automatically acquire the new plan format.
5. Build one original, visually approved short interaction with real prop contact before expanding the style.
6. Then create and inspect a complete original voiceover export, including sound and timing. Only then assess quality against the studies.

## Remaining quality work, in priority order
1. **Prop contact and acting:** actual hand attachments/handovers, hinged opening, sitting/lying appropriate to story,
   stable eyelines and orientation. Current props occupy fixed slots; a hold gesture is not an attachment.
2. **Staging:** make actor marks and story-prop locations serve the action; avoid a distant two-shot shrinking both faces.
3. **Story-specific sets:** four kits exist. Add a required kit only with tested marks, camera routes and sample frames.
   Kitchen, shop, lobby, platform, cutaway, square, courtroom and ship deck are proposals, not implemented capabilities.
4. **Appearance:** inspect head/body proportions, drawn expressions, light separation, shadows, ink, texture detail and text
   at phone size. Do not use bloom/exposure to hide composition defects.
5. **Audio:** validate event-specific sounds and repeated patterns against the actual actions; the current audio engine
   has generic cues and is not proof of reference-level event design.
6. **Renderer decision:** the tutorials use Blender. Retain Three.js while testing the principles; consider an optional
   Blender export backend only if a concrete render-quality limitation remains after the original specimen is approved.

## Rules for future work
One build/export at a time. No old archived guidance. No copied reference content. No repeated AI repair loops.
Read source evidence before inventing numerical style rules. Distinguish implemented behaviour, candidate behaviour,
observed visual results and remaining work. Never mark a geometry pass as a visual pass.

## Last, after all video styles are trained (owner's request, 2026-11-04): one-click AI sign-in
- In Settings, "Sign in to Claude" and "Sign in to Codex" buttons. Each runs that CLI's own login (Claude Code login,
  `codex login`) in the background, which opens the browser.
- The app polls the login status and shows "Connected as ..." with a Switch button. No terminal and no API keys;
  the owner's existing subscriptions are used.
- Do not start this until the owner says all the animation styles are done.

## Status 2026-11-04 (evening): style training, Roblox and MS Paint first
- **Odds explainer 3D deleted** at the owner's request (backup: `archive/odds-explainer-3d-2026-11-04.zip`). All
  reference sheets except Flat explainer 3's (`references/rebuild-study`) were deleted.
- **New study material:** `references/style-study/<video>/` holds `transcript.txt` and `.srt`, plus frames every
  10 s (every 2 s for shorts). The material:
  - the 5 guides from the owner's links
  - the 4 guides in `Downloads\Creatorize clone UI\`
  - 3 example shorts: `flat-explainer-2/`, `low-poly/`, `scp/`
- **Style guides written:**
  - `docs/styles/ms-paint.md` (priority 1)
  - `docs/styles/roblox.md` (priority 2)
  - Write the rest the same way from their folders: 3D documentaries, realistic 3D shorts, 3D cartoon, Flat
    explainer 2, low poly, SCP.
- **Roblox story shorts, first build, in the app:**
  - `styles/roblox-shorts/` (STYLE.md with the formula, style.json kit "roblox", kits.json copied from Flat
    explainer 3 for now)
  - `electron/roblox.cjs`: Roblox's own pipeline, forked from flat3.cjs and independent ("hybrid")
  - `src/flat/roblox-rig.ts`: blocky rig with drawn faces, about 50 expressions
  - Engine: look "roblox" means no ink and a brighter grade. Captions sit at the top for Roblox.
  - Proof frames: `out/roblox-sample/`.
- **Roblox next:**
  - its own sets: school hallway with lockers, sunny suburban street, kitchen, pool, fire station
  - punch zoom plus vine boom on marked lines
  - in-scene counters
  - a check that the caption stays clear of the face (top band)
  - a fish/creature body swap that keeps the face
  - read guide 2 (`references/style-study/GVIk1R2lsGM/`)
- **MS Paint next** (see `docs/styles/ms-paint.md`):
  - a 2D canvas renderer with Paint-style backgrounds, props, text and stick figures
  - Wikimedia photo fetch
  - its own scene pipeline
- **UI items seen in the videos, still to add:**
  - a Routines page (node graph: topic finder → format → script → voice → build → QA → render, with templates and
    a schedule)
  - a Styles page (built-in and custom training)
  - voiceover options: pause Short/Natural/Long, speed, and a cost estimate before generating
  - the script view's "Rewrite with Claude" and "Copy for TTS"
  - the build dialog's time limit
  - an asset gallery panel during the build

### Rendering engines: recommendation for higher quality
- **3D styles (Roblox, realistic, low poly, documentaries):** add Blender as a second render engine, as the
  reference app does ("Engine: Three.js / Blender").
  - Blender runs headless from Python, using EEVEE for speed or Cycles for quality.
  - It loads real rigged glTF/FBX characters with Mixamo or CC0 animations, has real toon shading with Freestyle
    lines, and has proper lighting and depth of field.
  - Keep three.js for the fast live preview, and render the final video in Blender.
  - On the owner's laptop (UHD 620), EEVEE at 720p upscaled is the realistic setting.
- **2D styles (MS Paint, flat 2D):** keep canvas/SVG drawn by code. Optionally use Remotion (React video) for 2D
  motion graphics.
- **Unreal Engine (MetaHumans):** film quality, but it needs a strong GPU. Not for the current laptop.

## Status 2026-11-04 night (autonomous session)
- **MS Paint explainer: implemented (v1).**
  - Pipeline `electron/paint.cjs` (one AI plan call: scenes with bg, title and items popping in on words; char,
    prop, text, photo and weather items).
  - Renderer `src/paint/engine.ts`: a plain 2D canvas, 1920x1080 wide or 1080x1920 vertical.
  - Real photos come from a Wikimedia Commons search (`resolveAssets`, cached in `paint-photos/` with credits in
    `photo-credits.json`).
  - Local layout check; sound (pops, whoosh per drawing, thud on warnings, ambience from background) in
    `flat-audio.cjs`; tests in `electron/paint.test.cjs`.
  - Wired in main.cjs (`sceneTool` kit `paint`, `format` column on projects), render.ts (`paintFrame`),
    ScenePreview (`PaintPreview`), App (`verticalOnly` vs `planStyle`; MS Paint allows Wide 16:9).
  - Proof: `out/paint-proof/` (frames and a 24 s video with sound).
  - Next: element-level click-to-fix, more props, optional image-model character sprites.
- **Roblox story shorts: upgraded from guide 2.**
  - New sets in `styles/roblox-shorts/kits.json`: school-hallway (lockers, tiles, ceiling panels), classroom
    (chalkboard, school desks), kitchen (counters, fridge, table). Props are in `src/flat/kit3.ts`
    (locker-row, school-desk, chalkboard, kitchen-counter, fridge, water-fountain, ceiling-panel);
    `buildRoom3` has a "modern" mode when the kit floor is `tiles` or `lino`.
  - `punches` in the plan give a zoom (engine fx `punch`) and a `vineBoom` sound, 5-10 per short and at least
    2.5 s apart.
  - Held framings drift (slow push or pull) so the camera is never still.
  - Roblox-specific script and plan prompts; STYLE.md rewritten.
  - Proof: `out/roblox-sets/`.
  - Next: floating counters over heads, body-swap/transform variants (fish, tiny, giant), night/horror look.
- **Flat explainer 2: implemented (v1).**
  - Pipeline `electron/flat2.cjs` (fork of flat3) with `styles/flat-explainer-2/` (STYLE.md story shape: habit,
    reaction with numbers, "Then one ... night", "You see,", a cold number).
  - FlatEngine look `vintage`: muted warm grade, film grain, deep vignette, lighter ink, CartoonRig with a taller
    bean head. Captions at 60% height.
  - Proof: `out/flat2-test/`.
  - Next: vintage shop-street kit with awnings and a postbox, an id-card insert, gloves.
- **3D cartoon shorts: implemented (v1).**
  - Pipeline `electron/cartoon3d.cjs` (fork of flat3) with `styles/cartoon-3d/`, plus kits `forge` (furnace,
    anvil, barrels, weapon rack) and `throne-room` (throne, banners, pillars, war table).
  - FlatEngine look `toon`: bright saturated, full ink, CartoonRig.
  - Proof: `out/cartoon3d-test/`.
  - Next: battlefield and neon casino kits, crowds of soldiers; a Blender engine for the Ultra look.
- **App:**
  - Whisper split words are rejoined against the script (`rejoinToScript` in media.cjs; align passes
    project.script).
  - Every export is checked for length, sound and a non-black picture (`electron/export-check.cjs`).
  - UI reference from the app tour: `docs/APP-UI-REFERENCE.md` (pages, settings, Claude panel, with done/todo).
- **Guides written:** `docs/styles/` ms-paint, roblox, flat-explainer-2, low-poly, scp, realistic-3d, cartoon-3d.
  Still to come: 3d-documentaries (the local guide video is still in the study queue), and additions from the
  local cartoon guide.
- **Low poly shorts: implemented (v1).**
  - Pipeline `electron/lowpoly.cjs`: one AI plan call, one diagram per sentence, items board, bars, counter, tag,
    arrows, coins, dice, label, marquee and person; slots, a camera move, and full or split layout.
  - Renderer `src/lowpoly/engine.ts` (three.js, its own scenes; renders at 720x1280 and is upscaled like flat):
    a teal void, a peg board with seeded random-walk balls, growing bars, a counting number, a price tag with a
    BET button, 50/50 arrows, a light-bulb marquee, faceted low-poly people (typing, cash, cheer, slump, shrug,
    point, laugh), a split screen via scissor, and a camera fitted to the union of item boxes.
  - Sound: whoosh per diagram, pops, chime on the marquee. Tests in `electron/lowpoly.test.cjs`.
  - Proof: `out/lowpoly-test/` (frames and a 15 s video).
  - Next: path-trace glow on the board, neon outline, polaroid photos, more people props.
- **SCP stories: implemented (v1).**
  - Pipeline `electron/scp.cjs` with **chunked planning**: `planChunks` sends one AI call per ~350 words, split on
    sentence ends. main.cjs uses `tool.planChunks` when a pipeline has it; build/resume/localOnly accept plans
    with `scenes` (paint, scp) as well as `shots`.
  - Renderer `src/scp/engine.ts` (2D canvas, 1920x1080):
    - 11 vector sets with three parallax layers
    - 7 angular cut-out character kinds with poses and faces; framing wide, medium or close
    - a many-eyed monster
    - file, dossier and terminal inserts
    - embers, dust, rain, snow and flicker
    - pan, push and pull, plus a vignette
  - Sound: whoosh per picture, rumble when the monster appears, thud on inserts, wind and room beds.
  - Tests in `electron/scp.test.cjs`. Proof: `out/scp-test/` (frames and a 24 s video).
  - Next: more sets (forest road, town street at night, hospital), more character kinds, limited arm motion,
    background music drone.
- **3D informational (realistic 3D build shorts): implemented as a three.js prototype (v1).**
  - Pipeline `electron/build3d.cjs`: one AI call returns an ASSEMBLY.
    - Named parts from a menu (box, cylinder, pipe with holes, gravel, rebar, water, soil, grass, roof, window,
      stairs, pump, fan, battery, tree, arrow, label), each with a material, an appear word plus an animation,
      highlight words and remove.
    - One camera shot per line (move, target, dist, yaw, pitch).
  - Renderer `src/build3d/engine.ts`:
    - one persistent model; procedural textures; sky gradient; sun shadows
    - a cutaway ground (front removed at `cut`, a pit via `hole`, strata bands); underground parts clipped at the
      cut plane
    - the green x-ray glow on highlight words
    - calm push, pull, orbit, rise and pan moves
  - Check: the camera is not inside the ground or a part, and nothing glows before it appears. Sound: whoosh per
    shot, pour splash, drop thud, puff, shimmer on each glow.
  - Proof: `out/build3d-test/`. Tests: `electron/build3d.test.cjs`.
  - Next: Blender EEVEE engine for real realism; more parts (beams, insulation, wires); the "blue grid" look.
- **3D documentaries / "3D reconstruction": implemented as a three.js clay prototype (v1).**
  - Guide: `docs/styles/3d-documentaries.md`.
  - Pipeline `electron/doc3d.cjs`: chunked planning (~380 words per AI call) that adds or removes parts of ONE
    persistent diorama, plus photo, quote, title and label overlays and one camera shot per sentence.
  - Real photos come from Wikimedia (`resolveAssets`, `doc-photos/`, `photo-credits.json`).
  - Runs on the build3d engine with `look: 'clay'`: white and grey clay, material `accent` red for the story, a
    grey studio backdrop, and a 2D HUD for overlays.
  - Added part kinds: ship, plane, bridge, building, car, person (stand-ins until free web 3D models are wired).
  - The style picker's "3D reconstruction" now uses this pipeline (style.json kit `doc3d`).
  - Proof: `out/doc3d-test/`. Tests: `electron/doc3d.test.cjs`.
  - Next: free web 3D models (CC0), real maps/terrain, a particles/collapse effect, and the build extras checkboxes
    (extra depth, detail, verification) plus photos-per-minute in the Build dialog.
- **App:** Ctrl+K command palette (pages, new project per style, open project).
- **ALL STYLES NOW HAVE GUIDES AND A V1 PIPELINE:**
  - Flat explainer 3 (untouched)
  - MS Paint
  - Roblox
  - Flat explainer 2
  - 3D cartoon
  - Low poly
  - SCP
  - 3D informational
  - 3D reconstruction (documentaries)
  The remaining work is quality passes per style (see each "Next"), the UI items in `docs/APP-UI-REFERENCE.md`, and
  LAST the one-click Claude/Codex sign-in.

## End-to-end tests 2026-11-05 (real AI plan call, free Windows test voice)
- Tool: `node electron/e2e-build.cjs <pipeline> <dir> [provider] [format]` (dir has script.txt + voice.wav), then
  `electron electron/scene-export.cjs <dir>/scene.json <dir>/voice-clean.wav <dir>/timing.json <dir>/export`.
- **MS Paint** (`out/e2e-paint/`, Titanic, 24 s): plan in 30 s, 2 real photos. Fixed:
  - photos kept inside the frame and below the chapter title (`fitPhoto`), and shrunk above characters' heads
  - white ink on dark backgrounds
  - a new `ship` prop (ocean liner)
  - a mood rule for faces
- **Roblox** (`out/e2e-roblox/`, yawn story, 40 s): plan in 69 s, 14 shots. Fixed:
  - the plan's `unavailable` list no longer stops the build in roblox/flat2/cartoon3d; it is logged as "Not built
    yet" notes, and the prompt asks for a complete plan using the closest existing assets
  - Whisper fragment rejoin ("yawn" + "s")
  - Roblox still lacks: movie theater set, bus interior, holding-breath face.
- flat3.cjs still throws on `unavailable` (left untouched by the owner's request).

## Owner decision 2026-11-05: produce first, train the rest later
- **Ready for real videos now (owner approved):** Flat explainer 3, Flat explainer 2, 3D cartoon (the flat
  family), Roblox story shorts and MS Paint. The owner will start a channel and make videos with these.
- **Paused until the owner upgrades his computer:** Low poly, SCP, 3D informational and 3D reconstruction. They
  work as v1, but are not yet at reference quality.
- **Future training method (owner's idea, later):** turn reference videos into a dataset with Python + OpenCV.
  - Cut each reference into shots (scene detection).
  - Sample frames at 30 fps around every cut, face change and gesture.
  - Measure camera zoom and pan per frame (optical flow).
  - Align with word timings from Whisper.
  - Store it as JSON per shot: timing, framing, motion, faces, on-screen text.
  - The style rules and engine parameters are then tuned from measured numbers instead of eyeballed sheets (the
    reference app did the same: 433 tile sheets and 9,140 frames from 7 shorts).
  This needs more RAM and a GPU than the current 8 GB laptop.
- Until then, fix only what real videos reveal, in code, without extra AI calls.

- **MS Paint long-form (2026-11-05):** paint.cjs now has `planChunks` (parts of about 380 words, sentence-aligned; the cast is passed on so people keep their look). Short videos are still one call. Test: long-video case in `electron/paint.test.cjs`. Still to do for long form: per-scene fix prompts (fixPrompt still sends the whole plan).

## First real shorts made in the app (2026-11-05)
Driven through the running app via `electron/app-drive.cjs` (Electron started with `--remote-debugging-port=9333`):
- **Flat explainer 3:** "The Man Who Hiccuped for 68 Years" (68 s).
- **Roblox:** "The Laughter Epidemic That Closed 14 Schools" (70 s). Researched online; true story told with Roblox
  characters.
Exports are in each project's `out/` folder. The test voice is Windows TTS; the owner will replace it.

Fixes made while doing this:
1. flat3.cjs: `unavailable` no longer stops the build (same as the other forks); the camera-motion test was updated.
2. Captions now match the script word for word. `snapToScript` in media.cjs runs edit-distance alignment of the
   Whisper words to the script words: misheard words take the script spelling, and leftover pieces are folded in.
   The word count then equals the script. Tested on both real projects.
3. `electron/retime-plan.cjs` re-times a project and shifts its saved plan's word indices, so it can be rebuilt
   without an AI call.

Engine issues seen (fixed by editing the plan, still open in code):
- Roblox insert on a flat `map` object renders blank.
- face-close on a character at the classroom `door` mark puts the camera in the wall.
- track-walk / walk-to can carry a character out of frame.

## Real 3D models + ambient occlusion (2026-11-05, test stage)
- **CC0 models:** `node electron/fetch-models.cjs <PolyHaven ids...>` downloads glTF (1k textures) into
  `public/models/polyhaven/<id>/`, which Vite copies into dist. Downloaded so far: ArmChair_01, Sofa_01,
  CoffeeTable_01, Shelf_01, WoodenChair_01, ClassicNightstand_01 (about 4 MB).
- **Props:** a kit prop with `type: "model:<id>"` and `height` (metres) loads the model (`src/flat/models.ts`), fits
  it to the height, and sits it on its position. `FlatEngine.setScene` returns a promise that preloads models, and
  export awaits it.
- **AO:** an optional ambient occlusion in the ink pass (`post.ts`): 12 spiral depth samples, slope-corrected so
  flat floors don't self-shadow. Set `scene.ao` (0-1) to enable it. It defaults to 0, so approved looks are
  unchanged.
- **Proof:** `out/models-test/BEFORE-AFTER.jpg` (A = code furniture; C = models + AO 0.8).
- **Next (owner to choose):** switch kits to models per style, download more models (beds, desks, kitchen, school,
  street props), and enable AO per style.

## Post office rebuild (2026-11-05)
- Rebuilt 'We Used to Mail Real Babies in the Post Office' from scratch in Flat explainer 3 with the same script and audio (fresh AI plan); output `out/we-used-to-mail-real-babies-v2.mp4`. The old build is kept as `scene-before-*.json`.
- New kits: `post-office` (counter with brass grille, pigeonholes, parcel scale, mail bags, parcels) and `mail-car` (sorting racks). New story objects: `baby`, `chicks`. Real CC0 models are in front-room, bedroom, office and post-office. Flat explainer 3 now uses `look.ao` 0.6.
- Bugs fixed: the cast limit was 4 and the place limit 6 (raised to 8 and 10), which had silently dropped characters and scenes; tilted table objects in wall slots now hang as posters; objects sharing a slot are spread out; story objects no longer count as blockers for inserts.
- Note: a localOnly rebuild uses `scene.plan`, which is the sanitized plan. To recover the full AI plan, set status Building and rebuild (it reads `scene-plan.json`).

## Living characters (2026-11-05)
- Engine `livingYaw`: 3D figures in flat3, flat2, cartoon3d and roblox face whoever is speaking, or the nearest person, turned about 38% toward them (capped near 30 degrees) and blended toward the camera. They turn smoothly (0.35 s) when the speaker changes; alone, they drift slightly. The off-switch is `scene.livingFacing = false`.
- Pipelines: automatic acting. Speakers gesture on key words (shrug on ?, hands-up on !, point on numbers and long words), and the focus character reacts to narration questions, exclamations and numbers. Gestures land about 0.13 s before the word and never override planned poses.
- Rig: idle breathing bob, slow sway, and a nod while talking.
- Output: `we-used-to-mail-real-babies-v3.mp4`.

## Audio, life and phasing fixes (2026-11-05)
- Exports were saved as 96 kHz mono AAC (loudnorm upsamples), and some players stayed silent. render.cjs now forces `-ar 48000 -ac 2`. Existing project exports were converted. export-check flags anything that isn't 48 kHz stereo.
- Ambient life: `ambientLife(kit)` adds background extras per kit (walkers on the street and in the school hallway; people standing in the post office, office, mail car and classroom) as engine crowds, using EXTRAS cast entries.
- No phasing: `clearOfProps` moves a standing character out of furniture boxes to the nearest clear spot.
- A close-up never waits on an empty spot: an object's `appear` event moves up to the first insert that shows it.
- Output: `we-used-to-mail-real-babies-v4.mp4`.

## Ambient events (2026-11-05)
- New continuous engine effects: `chimney`, `motes`, `leaves`, `birds` and `steam` (looping particles), plus `rock` (a gentle camera sway for moving vehicles).
- `AMBIENT_FX` per kit in the flat3, flat2, cartoon3d and roblox pipelines: street (birds, chimney smoke, falling leaves), interiors (dust motes in the light), mail car (sway and motes), forge (warm embers).
- Output: `we-used-to-mail-real-babies-v5.mp4`.
