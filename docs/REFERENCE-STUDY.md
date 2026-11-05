# Study of the two supplied tutorials, 2026-11-04

This replaces the earlier partial study. It distinguishes observations from our implementation choices.
Sources are the two local MP4s and their complete local transcripts. No additional style references or old
archived instructions were used. Reference scenes below are evidence only, never templates for our stories.

## How the videos were examined
- Read both complete transcripts.
- Inspected all twelve overview sheets, covering the full 11:20.7 and 10:52.4 tutorials at five-second intervals.
- Extracted and inspected the finished-film sections at two frames per second, cropped to the vertical picture.
- Examined B's 08:38-08:46 camera sequence at eight frames per second to distinguish travel from holds.
- Evidence is in `references/rebuild-study/motion-study/`: a-01 through a-06, b-01 through b-05,
  and b-detail-01/02. This is sampled visual analysis plus the transcripts, not uninterrupted audiovisual playback.

The dense A sheets display time relative to 08:25 (add 505 seconds); dense B relative to 08:20 (add 500).
The B detail sheets start at 08:38 (add 518). The last sheet can include extra frames because FFmpeg's tile
filter fills a whole page. Both actual shorts are fully covered; do not count paused previews or replays as film duration.

## A: Theo YTA, 4zJsS62Hyzk
The overview covers introduction/examples, channel/revenue discussion, script preparation, app setup and direction,
build/export, promotion, the completed short, and a final bug discussion. Revenue claims are not evidence of quality.

| Source time | Observed technique | What we learn |
|---|---|---|
| 00:00-00:25 | Side-by-side examples establish the intended character/set style. | Assess the actual picture, not claims about the tool. |
| Approximately 02:00-04:00 | Script/audio preparation and project settings. | Narration exists before scene timing; the creator supplies direction rather than relying on a quality label. |
| Approximately 04:00-06:40 | Blender, build direction, references, then generated shots and export. | This is a slower authored 3D workflow, not evidence that two short prompts alone reproduce its craft. |
| 08:35-08:40.5 | Two actors establish a transaction, then the framing selects the reacting actor. | Establish the relationship, then spend the close framing on an emotional consequence. |
| 08:41-08:47.5 | A date insert leads into a character with a readable physical newspaper. | Information is attached to an action/prop. The prop and hands matter as much as the camera. |
| 08:48-08:54 | A landmark-wide view moves to explanatory evidence with foreground figures. | Scale changes have a narrative reason; give the viewer time to read the evidence. |
| 08:58.5-09:03.5 | A group at a decorated table is revealed, then the organiser is isolated. | Rich sets support staged groups; they are not random clutter around a lone talking figure. |
| 09:15-09:23 | A two-person exchange becomes a close speaker view and a listener reaction. | Eyelines, gesture, expression, and screen direction make dialogue clear. |
| 09:29.5-09:36.5 | Payment and a suitcase have visible physical interactions. | Our slot-based props cannot yet reproduce handovers or opening a real hinged case. |
| 09:36.5-09:44.5 | Repeated checking compresses time using expression, paper, and calendar changes. | Repetition needs changing meaning, not arbitrary new camera moves. |
| 09:45-09:50 | The train/platform sequence includes awkward travel/clipping; the tutorial later calls out a bug. | The sample is not flawless. Do not encode its mistakes into the style. |

The final A film is visibly longer than a minute (roughly 08:35 to 09:50), despite the project length setting.
This contradicts treating 55-62 seconds as an absolute requirement. Respect the actual voiceover duration.

## B: g russ, v6fu76wmfjg
The overview covers the hook/faces/look explanation, all project setup/editor/build steps, review, directing tips,
sound/export, a full short, and a sales/community segment. The UI is useful workflow evidence, not a render-quality mechanism.

