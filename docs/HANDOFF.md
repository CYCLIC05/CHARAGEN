# Handoff

## Completed

- Audited the app and recorded the agreed local animation-engine direction in `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`.
- Removed old reference studies, style guides, project-specific agent instructions and downloaded furniture at the owner's request. Preserved the UI.
- Set up shared agent instructions, this handoff, a tool-neutral skills registry and standard development commands.
- At the owner's subsequent request, cleared all ten app project records and twelve project folders, and disabled sample-project creation in source and the installed app. Verified both the database and project folder are empty and both startup files pass `node --check`.
- Prepared twelve separate reference and skills folders, indexed in `docs/STYLES.md`. These contain placeholders, not new skills or analyses.
- Removed the twelve legacy styles from the picker and Styles page. Both show empty states; new project creation requires an available style. Removed the Home page's sample project card when no projects exist.
- Packaged the updated installed application with `package-app.ps1`. Inspected screenshots of the Styles page, project dialog and open picker from the source app; the empty state and disabled Create button appeared as intended.

## In progress

- The owner will provide new skills and reference videos. Register each approved skill in `docs/SKILLS_REGISTRY.md` and place its instructions under `skills/`.
- The Python reference-analysis tool has not been implemented. Design and build it using OpenCV, FFmpeg, PySceneDetect and custom analysis; provide a usable app workflow rather than requiring the owner to use a terminal.

## Broken or blocked

- Legacy generation pipelines such as `electron/flat3.cjs` read deleted style guides; builds using those paths can fail. Some sets reference deleted models. The new local director and four intelligence systems are not yet implemented.
- No usable Python installation was confirmed: the `python` and `py` commands returned Windows access errors in the current environment. FFmpeg/ffprobe are present. Check the environment before attempting analysis.
- Existing workspace has numerous unrelated untracked files; preserve them. Old files may remain in Git history or ignored build/output folders even though the requested working-tree references were removed.
- The installed application was repackaged for the empty-style change. Legacy generation paths remain incomplete as described above.
- Validation on 2026-11-06: `npm run typecheck` passed. `npm test` ran 73 tests: 67 passed, 5 failed and 1 skipped. Four failures read deleted style guides; one checks for a deleted furniture model. Do not restore those files to make the legacy tests pass.
- The empty-style change passed `npm run typecheck` and `npm run build`; `npm test` still fails on the same deleted legacy files. New projects cannot be created until a new style is added.

## Next three tasks

1. Receive the owner's new skills and references and record their intended use and provenance.
2. Establish a reproducible Python/OpenCV/PySceneDetect environment and implement the reference-analysis tool with bounded memory use and reviewable metadata.
3. Start the versioned scene format and character system, keeping the UI intact and preserving old project data.
