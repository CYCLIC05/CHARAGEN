# Roblox story shorts: study notes (priority style 2)

Sources in `references/style-study/`:
- `u2qK-o1hiRY/`: "Opus 5.5 + Three.js = MEGA Viral 3D Roblox Animations", 27 min. Read in full, sheets 0-4.
- `GVIk1R2lsGM/`: "MEGA Viral Roblox Animations in Minutes". Add its notes when it has been processed.

Learn the technique only. Never copy their stories, characters or lines, and never use real Roblox assets or logos;
our characters are our own blocky figures.

## The story formula (always the same)
1. **The rule, in sentence one:** "In this world, if you touch water, you turn into a fish." Test the rule: it must
   involve an everyday act, and a cost you can SEE on a blocky character.
2. **The size, in 1-2 lines:** "One drop, a goldfish. A full bath, a shark."
3. **The gags:** 3-5 lines of the world calmly coping with the rule, from small to absurd. Every line is a new
   picture.
4. **The hero:** always a name and an age ("12-year-old Max"), and the extreme case of the rule.
5. **The turn:** "Then one Monday…". The story starts here, with short dialogue.
6. **The last line:** 2-7 words, deadpan, nothing after it. No moral, no question. It just ends and loops.
- **Length:** aim for 45 s, about 195 words. Keep the estimate under 50 s, because the voice comes back 3-10 s
  long.

## How the app makes it (all by clicking)
1. **New project:**
   - Style "Roblox story shorts", vertical 9:16.
   - Story: "Claude writes it", with only the one-line rule as input, in "Narrated story" mode.
   - Length 45 s, and a name.
2. **Script:** Claude writes it in the formula, with a shot note under every line.
   - It uses tags: [MODE] [CAST] [SETS] [RULE], and [SHOT] notes per line.
   - It also states the twist.
   - The script view has "Make the voiceover", "Rewrite with Claude" and "Copy for TTS".
3. **Voiceover:**
   - Tabs: My recording, ElevenLabs, Fish Audio, Local voice. The style's voice is Fish Audio "Roblox rant",
     model "Drama 3".
   - Settings: a speed slider, and pause between sentences (Short / Natural / Long).
   - It shows an estimate before you click: duration, words, characters, cost.
   - "Clean the audio and time the words" stays on.
   - Cleaning cuts the long pauses, and the style's tighten squeezes the gaps between words. A 73 s raw voice
     became 56 s.
