# Handoff

## Completed

- Audited the app and recorded the agreed local animation-engine direction in `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`.
- Removed old reference studies, style guides, project-specific agent instructions and downloaded furniture at the owner's request. Preserved the UI.
- Set up shared agent instructions, this handoff, a tool-neutral skills registry and standard development commands.
- At the owner's subsequent request, cleared all ten app project records and twelve project folders, and disabled sample-project creation in source and the installed app. Verified both the database and project folder are empty and both startup files pass `node --check`.
- Prepared twelve separate reference and skills folders, indexed in `docs/STYLES.md`. These contain placeholders, not new skills or analyses.
- Removed the twelve legacy styles from the picker and Styles page. Both show empty states; new project creation requires an available style. Removed the Home page's sample project card when no projects exist.
- Packaged the updated installed application with `package-app.ps1`. Inspected screenshots of the Styles page, project dialog and open picker from the source app; the empty state and disabled Create button appeared as intended.
- Added `scripts/reference_analysis.py` (FFmpeg, OpenCV and PySceneDetect), a developer command, and a synthetic-video test. Analyzed the supplied three-panel preview and inspected contact sheets. See `docs/THREE-STYLE-STUDY.md` for coverage, caveats and findings.
- Registered three adapted tool-neutral research skills and preserved the supplied Markdown source notes under `references/supplied-notes/`. The 30-second preview is `references/three-styles-preview.mp4` locally and ignored by Git; its original source path and hash are in the study.
- Began implementation: `electron/story-model.cjs` validates a versioned authored story with stable character/prop IDs and timed actions; its three tests pass. `src/intelligence/graphics.ts` adds an experimental seekable canvas renderer shared by preview and export for arcade/editorial specimens. `electron/local-roblox-specimen.cjs` and `electron/local-graphics-specimen.cjs` produce original test scenes.

## In progress

- The three styles have an **early testing** app path: `electron/local-style-planner.cjs` builds timed scenes locally from a supplied script and voiceover; `src/StylePicker.tsx` exposes them with testing descriptions. Roblox uses one generic character and room and does not act out story-specific events. Arcade has a very small keyword-driven icon set. Editorial has generic cards, no photo sourcing. These are functional prototypes, not reference-quality styles or a general story-understanding director.
- `src/flat/roblox-rig.ts` now exposes hand anchors and `src/flat/engine.ts` supports timed prop attachments. An original test holds a key over several shots; inspected frames show the prop at the hand after widening framing. A sample export was rendered and inspected at two frames per second, not watched continuously. Pickup currently interpolates the prop without a reaching arm, and release snaps to the original prop position; it is not a convincing physical interaction. The compiler rejects detach until placement exists. Test outputs are in ignored `.runtime-test/local-roblox/`.
- `electron/roblox-local-director.cjs` compiles **explicitly authored** versioned beats and word timing locally using the existing renderer adapter; it is not a prose-understanding planner. It rejects unsupported actions and unsynchronized beat times. The testing path generates simple generic beats; it does not infer a cast, props or physical actions from the script.
- Arcade and editorial now use the shared graphics renderer to output timed text scenes, but its art library and composition remain basic. More work is needed to reach the supplied references. Test outputs are in ignored `.runtime-test/three-style-app-test/`.
- `scripts/reference_analysis.py` has no desktop UI yet; connect it to a click-based workflow with a reproducible Python environment before expecting the owner to use it directly. Current results cover cuts, image motion, luma and saturation, not pose, expression or camera tracking.

## Broken or blocked

- Legacy generation pipelines such as `electron/flat3.cjs` read deleted style guides; builds using those paths can fail. Some sets reference deleted models. The new local director and four intelligence systems are not yet implemented.
- A usable Python 3.14.5 exists at `C:\Users\OWNER\AppData\Local\Python\bin\python.exe`; the default WindowsApps aliases failed in this environment. The isolated dependencies are in ignored `.runtime-test/analysis-venv`, so they must be recreated if removed or on another machine. FFmpeg/ffprobe are present.
- Existing workspace has numerous unrelated untracked files; preserve them. Old files may remain in Git history or ignored build/output folders even though the requested working-tree references were removed.
- Legacy generation paths remain incomplete as described above. The three new styles must always be described as testing until the missing visual capabilities are implemented.
- Validation on 2026-11-06: `npm run typecheck` passed. `npm test` ran 73 tests: 67 passed, 5 failed and 1 skipped. Four failures read deleted style guides; one checks for a deleted furniture model. Do not restore those files to make the legacy tests pass.
- The empty-style change passed `npm run typecheck` and `npm run build`; `npm test` still fails on the same deleted legacy files. New projects cannot be created until a new style is added.
- `scripts/test_reference_analysis.py` passed on a synthetic two-shot video. Its measurements require human interpretation; the analyzer has not been validated against a broad set of real references.
- `npm run build` and three new `story-model` tests passed. `npm test` still fails the same five legacy tests caused by intentionally deleted guides/models. No installed app update was made for the experimental renderer.
- On this turn, `npm run typecheck` and nine focused story/attachment/director tests passed; full `npm test` still fails on the same five legacy files. Re-run after further changes. No installed app update was made.
- On the three-style integration turn, `npm run build` and 13 focused tests passed; full `npm test` still has the same five legacy failures. Isolated Electron app test created, cleaned, timed, built and exported one short video for each style using Windows test speech and local Whisper. Exports were 10 fps for speed. `ggml-base.en.bin` was copied from the owner's Downloads into ignored `tools/whisper/` and verified in the installed app; it is needed for a fresh install and is not in Git. The installed app was updated with `package-app.ps1`.

## Next three tasks

1. Improve Roblox character, staging and action planning, including plausible reaching/pickup and persistent placement. Inspect a continuous motion export and verify complete original stories.
2. Replace the small hard-coded icon set and generic editorial document in `src/intelligence/graphics.ts` with composable story-specific visuals, asset support, timing and complete original examples.
3. Integrate reference analysis into a click-based workflow, address retired legacy test dependencies without restoring deleted material, and measure performance on the owner's hardware.
