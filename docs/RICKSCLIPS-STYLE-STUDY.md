# Ricks Clips style reference study — YouTube cFBai0twzOA

Date: 2026-11-16. Source: https://youtu.be/cFBai0twzOA. The video is 17:49.667, 640x360 at 30 fps, with 32,090 decoded frames. A prior turn sampled the 720p copy; after resume, the full 360p copy was decoded. Every frame was compared with its predecessor at 160x90 grayscale, and all frames were placed in sequential 100-frame contact sheets (321 sheets). The analysis video and derived sheets are temporary; this document keeps only technical observations.

## What is visible

- The video explicitly compares Ricks Clips source frames on the left with a Creatorize recreation on the right. These are distinct targets: the source leans toward a flatter, inked cartoon look; the recreation is dimensional 3D with modeled rounded characters and sets.
- The recreation is composed for 9:16. It uses recurring characters with very large pale oval/spherical heads, sparse high-contrast facial features, compact bodies and short limbs. Props are oversized enough to read on a phone, and character identity is retained across multiple locations.
- Scenes are small, fully dressed sets rather than a character over a blank background: shop counters, houses, rooms, streets, game tables, battlefields and other story-specific props. Foreground objects, characters and background architecture create clear depth layers.
- The palette and lighting change with the beat: bright daylight for outdoor establishing views; saturated red, green, blue, purple or amber interiors; focused pools of warm light and deeper shadows for night or suspense. The image is clean, colorful and legible at portrait size.
- Shot choices alternate between wide location views, medium two-character staging, close character reactions, and inserts of an important object, sign, number or document. Cuts follow narration phrases; readable on-screen captions are short and low in the frame. The story frequently changes location, scale or focal object rather than holding one generic background.
- Characters mainly communicate through readable poses, face/expression changes and interaction with large props. Some sampled previews hold the same composition across adjacent seconds; the screen capture is too small and compressed to measure subtle body motion or infer a full rig from those frames.

## Full-timeline frame pass

- Automated pass covered all 32,090 frames. Mean adjacent-frame luminance difference at the reduced analysis size was 0.881/255; 8,335 seconds had more than 1% of pixels change above the threshold. This measures change in a screen recording, including cursor/UI motion, and is not a motion-quality score.
- The 321 contact sheets preserve every decoded frame in order. I visually reviewed sheets at multiple points across the timeline, including the opening comparison, the generation/build walkthrough, multiple paired animation examples, and the closing samples. This is a full-frame computational pass plus distributed visual review; it is not a claim that every tiny tile was individually interpreted by a person/model. The screen recording has many repeated/static UI frames, while the animation comparison windows contain denser shot changes.
- Visible workflow phases match the supplied transcript: example-video comparison; project and audio setup; build settings and long agent run; preview/export; and side-by-side sample comparisons. The animation material is embedded in the desktop recording, so the full 17:49 is not 17:49 of animation.
- Frame-level pixel changes cannot identify every semantic action, recover exact voice-to-shot alignment, or reveal hidden source assets. The transcript provides the production claims and narration; no separate machine transcript was retrieved (YouTube captions were rate-limited).

## Owner-supplied transcript: production workflow

The owner supplied the video's transcript on 2026-11-16. It describes the Creatorize workflow as:

1. Sign in to Google Flow in Chrome, open it from the app's Media settings, and leave the browser tab open. The transcript says the app uses Flow for generated scene imagery, textures and effects using the account's Flow credits; it does not describe Flow rendering the finished film.
2. Create a 3D Cartoon Shorts project, import audio, clean it, and locally transcribe/time the narration.
3. Build scenes with Blender, select Ultra Edit, and direct the configured Claude Code subscription using Opus 5.5 at high effort. The creator describes multi-hour agent-assisted scene construction, then a rendered export.
4. Review both a Solid view and a rendered Look view, then export and compare the result against Ricks Clips.

The creator reports a roughly three-hour build, around 172 million total context tokens with most reread from cache, and describes quality/time settings and a time limit. These are claims in the supplied transcript, not independently validated app telemetry or a guarantee of the same results on our machine. Google Flow appears to be an image/texture asset provider in this workflow; Blender plus the agent-authored production steps render the film.

