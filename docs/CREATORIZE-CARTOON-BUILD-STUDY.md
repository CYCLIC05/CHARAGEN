# Creatorize 3D Cartoon build tutorial study

**Source:** owner-supplied 1440p tutorial, 35:14.2, reviewed 2026-11-17. Eight representative frames were sampled at five-minute intervals. The visible screens and examples below are observations from those samples; this is not a frame-by-frame review of the entire recording. The tutorial's view counts and causal claims about virality are not independently verified.

## What the tutorial shows

- The creator describes a new 3D Cartoon Shorts style, a batch of example shorts, and an assistant-led build. The product flow connects project setup, narration, directions, quality selection, scene build, preview, review, and export.
- The style design is treated as an explicit kit. One screen contrasts an incorrect face morph across many frames with an instantaneous face swap on the blink. The creator's example uses an expression change timed just before an emphasized spoken word.
- Motion is measured, not described only with adjectives. The motion chart lists a brisk walk at roughly five to six frames per step, a body bob of about seven percent of head height, a sit with hip movement over three frames and knees over five, a contact bounce at frame eleven, and a jolt that raises the head by about 44.7 percent over two frames.
- The camera push curve accelerates toward the cut. This illustrates that camera timing belongs in the style kit and can be designed separately from character movement.
- The build screen accepts optional shot direction. Its example ties place, period, action, and key events to narration words. The quality selector is described as adding more build instructions at higher levels while keeping the selected model and effort unchanged. Other visible settings distinguish real footage/richer media from a fully animated cartoon style.
- In the editor, the assistant writes a storyboard, builds shots, checks rendered frames, and designs ambience. The user can watch progress live or return later. A later example shows a finished cartoon shot with a staged location, a readable character pose, and a caption.

## Current Critterize gap and changes started

Before this pass, the 3D Cartoon USS kit allowed only `idle` and `talk`; Blender repeated small head/body motion and used a linear camera push. The director had no supported vocabulary for walking, sitting, a surprise jolt, or a blink.

The active implementation now adds validated `walk`, `sit_down`, `jolt`, and `blink` actions to the 3D Cartoon kit. The Blender renderer gives them deterministic shot-local timing: a 5.5-frame gait cycle, limb swing, body bob, a three/five-frame sit settle, a frame-eleven contact bounce, a two-frame jolt, and a brief two-frame blink. The Blender camera push now uses a smooth ease into the end of each shot. The Three.js scene builder and renderer also map these actions to simple part motion and an original basic face.

The build prompt now includes quality-specific art-direction checks and encourages using supported actions when the narration calls for them. It still selects the existing agent/model workflow and renderer settings. It does not add a per-frame image critic or guarantee the tutorial's output quality.

## Remaining style kit work

1. Replace the round primitive mannequin with a small original cast kit: clear body silhouettes, stable clothing/face identity, and reusable face poses.
2. Add contact-aware prop actions and support objects in the validated scene plan. The current action verbs animate a single character; they do not yet animate a hand grasping, passing, or colliding with a prop.
3. Build story-specific reusable sets with foreground, midground, and background depth, instead of the current few generic procedural environments.
4. Add word-timed expression/action cues so a blink or jolt can land on the spoken emphasis rather than always at the start of a shot.
5. Render a representative short, inspect keyframes from each action, and adjust measured timing/scale before calling the style kit production ready.

The tutorial is a workflow and animation-measurement reference. Keep characters, scripts, assets, and scene designs original.

## Three.js baseline render, 2026-12-17

Rendered an original 6.2-second, two-shot scene with the app's offscreen Three.js renderer and CC0 KayKit rigged character assets. Six deterministic keyframes were inspected. The renderer can load a reusable rig, play its walk/hit clips, dolly the camera, and compose a vertical scene from timed shot data. The current benchmark still has primitive background dressing, awkward/cropped character framing, limited lighting depth, and in-place character movement rather than a path or prop contact. This is a baseline, not a representative finished animation or quality-parity result. Review output was kept outside the project tree under the session workspace.
