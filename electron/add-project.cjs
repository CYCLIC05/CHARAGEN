// Developer tool: adds a video built outside the app as a normal project, so it shows in Projects and Renders.
// Run with the app CLOSED:  node electron/add-project.cjs <workspaceDir> <sourceProjectId> <newId> <title> <style> <buildDir>
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const [workspace, sourceId, newId, title, style, buildDir] = process.argv.slice(2);
const db = new DatabaseSync(path.join(workspace, 'creatorize.sqlite'));
// sourceId '-' means a standalone build: its voice and script come from the build folder.
const source = sourceId === '-' ? { topic: title, channel: '', script: fs.existsSync(path.join(buildDir, 'script.txt')) ? fs.readFileSync(path.join(buildDir, 'script.txt'), 'utf8') : '' } : db.prepare('SELECT * FROM projects WHERE id = ?').get(sourceId);
if (!source) throw new Error(`No project ${sourceId}`);
if (db.prepare('SELECT id FROM projects WHERE id = ?').get(newId)) throw new Error(`Project ${newId} already exists`);

const from = sourceId === '-' ? buildDir : path.join(workspace, 'projects', sourceId), to = path.join(workspace, 'projects', newId);
fs.mkdirSync(path.join(to, 'out'), { recursive: true });
const copy = (a, b) => { if (fs.existsSync(a)) fs.copyFileSync(a, b); };
copy(path.join(from, 'voice.mp3'), path.join(to, 'voice.mp3'));
if (sourceId === '-') copy(path.join(from, 'voice-generated.wav'), path.join(to, 'voice.wav'));
copy(path.join(from, 'voice-clean.wav'), path.join(to, 'voice-clean.wav'));
copy(path.join(buildDir, 'timing.json'), path.join(to, 'timing.json'));
copy(path.join(buildDir, 'plan.json'), path.join(to, 'scene-plan.json'));
copy(path.join(buildDir, 'scene.json'), path.join(to, 'scene.json'));
const name = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const video = path.join(to, 'out', `${name}.mp4`);
copy(path.join(buildDir, 'video.mp4'), video);
copy(path.join(buildDir, 'captions.srt'), path.join(to, 'out', `${name}.srt`));

const now = new Date().toISOString();
db.prepare(`INSERT INTO projects (id,title,topic,style,quality,duration,channel,directions,script,scene_json,voice_path,status,created_at,updated_at,export_path)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(newId, title, source.topic || title, style, 'Standard', 1, source.channel || '', '', source.script || '',
  fs.readFileSync(path.join(buildDir, 'scene.json'), 'utf8'), path.join(to, sourceId === '-' ? 'voice.wav' : 'voice.mp3'), 'Ready', now, now, video);
console.log(`Added ${newId}\n  video: ${video}`);
