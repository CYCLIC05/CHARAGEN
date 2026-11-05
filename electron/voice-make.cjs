// Developer tool: makes a voiceover with the app's saved ElevenLabs key and voice, then cleans and times it locally.
// Usage: electron electron/voice-make.cjs <script.txt> <outDir>
const { app, safeStorage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
// Use the app's own data folder so the saved, encrypted key can be read exactly as the app reads it.
app.setPath('userData', path.join(process.env.APPDATA, 'creatorize-desktop'));
const { elevenLabsSpeech } = require('./providers.cjs');
const { cleanAudio, alignAudio } = require('./media.cjs');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const args = process.argv.slice(process.argv.findIndex(a => a.endsWith('voice-make.cjs')) + 1);
  const [scriptFile, outDir, voiceOverride] = args;
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(app.getPath('userData'), 'workspace', 'creatorize.sqlite'));
    const get = key => db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value || '';
    const key = safeStorage.decryptString(Buffer.from(get('elevenlabs_key'), 'base64'));
    const voice = voiceOverride || get('elevenlabs_voice');
    if (!key || !voice) throw new Error('No ElevenLabs key or voice saved in Settings.');
    fs.mkdirSync(outDir, { recursive: true });
    const script = fs.readFileSync(scriptFile, 'utf8').trim();
    const result = await elevenLabsSpeech(script, outDir, key, voice, 'eleven_multilingual_v2', m => process.stdout.write(m));
    console.log('VOICE', result.voice);
    const prepared = await cleanAudio(result.voice, outDir, m => process.stdout.write(m), 'ffmpeg', 'ffprobe', undefined, { tightenPauses: true });
    const tools = path.join(__dirname, '..', 'tools', 'whisper');
    const timing = await alignAudio(prepared.clean, outDir, path.join(tools, 'whisper-cli.exe'), path.join(tools, 'ggml-base.en.bin'), () => {});
    fs.writeFileSync(path.join(outDir, 'timing.json'), JSON.stringify(timing, null, 2));
    console.log('WORDS', timing.words.length, 'CLEAN', prepared.clean);
  } catch (error) { console.error('FAILED', error.stack || error.message); process.exitCode = 1; }
  finally { app.exit(process.exitCode || 0); }
});
