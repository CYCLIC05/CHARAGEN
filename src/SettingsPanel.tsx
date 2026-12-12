import {useEffect,useState} from 'react';
import type {DesktopApi} from './types';

export default function SettingsPanel({desktop,claude,codex,opencode,onProvider}:{desktop:DesktopApi|undefined;claude:boolean|null;codex:boolean|null;opencode:boolean|null;onProvider?:(provider:string)=>void}){
  const [values,setValues]=useState<Record<string,string|boolean>>({}),[message,setMessage]=useState(''),[channels,setChannels]=useState<{id:string;title:string}[]>([]),[status,setStatus]=useState<{ffmpeg?:boolean;whisper?:boolean;blender?:boolean;codex?:boolean;opencode?:boolean;workspace?:string}>({}),[tab,setTab]=useState<'All'|'AI Brain'|'Local Tools'|'Media & Flow'|'YouTube'>('All');
  useEffect(()=>{desktop?.getSettings().then(setValues).catch(e=>setMessage(e.message));desktop?.getStatus().then(s=>setStatus({ffmpeg:s.ffmpeg,whisper:s.whisper,blender:s.blender,codex:s.codex,opencode:s.opencode,workspace:s.workspace}));},[desktop]);
  const connect=async()=>{if(!desktop)return;try{const list=await desktop.connectYouTube();setChannels(list);setValues(await desktop.getSettings());setMessage(`Connected ${list.map(c=>c.title).join(', ')||'YouTube'}.`);}catch(e){setMessage((e as Error).message);}};
  const selectAI=async(provider:'claude'|'codex'|'opencode')=>{if(!desktop)return;try{setValues(await desktop.setSetting('ai_provider',provider));onProvider?.(provider);const label=provider==='codex'?'Codex':provider==='claude'?'Claude Code':'OpenCode';setMessage(`${label} selected for script, build, review, fixes and packaging.`);}catch(e){setMessage((e as Error).message);}};
  const openFlow=async()=>{try{await desktop?.openGoogleFlow?.();setMessage('Google Flow opened. Generate and download your environment PNGs, then import them from the 3D build panel.');}catch(e){setMessage((e as Error).message);}};
  const showGroup=(group:'AI Brain'|'Local Tools'|'Media & Flow'|'YouTube')=>tab==='All'||tab===group;
  return <>
    <header className="page-header">
      <div><p className="eyebrow">ORBITAL DESK / SYSTEM</p><h1>Settings</h1><p>Configure AI CLIs, local rendering tools, media handoff, and connected channels.</p></div>
      <div className="segmented">{(['All','AI Brain','Local Tools','Media & Flow','YouTube'] as const).map(t=><button key={t} className={tab===t?'selected':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    </header>
    {showGroup('AI Brain')&&<>
      <div className="insp-rule-head" style={{maxWidth:960,marginTop:4}}><span>AI BRAIN &amp; CLI PROVIDERS</span><i/><small>{String(values.ai_provider||'codex').toUpperCase()}</small></div>
      <div className="settings-grid" style={{maxWidth:960,marginBottom:22}}>
        <div className="settings-card"><h3>Active AI brain</h3><p>Choose the signed-in CLI that writes scripts, shot plans, and scene edits.</p><select className="select" value={String(values.ai_provider||'codex')} onChange={e=>selectAI(e.target.value as 'claude'|'codex'|'opencode')} disabled={!desktop}><option value="claude">Claude Code subscription</option><option value="codex">OpenAI / Codex subscription</option><option value="opencode">OpenCode CLI</option></select><small>Runs locally via your installed CLI. No API key required here.</small></div>
        <div className="settings-card"><h3>Claude Code CLI</h3><p>Script writing, scene building, review and packaging.</p><span className={claude?'connection connected':'connection'}><span/>{claude?'Connected':'Not found on PATH'}</span><small>Sign in with your Claude Code subscription.</small></div>
        <div className="settings-card"><h3>OpenAI Codex CLI</h3><p>Uses your signed-in Codex CLI for the same AI stages.</p><span className={status.codex?'connection connected':'connection'}><span/>{status.codex?'Installed':'Not found on PATH'}</span><small>Run <code>codex login</code> in a terminal to connect an eligible ChatGPT account.</small></div>
        <div className="settings-card"><h3>OpenCode CLI</h3><p>Uses your signed-in OpenCode CLI for the same AI stages.</p><span className={status.opencode?'connection connected':'connection'}><span/>{status.opencode?'Installed':'Not found on PATH'}</span><small>Run <code>opencode login</code> in a terminal to connect your account.</small></div>
      </div>
    </>}
    {showGroup('Local Tools')&&<>
      <div className="insp-rule-head" style={{maxWidth:960}}><span>LOCAL ENGINE &amp; TOOLS</span><i/><small>ON THIS MACHINE</small></div>
      <div className="settings-grid" style={{maxWidth:960,marginBottom:22}}>
        <div className="settings-card"><h3>Blender 3D Renderer</h3><p>Used for 3D Documentary plates and Blender-backed renders.</p><span className={status.blender?'connection connected':'connection'}><span/>{status.blender?'Detected':'Not detected'}</span><small>Install Blender if you want detailed local EEVEE rendering alongside Three.js.</small></div>
        <div className="settings-card"><h3>FFmpeg Audio &amp; Export</h3><p>Cleans voiceovers, mixes audio stems, and encodes final MP4 exports.</p><span className={status.ffmpeg?'connection connected':'connection'}><span/>{status.ffmpeg?'Ready':'Not detected'}</span><small>Bundled or available on PATH for local encoding.</small></div>
        <div className="settings-card"><h3>Whisper Word Timing</h3><p>Aligns narration words locally for captions and beat-locked cuts.</p><span className={status.whisper?'connection connected':'connection'}><span/>{status.whisper?'Ready':'Not detected'}</span><small>Optional if you use a provider that returns timestamps directly.</small></div>
        {status.workspace&&<div className="settings-card"><h3>Workspace Folder</h3><p>Local directory where Orbital Desk stores project files and exports.</p><small style={{wordBreak:'break-all',color:'#d4d4d8'}}>{status.workspace}</small></div>}
      </div>
    </>}
    {(showGroup('Media & Flow')||showGroup('YouTube'))&&<>
      <div className="insp-rule-head" style={{maxWidth:960}}><span>MEDIA &amp; PUBLISHING</span><i/><small>CONNECTIONS</small></div>
      <div className="settings-grid" style={{maxWidth:960}}>
        {showGroup('Media & Flow')&&<div className="settings-card flow-settings-card"><h3>Google Flow</h3><p>Use Flow to create scene images for your film. Orbital Desk opens Flow and imports downloaded PNGs into a 3D project.</p><button className="primary light" disabled={!desktop||!desktop.openGoogleFlow} onClick={openFlow}>Open Google Flow</button><small>Flow generates scene artwork. The local engine assembles, animates and exports your shots.</small></div>}
        {showGroup('YouTube')&&<div className="settings-card"><h3>YouTube account</h3><p>Sign in through your browser to connect your YouTube channel.</p><button className="primary light" disabled={!desktop} onClick={connect}>{values.youtube_connected?'Reconnect YouTube':'Connect YouTube'}</button>{channels.map(c=><small key={c.id}>{c.title}</small>)}</div>}
      </div>
    </>}
    {message&&<div className="setup-note">{message}</div>}
    {!desktop&&<div className="setup-note">Open the Electron desktop app to configure local tools and providers.</div>}
  </>;
}
