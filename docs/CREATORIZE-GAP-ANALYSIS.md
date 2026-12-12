# Creatorize workflow gap analysis

**Reviewed:** 2026-11-16  
**Scope:** Creatorize's public product/workflow claims, the 15 supplied UI screenshots (`y1.png`–`y15.png`), and the current Critterize source. This is a code and UI comparison, not a claim that Creatorize's private implementation has been inspected.

## Finding

Critterize already contains several useful production pieces: desktop project management, script and voice workflows, local word timing, scene planning, a Three.js preview/render path, an experimental Blender toon path, FFmpeg export, and project-level edits. The weak output is not caused by a missing single AI model. The engine can only render the small set of shapes, environments, poses, and actions its renderer implements. A better prompt cannot supply missing rigs, detailed props, grounded evidence images, blocking, or camera animation.

The current 3D Documentary route is especially easy to misread. A native local builder exists, but its generated visuals are explicitly illustrative. The UI had hidden this style and described the old imported-film-folder workflow. This implementation pass exposed the existing native route as **3D Documentary**, added manual source and claim records, license-filtered Openverse search, image-to-shot import, and a constrained structural Verify/Fix loop. These additions create an evidence workflow, but they do not independently research or fact-check claims, establish historical authenticity, or improve procedural rendering quality.

## 2026-11-27 reminder — full capability-list audit

Status key: ✅ present in app code, ◐ partial / prototype / standalone script, ✗ absent. This compares the owner's pasted Creatorize description with the current source; it is not a claim about Creatorize's private implementation.

| Pasted capability | Status | Current code and concrete gap |
|---|---|---|
| One-prompt/script end-to-end production | ◐ | `electron/main.cjs` has `script → voice → align → build → verify → sound → render → pack`, and routines chain those stages. Automatic mode is limited to the five `electron/style-scenes.cjs` IDs; **3D Cartoon Shorts and 3D Documentary are not routine-eligible**. The complete documentary film producer is the standalone `scripts/doc-short.cjs`, not a UI stage. |
| Research and fact-checking | ◐ | `electron/auto-research.cjs` finds comparable YouTube videos and proposes an original concept for routines. `research:save` stores manual sources/claims; Openverse search returns licence metadata; documentary Verify is structural only. **No automatic claim checking or source authenticity check.** |
| Thumbnail generation | ◐ | `src/ThumbnailPanel.tsx` + `image:generate` can generate/compose art and extract a frame from an export. `electron/providers.cjs:falThumbnail` is unused. **No node canvas, model/resolution/aspect controls, or thumbnail-specific workflow beyond the 16:9 compositor.** |
| Multiple styles | ◐ | Picker has Stick Stories, Roblox, Pixel Art, Vox, Flat Explainer, 3D Cartoon Shorts and 3D Documentary. **Missing Low Poly, MS Paint, 3D Informational/Realistic, and a full separate 3D Reconstruction cartridge**; the two 3D styles are experimental with primitive cast/sets. |
| Configurable Looks (resolution, palette, finish, lighting) | ✗ | `electron/main.cjs:stylePack()` returns `null`, so `renderLook()` always emits all-false flags. `src/toon.ts` can shade ink/grade/shadows/fog, but no style or UI selects a real Look. The documentary look is hardcoded in `electron/core/blender/doc.py`. |
| Consistent rendering across a 3D environment | ◐ | Deterministic USS + Blender/Three adapters and FFmpeg export keep lighting/camera data in scene files rather than re-guessing per frame. **No cross-style Look switching or shared render settings from a library.** |
| Automatic 3D models / archival photos / footage | ◐ | Openverse metadata search and manual image import, Flow PNG import, and configured fal/Gemini/ComfyUI art generation exist. **No automatic model resolver, Meshy, glTF/obj import, archival footage sourcing, or reusable licensed-asset cache.** |
| Automatic sound-effect mixing | ◐ | Flat styles have procedural score/SFX in `electron/flat-audio.cjs`; `music:choose` accepts a user file. The documentary producer deliberately exports voice alone. **No general shot-level SFX resolver across styles.** |
| Voiceover providers and custom uploads | ✅ / ◐ | ElevenLabs with word timestamps, Fish Audio, Gemini TTS, OS voice, recording and audio-file import exist in `electron/providers.cjs` and the UI. **Current stored ElevenLabs key returns 401**, so the delivered film falls back to OS voice with estimated, not word-locked, timing. |
| Automated routines / daily ideation-produce-upload | ◐ | `executeRoutine` runs a fixed sequential stage list; `src/RoutinePanel.tsx` shows a static node graph. Auto-research exists for local styles; YouTube upload/thumbnail/schedule/publish are separate manual job stages. **No editable graph, cron/scheduler, daily autopilot, concurrency policy, or upload in the routine.** |
| Retention/comment analytics feeding future scripts | ◐ | `youtube:insights` and `src/ChannelInsights.tsx` show retention and comments for uploaded videos. **No automated feedback into script ideation or hook selection.** |
| Reusable local library (3D models, SFX, scene recipes) | ✗ | Scene characters and assets live inside each project (`USS.characters`, project `assets/`). `memory` stores text rules only. **No global library, versioned scene-recipe store, custom character training/import, or custom style import.** |
| Claude as technical director using skills/prompt files | ◐ | `electron/style-build-agent.cjs` art-directs five local styles inside a schema; `main.cjs` has a constrained USS cartoon prompt; `doc-short.cjs` writes a documentary shot plan with honesty annotations. **The agent does not pull reusable rigs from a library, run the full look-through/fix loop in-app, or drive all styles.** |

