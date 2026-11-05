import {useEffect,useState} from 'react';
import type {DesktopApi} from './types';

const fields:[string,string,string,boolean][]=[
  ['elevenlabs_key','ElevenLabs API key','Paste the key that starts with sk_. It is stored encrypted on this computer.',true],
  ['elevenlabs_voice','ElevenLabs voice ID','Default voice: copy its ID from the ElevenLabs website (Voices, then the voice, then ID).',false],
  ['fish_key','Fish Audio API key','Used for generated narration',true],
  ['fish_voice','Fish reference ID','Optional default voice',false],
  ['gemini_key','Google AI Studio API key','Used for Gemini text-to-speech',true],
  ['gemini_voice','Gemini voice','Default: Kore',false],
  ['fal_key','fal API key','Used for thumbnail generation',true],
  ['youtube_client','YouTube OAuth client ID','Desktop OAuth client',false],
  ['youtube_secret','YouTube OAuth client secret','Only if your client has one',true],
  ['whisper_bin','Word timing program','Bundled with the app (whisper-cli.exe). Change only if you use your own copy.',false],
  ['whisper_model','Word timing model','Bundled with the app (a .bin model). Change only if you use your own.',false]
];
export default function SettingsPanel({desktop,claude,codex,opencode,onProvider}:{desktop:DesktopApi|undefined;claude:boolean|null;codex:boolean|null;opencode:boolean|null;onProvider?:(provider:string)=>void}){
  const [values,setValues]=useState<Record<string,string|boolean>>({}),[draft,setDraft]=useState<Record<string,string>>({}),[message,setMessage]=useState(''),[channels,setChannels]=useState<{id:string;title:string}[]>([]),[codexReady,setCodexReady]=useState(false),[opencodeReady,setOpencodeReady]=useState(false);
  useEffect(()=>{desktop?.getSettings().then(setValues).catch(e=>setMessage(e.message));desktop?.getStatus().then(status=>{setCodexReady(status.codex);setOpencodeReady(status.opencode);});},[desktop]);
  const save=async(key:string)=>{if(!desktop)return;try{setValues(await desktop.setSetting(key,draft[key]||''));setDraft(v=>({...v,[key]:''}));setMessage(`${key.replaceAll('_',' ')} saved.`);}catch(e){setMessage((e as Error).message);}};
  const connect=async()=>{if(!desktop)return;try{const list=await desktop.connectYouTube();setChannels(list);setValues(await desktop.getSettings());setMessage(`Connected ${list.map(c=>c.title).join(', ')||'YouTube'}.`);}catch(e){setMessage((e as Error).message);}};
  const selectAI=async(provider:'claude'|'codex'|'opencode')=>{if(!desktop)return;try{setValues(await desktop.setSetting('ai_provider',provider));onProvider?.(provider);const label=provider==='codex'?'Codex':provider==='claude'?'Claude Code':'OpenCode';setMessage(`${label} selected for script, build, review, fixes and packaging.`);}catch(e){setMessage((e as Error).message);}};
  return <><header className="page-header"><div><p className="eyebrow">SYSTEM / SETUP</p><h1>Settings</h1><p>Connect local tools and optional providers.</p></div></header><div className="settings-grid">
    <div className="settings-card"><h3>AI brain</h3><p>Choose the signed-in CLI that writes scripts and scenes. This setting applies to new jobs.</p><select className="select" value={String(values.ai_provider||'codex')} onChange={e=>selectAI(e.target.value as 'claude'|'codex'|'opencode')} disabled={!desktop}><option value="claude">Claude Code subscription</option><option value="codex">OpenAI / Codex subscription</option><option value="opencode">OpenCode CLI</option></select><small>Run locally through the installed CLI. No API key is entered here.</small></div>
    <div className="settings-card"><h3>Claude Code CLI</h3><p>Script writing, scene building, review and packaging.</p><span className={claude?'connection connected':'connection'}><span/>{claude?'Connected':'Not found on PATH'}</span><small>Sign in with your Claude Code subscription.</small></div>
    <div className="settings-card"><h3>OpenAI Codex CLI</h3><p>Uses your signed-in Codex CLI for the same AI stages.</p><span className={codexReady?'connection connected':'connection'}><span/>{codexReady?'Installed':'Not found on PATH'}</span><small>Run <code>codex login</code> in a terminal to connect an eligible ChatGPT account.</small></div>
    <div className="settings-card"><h3>OpenCode CLI</h3><p>Uses your signed-in OpenCode CLI for the same AI stages.</p><span className={opencodeReady?'connection connected':'connection'}><span/>{opencodeReady?'Installed':'Not found on PATH'}</span><small>Run <code>opencode login</code> in a terminal to connect your account.</small></div>
    {fields.map(([key,label,description,secret])=><div className="settings-card" key={key}><h3>{label}</h3><p>{description}</p><div className="settings-input-row"><input className="input" type={secret?'password':'text'} placeholder={secret&&values[key]?'Saved. Enter a new value to replace it':secret?'Paste here':'Enter a value'} value={draft[key]||''} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))} onKeyDown={e=>{if(e.key==='Enter'&&draft[key])save(key);}}/><button className="soft-button" disabled={!desktop||!draft[key]} onClick={()=>save(key)}>Save</button></div>{values[key]&&<small>{secret?'Credential saved':`Current: ${values[key]}`}</small>}</div>)}
    <div className="settings-card"><h3>YouTube account</h3><p>Sign in through your browser after saving the desktop OAuth client ID.</p><button className="primary light" disabled={!desktop||!values.youtube_client} onClick={connect}>{values.youtube_connected?'Reconnect YouTube':'Connect YouTube'}</button>{channels.map(c=><small key={c.id}>{c.title}</small>)}</div>
  </div>{message&&<div className="setup-note">{message}</div>}{!desktop&&<div className="setup-note">Open the Electron desktop app to configure local tools and providers.</div>}</>;
}
