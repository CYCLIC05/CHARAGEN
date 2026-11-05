const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {probeDuration,concatAudio,narrationOnly,textChunks}=require('./media.cjs');

async function checkedFetch(url,options={}) {
  const response=await fetch(url,{...options,signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(options.timeout||120000)]):AbortSignal.timeout(options.timeout||120000)});
  if(!response.ok)throw new Error(`${new URL(url).hostname} returned ${response.status}: ${(await response.text()).slice(0,400)}`);
  return response;
}
function wordsFromCharacters(alignment,offset=0) {
  const chars=alignment?.characters||[],starts=alignment?.character_start_times_seconds||[],ends=alignment?.character_end_times_seconds||[];
  const full=chars.join('');const words=[];const matcher=/\S+/g;let match;
  while((match=matcher.exec(full))){const first=match.index,last=first+match[0].length-1;const start=Number(starts[first]),end=Number(ends[last]);if(Number.isFinite(start)&&Number.isFinite(end))words.push({text:match[0],start:offset+start,end:offset+end});}
  return words;
}
async function elevenLabsSpeech(script,dir,key,voiceId,modelId='eleven_multilingual_v2',onLog=()=>{},signal,voiceSettings) {
  if(!key||!voiceId)throw new Error('Add an ElevenLabs API key and voice ID in Settings or Voiceover.');
  const chunks=textChunks(narrationOnly(script));if(!chunks.length)throw new Error('Write a script before generating voiceover.');
  const files=[],words=[];let offset=0;
  for(let i=0;i<chunks.length;i++){
    onLog(`Generating ElevenLabs part ${i+1}/${chunks.length}\n`);
    const response=await checkedFetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`,{method:'POST',signal,headers:{'xi-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({text:chunks[i],model_id:modelId,voice_settings:voiceSettings})});
    const result=await response.json();if(!result.audio_base64)throw new Error('ElevenLabs returned no audio.');
    const file=path.join(dir,`voice-part-${String(i+1).padStart(3,'0')}.mp3`);fs.writeFileSync(file,Buffer.from(result.audio_base64,'base64'));files.push(file);
    words.push(...wordsFromCharacters(result.normalized_alignment||result.alignment,offset));offset+=await probeDuration(file,'ffprobe',signal);
  }
  const voice=path.join(dir,'voice-generated.wav');await concatAudio(files,voice,'ffmpeg',signal);
  const timing={source:'elevenlabs',words,duration:await probeDuration(voice,'ffprobe',signal)};
  return {voice,timing};
}
async function fishSpeech(script,dir,key,referenceId,model='s2.1-pro',onLog=()=>{},signal) {
  if(!key)throw new Error('Add a Fish Audio API key in Settings.');
  const chunks=textChunks(narrationOnly(script),2500);if(!chunks.length)throw new Error('Write a script before generating voiceover.');
  const files=[];
  for(let i=0;i<chunks.length;i++){
    onLog(`Generating Fish Audio part ${i+1}/${chunks.length}\n`);
    const response=await checkedFetch('https://api.fish.audio/v1/tts',{method:'POST',signal,headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json',model},body:JSON.stringify({text:chunks[i],reference_id:referenceId||undefined,format:'mp3'})});
    const file=path.join(dir,`voice-part-${String(i+1).padStart(3,'0')}.mp3`);fs.writeFileSync(file,Buffer.from(await response.arrayBuffer()));files.push(file);
  }
  const voice=path.join(dir,'voice-generated.wav');await concatAudio(files,voice,'ffmpeg',signal);return {voice};
}
async function geminiSpeech(script,dir,key,voice='Kore',onLog=()=>{},signal){
  if(!key)throw new Error('Add a Gemini API key in Settings to use Google AI Studio TTS.');
  const chunks=textChunks(narrationOnly(script),2400);if(!chunks.length)throw new Error('Write a script before generating voiceover.');
  const files=[];
  for(let i=0;i<chunks.length;i++){
    onLog(`Generating Gemini voice part ${i+1}/${chunks.length}\n`);
    const body={model:'gemini-3.8-flash-tts',input:[{type:'user_input',content:[{type:'text',text:chunks[i]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}};
    const response=await checkedFetch('https://generativelanguage.googleapis.com/v1beta/interactions',{method:'POST',signal,headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();
    const data=result.output_audio?.data||result.steps?.filter(step=>step.type==='model_output').flatMap(step=>step.content||[]).filter(item=>item.type==='audio').at(-1)?.data;
    if(!data)throw new Error('Gemini TTS returned no audio.');
    const file=path.join(dir,`voice-part-${String(i+1).padStart(3,'0')}.wav`);fs.writeFileSync(file,Buffer.from(data,'base64'));files.push(file);
  }
  const voicePath=path.join(dir,'voice-generated.wav');await concatAudio(files,voicePath,'ffmpeg',signal);return {voice:voicePath};
}
async function localSpeech(script,dir,onLog=()=>{},signal){
  const text=narrationOnly(script);if(!text)throw new Error('Write a script before generating voiceover.');
  const output=path.join(dir,'voice-generated.wav');onLog('Generating speech with the operating system voice…\n');
  if(process.platform==='win32'){
    const ps=path.join(__dirname,'local-tts.ps1');
    await new Promise((resolve,reject)=>{const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',ps,output],{windowsHide:true,signal,stdio:['pipe','ignore','pipe']});let error='';child.stderr.on('data',b=>error+=b.toString());child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error(error.trim()||`Windows speech synthesis exited with code ${code}.`)));child.stdin.on('error',reject);child.stdin.end(text,'utf8');});
  }else if(process.platform==='darwin'){
    const aiff=path.join(dir,'voice-generated.aiff');
    await new Promise((resolve,reject)=>{const child=spawn('say',['-o',aiff,'--data-format=LEI16@48000',text],{signal,stdio:['ignore','ignore','pipe']});let error='';child.stderr.on('data',b=>error+=b.toString());child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error(error.trim()||`macOS speech synthesis exited with code ${code}.`)));});
    await require('./media.cjs').runProgram('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',aiff,'-ar','48000','-ac','1','-c:a','pcm_s16le',output],onLog,signal);
  }else throw new Error('Local TTS is supported on Windows and macOS.');
  if(!fs.existsSync(output)||fs.statSync(output).size<44)throw new Error('The operating system did not produce a valid WAV file.');
  return {voice:output};
}
async function falThumbnail(prompt,dir,key,onLog=()=>{}) {
  if(!key)throw new Error('Add a fal API key in Settings.');
  if(!String(prompt).trim())throw new Error('Write a thumbnail prompt first.');
  const headers={Authorization:`Key ${key}`,'Content-Type':'application/json'};
  const submit=await checkedFetch('https://queue.fal.run/fal-ai/flux/dev',{method:'POST',headers,body:JSON.stringify({prompt,num_images:1,image_size:'landscape_16_9',output_format:'png'})});
  const queued=await submit.json();if(!queued.status_url||!queued.response_url)throw new Error('fal did not return a queue URL.');
  for(let i=0;i<80;i++){
    await new Promise(resolve=>setTimeout(resolve,3000));
    const status=await (await checkedFetch(queued.status_url,{headers,timeout:30000})).json();
    onLog(`Thumbnail: ${status.status}\n`);
    if(status.status==='COMPLETED'){
      if(status.error)throw new Error(`fal generation failed: ${status.error}`);
      const result=await (await checkedFetch(queued.response_url,{headers})).json();
      const imageUrl=result.images?.[0]?.url;if(!imageUrl)throw new Error('fal returned no image.');
      const parsed=new URL(imageUrl);if(parsed.protocol!=='https:')throw new Error('The image URL must use HTTPS.');
      const image=await checkedFetch(imageUrl,{timeout:120000});const file=path.join(dir,'thumbnail.png');fs.writeFileSync(file,Buffer.from(await image.arrayBuffer()));return file;
    }
  }
  throw new Error('Thumbnail generation timed out.');
}
module.exports={checkedFetch,wordsFromCharacters,elevenLabsSpeech,fishSpeech,geminiSpeech,localSpeech,falThumbnail};
