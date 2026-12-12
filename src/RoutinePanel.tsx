import {useEffect,useState} from 'react';
import type {CreateInput,DesktopApi,Project,RoutineRun} from './types';

type SpaceDef={key:string;num:number;name:string;sub:string[];gx:number;gy:number;color:string;agents:[number,number,string][];props?:string};

// 3x3 connected isometric office grid (gx, gy in 0..2)
const spaces:SpaceDef[]=[
  {key:'manager',num:1,name:'Desk Lead',sub:['Watching hand-offs'],gx:0,gy:0,color:'#fb923c',agents:[[0,-4,'#fb923c']],props:'marquee'},
  {key:'script',num:2,name:'Script',sub:['Research','Draft narration'],gx:0,gy:1,color:'#f472b6',agents:[[-26,-6,'#f472b6'],[14,-14,'#f472b6'],[-6,12,'#f472b6'],[28,4,'#f472b6']],props:'monitors'},
  {key:'voice',num:3,name:'Assets',sub:['Cast & props','Voiceover'],gx:1,gy:0,color:'#34d399',agents:[[-12,2,'#34d399'],[22,-8,'#6ee7b7']],props:'windows'},
  {key:'audio',num:4,name:'Audio',sub:['Voice maker','SFX designer','Music','Mix engineer'],gx:1,gy:1,color:'#38bdf8',agents:[[-20,-2,'#38bdf8'],[18,8,'#60a5fa']],props:'eq'},
  {key:'build',num:5,name:'Video',sub:['Shot plan','Scene build'],gx:0,gy:2,color:'#60a5fa',agents:[[-18,-4,'#60a5fa'],[18,6,'#38bdf8']],props:'rack'},
  {key:'review',num:6,name:'Review Board',sub:['Frame check','Source check'],gx:1,gy:2,color:'#f43f5e',agents:[[-22,-6,'#f43f5e'],[14,-14,'#f43f5e'],[6,12,'#fb7185']],props:'plant'},
  {key:'pack',num:7,name:'Packaging',sub:['Title & cover'],gx:2,gy:1,color:'#a78bfa',agents:[[-14,2,'#a78bfa'],[20,-8,'#c084fc']],props:'eq'},
  {key:'render',num:8,name:'Publishing',sub:['Render MP4','Schedule'],gx:2,gy:2,color:'#facc15',agents:[[-12,4,'#facc15'],[22,-4,'#fb923c']],props:'rack'},
  {key:'insights',num:9,name:'Analytics',sub:['Retention & comments'],gx:2,gy:0,color:'#a78bfa',agents:[[4,0,'#a78bfa']],props:'windows'},
];

