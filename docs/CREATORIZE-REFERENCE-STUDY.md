# Creatorize reference study — g russ video x1uKVjBx5Co (recreated 2026-11-13)

Study basis: public YouTube video https://youtu.be/x1uKVjBx5Co by "g russ" (Creatorize's creator),
"Stasi and Wolfgang Templin" documentary build, 27:18 runtime, downloaded temporarily at 720p60
(frame samples every 10 s, s_001..s_164). Download and frames deleted after study per owner rules.
This is technical study of a public product demo — no assets, characters or scripts are copied.
The earlier version of this file was deleted in the 2026-11-06 clean slate; this recreation
contains only what was observed in this session's study.

## 1. The product model (most important finding)

The app is an **agent harness around the user's own Claude**, not a closed render engine.
Pricing slide states: "Creatorize app (Windows + Mac): your own Claude makes the video."
The agent model used in the demo is "Fable 5.2 at High effort", run in "Exact shot plan" mode.
"Berserk" is the autopilot that runs the whole build end to end without questions
(prompt.md: "JUST GO — Plan it yourself and don't ask me anything").

Token telemetry from a local `tokens <project>` CLI, per phase (output / cache read):
- Berserk (autopilot): 92,714 output / 14,918,373 cache read
- Build video: 155,256 / 344,134,340
- Look-through and fix: 30,629 / 40,594,324
- Sound removed (re-export): 27,929 / 20,839,258
- TOTAL: 306,528 / 420,486,295

Timing on screen: shot plan posted at 12:18 into the run; build video took 2:04:30.

## 2. Pipeline stages (shown as checklist in-app)

1. Voiceover added
2. Audio cleaned (trim silences)
3. Words timed
4. Scenes built — then "Look-through and fix"
5. Sound design mixed (optional — can be excluded from export)
6. Video exported (multiple exports in practice; first export is a draft)

## 3. Inputs

- `prompt.md` brief with sections: THE ASK / THE VOICE (use narration exactly, keep every
  pause; video length = file length) / THE LOOK (match reference frames, push further) /
  THE PEOPLE (high quality cast via Meshy, up to 800 credits; accurate poses; every narrated
  action shown) / THE PICTURES (Higgsfield at 1k medium) / JUST GO.
- `reference prompts.md`: the app ships image-generation prompts defining the documentary
  look. Tagline: "Free to copy. Change the subject, keep the light." Style inputs are
  prompt text, not code.

## 4. Beat table (the "Notes" panel)

Narration is cut into named beats with exact seconds and the phrases mapped to shots:
"Six beats, 112 seconds": HOOK 0–16 s, NAME 16–26 s, TWIST 26–42 s, THE LIST 42–82 s.
This is the same shape as our beat table / word-timing anchor.

## 5. The shot plan (agent's core deliverable)

Per segment: narration quote + timing + camera + first/last frame, e.g.
"Diorama, Stasi office. From behind the officers, 35mm, one slow push past them.
FIRST FRAME: ... (lean_on_desk) at x 25% ... Out: hard cut / dissolve."
Honesty annotations are explicit: "It is the plan, not a fact.", "Caption only if the
photo is confirmed.", "Only numbers confirmed at the Stasi Records Archive; an
unconfirmed one is left off." Facts are separated from presentation.

## 6. The pose system ("Poses make or break it")

- A local `poses` CLI. `poses --used the-stasi-and-wolfgang-templin` lists the library:
  29 named poses — sit_forearms_on_desk (16 uses), weight_on_one_leg (7), hold_paper (5),
  stand_neutral (4), sit_upright (3), talk_open_hands (3), point_at_screen (3), hold_low (2),
  listen (2), lean_on_desk (2), sit_typing (2), kneel, arms_folded, face_in_hand, hold_cup,
  sit_slumped, hand_over_mouth, fend_off, whisper, phone_to_ear, ...
- Report: "20 of 29 poses used, 13 characters." Every person gets one pose, then it is
  "fitted to that one body".
- Poses are tokens in the shot plan, e.g. `(lean_on_desk)`.

## 7. The build crew (agentic division of labor)

Build board: "one part is finding the real photos, one is making the cast, six are
building the scenes, and one is checking the facts." The final look-through reads stills
segment by segment (`t0097_46.png`, `t0052_26.png`) and produces a fix round
(13 findings) before export.

## 8. Review and fix loop (Notes panel UI)

- "First watch" review: findings grouped into categories with checkboxes and badges —
  KEEP (green, e.g. "The story: every line is shown", "The look: red on silver, hard light"),
  POSES (red, e.g. "The employer: a broken phone arm", "The kneel: hand on the bin, not
  the paper"), LOOK (violet, e.g. "The living room: flat grey", "The plan scene: nearly black").
- The fix report answers finding-by-finding with shot timings and **honest limits**:
  "fixed, with one limit", "partly fixed", "changed, not as you asked. In the kneel pose
  the hand cannot reach the floor, so the paper ball is now in his reaching hand",
  "The pose that puts a hand on the mouth landed over her nose and eye on this model,
  which looked worse, so I kept this one." The agent states it "looked at a full-size
  frame of every changed shot after its last change."

## 9. Export loop

Multiple renders per project. The agent can export "with the voice alone: I am skipping
the sound step so that no music or effects are added", confirmed later "from the mix
record that only your voice is in it." Export cards have "Open in editor" and
"Show in folder" buttons.

## 10. Creator's lessons ("What I would change next time")

1. NAME THE REFERENCE FILES — "Berserk opens single files you name. Then it sees them itself."
2. NAME THE FRAMES THAT MATTER — "The first image, and the last one. The last image had
   the worst pose."
3. PLAN FOR ONE FIX MESSAGE — "The first export is a draft. The second message finishes it."

## 11. Visual language of 3D Documentary (as seen)

Black / white / grey plus one saturated red; hard single key lights; deep blacks; haze;
grey realistic cast; red data boards with big numerals (e.g. "91,015 FULL-TIME STAFF /
189,000 UNOFFICIAL COLLABORATORS, 1989"); diorama sets; final film is ~34 shots.

## 12. Product scope from the pricing slide

- Standard $67/mo: app for Windows + Mac ("your own Claude makes the video"); all styles
  (Pixel, Vox, Flat, Paint, 3D Reconstruction, Low Poly; no Ultraedit); vertical 9:16
  export for Shorts/Reels/TikTok; voiceover, captions, sound design + 1080p export;
  up to 12 video exports a month.
- Premium $97/mo: adds Routines ("full videos made end to end while you sleep"),
  Ultraedit + custom styles + own characters, 4K export, 30+ languages, retention
  analytics, unlimited exports.

## 13. Implications for our clone

- The "engine" is a **validated tool loop around a deterministic renderer**, not a
  monolithic render engine: narration → silence-trim → word timing → beat table →
  agent shot plan (constrained vocabulary, pose tokens, honesty rules) → cast/asset
  generation → per-shot scene build → deterministic render → still-based critique →
  targeted fix → export (with sound-design toggle).
- Our existing plan (USS schema + style-kit vocabularies + director loop + Blender/Three
  renderers + Whisper timing) matches this shape. Missing pieces this study makes
  concrete: a named **pose library** with per-body fitting, the diorama-based
  documentary scene builder, still-frame look-through critique with categorized
  findings, and honest fix reporting.
- 3D Documentary is tractable locally: posed static characters in dioramas with camera
  moves and hard lighting — far less demanding than full character animation. The
  3D Cartoon Shorts path (full animated toon characters) is the harder style.
