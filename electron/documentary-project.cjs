'use strict';
// Documentary Depth projects: a project holds a film folder (film/film.js, _world/, timing.json, assets/, audio/vo/).
// Build = probe the picture, mix the soundtrack, make preview stills and a timeline scene (one shot per narration line).
// Export = render every frame with the documentary renderer and mux the mix.
const fs = require('node:fs');
const path = require('node:path');
const { openFilm, renderFilm } = require('./documentary-render.cjs');
const { mixFilm } = require('./documentary-sound.cjs');
const { planFromScript, validateDocumentaryPlan } = require('./documentary-spec.cjs');
const { createNativeFilm, attachShotImages, buildFilmSource } = require('./documentary-native.cjs');
const { renderDocumentaryPlates } = require('./documentary-blender.cjs');

const REQUIRED = ['film/film.js', '_world/events.json', '_world/world.json', 'timing.json'];
const SKIP = new Set(['clips_src', 'renders', 'out', 'mix', 'node_modules', 'runtime']);

function checkFilmFolder(dir) {
  const missing = REQUIRED.filter((f) => !fs.existsSync(path.join(dir, f)));
  if (missing.length) throw new Error(`This is not a Documentary Depth film folder (missing ${missing.join(', ')}).`);
  const timing = JSON.parse(fs.readFileSync(path.join(dir, 'timing.json'), 'utf8'));
  const absent = (timing.lines || []).filter((l) => !fs.existsSync(path.join(dir, 'audio', 'vo', `${l.id}.wav`))).map((l) => l.id);
  if (absent.length) throw new Error(`The narration is missing for: ${absent.join(', ')} (audio/vo/<line>.wav).`);
  return timing;
}
function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith('.')) continue;
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyTree(a, b); else fs.copyFileSync(a, b);
  }
}
const filmDirOf = (projectDir) => path.join(projectDir, 'film');
function importFilm(src, projectDir) {
  checkFilmFolder(src);
  const dst = filmDirOf(projectDir);
  fs.rmSync(dst, { recursive: true, force: true });
  copyTree(src, dst);
  const script = fs.existsSync(path.join(dst, 'script.json')) ? JSON.parse(fs.readFileSync(path.join(dst, 'script.json'), 'utf8')) : null;
  const timing = checkFilmFolder(dst);
  const narration = timing.lines.map((l) => l.text).join('\n\n');
  const sourceFile = path.join(dst, 'sources.json');
  const sources = fs.existsSync(sourceFile) ? JSON.parse(fs.readFileSync(sourceFile, 'utf8')) : [];
  if (!Array.isArray(sources)) throw new Error('sources.json must contain an array of source records.');
  const plan = planFromScript(narration, Number(JSON.parse(fs.readFileSync(path.join(dst, '_world', 'events.json'), 'utf8')).duration));
  plan.sources = sources.map((source,index)=>({...source,id:String(source.id||`source-${index+1}`),title:String(source.title||source.name||`Source ${index+1}`),creator:String(source.creator||'unknown'),license:String(source.license||'unknown')}));
  validateDocumentaryPlan(plan);
  fs.writeFileSync(path.join(projectDir, 'documentary-plan.json'), JSON.stringify(plan, null, 2));
  return { title: script?.title || path.basename(src), script: narration };
}

async function buildDocumentary(projectDir, { log = () => {}, music } = {}) {
  const dir = filmDirOf(projectDir);
  if (!fs.existsSync(dir)) throw new Error('Choose the documentary film folder first.');
  const timing = checkFilmFolder(dir);
  const planFile = path.join(projectDir, 'documentary-plan.json');
  if (!fs.existsSync(planFile)) {
    const events = JSON.parse(fs.readFileSync(path.join(dir, '_world', 'events.json'), 'utf8'));
    fs.writeFileSync(planFile, JSON.stringify(planFromScript(timing.lines.map((l) => l.text).join('\n\n'), Number(events.duration)), null, 2));
  }
  const plan = validateDocumentaryPlan(JSON.parse(fs.readFileSync(planFile, 'utf8')));
  log('Opening the film\n');
  const film = await openFilm(dir);
  let probe, stills = [];
  try {
    probe = await film.probe();
    log(`Camera read over ${probe.rows.length} frames, ${probe.cues.length} sound cues\n`);
    const lines = timing.lines;
    for (let i = 0; i < lines.length; i++) {
      const t0 = i ? lines[i].at : 0, t1 = i + 1 < lines.length ? lines[i + 1].at : film.duration;
      stills.push(await film.still((t0 + t1) / 2));
      log(`Preview still ${i + 1}/${lines.length}\n`);
    }
  } finally { film.close(); }
  fs.mkdirSync(path.join(dir, 'renders'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'renders', 'probe.json'), JSON.stringify(probe));
  const mix = await mixFilm(dir, probe, { music, log });
  const events = JSON.parse(fs.readFileSync(path.join(dir, '_world', 'events.json'), 'utf8'));
  const lines = timing.lines, duration = Number(events.duration);
  const shots = lines.map((l, i) => {
    const start = i ? l.at : 0, end = i + 1 < lines.length ? lines[i + 1].at : duration;
    const planned = plan.shots[i];
    return { id: `line-${l.id}`, title: l.id, duration: Math.max(0.1, end - start), text: l.text, documentary: planned || null, doc: { line: l.id, still: stills[i] },
      words: l.words.map((w) => ({ text: w.w, start: l.at + w.s - start, end: l.at + w.e - start })) };
  });
  const captions = lines.flatMap((l) => l.words.map((w) => ({ text: w.w, start: l.at + w.s, end: l.at + w.e })));
  return { scene: { kit: 'documentary', style: 'documentary-depth', filmDir: dir, format: 'wide', duration, shots, captions, report: [] }, voice: mix.voice, mix: mix.mix };
}

