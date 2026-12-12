# 3D Documentary style kit

Status: experimental. Target: sourced, narration-led 16:9 documentaries that combine archival evidence staged as physical objects with cinematic 3D reconstructions.

## Visual language

- Open and return to a dark, tactile archive table: photographs, maps, letters, reports, newspaper clippings and labels are separate physical pieces with visible paper grain, curled edges, ink, pins, shadows and shallow depth of field.
- Let a camera move across one artifact and carry the viewer into a 3D reconstruction of the place or event it documents. The desk and the reconstruction should feel like parts of the same film through matched shape, light, camera direction and sound.
- Reconstructed scenes use grounded scale, period-appropriate architecture, textured materials, restrained atmosphere, motivated key/fill/rim lighting and deliberate cinematic camera paths. Favor readable silhouettes, a clear focal subject and purposeful foreground/midground/background layers.
- Use close details, wide establishing views, overhead evidence maps, low tracking moves and slow push-ins. Every cut must add evidence or explain a change in scale, place or time.
- Use a restrained palette: charcoal, ink black, aged paper, steel blue, warm practical lights and selective amber/red only when the story supports it. Avoid generic sepia overlays and constant darkness.
- Use human figures only when needed to explain an event. Keep identity and clothing continuous across shots; use appropriate rigged or supplied 3D assets, purposeful poses and readable blocking. Do not accept featureless mannequins as finished character work.
- Keep on-screen labels short, legible at 1080p, and attached to a visible source, date, location or map. Credit archival materials in-film and in a source list.

## Evidence and asset rules

- Research factual claims before writing the narration. Keep a source record for each claim and asset, with URL, creator/institution, date and licence/public-domain status when known. Do not invent citations or imply a generated image is an archive photograph.
- Use real archival photographs, maps and documents only when their source and reuse status are recorded. AI-generated images may fill illustrative set, prop, texture or atmosphere gaps, but must not be presented as documentary evidence.
- Reconstructed buildings, people and moments are visual interpretations. Preserve uncertainty in the narration and mark illustrative reconstructions where viewers could mistake them for original footage.
- Keep generated and imported assets in the project, version them, and reuse a character/location model across relevant shots.

## Shot-plan contract

Each shot must specify: narration span; purpose; mode (`archive_table`, `map`, or `reconstruction`); factual claim/source IDs; required assets; location/time; cast and stable character IDs; action and pose; camera framing/move/focus; lighting; sound cue; and transition. Reject unsupported assets or actions explicitly. Use the shared scene specification and engine capability checks; do not rely on a free-form prompt to guarantee continuity.

## Build and review

1. Build from the reviewed script and word timing. Research/source records and narration are part of the project.
2. Plan a mix of archive-table evidence and 3D reconstruction shots; avoid one repeated view for an entire film.
3. Preview a storyboard and representative frames before a full-resolution render.
4. Inspect every shot for evidence/claim alignment, historical plausibility, composition, asset visibility, character identity, camera movement, legibility and continuity.
5. Repair weak shots and preserve undo history. Render proxy first; render the final 1920x1080 master only after review.
6. Mix narration, restrained effects and music only when appropriate to the brief. Keep voice intelligible and preserve requested pauses.

## Current app limits

The app defines a version-1 shot-plan contract in `electron/documentary-spec.cjs` and can build a film from a reviewed script without a prebuilt folder. When Blender is installed, it renders a plate for each visual mode; the Three.js renderer animates the camera over those images. These generic scene plates are a quality prototype, not the reference quality: they do not provide custom cast assets, scene-specific geometry, or animated Blender scenes. Script research/source review, credited archive-asset acquisition, and documentary shot-level fix/undo are not yet implemented. Never treat a procedural paper/map plate as historical evidence.