function IsoBot({x,y,color,active}:{x:number;y:number;color:string;active?:boolean}){
  return <g transform={`translate(${x},${y})`} className={active?'iso-agent active':'iso-agent'}>
    {/* Desk & monitor */}
    <polygon points="-2,4 14,-4 24,1 8,9" fill="#23232c" stroke="#363645" strokeWidth="0.8"/>
    <polygon points="-2,4 8,9 8,15 -2,10" fill="#17171e"/>
    <polygon points="8,9 24,1 24,7 8,15" fill="#121217"/>
    <polygon points="7,0 16,-4 16,3 7,7" fill="#0f172a" stroke={color} strokeWidth="0.9"/>
    <polygon points="8.5,1 14.5,-2 14.5,2 8.5,5" fill={color} opacity="0.8"/>
    {/* Chibi 4-legged desk-bot */}
    <rect x="-8" y="-2" width="2.5" height="5" rx="0.8" fill={color} opacity="0.85"/>
    <rect x="-3" y="0" width="2.5" height="5" rx="0.8" fill={color} opacity="0.85"/>
    <rect x="2" y="-1" width="2.5" height="5" rx="0.8" fill={color} opacity="0.85"/>
    <rect x="-10" y="-13" width="16" height="11" rx="2.5" fill={color}/>
    <rect x="-7" y="-16" width="2.5" height="3" rx="0.8" fill={color}/>
    <rect x="1" y="-16" width="2.5" height="3" rx="0.8" fill={color}/>
    <rect x="-6.5" y="-9.5" width="2" height="2" rx="0.5" fill="#0b0b0e"/>
    <rect x="0.5" y="-9.5" width="2" height="2" rx="0.5" fill="#0b0b0e"/>
    {/* Floating 4-point sparkle */}
    <path d="M-2,-24 L0,-28 L2,-24 L6,-22 L2,-20 L0,-16 L-2,-20 L-6,-22 Z" fill={active?'#34d399':color} opacity={active?1:0.85}/>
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

  // Isometric tile projection: each room is 130x68 half-extents
  const rx=118,ry=60,ox=335,oy=75;
  const iso=(gx:number,gy:number)=>[ox+(gx-gy)*rx,oy+(gx+gy)*ry] as const;

  return <>
    <div className="routine-studio">
      <div className="routine-spaces-stage">
        <svg className="routine-iso-svg" viewBox="20 15 630 430" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Production spaces floorplan">
          <defs>
            <pattern id="isoDots" width="22" height="22" patternUnits="userSpaceOnUse">
              <circle cx="11" cy="11" r="0.9" fill="#23232c"/>
            </pattern>
            <radialGradient id="roomGlow" cx="50%" cy="45%" r="60%">
              <stop offset="0%" stopColor="#1e293b" stopOpacity="0.28"/>
              <stop offset="100%" stopColor="#09090c" stopOpacity="0"/>
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="700" height="500" fill="#09090c"/>
          <rect x="0" y="0" width="700" height="500" fill="url(#isoDots)"/>
          <rect x="0" y="0" width="700" height="500" fill="url(#roomGlow)"/>

          {spaces.map((sp,idx)=>{
            const [cx,cy]=iso(sp.gx,sp.gy);
            const p=stagePct(idx);
            const active=!!(trackedRun&&idx===trackedRun.stage_index&&trackedRun.status==='running');
            const done=p===100;
            const isSelected=expanded===sp.key;
            const stroke=active?'#34d399':done?'#34d39988':isSelected?'#e4e4e766':'#2d2d38';
            const floorFill=active?'#15251f':done?'#131c18':isSelected?'#1a1a22':'#14141a';
            const wallH=38;
            return <g key={sp.key} transform={`translate(${cx},${cy})`} style={{cursor:'pointer'}} onClick={()=>setExpanded(sp.key)}>
              {/* Room floor */}
              <polygon points={`0,${-ry} ${rx},0 0,${ry} ${-rx},0`} fill={floorFill} stroke={stroke} strokeWidth={active?1.8:1}/>
              {/* Tall translucent glass walls */}
              <polygon points={`0,${-ry} ${rx},0 ${rx},${-wallH} 0,${-ry-wallH}`} fill="#ffffff06" stroke="#ffffff22" strokeWidth="0.9"/>
              <polygon points={`0,${-ry} ${-rx},0 ${-rx},${-wallH} 0,${-ry-wallH}`} fill="#ffffff09" stroke="#ffffff22" strokeWidth="0.9"/>
              {/* Wall & corner props */}
              {sp.props==='windows'&&<g transform="translate(26,-56) skewY(27)"><rect width="26" height="24" rx="1.5" fill="#f59e0b22" stroke="#f59e0b66" strokeWidth="1"/><rect x="32" width="26" height="24" rx="1.5" fill="#f59e0b1a" stroke="#f59e0b55" strokeWidth="1"/></g>}
              {sp.props==='marquee'&&<g transform="translate(-52,-46) skewY(-27)"><rect width="68" height="20" rx="2" fill="#181820" stroke="#34d39955"/><text x="34" y="13" textAnchor="middle" fill="#a1a1aa" fontSize="6.5" fontWeight="700" letterSpacing="1.2">{activeProject?.title?.slice(0,14).toUpperCase()||'ORBITAL DESK'}</text></g>}
              {sp.props==='eq'&&<g transform="translate(52,-18)">{[10,18,13,22,14].map((h,i)=><rect key={i} x={i*4.5} y={-h} width="2.8" height={h} rx="1" fill="#34d399" opacity="0.8"/>)}</g>}
              {sp.props==='rack'&&<g transform="translate(-62,-18)"><rect width="12" height="24" rx="1.5" fill="#1c1c25" stroke="#383848"/><circle cx="6" cy="6" r="1.5" fill="#60a5fa"/><circle cx="6" cy="12" r="1.5" fill="#34d399"/></g>}
              {sp.props==='plant'&&<g transform="translate(56,6)"><rect x="-4" y="0" width="8" height="7" fill="#3f3f46"/><polygon points="0,-16 -8,-2 8,-2" fill="#22c55e" opacity="0.85"/></g>}
              {/* Agents inside room */}
              {sp.agents.map(([ax,ay,ac],ai)=><IsoBot key={ai} x={ax} y={ay} color={ac} active={active}/>)}
              {/* Floating room badge */}
              <g transform="translate(-68,-52)">
                <rect width="136" height="20" rx="10" fill="#141419eb" stroke={active?'#34d399':isSelected?'#a1a1aa':'#2f2f3a'} strokeWidth="1"/>
                <circle cx="11" cy="10" r="6" fill="#23232c"/>
                <text x="11" y="13" textAnchor="middle" fill="#a1a1aa" fontSize="8" fontWeight="700">{sp.num}</text>
                <text x="21" y="13.5" fill="#f4f4f6" fontSize="8.5" fontWeight="600">{sp.name}</text>
                <text x="128" y="13.5" textAnchor="end" fill={done||active?'#6ee7b7':'#71717a'} fontSize="8.5" fontFamily="monospace">{p}%</text>
              </g>
            </g>;
          })}
        </svg>
      </div>

      <aside className="routine-inspector">
        <div className="inspector-block">
          <div className="inspector-label"><span>RUN</span><div className="inspector-head-actions"><small>{trackedRun?trackedRun.status:'idle'}</small><button type="button" className="soft-button inspector-new-btn" onClick={()=>setShowConfig(v=>!v)}>{showConfig?'Close':'+ New run'}</button></div></div>
          <div className="inspector-title">{activeProject?.title||'Select a project to run'}</div>
          <div className="inspector-bar-row">
            <div className="seg-bar">{Array.from({length:16},(_,i)=><i key={i} className={i<Math.round(pct/100*16)?'on':''}/>)}</div>
            <span>{pct}%</span>
          </div>
          {showConfig&&<div className="inspector-config-body" style={{marginTop:12,paddingTop:10,borderTop:'1px solid var(--studio-border)'}}>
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
              <textarea value={directions} onChange={e=>setDirections(e.target.value)} placeholder="Optional instructions saved before the routine starts."/>
            </label>
            <button className="primary light routine-start-btn" disabled={!selected||!desktop} onClick={start}>Start routine</button>
          </div>}
        </div>

        <div className="inspector-block">
          <div className="inspector-label"><span>WAITING ON YOU</span><small>{trackedRun?.status==='awaiting_voice'?1:0}</small></div>
          {trackedRun?.status==='awaiting_voice'&&activeProject
            ?<div className="waiting-row"><span>Voiceover needed to continue.</span><button className="soft-button" onClick={()=>onOpen(activeProject.id)}>Add voice</button></div>
            :<p className="muted small" style={{padding:0}}>Nothing.</p>}
        </div>

        <div className="inspector-block">
          <div className="inspector-label"><span>VIDEOS</span><small>{activeProject?1:0}</small></div>
          {activeProject
            ?<div className="inspector-video-row">
              <div><strong>{activeProject.title}</strong><small>{activeProject.style} · {activeProject.scene.shots.length} shots</small></div>
              <button className="soft-button" onClick={()=>onOpen(activeProject.id)}>Open</button>
            </div>
            :<p className="muted small" style={{padding:0}}>No active project selected.</p>}
        </div>

        <div className="inspector-block inspector-spaces" style={{borderBottom:0}}>
          <div className="inspector-label"><span>SPACES</span><small>{doneCount}/{spaces.length}</small></div>
          <div className="spaces-list">
            {spaces.map((sp,idx)=>{
              const p=stagePct(idx);
              const isOpen=expanded===sp.key;
              return <div key={sp.key} className={isOpen?'space-item open':'space-item'}>
                <button type="button" className="space-row" onClick={()=>setExpanded(isOpen?'':sp.key)}>
                  <span className="space-caret">{isOpen?'▾':'▸'}</span>
                  <span className="space-name">{sp.name}</span>
                  <span className="seg-bar mini">{Array.from({length:8},(_,i)=><i key={i} className={i<Math.round(p/100*8)?'on':''}/>)}</span>
                  <span className="space-pct">{p}%</span>
                </button>
                {isOpen&&<div className="space-subs">{sp.sub.map(s=><div key={s}><span>· {s}</span><small>{p===100?'done':p>0?'running':'queued'}</small></div>)}</div>}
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
        <p>Track, inspect research, or resume paused and interrupted routine runs.</p>
        <div className="memory-list">
          {runs.length?runs.map(run=>{const proj=projects.find(project=>project.id===run.project_id);return <div className="memory-item" key={run.id}><div><span>{proj?.title||run.project_id}</span><p>{run.status} · {Math.min(run.stage_index,spaces.length)}/{spaces.length} stages{run.error?` · ${run.error}`:''}</p></div><div className="routine-run-actions"><button className="soft-button" onClick={()=>onOpen(run.project_id)}>Open</button>{run.options.auto&&<button className="soft-button" onClick={()=>desktop?.routineResearch(run.project_id).then(value=>{setResearch(value);if(!value)setError('Research has not completed yet.');}).catch(e=>setError(e.message))}>Research</button>}{run.status==='awaiting_voice'&&proj?.voice_path&&<button className="primary light" onClick={()=>resume(run.id)}>Continue</button>}{['failed','interrupted'].includes(run.status)&&<button className="soft-button" onClick={()=>resume(run.id)}>Resume</button>}</div></div>;}):<p className="muted small">No routine runs yet. Click + New run above to start one.</p>}
        </div>
      </div>
    </div>
    {research&&<div className="settings-card" style={{marginTop:16}}><h3>Research for {research.concept.title}</h3><p>{research.concept.angle}</p><p>Search: {research.query}. Views per day are estimates, not a guarantee of virality.</p><div className="memory-list">{research.videos.map(video=><div className="memory-item" key={video.url}><div><span>{video.title} · {video.channel}</span><p>{video.views.toLocaleString()} views · ~{video.viewsPerDay.toLocaleString()} per day</p></div></div>)}</div></div>}
  </>;
}
