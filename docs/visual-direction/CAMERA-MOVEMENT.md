# Camera movement

Movement should clarify what the audience should notice or how the relationship changes. A pan can reveal or follow laterally; a dolly/push changes distance; a truck moves laterally through space. A fast move is not automatically more exciting. Plan a move's start, direction, and intended end view, keep its pace smooth, and leave the audience time to read the result.

## Current 3D Cartoon Shorts support

- Framing presets are `wide`, `medium`, `close`, and `two-shot`; explicit position and target are also accepted by USS.
- `push` eases the camera toward its target. Its optional `push` value is a fraction of the camera-to-target distance from 0 to 0.15; the default remains the renderer's existing subtle 0.08 push.
- `truck` eases a small lateral camera-and-target translation to create a reframe/parallax move.
- `static` holds the camera in place for precise contact, delicate action, or a deliberately steady image.
- An optional focal length (`lens`, 20–100 mm) changes the perspective framing.
- `camera.path` accepts 2..12 ordered world-space position/target keys timed in seconds from the shot start. It begins at zero, ends at the shot duration, and smoothly interpolates through the keys in both preview and export. Do not combine a path with preset or explicit framing, push, or truck settings.

This adapter does not implement automatic subject tracking, direct pan/orbit controls, a crane, or a dolly zoom. A fixed camera path is not a follow-camera: its world-space keys must be authored by the director and do not react to a moving character. If the story needs another viewpoint, use a supported cut or camera preset. Keep moves modest; a complex character action usually reads better with a steady camera.
