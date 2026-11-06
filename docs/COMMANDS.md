# Development commands

Run commands from the repository root. The owner uses the app through its UI; these commands are for development agents.

| Task | Command |
| --- | --- |
| Run development server | `npm run dev` |
| Launch desktop app | `npm run desktop` |
| Build | `npm run build` |
| Tests | `npm test` |
| Type check | `npm run typecheck` |
| Inspect scene frames | `npm run render -- <scene.json> <outDir> frames "1,2"` |
| Analyze a reference | `npm run analyze -- <video> <output-directory> [--crop X Y WIDTH HEIGHT]` |
| Package installed app | `.\package-app.ps1` |

Run only one build or export at a time. Render commands need a built app and a valid scene. Reference analysis needs Python, FFmpeg, ffprobe and `scripts/reference-requirements.txt`; by default it uses `.runtime-test/analysis-venv` on Windows if present, or set `CREATORIZE_ANALYSIS_PYTHON` to a prepared Python executable. It is a developer tool, not yet connected to the desktop UI. Inspect rendered images before claiming a visual fix.
