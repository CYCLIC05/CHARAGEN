import {useEffect,useState} from 'react';
import {FolderOpen} from './icons';
import type {CreateInput,DesktopApi,Project,RoutineRun} from './types';

type SpaceDef={key:string;num:number;name:string;sub:string[];color:string};

const spaces:SpaceDef[]=[
  {key:'manager',num:1,name:'Desk Lead',sub:['Watching the hand-offs'],color:'#e88468'},
  {key:'script',num:2,name:'Script',sub:['Research','Draft narration'],color:'#e879c6'},
  {key:'assets',num:3,name:'Assets',sub:['Cast & props','Voiceover'],color:'#86d3b0'},
  {key:'audio',num:4,name:'Audio',sub:['Voice maker','SFX designer','Music','Mix engineer'],color:'#60a5fa'},
  {key:'build',num:5,name:'Video',sub:['Shot plan','Scene build'],color:'#e86878'},
  {key:'review',num:6,name:'Review Board',sub:['Frame check','Source check'],color:'#f472b6'},
  {key:'pack',num:7,name:'Packaging',sub:['Title & cover'],color:'#a78bfa'},
  {key:'render',num:8,name:'Publishing',sub:['Render MP4','Schedule'],color:'#facc15'},
  {key:'insights',num:9,name:'Analytics',sub:['Retention & comments'],color:'#a78bfa'},
];

// Chunky 3D-shaded isometric desk + glowing monitor + cute 4-legged desk-bot (matches reference style)
function DeskStation({x,y,color,sparkle,delay=0}:{x:number;y:number;color:string;sparkle?:string;delay?:number}){
  return <g transform={`translate(${x},${y})`}>
    {/* Subtle floor shadow */}
    <ellipse cx="4" cy="18" rx="28" ry="12" fill="#000" opacity="0.45"/>
    {/* Chunky matte-slate desk */}
    <polygon points="-24,6 10,-11 32,0 -2,17" fill="#2a2a33" stroke="#3c3c48" strokeWidth="0.7"/>
    <polygon points="-24,6 -2,17 -2,32 -24,21" fill="#1c1c24"/>
    <polygon points="-2,17 32,0 32,15 -2,32" fill="#121218"/>
    {/* Monitor on desk */}
    <polygon points="-4,2 18,-9 18,4 -4,15" fill="#0c0c12" stroke="#444454" strokeWidth="1"/>
    <polygon points="-2,3 16,-6 16,2 -2,11" fill={color} opacity="0.28"/>
    <polygon points="1,4 13,-2 13,0.5 1,6.5" fill={color} opacity="0.65"/>
    {/* Cute boxy 4-legged desk-bot sitting behind desk */}
    <g className="iso-bot-bob" style={{animationDelay:`${delay}s`}}>
      <g transform="translate(-8,-16)">
        <rect x="-12" y="0" width="24" height="16" rx="2.5" fill={color}/>
        <rect x="-10" y="-4" width="4" height="4" rx="1" fill={color}/>
        <rect x="6" y="-4" width="4" height="4" rx="1" fill={color}/>
        {/* 4 stubby legs */}
        <rect x="-10" y="15" width="3.5" height="5" rx="1" fill={color} opacity="0.85"/>
        <rect x="-4" y="15" width="3.5" height="5" rx="1" fill={color} opacity="0.85"/>
        <rect x="2" y="15" width="3.5" height="5" rx="1" fill={color} opacity="0.85"/>
        <rect x="7" y="15" width="3.5" height="5" rx="1" fill={color} opacity="0.85"/>
        {/* Eyes */}
        <rect x="-6.5" y="5" width="2.6" height="3.2" rx="0.8" fill="#121218"/>
        <rect x="3.9" y="5" width="2.6" height="3.2" rx="0.8" fill="#121218"/>
      </g>
    </g>
    {/* Optional floating 4-point sparkle */}
    {sparkle&&<path className="iso-sparkle" style={{animationDelay:`${delay}s`}} d="M16,-24 L19,-32 L22,-24 L30,-21 L22,-18 L19,-10 L16,-18 L8,-21 Z" fill={sparkle}/>}
  </g>;
}

