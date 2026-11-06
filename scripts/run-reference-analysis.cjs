// Developer entry point. CREATORIZE_ANALYSIS_PYTHON can select another prepared Python environment.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const local = path.join(__dirname, '..', '.runtime-test', 'analysis-venv', 'Scripts', 'python.exe');
const python = process.env.CREATORIZE_ANALYSIS_PYTHON || (fs.existsSync(local) ? local : 'python');
const result = spawnSync(python, [path.join(__dirname, 'reference_analysis.py'), ...process.argv.slice(2)], { stdio: 'inherit', windowsHide: true });
if (result.error) { console.error(`Reference analysis could not start: ${result.error.message}`); process.exitCode = 1; }
else process.exitCode = result.status ?? 1;
