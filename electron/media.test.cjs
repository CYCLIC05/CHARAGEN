const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {runProgram,cleanAudio,alignAudio}=require('./media.cjs');
const ffmpeg=process.env.CREATORIZE_TEST_FFMPEG;
const ffprobe=process.env.CREATORIZE_TEST_FFPROBE;

test('Stop terminates an active audio subprocess',async()=>{
  const controller=new AbortController();
  const running=runProgram(process.execPath,['-e',"console.log('ready');setInterval(()=>{},1000)"],()=>controller.abort(),controller.signal);
  await assert.rejects(running,error=>error.name==='AbortError');
});

test('word timing explains that Whisper is optional without attempting conversion',async()=>{
  await assert.rejects(alignAudio('unused.wav','unused','',''),/cleanup does not need Whisper/);
});
test('imported audio can be cleaned with FFmpeg alone, preserving the source', {skip:!ffmpeg||!ffprobe},async()=>{
  const dir=fs.mkdtempSync(path.join(__dirname,'../.audio-test-'));
  const source=path.join(dir,'original.wav');
  try{
    await runProgram(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=1','-ar','44100','-ac','2',source]);
    const original=fs.readFileSync(source);
    const result=await cleanAudio(source,dir,()=>{},ffmpeg,ffprobe);
    assert.ok(result.duration>=.99&&result.duration<=1.01);
    assert.ok(fs.statSync(result.clean).size>90000);
    assert.deepEqual(fs.readFileSync(source),original);
    assert.equal(fs.existsSync(path.join(dir,'voice-whisper.wav')),false);
    assert.equal(fs.existsSync(path.join(dir,'voice-clean-pending.wav')),false);
    const clean=fs.readFileSync(result.clean);
    await assert.rejects(cleanAudio(source,dir,()=>{},'creatorize-missing-ffmpeg',ffprobe));
    assert.deepEqual(fs.readFileSync(result.clean),clean,'a failed retry must not replace the usable cleaned audio');
  }finally{
    for(const name of ['original.wav','voice-clean.wav','voice-clean-pending.wav'])fs.rmSync(path.join(dir,name),{force:true});
    fs.rmdirSync(dir);
  }
});

test('narration drops notes sections and bracketed editor notes', () => {
  const {narrationOnly}=require('./media.cjs');
  const text=narrationOnly('## Hook\nA calm sea could kill you.\n\nDiego waits. *[Diego is made up, for illustration.]*\n\n## Fact-check notes\n- not spoken');
  assert.equal(text.replace(/\s+/g,' ').trim(),'A calm sea could kill you. Diego waits.');
});

test('rejoinToScript glues Whisper word pieces back into script words', () => {
  const { rejoinToScript } = require('./media.cjs');
  const out = rejoinToScript([{ text: 'He', start: 0, end: 0.2 }, { text: 'sprint', start: 0.2, end: 0.5 }, { text: 'ed.', start: 0.5, end: 0.7 }, { text: 'a', start: 0.8, end: 0.85 }, { text: 'way', start: 0.9, end: 1 }], 'He sprinted. A way out');
  assert.deepEqual(out.map(w => w.text), ['He', 'sprinted.', 'a', 'way']);
  assert.equal(out[1].end, 0.7);
});

test('rejoinToScript merges a short fragment even when the first piece is also a word', () => {
  const { rejoinToScript } = require('./media.cjs');
  const out = rejoinToScript([{ text: 'two', start: 0, end: 0.2 }, { text: 'yawn', start: 0.2, end: 0.4 }, { text: 's,', start: 0.4, end: 0.5 }, { text: 'two', start: 0.6, end: 0.7 }], 'Every time you yawn. Two yawns, two naps.');
  assert.deepEqual(out.map(w => w.text), ['two', 'yawns,', 'two']);
});

test('snapToScript keeps timing but takes the script spelling for misheard words', () => {
  const { snapToScript } = require('./media.cjs');
  const heard = [{ text: 'Charles', start: 0, end: 0.3 }, { text: 'Osborn', start: 0.3, end: 0.7 }, { text: 'said', start: 0.8, end: 1 }, { text: 'Heak.', start: 1.1, end: 1.3 }, { text: 'for', start: 1.4, end: 1.5 }, { text: '68', start: 1.5, end: 1.8 }, { text: 'years.', start: 1.8, end: 2.1 }];
  const out = snapToScript(heard, 'Charles Osborne said, Hic. For sixty-eight years.');
  assert.deepEqual(out.map(w => w.text), ['Charles', 'Osborne', 'said', 'Hic.', 'for', 'sixty-eight', 'years.']);
  assert.equal(out[1].start, 0.3); assert.equal(out.length, heard.length);
});
