const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function harness({installed=true,provider='codex',reply='',code=0,stderr='',spawnError=false,hang=false}={}){
  const calls=[];
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.stdin=new PassThrough();
  child.kill=()=>{child.killed=true;};
  let input='';child.stdin.on('data',part=>input+=part);
  child.stdin.on('finish',()=>process.nextTick(()=>{
    if(spawnError){child.emit('error',new Error('Unable to launch'));return;}
    child.stdout.write(reply.slice(0,17));child.stdout.end(reply.slice(17));child.stderr.end(stderr);if(!hang)child.emit('close',code);
  }));
  const module={exports:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'ai.cjs'),'utf8'),{
    module,__dirname,setTimeout,clearTimeout,process:{platform:'win32',arch:'x64',env:{APPDATA:'C:\\User Space\\AppData',LOCALAPPDATA:'C:\\Local'}},
    require(name){if(name==='node:fs')return {existsSync:file=>installed&&provider==='codex'&&file.endsWith('codex.exe')};if(name==='node:child_process')return {spawn:(...args)=>{calls.push(args);return child;},spawnSync:(_command,args)=>installed&&args?.[0]===provider?{status:0,stdout:`C:\\Tools\\${provider}.exe`}:{status:1}};return require(name);}
  });
  return {api:module.exports,calls,child,input:()=>input};
}
const message=text=>JSON.stringify({type:'item.completed',item:{type:'agent_message',text}});
test('launches native Codex without a shell, pipes prompts, handles split and unterminated JSON',async()=>{
  const h=harness({reply:message('## Script\nA complete narration.')});
  assert.equal(await h.api.runCodex('Write a script.','C:\\Project Space'), '## Script\nA complete narration.');
  assert.equal(h.calls[0][2].shell,undefined);
  assert.equal(h.calls[0][2].cwd,'C:\\Project Space');
  assert.ok(h.calls[0][1].includes('C:\\Project Space'));
  assert.ok(h.calls[0][1].includes('--ignore-user-config'));
  assert.match(h.input(),/Write a script\./);
});
test('missing executable reports unavailable and rejects before spawning',async()=>{
  const h=harness({installed:false});assert.equal(h.api.commandExists('codex'),false);
  await assert.rejects(h.api.runCodex('Write','C:\\Project'),/CLI was not found/);assert.equal(h.calls.length,0);
});
test('does not confuse Codex installation with Claude availability',()=>{
  assert.equal(harness().api.commandExists('claude'),false);
});
test('propagates provider failures instead of returning an earlier message',async()=>{
  const h=harness({reply:message('Working…')+'\n'+JSON.stringify({type:'turn.failed',error:{message:'Please sign in'}})});
  await assert.rejects(h.api.runCodex('Write','C:\\Project'),/Please sign in/);
});
test('reports stderr on nonzero exit and empty successful response',async()=>{
  await assert.rejects(harness({code:1,stderr:'Authentication failed'}).api.runCodex('Write','C:\\Project'),/Authentication failed/);
  await assert.rejects(harness().api.runCodex('Write','C:\\Project'),/no final response/);
});
test('propagates spawn errors',async()=>{
  await assert.rejects(harness({spawnError:true}).api.runCodex('Write','C:\\Project'),/Unable to launch/);
});
test('completes on turn.completed even if process does not close',async()=>{
  const h=harness({reply:message('Final script')+'\n'+JSON.stringify({type:'turn.completed'})+'\n',hang:true});
  assert.equal(await h.api.runCodex('Write','C:\\Project'), 'Final script');
  assert.equal(h.child.killed,true);
});
test('stalled process times out and is terminated',async()=>{
  const h=harness({hang:true});
  await assert.rejects(h.api.runCodex('Write','C:\\Project',()=>{},{timeoutMs:15}),/limit for this step/);
  assert.equal(h.child.killed,true);
});
test('forwards research activity and connection errors',async()=>{
  const reply=[{type:'turn.started'},{type:'item.started',item:{type:'web_search',query:'primary sources'}},{type:'error',message:'Reconnecting'}].map(JSON.stringify).join('\n')+'\n'+message('Research done');
  const logs=[];
  await harness({reply}).api.runCodex('Write','C:\\Project',text=>logs.push(text));
  assert.match(logs.join(''),/Searching sources: primary sources/);
  assert.match(logs.join(''),/Reconnecting/);
});
test('provider model checks disable Claude tools and use OpenCode plan mode',async()=>{
  const marker='CREATORIZE_AI_TEST_OK';
  const claude=harness({provider:'claude',reply:marker});
  assert.equal(await claude.api.runAI('claude',marker,'C:\\Temp',()=>{},{timeoutMs:1000,disableTools:true,readOnly:true}),marker);
  assert.equal(claude.calls[0][1].at(-2),'--tools');
  assert.equal(claude.calls[0][1].at(-1),'');

  const openCode=harness({provider:'opencode',reply:JSON.stringify({type:'text',part:{text:marker}})+'\n'});
  assert.equal(await openCode.api.runAI('opencode',marker,'C:\\Temp',()=>{},{timeoutMs:1000,disableTools:true,readOnly:true}),marker);
  assert.equal(openCode.calls[0][1][3],'--agent');
  assert.equal(openCode.calls[0][1][4],'plan');
});

test('ORBITAL_AGENT_BRIDGE writes request and resolves when response file appears',async()=>{
  const os=require('node:os');
  const fs=require('node:fs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'orbital-bridge-'));
  process.env.ORBITAL_AGENT_BRIDGE=dir;
  try{
    const {runAI}=require('./ai.cjs');
    const pending=runAI('claude','hello world',dir,()=>{},{timeoutMs:5000});
    let meta=null;
    for(let i=0;i<20;i++){
      const metaPath=path.join(dir,'latest-request.json');
      if(fs.existsSync(metaPath)){meta=JSON.parse(fs.readFileSync(metaPath,'utf8'));break;}
      await new Promise(r=>setTimeout(r,50));
    }
    assert.ok(meta,'expected latest-request.json');
    assert.equal(fs.readFileSync(meta.reqFile,'utf8'),'hello world');
    fs.writeFileSync(meta.resFile,'bridge reply','utf8');
    const result=await pending;
    assert.equal(result,'bridge reply');
  }finally{
    delete process.env.ORBITAL_AGENT_BRIDGE;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
