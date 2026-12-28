import { useEffect, useRef, useState } from 'react';
export const styleNames=['3D Cartoon Shorts'];
export const styleDescriptions=[
  'Original vertical 3D cartoon shorts rendered locally with ModernGL, with word-timed shots and expressive characters.',
];

const previewImages=[
  './style-previews/cartoon-3d.jpg',
];

export function StylePreview({index}:{index:number}){
  const src=previewImages[index]||previewImages[0];
  return <img className="style-preview" src={src} alt={`${styleNames[index]||'3D Cartoon Shorts'} preview`} loading="lazy"/>;
}

export default function StylePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
  const activeName=styleNames.includes(value)?value:styleNames[0];
  return <div className="style-picker" ref={root} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);root.current?.querySelector('button')?.focus();}}}>
    <span className="style-field-label">Visual kit</span><button type="button" className="style-trigger" aria-expanded={open} aria-controls="style-options" onClick={()=>{setOpen(!open);if(!open)requestAnimationFrame(()=>root.current?.scrollIntoView({block:'center',behavior:'smooth'}));}}><span className="style-swatch swatch-0">▦</span>{activeName}<span className="style-caret">{open?'⌃':'⌄'}</span></button>
    {open&&<div className="style-popover" id="style-options"><div className="style-options"><small>VISUAL KIT</small><button type="button" className="chosen" aria-pressed={true} onClick={()=>{onChange(styleNames[0]);setOpen(false);root.current?.querySelector('button')?.focus();}}><span className="style-swatch swatch-0">▦</span><span><strong>{styleNames[0]}</strong><small>{styleDescriptions[0]}</small></span><span>✓</span></button></div><div className="style-hover-preview"><StylePreview index={0}/><strong>{styleNames[0]}</strong><p>{styleDescriptions[0]}</p><small>Vertical 9:16 · ModernGL</small></div></div>}
  </div>;
}
