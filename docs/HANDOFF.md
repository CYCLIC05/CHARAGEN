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

## In progress

- The supplied three styles need original implementations and visually inspected samples before they can be added to the picker. The available video is a combined 30-second preview; source notes describe other videos that were not supplied as video files.
- `scripts/reference_analysis.py` has no desktop UI yet; connect it to a click-based workflow with a reproducible Python environment before expecting the owner to use it directly. Current results cover cuts, image motion, luma and saturation, not pose, expression or camera tracking.

## Broken or blocked

- Legacy generation pipelines such as `electron/flat3.cjs` read deleted style guides; builds using those paths can fail. Some sets reference deleted models. The new local director and four intelligence systems are not yet implemented.
- A usable Python 3.14.5 exists at `C:\Users\OWNER\AppData\Local\Python\bin\python.exe`; the default WindowsApps aliases failed in this environment. The isolated dependencies are in ignored `.runtime-test/analysis-venv`, so they must be recreated if removed or on another machine. FFmpeg/ffprobe are present.
- Existing workspace has numerous unrelated untracked files; preserve them. Old files may remain in Git history or ignored build/output folders even though the requested working-tree references were removed.
- The installed application was repackaged for the empty-style change. Legacy generation paths remain incomplete as described above.
- Validation on 2026-11-06: `npm run typecheck` passed. `npm test` ran 73 tests: 67 passed, 5 failed and 1 skipped. Four failures read deleted style guides; one checks for a deleted furniture model. Do not restore those files to make the legacy tests pass.
- The empty-style change passed `npm run typecheck` and `npm run build`; `npm test` still fails on the same deleted legacy files. New projects cannot be created until a new style is added.
- `scripts/test_reference_analysis.py` passed on a synthetic two-shot video. Its measurements require human interpretation; the analyzer has not been validated against a broad set of real references.

## Next three tasks

1. Integrate reference analysis into a click-based desktop workflow and make environment setup reproducible without a terminal; keep the work local.
2. Start the versioned scene format and character/motion system; build one original Roblox-style specimen and inspect frames and motion before enabling the style.
3. Develop original arcade and editorial specimens, extending shared timeline, compositing and asset systems; add each only after visual validation.
