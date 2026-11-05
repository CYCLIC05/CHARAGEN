# The reference app's UI (from the study videos), and Creatorize's status

Sources:
- `KXE7ZY1ymO0` (full app tour)
- `GVIk1R2lsGM` and `u2qK-o1hiRY` (Roblox builds)
- `XM2nVgtRpuk` (3D informational)
- `3GBXb8x3HEo` (3D cartoon)
- `paint-explainer-guide`

Status is marked [done], [partial] or [todo].

## Shell
- [done] Top left: Personal brand / Faceless brand switch; dark sidebar with pages; "Claude connected" and the plan
  at the bottom.
- [todo] Ctrl+K command palette: jump to any page or action.
- [done] Home: a "Getting started" list with six steps:
  1. Connect Claude.
  2. Check tools: Git, FFmpeg, Python.
  3. Set up transcription (installs the best local speech model).
  4. First project.
  5. First edit.
  6. First export.
- [partial] Home shortcuts: continue editing, new project, styles, memory.

## Pages
- [done] **Projects:** a card per video, showing length, number of shots and look.
- [partial] **Channels:** a board per YouTube channel, with columns from idea to script, voice, build and published.
  Creatorize has one board by status.
- [partial] **Styles:** a gallery with a hover preview.
  - [todo] Clicking a style shows its "looks" (resolution, colours, finish: bright vs dark cinematic).
  - [todo] "Custom": import your own style.
- [todo] **Library:** what Claude can reuse instead of rebuilding: 3D models, sounds, scene recipes, learned fixes.
  It is searched before every build.
- [done] **Memory:** rules Claude always follows, scoped to all videos, one project, one style or one channel.
  Creatorize has global and project scopes.
- [done] **Thumbnails:** a canvas.
- [partial] **Routines:** a node graph (topic finder, format, script, voice, build, quality check, render) with
  templates and a schedule.
- [partial] **Renders:** every exported video.
- [todo] **Help:** ask any question about the app; report a problem in a couple of clicks.

## Settings tabs
- General: video language, default length, updates.
- AI engines: Claude sign-in, model and effort. "Account default", and every project can choose its own.
- Media:
  - Images: Google Flow first, using the user's free credits.
  - Voiceover: ElevenLabs, Fish Audio, free local voice.
  - Sound effects library.
  - Custom script skills as `.md` files.
- YouTube: follow channels for public stats; sign in with Google for full analytics.
- System: system check, graphics mode.

## New project dialog
- Fields: name; voiceover (drop zone); style with hover preview; format (vertical 9:16 / wide 16:9);
  length (automatic from the audio); engine (three.js / Blender).
- More settings:
  - quality: Standard / Verified / Ultra edit
  - model and effort
- Story: "Claude writes it", "I have a script" or "I have a voiceover".

## Editor
- **Left:** the pipeline (script, voice, clean and time, trim silences, build, sound, export) and a shot list.
- **Middle:** the preview (Solid / Look modes for Blender) and a timeline with voice, music and SFX tracks; clips
  can be moved and cut.
- **Right:** the Claude panel:
  - [partial] Suggestions ("review the whole video and fix what looks wrong", "check that every visual lands on
    its word").
  - [todo] Scope: selected object / whole shot / whole video.
  - [todo] Change vs Ask toggle (Ask explains without touching anything).
  - [todo] Microphone, transcribed locally.
  - [todo] Model and effort per project.
  - [todo] History of every edit, with a before and after and one-click revert.
- [partial] Click an element in the preview to select it for Claude (done for the standard kit; todo for flat and
  paint).
- **Build dialog:**
  - direction text, plus references (images or videos)
  - quality, plus a time limit (Unlimited / 20 / 30 / 45 / 60 min)
  - Storyboard (5-7 reference stills from Google Flow)
- **Voiceover dialog:**
  - Tabs: My recording / ElevenLabs / Fish Audio / Local voice.
  - Voice and model, a speed slider, and pause between sentences (Short / Natural / Long).
  - An estimate before you click (duration, words, characters, cost).
- [partial] **Trim silences:** a percentage to remove (e.g. 65%) and a dB threshold (e.g. -40).
- [done] **Export:** file name, 4K, .srt, stems, clips + EDL, YouTube chapters / text. [todo] An export check (full
  length, not black, has sound).
