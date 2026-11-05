// Export extras from the reference workflow: captions as .srt, separate audio tracks, a 4K upscale,
// one clip per shot with an .edl timeline, and YouTube chapter text. All local, no AI.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], { windowsHide: true });
    let errors = '';
    child.stderr.on('data', chunk => { errors = (errors + chunk.toString()).slice(-2000); });
    child.once('error', reject);
    child.once('close', code => (code === 0 ? resolve() : reject(new Error(errors || `ffmpeg exited ${code}`))));
  });
}

const safeFileName = value => String(value || 'video').trim().replace(/\.mp4$/i, '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'video';

const stamp = (seconds, comma = true) => {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, f = ms % 1000;
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}${comma ? ',' : '.'}${pad(f, 3)}`;
};

// Captions: the scene's own 1-3 word groups when present, otherwise groups made from the timed words.
function captionGroups(scene, words = []) {
  if (Array.isArray(scene?.captions) && scene.captions.length) return scene.captions;
  const out = [];
  for (let i = 0; i < words.length; i += 3) {
    const group = words.slice(i, i + 3);
    out.push({ text: group.map(w => w.text).join(' '), start: group[0].start, end: group[group.length - 1].end });
  }
  return out;
}
function srtText(groups) {
  return groups.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(Math.max(c.end, c.start + 0.2))}\n${String(c.text).trim()}\n`).join('\n');
}

// YouTube chapters: the first starts at 0:00 and each lasts at least 10 seconds, so short shots are merged.
function chapterText(scene) {
  const fmt = s => { const t = Math.floor(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const chapters = [];
  let at = 0;
  for (const shot of scene?.shots || []) {
    const title = String(shot.title || shot.id || 'Scene').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!chapters.length || at - chapters[chapters.length - 1].at >= 10) chapters.push({ at, title });
    at += Number(shot.duration) || 0;
  }
  if (chapters.length > 1 && at - chapters[chapters.length - 1].at < 10) chapters.pop();
  return chapters.length >= 3 ? chapters.map(c => `${fmt(c.at)} ${c.title}`).join('\n') : '';
}

// CMX 3600 edit list that lines the shot clips up on a 30 fps timeline.
function edlText(title, clips, fps = 30) {
  const tc = s => { const f = Math.round(s * fps); const pad = n => String(n).padStart(2, '0'); return `${pad(Math.floor(f / (3600 * fps)))}:${pad(Math.floor(f / (60 * fps)) % 60)}:${pad(Math.floor(f / fps) % 60)}:${pad(f % fps)}`; };
  const lines = [`TITLE: ${title}`, 'FCM: NON-DROP FRAME', ''];
  let rec = 0;
  clips.forEach((clip, i) => {
    lines.push(`${String(i + 1).padStart(3, '0')}  AX       V     C        ${tc(0)} ${tc(clip.duration)} ${tc(rec)} ${tc(rec + clip.duration)}`);
    lines.push(`* FROM CLIP NAME: ${path.basename(clip.file)}`, '');
    rec += clip.duration;
  });
  return lines.join('\n');
}

async function exportExtras({ video, outDir, name, scene, words, voice, music, sfx, options = {}, log = () => {} }) {
  const results = {};
  const duration = (scene?.shots || []).reduce((t, s) => t + (Number(s.duration) || 0), 0);
  if (options.srt) {
    const groups = captionGroups(scene, words);
    if (groups.length) { results.srt = path.join(outDir, `${name}.srt`); fs.writeFileSync(results.srt, srtText(groups)); log(`Captions saved: ${path.basename(results.srt)}\n`); }
    else log('Captions skipped: the voiceover has no timed words.\n');
  }
  if (options.stems) {
    results.stems = [];
    for (const [label, file] of [['voice', voice], ['music', music], ['effects', sfx]]) {
      if (!file || !fs.existsSync(file)) continue;
      const target = path.join(outDir, `${name}-${label}.wav`);
      await run(['-i', file, '-af', `apad,atrim=duration=${duration.toFixed(3)}`, '-ar', '48000', '-ac', '2', target]);
      results.stems.push(target);
    }
    log(`Audio tracks saved: ${results.stems.map(f => path.basename(f)).join(', ') || 'none found'}\n`);
  }
  if (options.uhd) {
    results.uhd = path.join(outDir, `${name}-4k.mp4`);
    log('Making the 4K version\n');
    await run(['-i', video, '-vf', 'scale=2160:3840:flags=lanczos', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', results.uhd]);
  }
  if (options.clips) {
    const folder = path.join(outDir, `${name}-clips`);
    fs.mkdirSync(folder, { recursive: true });
    const clips = [];
    let at = 0;
    for (const [i, shot] of (scene?.shots || []).entries()) {
      const d = Number(shot.duration) || 0;
      if (d <= 0) continue;
      const file = path.join(folder, `${String(i + 1).padStart(2, '0')}-${safeFileName(shot.title || shot.id)}.mp4`);
      await run(['-ss', at.toFixed(3), '-i', video, '-t', d.toFixed(3), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', file]);
      clips.push({ file, duration: d });
      at += d;
    }
    results.edl = path.join(folder, `${name}.edl`);
    fs.writeFileSync(results.edl, edlText(name, clips));
    results.clips = clips.map(c => c.file);
    log(`${clips.length} shot clips and an .edl timeline saved in ${path.basename(folder)}\n`);
  }
  return results;
}

module.exports = { safeFileName, captionGroups, srtText, chapterText, edlText, exportExtras, stamp };
