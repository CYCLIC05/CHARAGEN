'use strict';

// Universal Scene Specification (USS) v1 — the engine-neutral contract between
// the director (agent or planner) and the render engines. Everything the
// director writes must validate here before any engine sees it. Unsupported
// features are reported explicitly instead of being silently ignored.

// Style vocabularies. A style kit declares what its engines can render; the
// validator enforces it so agents stay inside the real vocabulary.
const STYLES = {
  '3d-cartoon-shorts': {
    label: '3D Cartoon Shorts',
    engine: 'threejs',
    moods: ['neutral', 'smile', 'worried', 'shocked'],
    // Actions are implemented by the Three.js cartoon scene adapter and kept
    // deterministic so they can be timed from spoken beats.
    actions: ['idle', 'talk', 'walk', 'sit_down', 'jolt', 'blink'],
    cameraPresets: ['wide', 'medium', 'close', 'two-shot'],
    lightingPresets: ['golden-hour', 'bright-day', 'overcast', 'night'],
    environmentKinds: ['park', 'street', 'room', 'empty'],
    // Cartoon shorts cut continuously from narration; no dead gaps between shots.
    requiresContiguousShots: true,
  },
  // 3D Documentary (per docs/CREATORIZE-REFERENCE-STUDY.md): posed grey cast
  // in dioramas, hard single-key light, black/white/grey + one red, slow
  // camera moves. Faces are restrained, so there are no moods; a named pose
  // per character per shot ("poses make or break it").
  '3d-documentary': {
    label: '3D Documentary',
    engine: 'blender-doc',
    moods: [],
    actions: [],
    poses: ['stand_neutral', 'weight_on_one_leg', 'arms_folded', 'lean_on_desk',
      'sit_upright', 'sit_forearms_on_desk', 'hold_paper', 'point',
      'talk_open_hands', 'hold_low', 'whisper', 'hand_over_mouth', 'listen'],
    cameraPresets: ['wide', 'medium', 'close', 'two-shot'],
    lightingPresets: ['single-key', 'lamp', 'screen', 'window', 'overhead'],
    environmentKinds: ['office', 'corridor', 'room', 'map', 'street', 'void'],
    requiresContiguousShots: true,
  },
};

function styleKit(styleId) {
  return STYLES[styleId] || null;
}

// What USS v1 supports, exposed for director prompts and UI capability checks.
function capabilities(styleId) {
  const kit = styleKit(styleId);
  if (!kit) return null;
  return {
    ussVersion: 1,
    style: styleId,
    engine: kit.engine,
    characters: {
      // Characters are either the primitive mannequin (shirt/skin/scale) or a
      // premade CC0 library model selected with `asset`. Hair/clothing detail
      // and Meshy imports are future extensions and rejected in v1.
      fields: ['id', 'name', 'shirt', 'skin', 'scale', 'asset'],
      constraints: 'shirt and skin are [r,g,b] in 0..1; scale 0.6..1.4; asset is an optional premade-library id, kept the same for that character in every shot',
    },
    shots: {
      timing: 'start/end seconds; non-overlapping; contiguous for this style',
      castFields: ['character', 'at', 'face', 'mood', 'action', 'actionAt'],
      actionAt: 'optional action start in seconds relative to shot start; range must stay within the shot',
      face: 'yaw in degrees (-180..180); camera side handled per preset',
      camera: 'preset name, or explicit position/target plus push (0..0.15)',
      captions: 'not rendered in-engine; composited at export',
    },
    environments: {
      fields: ['id', 'kind', 'backdrop'],
      backdrop: 'optional generated 9:16 PNG background plate in assets/, with no people or text',
    },
    vocabularies: {
      moods: kit.moods,
      actions: kit.actions,
      poses: kit.poses || null,
      cameraPresets: kit.cameraPresets,
      lightingPresets: kit.lightingPresets,
      environmentKinds: kit.environmentKinds,
    },
    audio: 'narration/music file names resolved by the audio stage, not engines',
  };
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isColor(v) {
  return Array.isArray(v) && v.length === 3 && v.every(c => isNum(c) && c >= 0 && c <= 1);
}

function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every(isNum);
}

