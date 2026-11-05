# Flat explainer 3: scene model, process 2

The AI writes a compact beat plan. Code stages and renders it. The owner uses app buttons.
STYLE.md is the direction sent to the AI. `electron/flat3.cjs:menuText/planPrompt` is the authoritative
schema and capability menu; do not copy an invented menu into a prompt.

## Budget and workflow
1. Optional script call. Skip it for supplied narration.
2. Import voiceover, clean and align locally with Whisper.
3. One plan call: story beats, consistent cast/places, cue words, actions, reactions, justified framings.
4. Compile locally. Reject explicitly missing capabilities; do not quietly claim a replacement is equivalent.
5. Inspect the preview and run the local framing check, including rendered transition frames.
6. Rebuild the saved plan locally for code/camera changes; use the AI edit only for changed story direction.
7. Mix and export locally. Existing projects are never regenerated automatically by a software update.

## Implemented plan fields
- `unavailable`: missing essential capabilities, as strings. A nonempty list stops the build with an explanation.
- `cast`: id, name, body palette key, hat, accessories, hair. At most four principals.
- `places`: id, kit, light, sign, objects. Object fields: id, type, text, slot.
- `shots`: place, from, beat, who, framings, faces, acts, events, lines.
- `beat`: one sentence describing the visible change and its meaning.
- `who`: id, mark, act (`stand` or `sit`). Coordinates come from kit marks.
- `framings`: at, move, on, join (`auto` or `cut`), purpose. At is the arrival word, not the start of a flight.
- `faces`: at, who, face. Give an initial expression and meaningful subsequent changes.
- `acts`: at, who, act. Walking and running name destination marks.
- `events`: at, object, do. Repeat entries for repeated events.
- `lines`: who, from, to (inclusive). Only quoted dialogue, not general narration.

All from/at/to values are zero-based word indices. Shots end at the next shot's start; the last
ends with the voiceover. A shot can end for place/time or changed staging, without forcing every reframe into a new shot.
Keep marks consistent across continuous action. Unchanged staging can use several framings within a shot.

## Actual capability boundary
Four kits exist: town-street, house-bedroom, front-room, office. They use two underlying set builders.
The generated menus list real marks, slots, objects, faces and gestures. This is not a 12-kit library.
Story objects occupy slots; there is no general hand attachment, handover, digging, lying-down pose,
cutaway builder, or arbitrary custom geometry. A hold gesture does not hold an object automatically.
Open rotates the entire object, not a hinged lid. Do not promise an interaction that is absent.
Additional kits and interactions must be implemented and rendered before the menu advertises them.

## Camera implementation
`electron/camera-motion.mjs` evaluates exactly the same path for preview, export and local checks.
There is no extra automatic push during holds. Quintic easing has zero velocity and acceleration at the endpoints.
The compiler derives transition length from distance, angle and lens changes. It reserves reading time,
checks samples along the whole route against bounds and obstacles, then chooses a glide or a cut.
Push-ins are small authored moves. Tracking translates the camera with the actor when timing and clearance permit.
Unsafe optional motion becomes a hold. These choices are recorded in `flat.cameraDecisions`.
The local policy limits are engineering starting points in CAMERA_LIMITS, not measurements of the source films.

## Verification and its limits
The geometry check samples the actual camera and actor positions at 0.1-second intervals and at transition
quarter points/endpoints. It checks camera bounds/collisions, subject visibility, head margins, size and captions.
A face visible in a different framing does not excuse a bad current framing.
The Check button also saves actual renders at camera changes and expression cues, with a manifest for inspection.
This is a diagnostic, not a guarantee: coarse bounds do not capture every hand pose or moving prop,
and geometry cannot judge story clarity, appealing acting, exposure or whether text is readable on a phone.

Review every beat with sound and muted. Check the start/middle/end of each move, not only flattering stills.
Rebuild locally for mechanical fixes. Request an AI edit only when the planned story itself needs changing.