### Consistency model (owner clarification, 2026-11-27)

Creatorize's 3D consistency comes from **fixed rigs plus code-driven Blender animation**, not from diffusion frames. Our closest equivalent is `electron/core/blender/driver.py` with `cz.py` / `doc.py`: a validated USS document drives deterministic bpy scene construction, and documentary poses are fitted to each body with `doc._aim_limb`. That matches the *method*. What is missing is persistence and authorship:

| Creatorize consistency mechanism | Current code | Gap |
|---|---|---|
| Fixed, pre-rigged meshes stored locally | Cast is rebuilt from USS parameters per project/shot (`cz.py`, `doc.py`) | No reusable rig files or IDs; no glTF/obj import; no custom mascot lock |
| Agent-written Python controlling Blender | `driver.py` executes a validated USS document, not editable per-film rig scripts | Deterministic, but limited to preset poses/actions; no user-editable rig script path |
| One rig across every camera angle | Geometry is reused across a project's shots through USS characters | No global identity across videos; only colour/silhouette continuity, not a stable mesh |
| Custom character / style lock (Premium) | Not implemented | Needs a versioned Library manifest plus rig/style import |

Flow consistency is **not** equivalent here. `flow:import-images` only attaches downloaded PNG backdrops to USS environments. There is no Characters tab, multi-angle reference sheet, immutable text description, saved voice, ingredient binding, or last-frame-to-first-frame chaining. Flow should be described as an optional background/prop artist only; the current handoff is not Frame Locked.

Roadmap consequence: the reusable **Library** moves up to Phase 2, immediately after productizing the producer and before Look/routine work. Consistency is the prerequisite for a recurring channel mascot, not a later polish item.

The clearest missing layer is not another renderer: it is the shared **Look + Library + scheduled director loop** around the deterministic engine. The current 3D documentary producer demonstrates the shape (voice → timing → beat/shot plan → diorama render → inspected fix → export), but it is a script-side slice rather than a productized Creatorize-style workflow.

## Work completed in the current implementation pass