async function buildNativeDocumentary(projectDir, { script, title, topic = '', duration, sources = [], claims = [], assets = [], voicePath, words = [], blenderBin, quality='Standard', signal, log = () => {} } = {}) {
  const { filmDir: dir, plan } = createNativeFilm(projectDir, { script, title, topic, duration, sources, claims, assets, voicePath });
  if(blenderBin){
    try{
      const samples=quality==='Faster'?8:quality==='Verified'?24:quality==='Ultra'?32:16;
      log(`Blender is preparing ${plan.shots.length} lit documentary plates at 1280×720 and ${samples} samples per plate. This can take a few minutes.\n`);
      const plates=await renderDocumentaryPlates(blenderBin,projectDir,plan,title,topic,log,signal,quality);
      attachShotImages(projectDir,plan,title,topic,plates);
      log('Blender plates ready; the camera animation will be rendered locally.\n');
    }catch(error){log(`Blender plate render failed; using the local procedural scene instead: ${error.message}\n`);}
  }else log('Blender was not found; using the local procedural scene. Configure blender_bin in Settings to enable Blender plates.\n');
  log(`Created ${plan.shots.length} documentary shots from the reviewed narration.\n`);
  const film = await openFilm(dir, { draft: true, height: 720 });
  let probe; const stills=[];
  try {
    probe=await film.probe();
    for(let i=0;i<plan.shots.length;i++){
      const shot=plan.shots[i]; stills.push(await film.still((shot.start+shot.end)/2,480));
      log(`Preview frame ${i+1}/${plan.shots.length}\n`);
    }
  } finally { film.close(); }
  fs.mkdirSync(path.join(dir,'renders'),{recursive:true});
  fs.writeFileSync(path.join(dir,'renders','probe.json'),JSON.stringify(probe));
  const shots=plan.shots.map((s,i)=>({id:s.id,title:`Shot ${i+1}`,duration:s.end-s.start,text:s.narration,documentary:s,doc:{still:stills[i],mode:s.mode}}));
  return {scene:{kit:'documentary',style:'documentary-depth',filmDir:dir,format:'wide',duration:Number(duration),shots,captions:words,documentaryPlan:plan,report:['Generated procedural illustrations; no archive evidence was supplied.']},voice:voicePath||null};
}

async function renderNativePlan(projectDir,{plan,title,topic='',duration,voicePath,words=[],log=()=>{}}={}){
  validateDocumentaryPlan(plan);
  const dir=filmDirOf(projectDir);fs.mkdirSync(path.join(dir,'film'),{recursive:true});
  fs.writeFileSync(path.join(projectDir,'documentary-plan.json'),JSON.stringify(plan,null,2));
  fs.writeFileSync(path.join(dir,'film','film.js'),buildFilmSource(plan,title,topic));
  const film=await openFilm(dir,{draft:true,height:720});let probe;const stills=[];
  try{probe=await film.probe();for(let i=0;i<plan.shots.length;i++){const shot=plan.shots[i];stills.push(await film.still((shot.start+shot.end)/2,480));log(`Updated preview ${i+1}/${plan.shots.length}\n`);}}finally{film.close();}
  fs.mkdirSync(path.join(dir,'renders'),{recursive:true});fs.writeFileSync(path.join(dir,'renders','probe.json'),JSON.stringify(probe));
  const shots=plan.shots.map((shot,i)=>({id:shot.id,title:`Shot ${i+1}`,duration:shot.end-shot.start,text:shot.narration,documentary:shot,doc:{still:stills[i],mode:shot.mode}}));
  return {scene:{kit:'documentary',style:'documentary-depth',filmDir:dir,format:'wide',duration:Number(duration),shots,captions:words,documentaryPlan:plan,report:['Review sourced images and claim links before publication.']},voice:voicePath||null};
}

async function exportDocumentary(projectDir, out, { onProgress, signal, draft, height = 720 } = {}) {
  const dir = filmDirOf(projectDir);
  if (!fs.existsSync(path.join(dir, 'audio', 'mix', 'mix.wav'))) throw new Error('Build the documentary before exporting (the soundtrack is made during the build).');
  return renderFilm(dir, out, { onProgress, signal, draft, height });
}

module.exports = { checkFilmFolder, importFilm, buildDocumentary, buildNativeDocumentary, renderNativePlan, exportDocumentary, filmDirOf };
