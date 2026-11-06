# Initial study: Roblox, arcade and editorial motion graphics

## Material and coverage

The owner supplied `3 Free Skills - Roblox, Arcade, Motion Graphics V3` under `Downloads/ROBLOX, ARCADE AND MOTION GRAPHICS ANIMATION STYLE`. The package contains three skill folders, source notes, examples, code, illustrations and **one** 30-second video (`Preview - all 3 skills.mp4`). The video is a 1920×1080, 30 fps side-by-side presentation of the three styles. The original package describes other references, but their actual video files are not present in this folder. Claims in those notes have not been independently verified.

The provided video has been copied locally to `references/three-styles-preview.mp4` (SHA-256 `67e1e8da772f01a053e7bfd8708ddc1547506b834dcbf86fc35a89081856f12b`). MP4s are ignored by Git, so this file must be transferred separately if working on another machine. Source skill and reference Markdown is preserved under `references/supplied-notes/` as research material, not project instructions. It contains source-specific methods that conflict with the approved architecture. The adapted project skills in `skills/` are authoritative within that architecture.

The video was examined with contact sheets sampled once per second from each cropped panel; this is not a frame-by-frame or audio analysis. `scripts/reference_analysis.py` also measured cuts and optical flow sampled twice per second for each cropped panel. These are measurements of this composite preview, not general rules for an entire style. PySceneDetect results are estimates; fast typography, motion, overlays and transitions can produce false or missed cuts. Optical flow measures apparent image motion and cannot reliably separate camera movement, object animation, or cuts.

| Panel | Crop x,y,w,h | Detected scenes | Data |
| --- | --- | ---: | --- |
| Roblox-style shorts | 124,30,528,940 | 19 | `references/roblox-shorts/analysis/` |
| Arcade motion graphics | 696,30,528,940 | 12 | `references/arcade-motiongraphics/analysis/` |
| Editorial motion graphics | 1268,30,528,940 | 9 | `references/motion-graphics-v3/analysis/` |

## What the sampled images show

- **Roblox panel:** around 1–3 seconds, a large persistent title sits above a group and a close-up of a shared object. Around 7–15 seconds, the sample alternates character reactions, legible expression changes and speaker text. Around 16–25 seconds, characters move within the same interior and interact with the story object. Later frames show an emotional close-up and end-card overlay. These are observations of the sample, not prescribed jokes, cast or mandatory CTA.
- **Arcade panel:** around 1–4 seconds, a pixel world and large numbers sit beneath a continuing HUD. Around 6–14 seconds, the scene combines a photographed subject, game interface, grid, sprite construction and counters. Around 16–19 seconds, a name-entry interaction communicates a story beat. Later images combine a side-scrolling scene, a large number and a cabinet frame. Do not copy the sample's recognizable characters or graphics.
- **Editorial panel:** around 1–7 seconds, large titles, a monochrome cut-out and a restrained light/dark palette establish a subject. Around 8–15 seconds, a document, large type and layered portraits change against dark and warm backgrounds. Around 17–29 seconds, a group layout, date, word grid and annotated documents carry the sequence. The sample's people, images and story are not assets for our output.

## Implementation implications

Character work needs reusable identity, expression controls, jointed poses, attachments and consistent spatial relationships. Arcade work needs a nearest-neighbour pixel canvas, deterministic sprites, counters, HUD layers and discrete timeline events. Editorial work needs layered text, image placement/masking, cards, documents and deterministic transitions. All three need a shared timeline, asset provenance and camera/composition controls. These are proposed engineering directions, not existing features or quality guarantees.

None of the three styles has been built or visually validated in Creatorize yet. Keep them out of the app picker until an original sample is implemented and inspected. The source packages propose external AI workflows and rigid timing rules; those do not override the owner's local-engine direction.
