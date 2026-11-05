# Flat explainer 2: study notes

Source: `references/style-study/flat-explainer-2/` (YouTube short 7bkP_oiFCQ4, about 45 s; transcript plus frames every 2 s).
Learn the technique only. Never reuse its story (the thief who mails wallets back), its characters or its lines.

## What it is
- A narrated "clever crime / hidden trick" story short, 40-60 s, vertical 9:16, in a toon-shaded 3D look.
- **Story shape** (the same family as Flat explainer 3):
  1. A strange habit in sentence one ("A pickpocket stole a wallet every day, and mailed it back").
  2. The world reacts (the newspapers, the police, the public), escalating with numbers ("100. 200. 300.").
  3. "Then, one Sunday night...": the big event.
  4. "You see,": the reveal of the method, step by step.
  5. A short, cold closing number ("300 families robbed in one night.").

## The look
- **Characters:**
  - White bean or round heads with simple drawn faces: half-closed smug eyes, thin moustache, meme-like grins.
  - Thin black stick limbs with white cartoon gloves; round black shoes.
  - Clothes and hats as chunky toon shapes: trench coat, fedora, police cap.
- **Sets:** rich miniature-diorama sets with lots of dressing.
  - Old European town streets with shop awnings, a red pillar postbox, cobbles.
  - A cluttered workshop desk, a police station with a corkboard of wanted posters.
  - A church clock tower under a big moon, cosy houses at night.
- **Inserts:** documents fill the frame and are readable (a newspaper front page, an ID card with an address, a
  calendar page, a key pressed into soap).
- **Light:** warm daylight for the setup; deep blue moonlight with warm windows for "one Sunday night". Soft
  depth of field, a gentle vignette and grain.
- **Captions:** one or two words at a time, small, white with a dark outline, centred slightly below the middle.
- **Camera:** about one shot per line (roughly 1.5-2.5 s), cutting on words; slow push-ins, close inserts on
  objects, a high establishing shot over the town for the big night.

## How to build it in Creatorize
It is very close to Flat explainer 3. Build it as a **fork, like Roblox**: its own `electron/flat2.cjs` pipeline and
`styles/flat-explainer-2/` folder, sharing the FlatEngine renderer.
1. **Character:** a "bean head" variant of `CartoonRig`: a white ellipsoid head, a painted face set (smug,
   moustache, grin, shocked), stick limbs and gloves. Add a `head: 'bean'` option rather than a new rig.
2. **Sets:**
   - a vintage town street (awnings, postbox, cobbles)
   - a workshop desk
   - a police office with a corkboard
   - a clock tower with a moon backdrop
   - a night street of houses
   Reuse the kit3 props where possible.
3. **Inserts:** reuse the readable story objects (newspaper, letter, certificate, calendar, key, map) at
   full-frame size, and add an `id-card`.
4. **Post look:** stronger vignette, film grain and depth of field than Flat explainer 3, plus a cooler blue night
   grade.
5. **Captions:** 1-2 words, centred at 55% of the height.
6. **Plan prompt:** the five-part shape above, one shot per line, and an insert for every key piece of evidence.
