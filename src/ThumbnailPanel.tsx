import { useEffect, useRef, useState } from 'react';
import type { DesktopApi, Project } from './types';

function loadImage(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('The image could not be opened.'));image.src=src;});
}

export default function ThumbnailPanel({desktop,projects,active,activeId,setActiveId,time,onSaved,show}:{desktop:DesktopApi|undefined;projects:Project[];active:Project|null;activeId:string|null;setActiveId:(id:string)=>void;time:number;onSaved:(project:Project)=>void;show:(message:string)=>void}){
  const input=useRef<HTMLInputElement>(null);
  const [reference,setReference]=useState(''),[referenceName,setReferenceName]=useState(''),[caption,setCaption]=useState(''),[artPrompt,setArtPrompt]=useState(''),[preview,setPreview]=useState(''),[working,setWorking]=useState(false),[generating,setGenerating]=useState(false);
  useEffect(()=>{let live=true;setReference('');setReferenceName('');setPreview('');if(active?.thumbnail_path&&desktop)desktop.readThumbnail(active.id).then(data=>{if(live)setPreview(data||'');}).catch(()=>{});return()=>{live=false;};},[active?.id,desktop]);
  const chooseReference=(file?:File)=>{
    if(!file)return;
    if(!file.type.startsWith('image/')||file.size>12*1024*1024){show('Choose an image smaller than 12 MB.');return;}
    const reader=new FileReader();reader.onload=()=>{setReference(String(reader.result));setReferenceName(file.name);setPreview('');};reader.onerror=()=>show('Could not read the image.');reader.readAsDataURL(file);
  };
  const create=async()=>{
    if(!desktop||!active){show('Choose a project first.');return;}
    if(!reference&&!active.export_path){show('Choose a reference image or export the video first.');return;}
    setWorking(true);
    try{
      const source=reference||await desktop.thumbnailFrame(active.id,time),image=await loadImage(source);
      const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Could not create the thumbnail.');
      const scale=Math.max(canvas.width/image.width,canvas.height/image.height),w=image.width*scale,h=image.height*scale;
      ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
      const text=caption.trim();
      if(text){
        const shade=ctx.createLinearGradient(0,250,0,720);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.82)');ctx.fillStyle=shade;ctx.fillRect(0,250,1280,470);
        ctx.font='900 88px Arial';ctx.textAlign='left';ctx.textBaseline='bottom';ctx.lineJoin='round';ctx.lineWidth=12;ctx.strokeStyle='#101010';ctx.fillStyle='#fff';
        const lines:string[]=[];for(const word of text.split(/\s+/)){const last=lines.length-1,candidate=(last>=0?lines[last]+' ':'')+word;if(last>=0&&ctx.measureText(candidate).width<=1120)lines[last]=candidate;else lines.push(word);}
        const shown=lines.slice(0,3);shown.forEach((line,i)=>{const y=650-(shown.length-1-i)*100;ctx.strokeText(line,80,y,1120);ctx.fillText(line,80,y,1120);});
      }
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Could not encode the thumbnail.')),'image/png'));
      const updated=await desktop.saveThumbnail(active.id,Array.from(new Uint8Array(await blob.arrayBuffer())));
      onSaved(updated);setPreview(canvas.toDataURL('image/png'));show('Thumbnail saved to the project.');
    }catch(error){show((error as Error).message);}finally{setWorking(false);}
  };
  const generateArt=async()=>{
    if(!desktop||!active||!artPrompt.trim())return;
    setGenerating(true);
    try{const result=await desktop.generateImage?.(active.id,artPrompt.trim());if(!result?.dataUrl)throw new Error('Image generation is not configured. Connect an image provider in Settings.');setReference(result.dataUrl);setReferenceName('Generated scene art');setPreview('');show('Image generated and ready for thumbnail composition.');}
    catch(error){show((error as Error).message);}finally{setGenerating(false);}
  };
  return <><header className="page-header"><div><p className="eyebrow">WORKSPACE / CANVAS</p><h1>Covers</h1><p>Choose a reference image or video frame and add a title.</p></div><select className="select board-select" value={activeId||''} onChange={e=>{setActiveId(e.target.value);setPreview('');}}><option value="">Choose a project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></header>
    <div className="canvas" style={{padding:24,minHeight:520}}>
      <div className="canvas-hint">The thumbnail is made locally at 1280 x 720.</div>
      {(preview||reference)&&<div className="board-node"><img src={preview||reference} alt={preview?'Created thumbnail':'Selected reference'} style={{maxWidth:'100%',maxHeight:320,objectFit:'contain'}}/><p>{preview?'Created thumbnail':referenceName}</p></div>}
      {!preview&&!reference&&<div className="canvas-empty"><h2>Choose a starting image</h2><p>Add a reference, or use the current frame of an exported video.</p></div>}
      <div className="prompt-dock"><textarea id="thumb-art-prompt" placeholder="Describe original thumbnail art to generate…" maxLength={500} value={artPrompt} onChange={e=>setArtPrompt(e.target.value)}/><div><span>Uses the image provider already configured for this installation · 16:9 canvas</span><button type="button" className="soft-button" disabled={generating||!artPrompt.trim()||!desktop?.generateImage} onClick={generateArt}>{generating?'Generating…':'Generate art'}</button></div><textarea id="thumb-prompt" placeholder="Text to display on the thumbnail (optional)" maxLength={150} value={caption} onChange={e=>setCaption(e.target.value)}/><div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{chooseReference(e.target.files?.[0]);e.target.value='';}}/>
        <button type="button" className="soft-button" onClick={()=>input.current?.click()}>Reference</button>
        {reference&&<button type="button" className="soft-button" onClick={()=>{setReference('');setReferenceName('');setPreview('');}}>Use video frame</button>}
        <span>{referenceName||'Uses the current video frame'}</span><button type="button" className="primary light" onClick={create} disabled={working}>{working?'Creating...':'Generate thumbnail'}</button>
      </div></div>
    </div></>;
}
