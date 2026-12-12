# Creatorize development instructions

At the start of every session, read `docs/HANDOFF.md` first, then `docs/DECISIONS.md`, `docs/ARCHITECTURE.md` and `docs/SKILLS_REGISTRY.md`. Consult `docs/STYLES.md` for style-specific reference and skill locations. Record material decisions in `docs/DECISIONS.md`, not only in chat or an agent's memory.

Creatorize is a desktop animation app for Windows and macOS. The owner operates it through the UI; preserve the existing UI and project data.

The direction is an original local script-to-animation engine built around character, motion, environment and director systems. Coding agents are development tools, not a requirement for producing an animation. Generative services are allowed where they raise quality: AI image generation supplies art assets (backgrounds, set pieces, cutouts, textures) and AI voice supplies narration; both cloud APIs (owner-configured keys) and local models are available, selected in Settings. The local deterministic engine (director, timing, layout, motion, compositing, export) stays the core; generated assets are cached and versioned like any project asset. Do not train or fine-tune models, and do not generate complete videos end-to-end — generation fills asset and voice gaps inside the local edit. Reference videos are for technical study, not copying assets or characters.

Keep the existing interface. The owner requested removal of videos, style skills, references, and test/demo outputs before providing new backend direction. Do not restore or consult deleted reference material from Git history. Preserve real user projects and output data.

Target ordinary consumer Windows and macOS machines: keep streaming rendering, asset reuse, and measured memory/frame-time budgets so modest laptops still work. Avoid Windows-only dependencies in the production path (SAPI voice, PowerShell-only packaging, Windows-specific paths); packaging is cross-platform, with macOS unsigned first. Run one build or export at a time. Verify visual changes with rendered frames and inspect them. Use the commands in `docs/COMMANDS.md`. Before shipping run `npm test` and `npm run typecheck`; ship Windows with `.\package-app.ps1` while preserving the package name.

## Tool-neutral skills

Read `docs/SKILLS_REGISTRY.md` and the relevant plain Markdown files under `skills/` before applying a project skill. Do not depend on an agent-specific skill loader.

## Session handoff and commits

Before ending a session, update `docs/HANDOFF.md` with what was completed, what is in progress (exact file and next step), what is broken or blocked, and the next three tasks. Keep it concise and accurate; distinguish planned from tested work. Commit each working step when the user has authorized it and the environment permits it. Inspect and preserve unrelated changes; do not commit secrets, user projects or generated output. Report any commit or handoff limitation.
