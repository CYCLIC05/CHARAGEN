const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, nativeImage, protocol } = require('electron');
const { DatabaseSync } = require('node:sqlite');
const { commandExists, runAI }=require('./ai.cjs');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const {cleanAudio,alignAudio}=require('./media.cjs');
const {checkedFetch,elevenLabsSpeech,fishSpeech,geminiSpeech,localSpeech}=require('./providers.cjs');
const {renderKeyframes,renderFrames,exportMp4}=require('./render.cjs');
const {narrationOnly,probeDuration}=require('./media.cjs');
const styleScenes=require('./style-scenes.cjs');
const styleBuildAgent=require('./style-build-agent.cjs');
const imageGen=require('./image-gen.cjs');
const sceneEdit=require('./scene-edit.cjs');
const flatQA=require('./flat-qa.cjs');
const flatAudio=require('./flat-audio.cjs');
const extras=require('./export-extras.cjs');
const documentary=require('./documentary-project.cjs');
const documentarySpec=require('./documentary-spec.cjs');
const animationEngine=require('./animation-engine.cjs');
require('./documentary-render.cjs').enableDocumentaryFlags(app);
const DOCUMENTARY_STYLE='Documentary Depth';
const CARTOON_3D_STYLE='3D Cartoon Shorts';
const ussEngine=require('./core/uss.cjs');
const {cartoonThreeScene}=require('./core/cartoon-scene.cjs');
const providedEnvironments=require('./core/provided-environments.cjs');
const visualDirection=require('./core/visual-direction.cjs');
const {readReviewFrames}=require('./core/review.cjs');
const library=require('./library.cjs');
library.registerScheme(protocol); // must run before app.ready
const ussBlender=require('./core/blender/render.cjs'); // Legacy project export compatibility; new cartoon builds are Three.js only.
// Graphics mode (Settings > System): 'software' disables GPU acceleration for weak
// or misbehaving graphics. Must be decided before the app is ready; the setting is
// read directly from the database here because the normal store opens later.
try{
  const settingsDb=new DatabaseSync(path.join(app.getPath('userData'),'workspace','creatorize.sqlite'),{readOnly:true});
  const graphicsRow=settingsDb.prepare("SELECT value FROM settings WHERE key = 'graphics_mode'").get();
  settingsDb.close();
  if(graphicsRow&&graphicsRow.value==='software'){app.disableHardwareAcceleration();app.commandLine.appendSwitch('disable-gpu');}
}catch{}

// Burned captions: the scene's 2-4 word groups when it has them, without stray quote marks from the transcript.
const cleanCaptions=list=>(list||[]).map(c=>({...c,text:String(c.text||'').split('"').join('').split('“').join('').split('”').join('').split(/\s+/).filter(Boolean).join(' ')})).filter(c=>c.text);
const {spawnSync}=require('node:child_process');
const ffmpegReady=(()=>{let known=null;return()=>known??(known=spawnSync('ffmpeg',['-version'],{windowsHide:true}).status===0);})();
const {connectYouTube,accessToken,youtubeChannel,youtubeChannelAnalytics,youtubeRecentVideos,youtubeDiscoverVideos,youtubeComments,youtubeAnalytics,setYouTubeThumbnail,scheduleYouTubeVideo,publishYouTubeVideo,uploadYouTube}=require('./youtube.cjs');
const autoResearch=require('./auto-research.cjs');

for (const stream of [process.stdout, process.stderr]) {
  stream && typeof stream.on==='function' && typeof stream.on('error',error=>{ if(!error||error.code!=='EPIPE')stream.removeAllListeners&&stream.removeAllListeners(); });
}
process.on('uncaughtException',error=>{
  if(error&&(error.code==='EPIPE'||String(error.message||'').includes('EPIPE')))return;
  console.error('Unhandled exception:',error);
});

let win, db, baseDir;
const stages = ['script', 'voice', 'align', 'build', 'verify', 'fix', 'sound', 'mix', 'render', 'pack', 'thumbnail', 'upload','youtube-thumbnail','schedule','publish'];
const safeName = value => String(value || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'untitled';
  const stylePack = () => null;
  const usesFlatKit = () => false;
function renderLook(name) {
  if (name === CARTOON_3D_STYLE) return { ink: true, grade: true, shadows: true, fog: true };
  const pack=stylePack(name),t=pack&&pack.treatment;
  return {ink:!!(t&&t.ink),grade:!!(t&&t.grade),shadows:!!(t&&t.shadows),fog:!!(t&&t.fog)};
}
const parse = value => { try { return JSON.parse(value); } catch { return null; } };
const broadcast = data => win?.webContents.send('creatorize:change', data);
const claudeAvailable = () => commandExists('claude');
const codexAvailable = () => commandExists('codex');
const opencodeAvailable = () => commandExists('opencode');
async function testAIProvider(provider){
  if(!['claude','codex','opencode'].includes(provider))throw new Error('Choose a supported AI provider.');
  if(!commandExists(provider))throw new Error(`The ${provider} CLI is not installed.`);
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'creatorize-ai-test-'));
  try{
    const marker='CREATORIZE_AI_TEST_OK';
    const response=await runAI(provider,`Reply with exactly ${marker}. Do not use tools or read or change files.`,cwd,()=>{},{timeoutMs:60000,disableTools:true,readOnly:true});
    if(!String(response).includes(marker))throw new Error('The model responded, but its reply did not pass the connection check. Try again.');
    return {provider,reply:marker};
  }finally{fs.rmSync(cwd,{recursive:true,force:true});}
}

