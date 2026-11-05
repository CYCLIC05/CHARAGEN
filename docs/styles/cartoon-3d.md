# 3D cartoon shorts ("Ricks Clips" style): study notes

Source so far: `references/style-study/3GBXb8x3HEo/` (a 36-minute tutorial). Learn the technique only.

Still to add once the study queue has processed them:
- the local guide "MEGA Viral 3D Cartoon Animations" (`cartoon-3d-guide/`)
- the KXE7ZY1ymO0 tour

## What it is
- Vertical story or "what if" shorts, about 60 s long.
- **White round-headed cartoon characters** (drawn faces, stick-like limbs) in **colourful, neon-lit 3D sets**
  (purple casino rooms, game tables, arcades). It is the same family as Flat explainer 3 and Flat explainer 2.
- **Voice:** a fast, expressive narrator. The presenter uses a free Google AI Studio voice (Gemini flash TTS),
  downloads it, and drops the file into the app.

## How the app does it (from the tutorial)
- **New project:** style "3D cartoon shorts", length automatic, engine **Blender** (best quality). Under More
  settings: quality "Ultra edit", model Opus at medium effort.
- **Clean and time, then Trim silences:**
  - It removes about 65% of the gaps quieter than about -40 dB.
  - That saved 5 s on a 65 s short ("five seconds can be make or break").
  - Don't cut into word endings.
- **Build:**
  - References and a direction are optional. Set a time limit (60 min here).
  - Unlimited time can take up to 3 hours and gives the best quality.
  - Limiting the time skips some verification passes, uses up to half the credits, and is up to 4x faster.
  - The presenter recommends starting at Standard quality to try out directions.
- **Previewing a Blender build:**
  - "Solid" mode scrubs through cached clips.
  - "Look" mode renders the exact frame under the playhead.
- **Sound design:**
  - In automatic mode it finds and places the sound effects and does professional mastering.
  - A legacy mode uses your own sound effects.
  - On the reworked timeline you can move and cut clips.
- **Custom script skills:** add your own script formula as a `.md` file in Settings, and every script follows it.
- **Fixes:** select a shot, describe the problem ("the window is clipping into..."), and Apply.

## How to build it in Creatorize
- **Short term:** fork the Flat explainer 3 pipeline (as Roblox does) and add:
  - neon interior kits (casino room, arcade, game table, stage)
  - a white round-head character variant
  - saturated purple and pink lighting, with bloom on the neon
- **Long term:** a Blender EEVEE renderer for the "Ultra" look.
- **App features to copy:**
  - Trim silences dialog: Creatorize already has the button; add sliders for the percentage and the dB threshold.
  - A custom script skill `.md` in Settings.
  - Solid and Look preview modes, once Blender is available.

## Additions from the full app tour (`KXE7ZY1ymO0`, read in full)
- **The look:** toon shading with ink outlines, drawn faces, soft light, depth of field and motion blur. Full sets
  are packed with small details (a cosy forge, a war room, two armies on a field). Bright and colourful when asked.
- **The example story** (ours must be different): a "paradox" fable.
  - A tradesman sells a perfect spear to one king and a perfect shield to the other. Both armies freeze for a week.
  - "You see," both were plain iron. The last line: "And that's how he ended the war."
  - 14 shots for 46 s, so shots are longer than in Roblox (about 3 s each).
- **The build direction:** 2-3 sentences, giving who the main character is, where it happens, the mood, and
  "keep every character exactly the same in every shot".
- **Quality levels:**
  - Standard: one session builds and checks every shot.
  - Verified: adds a second review at the start, middle and end of every shot.
  - Ultra edit: several builders in parallel, a critic per shot, then a second fix round. It takes hours.
- **Export:** Blender exports take 15-50 min per minute of video. Unchanged shots are never re-rendered.
- **Every export is checked** before it's saved: full length, not black, has sound.
- **Five tips:**
  1. Start on Standard.
  2. Use a clean voiceover.
  3. Write a short direction.
  4. Check every shot against its words.
  5. Plan for the export time.

## Additions from the local guide "MEGA Viral 3D Cartoon Animations" (`cartoon-3d-guide/`, 7k words)
- **The look:** our own cast with painted faces that change on the word; dense little 3D sets full of props;
  soft toon shading with ink outlines, warm light, depth of field and glow. One clause = one shot, and the camera
  always moves.
- **Measured rules from 7 references** (31-68 s; every frame at 30 fps was studied):
  1. **Holds:** the life comes from the camera, blinks, faces and props.
  2. **Gestures land before the word:** a shrug takes about 5 frames and finishes 3-5 frames before its word. A
     "jolt" lifts the body almost half a head in 2 frames.
  3. **Faces never morph:** one half-closed frame, one closed frame, then the new face, about 2 frames before the
     stressed word. The main character gets a new face roughly every 1-2 s. The face acts, not the mouth.
  4. **The camera never stops:** it moves in about 90% of frames and creeps about 5% a second, speeding up into
     each transition. It arrives in the next shot already moving. Never handheld shake.
  5. **Transitions:** a 6-frame (0.2 s) dissolve starting on the first word of the new sentence, with both shots
     moving.
  6. **Facts are objects:** an LED counter that rolls and lands exactly on its number; a gauge needle that
     overshoots and settles on the value.
  - **Pace:** about 215 words a minute; the voice fills over 90% of the time; pauses after a sentence are about
    0.2 s, never more than about 0.33 s.
- **Script formula:** about 165 words (50 s).
  1. A hook aimed at "you" in the first sentence.
  2. The story told as your own experience.
  3. A "here's the weird part" turn.
  4. An everyday analogy built as a literal picture.
  5. A last line that loops back into the first.
  Every claim is sourced. When sources disagree, round to a safe picture ("as tall as a house").
- **Look options:** the main character can be switched to anyone in the cast. Faces can be "white" (every head and
  hand clean white, the classic look) or skin tones. There is also a "Cinema" look (soft rim light, strong depth of
  field, warm glow, film grain).
- **Faces:** 43 expressions from one master sheet, keyed down to brows, eyes and mouth and painted onto the head as
  a decal. The eyes know their lids and pupils, so they blink and look at what the character touches.
- **The build:** a director storyboards every shot (who does what on which word, face, camera move, the object for
  each number). Then 2-6 scene builders work in parallel, one file each. The director reviews a contact sheet.
  Ultra edit adds an Opus pass over every shot's stills. Walks, gestures, sits and falls are checked by rendering
  frames 1/30 s apart.
- **Seven tips:**
  1. Write for the pace.
  2. Talk to the viewer.
  3. Hook in the first seconds.
  4. Make every fact a visible object.
  5. Keep the direction short and visual.
  6. Pick white faces or skin tones for your channel.
  7. Still watch every short yourself.
