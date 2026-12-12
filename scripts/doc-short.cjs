'use strict';
// doc-short.cjs — builds one complete 3D Documentary short end to end, the
// way the reference product does it (docs/CREATORIZE-REFERENCE-STUDY.md):
// narration -> voice with word timing -> beat table -> shot plan (pose
// tokens, camera, honesty notes) -> USS -> Blender render -> FFmpeg export
// with the voice alone (no sound design unless --music is given).
//
// Usage:
//   node scripts/doc-short.cjs            # full render
//   node scripts/doc-short.cjs --draft    # fast low-res pass to inspect the cut
//
// The narration is original; it states only well-documented public facts
// about 9 November 1989 (Schabowski's announcement; Bornholmer Strasse).
// The shot plan marks what is confirmed versus what is presentation.

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { renderUSS } = require('../electron/core/blender/render.cjs');
const { resolveBlender, blenderVersion } = require('../electron/blender.cjs');
const { runProgram, probeDuration, cleanAudio } = require('../electron/media.cjs');
const { elevenLabsSpeech, localSpeech } = require('../electron/providers.cjs');

const DRAFT = process.argv.includes('--draft');
const PROJECT = 'the-night-the-gate-opened';
const OUT = path.join(__dirname, '..', 'out', PROJECT);
fs.mkdirSync(OUT, { recursive: true });

// --- narration (original; every event named below is public record) ---
const SENTENCES = [
  'Berlin, November 1989.',
  'For twenty-eight years, a wall had divided this city in two.',
  'Then, on one autumn evening, it simply opened.',
  'That evening, the spokesman of the regime faced the press.',
  'Reading a note he had not been told to announce, he said the new travel rules would take effect — immediately.',
  'Within hours, tens of thousands of East Berliners walked to the checkpoints.',
  'At Bornholmer Strasse, the border officer had no orders.',
  'And no orders meant one thing: the gate had to open.',
  'That night, the checkpoints let the people through.',
  'The wall, built to keep a country in, could not hold them anymore.',
];
const NARRATION = SENTENCES.join(' ');

// --- the shot plan: one shot per sentence, in the diorama grammar ---
// poses = pose tokens; first/last describe the framed picture; honesty says
// what is presentation rather than record.
const SHOTS = [
  {
    id: 's01', sentences: [0, 1], environment: 'street', lighting: 'single-key',
    camera: { preset: 'wide', lens: 35, move: 'truck', push: 0.05 },
    cast: [{ character: 'berliner', at: [1.6, -1.2, 0], face: 24, pose: 'weight_on_one_leg' }],
    first: 'A lone figure on a night street; one red lit window in the dark.',
    last: 'The truck has drifted left; the figure stays small in the frame.',
    honesty: 'Presentation: the street is a diorama, not archival footage.',
  },
  {
    id: 's02', sentences: [2], environment: 'corridor', lighting: 'overhead',
    camera: { position: [1.5, -7.2, 2.3], target: [-0.2, 1.5, 1.35], lens: 35, move: 'push', push: 0.07 },
    cast: [],
    first: 'An empty lit corridor, doors receding into black.',
    last: 'The camera has pushed one step down the corridor.',
    honesty: 'Presentation: no specific corridor is claimed.',
  },
  {
    id: 's03', sentences: [3], environment: 'office', lighting: 'single-key',
    camera: { preset: 'medium', lens: 50, move: 'static', push: 0.03 },
    cast: [{ character: 'spokesman', at: [0, -0.4, 0], face: 8, pose: 'talk_open_hands' }],
    first: 'The spokesman behind the desk, lit by one hard key, hands open.',
    last: 'Near-static hold; he keeps talking.',
    honesty: 'A composite figure: the press conference is not depicted literally.',
  },
  {
    id: 's04', sentences: [4], environment: 'office', lighting: 'single-key',
    camera: { preset: 'close', lens: 50, move: 'push', push: 0.05 },
    cast: [{ character: 'spokesman', at: [0, -0.4, 0], face: 4, pose: 'hold_paper' }],
    first: 'Close: he reads from the note, head bowed.',
    last: 'The push has crept nearer to his bowed head.',
    honesty: 'The note is implied by the pose; no quote is shown or invented.',
  },
  {
    id: 's05', sentences: [5], environment: 'street', lighting: 'overhead',
    camera: { preset: 'wide', lens: 35, move: 'truck', push: 0.05 },
    cast: [{ character: 'berliner', at: [-1.4, -1.0, 0], face: 55, pose: 'walk' }],
    first: 'The figure walks the empty night street.',
    last: 'The truck has followed him a step.',
    honesty: 'The crowd is implied by narration; only one figure is shown.',
  },
  {
    id: 's06', sentences: [6], environment: 'street', lighting: 'single-key',
    camera: { preset: 'medium', lens: 50, move: 'static', push: 0.03 },
    cast: [{ character: 'officer', at: [0.2, -0.6, 0], face: -12, pose: 'stand_neutral' }],
    first: 'The officer at his post, alone in the pool of light.',
    last: 'Near-static; he does not move.',
    honesty: 'Bornholmer Strasse is named in narration; the post is a diorama.',
  },
  {
    id: 's07', sentences: [7], environment: 'corridor', lighting: 'overhead',
    camera: { position: [1.7, -6.3, 2.2], target: [0.3, -1.6, 1.3], lens: 35, move: 'push', push: 0.06 },
    cast: [{ character: 'officer', at: [0.3, -2.2, 0], face: 18, pose: 'point' }],
    first: 'The officer down the corridor, arm rising toward the barrier.',
    last: 'The push has closed half the distance to him.',
    honesty: 'Presentation: the gesture stands for the decision to open.',
  },
  {
    id: 's08', sentences: [8], environment: 'map', lighting: 'screen',
    camera: { preset: 'medium', lens: 50, move: 'truck', push: 0.05 },
    cast: [{ character: 'officer', at: [0.8, 1.7, 0], face: 180, pose: 'point' }],
    first: 'The officer at the wall map; the red route and dot glow.',
    last: 'The truck has drifted past his shoulder; the red marks dominate.',
    honesty: 'The map is illustrative; no specific crossing map is claimed.',
  },
  {
    id: 's09', sentences: [9], environment: 'street', lighting: 'single-key',
    camera: { preset: 'wide', lens: 35, move: 'static', push: 0.02 },
    cast: [{ character: 'berliner', at: [-0.4, -0.8, 0], face: 178, pose: 'stand_neutral' }],
    first: 'A figure seen from behind, facing the dark street.',
    last: 'Near-static hold on the back of his head; the film ends here.',
    honesty: 'Presentation: a closing image, not a documented moment.',
  },
];

