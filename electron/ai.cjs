const {spawn,spawnSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');

function resolveCommand(name){
  const local=process.platform==='win32'?path.join(__dirname,'..','node_modules','.bin',`${name}.cmd`):null;
  const appData=process.platform==='win32'?process.env.APPDATA||'':null;
  const localPrograms=process.platform==='win32'?process.env.LOCALAPPDATA||'':null;
  const home=process.platform==='win32'?process.env.USERPROFILE||'':null;
  const candidates=process.platform==='win32'
    ?[name==='claude'&&home&&path.join(home,'.local','bin','claude.exe'),appData&&path.join(appData,'npm',`${name}.cmd`),appData&&path.join(appData,'npm',`${name}.exe`),name==='codex'&&localPrograms&&path.join(localPrograms,'Programs','OpenAI','Codex','bin','codex.exe'),local].filter(Boolean)
    :[];
  // Prefer the native executable: no shell quoting, including project paths with spaces.
  if(process.platform==='win32'&&name==='codex'){
    const triple=process.arch==='arm64'?'aarch64-pc-windows-msvc':'x86_64-pc-windows-msvc';
    for(const root of [path.join(__dirname,'..','node_modules'),path.join(appData,'npm','node_modules')]){
      const base=path.join(root,'@openai','codex');
      for(const vendor of [path.join(base,'node_modules','@openai',`codex-win32-${process.arch}`,'vendor'),path.join(root,'@openai',`codex-win32-${process.arch}`,'vendor'),path.join(base,'vendor')]){
        for(const folder of ['bin','codex']){
          const executable=path.join(vendor,triple,folder,'codex.exe');
          if(fs.existsSync(executable))return executable;
        }
      }
    }
  }
  if(process.platform==='win32'&&name==='opencode'){
    for(const root of [path.join(__dirname,'..','node_modules'),appData&&path.join(appData,'npm','node_modules')]){
      const executable=root&&path.join(root,'opencode-ai','bin','opencode.exe');
      if(executable&&fs.existsSync(executable))return executable;
    }
  }
  for(const file of candidates){if(fs.existsSync(file))return file;}
  const result=spawnSync(process.platform==='win32'?'where.exe':'which',[name],{encoding:'utf8',windowsHide:true});
  if(result.status===0){const first=String(result.stdout).split(/\r?\n/)[0].trim();if(first)return first;}
  return null;
}
function commandExists(name){return Boolean(resolveCommand(name));}
function launch(name,args,cwd){
  const command=resolveCommand(name);
  if(!command)throw new Error(`${name} CLI was not found. Install it and sign in, then try again.`);
  const options={cwd,windowsHide:true,env:{...process.env,NO_COLOR:'1'}};
  if(process.platform==='win32'&&/\.(cmd|bat)$/i.test(command)){
    // Batch shims require cmd.exe. Quote every argument; never put prompt text in the shell.
    const quote=value=>'"'+String(value).replace(/"/g,'""')+'"';
    return spawn(process.env.ComSpec||'cmd.exe',['/d','/s','/c',`"${[command,...args].map(quote).join(' ')}"`],{...options,windowsVerbatimArguments:true});
  }
  return spawn(command,args,options);
}
function codexMessage(line){
  let event;try{event=JSON.parse(line);}catch{return null;}
  return event.type==='item.completed'&&event.item?.type==='agent_message'&&typeof event.item.text==='string'?event.item.text:null;
}

function runClaude(prompt,cwd,onLog=()=>{},options={}){
  return new Promise((resolve,reject)=>{
    const args=['-p','Follow the complete task in the piped input. Return only the requested output.','--output-format','text'];
    if(options.disableTools)args.push('--tools','');
    const child=launch('claude',args,cwd);
    let output='',error='';
    let settled=false;
    const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(deadline);err?reject(err):resolve(result);};
    const deadline=setTimeout(()=>{
      finish(new Error('Claude Code exceeded the time limit for this step.'));
      child.kill();
    },options.timeoutMs??600000);
    child.stdout.on('data',chunk=>{const part=chunk.toString();output+=part;onLog(part);});
    child.stderr.on('data',chunk=>{const part=chunk.toString();error+=part;onLog(part);});
    child.once('error',err=>finish(err));
    child.stdin.on('error',err=>finish(err));
    child.once('close',code=>code===0?finish(null,output):finish(new Error(error.slice(-2000)||`Claude Code exited with code ${code}`)));
    child.stdin.end(prompt);
  });
}

function runCodex(prompt,cwd,onLog=()=>{},options={}){
  return new Promise((resolve,reject)=>{
    const args=['exec','--json','--color','never','--skip-git-repo-check','--ephemeral','--sandbox','read-only','--ignore-user-config','-C',cwd,'-'];
    const child=launch('codex',args,cwd);
    let pending='',lastMessage='',error='',failed=false;
    let settled=false;
    const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(deadline);err?reject(err):resolve(result);};
    const deadline=setTimeout(()=>{
      finish(new Error('Codex exceeded the 10-minute limit for this step. Any completed draft is saved. Try again, or shorten the topic or video length.'));
      child.kill();
    },options.timeoutMs??600000);
    const consume=line=>{
        if(settled)return;
        let event;try{event=JSON.parse(line);}catch{return;}
        const message=codexMessage(line);
        if(message!==null){lastMessage=message;onLog(lastMessage+'\n');}
        if(event.type==='turn.failed'){failed=true;error=event.error?.message||JSON.stringify(event.error||event);finish(new Error(error));child.kill();}
        else if(event.type==='error'){error=event.message||JSON.stringify(event);onLog(`Codex: ${error}\n`);}
        else if(event.type==='turn.started')onLog('Codex is processing this step.\n');
        else if(event.type==='item.started'&&event.item?.type==='web_search')onLog('Searching sources'+(event.item.query?`: ${event.item.query}`:'')+'\n');
        else if(event.type==='item.started'&&event.item?.type==='mcp_tool_call')onLog(`Using ${event.item.tool||'a research tool'}...\n`);
        else if(event.type==='turn.completed'){
          finish(lastMessage.trim()?null:new Error('Codex completed the step without returning text. Please retry.'),lastMessage);
          child.kill();
        }
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      pending+=chunk;
      const lines=pending.split(/\r?\n/);pending=lines.pop()||'';
      lines.forEach(consume);
    });
    child.stderr.on('data',chunk=>{const part=chunk.toString();error+=part;onLog(part);});
    child.once('error',err=>finish(err));
    child.stdin.on('error',err=>finish(err));
    child.once('close',code=>{if(pending.trim())consume(pending);code===0&&!failed&&lastMessage.trim()?finish(null,lastMessage):finish(new Error(error.slice(-2000)||`Codex exited with code ${code}; no final response was returned.`));});
    child.stdin.end(`Follow this task and return only the requested output. Do not modify files.\n\n${prompt}`);
  });
}

