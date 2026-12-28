'use strict';

const { getCodeBuiltCharacter, supportsCodeBuiltAction } = require('./code-built-characters.cjs');

// Universal Scene Specification (USS) v1 — the engine-neutral contract between
// the director (agent or planner) and the render engines. Everything the
// director writes must validate here before any engine sees it. Unsupported
// features are reported explicitly instead of being silently ignored.

// Style vocabularies. A style kit declares what its engines can render; the
// validator enforces it so agents stay inside the real vocabulary.
const STYLES = {
  '3d-cartoon-shorts': {
    label: '3D Cartoon Shorts',
    engine: 'modern-gl',
    moods: ['neutral', 'smile', 'surprised', 'squint', 'determined', 'blink', 'sad', 'worried', 'shocked'],
    // Actions are implemented by the Three.js cartoon scene adapter and kept
    // deterministic so they can be timed from spoken beats.
    actions: ['idle', 'talk', 'walk', 'ski', 'brake', 'wave', 'point', 'slap_fall', 'sit', 'sit_down',
      'look_at', 'head_turn', 'reaction', 'jolt', 'blink', 'throw', 'pick_up'],
    props: true,
    cameraPresets: ['wide', 'medium', 'close', 'two-shot'],
    cameraPaths: true,
    lightingPresets: ['daylight', 'night', 'snow', 'rain', 'sunset', 'moonlight', 'sunrise', 'sci-fi-blue'],
    environmentKinds: [
      'alpine-village', 'open-sea',
      'city-street', 'storefront', 'taxi-interior',
      'command-center', 'spacecraft-restroom', 'spacecraft-cockpit',
      'wwi-no-mans-land', 'wwi-trench', 'empty',
    ],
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
const LEGACY_CARTOON_ENVIRONMENTS = ['park', 'street', 'room', 'alpine'];
const LEGACY_CARTOON_LIGHTING = ['golden-hour', 'bright-day', 'overcast'];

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
      // The director can select a compatible premade model; otherwise the
      // renderer creates its original built-in character.
      fields: ['id', 'name', 'shirt', 'skin', 'scale', 'asset'],
      constraints: 'shirt and skin are [r,g,b] in 0..1; scale 0.6..1.4; asset is an optional id from the installed cast catalog, including built-in code characters',
    },
    shots: {
      timing: 'start/end seconds; non-overlapping; contiguous for this style',
      castFields: ['character', 'at', 'face', 'mood', 'action', 'actionAt', 'travel', 'target'],
      actionAt: 'optional action start in seconds relative to shot start; range must stay within the shot',
      travel: 'optional deterministic root travel for a walker or skier: destination [x,y,z], shot-local startAt and duration; align actionAt with startAt',
      props: 'optional paper props attached to a rigged cast member hand, released on a timed cue, and optionally picked up by another rigged cast member',
      propFields: ['id', 'kind', 'character', 'hand', 'releaseAt', 'flightDuration', 'landing', 'offset', 'rotationOffset', 'pickup'],
      propTiming: 'releaseAt, pickup.startAt, and pickup.duration are local shot seconds; landing is the resting prop world position; offsets are hand-local vectors',
      propRotation: 'optional hand-local Euler rotationOffset in radians; defaults to [0,0,0]',
      propConstraints: 'kind is paper; throw and pick_up actors must be rigged premade characters present in the shot; pickup begins after landing',
      propDirection: 'When a paper handoff or drop is important to the script, add it to that shot props array and align throw/pick_up actionAt with releaseAt/pickup.startAt. Keep coordinates and timing consistent with the set and shot.',
      propExample: { id: 'paper-note', kind: 'paper', character: 'thrower-id', hand: 'right', releaseAt: 1.1, flightDuration: 0.6, landing: [0, -0.4, 0], offset: [0, 0, 0], rotationOffset: [0, 0, 0], pickup: { character: 'receiver-id', hand: 'left', startAt: 2, duration: 0.4, offset: [0, 0, 0], rotationOffset: [0, 0, 0] } },
      face: 'yaw in degrees (-180..180); camera side handled per preset',
      camera: kit.cameraPaths
        ? 'preset name or {preset?, position?, target?, move?, push?, lens?}, or {path:[{at,position,target},...],lens?}; path has 2..12 shot-local keys from at=0 through shot duration and cannot combine with move, push, preset, or explicit framing'
        : 'preset name or {preset?, position?, target?, move?, push?, lens?}; move is push, truck, or static; push is a 0..0.15 distance fraction; lens is 20..100 mm',
      cameraPaths: !!kit.cameraPaths,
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
      if (kit.environmentKinds.includes(env.kind)
        || (styleId === '3d-cartoon-shorts' && LEGACY_CARTOON_ENVIRONMENTS.includes(env.kind))) norm.kind = env.kind;
      else bad(`${at}.kind`, `unknown kind ${JSON.stringify(env.kind)}; supported: ${kit.environmentKinds.join(', ')}`);
    }
    if (env.backdrop !== undefined) {
      if (typeof env.backdrop === 'string' && /^assets\/[a-zA-Z0-9._-]+\.png$/.test(env.backdrop)) norm.backdrop = env.backdrop;
      else bad(`${at}.backdrop`, 'must be a PNG asset path inside the project assets folder');
    }
    if (env.seaState !== undefined) {
      if (['calm', 'swell', 'storm'].includes(env.seaState)) norm.seaState = env.seaState;
      else bad(`${at}.seaState`, 'seaState must be calm, swell, or storm');
    }
    if (env.sail !== undefined) {
      if (['furled', 'full'].includes(env.sail)) norm.sail = env.sail;
      else bad(`${at}.sail`, 'sail must be furled or full');
    }
    for (const key of Object.keys(env)) {
      if (!['id', 'kind', 'backdrop', 'seaState', 'sail'].includes(key)) bad(`${at}.${key}`, 'unsupported environment field');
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
        if (kit && (kit.lightingPresets.includes(shot.lighting)
          || (styleId === '3d-cartoon-shorts' && LEGACY_CARTOON_LIGHTING.includes(shot.lighting)))) norm.lighting = shot.lighting;
        else bad(`${at}.lighting`, `unknown preset ${JSON.stringify(shot.lighting)}; supported: ${kit ? kit.lightingPresets.join(', ') : ''}`);
      }

      // Camera: preset/framing, supported moves, or a validated timed path.
      if (shot.camera !== undefined) {
        const cam = shot.camera;
        let cameraPush, cameraLens, cameraMove, cameraPath;
        if (typeof cam === 'string') {
          if (kit && kit.cameraPresets.includes(cam)) norm.camera = cam;
          else bad(`${at}.camera`, `unknown preset ${JSON.stringify(cam)}; supported: ${kit ? kit.cameraPresets.join(', ') : ''}`);
        } else if (cam && typeof cam === 'object' && !Array.isArray(cam)) {
          const hasPreset = typeof cam.preset === 'string';
          if (cam.preset !== undefined && !hasPreset) bad(`${at}.camera.preset`, 'preset must be a string');
          if (hasPreset && kit && !kit.cameraPresets.includes(cam.preset)) {
            bad(`${at}.camera.preset`, `unknown preset ${JSON.stringify(cam.preset)}`);
          }
          const explicit = cam.position !== undefined || cam.target !== undefined;
          const hasPath = cam.path !== undefined;
          if (hasPath) {
            if (!kit || !kit.cameraPaths) bad(`${at}.camera.path`, 'camera paths are not supported by this style');
            if (hasPreset || explicit || cam.move !== undefined || cam.push !== undefined) {
              bad(`${at}.camera.path`, 'path cannot be combined with preset, explicit framing, move, or push');
            }
            if (!Array.isArray(cam.path) || cam.path.length < 2 || cam.path.length > 12) {
              bad(`${at}.camera.path`, 'path must contain 2..12 keyframes');
            } else {
              let previousAt = -Infinity;
              cameraPath = [];
              cam.path.forEach((key, index) => {
                const keyAt = `${at}.camera.path[${index}]`;
                if (!key || typeof key !== 'object' || Array.isArray(key)) {
                  bad(keyAt, 'keyframe must be an object');
                  return;
                }
                if (!isNum(key.at) || key.at < 0 || key.at > shot.end - shot.start) {
                  bad(`${keyAt}.at`, 'at must be shot-local seconds within the shot');
                } else {
                  if (key.at <= previousAt) bad(`${keyAt}.at`, 'keyframe times must be strictly increasing');
                  previousAt = key.at;
                }
                if (!isVec3(key.position)) bad(`${keyAt}.position`, 'position must be [x,y,z]');
                if (!isVec3(key.target)) bad(`${keyAt}.target`, 'target must be [x,y,z]');
                if (isVec3(key.position) && isVec3(key.target) && key.position.every((v, k) => v === key.target[k])) {
                  bad(keyAt, 'position and target must differ');
                }
                for (const field of Object.keys(key)) {
                  if (!['at', 'position', 'target'].includes(field)) bad(`${keyAt}.${field}`, 'unsupported camera path field');
                }
                if (isNum(key.at) && isVec3(key.position) && isVec3(key.target)) {
                  cameraPath.push({ at: key.at, position: [...key.position], target: [...key.target] });
                }
              });
              if (cameraPath.length === cam.path.length) {
                if (Math.abs(cameraPath[0].at) > 1e-6) bad(`${at}.camera.path[0].at`, 'path must begin at shot-local time zero');
                if (Math.abs(cameraPath[cameraPath.length - 1].at - (shot.end - shot.start)) > 1e-6) {
                  bad(`${at}.camera.path[${cameraPath.length - 1}].at`, 'path must end at the shot duration');
                }
              }
            }
          } else if (explicit) {
            if (!isVec3(cam.position)) bad(`${at}.camera.position`, 'position must be [x,y,z]');
            if (!isVec3(cam.target)) bad(`${at}.camera.target`, 'target must be [x,y,z]');
            if (isVec3(cam.position) && isVec3(cam.target) && cam.position.every((v, k) => v === cam.target[k])) {
              bad(`${at}.camera`, 'position and target must differ');
            }
          } else if (!hasPreset) {
            bad(`${at}.camera`, 'camera must be a preset name or {position,target}');
          }
          if (cam.push !== undefined) {
            if (isNum(cam.push) && cam.push >= 0 && cam.push <= 0.15) cameraPush = cam.push;
            else bad(`${at}.camera.push`, 'push must be a number 0..0.15 (fraction of distance)');
          }
          if (cam.lens !== undefined) {
            if (isNum(cam.lens) && cam.lens >= 20 && cam.lens <= 100) cameraLens = cam.lens;
            else bad(`${at}.camera.lens`, 'lens must be a focal length in mm, 20..100');
          }
          if (cam.move !== undefined) {
            if (['push', 'truck', 'static'].includes(cam.move)) cameraMove = cam.move;
            else bad(`${at}.camera.move`, `move must be push, truck or static (got ${JSON.stringify(cam.move)})`);
          }
          const allowed = ['preset', 'position', 'target', 'push', 'lens', 'move', 'path'];
          for (const key of Object.keys(cam)) {
            if (!allowed.includes(key)) bad(`${at}.camera.${key}`, 'unsupported camera field');
          }
          if (!errors.some(e => e.path.startsWith(`${at}.camera`))) {
            norm.camera = { ...(hasPreset ? { preset: cam.preset } : {}) };
            if (isVec3(cam.position)) norm.camera.position = [...cam.position];
            if (isVec3(cam.target)) norm.camera.target = [...cam.target];
            if (cameraPush !== undefined) norm.camera.push = cameraPush;
            if (cameraLens !== undefined) norm.camera.lens = cameraLens;
            if (cameraMove !== undefined) norm.camera.move = cameraMove;
            if (cameraPath !== undefined) norm.camera.path = cameraPath;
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
              const character = value.characters.find(item => item.id === c.character);
              const codeBuilt = getCodeBuiltCharacter(character?.asset);
              if (['throw', 'pick_up'].includes(c.action) && !character?.asset) {
                bad(`${cat}.action`, `${c.action} requires a character asset`);
              }
              if (['ski', 'brake', 'wave'].includes(c.action) && character?.asset && !codeBuilt) {
                bad(`${cat}.action`, `${c.action} requires the built-in code-drawn character`);
              }
              if (codeBuilt && !supportsCodeBuiltAction(character.asset, c.action)) {
                bad(`${cat}.action`, `${c.action} is not supported by code-built character ${character.asset}`);
              }
            }
            if (c.actionAt !== undefined) {
              const shotDuration = isNum(shot.start) && isNum(shot.end) ? shot.end - shot.start : 0;
              if (isNum(c.actionAt) && c.actionAt >= 0 && c.actionAt <= shotDuration && entry.action) entry.actionAt = c.actionAt;
              else bad(`${cat}.actionAt`, 'actionAt must be seconds from shot start, within the shot, and requires a supported action');
            }
            if (c.travel !== undefined) {
              const travel = c.travel;
              const shotDuration = isNum(shot.start) && isNum(shot.end) ? shot.end - shot.start : 0;
              const character = value.characters.find(item => item.id === c.character);
              if (!travel || typeof travel !== 'object' || Array.isArray(travel)) {
                bad(`${cat}.travel`, 'travel must be an object with to, startAt, and duration');
              } else {
                const validTo = isVec3(travel.to);
                const validStart = isNum(travel.startAt) && travel.startAt >= 0;
                const validDuration = isNum(travel.duration) && travel.duration >= 0.1;
                if (!validTo) bad(`${cat}.travel.to`, 'travel destination must be [x,y,z]');
                if (!validStart) bad(`${cat}.travel.startAt`, 'travel startAt must be non-negative seconds from shot start');
                if (!validDuration) bad(`${cat}.travel.duration`, 'travel duration must be at least 0.1 seconds');
                if (validStart && validDuration && travel.startAt + travel.duration > shotDuration + 1e-6) {
                  bad(`${cat}.travel`, 'travel must finish within the shot');
                }
                const travelAction = ['walk', 'ski'].includes(entry.action);
                if (!travelAction) bad(`${cat}.travel`, 'root travel requires the walk or ski action');
                if (!character) bad(`${cat}.travel`, 'root travel requires a defined cast character');
                if (validTo && validStart && validDuration && travel.startAt + travel.duration <= shotDuration + 1e-6 && travelAction && character) {
                  if (entry.actionAt !== undefined && Math.abs(entry.actionAt - travel.startAt) > 0.05) {
                    bad(`${cat}.travel.startAt`, 'travel startAt must match actionAt so the walk clip stays in sync');
                  } else {
                    entry.travel = { to: [...travel.to], startAt: travel.startAt, duration: travel.duration };
                    entry.actionAt = travel.startAt;
                  }
                }
                for (const key of Object.keys(travel)) {
                  if (!['to', 'startAt', 'duration'].includes(key)) bad(`${cat}.travel.${key}`, 'unsupported travel field');
                }
              }
            }
            if (c.target !== undefined) {
              if (isVec3(c.target)) entry.target = [...c.target];
              else bad(`${cat}.target`, 'target must be [x,y,z] world position');
            }
            for (const key of Object.keys(c)) {
              if (!['character', 'at', 'face', 'mood', 'pose', 'action', 'actionAt', 'travel', 'target'].includes(key)) bad(`${cat}.${key}`, 'unsupported cast field');
            }
            norm.cast.push(entry);
          });
        }
      }

      if (shot.props !== undefined) {
        if (!kit || !kit.props) bad(`${at}.props`, 'props are unsupported by this style');
        if (!Array.isArray(shot.props)) bad(`${at}.props`, 'props must be an array');
        else {
          norm.props = [];
          const propIds = new Set();
          const castEntry = id => (norm.cast || []).find(entry => entry.character === id);
          const validateHolder = (holderId, action, field) => {
            const cast = castEntry(holderId);
            if (!cast) bad(field, 'must reference a character present in this shot');
            else if (cast.action !== action) bad(field, `the character must use the ${action} action`);
            const character = value.characters.find(item => item.id === holderId);
            if (!character || !character.asset) bad(field, 'requires a character asset');
          };
          shot.props.forEach((prop, j) => {
            const pat = `${at}.props[${j}]`;
            if (!prop || typeof prop !== 'object' || Array.isArray(prop)) {
              bad(pat, 'prop must be an object');
              return;
            }
            if (typeof prop.id !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/.test(prop.id)) bad(`${pat}.id`, 'prop id must be a short lowercase slug');
            else if (propIds.has(prop.id)) bad(`${pat}.id`, `duplicate prop id ${prop.id}`);
            else propIds.add(prop.id);
            if (prop.kind !== 'paper') bad(`${pat}.kind`, 'supported prop kind is paper');
            if (typeof prop.character !== 'string' || !charIds.has(prop.character)) bad(`${pat}.character`, 'must reference a defined character id');
            else validateHolder(prop.character, 'throw', `${pat}.character`);
            const hand = prop.hand === undefined ? 'right' : prop.hand;
            if (!['left', 'right'].includes(hand)) bad(`${pat}.hand`, 'hand must be left or right');
            if (!isNum(prop.releaseAt) || prop.releaseAt < 0 || !isNum(shot.end) || prop.releaseAt > shot.end - shot.start) {
              bad(`${pat}.releaseAt`, 'releaseAt must be seconds from shot start and stay within the shot');
            }
            const releaseActor = castEntry(prop.character);
            if (releaseActor && isNum(releaseActor.actionAt) && isNum(prop.releaseAt) && prop.releaseAt < releaseActor.actionAt) {
              bad(`${pat}.releaseAt`, 'releaseAt cannot happen before the throw action starts');
            }
            if (!isNum(prop.flightDuration) || prop.flightDuration < 0.1 || prop.flightDuration > 3) bad(`${pat}.flightDuration`, 'flightDuration must be between 0.1 and 3 seconds');
            if (isNum(prop.releaseAt) && isNum(prop.flightDuration) && isNum(shot.end) && prop.releaseAt + prop.flightDuration > shot.end - shot.start) {
              bad(`${pat}.flightDuration`, 'the prop must land within the shot');
            }
            if (!isVec3(prop.landing)) bad(`${pat}.landing`, 'landing must be a [x,y,z] scene position');
            const offset = prop.offset === undefined ? [0, 0, 0] : prop.offset;
            if (!isVec3(offset)) bad(`${pat}.offset`, 'offset must be [x,y,z] in hand-local coordinates');
            const rotationOffset = prop.rotationOffset === undefined ? [0, 0, 0] : prop.rotationOffset;
            if (!isVec3(rotationOffset)) bad(`${pat}.rotationOffset`, 'rotationOffset must be [x,y,z] Euler radians in hand-local coordinates');
            const normalized = {
              id: prop.id,
              kind: prop.kind,
              character: prop.character,
              hand,
              releaseAt: prop.releaseAt,
              flightDuration: prop.flightDuration,
              landing: isVec3(prop.landing) ? [...prop.landing] : undefined,
              offset: isVec3(offset) ? [...offset] : [0, 0, 0],
              rotationOffset: isVec3(rotationOffset) ? [...rotationOffset] : [0, 0, 0],
            };
            if (prop.pickup !== undefined) {
              const pickup = prop.pickup;
              if (!pickup || typeof pickup !== 'object' || Array.isArray(pickup)) {
                bad(`${pat}.pickup`, 'pickup must be an object');
              } else {
                const pickupHand = pickup.hand === undefined ? 'right' : pickup.hand;
                if (typeof pickup.character !== 'string' || !charIds.has(pickup.character)) bad(`${pat}.pickup.character`, 'must reference a defined character id');
                else validateHolder(pickup.character, 'pick_up', `${pat}.pickup.character`);
                if (!['left', 'right'].includes(pickupHand)) bad(`${pat}.pickup.hand`, 'hand must be left or right');
                if (!isNum(pickup.startAt) || pickup.startAt < 0 || !isNum(shot.end) || pickup.startAt > shot.end - shot.start) {
                  bad(`${pat}.pickup.startAt`, 'startAt must be seconds from shot start and stay within the shot');
                }
                if (!isNum(pickup.duration) || pickup.duration < 0.1 || pickup.duration > 2) bad(`${pat}.pickup.duration`, 'duration must be between 0.1 and 2 seconds');
                if (isNum(pickup.startAt) && isNum(pickup.duration) && isNum(shot.end) && pickup.startAt + pickup.duration > shot.end - shot.start) {
                  bad(`${pat}.pickup.duration`, 'pickup must finish within the shot');
                }
                if (isNum(prop.releaseAt) && isNum(prop.flightDuration) && isNum(pickup.startAt) && pickup.startAt < prop.releaseAt + prop.flightDuration) {
                  bad(`${pat}.pickup.startAt`, 'pickup must begin after the prop has landed');
                }
                const pickupActor = castEntry(pickup.character);
                if (pickupActor && isNum(pickupActor.actionAt) && isNum(pickup.startAt) && pickup.startAt < pickupActor.actionAt) {
                  bad(`${pat}.pickup.startAt`, 'pickup cannot begin before the pick_up action starts');
                }
                const pickupOffset = pickup.offset === undefined ? [0, 0, 0] : pickup.offset;
                if (!isVec3(pickupOffset)) bad(`${pat}.pickup.offset`, 'offset must be [x,y,z] in hand-local coordinates');
                const pickupRotationOffset = pickup.rotationOffset === undefined ? [0, 0, 0] : pickup.rotationOffset;
                if (!isVec3(pickupRotationOffset)) bad(`${pat}.pickup.rotationOffset`, 'rotationOffset must be [x,y,z] Euler radians in hand-local coordinates');
                normalized.pickup = {
                  character: pickup.character,
                  hand: pickupHand,
                  startAt: pickup.startAt,
                  duration: pickup.duration,
                  offset: isVec3(pickupOffset) ? [...pickupOffset] : [0, 0, 0],
                  rotationOffset: isVec3(pickupRotationOffset) ? [...pickupRotationOffset] : [0, 0, 0],
                };
                for (const key of Object.keys(pickup)) {
                  if (!['character', 'hand', 'startAt', 'duration', 'offset', 'rotationOffset'].includes(key)) bad(`${pat}.pickup.${key}`, 'unsupported pickup field');
                }
              }
            }
            for (const key of Object.keys(prop)) {
              if (!['id', 'kind', 'character', 'hand', 'releaseAt', 'flightDuration', 'landing', 'offset', 'rotationOffset', 'pickup'].includes(key)) bad(`${pat}.${key}`, 'unsupported prop field');
            }
            norm.props.push(normalized);
          });
        }
      }

      if (shot.caption !== undefined) {
        if (typeof shot.caption === 'string' && shot.caption.length <= 200) norm.caption = shot.caption;
        else bad(`${at}.caption`, 'caption must be a string of at most 200 characters');
      }
      for (const key of Object.keys(shot)) {
        if (!['id', 'start', 'end', 'environment', 'lighting', 'camera', 'cast', 'props', 'caption'].includes(key)) {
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
