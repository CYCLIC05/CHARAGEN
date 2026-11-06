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
| Package installed app | `.\package-app.ps1` |

Run only one build or export at a time. Render commands need a built app and a valid scene. Reference analysis is not implemented yet; add its command here and to `package.json` when the tool exists. Inspect rendered images before claiming a visual fix.
