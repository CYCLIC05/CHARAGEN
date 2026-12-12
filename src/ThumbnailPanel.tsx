import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Sparkles, Upload } from './icons';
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
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Could not create the cover.');
      const scale=Math.max(canvas.width/image.width,canvas.height/image.height),w=image.width*scale,h=image.height*scale;
      ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
      const text=caption.trim();
      if(text){
        const shade=ctx.createLinearGradient(0,250,0,720);shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.82)');ctx.fillStyle=shade;ctx.fillRect(0,250,1280,470);
        ctx.font='900 88px Arial';ctx.textAlign='left';ctx.textBaseline='bottom';ctx.lineJoin='round';ctx.lineWidth=12;ctx.strokeStyle='#101010';ctx.fillStyle='#fff';
        const lines:string[]=[];for(const word of text.split(/\s+/)){const last=lines.length-1,candidate=(last>=0?lines[last]+' ':'')+word;if(last>=0&&ctx.measureText(candidate).width<=1120)lines[last]=candidate;else lines.push(word);}
        const shown=lines.slice(0,3);shown.forEach((line,i)=>{const y=650-(shown.length-1-i)*100;ctx.strokeText(line,80,y,1120);ctx.fillText(line,80,y,1120);});
      }
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Could not encode the cover.')),'image/png'));
      const updated=await desktop.saveThumbnail(active.id,Array.from(new Uint8Array(await blob.arrayBuffer())));
      onSaved(updated);setPreview(canvas.toDataURL('image/png'));show('Cover saved to the project.');
    }catch(error){show((error as Error).message);}finally{setWorking(false);}
  };
  const generateArt=async()=>{
    if(!desktop||!active||!artPrompt.trim())return;
    setGenerating(true);
    try{const result=await desktop.generateImage?.(active.id,artPrompt.trim());if(!result?.dataUrl)throw new Error('Image generation is not configured. Connect an image provider in Settings.');setReference(result.dataUrl);setReferenceName('Generated cover art');setPreview('');show('Cover art generated and ready for composition.');}
    catch(error){show((error as Error).message);}finally{setGenerating(false);}
  };
  const activeImage=preview||reference;
  return <>
    <header className="page-header">
      <div><p className="eyebrow">WORKSPACE / CANVAS</p><h1>Covers</h1><p>Compose a 1280×720 cover from AI art, a reference image, or an exported video frame.</p></div>
      <select className="select board-select" value={activeId||''} onChange={e=>{setActiveId(e.target.value);setPreview('');}}>
        <option value="">Choose a project</option>
        {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
    </header>
    <div className="cover-studio">
      <div className="cover-stage">
        <div className="cover-stage-head"><span>16:9 COVER PREVIEW · 1280×720</span><small>{preview?'Saved cover':referenceName||'No image selected'}</small></div>
        <div className="cover-frame">
          {activeImage
            ?<>
              <img src={activeImage} alt={preview?'Saved cover':'Selected cover source'}/>
              {!preview&&caption.trim()&&<div className="cover-caption-preview">{caption.trim()}</div>}
            </>
            :<div className="cover-empty">
              <ImagePlus size={28}/>
              <strong>No cover image yet</strong>
              <p>Upload a reference image, generate AI art on the right, or grab a frame from an exported video.</p>
              <button type="button" className="soft-button" onClick={()=>input.current?.click()}><Upload size={14}/> Choose reference image</button>
            </div>}
        </div>
      </div>
      <aside className="cover-controls">
        <div className="cover-block">
          <div className="inspector-label"><span>01 · SOURCE IMAGE</span><small>PNG / JPG / WEBP</small></div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{chooseReference(e.target.files?.[0]);e.target.value='';}}/>
          <div className="cover-btn-row">
            <button type="button" className="soft-button" onClick={()=>input.current?.click()}><Upload size={14}/> Upload reference</button>
            {reference&&<button type="button" className="soft-button" onClick={()=>{setReference('');setReferenceName('');setPreview('');}}>Use video frame</button>}
          </div>
        </div>
        <div className="cover-block">
          <div className="inspector-label"><span>02 · GENERATE ART</span><small>16:9</small></div>
          <textarea id="thumb-art-prompt" placeholder="Describe original cover artwork to generate..." maxLength={500} value={artPrompt} onChange={e=>setArtPrompt(e.target.value)}/>
          <button type="button" className="soft-button cover-full-btn" disabled={generating||!artPrompt.trim()||!desktop?.generateImage||!active} onClick={generateArt}><Sparkles size={14}/> {generating?'Generating…':'Generate art'}</button>
        </div>
        <div className="cover-block">
          <div className="inspector-label"><span>03 · TITLE OVERLAY</span><small>{caption.length}/150</small></div>
          <textarea id="thumb-prompt" placeholder="Bold title text to burn onto the cover (optional)..." maxLength={150} value={caption} onChange={e=>setCaption(e.target.value)}/>
        </div>
        <div className="cover-block" style={{borderBottom:0,marginTop:'auto'}}>
          <button type="button" className="primary light cover-full-btn" onClick={create} disabled={working||!active}>{working?'Saving cover…':'Save cover (1280×720)'}</button>
        </div>
      </aside>
    </div>
  </>;
}
