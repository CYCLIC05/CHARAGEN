'use strict';

const path = require('node:path');

// Versioned, engine-neutral contract for the first Documentary Depth planning slice.
// The renderer adapter can evolve without changing the research/story records.
const MODES = new Set(['archive_table', 'map', 'reconstruction']);
const CAMERAS = new Set(['wide', 'medium', 'close', 'overhead']);
const CAMERA_MOVES = new Set(['slow_push_in','slow_pull_out','pan_left','pan_right','tilt_up','tilt_down','static']);

function validateSources(sources, strict = true) {
  if (!Array.isArray(sources)) throw new Error('Documentary sources must be an array.');
  const ids = new Set();
  for (const source of sources) {
    if (!source || typeof source.id !== 'string' || !source.id || ids.has(source.id)) throw new Error('Documentary source IDs must be unique.');
    if (typeof source.url !== 'string' || !/^https?:\/\//i.test(source.url)) throw new Error(`Source ${source.id} needs an http(s) URL.`);
    if (strict && (typeof source.title !== 'string' || !source.title.trim())) throw new Error(`Source ${source.id} needs a title.`);
    if (strict && (typeof source.creator !== 'string' || typeof source.license !== 'string')) throw new Error(`Source ${source.id} needs creator and rights information (use "unknown" when unverified).`);
    ids.add(source.id);
  }
  return ids;
}

function validateDocumentaryPlan(input) {
  if (!input || ![1, 2].includes(input.version) || !Array.isArray(input.sources) || !Array.isArray(input.shots) || !input.shots.length) throw new Error('Documentary plan must use version 1 or 2 and include sources and shots.');
  const sourceIds = validateSources(input.sources, input.version === 2);
  const claims = input.version === 2 ? input.claims : [];
  const assets = input.version === 2 ? input.assets : [];
  if (input.version === 2 && (!Array.isArray(claims) || !Array.isArray(assets))) throw new Error('Version 2 plans need claims and assets arrays.');
  const claimIds = new Set();
  for (const claim of claims) {
    if (!claim || typeof claim.id !== 'string' || !claim.id || claimIds.has(claim.id) || typeof claim.text !== 'string' || !claim.text.trim() || !Array.isArray(claim.sourceIds) || !claim.sourceIds.length) throw new Error('Each factual claim needs a unique ID, text, and at least one source.');
    for (const id of claim.sourceIds) if (!sourceIds.has(id)) throw new Error(`Claim ${claim.id} cites unknown source ${id}.`);
    claimIds.add(claim.id);
  }
  const assetIds = new Set();
  for (const asset of assets) {
    if (!asset || typeof asset.id !== 'string' || !asset.id || assetIds.has(asset.id) || typeof asset.path !== 'string' || !asset.path || path.isAbsolute(asset.path) || asset.path.split(/[\\/]/).includes('..')) throw new Error('Each asset needs a unique ID and safe project-relative path.');
    if (!asset.sourceId || !sourceIds.has(asset.sourceId)) throw new Error(`Asset ${asset.id} needs a known source record.`);
    if (typeof asset.shotId !== 'string' || !asset.shotId) throw new Error(`Asset ${asset.id} needs a shot assignment.`);
    if (typeof asset.license !== 'string' || !asset.license.trim()) throw new Error(`Asset ${asset.id} needs rights information (use "unknown" when unverified).`);
    assetIds.add(asset.id);
  }
  const shotIds = new Set();
  let end = 0;
  for (const shot of input.shots) {
    if (!shot || typeof shot.id !== 'string' || !shot.id || shotIds.has(shot.id)) throw new Error('Documentary shot IDs must be unique.');
    shotIds.add(shot.id);
    if (!Number.isFinite(shot.start) || !Number.isFinite(shot.end) || shot.start < end || shot.end <= shot.start) throw new Error(`Invalid or overlapping timing in ${shot.id}.`);
    if (!MODES.has(shot.mode) || !CAMERAS.has(shot.camera?.framing)) throw new Error(`Unsupported visual mode or camera in ${shot.id}.`);
    if (input.version===2 && !CAMERA_MOVES.has(shot.camera?.move)) throw new Error(`Unsupported camera move in ${shot.id}.`);
    if (!Array.isArray(shot.assetIds) || !Array.isArray(shot.characterIds)) throw new Error(`Shot ${shot.id} is missing asset or character references.`);
    if (input.version === 1) {
      if (!Array.isArray(shot.claims)) throw new Error(`Shot ${shot.id} is missing claim references.`);
      for (const id of shot.claims) if (!sourceIds.has(id)) throw new Error(`Shot ${shot.id} cites unknown source ${id}.`);
    } else {
      if (!Array.isArray(shot.claimIds)) throw new Error(`Shot ${shot.id} is missing claim references.`);
      for (const id of shot.claimIds) if (!claimIds.has(id)) throw new Error(`Shot ${shot.id} cites unknown claim ${id}.`);
    }
    for (const id of shot.assetIds) if (input.version === 2 && !assetIds.has(id)) throw new Error(`Shot ${shot.id} uses unknown asset ${id}.`);
    end = shot.end;
  }
  if(input.version===2)for(const asset of assets){if(!shotIds.has(asset.shotId))throw new Error(`Asset ${asset.id} targets unknown shot ${asset.shotId}.`);}
  if(input.version===2)for(const claim of claims){if(claim.shotId&&!shotIds.has(claim.shotId))throw new Error(`Claim ${claim.id} targets unknown shot ${claim.shotId}.`);}
  return input;
}

function upgradeDocumentaryPlan(input) {
  const plan=JSON.parse(JSON.stringify(input));
  if(plan?.version===2)return validateDocumentaryPlan(plan);
  if(plan?.version!==1)throw new Error('Cannot upgrade this documentary plan version.');
  plan.version=2;plan.sources=(plan.sources||[]).map((source,index)=>({...source,title:String(source.title||source.id||`Source ${index+1}`),creator:String(source.creator||'unknown'),license:String(source.license||'unknown')}));plan.claims=[];plan.assets=[];
  for(const shot of plan.shots||[]){const sourceIds=(shot.claims||[]).filter(id=>plan.sources.some(source=>source.id===id));shot.claimIds=[];for(const sourceId of sourceIds){const id=`legacy-claim-${shot.id}-${sourceId}`;plan.claims.push({id,text:shot.narration||shot.id,sourceIds:[sourceId]});shot.claimIds.push(id);}delete shot.claims;shot.assetIds=[];shot.camera=shot.camera||{framing:'medium'};shot.camera.move=CAMERA_MOVES.has(shot.camera.move)?shot.camera.move:'slow_push_in';shot.characterIds=Array.isArray(shot.characterIds)?shot.characterIds:[];}
  return validateDocumentaryPlan(plan);
}

function planFromScript(script, durationSeconds) {
  const sentences = String(script || '').match(/[^.!?]+[.!?]?/g)?.map((s) => s.trim()).filter(Boolean) || [];
  if (!sentences.length || !Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error('A documentary plan needs a script and positive duration.');
  const weights = sentences.map((s) => Math.max(1, s.split(/\s+/).length));
  const total = weights.reduce((a, b) => a + b, 0);
  let at = 0;
  const shots = sentences.map((text, i) => {
    const start = at;
    at = i === sentences.length - 1 ? durationSeconds : at + durationSeconds * weights[i] / total;
    return { id: `doc-shot-${i + 1}`, start, end: at, narration: text, purpose: 'Explain the next part of the reviewed narration.', mode: i % 3 === 0 ? 'archive_table' : i % 3 === 1 ? 'map' : 'reconstruction', claimIds: [], assetIds: [], characterIds: [], camera: { framing: i % 3 === 0 ? 'close' : i % 3 === 1 ? 'overhead' : 'wide', move: 'slow_push_in', focus: 'primary subject' }, lighting: 'motivated soft key with readable fill', soundCue: null, transition: 'match_cut' };
  });
  return validateDocumentaryPlan({ version: 2, sources: [], claims: [], assets: [], shots });
}

module.exports = { validateDocumentaryPlan, upgradeDocumentaryPlan, planFromScript };
