import { useEffect, useRef, useState } from 'react';
export const styleNames=['Stick Stories','Roblox Story Shorts','Pixel Art','Vox Collage','Flat Explainer','3D Cartoon Shorts','3D Documentary'];
export const styleDescriptions=[
  'Black sphere-head figure, minimal face, cinematic blurred backdrops and game-style HUD - the viral time-loop short format.',
  'True blocky Roblox avatars in sunny suburban sets, word-synced captions - family stories with a twist.',
  'Three.js scenes rendered as crisp low-res pixel art.',
  'Newspaper cut-out collage explainers on one broadsheet page.',
  'Bright flat-vector science explainers with your own character.',
  'Original vertical 3D cartoon shorts rendered locally, with narration-timed shots.',
  'Wide documentary scenes built locally from narration. Current visuals are illustrative and need sourced images for evidence.'
];

const previewImages=[
  './style-previews/stick-stories.jpg',
  './style-previews/roblox-story.jpg',
  './style-previews/pixel-art.jpg',
  './style-previews/vox-collage.jpg',
  './style-previews/flat-explainer.jpg',
  './style-previews/cartoon-3d.jpg',
  './style-previews/documentary-3d.jpg',
];

export function StylePreview({index}:{index:number}){
  const src=previewImages[index]||previewImages[0];
  return <img className="style-preview" src={src} alt={`${styleNames[index]||'Visual kit'} preview`} loading="lazy"/>;
}

export default function StylePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false),[preview,setPreview]=useState(Math.max(0,styleNames.indexOf(value)));
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  return <div className="style-picker" ref={root} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);root.current?.querySelector('button')?.focus();}}}>
    <span className="style-field-label">Visual kit</span><button type="button" className="style-trigger" aria-expanded={open} aria-controls="style-options" onClick={()=>{setPreview(Math.max(0,styleNames.indexOf(value)));setOpen(!open);if(!open)requestAnimationFrame(()=>root.current?.scrollIntoView({block:'center',behavior:'smooth'}));}}><span className={`style-swatch swatch-${styleNames.indexOf(value)}`}>▦</span>{value||'Choose a visual kit'}<span className="style-caret">{open?'⌃':'⌄'}</span></button>
    {open&&<div className="style-popover" id="style-options"><div className="style-options"><small>VISUAL KITS</small>{styleNames.map((name,i)=><button type="button" key={name} className={value===name?'chosen':''} aria-pressed={value===name} onMouseEnter={()=>setPreview(i)} onFocus={()=>setPreview(i)} onClick={()=>{onChange(name);setOpen(false);root.current?.querySelector('button')?.focus();}}><span className={`style-swatch swatch-${i}`}>▦</span><span><strong>{name}</strong><small>{styleDescriptions[i]}</small></span>{value===name&&<span>✓</span>}</button>)}</div><div className="style-hover-preview"><StylePreview index={preview}/><strong>{styleNames[preview]}</strong><p>{styleDescriptions[preview]}</p><small>Local &amp; AI-directed kit</small></div></div>}
  </div>;
}
