'use strict';

// A transparent discovery signal, not a prediction that a video is viral.
function rankVideos(videos, now=Date.now()) {
  return videos.flatMap(video=>{
    const date=Date.parse(video.publishedAt), views=Number(video.views);
    if(!video.id||!video.title||!Number.isFinite(date)||date>now||!Number.isFinite(views)||views<0)return [];
    const ageDays=Math.max(1,(now-date)/86400000);
    return [{id:String(video.id),title:String(video.title),channel:String(video.channel||''),publishedAt:video.publishedAt,views,viewsPerDay:Math.round(views/ageDays),url:`https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`}];
  }).sort((a,b)=>b.viewsPerDay-a.viewsPerDay).slice(0,12);
}
function rankBalancedVideos(channelVideos,discovered,now=Date.now()) {
  const selected=rankVideos(channelVideos,now).slice(0,6),seen=new Set(selected.map(v=>v.id));
  for(const video of rankVideos(discovered,now))if(!seen.has(video.id)&&selected.length<12){selected.push(video);seen.add(video.id);}
  return selected.sort((a,b)=>b.viewsPerDay-a.viewsPerDay);
}
function researchPrompt(style,niche,videos){
  return `Suggest one original animation video concept for style ${style} and subject ${niche}. The following public videos are a small search sample, ranked by estimated views per day; this is not proof of virality. Use them only to identify broad audience interests. Do not copy titles, stories, scripts, characters, footage or specific scenes. Return only JSON with nonempty string fields title and angle. Avoid asserting unverified facts.\n${JSON.stringify(videos)}`;
}
function parseConcept(text,videos=[]){
  const clean=String(text).trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  let value;try{value=JSON.parse(clean);}catch{throw new Error('The research assistant did not return a valid topic. Try again.');}
  if(typeof value.title!=='string'||!value.title.trim()||typeof value.angle!=='string'||!value.angle.trim())throw new Error('The researched topic is incomplete. Try again.');
  const title=value.title.trim().slice(0,180),normal=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  if(videos.some(video=>normal(video.title)===normal(title)))throw new Error('The suggested title duplicates a researched video. Try again.');
  return {title,angle:value.angle.trim().slice(0,2000)};
}
module.exports={rankVideos,rankBalancedVideos,researchPrompt,parseConcept};