- Project gallery: channel filter and project cards now load a saved thumbnail when one exists.
- Create flow: 3D Documentary is selectable, locks the aspect ratio to 16:9, and stores the existing internal style ID.
- Editor: Camera, Environment, Post, and Shading launch real assistant scene-edit jobs and can be undone. Documentary Verify checks plan/source/asset structure; Fix edits only supported shot direction fields, keeps timing and evidence links fixed, refreshes the preview, and can be undone. It is a structural review, not computer vision or factual verification.
- Script research: projects can store source records and source-linked factual claims. Openverse search requests commercially licensed images; each result preserves title, creator, source page, license and attribution metadata. The creator downloads a chosen original and imports it into a named narration shot. The renderer adds source attribution over that image. Openverse metadata is not proof that an image is a period-accurate archive photograph; check the original and license.
- Documentary direction schema: version 2 validates source, claim, asset, shot, timing, camera framing and camera move references. Existing version 1 plans can be upgraded for review/edit compatibility.
- Voiceover: configured ElevenLabs, Fish Audio, and Gemini choices appear alongside recording and local voice; unconfigured cloud services stay hidden.
- Build quality: documentary plate samples now map to Faster 8, Standard 16, Verified 24, and Ultra 32 Blender samples.
- Thumbnail canvas: the existing local compositor can now use generated art from the already configured image provider.
- Routine screen: quality and directions are saved to the selected project before the routine starts. It shows the real sequential steps and the app's current local concurrency/failure behavior.

Still incomplete: automatic web research and script fact-checking; direct remote image download/import; scene-only rendering (Fix currently refreshes the complete preview); visual AI review; a schedulable/editable routine graph; thumbnail aspect/resolution/model controls; and the richer character, prop, set, and motion library needed for reference-level output.

## Evidence and current capability

Creatorize's official site describes an assistant-directed production workflow with script, voice, word timing, scene build, review/fix, and export. Its current 3D Cartoon Shorts description lists distinct Camera, Environment, Post-processing, and Shading passes with undo, and its 3D Documentary description distinguishes archive material from 3D event reconstruction. These are vendor descriptions; they do not establish how the private application is implemented or independently verify its quality. [Creatorize](https://creatorize.io/)

| Area | In Critterize now | Gap to close |
|---|---|---|
| Projects and editor (`src/App.tsx`) | Local projects, shot list, preview, timeline, assistant panel, status | Channel filter and saved thumbnails now work. Production buttons launch undoable edit jobs. Documentary Verify/Fix is structural and refreshes the whole preview, not a visual AI critique or scene-only render. |
| Create flow and styles (`src/StylePicker.tsx`) | Style selection, script/audio, format, duration, directions | 3D Documentary is selectable and wide-only. Other looks still do not have independent, fully implemented style cartridges. |
| Script and research | AI script action and research-related routines exist | Sources and source-linked claims are stored in the script research panel; Openverse supports license-filtered image search and metadata capture. Automatic fact research and source-aware script drafting remain unfinished. |
| Voice and timing | Imported audio, local voice path, bundled word timing | Recording/local voice plus configured ElevenLabs, Fish Audio, and Gemini tabs are available. Provider setup fields remain hidden; cloud choices appear only if their credentials were previously saved. |
| 3D Cartoon Shorts | USS-like plan, Blender and Three.js options, quality labels, preview/export | `electron/core/uss.cjs` and `electron/core/blender/cz.py` expose a small vocabulary: mostly idle/talk, a few expressions, primitive cast and generic sets. “Ultra” changes budgets/settings; it is not Creatorize's multi-pass Ultra Edit workflow. |
| 3D Documentary | Native timed film, Blender plate sample levels, camera framing/moves, Openverse metadata search, project source records, imported image-to-shot binding, structural Verify, constrained Fix and Undo | Other 3D scene assets are still procedural. No automatic fact check or visual critic exists. Fix regenerates the full preview. Check source rights and image authenticity manually. |
| Asset resolution | Existing configured image-provider code can create backdrop plates for some builds; users can import images from Flow | No general asset resolver with query, provenance/license record, cache version, shot binding, and deterministic missing-asset behavior. Google Flow remains a browser/manual handoff, not an integrated generation API. |
| Thumbnails and canvas | `src/ThumbnailPanel.tsx` composes a local still/reference with text and can request art from the configured image provider | No editable image-node graph or user-selected model/resolution/aspect controls. Output canvas remains 16:9. |
| Routines | `src/RoutinePanel.tsx` runs/resumes project stages, persists quality and directions, and finds topics | Workflow remains sequential and manually started. The screenshot's scheduler and editable graph are not implemented. Concurrency/failure behavior is fixed by the current backend. |
| Build/render pipeline | Deterministic local rendering and FFmpeg export exist | There is no universal scene cue compiler yet. Existing renderers and schemas should be reused behind an explicit versioned contract rather than replaced wholesale. |

