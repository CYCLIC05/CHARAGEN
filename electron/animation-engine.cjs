'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ENVIRONMENT_OFFSETS = 24;
const SUPPORTED_ASSETS = new Set([
  'creatorize/teal-friend',
  'creatorize/stripe-friend',
  'creatorize/sash-friend',
  'creatorize/ember-friend',
  'creatorize/moss-friend',
  'creatorize/nova-friend',
  'creatorize/kemi',
  'creatorize/tunde',
  'creatorize/sade',
  'creatorize/bola',
  'creatorize/funmi',
  'creatorize/chidi',
  'creatorize/ngozi',
  'creatorize/emeka',
  'creatorize/halima',
  'creatorize/yusuf',
  'creatorize/lola',
  'creatorize/segun',
]);
const SUPPORTED_ENVIRONMENTS = new Set([
  'city-street', 'storefront', 'taxi-interior', 'command-center',
  'spacecraft-restroom', 'spacecraft-cockpit', 'wwi-no-mans-land',
  'wwi-trench', 'empty', 'park', 'street', 'room', 'alpine',
]);
const SUPPORTED_ACTIONS = new Set([
  'idle', 'talk', 'walk', 'ski', 'brake', 'wave', 'point', 'slap_fall',
  'sit', 'sit_down', 'look_at', 'head_turn', 'reaction', 'jolt', 'blink',
  'throw', 'pick_up',
]);

function assertModernGlSupport(uss) {
  for (const character of uss.characters || []) {
    if (character.asset && !SUPPORTED_ASSETS.has(character.asset)) {
      throw new Error(`ModernGL does not support catalog asset ${character.asset}. Use a code-built friend or omit asset.`);
    }
  }
  for (const environment of uss.environments || []) {
    if (!SUPPORTED_ENVIRONMENTS.has(environment.kind)) {
      throw new Error(`ModernGL does not support environment kind ${environment.kind}.`);
    }
    if (environment.backdrop) {
      throw new Error('ModernGL does not support imported environment backdrop plates.');
    }
    for (const shot of uss.shots || []) {
      for (const entry of shot.cast || []) {
        if (entry.action && !SUPPORTED_ACTIONS.has(entry.action)) {
          throw new Error(`ModernGL does not support action ${entry.action}.`);
        }
      }
      for (const prop of shot.props || []) {
        if (prop.kind !== 'paper') {
          throw new Error(`ModernGL does not support prop kind ${prop.kind}.`);
        }
      }
    }
  }
}

function vendorRoot(appRoot) {
  return path.join(appRoot, 'vendor', 'animation-engine');
}

function managedVenv(workspace) {
  return path.join(workspace, 'runtimes', 'animation-engine');
}

function managedPython(workspace) {
  const root = managedVenv(workspace);
  return process.platform === 'win32'
    ? path.join(root, 'Scripts', 'python.exe')
    : path.join(root, 'bin', 'python');
}

function resolveBasePython(pythonBin) {
  if (pythonBin) return { command: pythonBin, args: [] };
  const candidates = process.platform === 'win32'
    ? [{ command: 'py', args: ['-3'] }, { command: 'python', args: [] }, { command: 'python3', args: [] }]
    : [{ command: 'python3', args: [] }, { command: 'python', args: [] }];
  for (const candidate of candidates) {
    const result = spawnSync(candidate.command, [...candidate.args, '--version'], { windowsHide: true, encoding: 'utf8' });
    if (!result.error && result.status === 0) return candidate;
  }
  throw new Error('Python 3.10+ was not found. Install Python or set its executable in Settings.');
}

function runtimeStatus(pythonBin, workspace) {
  const command = pythonBin || (fs.existsSync(managedPython(workspace)) ? managedPython(workspace) : '');
  if (!command) return false;
  const result = spawnSync(command, ['-c', 'import moderngl,numpy,scipy,cv2,PIL,imageio_ffmpeg,dotenv'], {
    windowsHide: true,
    encoding: 'utf8',
  });
  return !result.error && result.status === 0;
}

function runCommand(command, args, { cwd, log = () => {}, signal, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const collect = chunk => {
      const text = chunk.toString();
      output += text;
      log(text);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const abort = () => {
      child.kill();
      reject(new Error('ModernGL runtime setup was cancelled.'));
    };
    signal?.addEventListener('abort', abort, { once: true });
    child.once('error', error => {
      signal?.removeEventListener('abort', abort);
      reject(error);
    });
    child.once('close', code => {
      signal?.removeEventListener('abort', abort);
      if (code === 0) resolve(output);
      else reject(new Error(output.trim() || `ModernGL command exited ${code}.`));
    });
  });
}

