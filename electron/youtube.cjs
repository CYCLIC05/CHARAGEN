const crypto=require('node:crypto');
const http=require('node:http');
const fs=require('node:fs');

async function googleToken(params) {
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),signal:AbortSignal.timeout(30000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error_description||result.error||`Google OAuth returned ${response.status}`);return result;
}
async function connectYouTube(clientId,clientSecret,openBrowser) {
  if(!clientId)throw new Error('Add a YouTube desktop OAuth client ID in Settings.');
  const verifier=crypto.randomBytes(48).toString('base64url');
  const challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
  const state=crypto.randomBytes(24).toString('hex');
  const server=http.createServer();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  const redirect=`http://127.0.0.1:${server.address().port}`;
  const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:'code',scope:'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',access_type:'offline',prompt:'consent',state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
  try{
    const code=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('YouTube sign-in timed out.')),180000);
      server.on('request',(req,res)=>{
        const query=new URL(req.url,redirect).searchParams;
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
        if(query.get('state')!==state){res.end('Sign-in state mismatch. Return to Creatorize.');clearTimeout(timeout);reject(new Error('OAuth state mismatch.'));return;}
        if(query.get('error')){res.end('Sign-in cancelled. Return to Creatorize.');clearTimeout(timeout);reject(new Error(query.get('error')));return;}
        res.end('<!doctype html><title>Creatorize</title><body style="font-family:sans-serif;padding:40px">YouTube connected. Return to Creatorize.</body>');
        clearTimeout(timeout);resolve(query.get('code'));
      });
      Promise.resolve(openBrowser(url.toString())).catch(reject);
    });
    if(!code)throw new Error('Google returned no authorization code.');
    const tokens=await googleToken({client_id:clientId,client_secret:clientSecret||'',code,code_verifier:verifier,redirect_uri:redirect,grant_type:'authorization_code'});
    return {...tokens,expires_at:Date.now()+(tokens.expires_in||3600)*1000};
  }finally{server.close();}
}
async function accessToken(tokens,clientId,clientSecret,saveTokens) {
  if(tokens?.access_token&&tokens.expires_at>Date.now()+60000)return tokens.access_token;
  if(!tokens?.refresh_token)throw new Error('Connect your YouTube account in Settings.');
  const refreshed=await googleToken({client_id:clientId,client_secret:clientSecret||'',refresh_token:tokens.refresh_token,grant_type:'refresh_token'});
  const updated={...tokens,...refreshed,expires_at:Date.now()+(refreshed.expires_in||3600)*1000};
  saveTokens(updated);return updated.access_token;
}
async function youtubeChannel(token) {
  const response=await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(30000)});
  const data=await response.json();if(!response.ok)throw new Error(data.error?.message||'Could not read YouTube channel.');
  return (data.items||[]).map(x=>({
    id:x.id,
    title:x.snippet?.title||'YouTube channel',
    viewCount:Number(x.statistics?.viewCount||0),
    subscriberCount:x.statistics?.hiddenSubscriberCount?null:Number(x.statistics?.subscriberCount||0),
    videoCount:Number(x.statistics?.videoCount||0),
  }));
}
async function youtubeJson(url,token){
  const response=await fetch(url,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(30000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error?.message||`YouTube returned ${response.status}`);
  return result;
}
async function youtubeComments(videoId,token){
  const url=new URL('https://www.googleapis.com/youtube/v3/commentThreads');
  url.search=new URLSearchParams({part:'snippet',videoId,maxResults:'50',order:'relevance',textFormat:'plainText'}).toString();
  const data=await youtubeJson(url,token);
  return (data.items||[]).map(item=>({id:item.id,text:item.snippet?.topLevelComment?.snippet?.textDisplay||'',likes:item.snippet?.topLevelComment?.snippet?.likeCount||0,publishedAt:item.snippet?.topLevelComment?.snippet?.publishedAt||''}));
}
async function youtubeDiscoverVideos(query,token){
  const url=new URL('https://www.googleapis.com/youtube/v3/search');
  const after=new Date(Date.now()-90*86400000).toISOString();
  url.search=new URLSearchParams({part:'snippet',type:'video',q:String(query).slice(0,180),order:'viewCount',publishedAfter:after,maxResults:'25'}).toString();
  const found=(await youtubeJson(url,token)).items||[];
  const ids=found.map(item=>item.id?.videoId).filter(Boolean);if(!ids.length)return [];
  const info=new URL('https://www.googleapis.com/youtube/v3/videos');info.search=new URLSearchParams({part:'snippet,statistics',id:ids.join(',')}).toString();
  const videos=(await youtubeJson(info,token)).items||[];
  return videos.map(video=>({id:video.id,title:video.snippet?.title||'',channel:video.snippet?.channelTitle||'',publishedAt:video.snippet?.publishedAt||'',views:Number(video.statistics?.viewCount||0)}));
}
async function youtubeRecentVideos(input,token){
  let value=String(input||'').trim();if(!value)throw new Error('Enter a YouTube channel URL, handle, or channel ID.');
  if(/^https?:\/\//i.test(value)){
    const url=new URL(value);if(!['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname))throw new Error('Enter a youtube.com channel URL.');
    const parts=url.pathname.split('/').filter(Boolean);
    value=['channel','user'].includes(parts[0])?parts.slice(0,2).join('/'):parts[0]||'';
  }
  if(value==='c'||value.startsWith('c/'))throw new Error('Use this channel\'s @handle or channel ID URL.');
  const channelUrl=new URL('https://www.googleapis.com/youtube/v3/channels');
  const filter=value.startsWith('channel/')?{id:value.slice(8)}:value.startsWith('UC')?{id:value}:value.startsWith('user/')?{forUsername:value.slice(5)}:{forHandle:value.replace(/^@/,'')};
  channelUrl.search=new URLSearchParams({part:'snippet,contentDetails',...filter}).toString();
  const channel=(await youtubeJson(channelUrl,token)).items?.[0];
  if(!channel)throw new Error('YouTube channel not found.');
  const uploads=channel.contentDetails?.relatedPlaylists?.uploads;if(!uploads)throw new Error('Channel uploads playlist not available.');
  const listUrl=new URL('https://www.googleapis.com/youtube/v3/playlistItems');
  listUrl.search=new URLSearchParams({part:'snippet,contentDetails',playlistId:uploads,maxResults:'50'}).toString();
  const items=(await youtubeJson(listUrl,token)).items||[];
  const ids=items.map(item=>item.contentDetails?.videoId).filter(Boolean);
  if(!ids.length)return {channel:{id:channel.id,title:channel.snippet?.title||''},videos:[]};
  const videoUrl=new URL('https://www.googleapis.com/youtube/v3/videos');
  videoUrl.search=new URLSearchParams({part:'snippet,statistics',id:ids.join(',')}).toString();
  const videos=(await youtubeJson(videoUrl,token)).items||[];
  return {channel:{id:channel.id,title:channel.snippet?.title||''},videos:videos.map(video=>({id:video.id,title:video.snippet?.title||'',publishedAt:video.snippet?.publishedAt||'',views:Number(video.statistics?.viewCount||0),thumbnail:video.snippet?.thumbnails?.medium?.url||''}))};
}
async function youtubeAnalytics(videoId,token,startDate,endDate){
  const url=new URL('https://youtubeanalytics.googleapis.com/v2/reports');
  url.search=new URLSearchParams({ids:'channel==MINE',startDate,endDate,metrics:'views,estimatedMinutesWatched,averageViewDuration',dimensions:'video',filters:`video==${videoId}`}).toString();
  const summary=await youtubeJson(url,token);
  const retentionUrl=new URL('https://youtubeanalytics.googleapis.com/v2/reports');
  retentionUrl.search=new URLSearchParams({ids:'channel==MINE',startDate,endDate,metrics:'audienceWatchRatio',dimensions:'elapsedVideoTimeRatio',filters:`video==${videoId}`}).toString();
  const retention=await youtubeJson(retentionUrl,token);
  return {summary:summary.rows?.[0]||null,retention:retention.rows||[]};
}
async function youtubeChannelAnalytics(channelId,token,startDate,endDate){
  const report=async({metrics,dimensions,sort,maxResults})=>{
    const url=new URL('https://youtubeanalytics.googleapis.com/v2/reports');
    const params={ids:`channel==${channelId}`,startDate,endDate,metrics};
    if(dimensions)params.dimensions=dimensions;
    if(sort)params.sort=sort;
    if(maxResults)params.maxResults=String(maxResults);
    url.search=new URLSearchParams(params).toString();
    return youtubeJson(url,token);
  };
  const [totals,daily,ranked]=await Promise.all([
    report({metrics:'views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost'}),
    report({metrics:'views,subscribersGained,subscribersLost',dimensions:'day',sort:'day'}),
    report({metrics:'views,estimatedMinutesWatched',dimensions:'video',sort:'-views',maxResults:5}),
  ]);
  const rows=ranked.rows||[];
  const ids=rows.map(row=>String(row[0]||'')).filter(Boolean);
  let titleById=new Map();
  if(ids.length){
    const url=new URL('https://www.googleapis.com/youtube/v3/videos');
    url.search=new URLSearchParams({part:'snippet',id:ids.join(',')}).toString();
    const videos=(await youtubeJson(url,token)).items||[];
    titleById=new Map(videos.map(video=>[video.id,video.snippet?.title||'Untitled video']));
  }
  const summary=totals.rows?.[0]||[];
  return {
    startDate,
    endDate,
    summary:{
      views:Number(summary[0]||0),
      watchMinutes:Number(summary[1]||0),
      averageViewSeconds:Number(summary[2]||0),
      subscribersGained:Number(summary[3]||0),
      subscribersLost:Number(summary[4]||0),
    },
    daily:(daily.rows||[]).map(row=>({
      date:String(row[0]||''),
      views:Number(row[1]||0),
      subscribersGained:Number(row[2]||0),
      subscribersLost:Number(row[3]||0),
    })),
    topVideos:rows.map(row=>({
      id:String(row[0]||''),
      title:titleById.get(String(row[0]||''))||'Video',
      views:Number(row[1]||0),
      watchMinutes:Number(row[2]||0),
    })),
  };
}
async function setYouTubeThumbnail(videoId,file,token){
  if(!file||!fs.existsSync(file))throw new Error('Generate a thumbnail before uploading it.');
  const url=`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`;
  const response=await fetch(url,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'image/png'},body:fs.readFileSync(file),signal:AbortSignal.timeout(120000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error?.message||`YouTube thumbnail upload failed: ${response.status}`);
  return result;
}
async function scheduleYouTubeVideo(videoId,at,token){
  const date=new Date(at);if(!Number.isFinite(date.getTime())||date.getTime()<Date.now()+60000)throw new Error('Choose a future publish date.');
  const response=await fetch('https://www.googleapis.com/youtube/v3/videos?part=status',{method:'PUT',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({id:videoId,status:{privacyStatus:'private',publishAt:date.toISOString()}}),signal:AbortSignal.timeout(30000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error?.message||`YouTube scheduling failed: ${response.status}`);
  return result;
}
async function publishYouTubeVideo(videoId,token){
  const response=await fetch('https://www.googleapis.com/youtube/v3/videos?part=status',{method:'PUT',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({id:videoId,status:{privacyStatus:'public'}}),signal:AbortSignal.timeout(30000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error?.message||`YouTube publish failed: ${response.status}`);
  return result;
}
async function uploadYouTube(file,token,metadata,sessionFile,onProgress=()=>{}) {
  if(!fs.existsSync(file))throw new Error('Export a video before uploading.');
  const total=fs.statSync(file).size,mime=file.toLowerCase().endsWith('.webm')?'video/webm':'video/mp4';
  let session;
  if(fs.existsSync(sessionFile)){
    try{session=JSON.parse(fs.readFileSync(sessionFile,'utf8'));if(session.file!==file||session.total!==total)session=null;}catch{session=null;}
  }
  if(!session){
    const body=JSON.stringify({snippet:{title:String(metadata.title||'Untitled video').slice(0,100),description:String(metadata.description||'').slice(0,5000),categoryId:'22'},status:{privacyStatus:['private','unlisted','public'].includes(metadata.privacyStatus)?metadata.privacyStatus:'private',selfDeclaredMadeForKids:false}});
    const response=await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Length':String(total),'X-Upload-Content-Type':mime},body,signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw new Error(`YouTube upload setup failed: ${(await response.text()).slice(0,400)}`);
    const url=response.headers.get('location');if(!url)throw new Error('YouTube did not return an upload URL.');
    session={url,file,total};fs.writeFileSync(sessionFile,JSON.stringify(session),{mode:0o600});
  }
  let offset=0;
  const status=await fetch(session.url,{method:'PUT',headers:{Authorization:`Bearer ${token}`,'Content-Length':'0','Content-Range':`bytes */${total}`},signal:AbortSignal.timeout(30000)});
  if(status.status===308){const range=status.headers.get('range');offset=range?Number(range.split('-').pop())+1:0;}
  else if(status.ok){const result=await status.json();fs.rmSync(sessionFile,{force:true});return result;}
  else if(status.status===404){fs.rmSync(sessionFile,{force:true});throw new Error('The upload session expired. Try uploading again.');}
  else throw new Error(`YouTube upload status failed: ${(await status.text()).slice(0,400)}`);
  const handle=await fs.promises.open(file,'r');
  try{
    const chunkSize=8*1024*1024;
    while(offset<total){
      const length=Math.min(chunkSize,total-offset),buffer=Buffer.allocUnsafe(length);
      const {bytesRead}=await handle.read(buffer,0,length,offset);
      const response=await fetch(session.url,{method:'PUT',headers:{Authorization:`Bearer ${token}`,'Content-Type':mime,'Content-Length':String(bytesRead),'Content-Range':`bytes ${offset}-${offset+bytesRead-1}/${total}`},body:buffer.subarray(0,bytesRead),signal:AbortSignal.timeout(120000)});
      if(response.status===308){const range=response.headers.get('range');offset=range?Number(range.split('-').pop())+1:offset+bytesRead;onProgress(offset/total);continue;}
      if(!response.ok)throw new Error(`YouTube upload failed: ${(await response.text()).slice(0,400)}`);
      const result=await response.json();fs.rmSync(sessionFile,{force:true});onProgress(1);return result;
    }
  }finally{await handle.close();}
  throw new Error('Upload ended without a YouTube response.');
}
module.exports={connectYouTube,accessToken,youtubeChannel,youtubeChannelAnalytics,youtubeRecentVideos,youtubeDiscoverVideos,youtubeComments,youtubeAnalytics,setYouTubeThumbnail,scheduleYouTubeVideo,publishYouTubeVideo,uploadYouTube};