// Validates a USS document against its style kit. Collects every problem
// (fail-soft) and returns { ok, errors, value } where value is the normalized
// document when ok. Never mutates the input.
// options.assetIds (Set/array/function) restricts character.asset to ids that
// exist in the installed premade library; without it any safe id is accepted so
// the core contract stays engine- and installation-neutral.
function validateUSS(doc, options = {}) {
  const errors = [];
  const assetIds = options.assetIds instanceof Set ? options.assetIds
    : Array.isArray(options.assetIds) ? new Set(options.assetIds)
      : typeof options.assetIds === 'function' ? options.assetIds
        : null;
  const assetExists = id => {
    if (!assetIds) return true;
    if (typeof assetIds === 'function') return !!assetIds(id);
    return assetIds.has(id);
  };
  const bad = (path, message) => errors.push({ path, message });

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { ok: false, errors: [{ path: '', message: 'USS must be a JSON object' }], value: null };
  }
  if (doc.uss !== 1) bad('uss', `expected version 1, got ${JSON.stringify(doc.uss)}`);

  const styleId = doc.style;
  const kit = styleKit(styleId);
  if (!kit) {
    bad('style', `unknown style ${JSON.stringify(styleId)}; supported: ${Object.keys(STYLES).join(', ')}`);
  }
  if (!isNum(doc.fps) || doc.fps < 12 || doc.fps > 30) bad('fps', 'fps must be a number between 12 and 30');
  if (!isNum(doc.width) || doc.width < 320 || doc.width > 4096 || !Number.isInteger(doc.width)) bad('width', 'width must be an integer 320..4096');
  if (!isNum(doc.height) || doc.height < 320 || doc.height > 4096 || !Number.isInteger(doc.height)) bad('height', 'height must be an integer 320..4096');

  const value = { ...doc, characters: [], environments: [], shots: [] };

  // Characters
  const charIds = new Set();
  for (const [i, ch] of Object.entries(doc.characters || {})) {
    const at = `characters[${i}]`;
    if (!ch || typeof ch !== 'object') { bad(at, 'character must be an object'); continue; }
    if (typeof ch.id !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/.test(ch.id)) {
      bad(`${at}.id`, 'character id must be a short lowercase slug');
      continue;
    }
    if (charIds.has(ch.id)) { bad(`${at}.id`, `duplicate character id ${ch.id}`); continue; }
    charIds.add(ch.id);
    const norm = { id: ch.id, name: typeof ch.name === 'string' ? ch.name : ch.id };
    if (ch.asset !== undefined) {
      if (typeof ch.asset === 'string' && /^[a-z0-9][a-z0-9/_-]{2,180}$/.test(ch.asset) && !ch.asset.split('/').includes('..') && assetExists(ch.asset)) {
        norm.asset = ch.asset;
      } else if (typeof ch.asset === 'string' && /^[a-z0-9][a-z0-9/_-]{2,180}$/.test(ch.asset) && !ch.asset.split('/').includes('..')) {
        bad(`${at}.asset`, `unknown premade asset ${JSON.stringify(ch.asset)}; choose an id from the cast menu or omit asset`);
      } else {
        bad(`${at}.asset`, 'asset must be a premade-library id such as kaykit/kaykit-character-pack-adventures-1-0/barbarian');
      }
    }
    if (ch.shirt !== undefined) {
      if (isColor(ch.shirt)) norm.shirt = [...ch.shirt];
      else bad(`${at}.shirt`, 'shirt must be [r,g,b] with values 0..1');
    }
    if (ch.skin !== undefined) {
      if (isColor(ch.skin)) norm.skin = [...ch.skin];
      else bad(`${at}.skin`, 'skin must be [r,g,b] with values 0..1');
    }
    if (ch.scale !== undefined) {
      if (isNum(ch.scale) && ch.scale >= 0.6 && ch.scale <= 1.4) norm.scale = ch.scale;
      else bad(`${at}.scale`, 'scale must be a number 0.6..1.4');
    }
    for (const key of Object.keys(ch)) {
      if (!['id', 'name', 'shirt', 'skin', 'scale', 'asset'].includes(key)) bad(`${at}.${key}`, 'unsupported character field');
    }
    value.characters.push(norm);
  }
  if (value.characters.length === 0) bad('characters', 'at least one character is required');

  // Environments
  const envIds = new Set();
  for (const [i, env] of Object.entries(doc.environments || {})) {
    const at = `environments[${i}]`;
    if (!env || typeof env !== 'object') { bad(at, 'environment must be an object'); continue; }
    if (typeof env.id !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/.test(env.id)) {
      bad(`${at}.id`, 'environment id must be a short lowercase slug');
      continue;
    }
    if (envIds.has(env.id)) { bad(`${at}.id`, `duplicate environment id ${env.id}`); continue; }
    envIds.add(env.id);
    const norm = { id: env.id };
    if (kit) {
      if (kit.environmentKinds.includes(env.kind)) norm.kind = env.kind;
      else bad(`${at}.kind`, `unknown kind ${JSON.stringify(env.kind)}; supported: ${kit.environmentKinds.join(', ')}`);
    }
    if (env.backdrop !== undefined) {
      if (typeof env.backdrop === 'string' && /^assets\/[a-zA-Z0-9._-]+\.png$/.test(env.backdrop)) norm.backdrop = env.backdrop;
      else bad(`${at}.backdrop`, 'must be a PNG asset path inside the project assets folder');
    }
    for (const key of Object.keys(env)) {
      if (!['id', 'kind', 'backdrop'].includes(key)) bad(`${at}.${key}`, 'unsupported environment field');
    }
    value.environments.push(norm);
  }
  if (value.environments.length === 0) bad('environments', 'at least one environment is required');

  // Shots
  const shotsIn = Array.isArray(doc.shots) ? doc.shots : null;
  if (!shotsIn) bad('shots', 'shots must be an array');
  else {
    if (shotsIn.length === 0) bad('shots', 'at least one shot is required');
    const shotIds = new Set();
    let prevEnd = null;
    shotsIn.forEach((shot, i) => {
      const at = `shots[${i}]`;
      if (!shot || typeof shot !== 'object') { bad(at, 'shot must be an object'); return; }
      const norm = {};
      if (typeof shot.id !== 'string' || !/^s\d{1,4}$/.test(shot.id)) {
        bad(`${at}.id`, 'shot id must match s01, s02, ... (sequential)');
      } else if (shotIds.has(shot.id)) {
        bad(`${at}.id`, `duplicate shot id ${shot.id}`);
      } else {
        shotIds.add(shot.id);
        norm.id = shot.id;
      }

      if (!isNum(shot.start) || !isNum(shot.end)) bad(`${at}.start/end`, 'start and end must be numbers (seconds)');
      else {
        if (shot.end <= shot.start) bad(`${at}.start/end`, 'end must be greater than start');
        if (prevEnd !== null && shot.start < prevEnd - 1e-6) {
          bad(`${at}.start`, `shot overlaps previous shot (previous ends at ${prevEnd})`);
        }
        if (prevEnd !== null && kit && kit.requiresContiguousShots && shot.start > prevEnd + 0.05) {
          bad(`${at}.start`, `gap before this shot (previous ends at ${prevEnd}); this style cuts continuously`);
        }
        norm.start = shot.start; norm.end = shot.end;
        prevEnd = Math.max(prevEnd !== null ? prevEnd : shot.end, shot.end);
      }

      if (typeof shot.environment !== 'string' || !envIds.has(shot.environment)) {
        bad(`${at}.environment`, `must reference a defined environment id`);
      } else norm.environment = shot.environment;

      if (shot.lighting !== undefined) {
        if (kit && kit.lightingPresets.includes(shot.lighting)) norm.lighting = shot.lighting;
        else bad(`${at}.lighting`, `unknown preset ${JSON.stringify(shot.lighting)}; supported: ${kit ? kit.lightingPresets.join(', ') : ''}`);
      }

      // Camera: preset, or explicit position/target with optional push.
      if (shot.camera !== undefined) {
        const cam = shot.camera;
        if (typeof cam === 'string') {
          if (kit && kit.cameraPresets.includes(cam)) norm.camera = cam;
          else bad(`${at}.camera`, `unknown preset ${JSON.stringify(cam)}; supported: ${kit ? kit.cameraPresets.join(', ') : ''}`);
        } else if (cam && typeof cam === 'object') {
          const hasPreset = typeof cam.preset === 'string';
          if (hasPreset && kit && !kit.cameraPresets.includes(cam.preset)) {
            bad(`${at}.camera.preset`, `unknown preset ${JSON.stringify(cam.preset)}`);
          }
          const explicit = cam.position !== undefined || cam.target !== undefined;
          if (explicit) {
            if (!isVec3(cam.position)) bad(`${at}.camera.position`, 'position must be [x,y,z]');
            if (!isVec3(cam.target)) bad(`${at}.camera.target`, 'target must be [x,y,z]');
            if (isVec3(cam.position) && isVec3(cam.target) && cam.position.every((v, k) => v === cam.target[k])) {
              bad(`${at}.camera`, 'position and target must differ');
            }
          } else if (!hasPreset) {
            bad(`${at}.camera`, 'camera must be a preset name or {position,target}');
          }
          if (cam.push !== undefined) {
            if (isNum(cam.push) && cam.push >= 0 && cam.push <= 0.15) norm.push = cam.push;
            else bad(`${at}.camera.push`, 'push must be a number 0..0.15 (fraction of distance)');
          }
          if (cam.lens !== undefined) {
            if (isNum(cam.lens) && cam.lens >= 20 && cam.lens <= 100) norm.lens = cam.lens;
            else bad(`${at}.camera.lens`, 'lens must be a focal length in mm, 20..100');
          }
          if (cam.move !== undefined) {
            if (['push', 'truck', 'static'].includes(cam.move)) norm.move = cam.move;
            else bad(`${at}.camera.move`, `move must be push, truck or static (got ${JSON.stringify(cam.move)})`);
          }
          const allowed = ['preset', 'position', 'target', 'push', 'lens', 'move'];
          for (const key of Object.keys(cam)) {
            if (!allowed.includes(key)) bad(`${at}.camera.${key}`, 'unsupported camera field');
          }
          if (!errors.some(e => e.path.startsWith(`${at}.camera`))) {
            norm.camera = { ...(hasPreset ? { preset: cam.preset } : {}) };
            if (isVec3(cam.position)) norm.camera.position = [...cam.position];
            if (isVec3(cam.target)) norm.camera.target = [...cam.target];
            if (norm.push !== undefined) norm.camera.push = norm.push;
            if (norm.lens !== undefined) norm.camera.lens = norm.lens;
            if (norm.move !== undefined) norm.camera.move = norm.move;
          }
        } else bad(`${at}.camera`, 'camera must be a preset name or an object');
      } else norm.camera = 'wide';

          // Cast is optional: documentary grammar includes empty streets,
          // map walls and other shots with no one in frame.
          if (shot.cast !== undefined) {
            if (!Array.isArray(shot.cast) || shot.cast.length === 0) bad(`${at}.cast`, 'cast must be a non-empty array');
            else {
          norm.cast = [];
          shot.cast.forEach((c, j) => {
            const cat = `${at}.cast[${j}]`;
            if (!c || typeof c !== 'object') { bad(cat, 'cast entry must be an object'); return; }
            if (typeof c.character !== 'string' || !charIds.has(c.character)) {
              bad(`${cat}.character`, 'must reference a defined character id');
              return;
            }
            const entry = { character: c.character };
            if (c.at !== undefined) {
              if (isVec3(c.at)) entry.at = [...c.at];
              else bad(`${cat}.at`, 'at must be [x,y,z] world position');
            }
            if (c.face !== undefined) {
              if (isNum(c.face) && c.face >= -180 && c.face <= 180) entry.face = c.face;
              else bad(`${cat}.face`, 'face must be a yaw in degrees -180..180');
            }
            if (c.mood !== undefined) {
              if (kit && kit.moods.includes(c.mood)) entry.mood = c.mood;
              else bad(`${cat}.mood`, `unknown mood ${JSON.stringify(c.mood)}; supported: ${kit ? kit.moods.join(', ') : ''}`);
            }
            if (c.pose !== undefined) {
              if (kit && kit.poses && kit.poses.includes(c.pose)) entry.pose = c.pose;
              else bad(`${cat}.pose`, `unknown pose ${JSON.stringify(c.pose)}; supported: ${kit && kit.poses ? kit.poses.join(', ') : '(not supported by this style)'}`);
            }
            if (c.action !== undefined) {
              if (kit && kit.actions.includes(c.action)) entry.action = c.action;
              else bad(`${cat}.action`, `unknown action ${JSON.stringify(c.action)}; supported: ${kit ? kit.actions.join(', ') : ''}`);
            }
            if (c.actionAt !== undefined) {
              const shotDuration = isNum(shot.start) && isNum(shot.end) ? shot.end - shot.start : 0;
              if (isNum(c.actionAt) && c.actionAt >= 0 && c.actionAt <= shotDuration && entry.action) entry.actionAt = c.actionAt;
              else bad(`${cat}.actionAt`, 'actionAt must be seconds from shot start, within the shot, and requires a supported action');
            }
            for (const key of Object.keys(c)) {
              if (!['character', 'at', 'face', 'mood', 'pose', 'action', 'actionAt'].includes(key)) bad(`${cat}.${key}`, 'unsupported cast field');
            }
            norm.cast.push(entry);
          });
        }
      }

      if (shot.caption !== undefined) {
        if (typeof shot.caption === 'string' && shot.caption.length <= 200) norm.caption = shot.caption;
        else bad(`${at}.caption`, 'caption must be a string of at most 200 characters');
      }
      for (const key of Object.keys(shot)) {
        if (!['id', 'start', 'end', 'environment', 'lighting', 'camera', 'cast', 'caption'].includes(key)) {
          bad(`${at}.${key}`, 'unsupported shot field');
        }
      }
      value.shots.push(norm);
    });
  }

  if (doc.audio !== undefined) {
    const audio = doc.audio;
    if (!audio || typeof audio !== 'object' || Array.isArray(audio)) bad('audio', 'audio must be an object');
    else {
      value.audio = {};
      for (const key of ['narration', 'music']) {
        if (audio[key] !== undefined) {
          if (typeof audio[key] === 'string') value.audio[key] = audio[key];
          else bad(`audio.${key}`, 'must be a file name string');
        }
      }
      for (const key of Object.keys(audio)) {
        if (!['narration', 'music'].includes(key)) bad(`audio.${key}`, 'unsupported audio field');
      }
    }
  }

  const unknownTop = Object.keys(doc).filter(k =>
    !['uss', 'style', 'title', 'fps', 'width', 'height', 'characters', 'environments', 'shots', 'audio'].includes(k));
  for (const key of unknownTop) bad(key, 'unsupported top-level field');

  if (errors.length) return { ok: false, errors, value: null };
  return { ok: true, errors: [], value };
}

module.exports = { STYLES, styleKit, capabilities, validateUSS };