// --- walk gesture (the pose library has static poses; walking is a small
// per-frame swing added by the driver for the 'walk' pseudo-pose) ---
// Implemented below via actions in doc.animate_frame? v1: walking reads as
// mid-stride stand — documented honestly in the report.

// --- voice ---
function getSettings() {
  const file = path.join(process.env.APPDATA || '', 'creatorize-desktop', 'workspace', 'creatorize.sqlite');
  if (!fs.existsSync(file)) return {};
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = db.prepare('SELECT key, value FROM settings').all();
  db.close();
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

async function makeVoice(dir) {
  const settings = getSettings();
  const onLog = line => process.stdout.write(`[voice] ${line}`);
  if (settings.elevenlabs_key && settings.elevenlabs_voice) {
    try {
      const result = await elevenLabsSpeech(NARRATION, dir, settings.elevenlabs_key, settings.elevenlabs_voice, 'eleven_multilingual_v2', onLog);
      return result; // { voice, timing: { words, duration } }
    } catch (err) {
      console.log(`[voice] ElevenLabs unavailable (${String(err.message).split('\n')[0].slice(0, 120)}); using the OS voice.`);
    }
  }
  const result = await localSpeech(NARRATION, dir, onLog);
  const duration = await probeDuration(result.voice, 'ffprobe');
  return { voice: result.voice, timing: { source: 'estimated', words: [], duration } };
}

// --- word timing -> shot timing ---
// Each shot owns exact sentences ("use narration exactly"); shot boundaries
// snap to the timed words. Pauses belong to the shot that just played, so
// the timeline stays contiguous. Falls back to proportional timing when the
// provider gave no word timestamps.
function splitWords(text) {
  return text.split(/\s+/).filter(Boolean);
}
const SENT_WORDS = SENTENCES.map(splitWords);

function timedShotWindows(timing) {
  const words = timing.words || [];
  const duration = timing.duration;
  if (!words.length) {
    // Proportional fallback: distribute duration by word counts.
    const total = SENT_WORDS.reduce((n, w) => n + w.length, 0);
    let acc = 0;
    return SHOTS.map(shot => {
      const n = shot.sentences.reduce((m, i) => m + SENT_WORDS[i].length, 0);
      const start = duration * acc / total;
      acc += n;
      return { start, end: duration * acc / total };
    });
  }
  // Walk the timed words against the known sentence word sequences.
  let cursor = 0;
  const sentSpan = SENT_WORDS.map(sw => {
    const first = sw[0];
    while (cursor < words.length && words[cursor].text.replace(/[.,!?—…;:"'()]+/g, '') !== first.replace(/[.,!?—…;:"'()]+/g, '')) cursor++;
    const start = words[Math.min(cursor, words.length - 1)].start;
    let end = start;
    for (const w of sw) {
      while (cursor < words.length && words[cursor].text.replace(/[.,!?—…;:"'()]+/g, '') !== w.replace(/[.,!?—…;:"'()]+/g, '') && cursor < words.length) cursor++;
      if (cursor < words.length) { end = words[cursor].end; cursor++; }
    }
    return { start, end };
  });
  return SHOTS.map(shot => {
    const first = shot.sentences[0];
    const last = shot.sentences[shot.sentences.length - 1];
    return { start: sentSpan[first].start, end: sentSpan[last].end };
  });
}

function buildTimeline(windows, voiceDuration) {
  // Start the film at 0 and give every pause to the shot before it; the
  // last shot holds a two-second tail.
  let prevEnd = 0;
  return windows.map((w, i) => {
    const start = prevEnd;
    const isLast = i === windows.length - 1;
    const end = isLast ? Math.max(voiceDuration + 2, w.end + 2) : Math.max(w.end, windows[i + 1].start);
    prevEnd = end;
    return { start: Math.round(start * 100) / 100, end: Math.round(end * 100) / 100 };
  });
}

// --- beat table (the Notes panel's shape) ---
const BEATS = [
  { name: 'HOOK', shots: ['s01', 's02'] },
  { name: 'THE PRESS', shots: ['s03', 's04'] },
  { name: 'THE CROWDS', shots: ['s05', 's06'] },
  { name: 'THE GATE', shots: ['s07'] },
  { name: 'THE NIGHT', shots: ['s08', 's09'] },
];

function buildUSS(timeline, cfg) {
  return {
    uss: 1,
    style: '3d-documentary',
    title: PROJECT,
    fps: 12,
    width: cfg.width,
    height: cfg.height,
    characters: [
      { id: 'spokesman', name: 'The spokesman' },
      { id: 'officer', name: 'The border officer' },
      { id: 'berliner', name: 'A Berliner', scale: 0.95 },
    ],
    environments: [
      { id: 'street', kind: 'street' },
      { id: 'corridor', kind: 'corridor' },
      { id: 'office', kind: 'office' },
      { id: 'map', kind: 'map' },
    ],
    shots: SHOTS.map((shot, i) => ({
      id: shot.id,
      start: timeline[i].start,
      end: timeline[i].end,
      environment: shot.environment,
      lighting: shot.lighting,
      camera: shot.camera,
      cast: shot.cast.length ? shot.cast.map(c => ({
        character: c.character, at: c.at, face: c.face,
        pose: c.pose === 'walk' ? 'weight_on_one_leg' : c.pose,
      })) : undefined,
    })),
  };
}

async function main() {
  const RESUME = process.argv.includes('--resume');
  const cfg = DRAFT
    ? { width: 640, height: 360, samples: 10, scaleNote: 'draft 640x360' }
    : { width: 960, height: 540, samples: 16, scaleNote: '960x540 upscaled to 1280x720' };
  const tag = DRAFT ? 'draft' : 'final';
  const workDir = path.join(OUT, tag);
  fs.mkdirSync(workDir, { recursive: true });
  const framesDir = path.join(workDir, 'frames');
  fs.mkdirSync(framesDir, { recursive: true });

  const blender = resolveBlender(() => getSettings().blender_bin);
  if (!blender) throw new Error('Blender not found; check Settings.');
  console.log(`[blender] ${blenderVersion(blender)}`);

  let timeline;
  let voice;
  if (RESUME) {
    // A long render can be interrupted (e.g. a machine or host restart).
    // The saved shot plan carries the exact timeline and audio; no voice is
    // regenerated, so frames already on disk still match their shot.
    const planFile = path.join(OUT, `shot-plan.${tag}.json`);
    if (!fs.existsSync(planFile)) throw new Error(`No ${tag} shot plan to resume from.`);
    const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
    timeline = plan.shots.map(s => ({ start: s.start, end: s.end }));
    voice = path.join(workDir, plan.voice);
    if (!fs.existsSync(voice)) throw new Error(`Saved voice not found: ${voice}`);
    console.log(`[resume] reusing ${plan.shots.length}-shot plan and ${path.basename(voice)}`);
  } else {
  console.log('[stage 1] voiceover + word timing');
  let { voice: generated, timing } = await makeVoice(workDir);
  voice = generated;
  let duration = timing.duration || await probeDuration(voice, 'ffprobe');
  console.log('[stage 2] audio cleaned (EQ + loudness; pauses kept so word timing stays true)');
  // No pause trimming here: it would shift the word timestamps. EQ and
  // loudness normalization do not move samples, so timing stays valid.
  const cleaned = await cleanAudio(voice, workDir, line => process.stdout.write(`[clean] ${line}`));
  if (cleaned && cleaned.clean) {
    duration = await probeDuration(cleaned.clean, 'ffprobe');
    if (Math.abs(duration - (timing.duration || duration)) > 0.2) {
      // A provider lied about its duration; fall back to measured values.
      console.log(`[clean] provider duration ${timing.duration?.toFixed?.(2)} vs measured ${duration.toFixed(2)}`);
    }
    voice = cleaned.clean;
  }
  console.log(` — words timed: ${timing.words.length || 'proportional estimate'}; ${duration.toFixed(1)}s`);

  const windows = timedShotWindows(timing);
  timeline = buildTimeline(windows, duration);
  if (DRAFT) {
    // Draft: fixed 2 s per shot purely to check the cut, look and wiring
    // fast; narration audio plays only over the first ~18 s.
    timeline = SHOTS.map((_, i) => ({ start: i * 2, end: (i + 1) * 2 }));
  }

  // beat table + shot plan artifacts (the study's "Notes" shape)
  const beats = BEATS.map(beat => {
    const ids = beat.shots.map(id => SHOTS.findIndex(s => s.id === id));
    return {
      name: beat.name,
      start: Math.min(...ids.map(i => timeline[i].start)),
      end: Math.max(...ids.map(i => timeline[i].end)),
      narration: beat.shots
        .flatMap(id => SHOTS.find(s => s.id === id).sentences.map(si => SENTENCES[si]))
        .join(' '),
    };
  });
  fs.writeFileSync(path.join(OUT, `beats.${tag}.json`), JSON.stringify(beats, null, 2));
  const shotPlan = SHOTS.map((shot, i) => ({
    id: shot.id, start: timeline[i].start, end: timeline[i].end,
    narration: shot.sentences.map(s => SENTENCES[s]).join(' '),
    camera: shot.camera, poses: shot.cast.map(c => c.pose),
    FIRST_FRAME: shot.first, LAST_FRAME: shot.last, honesty: shot.honesty,
  }));
  fs.writeFileSync(path.join(OUT, `shot-plan.${tag}.json`), JSON.stringify({
    project: PROJECT, voice: path.basename(voice), voiceTimingSource: timing.source,
    soundDesign: 'voice alone (none added)', note: 'The plan, not a fact: see per-shot honesty.',
    shots: shotPlan,
  }, null, 2));
  fs.writeFileSync(path.join(workDir, 'render-config.json'), JSON.stringify({
    fps: 12, width: cfg.width, height: cfg.height, samples: cfg.samples,
  }, null, 2));
  console.log('[stage 3] beat table + shot plan written');
  }

  // Resume at the first missing frame rather than redoing completed work.
  let startFrame = 0;
  while (fs.existsSync(path.join(framesDir, `f${String(startFrame).padStart(5, '0')}.png`))) startFrame++;
  console.log(`[stage 4] scenes built (${cfg.scaleNote}, ${cfg.samples} samples)${startFrame ? `, resuming at frame ${startFrame}` : ''}`);
  const frames = await renderUSS(blender, buildUSS(timeline, cfg), {
    outDir: framesDir,
    samples: cfg.samples,
    startFrame,
    onLog: line => process.stdout.write(line.includes('Fra:') ? '' : line),
  });
  console.log(`[render] ${frames.frames.length} frames in ${frames.outDir}`);

  console.log('[stage 5] export (voice alone)');
  const mp4 = path.join(OUT, `${PROJECT}.${tag}.mp4`);
  await runProgram('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-framerate', '12', '-i', path.join(frames.outDir, 'f%05d.png'),
    '-i', voice,
    '-vf', 'scale=1280:720:flags=lanczos',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-shortest',
    '-movflags', '+faststart',
    mp4,
  ], line => process.stdout.write(line));
  console.log(`[done] ${mp4}`);
}

main().catch(err => { console.error(err); process.exit(1); });
