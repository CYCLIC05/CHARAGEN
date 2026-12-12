import {useEffect,useState} from 'react';
import type {DesktopApi} from './types';

export default function SettingsPanel({desktop,claude,codex,opencode,onProvider}:{desktop:DesktopApi|undefined;claude:boolean|null;codex:boolean|null;opencode:boolean|null;onProvider?:(provider:string)=>void}){
  const [values,setValues]=useState<Record<string,string|boolean>>({}),[message,setMessage]=useState(''),[channels,setChannels]=useState<{id:string;title:string}[]>([]),[codexReady,setCodexReady]=useState(false),[opencodeReady,setOpencodeReady]=useState(false),[blenderReady,setBlenderReady]=useState(false),[tab,setTab]=useState<'All'|'AI Brain'|'Media & Flow'|'YouTube'>('All');
  useEffect(()=>{desktop?.getSettings().then(setValues).catch(e=>setMessage(e.message));desktop?.getStatus().then(status=>{setCodexReady(status.codex);setOpencodeReady(status.opencode);setBlenderReady(!!status.blender);});},[desktop]);
  const connect=async()=>{if(!desktop)return;try{const list=await desktop.connectYouTube();setChannels(list);setValues(await desktop.getSettings());setMessage(`Connected ${list.map(c=>c.title).join(', ')||'YouTube'}.`);}catch(e){setMessage((e as Error).message);}};
  const selectAI=async(provider:'claude'|'codex'|'opencode')=>{if(!desktop)return;try{setValues(await desktop.setSetting('ai_provider',provider));onProvider?.(provider);const label=provider==='codex'?'Codex':provider==='claude'?'Claude Code':'OpenCode';setMessage(`${label} selected for script, build, review, fixes and packaging.`);}catch(e){setMessage((e as Error).message);}};
  const openFlow=async()=>{try{await desktop?.openGoogleFlow?.();setMessage('Google Flow opened. Generate and download your environment PNGs, then import them from the 3D build panel.');}catch(e){setMessage((e as Error).message);}};
  const showGroup=(group:'AI Brain'|'Media & Flow'|'YouTube')=>tab==='All'||tab===group;
  return <>
    <header className="page-header">
      <div><p className="eyebrow">SYSTEM / SETUP</p><h1>Settings</h1><p>Connect your AI tools, local renderer, and production workspace.</p></div>
      <div className="segmented">{(['All','AI Brain','Media & Flow','YouTube'] as const).map(t=><button key={t} className={tab===t?'selected':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    </header>
    <div className="settings-grid">
      {showGroup('AI Brain')&&<>
        <div className="settings-card"><h3>AI brain</h3><p>Choose the signed-in CLI that writes scripts and scenes. Applies to new jobs.</p><select className="select" value={String(values.ai_provider||'codex')} onChange={e=>selectAI(e.target.value as 'claude'|'codex'|'opencode')} disabled={!desktop}><option value="claude">Claude Code subscription</option><option value="codex">OpenAI / Codex subscription</option><option value="opencode">OpenCode CLI</option></select><small>Runs locally through the installed CLI. No API key is entered here.</small></div>
        <div className="settings-card"><h3>Claude Code CLI</h3><p>Script writing, scene building, review and packaging.</p><span className={claude?'connection connected':'connection'}><span/>{claude?'Connected':'Not found on PATH'}</span><small>Sign in with your Claude Code subscription.</small></div>
        <div className="settings-card"><h3>OpenAI Codex CLI</h3><p>Uses your signed-in Codex CLI for the same AI stages.</p><span className={codexReady?'connection connected':'connection'}><span/>{codexReady?'Installed':'Not found on PATH'}</span><small>Run <code>codex login</code> in a terminal to connect an eligible ChatGPT account.</small></div>
        <div className="settings-card"><h3>OpenCode CLI</h3><p>Uses your signed-in OpenCode CLI for the same AI stages.</p><span className={opencodeReady?'connection connected':'connection'}><span/>{opencodeReady?'Installed':'Not found on PATH'}</span><small>Run <code>opencode login</code> in a terminal to connect your account.</small></div>
      </>}
      {showGroup('Media & Flow')&&<>
        <div className="settings-card flow-settings-card"><h3>Google Flow</h3><p>Use Flow to create scene images for your film. Orbital Desk opens Flow and imports downloaded PNGs into a 3D project.</p><button className="primary light" disabled={!desktop||!desktop.openGoogleFlow} onClick={openFlow}>Open Google Flow</button><small>Flow generates scene artwork. The local engine assembles, animates and exports your shots.</small></div>
        <div className="settings-card"><h3>Blender 3D Renderer</h3><p>Used for 3D Documentary plates and Blender-backed renders.</p><span className={blenderReady?'connection connected':'connection'}><span/>{blenderReady?'Detected':'Not detected'}</span><small>Install Blender if you want detailed local EEVEE rendering alongside Three.js.</small></div>
      </>}
      {showGroup('YouTube')&&<div className="settings-card"><h3>YouTube account</h3><p>Sign in through your browser to connect your YouTube channel.</p><button className="primary light" disabled={!desktop} onClick={connect}>{values.youtube_connected?'Reconnect YouTube':'Connect YouTube'}</button>{channels.map(c=><small key={c.id}>{c.title}</small>)}</div>}
    </div>
    {message&&<div className="setup-note">{message}</div>}
    {!desktop&&<div className="setup-note">Open the Electron desktop app to configure local tools and providers.</div>}
  </>;
}