## Why current videos look weak

1. **The visual vocabulary is too small.** The 3D short renderer has primitive figures, limited facial expressions/actions, and sparse generic environments. Documentary reconstruction currently reuses a small set of procedural forms. This directly limits silhouette, acting, materials, detail, and shot variety.
2. **Planning and execution are not the same thing.** A scene plan can be valid JSON and still request an effect no renderer supports. Current validation checks a limited plan vocabulary; it is not yet the complete cue-sheet contract in the supplied specification.
3. **Documentary evidence is missing.** Topic research is not equivalent to sourcing rights-cleared archival photos, maps, and documents, recording provenance, and connecting each asset to the narration claim it supports. The native renderer labels its fallback visuals as illustrative for this reason.
4. **There is no documentary repair loop.** The editor has general chat/fix affordances, but documentary verify/fix is currently an explicit error path. A failed or weak shot therefore cannot reliably be reviewed and selectively rebuilt.
5. **Controls and stages overstate parity.** “Camera,” “Environment,” “Shading,” and quality controls do not yet map one-to-one to the dedicated passes shown in the reference. The interface needs to present actual behavior and keep unavailable actions out of the user's critical path.
6. **A new renderer alone will not fix this.** Remotion can render React compositions from parameterized props and supports schema-backed input. However, it is not OSI open-source. Its official terms describe free eligibility for individuals and teams up to three, and a paid Automators license for qualifying commercial automated rendering use. Check the product's distribution/licensing facts before adopting it. [Remotion props](https://www.remotion.dev/docs/passing-props) · [Remotion terms](https://www.remotion.dev/docs/terms) · [License FAQ](https://convert.remotion.dev/docs/license/faq)

## Recommended implementation plan

### Phase 0 — Make the product truthful and reachable

- Keep the new **3D Documentary** picker route and wide format mapping.
- Replace the stale documentary build-dialog text that describes a prebuilt film folder as the normal path; keep legacy import only as an explicitly named compatibility action.
- Remove or implement static/dead tabs and controls, starting with “Research & sources.” Do not present whole-video prompt shortcuts as dedicated render passes.
- For each quality tier, document exactly which actual settings change. Do not claim multi-pass verification unless it runs.
- Add a real project channel filter and use a saved frame for gallery covers where available.

**Acceptance:** a new 3D Documentary project can be created from the picker, accepts a topic/script and wide framing, builds through the native path without a folder import, and labels procedural imagery as illustrative.

### Phase 1 — Versioned scene direction contract

- Define a TypeScript runtime schema for the first supported slice: scene IDs, duration, narration/time spans, component/action IDs, layout or 3D stage zone, camera preset, asset query and resolved asset metadata, and style/engine versions.
- Validate every plan before render; reject unknown component/action IDs and out-of-range timestamps. Preserve deterministic local fallback plans.
- Keep engine-specific fields explicit. Do not claim that every engine can interpret every scene feature.
- Start with the existing JS style contracts; add Zod only if it improves a shared TypeScript boundary. The supplied spec's example currently assumes TypeScript/Zod where the Electron backend is CommonJS JavaScript.

**Acceptance:** representative fixture plans validate, invalid timings and unsupported actions fail with actionable errors, and existing saved projects still open.

### Phase 2 — One complete documentary style cartridge

- Build one reusable documentary kit: archive desk, paper/map/document treatments, a limited set of reconstruction sets, camera paths, lighting presets, and explicit supported motion/prop vocabulary.
- Keep original characters and artwork. Create reusable authored assets and imported source assets rather than asking the LLM to invent render code.
- Add source records with URL, title/creator, license/rights note, retrieval date, local cache path and the shot/claim that uses each asset.
- Resolve assets deterministically: project cache first, user-supplied assets next, then explicitly configured providers/sources. A missing source should produce a visible placeholder and keep the shot marked illustrative.

