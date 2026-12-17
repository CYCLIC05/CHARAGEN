const {test}=require('node:test');
const assert=require('node:assert/strict');
const {youtubeChannel,youtubeChannelAnalytics}=require('./youtube.cjs');

const response=body=>({ok:true,json:async()=>body});

test('reads channel lifetime totals and preserves hidden subscriber counts',async()=>{
  const originalFetch=global.fetch;
  global.fetch=async()=>response({items:[
    {id:'UCvisible',snippet:{title:'Visible channel'},statistics:{viewCount:'1200',subscriberCount:'45',videoCount:'9'}},
    {id:'UChidden',snippet:{title:'Hidden channel'},statistics:{viewCount:'8',subscriberCount:'0',videoCount:'1',hiddenSubscriberCount:true}},
  ]});
  try{
    assert.deepEqual(await youtubeChannel('token'),[
      {id:'UCvisible',title:'Visible channel',viewCount:1200,subscriberCount:45,videoCount:9},
      {id:'UChidden',title:'Hidden channel',viewCount:8,subscriberCount:null,videoCount:1},
    ]);
  }finally{global.fetch=originalFetch;}
});

test('returns channel totals, daily views, and titled top videos for the requested channel',async()=>{
  const originalFetch=global.fetch;
  const requests=[];
  global.fetch=async(input)=>{
    const url=new URL(input);
    requests.push(url);
    if(url.hostname==='youtubeanalytics.googleapis.com'){
      if(url.searchParams.get('dimensions')==='day')return response({rows:[['2026-12-01',10,2,1]]});
      if(url.searchParams.get('dimensions')==='video')return response({rows:[['video-1',7,30]]});
      return response({rows:[[10,30,18,2,1]]});
    }
    return response({items:[{id:'video-1',snippet:{title:'A recent upload'}}]});
  };
  try{
    const data=await youtubeChannelAnalytics('UCchannel','token','2026-12-01','2026-12-28');
    assert.deepEqual(data,{
      startDate:'2026-12-01',
      endDate:'2026-12-28',
      summary:{views:10,watchMinutes:30,averageViewSeconds:18,subscribersGained:2,subscribersLost:1},
      daily:[{date:'2026-12-01',views:10,subscribersGained:2,subscribersLost:1}],
      topVideos:[{id:'video-1',title:'A recent upload',views:7,watchMinutes:30}],
    });
    assert.ok(requests.filter(url=>url.hostname==='youtubeanalytics.googleapis.com').every(url=>url.searchParams.get('ids')==='channel==UCchannel'));
  }finally{global.fetch=originalFetch;}
});
