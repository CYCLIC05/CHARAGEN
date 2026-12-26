# Local animation engine direction

## Active architecture — modular production system, 2026-11-11

The owner selected the modular architecture below as the target for Critterize Pro. The Electron + React UI remains the creator-facing studio. Electron/Node owns projects, files/assets, agent processes, IPC, job scheduling, render jobs and caches. AI agents (Claude Code, Codex, OpenCode and future providers) direct work through validated tools; they do not replace animation or render engines. Their responsibilities include script/research, directing, characters, motion, environments, cameras, lighting, audio, continuity and quality review. These are logical roles, not a requirement for a separate agent per role.

The versioned Universal Scene Specification (USS) is the boundary between intelligence and engines. It describes timed shots, character identities/actions/poses/expressions, environments/assets, cameras, lighting and audio cues. Start with the subset needed by one style; validate engine capabilities and allow explicit engine-specific extensions rather than promising every engine can render every USS feature. Agents return structured, validated plans and invoke tools; do not ask them to author an unconstrained full film page as the primary production path.

Engine adapters execute supported scene data: Three.js for interactive preview and lightweight scenes; Blender for higher-quality 3D scenes and final rendering when measured performance allows; a 2D rig/sprite engine and a motion-graphics engine are later adapters. A style kit declares its visual rules, asset needs, supported actions, camera/motion presets, lighting and render settings, and selects a compatible engine. The render manager produces preview/proxy/final jobs; FFmpeg handles captions, audio mix, transitions, encoding and export. Cloud render workers are optional future infrastructure; project editing and preview remain local.

### First vertical slice: 3D Documentary

Build the Creatorize-like user flow around one 16:9 documentary style before broadening the style/engine catalog: topic → sourced research → reviewable script (or accept a supplied script) → voice and word timing → structured documentary shot plan → archive desk and 3D reconstruction shots → preview/look-through → shot-level fixes with undo → final render and FFmpeg audio/export. The visual kit combines archival photos, maps and papers staged on a lit desk with 3D scenes of the narrated events. Track source/provenance for research and archive assets. Existing documentary rendering and audio components may be reused behind an adapter, but new projects must not require a prebuilt `film.js` folder. Preserve folder import only for compatibility.

### Build order

1. Define and validate the minimum versioned USS/documentary shot schema, including asset provenance and supported engine capabilities.
2. Connect topic research, source records and owner-reviewed script drafting, while retaining the paste-script path.
3. Build reusable documentary assets and one coherent desk-to-reconstruction style kit using the existing engine where it fits.
4. Connect local preview, shot-level review/edit/undo, render jobs and FFmpeg export end to end.
5. Inspect original rendered frames and measure local resource use; only then choose whether Blender is needed for final rendering and when cloud rendering is justified.
6. Add other style kits and engine adapters after this path works reliably.

This target supersedes the earlier proposal to make Lemo-Opuscar the production backend. The owner later directed complete removal; its code, vendor library, and style assets have been removed from the product and packaging. Existing project folders remain untouched, although Lemo-formatted projects are no longer supported by the app.

### Current style target — 3D Cartoon Shorts on ModernGL, corrected 2026-12-24

Preserve the existing `3D Cartoon Shorts` identifier and make the vendored Python/ModernGL engine the flagship preview/export path. Three.js remains an explicit transition option, and Blender remains optional for heavy shots or asset creation. USS is the validated boundary between the director and engine adapters.

Authored characters are reusable `CharacterSpec` casts, not regenerated primitives. The current cast library contains the three original friends, the six Phase 1 authored characters, and the 12 Character Pack 1 identities (Kemi, Tunde, Sade, Bola, Funmi, Chidi, Ngozi, Emeka, Halima, Yusuf, Lola, and Segun). Each spec locks proportions, colours, costume/face style, accessories, silhouette, expressions, and acting vocabulary across shots. The supplied images are design references only and are not bundled as character cutouts.

The adapter generates a trusted Python scene contract from USS, converts narration/word timing, and invokes the vendored engine through one shared preview/final path. Unsupported assets, actions, environments, props, or moves must error explicitly rather than silently falling back.

The script hook and scene-directing prompt rules remain in `docs/visual-direction/` and guide a validated USS plan rather than replace it. Camera framing, push/truck/static moves, and validated shot-local position/target paths are carried through the shared ModernGL camera path. Paths are fixed world-space keys, not subject tracking.

## New direction — 2026-11-11

The owner selected Lemo-Opuscar for incremental integration as the production backend, retaining the existing UI and Creatorize director/intelligence layer, with a Creatorize-specific character and animation layer. Upstream is an agent-driven toolkit and style/prompt library, not a verified drop-in character engine. Its film contract exposes `window.DUR`, deterministic `window.render(t)` and `window.READY`; its tooling renders browser frames and mixes/muxes audio. Prototype one end-to-end path before routing existing projects to it. Validate agent compatibility, persistent character identity, runtime dependencies, Windows/macOS packaging, and safe isolation of agent-authored code. Cloud rendering is future work. Older direction below is historical where it conflicts.

The existing UI and project data remain in place. Replace legacy agent-driven scene planning incrementally with a local director. Coding agents help develop the product but are not runtime requirements for animation production.

The target pipeline is script and voice timing → director → versioned scene plan → character, motion and environment systems → renderer → local preview and export. Each system must report unsupported actions rather than pretending to execute them. Preserve old project compatibility during migration.

Build reusable character identities and rigs, composable motion and contact, procedural environments, and rule-based scene planning in that order. The director's initial vocabulary will be limited; arbitrary script understanding is not promised. Test a complete original scene before expanding scope. Retain Three.js unless measured results justify a change.

The owner has supplied new reference videos and skills for Roblox, arcade motion graphics and editorial motion graphics. Those packages, listed in `docs/STYLES.md`, are the source for building the new styles. The old reference folders and style-specific generation planners have been removed from the active working tree. Analyze the supplied new references as technical measurements; do not train on them or copy protected characters and assets. Generative services are part of the pipeline where they raise quality: AI image generation produces art assets and AI voice produces narration, chosen per project in Settings (cloud APIs with owner-configured keys, or local models). Generation supplies assets and voice only; the director, timing, layout, motion, compositing and export stay local and deterministic, and generated assets are cached and versioned so projects re-render reproducibly.

Target ordinary consumer Windows and macOS machines: stream video, limit texture and shadow sizes, reuse assets, and measure memory and render time. Keep rendering, voice and packaging cross-platform — no SAPI, PowerShell-only or Windows-path dependencies in the production path; macOS packaging is unsigned first. The owner operates the application through the UI.
