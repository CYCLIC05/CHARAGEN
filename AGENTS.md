# Creatorize development instructions

At the start of every session, read `docs/HANDOFF.md` first, then `docs/DECISIONS.md`, `docs/ARCHITECTURE.md` and `docs/SKILLS_REGISTRY.md`. Consult `docs/STYLES.md` for style-specific reference and skill locations. Record material decisions in `docs/DECISIONS.md`, not only in chat or an agent's memory.

Creatorize is a Windows desktop animation app. The owner operates it through the UI; preserve the existing UI and project data.

The direction is an original local script-to-animation engine built around character, motion, environment and director systems. Coding agents are development tools, not a requirement for producing an animation. Do not integrate generative image or video services, train models, or fine-tune models. Reference videos are for technical study, not copying assets or characters.

Keep the existing interface while replacing legacy generation incrementally. Old style guides and downloaded reference assets have been removed at the owner's request; legacy generation paths depending on them will fail until replaced. Do not use prior reference studies as guidance. The owner will supply new references and skills.

Target Windows 11, an i5-8350U, 8 GB RAM and integrated graphics. Run one build or export at a time. Verify visual changes with rendered frames and inspect them. Use the commands in `docs/COMMANDS.md`. Before shipping run `npm test` and `npm run typecheck`; ship with `.\package-app.ps1` while preserving the package name.

## Tool-neutral skills

Read `docs/SKILLS_REGISTRY.md` and the relevant plain Markdown files under `skills/` before applying a project skill. No project skill is registered yet. Do not depend on an agent-specific skill loader.

## Session handoff and commits

Before ending a session, update `docs/HANDOFF.md` with what was completed, what is in progress (exact file and next step), what is broken or blocked, and the next three tasks. Keep it concise and accurate; distinguish planned from tested work. Commit each working step when the user has authorized it and the environment permits it. Inspect and preserve unrelated changes; do not commit secrets, user projects or generated output. Report any commit or handoff limitation.