function Plant({x,y}:{x:number;y:number}){
  return <g transform={`translate(${x},${y})`}>
    <ellipse cx="0" cy="14" rx="12" ry="5" fill="#000" opacity="0.45"/>
    <polygon points="-8,4 0,0 8,4 0,8" fill="#2d2d38"/>
    <rect x="-6" y="4" width="12" height="10" rx="1" fill="#1f1f27"/>
    <polygon points="0,-24 -12,-2 12,-2" fill="#2f8564"/>
    <polygon points="0,-24 0,-2 12,-2" fill="#3da67d"/>
    <polygon points="0,-16 -10,4 10,4" fill="#246e52"/>
  </g>;
}

function ServerRack({x,y}:{x:number;y:number}){
  return <g transform={`translate(${x},${y})`}>
    <polygon points="-14,-8 6,-18 22,-10 2,0" fill="#2a2a34"/>
    <polygon points="-14,-8 2,0 2,42 -14,34" fill="#17171f" stroke="#2c2c38" strokeWidth="0.8"/>
    <polygon points="2,0 22,-10 22,32 2,42" fill="#101016" stroke="#22222c" strokeWidth="0.8"/>
    {[6,14,22,30].map((dy,i)=><g key={i}>
      <line x1="-10" y1={dy-2} x2="-2" y2={dy+2} stroke="#383846" strokeWidth="1.4"/>
      <circle cx="-11" cy={dy-3} r="1.2" fill={i%2===0?'#86d3b0':'#60a5fa'}/>
    </g>)}
  </g>;
}

function RoomPill({x,y,num,label,pct,active,onClick}:{x:number;y:number;num:number;label:string;pct:number;active?:boolean;onClick:()=>void}){
  const w=Math.max(108,label.length*6.8+54);
  return <g transform={`translate(${x},${y})`} style={{cursor:'pointer'}} onClick={onClick}>
    <rect width={w} height="22" rx="11" fill="#131318e6" stroke={active?'#86d3b0':'#2f2f3b'} strokeWidth="1"/>
    <circle cx="11" cy="11" r="6.5" fill="#22222c"/>
    <text x="11" y="14" textAnchor="middle" fill="#a1a1aa" fontSize="8" fontWeight="700">{num}</text>
    <text x="23" y="14.5" fill="#e4e4e7" fontSize="9.5" fontWeight="600">{label}</text>
    <text x={w-10} y="14.5" textAnchor="end" fill={active||pct>0?'#86d3b0':'#71717a'} fontSize="9" fontFamily="monospace">{pct}%</text>
  </g>;
}

