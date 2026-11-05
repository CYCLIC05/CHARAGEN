import {useState} from 'react';
import type {DesktopApi,Project} from './types';

type Insights={comments:{id:string;text:string;likes:number;publishedAt:string}[];analytics:{summary:unknown[]|null;retention:number[][]}};
export default function ChannelInsights({desktop,projects}:{desktop:DesktopApi|undefined;projects:Project[]}){
  const published=projects.filter(project=>project.youtube_id);
  const [id,setId]=useState(''),[data,setData]=useState<Insights|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const load=async(projectId:string)=>{
    setId(projectId);setData(null);setError('');if(!projectId||!desktop)return;
    setLoading(true);try{setData(await desktop.youtubeInsights(projectId));}catch(e){setError((e as Error).message);}finally{setLoading(false);}
  };
  const points=data?.analytics.retention||[];
  const polyline=points.map(row=>`${Number(row[0])*600},${120-Math.min(1.5,Math.max(0,Number(row[1])))*80}`).join(' ');
  return <div className="settings-card" style={{maxWidth:900,marginTop:20}}><h3>YouTube insights</h3><p>View recent performance, audience retention, and comments for a published project.</p><select className="select" value={id} onChange={e=>load(e.target.value)} disabled={!desktop||!published.length}><option value="">Select an uploaded video</option>{published.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select>{loading&&<p>Loading YouTube data…</p>}{error&&<p>{error}</p>}{data&&<><p>Views: {String(data.analytics.summary?.[1]??'—')} · Minutes watched: {String(data.analytics.summary?.[2]??'—')} · Average view duration: {String(data.analytics.summary?.[3]??'—')} seconds</p><h3>Audience retention</h3>{points.length?<svg viewBox="0 0 600 130" role="img" aria-label="Audience retention graph" style={{width:'100%',maxWidth:600,background:'#121915',borderRadius:8,marginTop:10}}><polyline fill="none" stroke="#a7d9b3" strokeWidth="3" points={polyline}/></svg>:<p>No retention data available yet.</p>}<h3 style={{marginTop:18}}>Comments</h3>{data.comments.length?data.comments.slice(0,20).map(comment=><p key={comment.id}>{comment.text} <small>{comment.likes} likes</small></p>):<p>No comments available.</p>}</>}</div>;
}