async function ensureRuntime({ pythonBin, workspace, appRoot, log = () => {}, signal }) {
  const vendor = vendorRoot(appRoot);
  const requirements = path.join(vendor, 'requirements.txt');
  if (pythonBin) {
    await runCommand(pythonBin, ['-c', 'import moderngl,numpy,scipy,cv2,PIL,imageio_ffmpeg,dotenv'], { log, signal });
    return pythonBin;
  }

  const managed = managedPython(workspace);
  if (fs.existsSync(managed)) {
    try {
      await runCommand(managed, ['-c', 'import moderngl,numpy,scipy,cv2,PIL,imageio_ffmpeg,dotenv'], { log, signal });
      return managed;
    } catch (error) {
      throw new Error(`The managed ModernGL runtime is incomplete: ${error.message}`);
    }
  }

  fs.mkdirSync(path.dirname(managedVenv(workspace)), { recursive: true });
  const base = resolveBasePython('');
  log(`Creating the managed ModernGL runtime with ${base.command}...\n`);
  await runCommand(base.command, [...base.args, '-m', 'venv', managedVenv(workspace)], { log, signal });
  log('Installing the vendored engine requirements...\n');
  await runCommand(managed, ['-m', 'pip', 'install', '-r', requirements], { log, signal });
  await runCommand(managed, ['-m', 'engine', 'doctor'], { cwd: vendor, log, signal });
  return managed;
}

function pyString(value) {
  return JSON.stringify(value);
}

