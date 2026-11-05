# MS Paint explainer: study notes (priority style 1)

The source is `references/style-study/paint-explainer-guide/`: `transcript.txt`, frames every 10 s and sheets 0-3. It is
the guide "How To Make Viral Paint Explainer Videos With AI With $0". Learn the technique only; never copy that
video's stories, characters or drawings.

## What the style looks like
- **Format:** usually long form (2-15 min), 16:9 wide frame. It works for vertical shorts too.
- **Look:** the satirical Microsoft Paint look.
  - Flat colour fills with wobbly black outlines.
  - Simple backgrounds: a light-blue sky, grey mountains with white snow caps, a plain white page, a deep-ocean
    gradient, a starry black sky, a flat map (blue sea, green land).
- **Characters:** round-headed stick people with coloured clothes and gear (climbing suits, backpacks, goggles).
  - Big readable faces: scared, shivering, sweating, crossed-out eyes when dead.
  - They are reused across the whole video, with a few variations.
- **Text:**
  - a small chapter title in capitals at the top centre ("GREEN BOOTS", "THE DEATH ZONE")
  - names and dates in bold yellow comic lettering with a dark red or black outline ("MAY 1996")
  - warning words in red ("NO OXYGEN", "AVALANCHE!")
  - big numbers on a white page ("2014", "170,000 years")
- **Real photos:** web photos of the real people and places, in a white frame with a yellow caption over the
  picture. They make the video feel documentary and help it stay monetised.
- **Diagram props:** arrows, an hourglass, the sun and Earth with labels, a red X over a mountain, rain clouds
  (grey with blue strokes), question marks, meme faces, a fingerprint.
- **Motion:** mostly still, drawn frames that change on each sentence. Elements pop in, characters walk, shiver or
  collapse, rain falls, and the camera makes gentle pans or zooms.

## How the app makes it (the presenter's workflow, all by clicking)
1. **New project:**
   - Name the video (or paste a title and let it research).
   - Pick a channel (or "No channel").
   - Add a voiceover now or later.
   - Choose the look: hover to preview it, then pick "MS Paint explainer".
   - Choose a length (e.g. 10:00).
   - Story: "I have a script", or let the AI research and write it.
2. **Script:** research across several sources, then a second agent checks facts and consistency, then a
   "humanizer" pass.
3. **Voiceover:**
   - My recording, ElevenLabs, Fish Audio, a free local voice, or Google AI Studio (free, expressive), downloaded and
     imported.
   - Then "clean and time": a local transcription model times every word.
4. **Build:**
   - Optional direction (e.g. "make backgrounds unique and detailed but not overdone; don't duplicate characters;
     visually verify your work").
   - Start build.
   - Claude draws backgrounds and props itself, as code, with no image generation. That keeps the cost tiny.
   - Only the stick-figure character sprites come from a cheap image model. Each is made once and reused.
   - Real photos are fetched from the web.
   - A visual verification pass checks rendered frames.
5. **Fix:** click any element in the preview, say what to change ("a completely different climber"), and it redraws
   just that one.
6. **Sound, then export.**
7. **Routines (autopilot):**
   - A node graph: topic finder (paste a channel handle and it reads the public videos) → format (style + length)
     → script → voice → build → quality check → render.
   - It comes with templates and can run on a schedule.

## What Creatorize needs for this style (build plan)
1. **A 2D "paint" renderer.** A canvas engine, not three.js, drawing a scene spec:
   - background presets (sky + mountains, white page, ocean gradient, night sky, map, room)
   - prop builders in a Paint style (wobbly outlines, flat fills): cloud with rain, mountain, arrow, hourglass, sun,
     planet, X mark, question mark, sign, house, tree, boat, map pin and more
   - text layers: chapter title, yellow callout, red warning, big number
   - framed real photos
2. **Characters.**
   - Draw them procedurally in a Paint style, reusing the 2D pose and face library in `src/flat/character.ts`
     (poses, expressions, hats), with flat fills and black outlines. That costs no image credits.
   - Optional: an image-model sprite per main character, made once and cached per project.
3. **Real photos.** At build time, search Wikimedia Commons (free, no key) for each `photo` request, then cache the
   file and its licence/credit in the project folder.
4. **Scene plan (one AI call), like Flat explainer 3.**
   - Per sentence: background, props with positions, characters with pose and face, text callouts, photo requests.
   - Word numbers say when each element pops in.
   - Code validates the plan and builds every frame.
5. **Motion:** elements pop in on their word, light idle motion (bob, rain, shiver), and a slow pan or zoom.
   Cut per sentence.
6. **Element-level fix:** clicking an element in the preview sends just that element's spec to one AI call.

Check it the same way as always: render frames, compare them with sheets 0-3, and run the tests.