export default function RoutinePanel({desktop,projects,onOpen,onCreate}:{desktop:DesktopApi|undefined;projects:Project[];onOpen:(id:string)=>void;onCreate:(input:CreateInput)=>void}){
  const [selected,setSelected]=useState(''),[runs,setRuns]=useState<RoutineRun[]>([]),[error,setError]=useState(''),[quality,setQuality]=useState('Standard'),[directions,setDirections]=useState('');
  const [research,setResearch]=useState<Awaited<ReturnType<DesktopApi['routineResearch']>>>(null);
  const [channelUrl,setChannelUrl]=useState(''),[finding,setFinding]=useState(false),[topics,setTopics]=useState<{title:string;angle:string;reason:string}[]>([]),[source,setSource]=useState('');
  const [expanded,setExpanded]=useState<string>('audio'),[showConfig,setShowConfig]=useState(false);
  useEffect(()=>{if(!desktop)return;const refresh=()=>desktop.listRoutines().then(setRuns).catch(e=>setError(e.message));refresh();const stop=desktop.onChange(event=>{if(event.type==='routine')refresh();});return stop;},[desktop]);
  const start=async()=>{if(!desktop||!selected)return;setError('');try{await desktop.update(selected,{quality,directions});const run=await desktop.startRoutine(selected,{quality,concurrency:2,failurePolicy:'stop'});setRuns(prev=>[run,...prev]);setShowConfig(false);}catch(e){setError((e as Error).message);}};
  const resume=async(id:number)=>{if(!desktop)return;setError('');try{await desktop.resumeRoutine(id);}catch(e){setError((e as Error).message);}};
  const findTopics=async()=>{if(!desktop||!channelUrl.trim())return;setError('');setFinding(true);try{const result=await desktop.findTopics(channelUrl.trim());setTopics(result.topics);setSource(result.channel.title);}catch(e){setError((e as Error).message);}finally{setFinding(false);}};
  const createTopic=(topic:{title:string;angle:string})=>onCreate({title:topic.title,topic:topic.title,style:'3D Documentary',quality:'Standard',duration:5,channel:source,directions:topic.angle,script:''});
  const trackedRun=(selected?runs.find(r=>r.project_id===selected):runs[0])||null;
  const activeProject=projects.find(p=>p.id===(selected||trackedRun?.project_id))||projects[0]||null;
  const doneCount=trackedRun?Math.min(trackedRun.stage_index,spaces.length):0;
  const pct=Math.round((doneCount/spaces.length)*100);
  const stagePct=(idx:number)=>!trackedRun?0:idx<trackedRun.stage_index?100:idx===trackedRun.stage_index&&trackedRun.status==='running'?45:0;

  return <>
    <header className="page-header compact-header">
      <div><p className="eyebrow">WORKSPACE / AUTOMATION</p><h1>Pipelines</h1></div>
      <button type="button" className="soft-button" onClick={()=>setShowConfig(v=>!v)}>{showConfig?'Close run setup':'+ New run'}</button>
    </header>

    <div className="routine-studio">
      <div className="routine-spaces-stage">
        <svg className="routine-iso-svg" viewBox="0 0 760 540" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Orbital Desk isometric production studio">
          <defs>
            <linearGradient id="wallRight" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#1b1b22"/><stop offset="1" stopColor="#101016"/></linearGradient>
            <linearGradient id="winGlow" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#d6a562" stopOpacity="0.65"/><stop offset="1" stopColor="#7a582d" stopOpacity="0.18"/></linearGradient>
            <linearGradient id="floorBase" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#16161d"/><stop offset="1" stopColor="#0e0e13"/></linearGradient>
          </defs>
          <rect width="760" height="540" fill="#09090d"/>

          {/* Main architectural studio cutaway floor */}
          <polygon points="150,-60 710,220 350,490 -160,235" fill="url(#floorBase)" stroke="#23232e" strokeWidth="1.5"/>

          {/* Thick right back wall */}
          <polygon points="150,-60 710,220 710,105 150,-175" fill="url(#wallRight)" stroke="#262632"/>
          <polygon points="710,220 710,105 735,92 735,208" fill="#121218"/>

          {/* Wall-mounted project marquee screen */}
          <g transform="translate(275,-2) skewY(26.5)">
            <rect width="175" height="52" rx="4" fill="#0b0b10" stroke="#30303d" strokeWidth="1.5"/>
            <text x="14" y="22" fill="#e4e4e7" fontSize="11" fontWeight="800" letterSpacing="1.8">{activeProject?.title?.slice(0,18).toUpperCase()||'ORBITAL DESK'}</text>
            <text x="14" y="38" fill="#86d3b0" fontSize="8" fontFamily="monospace">{activeProject?`${activeProject.style} · ${activeProject.scene.shots.length} shots`:'Ready for next run'}</text>
          </g>

          {/* Backlit tall vertical warm windows */}
          <g transform="translate(525,112) skewY(26.5)">
            <rect width="46" height="86" rx="2" fill="url(#winGlow)" stroke="#59442a" strokeWidth="1.5"/>
            <rect x="64" width="46" height="86" rx="2" fill="url(#winGlow)" stroke="#59442a" strokeWidth="1.5"/>
          </g>

          {/* Wall-mounted green equalizer bars */}
          <g transform="translate(585,248) skewY(-26.5)">
            {[16,28,20,34,24,38,18].map((h,i)=><rect className="iso-eq-bar" style={{animationDelay:`${i*0.14}s`}} key={i} x={i*7} y={-h} width="4" height={h} rx="1" fill="#86d3b0" opacity="0.8"/>)}
          </g>

          {/* Translucent room divider glass walls */}
          <polygon points="180,90 420,210 420,162 180,42" fill="#ffffff05" stroke="#ffffff22" strokeWidth="1"/>
          <polygon points="35,165 275,285 275,237 35,117" fill="#ffffff05" stroke="#ffffff20" strokeWidth="1"/>
          <polygon points="275,285 510,167 510,119 275,237" fill="#ffffff04" stroke="#ffffff1e" strokeWidth="1"/>
          <polygon points="180,335 420,215 420,167 180,287" fill="#ffffff04" stroke="#ffffff1e" strokeWidth="1"/>
          <polygon points="110,435 320,330 320,285 110,390" fill="#ffffff04" stroke="#ffffff1a" strokeWidth="1"/>
          <polygon points="48,370 190,441 190,396 48,325" fill="#ffffff05" stroke="#ffffff1e" strokeWidth="1"/>

          {/* Connecting subtle flow line */}
          <path className="iso-flow-line" d="M275 110 L130 195 L350 260 L545 270 L180 390" fill="none" stroke="#86d3b040" strokeWidth="1.4" strokeDasharray="5 5"/>

          {/* Desk Lead (top-center) */}
          <DeskStation x={285} y={108} color="#e88468" delay={0}/>

          {/* Script cluster (left) */}
          <DeskStation x={105} y={180} color="#e879c6" delay={0.3}/>
          <DeskStation x={175} y={216} color="#e879c6" delay={0.7}/>
          <DeskStation x={70} y={230} color="#e879c6" delay={1.0}/>
          <DeskStation x={132} y={266} color="#e879c6" delay={1.3}/>

          {/* Analytics (right under warm windows) */}
          <DeskStation x={555} y={272} color="#a78bfa" sparkle="#34d399" delay={0.5}/>
          <Plant x={645} y={268}/>

          {/* Review Board / Council cluster (center) */}
          <DeskStation x={335} y={256} color="#e86878" sparkle="#60a5fa" delay={0.2}/>
          <DeskStation x={410} y={294} color="#e86878" delay={0.8}/>
          <DeskStation x={342} y={334} color="#e86878" delay={1.2}/>
          <ServerRack x={470} y={338}/>

          {/* Video / Lower-left cluster */}
          <Plant x={58} y={348}/>
          <DeskStation x={152} y={405} color="#60a5fa" sparkle="#4ade80" delay={0.6}/>

          {/* Quiet glass room labels */}
          <RoomPill x={155} y={42} num={1} label="Desk Lead" pct={stagePct(0)} active={expanded==='manager'} onClick={()=>setExpanded('manager')}/>
          <RoomPill x={402} y={208} num={9} label="Analytics" pct={stagePct(8)} active={expanded==='insights'} onClick={()=>setExpanded('insights')}/>
          <RoomPill x={115} y={328} num={5} label="Video" pct={stagePct(4)} active={expanded==='build'} onClick={()=>setExpanded('build')}/>
        </svg>
      </div>

      <aside className="routine-inspector">
        <div className="insp-section">
          <div className="insp-rule-head"><span>RUN</span><i/><small>{trackedRun?trackedRun.status:'idle'}</small></div>
          <div className="insp-run-title">{activeProject?.title||'Select a project to run'}</div>
          <div className="insp-run-bar">
            <div className="mint-bar">{Array.from({length:18},(_,i)=><i key={i} className={i<Math.round(pct/100*18)?'on':''}/>)}</div>
            <span className="insp-pct">{pct} %</span>
          </div>
          {showConfig&&<div className="inspector-config-body" style={{marginTop:12,paddingTop:10,borderTop:'1px solid #24242c'}}>
            <label>Project
              <select className="select" value={selected} onChange={e=>{setSelected(e.target.value);const p=projects.find(row=>row.id===e.target.value);setQuality(p?.quality||'Standard');setDirections(p?.directions||'');}}>
                <option value="">Select project</option>
                {projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}
              </select>
            </label>
            <label>Build quality
              <select className="select" value={quality} onChange={e=>setQuality(e.target.value)}>
                {['Faster','Standard','Verified','Ultra'].map(value=><option key={value}>{value}</option>)}
              </select>
            </label>
            <label>Directions
              <textarea value={directions} onChange={e=>setDirections(e.target.value)} placeholder="Optional instructions saved before the pipeline starts."/>
            </label>
            <button className="primary light routine-start-btn" disabled={!selected||!desktop} onClick={start}>Start pipeline</button>
          </div>}
        </div>

        <div className="insp-section">
          <div className="insp-rule-head"><span>WAITING ON YOU</span><i/><small>{trackedRun?.status==='awaiting_voice'?1:0}</small></div>
          {trackedRun?.status==='awaiting_voice'&&activeProject
            ?<div className="waiting-row"><span>Voiceover needed.</span><button className="soft-button" onClick={()=>onOpen(activeProject.id)}>Add voice</button></div>
            :<p className="insp-muted">Nothing.</p>}
        </div>

        <div className="insp-section">
          <div className="insp-rule-head"><span>VIDEOS</span><i/><small>{activeProject?1:0}</small></div>
          {activeProject
            ?<div className="insp-video-card">
              <div className="insp-video-thumb"/>
              <div className="insp-video-meta"><strong>{activeProject.title}</strong><small>{activeProject.style} · {activeProject.scene.shots.length} shots</small></div>
              <button className="icon-only" title="Open in Studio" onClick={()=>onOpen(activeProject.id)}><FolderOpen size={15}/></button>
            </div>
            :<p className="insp-muted">No project selected.</p>}
        </div>

        <div className="insp-section insp-spaces-wrap">
          <div className="insp-rule-head"><span>SPACES</span><i/><small>{doneCount}/{spaces.length}</small></div>
          <div className="insp-spaces-list">
            {spaces.map((sp,idx)=>{
              const p=stagePct(idx);
              const isOpen=expanded===sp.key;
              return <div key={sp.key} className="insp-space-item">
                <button type="button" className="insp-space-row" onClick={()=>setExpanded(isOpen?'':sp.key)}>
                  <span className="insp-caret">{isOpen?'▾':'▸'}</span>
                  <span className="insp-space-name">{sp.name}</span>
                  <span className="mint-bar mini">{Array.from({length:10},(_,i)=><i key={i} className={i<Math.round(p/100*10)?'on':''}/>)}</span>
                  <span className="insp-space-pct">{p}%</span>
                </button>
                {isOpen&&<div className="insp-space-subs">{sp.sub.map(s=><div key={s}><span>· {s}</span><small>{p===100?'done':p>0?'running':'up next'}</small></div>)}</div>}
              </div>;
            })}
          </div>
        </div>
      </aside>
    </div>

    {error&&<div className="setup-note">{error}</div>}
    <div className="routine-bottom-grid">
      <div className="settings-card">
        <h3>Find uncovered topics</h3>
        <p>Review recent public videos of a YouTube channel and propose follow-up ideas.</p>
        <div className="settings-input-row">
          <input className="input" placeholder="https://www.youtube.com/@channel" value={channelUrl} onChange={e=>setChannelUrl(e.target.value)}/>
          <button className="soft-button" disabled={!desktop||!channelUrl.trim()||finding} onClick={findTopics}>{finding?'Finding…':'Find topics'}</button>
        </div>
        {source&&<small>Reference channel: {source}</small>}
        <div className="memory-list">
          {topics.map((topic,index)=><div className="memory-item" key={index}><div><span>{topic.title}</span><p>{topic.angle} · {topic.reason}</p></div><button className="soft-button" onClick={()=>createTopic(topic)}>Create</button></div>)}
        </div>
      </div>
      <div className="settings-card">
        <h3>Recent runs</h3>
        <p>Track, inspect research, or resume paused and interrupted pipeline runs.</p>
        <div className="memory-list">
          {runs.length?runs.map(run=>{const proj=projects.find(project=>project.id===run.project_id);return <div className="memory-item" key={run.id}><div><span>{proj?.title||run.project_id}</span><p>{run.status} · {Math.min(run.stage_index,spaces.length)}/{spaces.length} stages{run.error?` · ${run.error}`:''}</p></div><div className="routine-run-actions"><button className="soft-button" onClick={()=>onOpen(run.project_id)}>Open</button>{run.options.auto&&<button className="soft-button" onClick={()=>desktop?.routineResearch(run.project_id).then(value=>{setResearch(value);if(!value)setError('Research has not completed yet.');}).catch(e=>setError(e.message))}>Research</button>}{run.status==='awaiting_voice'&&proj?.voice_path&&<button className="primary light" onClick={()=>resume(run.id)}>Continue</button>}{['failed','interrupted'].includes(run.status)&&<button className="soft-button" onClick={()=>resume(run.id)}>Resume</button>}</div></div>;}):<p className="muted small">No runs yet. Click + New run above to start one.</p>}
        </div>
      </div>
    </div>
    {research&&<div className="settings-card" style={{marginTop:16}}><h3>Research for {research.concept.title}</h3><p>{research.concept.angle}</p><p>Search: {research.query}. Views per day are estimates, not a guarantee of virality.</p><div className="memory-list">{research.videos.map(video=><div className="memory-item" key={video.url}><div><span>{video.title} · {video.channel}</span><p>{video.views.toLocaleString()} views · ~{video.viewsPerDay.toLocaleString()} per day</p></div></div>)}</div></div>}
  </>;
}
