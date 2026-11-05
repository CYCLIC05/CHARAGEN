// A quick check of every finished export, for every style: full length, has sound, and not a black picture.
const { execFileSync } = require('node:child_process');

function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file], { windowsHide: true }).toString();
  const data = JSON.parse(out);
  return { duration: Number(data.format?.duration) || 0, audio: (data.streams || []).some(s => s.codec_type === 'audio'), video: (data.streams || []).some(s => s.codec_type === 'video') };
}
function brightness(file, at) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=32:32', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { windowsHide: true, maxBuffer: 1 << 20 });
  if (!raw.length) return 0;
  let sum = 0; for (const v of raw) sum += v; return sum / raw.length;
}
function checkExport(file, expectedSeconds, expectAudio = true) {
  const issues = [];
  const info = probe(file);
  if (!info.video) issues.push('the file has no video stream');
  if (expectedSeconds && Math.abs(info.duration - expectedSeconds) > Math.max(0.5, expectedSeconds * 0.02)) issues.push(`length is ${info.duration.toFixed(1)} s, expected ${expectedSeconds.toFixed(1)} s`);
  if (expectAudio && !info.audio) issues.push('the file has no sound');
  const samples = [0.25, 0.5, 0.75].map(k => { try { return brightness(file, info.duration * k); } catch { return -1; } });
  if (samples.every(b => b >= 0 && b < 4)) issues.push('the picture is black');
  return { ...info, issues };
}
module.exports = { checkExport, probe };
