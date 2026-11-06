const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const { DatabaseSync } = require('node:sqlite');
const { commandExists, runAI }=require('./ai.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {cleanAudio,alignAudio}=require('./media.cjs');
const {checkedFetch,elevenLabsSpeech,fishSpeech,geminiSpeech,localSpeech,falThumbnail}=require('./providers.cjs');
const {renderKeyframes,renderFrames,exportMp4}=require('./render.cjs');
const {narrationOnly,probeDuration}=require('./media.cjs');
const flat3=require('./flat3.cjs');
const roblox=require('./roblox.cjs');
const roblox2=require('./roblox2.cjs');
const paint=require('./paint.cjs');
const flat2=require('./flat2.cjs');
const cartoon3d=require('./cartoon3d.cjs');
const lowpoly=require('./lowpoly.cjs');
const scp=require('./scp.cjs');
const build3d=require('./build3d.cjs');
const doc3d=require('./doc3d.cjs');
const localStyles=require('./local-style-planner.cjs');
const flatQA=require('./flat-qa.cjs');
const flatAudio=require('./flat-audio.cjs');
const extras=require('./export-extras.cjs');
// Burned captions: the scene's 2-4 word groups when it has them, without stray quote marks from the transcript.
const cleanCaptions=list=>(list||[]).map(c=>({...c,text:String(c.text||'').split('"').join('').split('“').join('').split('”').join('').split(/\s+/).filter(Boolean).join(' ')})).filter(c=>c.text);
const {spawnSync}=require('node:child_process');
const ffmpegReady=(()=>{let known=null;return()=>known??(known=spawnSync('ffmpeg',['-version'],{windowsHide:true}).status===0);})();
const {connectYouTube,accessToken,youtubeChannel,youtubeRecentVideos,youtubeComments,youtubeAnalytics,setYouTubeThumbnail,scheduleYouTubeVideo,publishYouTubeVideo,uploadYouTube}=require('./youtube.cjs');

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
  const styleFolder = { '3D reconstruction':'3d-reconstruction', 'Pixel art':'pixel-art', 'Flat explainer 3':'flat-explainer-3', 'Flat explainer 2':'flat-explainer-2', '3D cartoon shorts':'cartoon-3d', 'Low poly shorts':'low-poly', 'SCP stories':'scp', '3D informational':'realistic-3d', 'Roblox story shorts':'roblox-shorts', 'Roblox 2':'roblox-2', 'Vox collage':'vox-collage', 'MS Paint stick figures':'ms-paint' };
  function stylePack(name) { if(Object.hasOwn(localStyles.STYLE_NAMES,name))return null;try { return JSON.parse(fs.readFileSync(path.join(__dirname,'..','styles',styleFolder[name]||'3d-reconstruction','style.json'),'utf8')); } catch { return null; } }
  const sceneTool = name => ({ roblox, roblox2, paint, flat2, cartoon3d, lowpoly, scp, build3d, doc3d })[stylePack(name)?.kit] || flat3;
  const usesFlatKit = name => ['flat3','roblox','roblox2','paint','flat2','cartoon3d','lowpoly','scp','build3d','doc3d'].includes(stylePack(name)?.kit); // Local plan/scene model: flat3.cjs
function renderLook(name) { const pack=stylePack(name); const t=pack&&pack.treatment; return {ink:!!(t&&t.ink),grade:!!(t&&t.grade),shadows:!!(t&&t.shadows),fog:!!(t&&t.fog)}; }
const parse = value => { try { return JSON.parse(value); } catch { return null; } };
const broadcast = data => win?.webContents.send('creatorize:change', data);
const claudeAvailable = () => commandExists('claude');
const codexAvailable = () => commandExists('codex');
const opencodeAvailable = () => commandExists('opencode');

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
    CREATE TABLE IF NOT EXISTS routine_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, status TEXT NOT NULL, stage_index INTEGER NOT NULL DEFAULT 0, options_json TEXT NOT NULL DEFAULT '{}', error TEXT DEFAULT '', started_at TEXT NOT NULL, updated_at TEXT NOT NULL);`);
  const columns=new Set(db.prepare('PRAGMA table_info(projects)').all().map(x=>x.name));
  for(const name of ['export_path','thumbnail_path','scheduled_at','music_path','format'])if(!columns.has(name))db.exec(`ALTER TABLE projects ADD COLUMN ${name} TEXT DEFAULT ''`);
  db.prepare("UPDATE jobs SET status = 'interrupted', error = 'App closed during this job. Run this stage again to resume.' WHERE status = 'running'").run();
  db.prepare("UPDATE routine_runs SET status = 'interrupted', error = 'App closed during this routine.' WHERE status = 'running'").run();

}
function projectDir(id) { return path.join(baseDir, 'projects', id); }
const secretKeys=new Set(['elevenlabs_key','fish_key','gemini_key','fal_key','youtube_secret','youtube_tokens']);
const bundledWhisper={whisper_bin:path.join(__dirname,'..','tools','whisper','whisper-cli.exe'),whisper_model:path.join(__dirname,'..','tools','whisper','ggml-base.en.bin')};
function getSetting(key){const raw=db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value;if(!raw)return bundledWhisper[key]&&fs.existsSync(bundledWhisper[key])?bundledWhisper[key]:'';if(!secretKeys.has(key))return raw;try{return safeStorage.decryptString(Buffer.from(raw,'base64'));}catch{return '';}}
function setSetting(key,value){if(!/^(ai_provider|elevenlabs_key|elevenlabs_voice|fish_key|fish_voice|gemini_key|gemini_voice|fal_key|whisper_bin|whisper_model|youtube_client|youtube_secret|youtube_tokens)$/.test(key))throw new Error('Unknown setting');if(key==='ai_provider'&&!['claude','codex','opencode'].includes(value))throw new Error('Choose Claude Code, Codex or OpenCode.');const stored=secretKeys.has(key)?safeStorage.encryptString(String(value)).toString('base64'):String(value);db.prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,stored);}
function publicSettings(){const result={ai_provider:getSetting('ai_provider')||'codex'};for(const key of ['elevenlabs_key','elevenlabs_voice','fish_key','fish_voice','gemini_key','gemini_voice','fal_key','whisper_bin','whisper_model','youtube_client','youtube_secret'])result[key]=secretKeys.has(key)?!!getSetting(key):getSetting(key);result.youtube_connected=!!getSetting('youtube_tokens');return result;}
async function youtubeToken(){const tokens=JSON.parse(getSetting('youtube_tokens')||'null');return accessToken(tokens,getSetting('youtube_client'),getSetting('youtube_secret'),value=>setSetting('youtube_tokens',JSON.stringify(value)));}
function writeContext(project) {
  const dir = projectDir(project.id); fs.mkdirSync(dir, { recursive: true });
  let context=`# Creatorize project\nTopic: ${project.topic}\nStyle: ${project.style}\nQuality: ${project.quality}\nDirections: ${project.directions || 'None'}\n\nReturn only the requested output. Do not modify project files. Scene objects must use stable ids.\n`;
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
    if(shot.flat||shot.paint||shot.lp||shot.scp||shot.b3||(scene.kit==='graphics'&&typeof shot.text==='string'))continue;
    if(!Array.isArray(shot.elements)||shot.elements.length>300)throw new Error(`Invalid elements in ${shot.id}.`);
    const elementIds=new Set();
    for(const item of shot.elements){
      if(typeof item.id!=='string'||!item.id||elementIds.has(item.id))throw new Error(`Duplicate element ID in ${shot.id}.`);
      elementIds.add(item.id);
      if(!['box','sphere','cylinder','cone','text'].includes(item.type))throw new Error(`Unsupported element type in ${shot.id}.`);
      for(const key of ['position','scale'])if(!Array.isArray(item[key])||item[key].length!==3||item[key].some(value=>!Number.isFinite(value)))throw new Error(`Invalid ${key} for ${item.id}.`);
    }
  }
  return scene;
}
function promptFor(project, stage, options = {}) {
  const pack=stylePack(project.style);
  const rules=db.prepare('SELECT rule FROM memory WHERE scope = ? OR project_id = ? ORDER BY id').all('global',project.id).map(x=>x.rule).join('\n');
  const intro = `You are building a faceless YouTube video about "${project.topic}". Style: ${project.style}. Style rules: ${pack?.rules || ''}. Palette: ${(Array.isArray(pack?.palette)?pack.palette:Object.values(pack?.palette||{}).flat()).join(', ')}. Camera: ${pack?.camera || ''}. Quality: ${options.quality || project.quality}. Direction: ${options.directions || project.directions || 'clear, factual, cinematic'}. Memory rules: ${rules || 'none'}. Duration target: ${project.duration} minutes.`;
  if (stage === 'script') return `${intro}\nResearch and write a compelling narration script. Separate sections with Markdown ## headings. Keep sources in your notes, not in the script. Avoid inventing facts. Before writing, verify the key dates, numbers and names. ${pack?.script ? `Script formula from the style: ${pack.script}.` : ''} Return only Markdown.`;
  if (stage === 'build') return `${intro}\nNarration:\n${project.script.slice(0, 22000)}`;
  if (stage === 'verify') return `${intro}\nReview this scene JSON for offscreen objects, overlaps, unreadable text, or invalid shapes. Return ONLY a corrected JSON scene with the same schema and stable ids.\n${JSON.stringify(project.scene).slice(0, 32000)}`;
  if (stage === 'fix' && ['flat3','roblox','roblox2','paint','flat2','cartoon3d','lowpoly','scp','build3d','doc3d'].includes(project.scene?.style)) return sceneTool(project.style).fixPrompt({plan:project.scene.plan,request:`${options.target?`Scope: ${options.target}${options.shotId?` (${options.shotId})`:''}. `:''}${options.instruction||''}`,words:project.timing?.words||[]});
  if (stage === 'fix') return `${intro}\nEdit this scene JSON to satisfy the request. Scope: ${options.target || 'Whole video'}. Shot id: ${options.shotId || 'none'}. Element id: ${options.elementId || 'none'}. Request: ${options.instruction || ''}. Preserve stable ids and every shot except the ones that need the fix. Return ONLY the complete corrected JSON scene with the same schema.\n${JSON.stringify(project.scene).slice(0, 32000)}`;
  if (stage === 'pack') return `${intro}\nBased on the script, return ONLY JSON {"titles":["...","...","..."],"description":"...","thumbnailPrompt":"..."}.\n${project.script.slice(0, 12000)}`;
  return '';
}
const running = new Map();
async function runStage(id, stage, options = {}, signal) {
  if (!stages.includes(stage)) throw new Error('Unknown stage');
  const project = getProject(id); if (!project) throw new Error('Project not found');
  // Export waits for a running build or review to finish instead of failing.
  if (stage === 'render' && running.has(id)) {
    broadcast({ type:'export-progress', projectId:id, value:0, remaining:null, waiting:true });
    while (running.has(id)) await new Promise(resolve => setTimeout(resolve, 2000));
  }
  if (running.has(id)) throw new Error('Another step is still running for this project. Wait for it to finish, then try again.');
  if (running.size >= 2) throw new Error('Two jobs are already running. Wait for one to finish.');
  const aiProvider=getSetting('ai_provider')||'codex';
  const launchAgent=(prompt,cwd,onLog)=>runAI(aiProvider,prompt,cwd,onLog);
  const isLocalStyle=Object.hasOwn(localStyles.STYLE_NAMES,project.style);
  const localFlatStep=(isLocalStyle&&['script','build','verify','fix'].includes(stage))||(usesFlatKit(project.style)&&((stage==='build'&&options.localOnly)||(stage==='verify'&&['flat3','roblox','roblox2','paint','flat2','cartoon3d','lowpoly','scp','build3d','doc3d'].includes(project.scene?.style))));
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
    }else if(stage==='render'){
      const audio=fs.existsSync(path.join(dir,'voice-clean.wav'))?path.join(dir,'voice-clean.wav'):project.voice_path;
      if(options.captions&&!project.timing?.words?.length)throw new Error('Run Words timed before exporting burned-in captions.');
      let shown=-1;const exportStarted=Date.now();
      let sfxPath=null;
      let scorePath=null;
      if(['flat'].includes(project.scene?.kit)&&!project.music_path){try{scorePath=await flatAudio.renderSceneMusic(project.scene,dir,log);}catch(error){log(`Score skipped: ${error.message}\n`);}}
      if(['flat','paint','lowpoly','scp','build3d'].includes(project.scene?.kit)){try{sfxPath=await flatAudio.renderSceneAudio(project.scene,dir,log);}catch(error){log(`Sound design skipped: ${error.message}\n`);}}
      const file=await exportMp4(project.scene,dir,audio,p=>{const value=Math.floor(p*100);if(value===shown)return;shown=value;const elapsed=(Date.now()-exportStarted)/1000;broadcast({type:'export-progress',projectId:id,value,remaining:value>2?Math.round(elapsed*(100-value)/value):null});if(value%10===0)log(`Export ${value}%\n`);},Number(options.fps)||30,{vertical:!!options.vertical,captionWords:options.captions?cleanCaptions(project.scene?.captions?.length?project.scene.captions:project.timing.words):[],music:project.music_path||scorePath,sfx:sfxPath,look:renderLook(project.style),loudness:['flat','paint','lowpoly','scp','build3d'].includes(project.scene?.kit)?-14:0});
      const outDir=path.join(dir,'out');fs.mkdirSync(outDir,{recursive:true});
      const name=extras.safeFileName(options.fileName||project.title);
      const finalFile=path.join(outDir,`${name}.mp4`);fs.copyFileSync(file,finalFile);
      saveProject(id,{export_path:finalFile,status:'Ready'});
      log(`Saved ${path.relative(dir,finalFile)}\n`);
      await extras.exportExtras({video:finalFile,outDir,name,scene:project.scene,words:project.timing?.words||[],voice:audio,music:project.music_path||scorePath,sfx:sfxPath,options:{srt:options.srt!==false,stems:!!options.stems,uhd:!!options.uhd,clips:!!options.clips},log});
      if(['flat'].includes(project.scene?.kit))await flatQA.exportQA(finalFile,project.scene,dir,log);
      try{const sceneSeconds=project.scene.shots.reduce((t,x)=>t+Number(x.duration||0),0);const check=require('./export-check.cjs').checkExport(finalFile,sceneSeconds,!!audio);log(check.issues.length?`Export check: ${check.issues.join('; ')}\n`:'Export check passed: full length, sound, picture.\n');}catch(error){log(`Export check skipped: ${error.message}\n`);}
    }else if(stage==='thumbnail'){
      const file=await falThumbnail(String(options.prompt||project.thumbnail_prompt||project.topic),dir,getSetting('fal_key'),log);
      saveProject(id,{thumbnail_path:file,thumbnail_prompt:String(options.prompt||project.thumbnail_prompt||project.topic)});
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
    }else if(stage==='mix'&&isLocalStyle&&project.scene?.kit==='graphics'){
      if(!project.scene?.shots?.length)throw new Error('Build the scenes before mixing.');
      fs.mkdirSync(path.join(dir,'audio'),{recursive:true});
      fs.writeFileSync(path.join(dir,'audio','mixed.json'),JSON.stringify({at:new Date().toISOString()}));
      log('Voiceover and chosen music will be mixed during export.\n');
    }else if(stage==='mix'){
      if(!['flat'].includes(project.scene?.kit)||!project.scene?.shots?.length)throw new Error('Build the scenes first: the sound design follows every shot.');
      log('Reading where every shot starts and ends\n');
      if(!project.music_path){const score=await flatAudio.renderSceneMusic(project.scene,dir,log);log(score?'Music scored to the shots.\n':'No music needed.\n');}else log('Using your chosen music.\n');
      const sfx=await flatAudio.renderSceneAudio(project.scene,dir,log);
      log(sfx?'Sound effects placed on their moments.\n':'No sound effects needed.\n');
      fs.writeFileSync(path.join(dir,'audio','mixed.json'),JSON.stringify({at:new Date().toISOString()}));
    }else if(stage==='script'&&isLocalStyle){
      throw new Error('Paste your own narration in the script editor. These testing styles do not generate scripts.');
    }else if((stage==='verify'||stage==='fix')&&isLocalStyle){
      throw new Error('Automatic review and edits are not available for these testing styles. Review the preview and edit the script before rebuilding.');
    }else if (stage === 'script' && usesFlatKit(project.style)) {
      log('Writing the voiceover script\n');
      output=(await launchAgent(sceneTool(project.style).scriptPrompt({topic:project.topic,direction:options.directions||project.directions,seconds:Math.round((project.duration||1)*60)}),dir,log)).trim();
      fs.writeFileSync(path.join(dir,'script.md'),output);saveProject(id,{script:output,status:'Editing'});
    }else if (stage === 'script') {
      const scriptPack=stylePack(project.style);
      const wordsPerMinute=scriptPack?.wordsPerSecond?Math.round(scriptPack.wordsPerSecond*60):150;
      const context = `Topic: ${project.topic}\nTarget length: ${project.duration} minutes at about ${wordsPerMinute} spoken words per minute, so about ${project.duration*wordsPerMinute} words.\nDirections: ${project.directions || 'Clear and engaging'}.${scriptPack?.script?`\nScript formula for this style, which every draft must follow: ${scriptPack.script}`:''}`;
      log('\n[1/4] Researching the topic\n');
      const research = await launchAgent(`${context}\nResearch this topic. Gather 3 to 5 relevant primary sources with exact URLs where possible. Keep research focused: once the central claim is supported or its uncertainty is clear, return your notes rather than continuing to search. Keep notes under 1200 words. List useful facts and uncertainties. Do not invent citations or force an unsupported premise to be true. If sources are inaccessible, explicitly say what could not be verified. Return Markdown notes.`,dir,log);
      fs.writeFileSync(path.join(dir,'research.md'),research);
      log('\n[2/4] Drafting the narration\n');
      const draft = await launchAgent(`${context}\nResearch notes:\n${research.slice(0,22000)}\nWrite a complete narration script as plain spoken paragraphs. Keep it within 10% of the target word count. Use plain, conversational language. Write only the words to be spoken: no headings, no sources, no notes, no brackets, no stage directions. Mark uncertain claims.`,dir,log);
      fs.writeFileSync(path.join(dir,'script-draft.md'),draft);
      saveProject(id,{script:draft,status:'Writing'});
      broadcast({type:'script-draft',projectId:id,stage:'script',text:draft});
      log('\n[3/4] Independent fact review\n');
      const review = await launchAgent(`${context}\nAct as an independent fact checker. Review this draft against the research notes. Identify every claim that is unsupported, likely wrong or too certain. Give a corrected phrasing for each. Do not assume a source confirms a claim without evidence.\nRESEARCH:\n${research.slice(0,20000)}\nDRAFT:\n${draft.slice(0,23000)}`,dir,log);
      fs.writeFileSync(path.join(dir,'fact-review.md'),review);
      log('\n[4/4] Humanizing the final script\n');
      output = await launchAgent(`${context}\nRewrite the draft into a natural spoken narration. Apply the fact review. Return only the spoken narration as plain paragraphs: no headings, no SOURCES section, no fact-check notes, no brackets or stage directions. Remove unsupported claims when no correction is possible. Return only the final Markdown script.\nDRAFT:\n${draft.slice(0,23000)}\nFACT REVIEW:\n${review.slice(0,15000)}`,dir,log);
      fs.writeFileSync(path.join(dir, 'script.md'), output);saveProject(id,{script:output,status:'Editing'});
    } else if(stage==='build'&&isLocalStyle){
      if(!project.script.trim())throw new Error('Paste your narration script before building.');
      if(!project.voice_path)throw new Error('Add your voiceover before building.');
      if(!project.timing?.words?.length)throw new Error('Clean and time your voiceover before building.');
      const clean=path.join(dir,'voice-clean.wav'),audio=fs.existsSync(clean)?clean:project.voice_path;
      const duration=await probeDuration(audio);
      const scene=assertScene(localStyles.buildLocalStyle(project.style,project.timing,duration));
      if(project.scene?.shots?.length)fs.writeFileSync(path.join(dir,`scene-before-${Date.now()}.json`),JSON.stringify(project.scene,null,2));
      fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));
      saveProject(id,{scene_json:JSON.stringify(scene),status:'Editing',export_path:''});
      log('Built locally. Testing style: visuals and staging are limited; review the result before export.\n');
      broadcast({type:'project',project:getProject(id)});output=JSON.stringify(scene);
    }else if (stage === 'build') {
      if (!project.script.trim()) throw new Error('Write or paste a script before building scenes.');
      if (usesFlatKit(project.style)) {
        const tool=sceneTool(project.style),expectedKit=tool===paint?'paint':tool===lowpoly?'lowpoly':tool===scp?'scp':tool===build3d||tool===doc3d?'build3d':'flat';
        const memory=db.prepare('SELECT rule FROM memory WHERE scope = ? OR project_id = ? ORDER BY id').all('global',project.id).map(x=>x.rule).join('\n');
        const clean=path.join(dir,'voice-clean.wav');
        const audio=fs.existsSync(clean)?clean:project.voice_path;
        const audioDuration=audio&&fs.existsSync(audio)?await probeDuration(audio):0;
        if (project.scene?.kit !== expectedKit && project.scene?.shots?.length) fs.writeFileSync(path.join(dir,`scene-before-${Date.now()}.json`),JSON.stringify(project.scene,null,2));
        const resume=project.status==='Building';
        saveProject(id,{status:'Building'});
        if(!project.timing?.words?.length)throw new Error('Click "Clean and time" on the voiceover first: this style times every shot to the words.');
        log(options.localOnly?'Rebuilding the saved plan locally (no AI call)\n':'Directing the scene plan (one AI call)\n');
        const planPath=path.join(dir,'scene-plan.json');
        if(options.localOnly&&!project.scene?.plan)throw new Error('This project has no saved scene plan. Use Build to create one first.');
        let plan=options.localOnly?project.scene.plan:resume&&fs.existsSync(planPath)?parse(fs.readFileSync(planPath,'utf8')):null;
        if(!(plan?.shots?.length||plan?.scenes?.length)){const direction=[options.directions||project.directions,memory].filter(Boolean).join('\n');plan=tool.planChunks?await tool.planChunks({words:project.timing.words,direction,ask:prompt=>launchAgent(prompt,dir,log),extract:extractJson,log}):extractJson(await launchAgent(tool.planPrompt({direction,words:project.timing.words}),dir,log));fs.writeFileSync(planPath,JSON.stringify(plan,null,2));}
        log('Building sets, camera and acting from the plan\n');
        const scene=tool.buildScene(plan,project.timing,audioDuration,log,{format:project.format});
        if(tool.resolveAssets)await tool.resolveAssets(scene,dir,log);
        log(scene.report.length?`${scene.report.length} framing notes (see Check).\n`:'Camera geometry checks passed. Watch the preview to judge the acting and story.\n');
        assertScene(scene);
        if(project.scene?.shots?.length)fs.writeFileSync(path.join(dir,`scene-before-${Date.now()}.json`),JSON.stringify(project.scene,null,2));
        fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));
        saveProject(id,{scene_json:JSON.stringify(scene),status:scene.report.length?'Review':'Editing',export_path:''});
        fs.mkdirSync(path.join(dir,'verification'),{recursive:true});
        fs.writeFileSync(path.join(dir,'verification','review.json'),JSON.stringify({issues:scene.report.map(r=>({shotId:`shot-${r.shot}`,severity:'medium',description:r.issue,time:r.time})),rendered:false},null,2));
        broadcast({type:'project',project:getProject(id)});
        output=JSON.stringify(scene);
      } else {
      const context=promptFor(project,'build',options);
      const planPath=path.join(dir,'build-plan.json');
      let plan;
      if (fs.existsSync(planPath) && project.status === 'Building') plan=parse(fs.readFileSync(planPath,'utf8'));
      if (!plan?.shots?.length) {
        log('\nPlanning the shot sequence\n');
        plan=extractJson(await launchAgent(`${context}\nCreate a shot plan. Return ONLY JSON {"shots":[{"id":"shot-1","title":"...","duration":12,"summary":"visual event"}]}. Make 6-12 shots. Durations must be positive and together roughly cover ${project.duration*60} seconds. No scene elements yet.`,dir,log));
        if (!Array.isArray(plan.shots) || !plan.shots.length) throw new Error('The AI provider returned an empty shot plan.');
        fs.writeFileSync(planPath,JSON.stringify(plan,null,2));
      }
      const existing=project.status==='Building' && project.scene?.shots?.length ? project.scene.shots : [];
      const scene={shots:[...existing]};
      if (!existing.length && project.scene?.shots?.length) fs.writeFileSync(path.join(dir,`scene-before-${Date.now()}.json`),JSON.stringify(project.scene,null,2));
      saveProject(id,{scene_json:JSON.stringify(scene),status:'Building'});
      for (let i=0;i<plan.shots.length;i++) {
        const item=plan.shots[i];
        if (scene.shots.some(s=>s.id===item.id)) continue;
        log(`\nBuilding shot ${i+1}/${plan.shots.length}: ${item.title}\n`);
        const shotText=await launchAgent(`${context}\nBuild ONLY shot ${i+1} of ${plan.shots.length}. Plan: ${JSON.stringify(item)}. Previous shot titles: ${scene.shots.map(s=>s.title).join(', ')}. Return ONLY one JSON object {"id":"${item.id}","title":"...","duration":${Math.max(1,Number(item.duration)||8)},"background":"#dce9ed","camera":{"position":[0,3,10],"target":[0,0,0],"move":[0,2.5,8]},"elements":[{"id":"element-1","type":"box|sphere|cylinder|cone","position":[0,0,0],"scale":[1,1,1],"color":"#87a6b6","text":"optional label","rotation":[0,0,0],"motion":"none|spin|bob|slide"}]}. The optional "move" is where the camera should arrive by the end of the shot; make it a slow continuous glide (or a gentle push-in toward the target if you omit it) instead of a hard cut. Use only these element types and give every element a stable unique id. Keep text brief.`,dir,log);
        const shot=extractJson(shotText);
        if (!Array.isArray(shot.elements)) throw new Error(`Shot ${i+1} has no elements array.`);
        shot.id=String(item.id||`shot-${i+1}`);shot.duration=Math.max(1,Number(item.duration)||8);
        assertScene({shots:[shot]});scene.shots.push(shot);
        fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(scene,null,2));
        saveProject(id,{scene_json:JSON.stringify(scene),status:'Building'});
      }
      output=JSON.stringify(scene);
      saveProject(id,{status:'Editing'});
      }
    } else if(stage==='verify'&&['flat3','roblox','roblox2','paint','flat2','cartoon3d','lowpoly','scp','build3d','doc3d'].includes(project.scene?.style)){
      const tool=sceneTool(project.style);
      const report=tool.checkScene(project.scene);
      for(const r of report)log(`Shot ${r.shot}: ${r.issue}\n`);
      const folder=path.join(dir,'verification');fs.mkdirSync(folder,{recursive:true});
      const times=tool.reviewTimes(project.scene);
      log(`Rendering ${times.length} camera and acting samples locally (no AI call).\n`);
      const manifest=await renderFrames(project.scene,folder,times);
      fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(manifest,null,2));
      fs.writeFileSync(path.join(folder,'review.json'),JSON.stringify({issues:report.map(r=>({shotId:`shot-${r.shot}`,severity:'medium',description:r.issue,time:r.time})),rendered:true,frames:manifest.length},null,2));
      saveProject(id,{status:report.length?'Review':'Editing'});
      log(report.length?`${report.length} framing notes.\n`:'Camera geometry checks passed.\n');
      log('Rendered samples saved in verification. Watch the preview with sound and muted; geometry checks do not judge story or acting.\n');
    } else if(stage==='verify'){
      let candidate=assertScene(project.scene);
      const review=async()=>{
        const manifest=await renderKeyframes(candidate,dir,p=>log(`Rendered verification frames ${Math.round(p*100)}%\n`),renderLook(project.style));
        const raw=await launchAgent(`You are an independent visual reviewer. Inspect every PNG in this manifest with your image-reading tool. Check only what is visible: clipping, overlaps, unreadable labels, and floating props. Return ONLY JSON {"issues":[{"shotId":"...","severity":"high|medium|low","description":"..."}],"summary":"..."}. If there are no visible problems return an empty issues array. Do not edit any files or scene data.\n${JSON.stringify(manifest)}`,dir,log);
        const result=extractJson(raw);
        if(!Array.isArray(result.issues))throw new Error('Visual reviewer did not return an issues array.');
        return result;
      };
      let report=await review();
      fs.writeFileSync(path.join(dir,'verification','review-before.json'),JSON.stringify(report,null,2));
      if(report.issues.length){
        log(`Found ${report.issues.length} visual issues; repairing scenes.\n`);
        const raw=await launchAgent(`Repair the following visual issues in this scene. Preserve all shot and element IDs where possible. Return ONLY the complete corrected scene JSON. Do not modify files.\nISSUES:\n${JSON.stringify(report.issues)}\nSCENE:\n${JSON.stringify(candidate).slice(0,80000)}`,dir,log);
        const repaired=assertScene(extractJson(raw));
        fs.writeFileSync(path.join(dir,`scene-before-verification-${Date.now()}.json`),JSON.stringify(candidate,null,2));
        fs.writeFileSync(path.join(dir,'scene.json'),JSON.stringify(repaired,null,2));
        candidate=repaired;saveProject(id,{scene_json:JSON.stringify(repaired)});
        report=await review();
      }
      fs.writeFileSync(path.join(dir,'verification','review.json'),JSON.stringify(report,null,2));
      saveProject(id,{status:report.issues.length?'Review':'Editing'});
      log(report.issues.length?`${report.issues.length} issues still need manual review.\n`:'Visual review passed.\n');
    } else if(['fix','pack'].includes(stage))output = await launchAgent(promptFor(project, stage, options), dir, log);
    if (stage === 'fix') {
      const parsed=extractJson(output);
      let scene;
        if(['flat3','roblox','roblox2','paint','flat2','cartoon3d','lowpoly','scp','build3d','doc3d'].includes(project.scene?.style)){const clean=path.join(dir,'voice-clean.wav');const audio=fs.existsSync(clean)?clean:project.voice_path;const audioDuration=audio&&fs.existsSync(audio)?await probeDuration(audio):0;fs.writeFileSync(path.join(dir,'scene-plan.json'),JSON.stringify(parsed,null,2));{const tool=sceneTool(project.style);const built=tool.buildScene(parsed,project.timing,audioDuration,log,{format:project.format});if(tool.resolveAssets)await tool.resolveAssets(built,dir,log);scene=assertScene(built);}}
      else scene=assertScene(parsed);
      if (stage === 'fix' || stage === 'verify') fs.writeFileSync(path.join(dir,`scene-before-${Date.now()}.json`),JSON.stringify(project.scene,null,2));
      fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(scene,null,2)); saveProject(id, { scene_json: JSON.stringify(scene), status:'Editing' });
    }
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
  if(!getProject(projectId))throw new Error('Choose a project for this routine.');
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
  ipcMain.handle('projects:list', listProjects);
  ipcMain.handle('projects:create', (_e, input) => {
    const id = `${safeName(input.title || input.topic)}-${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO projects (id,title,topic,style,quality,duration,channel,directions,script,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,input.title || input.topic,input.topic,input.style || '3D reconstruction',input.quality || 'Standard',Number(input.duration)||5,input.channel||'',input.directions||'',input.script||'',now,now);
    if(input.format)saveProject(id,{format:input.format==='wide'?'wide':'vertical'});
    if(input.voiceFile&&fs.existsSync(input.voiceFile)){const dir=projectDir(id);fs.mkdirSync(dir,{recursive:true});const target=path.join(dir,`voice${path.extname(input.voiceFile).toLowerCase()}`);fs.copyFileSync(input.voiceFile,target);saveProject(id,{voice_path:target});}
    writeContext(getProject(id)); broadcast({ type:'project', project:getProject(id) }); return getProject(id);
  });
  ipcMain.handle('audio:pick',async()=>{const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Audio',extensions:['wav','mp3','m4a','flac','ogg']}]});if(result.canceled||!result.filePaths[0])return null;return {path:result.filePaths[0],name:path.basename(result.filePaths[0])};});
  ipcMain.handle('projects:update', (_e,id,fields) => saveProject(id,fields));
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
  ipcMain.handle('routines:start',(_e,projectId,options)=>startRoutine(projectId,options));
  ipcMain.handle('routines:resume',(_e,id)=>{const run=routineRow(id);if(!run||!['failed','interrupted','awaiting_voice'].includes(run.status))throw new Error('This routine cannot be resumed.');if(run.status==='awaiting_voice'&&!getProject(run.project_id)?.voice_path)throw new Error('Add voiceover before continuing the routine.');setTimeout(()=>executeRoutine(id),0);return run;});
    ipcMain.handle('system:status', () => ({ ffmpeg:ffmpegReady(), whisper:!!getSetting('whisper_bin')&&fs.existsSync(getSetting('whisper_bin'))&&!!getSetting('whisper_model')&&fs.existsSync(getSetting('whisper_model')), claude:claudeAvailable(), codex:codexAvailable(), opencode:opencodeAvailable(), provider:getSetting('ai_provider')||'codex', workspace:baseDir, platform:process.platform }));
  ipcMain.handle('settings:get', publicSettings);
  ipcMain.handle('settings:set', (_e,key,value) => { setSetting(key,value);if(key==='ai_provider')broadcast({type:'settings',provider:value});return publicSettings(); });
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
  ipcMain.handle('thumbnail:read', (_e,id) => { const file=getProject(id)?.thumbnail_path;return file&&fs.existsSync(file)?`data:image/png;base64,${fs.readFileSync(file).toString('base64')}`:null; });
  ipcMain.handle('video:save', async (_e,id,bytes) => {
    const result = await dialog.showSaveDialog(win,{defaultPath:path.join(projectDir(id),`${safeName(getProject(id).title)}.webm`),filters:[{name:'WebM video',extensions:['webm']}]});
    if (result.canceled || !result.filePath) return null;
    fs.writeFileSync(result.filePath,Buffer.from(bytes));
    saveProject(id,{status:'Ready'}); return result.filePath;
  });
  win = new BrowserWindow({ width:1600, height:980, minWidth:1100, minHeight:700, backgroundColor:'#111315', webPreferences:{ preload:path.join(__dirname,'preload.cjs'), contextIsolation:true, nodeIntegration:false } });
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
  const distPath = path.join(__dirname,'../dist/index.html');
  if (process.env.NODE_ENV === 'development' || !fs.existsSync(distPath)) win.loadURL(devUrl); else win.loadFile(distPath);
  win.webContents.once('did-finish-load',()=>setTimeout(async()=>{await resumeInterruptedRoutines();await resumeInterruptedJobs();},1000));
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

