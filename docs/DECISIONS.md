# Decisions

## 2026-11-06 — Local original animation engine

Build character, motion, environment and director systems that run locally. Development agents can assist development, but are not required to produce animations. Do not train models or introduce generative image/video services. Keep Three.js unless a benchmark demonstrates a reason to change. Design for the owner's i5-8350U, 8 GB RAM and integrated graphics.

## 2026-11-06 — Clean slate for references

The owner requested deletion of previous reference studies, style guides, project-specific agent instructions and downloaded furniture. Those files were removed from the working tree. Existing style-picker UI and project data are to be preserved. The old generation paths still exist and can fail because their guide files and models were removed. The owner will supply new skills and references; references are for technical analysis, not model training or copying.

## 2026-11-06 — Repository is the source of truth

Use `AGENTS.md` as the shared instruction file and `CLAUDE.md` as a pointer to it. Store tool-neutral skills in `skills/`, register them in `docs/SKILLS_REGISTRY.md`, record decisions here, and maintain `docs/HANDOFF.md` at session boundaries. Standardize commands in `package.json` and `docs/COMMANDS.md`. Commit working steps when feasible, without including unrelated work or user data.

## 2026-11-06 — Empty project list and style organization

At the owner's request, clear all app projects and project files. Do not automatically recreate a sample project when the database is empty. Keep the twelve existing style-picker entries and prepare separate reference and skill locations for each, indexed in `docs/STYLES.md`. The owner will provide new materials; placeholder folders are not trained or validated style definitions.

## 2026-11-06 — Retire old selectable styles

The owner subsequently decided to remove the twelve legacy styles from the app's selectable list. Show an empty state and prevent new projects until a new style is ready. Add styles individually after the owner provides material and an implementation is visually checked. Existing placeholder folders are organizational only; retain reusable animation code.

## 2026-11-06 — First three new style sources

The owner supplied Roblox shorts, arcade motion graphics and editorial motion graphics skill packages and a combined preview. Preserve the supplied Markdown as research material; adapted, tool-neutral notes in `skills/` follow our local-engine rules. Analyze references without training models or copying assets. Keep the styles unavailable until original implementations are rendered and inspected.

## 2026-11-06 — Three early app testing styles

The owner requested that all three styles be available for app testing when they can make videos. Add clearly labeled testing versions after locally creating and exporting an original example for each. A working export is not evidence of reference-level visual quality or general story understanding; document remaining limitations in the app and handoff.
