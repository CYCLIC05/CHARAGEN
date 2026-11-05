# Creatorize desktop

Creatorize is a local Electron, React, TypeScript and Three.js video workspace. Choose a signed-in Claude Code CLI or OpenAI Codex CLI for scripts, scene building, visual review, fixes, and packaging. Three.js renders the scenes. Neither CLI path asks for an API key in Creatorize.

## Run

1. Install Node.js 24 and run `npm install` normally so Electron downloads its executable.
2. Install ffmpeg and ffprobe on `PATH`.
3. Run `npm run build` and then `npm run desktop`.

For UI development, run `npm run dev` and `npm run desktop` in separate terminals. The browser URL shows the interface, while filesystem jobs and provider calls require the Electron app.

Install and sign in to Claude Code CLI or Codex CLI, then select it under **AI brain** in Settings. In Settings, enter paths to a whisper.cpp `whisper-cli` executable and a compatible model file for local word timing. Provider credentials are optional and stored with Electron safeStorage. Save an ElevenLabs API key and voice ID, a Fish Audio key and reference ID, a Gemini API key for Google AI Studio TTS, or a fal key to use those integrations. YouTube requires a desktop OAuth client ID from Google Cloud; the app opens a browser for PKCE sign-in.

## Workflow

- Script: the selected Claude Code or Codex CLI researches, writes, independently checks claims and revises the narration. New projects open on the script, and generated scripts stay open for review. Save the script before choosing voiceover.
- Voice: copy the script and upload your own recording, or generate narration with an on-device voice, ElevenLabs, Fish Audio, or Google AI Studio TTS. ElevenLabs timestamp output is saved as word timing. Imported recordings are cleaned automatically with ffmpeg, preserving the original. **Clean audio** can also be run separately. **Word timing (optional)** uses whisper.cpp for synchronized captions; cleanup, scene building and exports without word-timed captions do not require Whisper. Routines clean narration before building and skip word timing when Whisper is not configured.
- Build: the selected CLI writes shots one at a time. The plan and completed shots are saved so an interrupted build can continue.
- Verify: the hidden Three.js renderer saves three PNG frames per shot; a separate AI invocation reviews the images. When it reports issues, a repair pass updates the scene and the reviewer checks new frames. The final result is saved as `verification/review.json`.
- Render: the hidden renderer sends deterministic frames to ffmpeg to create an MP4 with narration, without waiting for real-time playback. The export dialog can crop to 9:16, burn captions from saved word timing, and mix a selected local music file quietly beneath narration.
- Package: Claude writes title, description and thumbnail prompt. The thumbnail board can generate an image with fal.
- Upload: after export, open **Publishing** in the editor and confirm a private YouTube upload. Apply a thumbnail, schedule a publish time, or publish publicly as separate actions. Upload sessions are saved so a failed transfer can resume. The Channels page can request recent comments and retention data.
- Routines: the full-video routine pauses before voiceover so you can review the script and choose or upload narration. Continue the routine after adding voiceover; it then runs through packaging, skips existing artifacts, and saves progress in SQLite. Topic finder uses recent public videos from a reference channel and the selected AI CLI. Upload remains a separate approval step.

Project data and job history are kept in a SQLite database under Electron's user data `workspace` directory. Individual project files live under `workspace/projects/<project-id>`.

## Current limits

The scene engine supports primitive objects, labels and basic motion. Asset fetching, advanced style assets, local TTS, automatically placed sound effects or ducking, custom routine graphs or scheduling, trailers, and multilingual output still need implementation. Word timing from whisper.cpp is transcription timing, not script-forced alignment. Visual repair has one automatic pass and may leave issues for manual review. Vertical export is a center crop; it does not track subjects. Export speed depends on the GPU and has not been benchmarked. External provider calls require valid credentials and network access. The Electron runtime is not present in this workspace, so desktop jobs and live provider calls have not been exercised here.
