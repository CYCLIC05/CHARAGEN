# SCP: study notes

Source: `references/style-study/scp/` (YouTube video Hv8l6bzApsI, long form, about 16 min; a horror "anomaly
file" story). Learn the technique only.

SCP Foundation content is CC BY-SA. Any script based on an SCP article must credit the article and its authors, and
must not copy another channel's narration.

## What it is
- **Long form, 16:9, 10-20 minutes:** a dark story narrated like a case file.
  - It opens on a dramatic historical incident ("November 28, 1952 ... 40 agents ... watched and waited").
  - Then it reveals the anomaly and follows the investigation, the expeditions and the containment.
- **Tone:** dry, darkly funny narration over grim events, dialogue read in character, long build-ups.

## The look
- **2D flat vector illustration** with soft gradients and angular cut-out shapes.
  - Muted dark palettes (forest greens, slate blues, deep purples).
  - **Red is the accent** for danger and blood.
- **Characters:** semi-realistic angular figures (soldiers in gear, scientists in lab coats with ID badges, robed
  cultists, office workers). Animation is limited, cut-out style: head turns, arm moves, blinking.
- **Monsters:** fleshy red creatures with many eyes and teeth, revealed slowly.
- **Sets:**
  - a mansion at night with lit windows, dark forests, an aerial map of a town, a green countryside panorama
  - labs and control rooms with monitors, offices, an auditorium, containment cells with a restraint chair
- **Documents and screens as inserts:** a hand holding a file, a green terminal map, a classified dossier on a
  desk.
- **Motion:**
  - slow parallax pans and push-ins on still illustrations
  - light flicker, particles (embers, dust)
  - occasional limited character animation
  - long holds of 5-15 s per picture
- **No burned-in captions** (long form).

## How to build it in Creatorize
- **Renderer:** a 2D layered "vector diorama" engine (canvas or SVG).
  - Background, mid and foreground layers with parallax, and gradient fills.
  - A small rig of cut-out characters (head, torso, arms) with expression swaps and blinking.
  - It can share code with the MS Paint 2D engine (`src/paint/engine.ts`): the same scene-timing model, with a
    different drawing kit.
- **Characters:**
  - Parametric angular figures: body type, plus an outfit (soldier, scientist, cultist, office worker, hazmat).
  - Drawn as vector polygons with a two-tone shade.
  - Monsters are built from parts (body blob, eyes, teeth, limbs).
- **Sets:** a library of 15-20 illustrated backdrops drawn in code (forest at night, mansion, lab, control room,
  office, cell, corridor, town aerial, countryside, auditorium). An optional image-model background per scene can
  come later.
- **Plan:** one AI call per ~2 minutes of script. For each paragraph it chooses the backdrop, characters, poses, a
  document insert, and a camera pan or push. Long form needs chunked planning to keep each call small.
- **Sound:** a dark ambient drone bed, room tones, and stings on reveals (extend `flat-audio.cjs`).