function projectRow(row) {
  if (!row) return null;
  const timingPath=path.join(projectDir(row.id),'timing.json');
  const timing=fs.existsSync(timingPath)?parse(fs.readFileSync(timingPath,'utf8')):null;
  const reviewPath=path.join(projectDir(row.id),'verification','review.json');
  const verification=fs.existsSync(reviewPath)?parse(fs.readFileSync(reviewPath,'utf8')):null;
  const resultPath=path.join(projectDir(row.id),'youtube-result.json');
  const youtubeId=fs.existsSync(resultPath)?parse(fs.readFileSync(resultPath,'utf8'))?.id||'':'';
  return { ...row, audio_cleaned:fs.existsSync(path.join(projectDir(row.id),'voice-clean.wav')), sound_mixed:fs.existsSync(path.join(projectDir(row.id),'audio','mixed.json')), timing, verification, youtube_id:youtubeId, scene: parse(row.scene_json) || { shots: [] }, jobs: db.prepare('SELECT * FROM jobs WHERE project_id = ? ORDER BY id').all(row.id).map(j => ({ ...j, options: parse(j.options_json) })) };
}
function getProject(id) { return projectRow(db.prepare('SELECT * FROM projects WHERE id = ?').get(id)); }
function listProjects() { return db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all().map(projectRow); }
function saveProject(id, fields) {
  const allowed = ['title','topic','style','quality','duration','channel','directions','script','scene_json','voice_path','music_path','status','thumbnail_prompt','export_path','thumbnail_path','scheduled_at','format'];
  const entries = Object.entries(fields).filter(([key]) => allowed.includes(key));
  if (!entries.length) return getProject(id);
  const previous=db.prepare('SELECT scene_json, voice_path FROM projects WHERE id = ?').get(id);
  if(previous && entries.some(([key,value])=>key==='scene_json' && value!==previous.scene_json)){
    fs.rmSync(path.join(projectDir(id),'verification','review.json'),{force:true});
    if(!Object.hasOwn(fields,'export_path'))entries.push(['export_path','']);
  }
  if(previous && entries.some(([key,value])=>key==='voice_path' && value!==previous.voice_path)){
    for(const name of ['timing.json','voice-clean.wav','voice-whisper.wav'])fs.rmSync(path.join(projectDir(id),name),{force:true});
    if(!Object.hasOwn(fields,'export_path'))entries.push(['export_path','']);
  }
  entries.push(['updated_at', new Date().toISOString()]);
  db.prepare(`UPDATE projects SET ${entries.map(([key]) => `${key} = ?`).join(', ')} WHERE id = ?`).run(...entries.map(([,value]) => value), id);
  broadcast({ type: 'project', project: getProject(id) });
  return getProject(id);
}
function initDb() {
  baseDir = path.join(app.getPath('userData'), 'workspace');
  fs.mkdirSync(baseDir, { recursive: true });
  db = new DatabaseSync(path.join(baseDir, 'creatorize.sqlite'));
  db.exec(`CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, title TEXT NOT NULL, topic TEXT NOT NULL, style TEXT NOT NULL, quality TEXT NOT NULL, duration INTEGER NOT NULL, channel TEXT DEFAULT '', directions TEXT DEFAULT '', script TEXT DEFAULT '', scene_json TEXT DEFAULT '{"shots":[]}', voice_path TEXT DEFAULT '', thumbnail_prompt TEXT DEFAULT '', status TEXT DEFAULT 'Draft', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, stage TEXT NOT NULL, status TEXT NOT NULL, options_json TEXT DEFAULT '{}', log TEXT DEFAULT '', started_at TEXT, finished_at TEXT, error TEXT DEFAULT '', FOREIGN KEY(project_id) REFERENCES projects(id));
    CREATE TABLE IF NOT EXISTS memory (id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, project_id TEXT, rule TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS scene_edits (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, previous_scene_json TEXT NOT NULL, instruction TEXT DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS routine_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, status TEXT NOT NULL, stage_index INTEGER NOT NULL DEFAULT 0, options_json TEXT NOT NULL DEFAULT '{}', error TEXT DEFAULT '', started_at TEXT NOT NULL, updated_at TEXT NOT NULL);`);
  const columns=new Set(db.prepare('PRAGMA table_info(projects)').all().map(x=>x.name));
  for(const name of ['export_path','thumbnail_path','scheduled_at','music_path','format'])if(!columns.has(name))db.exec(`ALTER TABLE projects ADD COLUMN ${name} TEXT DEFAULT ''`);
  db.prepare("UPDATE jobs SET status = 'interrupted', error = 'App closed during this job. Run this stage again to resume.' WHERE status = 'running'").run();
  db.prepare("UPDATE routine_runs SET status = 'interrupted', error = 'App closed during this routine.' WHERE status = 'running'").run();

}
function projectDir(id) { return path.join(baseDir, 'projects', id); }
const secretKeys=new Set(['elevenlabs_key','fish_key','gemini_key','fal_key','youtube_secret','youtube_tokens']);
// Embeds a cached art asset into scene JSON as a compressed data URL so the
// renderer can draw it from any context (preview page, offscreen export, DB row).
function assetDataUrl(file){
  const image=nativeImage.createFromPath(file);
  if(image.isEmpty())throw new Error(`The generated image ${path.basename(file)} could not be read.`);
  const {width,height}=image.getSize(),scale=Math.min(1,1024/Math.max(width,height));
  const resized=scale<1?image.resize({width:Math.round(width*scale)}):image;
  return `data:image/jpeg;base64,${resized.toJPEG(82).toString('base64')}`;
}
// Word timing defaults: a bundled Windows whisper.cpp build here, a PATH-installed
// whisper-cli (for example `brew install whisper-cpp`) plus the bundled model on macOS.
const bundledWhisper={
  whisper_bin:process.platform==='darwin'?'whisper-cli':path.join(__dirname,'..','tools','whisper','whisper-cli.exe'),
  whisper_model:path.join(__dirname,'..','tools','whisper','ggml-base.en.bin'),
};
const defaultYouTubeClient='954380541527-17v5o5vvco9a2aseqkcqnccku5l2f1rj.apps.googleusercontent.com';
function getSetting(key){const raw=db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value;if(!raw){if(key==='youtube_client')return defaultYouTubeClient;return bundledWhisper[key]&&(fs.existsSync(bundledWhisper[key])||!String(bundledWhisper[key]).includes(path.sep))?bundledWhisper[key]:'';}if(!secretKeys.has(key))return raw;try{return safeStorage.decryptString(Buffer.from(raw,'base64'));}catch{return '';}}
function whisperReady(){const bin=getSetting('whisper_bin'),model=getSetting('whisper_model');if(!bin||!model)return false;return fs.existsSync(bin)||!bin.includes(path.sep);}
function setSetting(key,value){if(!/^(ai_provider|elevenlabs_key|elevenlabs_voice|fish_key|fish_voice|gemini_key|gemini_voice|fal_key|whisper_bin|whisper_model|youtube_client|youtube_secret|youtube_tokens|image_provider|voice_provider|comfyui_url|graphics_mode|blender_bin|library_root|python_bin)$/.test(key))throw new Error('Unknown setting');if(key==='ai_provider'&&!['claude','codex','opencode'].includes(value))throw new Error('Choose Claude Code, Codex or OpenCode.');const stored=secretKeys.has(key)?safeStorage.encryptString(String(value)).toString('base64'):String(value);db.prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,stored);}
function publicSettings(){const result={ai_provider:getSetting('ai_provider')||'codex'};for(const key of ['elevenlabs_key','elevenlabs_voice','fish_key','fish_voice','gemini_key','gemini_voice','fal_key','whisper_bin','whisper_model','youtube_client','youtube_secret','image_provider','voice_provider','comfyui_url','graphics_mode','library_root','python_bin'])result[key]=secretKeys.has(key)?!!getSetting(key):getSetting(key);result.youtube_connected=!!getSetting('youtube_tokens');return result;}
// Premade CC0 asset library location (KayKit/Kenney GLB packs). The owner's
// library lives at ~/Assets/LIBRARY by default; Settings can override it.
function libraryRoot(){return getSetting('library_root')||library.defaultRoot();}
function libraryIndex(){try{return library.loadIndex(libraryRoot());}catch{return {root:libraryRoot(),assets:[],byId:new Map(),licenses:{}};}}
async function youtubeToken(){const tokens=JSON.parse(getSetting('youtube_tokens')||'null');return accessToken(tokens,getSetting('youtube_client'),getSetting('youtube_secret'),value=>setSetting('youtube_tokens',JSON.stringify(value)));}
function writeContext(project) {
  const dir = projectDir(project.id); fs.mkdirSync(dir, { recursive: true });
  let context=`# Creatorize project\nTopic: ${project.topic}\nStyle: ${project.style}\nQuality: ${project.quality}\nDirections: ${project.directions || 'None'}\n\nReturn only the requested output. Do not modify project files. Scene objects must use stable ids.\n`;
  if(project.style===DOCUMENTARY_STYLE){
    const kit=path.join(__dirname,'..','styles','documentary-depth');
    const guide=fs.readFileSync(path.join(kit,'STYLE.md'),'utf8');
    const references=fs.readFileSync(path.join(kit,'REFERENCES.md'),'utf8');
    context+=`\n## Documentary style kit\n${guide}\n\n## Documentary reference study\n${references}\n`;
  }
  if(project.style===CARTOON_3D_STYLE){
    const caps=ussEngine.capabilities('3d-cartoon-shorts');
    context+=`\n## 3D Cartoon Shorts scene contract\nReturn a USS v1 JSON document validated against this capability contract:\n${JSON.stringify(caps,null,2)}\nUse original characters and story-specific scenes.\n`;
  }
  if(usesFlatKit(project.style))context+=`\nScripts contain only the spoken words: no headings, no sources, no notes.\n`;
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), context);
  fs.writeFileSync(path.join(dir, 'AGENTS.md'), context);
  return dir;
}
function extractJson(text) {
  const clean = text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
  try { return JSON.parse(clean); } catch {}
  const start = clean.indexOf('{'), end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
  throw new Error('The AI provider did not return valid JSON.');
}
function assertScene(scene){
  if(!scene||!Array.isArray(scene.shots)||!scene.shots.length||scene.shots.length>200)throw new Error('Scene must contain 1–200 shots.');
  const ids=new Set();
  for(const shot of scene.shots){
    if(typeof shot.id!=='string'||!shot.id||ids.has(shot.id))throw new Error('Shot IDs must be unique strings.');
    ids.add(shot.id);
    if(!Number.isFinite(shot.duration)||shot.duration<=0||shot.duration>600)throw new Error(`Invalid duration in ${shot.id}.`);
    if(shot.flat||shot.paint||shot.lp||shot.scp||shot.b3||shot.doc)continue;
    if(!Array.isArray(shot.elements)||shot.elements.length>300)throw new Error(`Invalid elements in ${shot.id}.`);
    const elementIds=new Set();
    for(const item of shot.elements){
      if(typeof item.id!=='string'||!item.id||elementIds.has(item.id))throw new Error(`Duplicate element ID in ${shot.id}.`);
      elementIds.add(item.id);
      if(!['box','sphere','cylinder','tapered-cylinder','capsule','cone','text','model','sprite-character','code-character'].includes(item.type))throw new Error(`Unsupported element type in ${shot.id}.`);
      for(const key of ['position','scale'])if(!Array.isArray(item[key])||item[key].length!==3||item[key].some(value=>!Number.isFinite(value)))throw new Error(`Invalid ${key} for ${item.id}.`);
    }
  }
  return scene;
}
function promptFor(project, stage, options = {}) {
  const pack=stylePack(project.style);
  const rules=db.prepare('SELECT rule FROM memory WHERE scope = ? OR project_id = ? ORDER BY id').all('global',project.id).map(x=>x.rule).join('\n');
  const intro = `You are building a faceless YouTube video about "${project.topic}". Style: ${project.style}. Style rules: ${pack?.rules || ''}. Palette: ${(Array.isArray(pack?.palette)?pack.palette:Object.values(pack?.palette||{}).flat()).join(', ')}. Camera: ${pack?.camera || ''}. Quality: ${options.quality || project.quality}. Direction: ${options.directions || project.directions || 'clear, factual, cinematic'}. Memory rules: ${rules || 'none'}. Duration target: ${project.duration} minutes.`;
  if (stage === 'script') {
    const hookGuidance=project.style===CARTOON_3D_STYLE?`\nOpening and story hook guidance:\n${visualDirection.readPromptGuidance('hooks',app.getAppPath())}`:'';
    return `${intro}${hookGuidance}\nWrite an original, engaging narration script for the requested topic and duration. Return only words to be spoken, without headings, stage directions, citations or notes. For fictional topics tell a fictional story; for factual topics do not invent facts or claim research you did not perform. Keep language clear and suitable for voiceover.`;
  }
  if (stage === 'build'&&project.style===CARTOON_3D_STYLE) return cartoonUssPrompt(project,options);
  if (stage === 'build') return `${intro}\nNarration:\n${project.script.slice(0, 22000)}`;
  if (stage === 'verify') return `${intro}\nReview this scene JSON for offscreen objects, overlaps, unreadable text, or invalid shapes. Return ONLY a corrected JSON scene with the same schema and stable ids.\n${JSON.stringify(project.scene).slice(0, 32000)}`;
  if (stage === 'fix') return `${intro}\nEdit this scene JSON to satisfy the request. Scope: ${options.target || 'Whole video'}. Shot id: ${options.shotId || 'none'}. Element id: ${options.elementId || 'none'}. Request: ${options.instruction || ''}. Preserve stable ids and every shot except the ones that need the fix. Return ONLY the complete corrected JSON scene with the same schema.\n${JSON.stringify(project.scene).slice(0, 32000)}`;
  if (stage === 'pack') return `${intro}\nBased on the script, return ONLY JSON {"titles":["...","...","..."],"description":"...","thumbnailPrompt":"..."}.\n${project.script.slice(0, 12000)}`;
  return '';
}
function cartoonUssPrompt(project,options={},castIndex=libraryIndex()){
  const caps=ussEngine.capabilities('3d-cartoon-shorts');
  caps.characters.fields=['id','name','shirt','skin','scale','asset'];
  caps.characters.constraints='shirt and skin are [r,g,b] in 0..1; scale 0.6..1.4; asset must be an exact id from the cast catalog; select a suitable code-built character or animated model automatically and keep its catalog appearance';
  caps.shots.travel='optional eased world-space travel for walk on a code-built character: destination [x,y,z], shot-local startAt and duration; align actionAt with startAt and keep the destination continuous across shot cuts';
  caps.shots.props='not supported in this build path; omit props';
  delete caps.shots.propFields;
  delete caps.shots.propTiming;
  delete caps.shots.propRotation;
  delete caps.shots.propConstraints;
  delete caps.shots.propDirection;
  delete caps.shots.propExample;
  caps.vocabularies.actions=caps.vocabularies.actions.filter(action=>!['throw','pick_up','ski','brake'].includes(action));
  const timing=(project.timing?.words||[]).slice(0,1600).map(w=>`${Number(w.start).toFixed(2)}-${Number(w.end).toFixed(2)} ${w.text}`).join(' ');
  const quality=String(options.quality||project.quality||'Standard');
  const shotBudget=quality==='Ultra'?18:quality==='Verified'?14:quality==='Standard'?10:8;
  const qualityDirection={Faster:'Keep staging economical: prefer readable medium and wide shots, one clear action per beat, and avoid unnecessary cast or set changes.',Standard:'Use a clear establishing, action, and reaction rhythm where the narration supports it. Keep the cast and visual details continuous.',Verified:'Before returning the plan, check that each important spoken event has a visible supported action, the action fits its shot duration, and camera framing shows the cause and reaction.',Ultra:'Art-direct each beat carefully: vary establishing, action, and reaction framing; use supported walk, wave, sit_down, jolt, and blink actions when motivated; keep silhouettes, color identity, eyelines, and camera continuity consistent. Never add unsupported objects or motion.'}[quality]||'';
  const castCatalog=library.directorCatalog(castIndex,library.DIRECTOR_CAST_LIMIT);
  const castInstructions=castCatalog
    ? `${castCatalog}\n\nUse a suitable animated model when it clearly fits the narrated character. The only code-built Creatorize cast available for new scenes is Teal Friend, Stripe Friend, and Sash Friend. Match these three by the script's named character or role; do not invent another code-built character. If no model is a good fit, choose one of these exact code-built catalog IDs. Keep each chosen identity stable across shots.`
    : 'Use only Teal Friend, Stripe Friend, or Sash Friend as code-built characters; do not invent another design or omit their asset IDs.';
  const environmentGuidance=providedEnvironments.ENVIRONMENT_GUIDANCE;
  const directingGuidance=visualDirection.readPromptGuidance('scene',app.getAppPath());
  return `You are the shot director for Creatorize's cartoon renderer. Return only one valid USS v1 JSON document. Follow the exact supported vocabulary below; do not invent fields or actions.\n\nRead the generated narration and automatically decide which visible characters are needed. Choose a suitable animated model from the premade catalog when it clearly fits the narrated character; add its exact catalog id and reuse that identity across shots. Do not ask the owner to select a character. Otherwise choose one of the three supplied-reference, code-built Creatorize characters from the catalog and use its exact asset id. Do not invent a fourth code-built character or fall back to a generic unlisted design. Keep all characters fully inside portrait framing. Code-built characters support walk, wave, idle, talk, sit_down, jolt, and blink. Use only environments in the provided-reference environment vocabulary; their structures are built locally from code. Prop handoffs are not supported in this build path; omit props.\n\nVisual-direction knowledge:\n${directingGuidance}\n\nSupplied-reference environment sets:\n${environmentGuidance}\n\nPremade cast catalog:\n${castInstructions}\n\nCapabilities:\n${JSON.stringify(caps,null,2)}\n\nFilm: ${project.title}\nTopic: ${project.topic}\nBuild quality: ${quality}. Aim for about ${shotBudget} shots, but use fewer if the narration does not support them. ${qualityDirection}\nTotal narration duration: ${Number(options.audioDuration).toFixed(3)} seconds. Create contiguous shots from 0 through exactly that end time; no gaps, overlaps, or guessed extra duration. Shots are normally 2-6 seconds, cut on meaningful narration beats.\nDirection: ${String(options.directions||project.directions||'clear, expressive, cinematic, colorful').slice(0,4000)}\nNarration script (spoken words only):\n${String(project.script||'').slice(0,18000)}\n\nWord timing (use as cut guidance; may be partial):\n${timing||'(not available)'}\n\nReturn this schema: {"uss":1,"style":"3d-cartoon-shorts","title":"...","fps":24,"width":720,"height":1280,"characters":[{"id":"short-lowercase","name":"...","asset":"exact catalog id from the cast catalog","shirt":[r,g,b],"skin":[r,g,b],"scale":1}],"environments":[{"id":"short-lowercase","kind":"city-street|storefront|taxi-interior|command-center|spacecraft-restroom|spacecraft-cockpit|wwi-no-mans-land|wwi-trench|empty"}],"shots":[{"id":"s01","start":0,"end":2.5,"environment":"...","lighting":"daylight|night|snow|rain|sunset|moonlight|sunrise|sci-fi-blue","camera":"wide|medium|close|two-shot","cast":[{"character":"...","at":[x,y,z],"face":0,"mood":"neutral|smile|worried|shocked","action":"idle|talk|walk|wave|sit_down|jolt|blink","actionAt":0.0,"travel":{"to":[x,y,z],"startAt":0.5,"duration":2.0}}],"caption":"short spoken phrase"}]}. Choose a lighting preset to match the supplied environment sheets: daylight, night, snow, and rain for city/taxi scenes; sunrise, sunset, or moonlight for WWI scenes; sci-fi-blue for spacecraft interiors. For motivated movement, camera may instead be {"preset":"wide|medium|close|two-shot","move":"push|truck|static","push":0.05,"lens":50}; use push only with move "push". For a continuous camera move that needs reframing within one shot, use {"path":[{"at":0,"position":[x,y,z],"target":[x,y,z]},{"at":2.5,"position":[x,y,z],"target":[x,y,z]}],"lens":50}. Path times are seconds from that shot's start, must begin at 0 and end at the shot duration, and need 2..12 ordered world-space keys. Do not combine path with preset, explicit framing, move, or push; path keys are fixed camera positions/targets, not automatic subject tracking. Use only when the spoken action benefits from a continuous follow or reveal; otherwise use simple framing or a supported modest move. Use exact asset ids and colors in 0..1. Keep the same character identity across the film. Set optional actionAt in seconds from the shot start to align reactions and movement with spoken beats. Root travel works with walk; keep travel.startAt equal to actionAt and finish before the shot ends. Use talk only when speech is the visible event, and idle sparingly. Change framing with the story; keep each action readable. Do not request unsupported subject tracking or undocumented camera moves. Do not copy any real creator's characters, scripts, assets, or signature scene designs.`;
}
async function renderCartoonPreview(uss,blenderBin,audio,dir,log,signal,music){
  const proxy={...uss,fps:12,width:360,height:640};
  const framesDir=path.join(dir,'blender-preview-frames');
  fs.rmSync(framesDir,{recursive:true,force:true});
  log(`Rendering a 360×640 Blender preview at 12 fps (${Math.ceil(proxy.shots.at(-1).end*12)} frames).\n`);
  await ussBlender.renderUSS(blenderBin,proxy,{outDir:framesDir,samples:12,signal,onLog:log,assetRoot:dir});
  const previewPath=path.join(dir,'blender-preview.mp4');
  await ussBlender.encodeFrameSequence({framesDir,fps:proxy.fps,output:previewPath,audio,music,onLog:log,signal});
  return previewPath;
}
const running = new Map();
async function runStage(id, stage, options = {}, signal) {
  if (!stages.includes(stage)) throw new Error('Unknown stage');
  const project = getProject(id); if (!project) throw new Error('Project not found');
  if(['Roblox story shorts','Roblox 2'].includes(project.style)&&['script','build','verify','fix'].includes(stage))throw new Error('This retired Roblox style has no active generation pipeline. Choose Roblox Shorts to use the supplied method.');
  // Export waits for a running build or review to finish instead of failing.
  if (stage === 'render' && running.has(id)) {
    broadcast({ type:'export-progress', projectId:id, value:0, remaining:null, waiting:true });
    while (running.has(id)) await new Promise(resolve => setTimeout(resolve, 2000));
  }
  if (running.has(id)) throw new Error('Another step is still running for this project. Wait for it to finish, then try again.');
  if (running.size >= 2) throw new Error('Two jobs are already running. Wait for one to finish.');
  const aiProvider=getSetting('ai_provider')||'codex';
  const launchAgent=(prompt,cwd,onLog)=>runAI(aiProvider,prompt,cwd,onLog);
  const isDocumentary=project.style===DOCUMENTARY_STYLE;
  const isUssStyle=project.style===CARTOON_3D_STYLE;
  const isLocalStyle=Object.hasOwn(styleScenes.IDS,project.style);
  const localFlatStep=((isDocumentary||isLocalStyle)&&['build','verify','fix','pack'].includes(stage))||(isUssStyle&&['build','verify','fix'].includes(stage));
  if (['script','build','verify','fix','pack'].includes(stage)&&!localFlatStep){
    if(aiProvider==='claude'&&!claudeAvailable())throw new Error('Claude Code CLI was not found. Install it and sign in, or select Codex in Settings.');
    if(aiProvider==='codex'&&!codexAvailable())throw new Error('Codex CLI was not found. Install it and sign in, or select Claude Code in Settings.');
    if(aiProvider==='opencode'&&!opencodeAvailable())throw new Error('OpenCode CLI was not found. Install it and sign in, then select it in Settings.');
  }
  const dir = writeContext(project), started = new Date().toISOString();
  const job = db.prepare('INSERT INTO jobs (project_id,stage,status,options_json,started_at) VALUES (?,?,?,?,?)').run(id,stage,'running',JSON.stringify({...options,aiProvider}),started);
  running.set(id, job.lastInsertRowid);
  if(stage==='script'||stage==='build')saveProject(id, { status: stage === 'script' ? 'Writing' : 'Building' });
  const log = piece => { db.prepare("UPDATE jobs SET log = substr(coalesce(log, '') || ?, -30000) WHERE id = ?").run(piece, job.lastInsertRowid); broadcast({ type:'job-log', projectId:id, stage, text:piece }); };
  try {
    signal?.throwIfAborted();
    let output;
    if(stage==='voice'){
      if(!project.script.trim())throw new Error('Write a script before generating voiceover.');
      const provider=options.provider;
      const result=provider==='elevenlabs'?await elevenLabsSpeech(project.script,dir,getSetting('elevenlabs_key'),String(options.voiceId||getSetting('elevenlabs_voice')),String(options.modelId||'eleven_multilingual_v2'),log,signal,options.voiceSettings):provider==='fish'?await fishSpeech(project.script,dir,getSetting('fish_key'),String(options.voiceId||getSetting('fish_voice')),undefined,log,signal):provider==='gemini'?await geminiSpeech(project.script,dir,getSetting('gemini_key'),String(options.voiceId||getSetting('gemini_voice')||'Kore'),log,signal):provider==='local'?await localSpeech(project.script,dir,log,signal):null;
      if(!result)throw new Error('Choose a supported voice provider.');
      for(const name of ['timing.json','voice-clean.wav','voice-whisper.wav'])fs.rmSync(path.join(dir,name),{force:true});
      saveProject(id,{voice_path:result.voice,export_path:'',status:'Editing'});
      if(result.timing)fs.writeFileSync(path.join(dir,'timing.json'),JSON.stringify(result.timing,null,2));
    }else if(stage==='align'){
      const clean=path.join(dir,'voice-clean.wav');
      if(!fs.existsSync(clean)&&project.voice_path){log('Cleaning the voiceover\n');await cleanAudio(project.voice_path,dir,log,'ffmpeg','ffprobe',signal,{tightenPauses:usesFlatKit(project.style)});}
      const audio=fs.existsSync(clean)?clean:project.voice_path;
      const timing=await alignAudio(audio,dir,getSetting('whisper_bin'),getSetting('whisper_model'),log,signal,project.script);
      log(`Aligned ${timing.words.length} words.\n`);saveProject(id,{status:'Editing'});
    }else if(stage==='render'&&project.scene?.kit==='blender-uss'){
      const base=project.scene.uss;
      if(!base||base.style!=='3d-cartoon-shorts')throw new Error('This project has no valid Blender scene document. Rebuild its shots first.');
      const blenderBin=require('./blender.cjs').resolveBlender(getSetting);
      if(!blenderBin)throw new Error('Blender is required to export this film.');
      const uss={...base,fps:project.quality==='Faster'?18:24,width:options.hd1080?1080:720,height:options.hd1080?1920:1280};
      const renderDir=path.join(dir,'blender-final-frames');fs.rmSync(renderDir,{recursive:true,force:true});
      log(`Rendering final Blender film: ${uss.width}×${uss.height} at ${uss.fps} fps. This renders every frame locally.\n`);
      const expectedFrames=uss.shots.reduce((sum,s)=>sum+Math.max(2,Math.round((s.end-s.start)*uss.fps)),0),renderStarted=Date.now();let renderedFrames=0,lastRenderProgress=-1;
      const samples=options.draft?8:project.quality==='Ultra'?24:project.quality==='Verified'?16:project.quality==='Faster'?8:12;
      await ussBlender.renderUSS(blenderBin,uss,{outDir:renderDir,samples,signal,assetRoot:dir,onLog:piece=>{
        const matches=piece.match(/Saved:.*f\d{5}\.png/g);if(matches?.length){renderedFrames=Math.min(expectedFrames,renderedFrames+matches.length);const value=Math.min(90,Math.floor(renderedFrames/expectedFrames*90));
          broadcast({type:'export-progress',projectId:id,value,remaining:renderedFrames>4?Math.round((Date.now()-renderStarted)/1000*(expectedFrames-renderedFrames)/renderedFrames):null});
          if(value>=lastRenderProgress+5||renderedFrames===expectedFrames){lastRenderProgress=value;log(`Blender rendered ${renderedFrames}/${expectedFrames} frames.\n`);}
        }else log(piece);
      }});
      const outDir=path.join(dir,'out');fs.mkdirSync(outDir,{recursive:true});
      const name=extras.safeFileName(options.fileName||project.title),finalFile=path.join(outDir,`${name}.mp4`);
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      broadcast({type:'export-progress',projectId:id,value:95,remaining:null});
      await ussBlender.encodeFrameSequence({framesDir:renderDir,fps:uss.fps,output:finalFile,audio,music:project.music_path,onLog:log,signal});
      saveProject(id,{export_path:finalFile,status:'Ready'});log(`Saved ${path.relative(dir,finalFile)}\n`);
      broadcast({type:'export-progress',projectId:id,value:100,remaining:0});
      if(options.srt!==false&&project.timing?.words?.length)await extras.exportExtras({video:finalFile,outDir,name,scene:project.scene,words:project.timing.words,voice:audio,options:{srt:true,stems:false,uhd:false,clips:false},log});
      try{const check=require('./export-check.cjs').checkExport(finalFile,uss.shots.at(-1)?.end||0,!!audio);log(check.issues.length?`Export check: ${check.issues.join('; ')}\n`:'Export check passed: full length, sound, picture.\n');}catch(error){log(`Export check skipped: ${error.message}\n`);}
    }else if(stage==='render'&&project.scene?.kit==='documentary'){
      const outDir=path.join(dir,'out');fs.mkdirSync(outDir,{recursive:true});
      const name=extras.safeFileName(options.fileName||project.title);
      const finalFile=path.join(outDir,`${name}.mp4`);let shown=-1;
      log(options.draft?'Rendering every frame (draft: lighter motion blur)\n':'Rendering every frame with full motion blur. This takes a while: about one frame per second on this computer.\n');
      const result=await documentary.exportDocumentary(dir,finalFile,{signal,draft:!!options.draft,height:options.hd1080?1080:720,onProgress:(i,n,seconds)=>{const value=Math.floor(i/n*100);if(value===shown)return;shown=value;broadcast({type:'export-progress',projectId:id,value,remaining:i>30?Math.round(seconds*(n-i)/i):null});if(value%10===0)log(`Export ${value}%\n`);}});
      log(`Rendered ${result.frames} frames in ${Math.round(result.seconds/60)} min\n`);
      saveProject(id,{export_path:finalFile,status:'Ready'});log(`Saved ${path.relative(dir,finalFile)}\n`);
      if(options.srt!==false&&project.timing?.words?.length)await extras.exportExtras({video:finalFile,outDir,name,scene:project.scene,words:project.timing.words,voice:project.voice_path,options:{srt:true,stems:false,uhd:!!options.uhd,clips:false},log});
      try{const check=require('./export-check.cjs').checkExport(finalFile,project.scene.duration,true);log(check.issues.length?`Export check: ${check.issues.join('; ')}\n`:'Export check passed: full length, sound, picture.\n');}catch(error){log(`Export check skipped: ${error.message}\n`);}
    }else if(stage==='render'&&project.scene?.renderEngine==='modern-gl'){
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      if(!audio||!fs.existsSync(audio))throw new Error('Add narration before exporting the ModernGL film.');
      const duration=project.scene.shots.reduce((sum,shot)=>sum+Number(shot.duration||0),0);
      log(`Rendering final ModernGL film${options.uhd?' in 4K':''}. This uses the vendored Python renderer.\n`);
      const file=await animationEngine.exportFinal({
        uss:project.scene.uss,
        projectDir:dir,
        voice:audio,
        timing:project.timing,
        captions:!!options.captions,
        music:project.music_path,
        duration,
        uhd:!!options.uhd,
        pythonBin:getSetting('python_bin'),
        workspace:baseDir,
        appRoot:app.getAppPath(),
        log,
        signal,
      });
      const outDir=path.join(dir,'out');fs.mkdirSync(outDir,{recursive:true});
      const name=extras.safeFileName(options.fileName||project.title);
      const finalFile=path.join(outDir,`${name}.mp4`);fs.copyFileSync(file,finalFile);
      saveProject(id,{export_path:finalFile,status:'Ready'});
      log(`Saved ${path.relative(dir,finalFile)}\n`);
      await extras.exportExtras({video:finalFile,outDir,name,scene:project.scene,words:project.timing?.words||[],voice:audio,music:project.music_path,options:{srt:options.srt!==false,stems:!!options.stems,uhd:false,clips:!!options.clips},log});
      try{const check=require('./export-check.cjs').checkExport(finalFile,duration,!!audio);log(check.issues.length?`Export check: ${check.issues.join('; ')}\n`:'Export check passed: full length, sound, picture.\n');}catch(error){log(`Export check skipped: ${error.message}\n`);}
    }else if(stage==='render'){
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      if(options.captions&&!project.timing?.words?.length)throw new Error('Run Words timed before exporting burned-in captions.');
      let shown=-1;const exportStarted=Date.now();
      let sfxPath=null;
      let scorePath=null;
      if(['flat'].includes(project.scene?.kit)&&!project.music_path){try{scorePath=await flatAudio.renderSceneMusic(project.scene,dir,log);}catch(error){log(`Score skipped: ${error.message}\n`);}}
      if(['flat','paint','lowpoly','scp','build3d'].includes(project.scene?.kit)){try{sfxPath=await flatAudio.renderSceneAudio(project.scene,dir,log);}catch(error){log(`Sound design skipped: ${error.message}\n`);}}
      const renderFps=project.scene?.kit==='three-uss'?({Faster:18,Standard:24,Verified:30,Ultra:30}[project.quality]||24):Number(options.fps)||30;
      const file=await exportMp4(project.scene,dir,audio,p=>{const value=Math.floor(p*100);if(value===shown)return;shown=value;const elapsed=(Date.now()-exportStarted)/1000;broadcast({type:'export-progress',projectId:id,value,remaining:value>2?Math.round(elapsed*(100-value)/value):null});if(value%10===0)log(`Export ${value}%\n`);},renderFps,{vertical:!!options.vertical,captionWords:options.captions?cleanCaptions(project.scene?.captions?.length?project.scene.captions:project.timing.words):[],music:project.music_path||scorePath,sfx:sfxPath,look:renderLook(project.style),loudness:['flat','paint','lowpoly','scp','build3d'].includes(project.scene?.kit)?-14:0});
      const outDir=path.join(dir,'out');fs.mkdirSync(outDir,{recursive:true});
      const name=extras.safeFileName(options.fileName||project.title);
      const finalFile=path.join(outDir,`${name}.mp4`);fs.copyFileSync(file,finalFile);
      saveProject(id,{export_path:finalFile,status:'Ready'});
      log(`Saved ${path.relative(dir,finalFile)}\n`);
      await extras.exportExtras({video:finalFile,outDir,name,scene:project.scene,words:project.timing?.words||[],voice:audio,music:project.music_path||scorePath,sfx:sfxPath,options:{srt:options.srt!==false,stems:!!options.stems,uhd:!!options.uhd,clips:!!options.clips},log});
      if(['flat'].includes(project.scene?.kit))await flatQA.exportQA(finalFile,project.scene,dir,log);
      try{const sceneSeconds=project.scene.shots.reduce((t,x)=>t+Number(x.duration||0),0);const check=require('./export-check.cjs').checkExport(finalFile,sceneSeconds,!!audio);log(check.issues.length?`Export check: ${check.issues.join('; ')}\n`:'Export check passed: full length, sound, picture.\n');}catch(error){log(`Export check skipped: ${error.message}\n`);}
    }else if(stage==='thumbnail'){
      if(!project.export_path||!fs.existsSync(project.export_path))throw new Error('Export the video first, then choose a frame for its thumbnail.');
      const seconds=await probeDuration(project.export_path);
      const requested=Number(options.time);
      const at=Number.isFinite(requested)?Math.max(0,Math.min(requested,Math.max(0,seconds-0.1))):Math.max(0,seconds/2);
      const file=path.join(dir,'creatorize-frame-thumbnail.jpg');
      const result=spawnSync('ffmpeg',['-y','-loglevel','error','-ss',String(at),'-i',project.export_path,'-frames:v','1','-q:v','2',file],{windowsHide:true,encoding:'utf8'});
      if(result.error||result.status!==0||!fs.existsSync(file))throw new Error(result.error?.message||result.stderr||'Could not extract a thumbnail frame.');
      saveProject(id,{thumbnail_path:file});
      log(`Saved a thumbnail frame at ${at.toFixed(1)} seconds.\n`);
    }else if(stage==='upload'){
      if(!options.confirmed)throw new Error('Review the video and confirm upload first.');
      const token=await youtubeToken();
      const packagePath=path.join(dir,'package.json');const packageData=fs.existsSync(packagePath)?parse(fs.readFileSync(packagePath,'utf8'))||{}:{};
      const result=await uploadYouTube(project.export_path,token,{title:options.title||project.title,description:options.description||packageData.description||'',privacyStatus:options.privacyStatus||'private'},path.join(dir,'youtube-upload.json'),p=>log(`Upload ${Math.round(p*100)}%\n`));
      fs.writeFileSync(path.join(dir,'youtube-result.json'),JSON.stringify(result,null,2));saveProject(id,{status:'Review'});
      log(`YouTube video ID: ${result.id}\n`);
    }else if(stage==='youtube-thumbnail'){
      if(!project.youtube_id)throw new Error('Upload the video before setting its YouTube thumbnail.');
      await setYouTubeThumbnail(project.youtube_id,project.thumbnail_path,await youtubeToken());
      log('YouTube thumbnail updated.\n');
    }else if(stage==='schedule'){
      if(!options.confirmed)throw new Error('Confirm the publish time before scheduling.');
      if(!project.youtube_id)throw new Error('Upload the video before scheduling it.');
      const result=await scheduleYouTubeVideo(project.youtube_id,options.publishAt,await youtubeToken());
      saveProject(id,{status:'Scheduled',scheduled_at:result.status?.publishAt||new Date(options.publishAt).toISOString()});
    }else if(stage==='publish'){
      if(!options.confirmed)throw new Error('Confirm public publishing first.');
      if(!project.youtube_id)throw new Error('Upload the video before publishing it.');
      await publishYouTubeVideo(project.youtube_id,await youtubeToken());
      saveProject(id,{status:'Published',scheduled_at:''});
    }else if(stage==='sound'){
      if(!project.voice_path)throw new Error('Add voiceover before sound design.');
      const tighten=options.tighten!=null?!!options.tighten:usesFlatKit(project.style);
      const prepared=await cleanAudio(project.voice_path,dir,log,'ffmpeg','ffprobe',signal,{tightenPauses:tighten});
      if(options.tighten){for(const name of ['timing.json','voice-whisper.wav'])fs.rmSync(path.join(dir,name),{force:true});saveProject(id,{export_path:''});log('Silences trimmed. Time the words again before building.\n');}
      log(`Cleaned narration: ${prepared.clean}\n`);
    }else if(stage==='mix'&&isLocalStyle&&project.scene?.shots?.length){
      log('Narration, music and style effects are combined during local export.\n');
    }else if(stage==='mix'){
      if(!['flat'].includes(project.scene?.kit)||!project.scene?.shots?.length)throw new Error('Build the scenes first: the sound design follows every shot.');
      log('Reading where every shot starts and ends\n');
      if(!project.music_path){const score=await flatAudio.renderSceneMusic(project.scene,dir,log);log(score?'Music scored to the shots.\n':'No music needed.\n');}else log('Using your chosen music.\n');
      const sfx=await flatAudio.renderSceneAudio(project.scene,dir,log);
      log(sfx?'Sound effects placed on their moments.\n':'No sound effects needed.\n');
      fs.writeFileSync(path.join(dir,'audio','mixed.json'),JSON.stringify({at:new Date().toISOString()}));
    }else if(stage==='script'){
      log(`Writing narration with ${aiProvider}.\n`);
      const draft=String(await launchAgent(promptFor(project,'script',options),dir,log)).trim().replace(/^\x60{3}(?:\w+)?\s*/,'').replace(/\s*\x60{3}$/,'').trim();
      if(!draft)throw new Error('The assistant returned an empty script. Please try again.');
      saveProject(id,{script:draft,status:'Editing'});
      broadcast({type:'script-draft',projectId:id,stage:'script',text:draft});
      log('Script ready to review. If you already added narration, replace or retime it to match.\n');
    }else if(stage==='verify'&&project.scene?.kit==='blender-uss'){
      if(!project.scene.preview_path||!fs.existsSync(project.scene.preview_path))throw new Error('Build the Blender preview before reviewing it.');
      const folder=path.join(dir,'verification');fs.mkdirSync(folder,{recursive:true});const issues=[];
      for(let i=0;i<project.scene.shots.length;i++){
        const shot=project.scene.shots[i],at=project.scene.shots.slice(0,i).reduce((sum,s)=>sum+s.duration,0)+shot.duration*.5;
        const image=path.join(folder,`blender-shot-${String(i+1).padStart(3,'0')}.jpg`);
        const raw=spawnSync('ffmpeg',['-y','-v','error','-ss',String(at),'-i',project.scene.preview_path,'-vf','scale=96:160','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{windowsHide:true,maxBuffer:1024*1024});
        if(raw.status!==0||!raw.stdout?.length){issues.push({shotId:shot.id,severity:'error',description:'Could not extract a review frame.'});continue;}
        const stats=flatQA.frameStats(raw.stdout)[0];
        if(!stats||stats.mean<0.035)issues.push({shotId:shot.id,severity:'warning',description:'The midpoint frame is unusually dark; review its lighting and framing.'});
        const jpg=spawnSync('ffmpeg',['-y','-v','error','-ss',String(at),'-i',project.scene.preview_path,'-frames:v','1','-q:v','3',image],{windowsHide:true});
        if(jpg.status!==0)issues.push({shotId:shot.id,severity:'warning',description:'Could not save the review still.'});
      }
      const review={summary:`Checked ${project.scene.shots.length} rendered shot midpoints for missing or very dark frames. Review the saved stills and motion yourself.`,issues};
      fs.writeFileSync(path.join(folder,'review.json'),JSON.stringify(review,null,2));log(`${review.summary}\n`);broadcast({type:'project',project:getProject(id)});output=JSON.stringify(review);
    }else if(stage==='fix'&&project.scene?.kit==='blender-uss'){
      if(!commandExists(aiProvider))throw new Error(`The ${aiProvider} CLI is not available. Install and sign in, then try again.`);
      const instruction=String(options.instruction||options.target||'').trim();if(!instruction)throw new Error('Describe the shot change you want.');
      const scene=project.scene,old=scene.uss;if(!old)throw new Error('This project has no saved USS document.');
      const shotId=typeof options.shotId==='string'?options.shotId:'';
      const prompt=`Edit this Creatorize 3D Cartoon Shorts USS v1 scene plan. Return ONLY the complete USS JSON. Keep the original characters and style, preserve every shot id and exact start/end time, and change only what the request requires. Only use the schema's supported fields and vocabularies. Do not copy third-party characters or assets. Scope: ${String(options.target||'Whole video')}; selected shot: ${shotId||'none'}. Request: ${instruction.slice(0,3000)}\n\nUSS:\n${JSON.stringify(old)}`;
      const edited=extractJson(String(await launchAgent(prompt,dir,log))),checked=ussEngine.validateUSS(edited);
      if(!checked.ok)throw new Error(`The edit did not match the Blender scene contract:\n${checked.errors.slice(0,10).map(e=>`${e.path||'(root)'}: ${e.message}`).join('\n')}`);
      if(checked.value.shots.length!==old.shots.length||checked.value.shots.some((s,i)=>s.id!==old.shots[i].id||Math.abs(s.start-old.shots[i].start)>.001||Math.abs(s.end-old.shots[i].end)>.001))throw new Error('The edit changed the shot timeline. Ask for a visual change without changing timing.');
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      const blenderBin=require('./blender.cjs').resolveBlender(getSetting);if(!blenderBin)throw new Error('Blender is required to apply this edit.');
      const previewPath=await renderCartoonPreview(checked.value,blenderBin,audio,dir,log,signal,project.music_path);
      db.prepare('INSERT INTO scene_edits (project_id,previous_scene_json,instruction,created_at) VALUES (?,?,?,?)').run(id,JSON.stringify(scene),instruction.slice(0,500),new Date().toISOString());
      const updatedScene={...scene,uss:checked.value,preview_path:previewPath};
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(updatedScene,null,2));saveProject(id,{scene_json:JSON.stringify(updatedScene),status:'Editing',export_path:''});
      log('Blender scene updated and preview rerendered. Use Undo to restore the previous version.\n');broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:updatedScene.shots.length});
    }else if(stage==='verify'&&project.scene?.renderEngine==='modern-gl'){
      if(!project.scene.preview_path||!fs.existsSync(project.scene.preview_path))throw new Error('Build the ModernGL preview before reviewing it.');
      const folder=path.join(dir,'verification');fs.mkdirSync(folder,{recursive:true});const issues=[];
      for(let i=0;i<project.scene.shots.length;i++){
        const shot=project.scene.shots[i],at=project.scene.shots.slice(0,i).reduce((sum,s)=>sum+s.duration,0)+shot.duration*.5;
        const image=path.join(folder,`modern-gl-shot-${String(i+1).padStart(3,'0')}.jpg`);
        const raw=spawnSync('ffmpeg',['-y','-v','error','-ss',String(at),'-i',project.scene.preview_path,'-vf','scale=96:160','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{windowsHide:true,maxBuffer:1024*1024});
        if(raw.status!==0||!raw.stdout?.length){issues.push({shotId:shot.id,severity:'error',description:'Could not extract a review frame.'});continue;}
        const stats=flatQA.frameStats(raw.stdout)[0];
        if(!stats||stats.mean<0.04)issues.push({shotId:shot.id,severity:'warning',description:'The midpoint frame is unusually dark; inspect its lighting and framing.'});
        const jpg=spawnSync('ffmpeg',['-y','-v','error','-ss',String(at),'-i',project.scene.preview_path,'-frames:v','1','-q:v','3',image],{windowsHide:true});
        if(jpg.status!==0)issues.push({shotId:shot.id,severity:'warning',description:'Could not save the review still.'});
      }
      const review={summary:`Checked ${project.scene.shots.length} ModernGL rendered shot midpoints for missing or very dark frames. Review the saved stills and motion yourself.`,issues};
      fs.writeFileSync(path.join(folder,'review.json'),JSON.stringify(review,null,2));log(`${review.summary}\n`);broadcast({type:'project',project:getProject(id)});output=JSON.stringify(review);
    }else if(stage==='verify'&&(isLocalStyle||isUssStyle)){
      if(!project.scene?.shots?.length)throw new Error('Build the scenes before checking the frames.');
      const frames=await renderKeyframes(project.scene,dir,()=>{},renderLook(project.style));
      const issues=[];
      for(const frame of frames){
        const raw=spawnSync('ffmpeg',['-v','error','-i',frame.file,'-vf','scale=180:320','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{windowsHide:true,maxBuffer:1024*1024});
        if(raw.status!==0)throw new Error('Could not inspect a rendered frame.');
        const stat=flatQA.frameStats(raw.stdout)[0];
        if(!stat||stat.mean<0.04)issues.push({shotId:frame.shotId,severity:'warning',description:`Frame at ${frame.time.toFixed(1)}s is unusually dark; inspect it.`});
      }
      const review={summary:`Rendered ${frames.length} stills across ${project.scene.shots.length} shots. Automated checks only flag unusually dark images; review story, framing and motion yourself.`,issues};
      fs.writeFileSync(path.join(dir,'verification','review.json'),JSON.stringify(review,null,2));
      log(`${review.summary}\n`);
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify(review);
    }else if(stage==='fix'&&project.scene?.renderEngine==='modern-gl'){
      const instruction=String(options.instruction||options.target||'').trim();
      if(!instruction)throw new Error('Describe the shot change you want.');
      const old=project.scene?.uss;
      if(!old)throw new Error('This project has no saved ModernGL USS document.');
      const shotId=typeof options.shotId==='string'?options.shotId:'';
      const prompt=`Edit this Creatorize 3D Cartoon Shorts USS v1 scene plan. Return ONLY the complete USS JSON. Keep the original characters and style, preserve every shot id and exact start/end time, and change only what the request requires. Only use the schema's supported fields and vocabularies. Do not copy third-party characters or assets. Scope: ${String(options.target||'Whole video')}; selected shot: ${shotId||'none'}. Request: ${instruction.slice(0,3000)}\n\nUSS:\n${JSON.stringify(old)}`;
      const edited=extractJson(String(await launchAgent(prompt,dir,log)));
      const assetIds=new Set(library.castMenu(libraryIndex(),library.DIRECTOR_CAST_LIMIT).map(asset=>asset.id));
      const checked=ussEngine.validateUSS(edited,{assetIds});
      if(!checked.ok)throw new Error(`The edit did not match the ModernGL scene contract:\n${checked.errors.slice(0,12).map(e=>`${e.path||'(root)'}: ${e.message}`).join('\n')}`);
      if(checked.value.shots.length!==old.shots.length||checked.value.shots.some((s,i)=>s.id!==old.shots[i].id||Math.abs(s.start-old.shots[i].start)>.001||Math.abs(s.end-old.shots[i].end)>.001))throw new Error('The edit changed the shot timeline. Ask for a visual change without changing timing.');
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      if(!audio||!fs.existsSync(audio))throw new Error('Add narration before rerendering the ModernGL scene.');
      const preview=await animationEngine.buildPreview({uss:checked.value,projectDir:dir,voice:audio,timing:project.timing,pythonBin:getSetting('python_bin'),workspace:baseDir,appRoot:app.getAppPath(),log,signal});
      db.prepare('INSERT INTO scene_edits (project_id,previous_scene_json,instruction,created_at) VALUES (?,?,?,?)').run(id,JSON.stringify(project.scene),instruction.slice(0,500),new Date().toISOString());
      const updated=animationEngine.modernGlScene(checked.value,preview);
      updated.duration=project.scene.duration;
      updated.flow_prompt_path=project.scene.flow_prompt_path;
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(updated,null,2));
      saveProject(id,{scene_json:JSON.stringify(updated),status:'Editing',export_path:''});
      log('ModernGL scene updated and preview rerendered. Use Undo to restore the previous version.\n');
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:updated.shots.length});
    }else if(stage==='fix'&&isLocalStyle){
      // Click-to-change: the assistant patches the scene plan inside the style's vocabulary.
      const instruction=String(options.instruction||options.target||'').trim();
      if(!instruction)throw new Error('Describe the change you want in the assistant panel.');
      if(!project.scene?.shots?.length)throw new Error('Build the scenes before editing them.');
      const provider=String(getSetting('ai_provider')||'codex');
      if(!commandExists(provider))throw new Error(`The ${provider} CLI is not available. Install and sign in, then try again.`);
      const patched=assertScene(await sceneEdit.editScene(provider,project.scene,instruction,dir,log,{shotId:typeof options.shotId==='string'?options.shotId:undefined,elementId:typeof options.elementId==='string'?options.elementId:undefined}));
      if(patched.plan){const { assertStory } = require('./story-model.cjs');assertStory(patched.plan);}
      db.prepare('INSERT INTO scene_edits (project_id,previous_scene_json,instruction,created_at) VALUES (?,?,?,?)').run(id,JSON.stringify(project.scene),instruction.slice(0,500),new Date().toISOString());
      saveProject(id,{scene_json:JSON.stringify(patched),status:'Editing',export_path:''});
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(patched,null,2));
      log(`Applied the change with ${provider}. Use Undo scene edit to revert.\n`);
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:patched.shots.length});
    }else if(stage==='pack'&&isLocalStyle){
      const pack={titles:[project.title],description:project.script.trim(),thumbnailPrompt:''};
      output=JSON.stringify(pack);log('Prepared the supplied title and narration for review.\n');
    } else if(stage==='build'&&project.style===CARTOON_3D_STYLE){
      if(!project.script.trim())throw new Error('Write or paste the narration before building 3D Cartoon Shorts.');
      if(!commandExists(aiProvider))throw new Error(`The ${aiProvider} CLI is not available. Install and sign in, then try again.`);
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      if(!audio||!fs.existsSync(audio))throw new Error('Add a narration recording and clean it before building this style.');
      const engine=options.engine==='modern-gl'?'modern-gl':'threejs';
      const duration=await probeDuration(audio);
      log(`Planning a 3D cartoon film with ${aiProvider}; narration is ${duration.toFixed(1)} seconds.\n`);
      const castIndex=libraryIndex();
      const raw=extractJson(String(await launchAgent(cartoonUssPrompt(project,{...options,audioDuration:duration},castIndex),dir,log)));
      const assetIds=new Set(library.castMenu(castIndex,library.DIRECTOR_CAST_LIMIT).map(asset=>asset.id));
      const kit=ussEngine.validateUSS(raw,{assetIds});
      if(!kit.ok)throw new Error(`The scene plan did not match the Three.js engine contract:\n${kit.errors.slice(0,12).map(e=>`${e.path||'(root)'}: ${e.message}`).join('\n')}`);
      const uss=kit.value;
      const requestedDuration=uss.shots.at(-1)?.end||0;
      if(!requestedDuration||Math.abs(requestedDuration-duration)>Math.max(0.75,duration*0.025))throw new Error(`The shot plan ends at ${requestedDuration.toFixed(2)}s, but the cleaned narration is ${duration.toFixed(2)}s. Rebuild with a plan that covers the audio.`);
      uss.shots[uss.shots.length-1].end=duration;
      const assetsCheck=ussEngine.validateUSS(uss,{assetIds});if(!assetsCheck.ok)throw new Error(`Generated set assets failed validation: ${assetsCheck.errors.map(e=>e.message).join('; ')}`);
      const flowPrompts=uss.environments.map(env=>{const matching=uss.shots.filter(s=>s.environment===env.id).slice(0,5);const beats=matching.map(s=>`${s.start.toFixed(1)}-${s.end.toFixed(1)}s: ${s.caption||s.id}; ${s.camera} framing, cast ${s.cast.map(c=>uss.characters.find(ch=>ch.id===c.character)?.name||c.character).join(', ')}`).join('\n');return `ENVIRONMENT: ${env.id} (${env.kind})\nCreate one original, richly detailed 3D cartoon film set for “${project.title}” about ${project.topic}. ${String(options.directions||project.directions||'').slice(0,500)}\nVisual continuity: polished stylized 3D feature-animation lighting, tactile materials, strong depth layers, vertical 9:16 composition, clear central stage for animated characters, no visible people, no writing, no logos, no watermark.\nShot beats using this set:\n${beats}`;}).join('\n\n------------------------------\n\n');
      const flowPromptPath=path.join(dir,'flow-shot-prompts.txt');fs.writeFileSync(flowPromptPath,flowPrompts,'utf8');
      let scene;
      if(engine==='modern-gl'){
        const planned=animationEngine.modernGlScene(uss,'');
        planned.duration=duration;planned.flow_prompt_path=flowPromptPath;
        fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(planned,null,2));
        saveProject(id,{scene_json:JSON.stringify(planned),status:'Building',export_path:''});
        broadcast({type:'project',project:getProject(id)});
        log(`Planned ${uss.shots.length} shots. Rendering ModernGL preview...\n`);
        const preview=await animationEngine.buildPreview({uss,projectDir:dir,voice:audio,timing:project.timing,pythonBin:getSetting('python_bin'),workspace:baseDir,appRoot:app.getAppPath(),log,signal});
        scene=animationEngine.modernGlScene(uss,preview);
      }else{
        scene=cartoonThreeScene(uss);
      }
      scene.duration=duration;scene.flow_prompt_path=flowPromptPath;
      const selectedCast=uss.characters.filter(character=>character.asset).map(character=>`${character.name}: ${character.asset}`);
      log(selectedCast.length?`Automatically selected character assets: ${selectedCast.join('; ')}.\n`:'No suitable catalog asset selected; using original built-in characters.\n');
      log(`${engine==='modern-gl'?'ModernGL':'Three.js'} scene ready: ${uss.shots.length} shots. Flow environment prompts saved to flow-shot-prompts.txt.\n`);
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));
      saveProject(id,{scene_json:JSON.stringify(scene),status:'Editing',export_path:''});
      log(`${engine==='modern-gl'?'ModernGL':'Three.js'} scene ready: ${scene.shots.length} shots, ${duration.toFixed(1)} seconds. Review it in the editor, then export the film.\n`);
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:scene.shots.length});
    } else if(stage==='build'&&isDocumentary){
      const researchFile=path.join(dir,'research.json');
      const research=fs.existsSync(researchFile)?parse(fs.readFileSync(researchFile,'utf8'))||{}:{};
      const voicePath=project.voice_path&&fs.existsSync(project.voice_path)?project.voice_path:null;
      const duration=voicePath?await probeDuration(voicePath):Math.max(10,Number(project.duration||3)*60);
      const blenderBin=require('./blender.cjs').resolveBlender(getSetting);
      const built=await documentary.buildNativeDocumentary(dir,{script:project.script,title:project.title,topic:project.topic,duration,sources:research.sources||[],claims:research.claims||[],assets:research.assets||[],voicePath,words:project.timing?.words||[],blenderBin,quality:project.quality,signal,log});
      const scene=assertScene(built.scene);
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));
      fs.writeFileSync(path.join(dir,'timing.json'),JSON.stringify({words:scene.captions},null,2));
      saveProject(id,{scene_json:JSON.stringify(scene),voice_path:built.voice,status:'Editing',export_path:''});
      log('Built the procedural 3D documentary. Illustrative visuals are labeled; add sourced archive assets for evidence shots. Scrub the preview, then export.\n');
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:scene.shots.length});
    }else if(stage==='verify'&&isDocumentary){
      const planFile=path.join(dir,'documentary-plan.json');if(!fs.existsSync(planFile))throw new Error('Build the documentary before reviewing it.');
      const plan=documentarySpec.upgradeDocumentaryPlan(parse(fs.readFileSync(planFile,'utf8'))),issues=[];
      const attached=new Set(plan.assets.map(asset=>asset.id));
      for(const shot of plan.shots){
        const sources=shot.claimIds.flatMap(claimId=>plan.claims.find(claim=>claim.id===claimId)?.sourceIds||[]);
        if(!shot.assetIds.some(id=>attached.has(id)))issues.push({shotId:shot.id,severity:'warning',description:'Illustrative procedural shot; no sourced image is attached.'});
        if(shot.claimIds.length&&!sources.length)issues.push({shotId:shot.id,severity:'error',description:'Claim link has no source record.'});
      }
      for(const asset of plan.assets){const file=path.resolve(dir,asset.path);if(!file.startsWith(path.resolve(dir)+path.sep)||!fs.existsSync(file))issues.push({shotId:plan.shots.find(s=>s.assetIds.includes(asset.id))?.id||asset.id,severity:'error',description:`Source image is missing: ${asset.title||asset.id}.`});}
      const review={summary:`Checked ${plan.shots.length} documentary shots for source-image attachments and valid claim links. This is a structural check, not visual fact verification.`,issues};
      const reviewDir=path.join(dir,'verification');fs.mkdirSync(reviewDir,{recursive:true});fs.writeFileSync(path.join(reviewDir,'review.json'),JSON.stringify(review,null,2));log(`${review.summary}\n`);broadcast({type:'project',project:getProject(id)});output=JSON.stringify(review);
    }else if(stage==='fix'&&isDocumentary){
      if(!commandExists(aiProvider))throw new Error(`The ${aiProvider} CLI is not available. Install and sign in, then try again.`);
      const instruction=String(options.instruction||'').trim();if(!instruction)throw new Error('Describe the documentary change you want.');
      const planFile=path.join(dir,'documentary-plan.json');if(!fs.existsSync(planFile))throw new Error('Build the documentary before editing shots.');
      const before=documentarySpec.upgradeDocumentaryPlan(parse(fs.readFileSync(planFile,'utf8'))),shotId=String(options.shotId||'');
      if(shotId&&!before.shots.some(shot=>shot.id===shotId))throw new Error(`Unknown documentary shot ${shotId}.`);
      const prompt=`Edit this documentary direction plan. Return ONLY one complete JSON plan that passes the v2 documentary schema. Only alter visual direction fields: purpose, mode, camera, lighting, transition, soundCue. Preserve every shot ID, timing, narration, claimIds, assetIds, plus all sources, claims and assets exactly. Use only supported modes archive_table/map/reconstruction; camera framing wide/medium/close/overhead; and camera moves slow_push_in/slow_pull_out/pan_left/pan_right/tilt_up/tilt_down/static. ${shotId?`Only edit shot ${shotId}; leave all other shots byte-for-byte unchanged.`:'Apply the instruction to the smallest number of shots necessary.'} Do not invent sourced facts or asset references.\nREQUEST: ${instruction.slice(0,2500)}\nPLAN:\n${JSON.stringify(before)}`;
      const edited=documentarySpec.validateDocumentaryPlan(extractJson(String(await launchAgent(prompt,dir,log))));
      const locked=['version','sources','claims','assets'];for(const key of locked)if(JSON.stringify(edited[key])!==JSON.stringify(before[key]))throw new Error(`The edit changed protected ${key}. Please retry with a visual-only request.`);
      if(edited.shots.length!==before.shots.length)throw new Error('The edit changed the shot count.');
      for(let i=0;i<before.shots.length;i++){const a=before.shots[i],b=edited.shots[i];for(const key of ['id','start','end','narration','claimIds','assetIds','characterIds','image'])if(JSON.stringify(a[key])!==JSON.stringify(b[key]))throw new Error(`The edit changed protected ${key} in ${a.id}.`);if(shotId&&a.id!==shotId&&JSON.stringify(a)!==JSON.stringify(b))throw new Error(`The edit changed unselected shot ${a.id}.`);for(const key of Object.keys(b))if(!['id','start','end','narration','claimIds','assetIds','characterIds','purpose','mode','camera','lighting','soundCue','transition','image'].includes(key))throw new Error(`Unsupported field ${key} in ${b.id}.`);}
      const priorPlan=fs.readFileSync(planFile,'utf8'),priorScene=project.scene;
      try{
        const words=project.timing?.words||[];const built=await documentary.renderNativePlan(dir,{plan:edited,title:project.title,topic:project.topic,duration:project.scene.duration||Number(project.duration)*60,voicePath:project.voice_path,words,log});
        const scene=assertScene(built.scene);db.prepare('INSERT INTO scene_edits (project_id,previous_scene_json,instruction,created_at) VALUES (?,?,?,?)').run(id,JSON.stringify(priorScene),instruction.slice(0,500),new Date().toISOString());
        fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));saveProject(id,{scene_json:JSON.stringify(scene),status:'Editing',export_path:''});log('Documentary shot plan updated and the preview refreshed. Use Undo to restore the previous shot plan.\n');broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:scene.shots.length});
      }catch(error){fs.writeFileSync(planFile,priorPlan);fs.writeFileSync(path.join(dir,'film','film','film.js'),require('./documentary-native.cjs').buildFilmSource(before,project.title,project.topic));throw error;}
    } else if(stage==='build'&&isLocalStyle){
      if(!project.script.trim())throw new Error('Paste your narration script before building.');
      if(!project.voice_path)throw new Error('Add your voiceover before building.');
      if(!project.timing?.words?.length)throw new Error('Clean and time your voiceover before building.');
      const clean=path.join(dir,'voice-clean.wav'),audio=fs.existsSync(clean)?clean:project.voice_path;
      const duration=await probeDuration(audio);
      const provider=String(getSetting('ai_provider')||'codex');
      let scene=null;
      if(styleBuildAgent.supports(project.style,provider)){
        try{
          scene=assertScene(await styleBuildAgent.buildStyleScene(project.style,project,duration,dir,log,provider));
          log(`Built with ${provider} art direction inside the supplied ${project.style} rules. Review the scene before exporting.\n`);
        }catch(error){
          log(`Assistant planning failed: ${error.message}\nFalling back to the local planner.\n`);
        }
      }
      if(!scene){
        scene=assertScene(styleScenes.buildStyleScene(project.style,project,duration));
        log(`Built locally with the supplied ${project.style} rules. Review the scene before exporting.\n`);
      }
      // Scene art the assistant requested: generate or load from the project cache.
      const imageBeats=(scene.plan?.beats||[]).filter(beat=>beat.image);
      if(imageBeats.length){
        scene.plan.assets=scene.plan.assets||[];
        const imageProvider=String(getSetting('image_provider')||'fal');
        for(const beat of imageBeats){
          try{
            const {file,cached}=await imageGen.generateImage({provider:imageProvider,prompt:beat.image,dir,onLog:log,signal:options.signal,format:scene.format==='wide'?'wide':'vertical',falKey:getSetting('fal_key')||'',geminiKey:getSetting('gemini_key')||'',comfyUrl:getSetting('comfyui_url')||''});
            scene.plan.assets.push({src:assetDataUrl(file),label:String(beat.image).slice(0,60)});
            beat.assetIndex=scene.plan.assets.length-1;
            log(`${cached?'Reused cached':'Generated'} scene art ${scene.plan.assets.length}/${imageBeats.length}.\n`);
          }catch(error){ log(`Scene art skipped: ${error.message}\n`); }
        }
      }
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));
      saveProject(id,{scene_json:JSON.stringify(scene),status:'Editing',export_path:''});
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify({shots:scene.shots.length});
    }else if(['build','verify','fix'].includes(stage)){
      throw new Error('This legacy generation method has been removed.');
    }else if(stage==='pack')output=await launchAgent(promptFor(project,stage,options),dir,log);
    if (stage === 'pack') { const pack = extractJson(output); fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pack,null,2)); saveProject(id, { thumbnail_prompt: pack.thumbnailPrompt || '' }); }
    db.prepare("UPDATE jobs SET status = 'complete', finished_at = ? WHERE id = ?").run(new Date().toISOString(), job.lastInsertRowid);
  } catch (error) {
    db.prepare("UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?").run(String(error.message || error), new Date().toISOString(), job.lastInsertRowid);
    saveProject(id, { status:stage==='build'?'Building':'Editing' });
    throw error;
  } finally { running.delete(id); broadcast({ type:'project', project:getProject(id) }); }
  return getProject(id);
}
const routineStages=['script','voice','align','build','verify','sound','render','pack'];
const activeRoutines=new Set();
function routineRow(id){const row=db.prepare('SELECT * FROM routine_runs WHERE id = ?').get(id);return row?{...row,options:parse(row.options_json)||{}}:null;}
function listRoutines(){return db.prepare('SELECT * FROM routine_runs ORDER BY id DESC').all().map(row=>({...row,options:parse(row.options_json)||{}}));}
function routineStageNeeded(stage,project){
  const dir=projectDir(project.id);
  if(stage==='script')return !project.script?.trim();
  if(stage==='voice')return !project.voice_path;
  if(stage==='align')return !project.timing?.words?.length&&!!getSetting('whisper_bin')&&!!getSetting('whisper_model');
  if(stage==='build')return project.status==='Building'||!project.scene?.shots?.length;
  if(stage==='verify')return !fs.existsSync(path.join(dir,'verification','review.json'));
  if(stage==='sound')return !fs.existsSync(path.join(dir,'voice-clean.wav'));
  if(stage==='render')return !project.export_path||!fs.existsSync(project.export_path);
  if(stage==='pack')return !fs.existsSync(path.join(dir,'package.json'));
  return true;
}
async function executeRoutine(id){
  if(activeRoutines.has(id))return;
  const run=routineRow(id);if(!run)return;
  activeRoutines.add(id);
  db.prepare("UPDATE routine_runs SET status = 'running', error = '', updated_at = ? WHERE id = ?").run(new Date().toISOString(),id);
  broadcast({type:'routine',run:routineRow(id)});
  try{
    if(run.options.auto && run.stage_index===0){
      const project=getProject(run.project_id),dir=projectDir(run.project_id),researchFile=path.join(dir,'auto-research.json');
      if(!project)throw new Error('Routine project was deleted.');
      if(!fs.existsSync(researchFile)){
        broadcast({type:'job-log',projectId:project.id,stage:'research',text:'Searching recent YouTube videos for comparable audience interests.\n'});
        const token=await youtubeToken();
        const query=`${project.topic} ${project.style}`;
        const discovered=await youtubeDiscoverVideos(query,token);
        let channelVideos=[];
        if(project.style==='Roblox Shorts'){
          const channel=await youtubeRecentVideos('@Offline_Hearts',token);
          channelVideos=channel.videos.map(video=>({...video,channel:channel.channel.title}));
        }
        const cutoff=Date.now()-90*86400000,recent=video=>Date.parse(video.publishedAt)>=cutoff;
        const videos=project.style==='Roblox Shorts'?autoResearch.rankBalancedVideos(channelVideos.filter(recent),discovered.filter(recent)):autoResearch.rankVideos(discovered.filter(recent));
        if(!videos.length)throw new Error('No comparable recent YouTube videos were found. Try a broader topic.');
        const provider=getSetting('ai_provider')||'codex';
        if(!commandExists(provider))throw new Error(`The selected ${provider} assistant is not available. Check Settings.`);
        const response=await runAI(provider,autoResearch.researchPrompt(project.style,project.topic,videos),dir,text=>broadcast({type:'job-log',projectId:project.id,stage:'research',text}));
        const concept=autoResearch.parseConcept(response,videos);
        fs.writeFileSync(researchFile,JSON.stringify({version:1,query,seedChannels:project.style==='Roblox Shorts'?['https://www.youtube.com/@Offline_Hearts']:[],checkedAt:new Date().toISOString(),videos,concept,originalDirections:project.directions||''},null,2),{flag:'wx'});
      }
      const research=parse(fs.readFileSync(researchFile,'utf8'));
      if(!research?.concept?.title||!research?.concept?.angle)throw new Error('The saved research is incomplete.');
      if(!project.script.trim())saveProject(project.id,{topic:research.concept.title,title:research.concept.title,directions:[research.originalDirections,research.concept.angle].filter(Boolean).join('\n')});
      broadcast({type:'project',project:getProject(project.id)});
    }
    for(let index=run.stage_index;index<routineStages.length;index++){
      const stage=routineStages[index],project=getProject(run.project_id);
      if(!project)throw new Error('Routine project was deleted.');
      if(stage==='align'){
        // Preserve saved routine indices while preparing audio before building scenes.
        if(routineStageNeeded('sound',project))await runStage(run.project_id,'sound',{});
        if(!project.timing?.words?.length&&(!getSetting('whisper_bin')||!getSetting('whisper_model')))
          broadcast({type:'job-log',projectId:project.id,stage:'align',text:'Audio cleaned. Optional word timing skipped: no Whisper setup. Continuing without word-timed captions.\n'});
      }
      if(stage==='voice'&&!project.voice_path){
        if(run.options.auto){await runStage(run.project_id,'voice',{provider:String(getSetting('voice_provider')||'local')});db.prepare('UPDATE routine_runs SET stage_index = ?, updated_at = ? WHERE id = ?').run(index+1,new Date().toISOString(),id);broadcast({type:'routine',run:routineRow(id)});continue;}
        db.prepare("UPDATE routine_runs SET status = 'awaiting_voice', stage_index = ?, updated_at = ? WHERE id = ?").run(index,new Date().toISOString(),id);
        broadcast({type:'routine',run:routineRow(id)});
        return;
      }
      if(routineStageNeeded(stage,project)){
        await runStage(run.project_id,stage,{});
      }
      db.prepare('UPDATE routine_runs SET stage_index = ?, updated_at = ? WHERE id = ?').run(index+1,new Date().toISOString(),id);
      broadcast({type:'routine',run:routineRow(id)});
    }
    db.prepare("UPDATE routine_runs SET status = 'complete', updated_at = ? WHERE id = ?").run(new Date().toISOString(),id);
  }catch(error){
    db.prepare("UPDATE routine_runs SET status = 'failed', error = ?, updated_at = ? WHERE id = ?").run(String(error.message||error),new Date().toISOString(),id);
  }finally{activeRoutines.delete(id);broadcast({type:'routine',run:routineRow(id)});}
}
function startRoutine(projectId,options={}){
  const project=getProject(projectId);if(!project)throw new Error('Choose a project for this routine.');
  if(options.auto&&!Object.hasOwn(styleScenes.IDS,project.style))throw new Error('Automatic mode is not available for this style yet; it requires a prepared film folder.');
  if(db.prepare("SELECT id FROM routine_runs WHERE project_id = ? AND status IN ('running','queued','awaiting_voice')").get(projectId))throw new Error('A routine is already in progress for this project.');
  const now=new Date().toISOString();
  const result=db.prepare('INSERT INTO routine_runs (project_id,status,stage_index,options_json,started_at,updated_at) VALUES (?,?,?,?,?,?)').run(projectId,'queued',0,JSON.stringify(options),now,now);
  setTimeout(()=>executeRoutine(Number(result.lastInsertRowid)),0);
  return routineRow(Number(result.lastInsertRowid));
}
async function resumeInterruptedJobs(){
  const safeStages=new Set(['script','align','build','verify','fix','sound','render','pack']);
  const rows=db.prepare("SELECT id,project_id,stage,options_json FROM jobs WHERE status = 'interrupted' ORDER BY id DESC").all();
  const seen=new Set();
  for(const row of rows){
    if(seen.has(row.project_id)||!safeStages.has(row.stage))continue;
    seen.add(row.project_id);
    try{
      await runStage(row.project_id,row.stage,parse(row.options_json)||{});
      db.prepare("UPDATE jobs SET status = 'resumed' WHERE id = ?").run(row.id);
    }catch(error){broadcast({type:'job-log',projectId:row.project_id,stage:row.stage,text:`Automatic resume needs attention: ${error.message}\n`});}
  }
}
async function resumeInterruptedRoutines(){
  const runs=db.prepare("SELECT id FROM routine_runs WHERE status IN ('interrupted','queued') ORDER BY id").all();
  for(const run of runs){
    const routine=routineRow(run.id);
    db.prepare("UPDATE jobs SET status = 'resumed' WHERE project_id = ? AND status = 'interrupted' AND started_at >= ?").run(routine.project_id,routine.started_at);
    await executeRoutine(run.id);
  }
}