function sceneSourceLegacy(uss) {
  assertModernGlSupport(uss);
  const data = pyString(JSON.stringify(uss));
  return `import json
import numpy as np

from engine.animation import gesture, walk
from engine.camera import Shot
from engine.characters import CharacterSpec, pose
from engine.core import V
from engine.environments import bank, bridge, house, lantern, pine, terrain, tower
from engine.scene import Scene

USS = json.loads(${data})
ENVIRONMENT_OFFSET = ${ENVIRONMENT_OFFSETS}

def rgb(value):
    return "#" + "".join(f"{round(max(0, min(1, c)) * 255):02x}" for c in value)

def character_spec(ch):
    asset = ch.get("asset", "")
    style = "curl" if asset == "creatorize/teal-friend" else "knit" if asset == "creatorize/stripe-friend" else "swept" if asset == "creatorize/sash-friend" else "knit"
    skin = rgb(ch.get("skin", [0.88, 0.67, 0.48]))
    body = rgb(ch.get("shirt", [0.2, 0.55, 0.62]))
    clothes = "#fff0ca"
    hair = "#301c30"
    hat = "#246776"
    if asset == "creatorize/teal-friend":
        clothes = "#72d2c8"; hair = "#164f55"; hat = "#164f55"
    elif asset == "creatorize/stripe-friend":
        clothes = "#f4d2a3"; hair = "#4a3028"; hat = "#b94634"
    elif asset == "creatorize/sash-friend":
        clothes = "#f4b23f"; hair = "#301b2a"; hat = "#1f3e64"
    return CharacterSpec(ch["name"], style, skin, body, clothes, hair, hat,
                          ratio=1.06, band=(1.02, 1.10),
                          expression="smile")

SPECS = {ch["id"]: character_spec(ch) for ch in USS["characters"]}
ENVIRONMENT_INDEX = {env["id"]: i for i, env in enumerate(USS["environments"])}

def environment_offset(env_id):
    return ENVIRONMENT_INDEX[env_id] * ENVIRONMENT_OFFSET

def world(m):
    for i, env in enumerate(USS["environments"]):
        offset = i * ENVIRONMENT_OFFSET
        axis = np.linspace(offset - 12, offset + 12, 65)
        terrain(m, axis, axis, lambda x, z: 0)
        kind = env["kind"]
        if kind in ("city-street", "storefront", "street"):
            bank(m, V(offset, 0, -4), (2.8, .7, 1.2))
            house(m, V(offset + 4, 0, -5), w=7, h=6, c=.55, shop=True)
        elif kind in ("taxi-interior", "command-center", "spacecraft-restroom", "spacecraft-cockpit", "room"):
            bank(m, V(offset, 0, -3), (3.2, .8, 1.1))
        elif kind in ("wwi-no-mans-land", "wwi-trench", "alpine", "park"):
            for x in (-6, 0, 6):
                pine(m, V(offset + x, 0, -4), 5, phase=x)
            bank(m, V(offset, 0, -5), (3.5, .7, 1))
        elif kind == "empty":
            bank(m, V(offset, 0, -4), (2.5, .6, 1))
        else:
            bank(m, V(offset, 0, -4), (2.5, .6, 1))

def mood_expression(mood):
    return {"neutral": "neutral", "smile": "smile", "worried": "sad", "shocked": "surprised"}.get(mood, "neutral")

def animate(m, t):
    for shot in USS["shots"]:
        if not shot["start"] <= t < shot["end"]:
            continue
        offset = environment_offset(shot["environment"])
        for entry in shot["cast"]:
            spec = SPECS[entry["character"]]
            at = entry.get("at", [0, 0, 0])
            origin = V(at[0] + offset, at[1], at[2])
            action = entry.get("action", "idle")
            action_at = shot["start"] + entry.get("actionAt", 0)
            local = max(0.0, t - action_at)
            yaw = np.deg2rad(entry.get("face", 0))
            expression = mood_expression(entry.get("mood", "neutral"))
            if action in ("walk", "ski") and t >= action_at:
                travel = entry.get("travel")
                if travel:
                    destination = travel["destination"]
                    duration = max(.001, travel["duration"])
                    delta = np.array(destination, dtype=float) - np.array(at, dtype=float)
                    distance = float(np.linalg.norm(delta))
                    yaw = np.arctan2(delta[0], delta[2]) if distance > 1e-6 else yaw
                    cadence = 2.3
                    stride = distance / max(.001, duration * cadence)
                    walk(m, min(local, duration), spec, origin, yaw=yaw, stride=stride,
                         cadence=cadence, wave=gesture(t, action_at, action_at + .5),
                         expression=expression, id=entry["character"])
                else:
                    walk(m, local, spec, origin, yaw=yaw, stride=.75, cadence=2.3,
                         wave=gesture(t, action_at, action_at + .5),
                         expression=expression, id=entry["character"])
            else:
                bob = .08 if action == "talk" else .16 if action == "jolt" else 0
                nod = .12 if action in ("talk", "jolt") else 0
                turn = .28 if action in ("wave", "throw", "pick_up") else 0
                if action == "blink":
                    expression = "blink"
                pose(m, t, spec, origin, yaw=yaw, turn=turn, nod=nod, bob=bob,
                     expression=expression, id=entry["character"])

def camera_key(shot, key, lens):
    offset = environment_offset(shot["environment"])
    position = tuple(float(x) for x in key["position"])
    target = tuple(float(x) for x in key["target"])
    return (shot["start"] + key["at"], (position[0] + offset, position[1], position[2]),
            (target[0] + offset, target[1], target[2]),
            2 * np.degrees(np.arctan(18 / lens)) if lens else 55)

def camera_keys(shot):
    camera = shot.get("camera", "wide")
    if isinstance(camera, str):
        camera = {"preset": camera}
    if camera.get("path"):
        return [camera_key(shot, key, camera.get("lens")) for key in camera["path"]]
    preset = camera.get("preset", "wide")
    presets = {
        "wide": ((0, 3.2, 8), (0, 1.2, 0), 55),
        "medium": ((0, 2.6, 5.5), (0, 1.2, 0), 50),
        "close": ((0, 2.1, 3.2), (0, 1.45, 0), 42),
        "two-shot": ((0, 3.2, 7), (0, 1.2, 0), 55),
    }

    eye, aim, fov = presets[preset]
    if camera.get("position") and camera.get("target"):
        eye = tuple(camera["position"])
        aim = tuple(camera["target"])
    if camera.get("lens"):
        fov = 2 * np.degrees(np.arctan(18 / camera["lens"]))
    offset = environment_offset(shot["environment"])
    eye = (eye[0] + offset, eye[1], eye[2])
    aim = (aim[0] + offset, aim[1], aim[2])
    end_eye, end_aim = eye, aim
    move = camera.get("move")
    if move == "push":
        push = max(0, min(.15, camera.get("push", .08)))
        end_eye = tuple(eye[i] + (aim[i] - eye[i]) * push for i in range(3))
    elif move == "truck":
        end_eye = (eye[0] + .8, eye[1], eye[2])
        end_aim = (aim[0] + .8, aim[1], aim[2])
    return [(shot["start"], eye, aim, fov), (shot["end"], end_eye, end_aim, fov)]

LIGHTS = {
    "daylight": "noon", "night": "night", "snow": "alpine", "rain": "dusk",
    "sunset": "dusk", "moonlight": "night", "sunrise": "dawn",
    "sci-fi-blue": "night", "golden-hour": "dawn", "bright-day": "noon",
    "overcast": "dusk",
}

shots = [
    Shot(shot["id"], shot["start"], camera_keys(shot),
         light=LIGHTS.get(shot.get("lighting", "daylight"), "noon"),
         shadow=((0, 0, 0), 24))
    for shot in USS["shots"]
]

scene = Scene(length=USS["shots"][-1]["end"], fps=30, shots=shots,
              world=world, animate=animate, cast=tuple(SPECS.values()), cues=())
`;
}

