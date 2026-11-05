# Low poly: study notes

Source: `references/style-study/low-poly/` (YouTube short vSkxmJV0DyE, about 60 s, about the odds in a casino
drop-ball game). Learn the technique only; never reuse its script.

## What it is
- A **maths or odds explainer short** (vertical 9:16, 50-70 s) with a contrarian turn: "So this must be the worst
  ...? Well, that's what I thought, but when I did the math, I was surprised."
- **Structure:**
  1. A provocative question hook.
  2. How it works.
  3. The scary numbers (paths, percentages).
  4. The turn ("when I did the math").
  5. The real number (the expected value).
  6. Why it's designed that way.
  7. A closing question.

## The look
- **A flat teal "void" background** with no horizon. Clean 3D objects float in it: a pyramid of white capsule pegs,
  red balls, and coloured multiplier boxes at the bottom.
- **Low-poly, slightly crunchy humans** (old-console style) play the people: a streamer at a desk, a gambler, a man in
  a suit holding cash. They appear in a **split screen** (the diagram on top, the person below), or full frame in a
  dark room.
- **Data as objects:**
  - big 3D price tags ("$3", "$100") above a green neon "BET" button with a mouse cursor
  - arrows labelled "50%" curving left and right off a peg
  - a glowing yellow path tracing one route, with a big number ("51,766 (79%)")
  - tall yellow and red bars with percentages
  - a marquee-light box ("1000x")
  - a red "-$1" flying off the bet
- **Effects:**
  - neon glow outlines tracing the triangle
  - many balls dropping (physics)
  - polaroid photos sliding in
  - an occasional meme face with fire on the punchline
- **Captions:** small white words with a thin dark outline, at the lower middle, one short phrase at a time.
- **Camera:**
  - smooth glides and orbits around the board
  - a close-up of a single ball choosing a side
  - a pull-back to show the whole pyramid
  - a cut on every sentence

## How to build it in Creatorize
three.js suits this style well: the geometry is simple, emissive glow is cheap, and the ball drop only needs to look
like physics. Build a dedicated engine module rather than using Blender.
1. **Scene kit:** a teal void with soft floor shadows, plus parametric "diagram" objects:
   - peg pyramid, ball drop (seeded random-walk paths), bins with labels
   - bar chart, number counter, price tag with a button, curved percentage arrows
   - glowing path trace, marquee box
2. **Low-poly people:** a simple faceted human rig. Reuse the CartoonRig skeleton with a low-poly mesh and a
   painted-texture face, in a few poses (typing, holding cash, cheering, slumped).
3. **Split-screen layout:** a top/bottom compositor in the renderer (two cameras into one frame).
4. **Plan (one AI call):** each sentence chooses a diagram beat (show the board, highlight a path, show a bar,
   count up) using numbers taken from the script. Code animates the counts on the words.
5. **Captions:** lower middle, short phrases.
