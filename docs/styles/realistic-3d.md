# Realistic 3D shorts ("3D informational"): study notes

Source: `references/style-study/XM2nVgtRpuk/` (a 52-minute course; transcript plus frames every 10 s). It shows five
builds made from the original audio of viral "how X is built" shorts. Learn the technique only, and write our own
scripts.

## The format
- **Vertical, 60-75 s, one line = one picture** (40 shots for 72 s).
- **The formula:**
  1. A simple action and a promise in line one: "If you dig a hole in your yard and build your house on top, you
     have a basement."
  2. Then **problem, fix, problem, fix**: "But the house sinks... So you pour a wide strip of concrete... This is a
     footing."
  3. Every fix is **named on its word**: "This is a sump pump."
  4. It is told to "you", so the viewer is the builder.
  5. It ends with "Congratulations, you have built a basement."
- **One single thing grows through the whole film** (one house, one hole, one cave), like a time-lapse. The same
  model appears in every shot; never a new house per shot.
- **A cutaway, "like a cake cut open from the side"**, shows the ground under the house: brown soil layers, blue
  water, red clay tunnels.

## The look
- Clean, realistic 3D: a real sky, PBR materials (concrete, soil, gravel, steel, water), soft daylight.
- **The signature move:** when the voice names a part, that part turns into a **see-through green x-ray glow on its
  word**, then fades back.
- **Camera:** one calm move per shot (slow push-in, orbit, rise out of the ground, pull-back), eased in and out, and
  never stopping.
- **Captions:** short phrases, a few words at a time, burned in.
- **Alternative look ("global style key"):** a bluish infinite grid with the object showcased in the middle.

## How the app does it
- **Style and engine:** "3D informational", rendered in **Blender**. The app installs Blender and the user never
  opens it. Vertical or wide.
- **Steps:**
  1. Drop in the voice, then Clean and time (14 s, local).
  2. Build with a plain-words direction that lists every picture in order, plus "flash each named part green on its
     word".
- **Quality levels:**
  - Standard: fast.
  - Verified: checks the start, middle and end of every shot, and fixes them.
  - Ultra: adds a Google Flow reference pass for key shots, then rebuilds them in real 3D.
- **Time limit:** Unlimited, 20, 30, 45 or 60 min.
- **The "Storyboard" feature:** before the build, it makes 5-7 reference stills with Google Flow (on the user's free
  credits) from a global style key, and the user picks some to lock the look.
- **Model:** Opus at low effort is preferred, for its spatial reasoning.
- **Check four things:**
  1. Does every shot show the words as they're said?
  2. Does the green land on its word, and fade?
  3. Is it the same house the whole time?
  4. Does the camera keep moving, with nothing blocking it?
- **Fix:**
  - Click an object in the preview, choose "this object" or "whole shot", describe the change, and Apply (about
    2 min).
  - Edits are listed with a before and after and can be reverted with one click.
  - "?" asks a question without changing anything.
- **Finish:** Mix, then Export 1080x1920 with captions (about 8 min). Several builds can run at once.

## How to build it in Creatorize
- **Engine:** Blender (EEVEE) as a second renderer is the right long-term path; see "Rendering engines" in
  `docs/REBUILD-PLAN.md`.
  - A three.js prototype is possible: a PBR material set, a cutaway ground block with strata, and the green x-ray as
    an emissive, transparent override material.
- **Scene model:** an **assembly**, so the "same house" rule holds by construction.
  - One persistent model made of named parts.
  - Each part has `appearAt` (a word), an `animation` (pour, drop, rise, slide in, dig out) and `highlightAt` (a
    word: the green x-ray).
  - Shots only choose the camera move and which parts are visible.
- **Plan (one AI call):** a parts list plus a camera move per line. Code times it all to the words.
  - Parts come from a library: walls, slab, footing, pipe, gravel, pump, soil layers, water, rebar, tar coat, fan,
    window, stairs.