function sceneSource(uss, timing = {}) {
  assertModernGlSupport(uss);
  const template = fs.readFileSync(path.join(__dirname, 'animation-engine-scene.py'), 'utf8');
  return template
    .replace('__USS_JSON__', pyString(JSON.stringify(uss)))
    .replace('__WORDS_JSON__', pyString(JSON.stringify(wordsForEngine(timing))));
}

function wordsForEngine(timing) {
  return (timing?.words || []).map(word => ({
    w: String(word.text || word.w || ''),
    s: Number(word.start ?? word.s ?? 0),
    e: Number(word.end ?? word.e ?? 0),
  })).filter(word => word.w && Number.isFinite(word.s) && Number.isFinite(word.e));
}

async function convertVoice(voice, output, log, signal) {
  await runCommand('ffmpeg', ['-y', '-v', 'error', '-i', voice, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', output], { log, signal });
}

async function prepareProject({ uss, projectDir, voice, timing, captions = true, log = () => {}, signal }) {
  assertModernGlSupport(uss);
  const folder = path.join(projectDir, 'modern-gl');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'scene.py'), sceneSource(uss, timing), 'utf8');
  fs.writeFileSync(path.join(folder, 'words.json'), JSON.stringify(captions ? wordsForEngine(timing) : [], null, 2), 'utf8');
  await convertVoice(voice, path.join(folder, 'voice.mp3'), log, signal);
  return folder;
}

async function renderFolder(python, vendor, folder, quality, log, signal, appRoot) {
  const script = path.join(appRoot, 'electron', 'animation-engine-render.py');
  await runCommand(python, [script, folder, quality], {
    cwd: vendor,
    log,
    signal,
  });
  return path.join(folder, 'out', `${quality}.mp4`);
}

async function buildPreview({ uss, projectDir, voice, timing, pythonBin, workspace, appRoot, log = () => {}, signal }) {
  const python = await ensureRuntime({ pythonBin, workspace, appRoot, log, signal });
  const folder = await prepareProject({ uss, projectDir, voice, timing, captions: true, log, signal });
  const preview = await renderFolder(python, vendorRoot(appRoot), folder, 'preview', log, signal, appRoot);
  if (!fs.existsSync(preview)) throw new Error('ModernGL did not produce a preview MP4.');
  return preview;
}

async function muxMusic(input, music, output, duration, log, signal) {
  const filter = `[1:a]volume=0.14,apad,atrim=duration=${duration}[music];[0:a][music]amix=inputs=2:duration=first:dropout_transition=0[mix]`;
  await runCommand('ffmpeg', [
    '-y', '-v', 'error', '-i', input, '-stream_loop', '-1', '-i', music,
    '-filter_complex', filter, '-map', '0:v', '-map', '[mix]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-t', String(duration), output,
  ], { log, signal });
}

async function exportFinal({ uss, projectDir, voice, timing, captions, music, duration, uhd, pythonBin, workspace, appRoot, log = () => {}, signal }) {
  const python = await ensureRuntime({ pythonBin, workspace, appRoot, log, signal });
  const folder = await prepareProject({ uss, projectDir, voice, timing, captions, log, signal });
  const quality = uhd ? 'final' : 'preview';
  const rendered = await renderFolder(python, vendorRoot(appRoot), folder, quality, log, signal, appRoot);
  const output = path.join(folder, 'out', 'app-final.mp4');
  if (music && fs.existsSync(music)) {
    await muxMusic(rendered, music, output, duration, log, signal);
  } else {
    fs.copyFileSync(rendered, output);
  }
  if (!fs.existsSync(output)) throw new Error('ModernGL did not produce a final MP4.');
  return output;
}

function modernGlScene(uss, previewPath) {
  assertModernGlSupport(uss);
  const scene = require('./core/cartoon-scene.cjs').cartoonThreeScene(uss);
  return {
    ...scene,
    kit: 'modern-gl-uss',
    renderEngine: 'modern-gl',
    preview_path: previewPath,
    duration: uss.shots.at(-1)?.end || 0,
  };
}

module.exports = {
  buildPreview,
  ensureRuntime,
  exportFinal,
  modernGlScene,
  runtimeStatus,
  sceneSource,
  vendorRoot,
  wordsForEngine,
};
