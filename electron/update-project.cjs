// Developer tool: refreshes an existing project's scene, plan and exported video from a build folder.
// Run with the app CLOSED:  node electron/update-project.cjs <workspaceDir> <projectId> <buildDir>
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const [workspace, id, buildDir] = process.argv.slice(2);
const db = new DatabaseSync(path.join(workspace, 'creatorize.sqlite'));
const row = db.prepare('SELECT id, export_path FROM projects WHERE id = ?').get(id);
if (!row) throw new Error(`No project ${id}`);
const dir = path.join(workspace, 'projects', id);
for (const [from, to] of [['scene.json', 'scene.json'], ['plan.json', 'scene-plan.json'], ['timing.json', 'timing.json']]) fs.copyFileSync(path.join(buildDir, from), path.join(dir, to));
const video = row.export_path || path.join(dir, 'out', 'video.mp4');
fs.mkdirSync(path.dirname(video), { recursive: true });
fs.copyFileSync(path.join(buildDir, 'video.mp4'), video);
fs.copyFileSync(path.join(buildDir, 'captions.srt'), video.replace(/\.mp4$/i, '.srt'));
db.prepare('UPDATE projects SET scene_json = ?, export_path = ?, status = ?, updated_at = ? WHERE id = ?')
  .run(fs.readFileSync(path.join(buildDir, 'scene.json'), 'utf8'), video, 'Ready', new Date().toISOString(), id);
console.log(`Updated ${id}\n  video: ${video}`);