4. **Build direction, always five parts:**
   1. **Sets:** list every place exactly ("a rainy street, a school hallway with ceiling sprinklers, Max's bedroom
      with a goldfish tank, inside the tank").
   2. **Look:** the hero's one fixed look ("Max, yellow raincoat, umbrella").
   3. **The gag:** how it reads on a face, plus an on-screen counter ("the nose shoots out, a foot counter on
      screen").
   4. **Where the punches go:** zoom plus a vine boom on 3 named lines only.
   5. **The last shot, written as a picture.**
   - Build settings: Standard quality, 30-minute limit, then Start build.
5. **The build:**
   - It reads the timed words and plans one line = one picture, with every cut on a word.
   - Sets and cast are written in one go: 37-43 shots for about 55 s.
   - It renders a still of every shot and checks it: does the face read, does the picture match the line, is
     anything in the way.
6. **Check:** one sheet of all the stills, each with its time and words. Ask four questions:
   1. Does the face read?
   2. Is the caption clear of the face?
   3. Is the gag (number or label) visible?
   4. For the last 3 shots: does the hero act his line, and can you see the payoff?
7. **Fix one shot:** set the scope to "This shot", say what's wrong and what you want, then Apply. It takes about
   1.5-3.5 min and re-renders only that shot.
   - Common fixes: an empty shot, a camera sliding across a blank wall (use a hard cut instead), the payoff cast
     cut out of frame, a big monster's head out of frame.
8. **Mix** (18-28 cues, -14 LUFS), then **Export** 1080x1920 at 30 fps with captions.

## The look
- **Characters:** blocky figures in the classic style.
  - A cube head with a drawn face: big round eyes with pupils, thick brows, smirks, a wide open mouth, tears.
  - A rectangular torso, arms and legs; clothes as flat colour blocks (hoodie, raincoat, striped shirt, tie);
    blocky hair or a cap.
  - Transformations keep the face: a fish body with the person's face, a long nose, a grey beard.
- **Sets:** bright, sunny and clean. Suburban streets, houses, a school hallway with lockers, a living room,
  kitchen, pool, car lot, fire station. Smooth plastic shading, soft shadows, saturated colours.
- **Text:**
  - captions in white bold with a black outline, near the TOP of the frame (keep them off faces)
  - big counters and labels in the scene ("8:01", "140", "20 FEET", "31 KIDS")
  - a two-line purple label for comparisons ("MIA: SHOWERS / MAX: STORM")
- **Camera:** about 0.7 shots per second (one per line), close faces for reactions, wides for gags. On the 3
  punchlines: a quick zoom plus a vine boom.

## What Creatorize needs (build plan)
1. **A blocky-character rig** in three.js: box parts with joints for walk, run, point, shrug, sit, fall, cry and
   hands up.
   - The face is a canvas texture on the head's front: our own expression set in a Roblox-like drawn style.
   - Hair, cap and hat blocks. Body-swap variants (fish, giant nose, beard, tiny or huge scale).
2. **Bright sets:** street, house exterior, school hallway, living room, kitchen, bedroom, pool, shop, fire station.
   Plastic materials, sunny light, soft shadows, no ink outline.
3. **A scene plan (one AI call)** using the formula and the five-part direction; one shot per line.
4. **Overlays:** top captions; in-scene counters and labels; zoom plus vine boom on marked punch lines (the sound
   cue is already in `flat-audio`).
5. **Checks:** face in frame and big enough, caption clear of the face, payoff cast in frame for the last shots,
   big subjects' heads in frame.
6. **Voice:** a Fish Audio provider already exists. Add a pause setting (Short/Natural/Long) and a pre-click
   estimate (duration, words, characters, cost).

## Additions from guide 2 (`GVIk1R2lsGM`, read in full, sheets A-B)
- **Why it holds people:** (1) the hook IS the rule, in line one; (2) every line is a new gag and a new picture,
  about one shot per second, cuts on words (31 shots for 31 s); (3) almost every cut is a face reacting; the
  narrator stays deadpan; (4) 40-51 s, ending on one short line that flips the rule, so it loops.
- **The turn lands near the middle,** every time ("Then one Tuesday", "But one day", "And then one morning").
  After it, short dialogue: one line each, and the calm one always wins.
- **Script tips:** rule before second 5, sized in 1-2 lines; every sentence filmable (6-10 words, often fewer);
  3-5 gags, small to absurd, the last the craziest; hero with a name, an age, the extreme case; exact numbers, not
  adjectives ("nine presidents", "40 straight minutes"); decide the ending first and plant a harmless version of
  it in the gags; 150-220 words (35-52 s); read it aloud and split any line you trip on.
- **Picking an idea:** an everyday act (lying, crying, yawning, sneezing, laughing, "I love you") plus a cost you
  can SEE on a blocky avatar (float, vanish, shrink, teleport, swap). Then "how would the world calmly adapt?" =
  the gags; write six, keep three to five. Use the format, never someone else's premise.
- **Look, six things:**
  1. Blocky six-part avatars with a flat face drawn on the head.
  2. Game-like sets: a school hallway with lockers (in almost every one), classroom, bedroom, living room,
     kitchen, street, park. Bright colours, soft shadows, a little glow.
  3. Camera close: face and shoulders or waist up, often LOW looking up. Never fully still: a slow push-in or
     pull-back on every shot.
  4. Faces change on the words, a new face every 1-2 s. The hero stays deadpan while everyone around him reacts big.
  5. Captions white, bold, rounded, a few words at a time, in the top fifth, never on a face.
  6. Sound: a vine boom on 5-10 punchlines per short, never two in a row; pops and whooshes under gags.
  7. No dead air: the voice is tightened; narration runs about 250 words a minute.
- **Horror variant:** the same sets at night (blue lockers, purple and pink light), low angles under the monster,
  camera shake and whip blur on scary beats, captions with no punctuation and one word in capitals.
- **Counters:** green numbers ticking over characters' heads (days, height, age), plus a short label ("SUP").
- **Remake from audio:** "I have a voiceover", drop the file, Clean and time (cuts dead air; a 31 s short), then
  a direction listing places, the hero's look, how big each gag gets, faces, and the last picture. Standard
  quality, 30-minute limit; the build took 5 min 23 s, 31 shots, 8 vine booms. The layout check left two notes
  (head cut when the camera follows someone floating up), accepted because the floating IS the joke.
- **Fix:** shot 23 showed only the bully's shoes; scope "This shot", "show his scared face pressed against the
  ceiling, camera close", about a minute, before/after shown. Then Mix (22 cues, -14 LUFS) and Export (4.6 s).
- **From scratch:** one line ("every time you blink, you swap bodies with the closest person"); Claude writes
  with tags `[MODE] narrated lead, first person | twist: ...`, `[CAST] ...`, `[SETS] ...`; voice Fish Audio
  "Roblox rant", Drama 3; build direction lists sets, the hero's look, "a white flash, a quick zoom and a vine
  boom on each swap", and the last beat. Build about 8 minutes.
