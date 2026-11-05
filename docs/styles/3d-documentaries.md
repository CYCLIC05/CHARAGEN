# 3D documentaries ("3D reconstruction"): study notes

Source: `references/style-study/documentaries-3d-guide/`, the local guide "Insane 3D Documentaries For $0" (6.9k
words). It refers to a new channel whose first upload reached about 2.5 million views in 3 days. Learn the technique
only; our topics, scripts and scenes must be our own.

## What it is
- **Long form, 16:9, 10-15 min (over 8 min for mid-roll ads).** A real, well-documented event or disaster
  explained as a 3D reconstruction: a bridge collapse, a ship collision, an aircraft incident.
- **Why it works:** a real story people keep watching for, plus a reconstruction that makes it easy to follow.
- **Topic prompt** used in the video: "a recent real-life event or tragedy that is well documented with lots of
  resources, for a 15-minute 3D reconstruction documentary." Check that YouTube already shows interest in it.

## The look
- **"Clay render diorama":** it looks like a Blender scene with textures switched off. Everything is white or light
  grey clay (terrain, buildings, bridges, ships, planes), with soft studio light and ambient occlusion.
  **Colour is reserved for the story**: red for the failure point, the danger and the path of the ship.
- **Real 3D models** of the planes, ships and machines, fetched from the web (free models).
- **Real maps of the places**, rendered as clay terrain or flat map planes with labels.
- **Real photos and archive footage** in clean frames, often with a pull quote beside the photo ("When I was
  lying on the floor, I could feel the aircraft was plunging..." with a name and role).
- **Labels and callouts** float in 3D: names, times, speeds.
- **Camera:** slow, smooth cinematic moves around the diorama; close-ups on the key detail; the collapse or
  impact shown with particles and effects.

## How the app does it
1. **New project:**
   - Title ("What really happened to ...").
   - Style "3D reconstruction" (hover shows a preview), length 15 min, the topic as the story.
   - Claude researches across many sources, a second agent fact-checks the sources, and a humanizer pass rewrites
     the result. About 4 minutes.
2. **Voice:**
   - ElevenLabs, Fish Audio or a local voice, or your own recording.
   - The free trick: Google AI Studio, Gemini flash TTS, 2000+ voices ("English, masculine, medium pitch"), paste
     the script, download.
   - Here the TTS ran longer than planned, which is fine as long as the video is over 8 minutes.
   - Use this recording, then Clean (local transcription, about 30 s).
3. **Build:**
   - The style works with no direction at all.
   - Extras (checkboxes): **extra depth and props** (more assets, models and scenes), **higher attention to detail
     and animation**, **extra verification layer**.
   - It builds scene by scene and visually verifies each one. The real-time preview can be scrubbed while it
     builds.
   - A 15-minute build is long (over 30 min just for the first 2.5 min of video in the demo).
4. **Thumbnails:**
   - The Thumbnails tab has a master board plus one board per video: an infinite canvas with prompt nodes and
     reference images.
   - Ask Claude to deconstruct a reference thumbnail into a "global style key" (for example "clay render carway
     diorama, colour reserved for the story"). Paste it at the end of every prompt.
   - Make 3 prompts, generate them (paid image API), "Use as thumbnail".
5. **Fix:** select a scene and say "make the collapse more visually engaging, more particles and effects, fix the
   collision between the ship and the bridge".
6. **Routines:** a node graph that runs on a schedule.
   - Channel reference: studies a channel's style, thumbnails, topics and titles, then researches a topic it hasn't
     covered.
   - Style node:
     - real photos and footage on/off, up to 4 images per minute
     - 3D models from the web
     - real maps of the places
     - the extras checkboxes
     - a global style key
   - Writing style, voice, build, thumbnail (a diffusion model is advised) and upload nodes.

## How to build it in Creatorize
- **Reuse the 3D informational assembly engine** (`src/build3d/engine.ts`) with a **clay look**:
  - all materials become white or light-grey clay; parts marked `accent` keep a red colour
  - studio light and a soft grey backdrop
- **Overlays:** real photos from Wikimedia Commons (reuse `paint.cjs` `fetchCommons`) in white frames, with an
  optional pull quote and attribution; title and date cards; 3D callout labels.
- **Long form:** chunked planning like SCP. One AI call per ~2.5 minutes of narration, each returning parts to add
  and remove, overlays, and camera shots for that stretch.
- **Assets (later):** free 3D models (e.g. Poly Pizza, CC0), with a clay box fallback.
- **Settings to expose** (as in the reference): real photos per minute (0-4), use web 3D models, use real maps,
  extra depth, higher detail, extra verification.