| Source time | Observed technique | What we learn |
|---|---|---|
| Approximately 00:30-02:05 | Hook, drawn expressions, coherent sets, and contrasting time-of-day lighting are explained with examples. | Readability depends on story, acting, composition and light working together. |
| Approximately 02:10-04:30 | Voiceover, exact narration, cleaning/word timing, build direction, and storyboard. | Lock the voice before planning word cues; define cast and crucial interactions. |
| Approximately 04:30-06:10 | Checks for expression timing, repeated events and face occlusion; a camera-path diagram. | Inspect rendered evidence at the actual cue and through the move, not just endpoints. |
| Approximately 06:10-07:30 | Setup/turn/twist, a strong first picture, each line needing a picture, restrained cast. | Begin with a beat sheet, not a camera-move menu. |
| Approximately 07:30-08:25 | Sound mixing and export. | Sound follows picture timing. It is not a substitute for a readable action. |
| 08:25-08:30.5 | A cross-section shows the unusual problem and its physical mechanism, then selects the face. | The hook is legible immediately. A genuine cutaway needs geometry/acting support. |
| 08:31-08:37.5 | Wide geography, object insert, connection detail, clock/time cue. | Each framing answers a different question. Not every spoken noun requires an insert. |
| 08:38-08:40.2 | A brief move into a porch view, followed by a readable reaction. | The movement has a destination; the expression is allowed to register. |
| 08:40.2-08:43.9 | Short blurred transfers join an actor, an event and a wider reaction. | Source movement is fast in places, but scene layout and readable arrival frames make it work. |
| 08:44-08:46 | A wider porch view transfers into one speaker and then another group. | Spatially staged people provide direction for the camera, not arbitrary distant marks. |
| 08:48.5-08:51.5 | A face and document share a composition; the document becomes evidence. | Interaction and readable text are part of composition. |
| 08:54-08:57.5 | Cool interior, relevant object detail, then a knowing expression. | Give an insert a purpose, and return for a changed reaction. |
| 08:58-09:10.5 | An event pattern and warm flashback clarify a plan; objects and actors participate. | Specific event timing and object ownership are essential, not optional polish. |
| 09:11-09:24.5 | A sustained reaction, slowing event, time change, and final payoff. | Stillness can carry intention. Lighting progression can communicate time without explanation. |

The presenter describes 11 shots and 33 framings for this particular film. That is an example, not a universal quota.
The narration says the camera never sits still; the dense samples show relatively stable readable spans separated by
short travels, with some small creep. Our interpretation is to preserve readable progression, not to require motion everywhere.
Allowing a cut when our geometry cannot support a clear connection is our deliberate engineering adaptation.

## Why the old process falls short
1. It literalised the tutorial's numbers and slogans: constant motion, three framings, inserts for every fact.
2. It offered independently solved destinations without designing the route between them.
3. It used a short transition duration unrelated to travel distance, then added unplanned forward creep.
4. Consecutive camera entries could overlap; the renderer could complete an obsolete move before noticing the next one.
5. The check looked at selected endpoint keys, used the actor's final walking position, and excused a missed face if another key showed it.
6. The documentation promised twelve kits, arbitrary custom objects, attachment interactions and several checks that were absent.
7. The renderer has four useful kits, but their fixed marks cannot represent every physical story.
8. The shown source workflow uses Blender and more elaborate authored sets/acting. Our Three.js engine can implement the principles,
   but neither a prompt rewrite nor a label such as Ultra proves equivalent output quality.

## Replacement production process
**Narration -> visual beats -> capability check -> staging -> acting -> framing -> local motion checks -> rendered review -> sound -> export.**

For every line, record its cue, visible action/evidence, subject, reaction, and what changes from the previous beat.
Stage related elements in one readable action area. Choose the camera only after that.
Use short purposeful motion and legible holds; use a cut when the path cannot be made safe and readable.
When a needed capability is missing, implement and verify it or explicitly adapt the story with the owner.
Do not pretend an unperformed action happened because a sign describes it.

## Acceptance gates for future development
- **Story:** first frame shows the problem; each line advances it; the payoff is neither spoiled nor unsupported.
- **Staging:** subject, action and reaction read at phone size; connected people and objects share usable space.
- **Acting:** expressions land on meaningful words; gestures anticipate/perform/react; object contact is credible.
- **Camera:** no accidental drift, pop, lens pumping, wall crossing or irrelevant orbit; arrival holds read.
- **Picture:** inspect actual start/mid/end frames, faces, text and exposure, not just geometry reports.
- **Motion/sound:** watch once with sound, once muted; inspect the exported file for transitions and sync.
- **Cost:** normally one plan call plus an optional script call. Local recompile/re-render is the default mechanical repair.

To approach the source quality, next build one original 10-20 second approved specimen with real prop contact,
a motivated reframe and a clear reaction. Extend only after it reads. Then test a full original voiceover export.
More kits and a Blender backend are possible later decisions, not prerequisites to fixing today's camera bugs.