**Acceptance:** one 30-second original topic can show a readable archive desk, at least two distinct reconstruction shots, a continuous visual identity, and traceable source/illustrative labels.

### Phase 3 — Audio-locked timing and shot edits

- Retain the current local voice/timing path; segment narration into beats and align shots/cues to measured word intervals.
- Store shot directions independently so a user edit changes one shot and does not invalidate unrelated scenes.
- Implement documentary review with rendered frame contact sheets, issue notes, one-shot repair, undo, and a clear before/after preview.

**Acceptance:** changing one shot re-renders only that shot; narration, timing, and other shot IDs remain unchanged; undo restores the prior plan and output.

### Phase 4 — Renderer and quality gate

- Reuse the current Three.js and Blender adapters where they fit. Benchmark per-shot render time, memory and frame quality before adding another renderer.
- Keep FFmpeg for muxing/captions/export. Consider Remotion only after licensing and platform packaging are decided.
- Add visual review checkpoints: representative frames from every shot, text legibility, face/prop visibility, camera continuity, evidence provenance, and audio sync.
- Measure on an ordinary consumer Windows machine; then verify macOS packaging separately.

**Acceptance:** a narrated 30-second project completes end-to-end, can be reopened and re-rendered deterministically, and passes human frame review before calling it a quality improvement.

### Phase 5 — Screenshot-aligned workflow expansion

After the documentary vertical slice works, implement the rest in dependency order: real image canvas and thumbnail generation; provider tabs for only connected voice models; project gallery filters and thumbnails; scoped camera/environment/post/shading passes with undo; then an editable routine graph with schedule, concurrency, run limits and failure policy.

## Priority order and decisions

1. Visually inspect the installed UI and fix presentation/workflow issues.
2. Build an original short using sourced images and claim-linked shots; inspect the result and correct the documentary asset path.
3. Add automated source research/fact-checking, remote image import, shot-only rendering, and visual review as separate measured capabilities.
4. Build a richer reusable documentary character, prop, set, and motion vocabulary.
5. Benchmark ordinary-machine render time and memory before expanding engines or routine scheduling.

Do not start with a full multi-engine rewrite, a large style catalog, external paid services, or a cloud backend. Those do not address the immediate bottlenecks: scene vocabulary, source-linked art, and a functioning review loop.

## UI screenshot mapping

| Screens | Reference workflow shown | Current gap / planned work |
|---|---|---|
| y1 | Project cards with thumbnails, channel/status filters | Saved thumbnail covers and channel filter now work. |
| y2–3 | Topic/script, style/look, length, directions | 3D Documentary is available and wide-only; full independent look cartridges remain. |
| y4–5, y9, y15 | Shot list, editor, multitrack timeline, assistant history, review | Current editor is reused; production passes launch edits. Documentary structural checks and constrained edits work; full visual review and shot-only render remain. |
| y6 | Narration plus research/source review | Source records, Openverse search, claims, and source-to-shot linking work. Automatic research and script fact-check are still open. |
| y7–8 | Voice provider selection and job controls | Recording/local and previously configured cloud providers are exposed with progress, stop/resume and logs. |
| y10 | Directions, optional quality extras, effort settings | Documentary quality controls Blender plate samples; screenshot's broader custom extras and time-budget controls are not implemented. |
| y11–13 | Prompt canvas and generated thumbnails | Thumbnail art can be generated using the already configured provider and composed locally at 16:9. A freeform image-node canvas and model/resolution controls remain. |
| y14 | Editable, scheduled routine graph | Quality and directions are editable and saved before starting the actual sequential routine; schedule and graph editing remain open. |

## Sources

- Creatorize product/workflow descriptions: https://creatorize.io/
- Remotion parameterized props: https://www.remotion.dev/docs/passing-props
- Remotion terms: https://www.remotion.dev/docs/terms
- Remotion licensing FAQ: https://convert.remotion.dev/docs/license/faq
- Openverse API and search/licensing fields: https://api.openverse.org/v1/ and https://docs.openverse.org/api/reference/search_algorithm.html