function openCodeText(line){
  let event;try{event=JSON.parse(line);}catch{return null;}
  return event&&event.type==='text'&&event.part&&typeof event.part.text==='string'?event.part.text:null;
}

function runOpenCode(prompt,cwd,onLog=()=>{},options={}){
  return new Promise((resolve,reject)=>{
    const args=['run','--format','json'];
    if(options.readOnly)args.push('--agent','plan');
    args.push('Follow this task and return only the requested output. Do not modify files.',prompt);
    const child=launch('opencode',args,cwd);
    // opencode waits for stdin EOF when its stdin is a pipe; close it so `run` starts immediately.
    child.stdin.end();
    let pending='',lastText='',error='',failed=false;
    let settled=false;
    const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(deadline);err?reject(err):resolve(result);};
    const deadline=setTimeout(()=>{
      finish(new Error('OpenCode exceeded the 15-minute limit for this step. Any completed draft is saved. Try again, or shorten the topic or video length.'));
      child.kill();
    },options.timeoutMs??900000);
    const consume=line=>{
      if(settled)return;
      const text=openCodeText(line);
      if(text!==null){lastText=text;onLog(text+'\n');}
      let event;try{event=JSON.parse(line);}catch{return;}
      if(event.type==='step_start')onLog('OpenCode is processing this step.\n');
      else if(event.type==='tool_start')onLog(`Using ${event.part?.tool||'a tool'}...\n`);
      else if(event.type==='tool'){
        const tool=event.part?.tool||event.part?.name;
        if(tool)onLog(`Ran ${tool}.\n`);
        const outputText=event.part&&typeof event.part.output==='string'?event.part.output:'';
        if(outputText)onLog(String(outputText).slice(0,400)+'\n');
      }
      else if(event.type==='error'||(event.type==='step_finish'&&event.part?.reason==='error')){
        failed=true;error=event.part?.text||event.error?.message||event.message||JSON.stringify(event);
        finish(new Error(error instanceof String||typeof error==='string'?error:JSON.stringify(error)));child.kill();
      }
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      pending+=chunk;
      const lines=pending.split(/\r?\n/);pending=lines.pop()||'';
      lines.forEach(consume);
    });
    child.stderr.on('data',chunk=>{const part=chunk.toString();error+=part;onLog(part);});
    child.once('error',err=>finish(err));
    child.stdin.on('error',err=>finish(err));
    child.once('close',code=>{if(pending.trim())consume(pending);code===0&&!failed&&lastText.trim()?finish(null,lastText):finish(new Error(error.slice(-2000)||`OpenCode exited with code ${code}; no final response was returned.`));});
  });
}

function runBridge(prompt,cwd,onLog=()=>{},options={}){
  const bridgeDir=process.env.ORBITAL_AGENT_BRIDGE;
  return new Promise((resolve,reject)=>{
    fs.mkdirSync(bridgeDir,{recursive:true});
    const id=`${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
    const reqFile=path.join(bridgeDir,`request-${id}.txt`);
    const resFile=path.join(bridgeDir,`response-${id}.txt`);
    const metaFile=path.join(bridgeDir,'latest-request.json');
    fs.writeFileSync(reqFile,prompt,'utf8');
    fs.writeFileSync(metaFile,JSON.stringify({id,cwd,reqFile,resFile,createdAt:new Date().toISOString()},null,2),'utf8');
    onLog(`Agent bridge waiting on ${id}...\n`);
    const timeoutMs=options.timeoutMs??600000;
    const deadline=Date.now()+timeoutMs;
    const timer=setInterval(()=>{
      if(fs.existsSync(resFile)){
        clearInterval(timer);
        const text=fs.readFileSync(resFile,'utf8');
        try{fs.unlinkSync(resFile);}catch{}
        onLog('Agent bridge response received.\n');
        resolve(text);
        return;
      }
      if(Date.now()>deadline){
        clearInterval(timer);
        reject(new Error('Agent bridge timed out waiting for response.'));
      }
    },400);
  });
}

function runAI(provider,prompt,cwd,onLog=()=>{},options={}){
  if(process.env.ORBITAL_AGENT_BRIDGE)return runBridge(prompt,cwd,onLog,options);
  if(provider==='codex')return runCodex(prompt,cwd,onLog,options);
  if(provider==='claude')return runClaude(prompt,cwd,onLog,options);
  if(provider==='opencode')return runOpenCode(prompt,cwd,onLog,options);
  throw new Error('Choose Claude Code, Codex or OpenCode in Settings.');
}
module.exports={commandExists,resolveCommand,codexMessage,openCodeText,runAI,runClaude,runCodex,runOpenCode};
