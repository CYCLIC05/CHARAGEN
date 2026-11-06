const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

function runProgram(program, args, onLog=()=>{}, signal) {
  return new Promise((resolve,reject)=>{
    const child=spawn(program,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],signal});
    let stderr='',processError;
    child.stdout.on('data',chunk=>onLog(chunk.toString()));
    child.stderr.on('data',chunk=>{const value=chunk.toString();stderr+=value;onLog(value);});
    child.on('error',error=>{processError=error;});
    // Wait for closed file handles before callers clean up a cancelled conversion.
    child.on('close',code=>processError?reject(processError):code===0?resolve():reject(new Error(`${path.basename(program)} failed (${code}): ${stderr.slice(-1200)}`)));
  });
}
async function probeDuration(file, ffprobe='ffprobe', signal) {
  return new Promise((resolve,reject)=>{
    const child=spawn(ffprobe,['-v','error','-show_entries','format=duration','-of','json',file],{windowsHide:true,signal});
    let out='';child.stdout.on('data',chunk=>out+=chunk.toString());child.on('error',reject);
    child.on('close',code=>{if(code!==0)return reject(new Error('ffprobe could not read the audio file.'));const seconds=Number(JSON.parse(out).format?.duration);seconds>0?resolve(seconds):reject(new Error('Audio duration is invalid.'));});
  });
}
async function cleanAudio(source, dir, onLog=()=>{}, ffmpeg='ffmpeg', ffprobe='ffprobe', signal, options={}) {
  if(!source||!fs.existsSync(source))throw new Error('Add an audio file first.');
  const clean=path.join(dir,'voice-clean.wav'),temporary=path.join(dir,'voice-clean-pending.wav');
  try{
    await runProgram(ffmpeg,['-hide_banner','-loglevel','error','-y','-i',source,'-vn','-af',(options.tightenPauses?'silenceremove=stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB:stop_silence=0.35,':'')+'highpass=f=70,lowpass=f=15000,loudnorm=I=-16:TP=-1.5:LRA=11','-ar','48000','-ac','1','-c:a','pcm_s16le',temporary],onLog,signal);
    const duration=await probeDuration(temporary,ffprobe,signal);
    fs.renameSync(temporary,clean);
    return {clean,duration};
  }finally{fs.rmSync(temporary,{force:true});}
}
function wordsFromWhisper(result) {
  const words=[];
  for(const segment of result.transcription||[]){
    for(const token of segment.tokens||[]){
      const raw=String(token.text||'');
      if(!raw.trim()||/^\[[_A-Z0-9]+\]$/.test(raw.trim()))continue;
      const from=Number(token.offsets?.from),to=Number(token.offsets?.to);
      if(!Number.isFinite(from)||!Number.isFinite(to)||to<from)continue;
      const text=raw.trim();
      const isPunctuation=/^[,.;:!?…]+$/.test(text);
      if(isPunctuation&&words.length){words[words.length-1].text+=text;words[words.length-1].end=Math.max(words[words.length-1].end,to/1000);continue;}
      if(!/^\s/.test(raw)&&words.length&&from/1000-words[words.length-1].end<.08){words[words.length-1].text+=text;words[words.length-1].end=to/1000;continue;}
      words.push({text,start:from/1000,end:to/1000});
    }
  }
  return words;
}
// Whisper sometimes splits one spoken word into two tokens ("sprint" + "ed"). When the script is known, glue
// neighbouring pieces back together if they only make a real script word together.
function rejoinToScript(words, script) {
  const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9']/g, '');
  const known = new Set(String(script || '').split(/\s+/).map(norm).filter(Boolean));
  if (!known.size) return words;
  const out = [];
  for (let i = 0; i < words.length; i++) {
    let merged = null;
    // Merge when this token is not a script word, or when the next token is a short fragment that is not a word
    // itself ("yawn" + "s" -> "yawns").
    const nextFragment = i + 1 < words.length && !known.has(norm(words[i + 1].text)) && norm(words[i + 1].text).length <= 3;
    if (!known.has(norm(words[i].text)) || nextFragment) {
      for (let k = 2; k <= 3 && i + k <= words.length && !merged; k++) {
        const part = words.slice(i, i + k);
        if (known.has(part.map(w => norm(w.text)).join(''))) merged = { text: part.map(w => w.text.replace(/[,.;:!?…]+$/, '')).join('') + (part[k - 1].text.match(/[,.;:!?…]+$/)?.[0] || ''), start: part[0].start, end: part[k - 1].end, k };
      }
    }
    if (merged) { out.push({ text: merged.text, start: merged.start, end: merged.end }); i += merged.k - 1; } else out.push(words[i]);
  }
  return out;
}
// Captions should read exactly like the script, even when Whisper mishears a word ("Heak" for "Hic", "Osborn" for
// "Osborne", "16" for "sixteen"). Align Whisper's words to the script's words (edit distance over the two word lists)
// and, where a word was substituted, keep Whisper's timing but take the script's spelling. Inserted or missing words
// are left alone, so timing is never invented.
function snapToScript(words, script) {
  const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9']/g, '');
  const target = String(script || '').split(/\s+/).filter(t => norm(t));
  if (!target.length || !words.length || target.length > 6000 || words.length > 6000) return words;
  const n = words.length, m = target.length, a = words.map(w => norm(w.text)), b = target.map(norm);
  // Swap cost: 0 for the same word, under 1 for a likely mishearing (same start or end, or digits for a number word),
  // and more than a gap (2.2) for unrelated words, so a missed word is never replaced by its neighbour.
  const near = (x, y) => { if (x === y) return 0; if (/^[0-9]+$/.test(x) !== /^[0-9]+$/.test(y)) return 0.9; if (x[0] === y[0] || x.slice(-2) === y.slice(-2) || y.endsWith(x) || x.endsWith(y) || (x.length >= 4 && y.includes(x.slice(0, 4))) || (y.length >= 4 && x.includes(y.slice(0, 4)))) return 0.8; return 2.2; };
  const W = m + 1, cost = new Float32Array((n + 1) * W);
  for (let i = 0; i <= n; i++) cost[i * W] = i;
  for (let j = 0; j <= m; j++) cost[j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cost[i * W + j] = Math.min(cost[(i - 1) * W + j] + 1, cost[i * W + j - 1] + 1, cost[(i - 1) * W + j - 1] + near(a[i - 1], b[j - 1]));
  const out = words.map(w => ({ ...w })), extra = new Array(n).fill(false), fixed = new Array(n).fill(false);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    const here = cost[i * W + j], diag = cost[(i - 1) * W + j - 1] + near(a[i - 1], b[j - 1]);
    if (Math.abs(here - diag) < 1e-6) { if (a[i - 1] !== b[j - 1]) { out[i - 1].text = target[j - 1]; fixed[i - 1] = true; } i--; j--; }
    else if (Math.abs(here - (cost[(i - 1) * W + j] + 1)) < 1e-6) { extra[i - 1] = true; i--; }
    else j--;
  }
  // Leftover pieces of a misheard word ("Cash As" + "ha" for "Kashasha") are extra Whisper words right before a
  // corrected word: fold them into it, so the caption shows the word once, starting when it was first heard.
  const merged = [];
  for (let k = 0; k < out.length; k++) {
    if (extra[k] && !/[.!?,;:]$/.test(words[k].text)) { let e = k; while (e < out.length && extra[e]) e++; if (e < out.length && fixed[e] && e - k <= 3) { out[e].start = out[k].start; k = e - 1; continue; } }
    // A short leftover piece right after a word ("hic" + "cup" + "'d") belongs to that word: extend it instead.
    if (extra[k] && merged.length && norm(words[k].text).length <= 3) { merged[merged.length - 1].end = out[k].end; continue; }
    merged.push(out[k]);
  }
  return merged;
}
async function alignAudio(wav, dir, bin, model, onLog=()=>{}, signal, script='') {
  if(!bin||!model)throw new Error('Word timing is optional and needs a whisper.cpp executable and model in Settings. Audio cleanup does not need Whisper. You can build scenes and export without word-timed captions.');
  if(!fs.existsSync(bin)||!fs.existsSync(model))throw new Error('The whisper.cpp executable or model file was not found.');
  const prefix=path.join(dir,'whisper-result');
  const whisper=path.join(dir,'voice-whisper.wav');
  await runProgram('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',wav,'-ar','16000','-ac','1','-c:a','pcm_s16le',whisper],onLog,signal);
  await runProgram(bin,['-m',model,'-f',whisper,'-ojf','-of',prefix,'-l','auto','-np'],onLog,signal);
  const data=JSON.parse(fs.readFileSync(prefix+'.json','utf8'));
  const raw=wordsFromWhisper(data),words=snapToScript(rejoinToScript(raw,script),script);
  if(words.length<raw.length)onLog(`Rejoined ${raw.length-words.length} split words against the script.
`);
  if(!words.length)throw new Error('Whisper returned no timed words.');
  const timing={source:'whisper.cpp',language:data.result?.language||'auto',words,duration:await probeDuration(wav,'ffprobe',signal)};
  fs.writeFileSync(path.join(dir,'timing.json'),JSON.stringify(timing,null,2));
  return timing;
}
function narrationOnly(markdown) {
  // Only the spoken words: drop sources, fact-check and research sections, and bracketed notes to the editor.
  return String(markdown||'').split(/^#{1,3}\s*(?:SOURCES|Fact[- ]?check|Notes|Research|References)\b/im)[0].replace(/\*?\[[^\]]*\b(?:made up|illustration|legend|uncertain|note|verify|source|fact)[^\]]*\]\*?/gi,'').replace(/^#{1,6}\s+.+$/gm,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[*_`>#]/g,'').replace(/\n{3,}/g,'\n\n').trim();
}
function textChunks(text,max=3500) {
  const paragraphs=text.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);const chunks=[];let current='';
  for(const paragraph of paragraphs){
    for(const sentence of paragraph.match(/[^.!?]+[.!?]?/g)||[paragraph]){
      const piece=sentence.trim();if(!piece)continue;
      if(current&&current.length+piece.length+1>max){chunks.push(current);current='';}
      if(piece.length>max){if(current){chunks.push(current);current='';}for(let i=0;i<piece.length;i+=max)chunks.push(piece.slice(i,i+max));}
      else current+=(current?' ':'')+piece;
    }
  }
  if(current)chunks.push(current);return chunks;
}
async function concatAudio(files,out,ffmpeg='ffmpeg',signal) {
  if(!files.length)throw new Error('No audio files to join.');
  const args=['-hide_banner','-loglevel','error','-y'];
  for(const file of files)args.push('-i',file);
  args.push('-filter_complex',`${files.map((_,i)=>`[${i}:a]`).join('')}concat=n=${files.length}:v=0:a=1[a]`,'-map','[a]','-ar','48000','-ac','1','-c:a','pcm_s16le',out);
  await runProgram(ffmpeg,args,()=>{},signal);
  return out;
}
module.exports={runProgram,probeDuration,cleanAudio,alignAudio,wordsFromWhisper,rejoinToScript,snapToScript,narrationOnly,textChunks,concatAudio};