const voiceWorkflow=require('./voice-workflow.cjs').createVoiceWorkflow({getProject,runStage,canTime:()=>!!getSetting('whisper_bin')&&!!getSetting('whisper_model'),broadcast});
async function importRecording(id){
  if(running.has(id)||voiceWorkflow.active(id))throw new Error('Wait for the current project job to finish.');
    const result = await dialog.showOpenDialog(win, { properties:['openFile'], filters:[{name:'Audio',extensions:['wav','mp3','m4a','flac','ogg']}] });
    if (result.canceled) return null;
    const source = result.filePaths[0], dir = projectDir(id), target = path.join(dir, `voice${path.extname(source).toLowerCase()}`);
    fs.copyFileSync(source,target);
    for(const name of ['timing.json','voice-clean.wav','voice-whisper.wav'])fs.rmSync(path.join(dir,name),{force:true});
    saveProject(id,{voice_path:target,export_path:''});
    return getProject(id);
}

app.whenReady().then(() => {
  initDb();
  library.registerHandler(protocol, libraryRoot);
  ipcMain.handle('library:list', () => library.listPayload(libraryIndex()));
  ipcMain.handle('library:refresh', () => {
    const index = library.loadIndex(libraryRoot(), { refresh: true });
    return library.listPayload(index);
  });
  ipcMain.handle('projects:list', listProjects);
  ipcMain.handle('research:read',(_e,id)=>{
    if(!getProject(id))throw new Error('Project not found.');
    const file=path.join(projectDir(id),'research.json');
    if(!fs.existsSync(file))return {sources:[],claims:[],assets:[]};
    const record=parse(fs.readFileSync(file,'utf8'))||{};
    return {sources:Array.isArray(record.sources)?record.sources:[],claims:Array.isArray(record.claims)?record.claims:[],assets:Array.isArray(record.assets)?record.assets:[]};
  });
  ipcMain.handle('research:save',(_e,id,record)=>{
    if(!getProject(id))throw new Error('Project not found.');
    const sources=record?.sources,claims=record?.claims,assets=record?.assets||[];
    if(!Array.isArray(sources)||sources.length>100||!Array.isArray(claims)||claims.length>500||!Array.isArray(assets)||assets.length>500)throw new Error('Research needs valid source, claim, and asset lists.');
    const sourceIds=new Set();
    for(const source of sources){
      if(!source||typeof source.id!=='string'||sourceIds.has(source.id)||typeof source.title!=='string'||!source.title.trim()||typeof source.creator!=='string'||typeof source.license!=='string'||typeof source.url!=='string')throw new Error('Each source needs a unique ID, title, creator, rights note, and URL.');
      let url;try{url=new URL(source.url);}catch{throw new Error(`Invalid URL for ${source.title}.`);}if(!['http:','https:'].includes(url.protocol))throw new Error('Source URLs must use http or https.');sourceIds.add(source.id);
    }
    const claimIds=new Set();
    for(const claim of claims){if(!claim||typeof claim.id!=='string'||claimIds.has(claim.id)||typeof claim.text!=='string'||!claim.text.trim()||!Array.isArray(claim.sourceIds)||!claim.sourceIds.length||(claim.shotId&&!/^doc-shot-\d+$/.test(claim.shotId)))throw new Error('Each factual claim needs text, a valid optional shot, and at least one linked source.');for(const sourceId of claim.sourceIds)if(!sourceIds.has(sourceId))throw new Error(`Claim cites unknown source ${sourceId}.`);claimIds.add(claim.id);}
    for(const asset of assets){if(!asset||typeof asset.id!=='string'||typeof asset.path!=='string'||!asset.path||path.isAbsolute(asset.path)||asset.path.split(/[\\/]/).includes('..')||!sourceIds.has(asset.sourceId)||typeof asset.shotId!=='string'||!/^doc-shot-\d+$/.test(asset.shotId)||typeof asset.license!=='string')throw new Error('Each documentary asset needs a valid project path, shot, source and rights note.');}
    const data={version:1,sources,claims,assets};const dir=projectDir(id);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'research.json'),JSON.stringify(data,null,2));return data;
  });
  ipcMain.handle('research:openverse-images',async(_e,query)=>{
    const q=String(query||'').trim();if(q.length<2||q.length>200)throw new Error('Enter an image search between 2 and 200 characters.');
    const endpoint=new URL('https://api.openverse.org/v1/images/');endpoint.searchParams.set('q',q);endpoint.searchParams.set('page_size','12');endpoint.searchParams.set('license_type','commercial');endpoint.searchParams.set('mature','false');
    const response=await checkedFetch(endpoint.toString(),{headers:{Accept:'application/json'},timeout:20000});const result=await response.json();
    return (Array.isArray(result.results)?result.results:[]).map(item=>({id:String(item.id||''),url:String(item.url||''),thumbnail:String(item.thumbnail||''),title:String(item.title||'Untitled image'),creator:String(item.creator||'unknown'),creatorUrl:String(item.creator_url||''),landingUrl:String(item.foreign_landing_url||''),license:String(item.license||'unknown'),licenseVersion:String(item.license_version||''),licenseUrl:String(item.license_url||''),attribution:String(item.attribution||'')})).filter(item=>item.id&&item.url&&item.landingUrl);
  });
  ipcMain.handle('documentary:asset:add',async(_e,id,sourceId,shotId)=>{
    const project=getProject(id);if(!project||project.style!==DOCUMENTARY_STYLE)throw new Error('Choose a 3D Documentary project.');
    if(!/^doc-shot-\d+$/.test(String(shotId)))throw new Error('Choose a valid documentary shot.');
    const file=path.join(projectDir(id),'research.json');const record=fs.existsSync(file)?parse(fs.readFileSync(file,'utf8'))||{}:{sources:[],claims:[],assets:[]};
    const source=(record.sources||[]).find(item=>item.id===sourceId);if(!source)throw new Error('Add and select a source before attaching its image.');
    const picked=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Image files',extensions:['png','jpg','jpeg','webp']} ]});
    if(picked.canceled||!picked.filePaths[0])return record;
    if(fs.statSync(picked.filePaths[0]).size>25*1024*1024)throw new Error('Choose an image smaller than 25 MB.');
    const ext=path.extname(picked.filePaths[0]).toLowerCase();if(!['.png','.jpg','.jpeg','.webp'].includes(ext))throw new Error('Choose a PNG, JPG, or WebP image.');const assetId=`doc-asset-${require('node:crypto').randomBytes(8).toString('hex')}`;const name=`${assetId}${ext}`;const assetDir=path.join(projectDir(id),'film','assets');fs.mkdirSync(assetDir,{recursive:true});fs.copyFileSync(picked.filePaths[0],path.join(assetDir,name));
    const asset={id:assetId,path:path.join('film','assets',name),sourceId,license:source.license||'unknown',shotId,title:path.basename(picked.filePaths[0])};record.assets=[...(record.assets||[]),asset];fs.writeFileSync(file,JSON.stringify(record,null,2));return record;
  });
  ipcMain.handle('video:url', (_e,id,preview=false) => {
    const project = getProject(id);
    const file = preview ? project?.scene?.preview_path : project?.export_path;
    if(preview&&file){const resolved=path.resolve(file),root=path.resolve(projectDir(id));if(!resolved.startsWith(root+path.sep))throw new Error('Preview file is outside the project folder.');}
    return file && fs.existsSync(file) ? pathToFileURL(file).href : null;
  });
  ipcMain.handle('scene:review-frames',(_e,id)=>{
    const project=getProject(id);
    if(!project)throw new Error('Project not found.');
    return readReviewFrames(projectDir(id),project.scene?.kit,project.verification);
  });
  ipcMain.handle('projects:create', (_e, input) => {
    const id = `${safeName(input.title || input.topic)}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const projectStyle = input.style === '3D Documentary' ? DOCUMENTARY_STYLE : input.style || '3D reconstruction';
    db.prepare('INSERT INTO projects (id,title,topic,style,quality,duration,channel,directions,script,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,input.title || input.topic,input.topic,projectStyle,input.quality || 'Standard',Number(input.duration)||5,input.channel||'',input.directions||'',input.script||'',now,now);
    if(input.format||input.style==='3D Documentary')saveProject(id,{format:input.style==='3D Documentary'||input.format==='wide'?'wide':'vertical'});
    if(input.voiceFile&&fs.existsSync(input.voiceFile)){const dir=projectDir(id);fs.mkdirSync(dir,{recursive:true});const target=path.join(dir,`voice${path.extname(input.voiceFile).toLowerCase()}`);fs.copyFileSync(input.voiceFile,target);saveProject(id,{voice_path:target});}
    writeContext(getProject(id)); broadcast({ type:'project', project:getProject(id) }); return getProject(id);
  });
  ipcMain.handle('audio:pick',async()=>{const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Audio',extensions:['wav','mp3','m4a','flac','ogg']}]});if(result.canceled||!result.filePaths[0])return null;return {path:result.filePaths[0],name:path.basename(result.filePaths[0])};});
  ipcMain.handle('projects:update', (_e,id,fields) => saveProject(id,fields));
  ipcMain.handle('documentary:preview',(_e,filmDir)=>{
    const dir=path.resolve(String(filmDir||''));const projects=path.resolve(baseDir,'projects');
    if(!dir.startsWith(projects+path.sep)||path.basename(dir)!=='film')throw new Error('Not a project film folder.');
    return require('./documentary-render.cjs').previewUrl(dir);
  });
  ipcMain.handle('documentary:import',async(_e,id)=>{
    const project=getProject(id);if(!project)throw new Error('Project not found.');
    if(running.has(id))throw new Error('Wait for the current step to finish.');
    const result=await dialog.showOpenDialog(win,{title:'Choose a Documentary Depth film folder',properties:['openDirectory']});
    if(result.canceled||!result.filePaths[0])return null;
    const imported=documentary.importFilm(result.filePaths[0],projectDir(id));
    const saved=saveProject(id,{script:imported.script,scene_json:JSON.stringify({shots:[]}),export_path:'',status:'Editing'});
    broadcast({type:'project',project:saved});return {title:imported.title};
  });
  ipcMain.handle('projects:open', (_e,id) => shell.openPath(projectDir(id)));
  ipcMain.handle('projects:delete', (_e,id) => {
    const project=getProject(id);if(!project)throw new Error('This project no longer exists.');
    db.prepare('DELETE FROM jobs WHERE project_id = ?').run(id);
    db.prepare('DELETE FROM routine_runs WHERE project_id = ?').run(id);
    db.prepare('DELETE FROM memory WHERE project_id = ?').run(id);
    db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    fs.rmSync(projectDir(id),{recursive:true,force:true});
    broadcast({ type:'delete-project', projectId:id });
  });
  ipcMain.handle('jobs:run', (_e,id,stage,options) => runStage(id,stage,options));
  ipcMain.handle('routines:list',listRoutines);
  ipcMain.handle('routines:research',(_e,id)=>{const project=getProject(id);if(!project)throw new Error('Project not found.');const file=path.join(projectDir(id),'auto-research.json');return fs.existsSync(file)?parse(fs.readFileSync(file,'utf8')):null;});
  ipcMain.handle('routines:start',(_e,projectId,options)=>startRoutine(projectId,options));
  ipcMain.handle('routines:resume',(_e,id)=>{const run=routineRow(id);if(!run||!['failed','interrupted','awaiting_voice'].includes(run.status))throw new Error('This routine cannot be resumed.');if(run.status==='awaiting_voice'&&!getProject(run.project_id)?.voice_path)throw new Error('Add voiceover before continuing the routine.');setTimeout(()=>executeRoutine(id),0);return run;});
    ipcMain.handle('system:status', () => ({ ffmpeg:ffmpegReady(), whisper:whisperReady(), blender:!!require('./blender.cjs').resolveBlender(getSetting), modern_gl:animationEngine.runtimeStatus(getSetting('python_bin'),baseDir), claude:claudeAvailable(), codex:codexAvailable(), opencode:opencodeAvailable(), provider:getSetting('ai_provider')||'codex', workspace:baseDir, platform:process.platform }));
  ipcMain.handle('settings:get', publicSettings);
  ipcMain.handle('settings:set', (_e,key,value) => { setSetting(key,value);if(key==='ai_provider')broadcast({type:'settings',provider:value});return publicSettings(); });
    ipcMain.handle('ai:test-provider',(_e,provider)=>testAIProvider(provider));
  ipcMain.handle('media:open-flow', () => shell.openExternal('https://labs.google/fx/tools/flow'));
  ipcMain.handle('flow:import-images',async(_e,id)=>{
    const project=getProject(id);if(!project||project.style!==CARTOON_3D_STYLE)throw new Error('Open a 3D Cartoon Shorts project first.');
    if(project.scene?.kit!=='blender-uss'||!project.scene?.uss)throw new Error('Build this project with Blender before importing Flow environment images.');
    const result=await dialog.showOpenDialog(win,{title:'Import Google Flow environment PNGs',properties:['openFile','multiSelections'],filters:[{name:'PNG images',extensions:['png']}]});
    if(result.canceled||!result.filePaths.length)return null;
    const dir=projectDir(id),assetDir=path.join(dir,'assets');fs.mkdirSync(assetDir,{recursive:true});
    const scene=project.scene,uss=scene.uss,targets=uss.environments.slice(0,result.filePaths.length);
    for(let i=0;i<Math.min(result.filePaths.length,targets.length);i++){
      const image=nativeImage.createFromPath(result.filePaths[i]);if(image.isEmpty())throw new Error(`Could not read Flow image ${path.basename(result.filePaths[i])}.`);
      const name=`flow-environment-${String(i+1).padStart(2,'0')}.png`;fs.writeFileSync(path.join(assetDir,name),image.toPNG());targets[i].backdrop=`assets/${name}`;
    }
    const checked=ussEngine.validateUSS(uss);if(!checked.ok)throw new Error(`Flow assets could not be attached: ${checked.errors.map(x=>x.message).join('; ')}`);
    fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));saveProject(id,{scene_json:JSON.stringify(scene),export_path:''});
    const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
    const blenderBin=require('./blender.cjs').resolveBlender(getSetting);
    if(blenderBin&&audio){const preview=await renderCartoonPreview(uss,blenderBin,audio,dir,(text)=>broadcast({type:'stage-log',projectId:id,text}),undefined,project.music_path);scene.preview_path=preview;fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));saveProject(id,{scene_json:JSON.stringify(scene)});}
    broadcast({type:'project',project:getProject(id)});return getProject(id);
  });
  ipcMain.handle('youtube:connect', async()=>{
    const tokens=await connectYouTube(getSetting('youtube_client'),getSetting('youtube_secret'),url=>shell.openExternal(url));
    setSetting('youtube_tokens',JSON.stringify(tokens));
    const token=await accessToken(tokens,getSetting('youtube_client'),getSetting('youtube_secret'),value=>setSetting('youtube_tokens',JSON.stringify(value)));
    return youtubeChannel(token);
  });
  ipcMain.handle('youtube:channels', async()=>{
    const tokens=JSON.parse(getSetting('youtube_tokens')||'null');
    const token=await accessToken(tokens,getSetting('youtube_client'),getSetting('youtube_secret'),value=>setSetting('youtube_tokens',JSON.stringify(value)));
    return youtubeChannel(token);
  });
  ipcMain.handle('youtube:channel-analytics',async(_e,channelId)=>{
    const id=String(channelId||'').trim();
    if(!id)throw new Error('Choose a connected YouTube channel.');
    const token=await youtubeToken();
    const channels=await youtubeChannel(token);
    if(!channels.some(channel=>channel.id===id))throw new Error('That channel is not connected to this YouTube account.');
    const end=new Date(Date.now()-2*86400000),start=new Date(end);
    start.setUTCDate(start.getUTCDate()-27);
    return youtubeChannelAnalytics(id,token,start.toISOString().slice(0,10),end.toISOString().slice(0,10));
  });
  ipcMain.handle('youtube:insights', async(_e,id)=>{
    const project=getProject(id);if(!project?.youtube_id)throw new Error('This project has not been uploaded to YouTube.');
    const token=await youtubeToken();
    const end=new Date(),start=new Date(end.getTime()-30*86400000);
    const [comments,analytics]=await Promise.all([youtubeComments(project.youtube_id,token),youtubeAnalytics(project.youtube_id,token,start.toISOString().slice(0,10),end.toISOString().slice(0,10))]);
    return {comments,analytics};
  });
  ipcMain.handle('topics:find',async(_e,channelUrl)=>{
    const source=await youtubeRecentVideos(channelUrl,await youtubeToken());
    if(!source.videos.length)return {...source,topics:[]};
    const provider=getSetting('ai_provider')||'codex';
    if(!commandExists(provider))throw new Error(`The selected ${provider} CLI is not installed.`);
    const raw=await runAI(provider,`Analyze these recent public YouTube titles and view counts. Propose five specific follow-up topics that this channel has not already covered. Return ONLY JSON {"topics":[{"title":"...","angle":"...","reason":"..."}]}. Avoid copying an existing title.\nCHANNEL: ${source.channel.title}\nVIDEOS:\n${JSON.stringify(source.videos.map(({title,views})=>({title,views})))}`,baseDir,()=>{});
    const result=extractJson(raw);if(!Array.isArray(result.topics))throw new Error('Topic finder returned invalid suggestions.');
    return {...source,topics:result.topics.slice(0,5)};
  });
  ipcMain.handle('memory:list', () => db.prepare('SELECT * FROM memory ORDER BY id DESC').all());
  ipcMain.handle('memory:add', (_e,scope,projectId,rule) => {
    if (!['global','project'].includes(scope) || !String(rule).trim()) throw new Error('Invalid memory rule');
    db.prepare('INSERT INTO memory (scope,project_id,rule,created_at) VALUES (?,?,?,?)').run(scope,scope==='project'?projectId:null,String(rule).trim(),new Date().toISOString());
    return db.prepare('SELECT * FROM memory ORDER BY id DESC').all();
  });
  ipcMain.handle('memory:delete', (_e,id) => { db.prepare('DELETE FROM memory WHERE id = ?').run(id); return db.prepare('SELECT * FROM memory ORDER BY id DESC').all(); });
  ipcMain.handle('audio:choose',async(_e,id)=>{if(!await importRecording(id))return null;return runStage(id,'sound',{});});
  ipcMain.handle('voice:status',(_e,id)=>voiceWorkflow.get(id));
  ipcMain.handle('voice:stop',(_e,id)=>voiceWorkflow.stop(id));
  ipcMain.handle('voice:resume',(_e,id)=>{if(running.has(id))throw new Error('Wait for the current step to finish.');return voiceWorkflow.resume(id);});
  ipcMain.handle('voice:start',async(_e,id,options={})=>{
    if(running.has(id)||voiceWorkflow.active(id))throw new Error('Wait for the current project job to finish.');
    if(!getProject(id))throw new Error('Project not found.');
    if(options.provider==='recording'&&!await importRecording(id))return null;
    return voiceWorkflow.start(id,options);
  });
  ipcMain.handle('voice:catalog',async()=>{
    const key=getSetting('elevenlabs_key');if(!key)throw new Error('Add your ElevenLabs API key in Settings to load voices and models.');
    const headers={'xi-api-key':key};const voices=[];let token='';
    do{const response=await checkedFetch('https://api.elevenlabs.io/v2/voices?page_size=100'+(token?'&next_page_token='+encodeURIComponent(token):''),{headers});const data=await response.json();voices.push(...data.voices.map(v=>({id:v.voice_id,name:v.name,previewUrl:v.preview_url||''})));token=data.has_more?data.next_page_token:'';}while(token);
    // Keys without models_read still list voices; fall back to the standard models.
    let models;try{models=(await (await checkedFetch('https://api.elevenlabs.io/v1/models',{headers})).json()).filter(m=>m.can_do_text_to_speech).map(m=>({id:m.model_id,name:m.name||m.model_id,description:m.description||''}));}catch{models=[{id:'eleven_multilingual_v2',name:'Eleven Multilingual v2',description:''},{id:'eleven_turbo_v2_5',name:'Eleven Turbo v2.5',description:''},{id:'eleven_flash_v2_5',name:'Eleven Flash v2.5',description:''}];}
    return {voices,models};
  });
  ipcMain.handle('export:chapters',(_e,id)=>extras.chapterText(getProject(id)?.scene));
  ipcMain.handle('export:youtube-text',(_e,id)=>{const file=path.join(projectDir(id),'package.json');return fs.existsSync(file)?parse(fs.readFileSync(file,'utf8')):null;});
  ipcMain.handle('music:choose', async (_e,id) => {
    const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Music',extensions:['wav','mp3','m4a','flac','ogg']}]});
    if(result.canceled)return null;
    const source=result.filePaths[0],dir=projectDir(id),target=path.join(dir,`music${path.extname(source).toLowerCase()}`);
    fs.copyFileSync(source,target);
    return saveProject(id,{music_path:target,export_path:''});
  });
  ipcMain.handle('audio:read', (_e,id) => { const p=getProject(id);const clean=path.join(projectDir(id),'voice-clean.wav');const audio=p?.audio_cleaned?clean:p?.voice_path;return audio&&fs.existsSync(audio)?[...fs.readFileSync(audio)]:null; });
  ipcMain.handle('thumbnail:read', (_e,id) => { const file=getProject(id)?.thumbnail_path;const mime=/\.jpe?g$/i.test(file||'')?'image/jpeg':'image/png';return file&&fs.existsSync(file)?`data:${mime};base64,${fs.readFileSync(file).toString('base64')}`:null; });
  ipcMain.handle('image:generate', async (_e,id,prompt) => {
    if(typeof prompt!=='string'||!prompt.trim()||prompt.length>500)throw new Error('Describe the image to generate in a short prompt.');
    const project=getProject(id);if(!project)throw new Error('Project not found.');
    const provider=String(getSetting('image_provider')||'fal');
    const {file}=await imageGen.generateImage({provider,prompt,dir:projectDir(id),falKey:getSetting('fal_key')||'',geminiKey:getSetting('gemini_key')||'',comfyUrl:getSetting('comfyui_url')||''});
    return {file,dataUrl:assetDataUrl(file)};
  });
  ipcMain.handle('scene:undo', (_e,id) => {
    const row=db.prepare('SELECT * FROM scene_edits WHERE project_id = ? ORDER BY id DESC').get(id);
    if(!row)throw new Error('Nothing to undo.');
    const scene=JSON.parse(row.previous_scene_json);
    if(getProject(id)?.style===DOCUMENTARY_STYLE&&scene.documentaryPlan){
      const plan=documentarySpec.upgradeDocumentaryPlan(scene.documentaryPlan);const dir=projectDir(id);fs.writeFileSync(path.join(dir,'documentary-plan.json'),JSON.stringify(plan,null,2));fs.writeFileSync(path.join(dir,'film','film','film.js'),require('./documentary-native.cjs').buildFilmSource(plan,getProject(id).title,getProject(id).topic));
    }
    db.prepare('DELETE FROM scene_edits WHERE id = ?').run(row.id);
    fs.writeFileSync(path.join(projectDir(id),'scene.json'),JSON.stringify(scene,null,2));
    return saveProject(id,{scene_json:row.previous_scene_json,status:'Editing',export_path:''});
  });
  ipcMain.handle('scene:edit-history', (_e,id) => db.prepare('SELECT id,instruction,created_at FROM scene_edits WHERE project_id = ? ORDER BY id DESC LIMIT 20').all(id));
  ipcMain.handle('thumbnail:frame', async (_e,id,time) => {
    const project=getProject(id);if(!project?.export_path||!fs.existsSync(project.export_path))throw new Error('Export a video or choose a reference image first.');
    const seconds=await probeDuration(project.export_path),at=Number.isFinite(time)?Math.max(0,Math.min(time,Math.max(0,seconds-0.1))):0;
    const result=spawnSync('ffmpeg',['-v','error','-ss',String(at),'-i',project.export_path,'-frames:v','1','-f','image2pipe','-vcodec','mjpeg','pipe:1'],{windowsHide:true,maxBuffer:12*1024*1024});
    if(result.error||result.status!==0||!result.stdout?.length)throw new Error(result.error?.message||'Could not extract a video frame.');
    return `data:image/jpeg;base64,${result.stdout.toString('base64')}`;
  });
  ipcMain.handle('thumbnail:save', (_e,id,bytes) => {
    if(!getProject(id))throw new Error('Select a project first.');
    if(!Array.isArray(bytes)||bytes.length<8||bytes.length>10*1024*1024||bytes.some(b=>!Number.isInteger(b)||b<0||b>255))throw new Error('Invalid thumbnail image.');
    const data=Buffer.from(bytes);if(!data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error('Thumbnail must be a PNG image.');
    const dir=projectDir(id);fs.mkdirSync(dir,{recursive:true});
    const file=path.join(dir,`thumbnail-${Date.now()}-${require('node:crypto').randomBytes(4).toString('hex')}.png`);fs.writeFileSync(file,data,{flag:'wx'});
    return saveProject(id,{thumbnail_path:file});
  });
  ipcMain.handle('video:save', async (_e,id,bytes) => {
    const result = await dialog.showSaveDialog(win,{defaultPath:path.join(projectDir(id),`${safeName(getProject(id).title)}.webm`),filters:[{name:'WebM video',extensions:['webm']}]});
    if (result.canceled || !result.filePath) return null;
    fs.writeFileSync(result.filePath,Buffer.from(bytes));
    saveProject(id,{status:'Ready'}); return result.filePath;
  });
  const appIconPath = [path.join(__dirname, '../dist/icon.png'), path.join(__dirname, '../public/icon.png')].find((p) => fs.existsSync(p));
  win = new BrowserWindow({ width:1600, height:980, minWidth:1100, minHeight:700, backgroundColor:'#111315', ...(appIconPath ? { icon: appIconPath } : {}), webPreferences:{ preload:path.join(__dirname,'preload.cjs'), contextIsolation:true, nodeIntegration:false } });
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  const distPath = path.join(__dirname,'../dist/index.html');
  if (process.env.NODE_ENV === 'development' || !fs.existsSync(distPath)) win.loadURL(devUrl); else win.loadFile(distPath);
  win.webContents.once('did-finish-load',()=>setTimeout(async()=>{await resumeInterruptedRoutines();await resumeInterruptedJobs();},1000));
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

