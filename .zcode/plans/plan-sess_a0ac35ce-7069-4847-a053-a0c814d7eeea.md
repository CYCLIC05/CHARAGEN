# Creatorize: agent-driven build + generative assets + macOS

## Context

Owner's output quality doesn't match the reference app (creatorize.io). Research shows the reference's quality comes from **Claude Code authoring every scene per video** against style rules (not fixed planners), plus click-to-change editing. Owner also approved: AI image gen (cloud fal.ai + local ComfyUI) and AI voice (already mostly built), Editorial style first, macOS (unsigned) support. Docs already updated (AGENTS/ARCHITECTURE/DECISIONS) to allow generative services and drop the single-machine target.

Key existing code to reuse:
- `electron/providers.cjs` — TTS providers (ElevenLabs w/ timestamps, Fish, Gemini, OS voice incl. macOS `say`), `checkedFetch`, `falThumbnail` queue/poll pattern
- `electron/ai.cjs` — CLI assistant launch (Claude/Codex/OpenCode), cross-platform command resolution
- `electron/main.cjs` — `runStage()` pipeline stages, `setSetting` whitelist + safeStorage, project file IPC (`thumbnail:save` pattern), assistant script-writing stage
- `electron/media.cjs` — `alignAudio`/Whisper → `timing.json` (untouched)
- `src/style-renderers/editorial-demo.ts:12` — `photo()` image-loading pattern for renderers

## Phase 1 — Agent-driven scene build (the quality fix)

1. New `electron/style-build-agent.cjs`: per-style prompt template that inlines the style's `skills/<style>/STYLE.md` rules + project script + word timing summary, asks the configured CLI assistant (via `ai.cjs` `launch`) to return **strict scene JSON** matching that style's schema; validate + reject unsupported actions; on failure fall back to the existing keyword planner.
2. Wire into `main.cjs` `runStage('build')`: when an assistant is configured and the style supports it (Editorial first), use agent build; log which path ran.
3. Schema per style in a new `electron/style-schemas.cjs` (start with editorial): shots, beats, text, devices, image asset requests (prompt + placement) — image requests feed Phase 2.

## Phase 2 — Image generation + voice wiring

1. New `electron/image-gen.cjs`: providers `fal` (Flux, reuse queue/poll from `falThumbnail`), `gemini` (image, reuse `gemini_key`), `comfyui` (local endpoint URL). Output PNGs into `<project>/assets/`, keyed by hash(prompt+size) as a cache manifest.
2. IPC `image:generate` in `main.cjs` + `preload.cjs`; Settings additions: `comfyui_url`, image provider select (`image_provider`), voice provider select (`voice_provider`) — extend `setSetting` whitelist (main.cjs:94) and `src/SettingsPanel.tsx`.
3. Editorial renderer consumes generated assets: scene JSON image requests resolved to project asset paths, drawn via the `photo()` pattern (backgrounds, evidence devices, portraits).
4. Auto-mode voice: `main.cjs:378` stop hardcoding `{provider:'local'}` — read routine `voiceProvider`/`voice_provider` setting; update `src/App.tsx` copy ("Windows voice" → system/AI voice).

## Phase 3 — Click-to-change editing

1. In `src/ScenePreview.tsx`, make shot elements clickable → emit `{shotId, elementId}` + text prompt.
2. IPC `scene:edit`: send current shot JSON + instruction + style schema to the assistant via `ai.cjs`, receive patched shot JSON, validate, save with undo (keep previous `scene_json` rows), re-render preview.

## Phase 4 — macOS + Windows-only cleanup

1. `package-mac.sh` (unsigned .app, mirroring `package-app.ps1`: vite build → copy Electron dist → rename → resources/app layout). No signing (no Apple Developer acct).
2. Cross-platform fixes: whisper resolution (settings-overridable already; document/bundle mac whisper.cpp build), dev tools `style-build.cjs`/`history-test-render.cjs` SAPI → `providers.localSpeech`, ffmpeg-on-PATH check with clear error on both OS.

## Phase 5 — UI alignment with reference

Requires owner-supplied screenshots/screen recordings of his app (I can't watch videos). Restructure shell toward his patterns with our own branding: Getting Started card, Channels board (ideas → scripts → review → scheduled → published), simplified editor (preview + click-to-change, no timeline). Owner reviews before we ship.

## Verification

- `npm test`, `npm run typecheck` after each phase
- Phase 1/2: build an Editorial project through the agent path in the isolated app (`.runtime-test` profile), inspect frames, export MP4, confirm generated images appear and voice uses selected provider
- Phase 3: click-edit a scene in isolated app, confirm patch + undo + re-render
- Phase 4: scripts pass on both platforms (mac script smoke-tested if a mac is available; otherwise marked untested)
- Frame-inspect all visual changes; update `docs/HANDOFF.md` + `docs/DECISIONS.md`
- No commits (broad pre-existing worktree changes; commit only with owner authorization)