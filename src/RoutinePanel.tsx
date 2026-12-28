import {useEffect,useState} from 'react';
import {FolderOpen} from './icons';
import type {CreateInput,DesktopApi,Project,RoutineRun} from './types';

type SpaceDef={key:string;num:number;name:string;sub:string[]};

const spaces:SpaceDef[]=[
  {key:'manager',num:1,name:'Desk Lead',sub:['Watching the hand-offs']},
  {key:'script',num:2,name:'Script',sub:['Research','Draft narration']},
  {key:'assets',num:3,name:'Assets',sub:['Cast & props','Voiceover']},
  {key:'audio',num:4,name:'Audio',sub:['Voice maker','SFX designer','Music','Mix engineer']},
  {key:'build',num:5,name:'Video',sub:['Shot plan','Scene build']},
  {key:'review',num:6,name:'Review Board',sub:['Frame check','Source check']},
  {key:'pack',num:7,name:'Packaging',sub:['Title & cover']},
  {key:'render',num:8,name:'Publishing',sub:['Render MP4','Schedule']},
  {key:'insights',num:9,name:'Analytics',sub:['Retention & comments']},
];

const phases=[
  {name:'Plan',sub:'Direction & preparation',keys:['manager','script','assets']},
  {name:'Produce',sub:'Audio, scenes & review',keys:['audio','build','review']},
  {name:'Publish',sub:'Packaging & learning',keys:['pack','render','insights']},
];

export default function RoutinePanel({desktop,projects,onOpen,onCreate}:{desktop:DesktopApi|undefined;projects:Project[];onOpen:(id:string)=>void;onCreate:(input:CreateInput)=>void}){
  const [selected,setSelected]=useState(''),[runs,setRuns]=useState<RoutineRun[]>([]),[error,setError]=useState(''),[quality,setQuality]=useState('Standard'),[directions,setDirections]=useState('');
  const [research,setResearch]=useState<Awaited<ReturnType<DesktopApi['routineResearch']>>>(null);
  const [channelUrl,setChannelUrl]=useState(''),[finding,setFinding]=useState(false),[topics,setTopics]=useState<{title:string;angle:string;reason:string}[]>([]),[source,setSource]=useState('');
  const [expanded,setExpanded]=useState<string>('audio'),[showConfig,setShowConfig]=useState(false);
  useEffect(()=>{if(!desktop)return;const refresh=()=>desktop.listRoutines().then(setRuns).catch(e=>setError(e.message));refresh();const stop=desktop.onChange(event=>{if(event.type==='routine')refresh();});return stop;},[desktop]);
  const start=async()=>{if(!desktop||!selected)return;setError('');try{await desktop.update(selected,{quality,directions});const run=await desktop.startRoutine(selected,{quality,concurrency:2,failurePolicy:'stop'});setRuns(prev=>[run,...prev]);setShowConfig(false);}catch(e){setError((e as Error).message);}};
  const resume=async(id:number)=>{if(!desktop)return;setError('');try{await desktop.resumeRoutine(id);}catch(e){setError((e as Error).message);}};
  const findTopics=async()=>{if(!desktop||!channelUrl.trim())return;setError('');setFinding(true);try{const result=await desktop.findTopics(channelUrl.trim());setTopics(result.topics);setSource(result.channel.title);}catch(e){setError((e as Error).message);}finally{setFinding(false);}};
  const createTopic=(topic:{title:string;angle:string})=>onCreate({title:topic.title,topic:topic.title,style:'3D Cartoon Shorts',quality:'Standard',duration:1,channel:source,directions:topic.angle,script:'',format:'vertical'});
  const trackedRun=(selected?runs.find(r=>r.project_id===selected):runs[0])||null;
  const activeProject=projects.find(p=>p.id===(selected||trackedRun?.project_id))||projects[0]||null;
  const doneCount=trackedRun?Math.min(trackedRun.stage_index,spaces.length):0;
  const pct=Math.round((doneCount/spaces.length)*100);
  const stagePct=(idx:number)=>!trackedRun?0:idx<trackedRun.stage_index?100:idx===trackedRun.stage_index&&trackedRun.status==='running'?45:0;
  const stageState=(idx:number)=>{
    if(!trackedRun)return 'ready';
    if(idx<trackedRun.stage_index||trackedRun.status==='complete')return 'complete';
    if(idx===trackedRun.stage_index){
      if(trackedRun.status==='running')return 'running';
      if(trackedRun.status==='failed')return 'failed';
      if(trackedRun.status==='awaiting_voice')return 'waiting';
    }
    return 'queued';
  };

  return <>
    <header className="page-header compact-header">
      <div><p className="eyebrow">WORKSPACE / AUTOMATION</p><h1>Pipelines</h1></div>
      <button type="button" className="soft-button" onClick={()=>setShowConfig(v=>!v)}>{showConfig?'Close run setup':'+ New run'}</button>
    </header>

    <div className="routine-studio">
      <div className="routine-board" aria-label="Pipeline stages in production order">
        {phases.map((phase,index)=><section className="routine-phase" key={phase.name}>
          <header className="routine-phase-head"><span>0{index+1}</span><div><strong>{phase.name}</strong><small>{phase.sub}</small></div></header>
          <div className="routine-phase-stages">
            {phase.keys.map(key=>{
              const stage=spaces.find(item=>item.key===key)!;
              const state=stageState(stage.num-1);
              return <button type="button" className="routine-stage-card" data-state={state} key={key} onClick={()=>setExpanded(key)}>
                <span className="routine-stage-number">{String(stage.num).padStart(2,'0')}</span>
                <span className="routine-stage-copy"><strong>{stage.name}</strong><small>{stage.sub.join(' · ')}</small></span>
                <span className="routine-stage-state">{state==='ready'?'Ready':state==='complete'?'Done':state==='running'?'Running':state==='waiting'?'Waiting':state==='failed'?'Failed':'Queued'}</span>
              </button>;
            })}
          </div>
        </section>)}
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
