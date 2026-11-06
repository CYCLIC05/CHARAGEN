import { useEffect, useRef, useState } from 'react';

export const styleNames=['Roblox Shorts','Arcade Motion Graphics','Editorial Motion Graphics'];
export const styleDescriptions=[
  'Testing: block characters and reactions in a 3D room. Story-specific actions are limited.',
  'Testing: your narration as pixel graphics, a game interface and timed text.',
  'Testing: your narration as animated editorial cards and bold typography.'
];

export function StylePreview({index}:{index:number}){
  return <svg className="style-preview" viewBox="0 0 320 180" role="img" aria-label={`${styleNames[index]} illustration`}>
    {index===0?<><rect width="320" height="180" fill="#bad5d0"/><rect y="125" width="320" height="55" fill="#dfcfaa"/><rect x="115" y="68" width="90" height="72" rx="4" fill="#38a99a"/><rect x="130" y="20" width="60" height="52" rx="3" fill="#f1c17c"/><circle cx="148" cy="45" r="3" fill="#24342f"/><circle cx="172" cy="45" r="3" fill="#24342f"/><path d="M145 58q15 10 30 0" fill="none" stroke="#24342f" strokeWidth="3"/></>:
    index===1?<><rect width="320" height="180" fill="#142140"/><path d="M20 20h80v8H20z" fill="#ef8063"/><text x="160" y="72" fill="#ffe4a5" textAnchor="middle" fontSize="22" fontFamily="monospace" fontWeight="bold">STORY MODE</text><path d="M140 150h40v-20h-40z" fill="#a76548"/><path d="M157 130V95h6v35z" fill="#64c998"/><path d="M150 95h20v-20h-20z" fill="#ffcd67"/></>:
    <><rect width="320" height="180" fill="#eeeae0"/><text x="24" y="40" fill="#202728" fontSize="20" fontWeight="bold">THE STORY</text><rect x="24" y="56" width="272" height="92" fill="#252c2e"/><rect x="35" y="66" width="250" height="72" fill="#e3d2ae"/><path d="M50 85h205M50 100h205M50 115h205" stroke="#9f9c8e"/><path d="M50 101h125" stroke="#d77b5e" strokeWidth="8"/></>}
  </svg>;
}

export default function StylePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false),[preview,setPreview]=useState(Math.max(0,styleNames.indexOf(value)));
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  return <div className="style-picker" ref={root} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);root.current?.querySelector('button')?.focus();}}}>
    <span className="style-field-label">Style</span><button type="button" className="style-trigger" aria-expanded={open} aria-controls="style-options" onClick={()=>{setPreview(Math.max(0,styleNames.indexOf(value)));setOpen(!open);if(!open)requestAnimationFrame(()=>root.current?.scrollIntoView({block:'center',behavior:'smooth'}));}}><span className={`style-swatch swatch-${styleNames.indexOf(value)}`}>▦</span>{value||'Choose a style'}<span className="style-caret">{open?'⌃':'⌄'}</span></button>
    {open&&<div className="style-popover" id="style-options"><div className="style-options"><small>TESTING STYLES</small>{styleNames.map((name,i)=><button type="button" key={name} className={value===name?'chosen':''} aria-pressed={value===name} onMouseEnter={()=>setPreview(i)} onFocus={()=>setPreview(i)} onClick={()=>{onChange(name);setOpen(false);root.current?.querySelector('button')?.focus();}}><span className={`style-swatch swatch-${i}`}>▦</span><span><strong>{name}</strong><small>{styleDescriptions[i]}</small></span>{value===name&&<span>✓</span>}</button>)}</div><div className="style-hover-preview"><StylePreview index={preview}/><strong>{styleNames[preview]}</strong><p>{styleDescriptions[preview]}</p><small>Illustration · testing</small></div></div>}
  </div>;
}
