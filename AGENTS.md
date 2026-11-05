# Working on Creatorize: instructions for any AI agent

Creatorize is a Windows desktop app (Electron + React + Three.js) that turns a topic and a voiceover into a finished
vertical video. The owner uses it by clicking, never through a terminal. Keep it that way.

## Status: rebuilding the generation method (2026-11-04)
The old method has been deleted and must not be brought back or followed. That includes:
- the Flat explainer bibles, catalogs and director guide
- the bespoke cartoon skill
- the reviewer and repair loop
- the old study references

A backup is zipped at `archive/old-method-2026-11-04.zip`. Do not use it as guidance.

Build only from the two study videos in `references/rebuild-study/`:
- `4zJsS62Hyzk`: Theo YTA, viral animated shorts with Claude.
- `v6fu76wmfjg`: g russ, Ricks Clips style. It also shows the app Creatorize is cloned from, so it is the UI
  reference.

The new style is **Flat explainer 3**, now using the story-first process 2: `styles/flat-explainer-3/`
(STYLE.md = rules sent to the AI, SCENE-MODEL.md = actual capabilities and schema).
**Read `docs/REBUILD-PLAN.md` first**, then `docs/REFERENCE-STUDY.md` for the fresh two-video study.
Do not restore mandatory constant camera movement, framing quotas, or unsupported features from earlier drafts.

## Status 2026-11-04 night: nine styles, each with its own pipeline
Every style has a guide in `docs/styles/` and its own pipeline file. The pipeline is picked by `kit` in
`styles/<folder>/style.json` through `sceneTool` in `electron/main.cjs`.

| Style | Pipeline | Renderer |
|---|---|---|
| Flat explainer 3 | `flat3.cjs` | FlatEngine |
| Roblox story shorts | `roblox.cjs` | FlatEngine + `roblox-rig.ts` |
| Flat explainer 2 | `flat2.cjs` | FlatEngine, look `vintage` |
| 3D cartoon shorts | `cartoon3d.cjs` | FlatEngine, look `toon` |
| MS Paint | `paint.cjs` | `src/paint/engine.ts` (2D) |
| Low poly | `lowpoly.cjs` | `src/lowpoly/engine.ts` |
| SCP | `scp.cjs` | `src/scp/engine.ts` (2D, chunked planning) |
| 3D informational | `build3d.cjs` | `src/build3d/engine.ts` |
| 3D reconstruction (documentaries) | `doc3d.cjs` | build3d engine, look `clay` |

- Read the latest status and each style's "Next" list at the end of `docs/REBUILD-PLAN.md`.
- The UI reference with done/todo marks is `docs/APP-UI-REFERENCE.md`.
- Proof renders for every style are in `out/<style>-test/`.
- The one-click Claude/Codex sign-in stays LAST.

## What still works and stays
- Voiceover: the owner makes the voice on the ElevenLabs website and loads the MP3 with "Choose audio file". The app
  cleans it and times every word locally with bundled Whisper (`tools/whisper`).
- Renderer engine: `src/flat/` (engine, rig with painted faces, post-processing). Sound: `electron/flat-audio.cjs`.
- App wiring: `electron/main.cjs` (stages) and `src/App.tsx` (UI). Both still contain code from the old method;
  remove that code as the plan says.

## Rules
- Keep AI usage low. Aim for about 2 AI calls per video. Fix looks, motion, layout and timing in code, then
  re-export locally. Rebuild only when the owner asks.
- Run one build or export at a time.
- Verify by rendering frames (`electron/flat-render-test.cjs <scene.json> <outDir> frames "t1,t2"`) and looking at
  them. Do not claim a visual fix works without checking the frame.
- Run the tests before shipping: `node --test electron/*.test.cjs`, and `npx tsc -b`.
- Ship to the installed app with `.\package-app.ps1` (keeps the package name, so projects stay visible).
- Never copy content from reference videos. Learn the technique, and make every character, set and joke our own.
