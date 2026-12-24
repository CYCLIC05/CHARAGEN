# Animation-engine tutorial study

**Source:** Owner-supplied tutorial, “Make 3D Animated Shorts With GPT-6.3, Astra or Claude — Free Skill,” approximately 10 minutes. Reviewed on 2026-12-22 using local frame sampling and speech transcription.

These notes capture general production and engineering practices only. They are not a specification to recreate the tutorial's stories, characters, assets, prompts, visual identity, or claimed outcomes. The video is not training data, and no model was trained or fine-tuned.

## General techniques observed

- **Anchor animation to recorded narration.** The creator records or selects the voice before final timing, requests word-level timestamps, then places actions and camera events against the intended word occurrence. Repeated words and any later voice/script edits require choosing or regenerating the corresponding timing data.
- **Brief camera moves as timed paths.** For a difficult continuous move, describe the starting view, what the camera follows, and the required view at spoken-word landmarks. Prototype that demanding shot before building the full sequence.
- **Pin static objects to the world.** The creator describes tracking a stable object-to-environment reference to prevent an object from sliding when the camera moves. In our engine, this suggests explicit world-space anchors or constraints, validated in preview and export.
- **Turn vague critique into measurable checks.** Examples include comparing face width to height and measuring an edge's brightness relative to a nearby surface. Use normalized quantities and before/after renders so a change can be checked; retain human review for qualities that are not reliably measurable.
- **Review both stills and motion.** Sampling about one frame per second helped identify shots that did not progress with the narration, while watching the clip was still needed to judge temporal behavior. A sparse contact sheet is a diagnostic aid, not a substitute for inspecting the complete motion.
- **Test character fit with shared scene conditions.** Reusing a rig, camera, lighting, and ground-contact reference across cast variants makes identity and placement differences easier to detect. Foot/ground stability is a useful quick check, but not a full animation-quality test.
- **Compare renderer approaches experimentally.** The video compares a Blender-set/browser-character composite with an all-in-one ModernGL render and expresses a visual preference. This is one creator's result, not a general winner: a local decision needs the same scene, output settings, and target hardware, plus quality, render-time, and memory measurements.

## Applicability to Creatorize

- Keep voice timings, shot events, and camera cues as validated scene data; do not make unrestricted agent-authored source code the production contract.
- Make measurable render checks reproducible and pair them with human review. Keep review limitations visible rather than presenting a proxy metric as an animation-quality score.
- Prototype the most technically demanding shot before scaling up a full render. Compare Three.js and Python/ModernGL only on equivalent scenes and ordinary target machines.
- The creator's reported render times and hardware are not comparable to Creatorize's Intel UHD baseline or a consumer-machine budget. Re-measure locally before choosing an engine or promising performance.
- The demonstrated coding-agent workflow is optional research; Creatorize production must remain usable without requiring a coding agent. Provider, subscription, and model claims in the video are not adopted as product recommendations.

## Camera-path follow-up — 2026-12-23

- Sampled the full local tutorial at 10-second intervals and the ski example around 4:30 at 2 frames per second. The visible coverage contrasts a broad view that establishes the skier and slope with closer ski/action details and wider returns. This supports staging the geography before emphasizing an action, then returning to a view that makes the result legible; it is not a shot-for-shot recipe.
- Inspected the included procedural engine source: `engine.camera.Shot` stores time, camera position, aim direction/distance, field of view, and optional bank keys; it smooths those keys into a spline. The renderer samples that camera curve per frame and during shutter accumulation. This confirms timed camera data can remain in the deterministic scene contract instead of being animated by unconstrained generated code.
- A local optical-flow run over the 4:30–4:40 tutorial segment included editor/UI cuts and embedded previews, so its aggregate motion/cut counts are not treated as animation-only measurements.
- Creatorize now accepts a validated `camera.path` only for 3D Cartoon Shorts: 2..12 ordered, shot-local keys with fixed world-space position/target, starting at zero and ending at the shot duration. The same Three.js camera evaluator is used by preview and export. Automatic subject tracking, direct pan/orbit controls, and paths in other style adapters remain unsupported.
- The new winter-lantern prototype uses the user's own code-built Teal and Stripe characters and an original story. It does not reuse the tutorial's characters, footage, scene, assets, script, or audio; it remains a standalone ModernGL render and is not an in-app selectable scene.