The owner resumed the study on 2026-11-16. The full decode, frame-difference pass and sequential contact sheets are complete. The owner then asked to proceed, so the first app connection slice was implemented after recording the audit below.

## App gap check against the demonstrated workflow

Observed in current UI/code:

- The app can create a topic project or accept a script, import audio, clean audio with FFmpeg, time words with local Whisper, choose among Claude Code/Codex/OpenCode CLIs, select a style, build, scrub shots, edit scenes, mix audio and export MP4.
- Existing image generation choices are fal.ai, Google AI Studio and local ComfyUI. Google Flow browser-session access is not present in Settings or the Electron main-process settings allowlist.
- Initially the visible style picker did not list `3D Cartoon Shorts`, and a source search found no production imports of that USS or its Blender adapters. The first connection slice now routes this style through the app; see `docs/DECISIONS.md` for exact scope and remaining gaps.
- The existing scene system is materially narrower than the sample: the dormant USS allows only idle/talk actions and four moods; the Blender helper makes a primitive sphere-headed mannequin. It does not represent the demonstrated persistent detailed custom cast, varied prop interactions, rich story-specific environments or extensive action library.
- Build quality currently exposes Standard, Verified and Ultra. Their UI explanations describe local checks, framing checks and richer acting/framing; there is no Ultra Edit mode, configurable long-running effort/time limit, or Claude model/effort control found in the UI/code searched. CLI availability is checked, but the user’s model/subscription settings remain managed by that CLI.
- The editor has an interactive scene preview, timeline, scene edits and undo support in the non-Lemo path, plus a small automated dark-frame check. It does not expose the tutorial’s Solid/Look comparison toggle or a dedicated per-shot visual review-and-fix queue.

## Practical implementation status and remaining order

1. The selected implementation target is inferred as the Creatorize 3D recreation on the right. The owner can correct that assumption.
2. The first USS + Blender path is connected to style selection, agent-directed planning, preview playback, shot fixes/undo, optional configured image-provider backdrops and final render/export. Typecheck and production build pass.
3. Next, expand the character rig, actions, props and environment vocabulary; improve rendered still review and add a Solid/Look view. Current UI still lacks the tutorial's model effort, time-limit and Ultra Edit controls.
4. Flow remains unavailable in the app. The transcript describes a signed-in Chrome session, not a documented API. A real connector would need a user-owned authenticated browser session and explicit UI control; existing image-provider APIs are the current route. Do not ask for passwords.
5. Use original scripts and designs. Do not copy the reference creator's characters, models or assets.

For an end-to-end app build, requirements are: installed/signed-in agent CLI, Blender, FFmpeg, and narration audio (Whisper is bundled/configured for timing). Optional generated backdrops need an owner-configured fal.ai/Gemini key or a working ComfyUI endpoint. Flow account access is not required by the current path and is not connected. No Meshy access is indicated by this video. The transcript reports Claude Code Opus 5.5/high effort, but the app does not directly select that model/effort; it uses the CLI's own signed-in configuration.

## Practical implication for our engine

The main gap is the scene-and-character asset library and shot-specific staging. A cinematic still with a zoom is not equivalent. To approach the Creatorize-side result, the engine needs a stable rounded character model with facial expression states, a small reusable set of physically staged environments and props, explicit portrait camera presets, and authored pose/action beats that interact with those props. A beat-based edit should cut among these sets and close inserts in time with narration. This is an implementation hypothesis from the visible output, not a claim about Creatorize's private internals.

## Limits and unresolved target choice

The reference is a desktop screen recording, and the finished animation is often a small preview inside the app. It does not expose the source scene, character rig, action curves, exact camera values, asset provenance, prompts or uncompressed final render. The frame pass can describe composition, palette, continuity and visible poses; it cannot reliably recover subtle motion or the production prompt.

The video presents two looks side by side. On 2026-12-17 the owner clarified the first target: use an original flat 2D character staged in a dimensional 3D world. This supersedes the earlier assumption that the fully modeled Creatorize recreation on the right was the target. Treat the mixed 2D/3D implementation as a technical direction, not a claim that the source exposes its exact production method.
