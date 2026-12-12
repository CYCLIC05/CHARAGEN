const {test}=require('node:test');const assert=require('node:assert/strict');
const {rankVideos,rankBalancedVideos,parseConcept,researchPrompt}=require('./auto-research.cjs');
test('ranks actual recent data by views per day and excludes unusable entries',()=>{
 const now=Date.parse('2026-11-07T00:00:00Z');const data=[{id:'old',title:'Old',views:900,publishedAt:'2026-10-08T00:00:00Z'},{id:'new',title:'New',views:100,publishedAt:'2026-11-06T00:00:00Z'},{id:'bad',title:'Bad',views:50,publishedAt:'invalid'}];
 const ranked=rankVideos(data,now);assert.deepEqual(ranked.map(x=>x.id),['new','old']);assert.equal(ranked[0].viewsPerDay,100);assert.match(ranked[0].url,/youtube\.com/);
});
test('preserves named-channel samples and avoids duplicate videos',()=>{
 const now=Date.parse('2026-11-07T00:00:00Z'),item=(id,views)=>({id,title:id,views,publishedAt:'2026-11-06T00:00:00Z'});
 const videos=rankBalancedVideos([item('channel',1)],[item('channel',1),...Array.from({length:20},(_,i)=>item(`other${i}`,1000-i))],now);
 assert.equal(videos.length,12);assert.equal(videos.filter(v=>v.id==='channel').length,1);
});
test('requires an explicit concept and instructs originality',()=>{
 assert.deepEqual(parseConcept('```json\n{"title":"A new idea","angle":"An original story"}\n```'),{title:'A new idea',angle:'An original story'});
 assert.throws(()=>parseConcept('{"title":""}'),/incomplete/);assert.throws(()=>parseConcept('none'),/valid topic/);
 assert.throws(()=>parseConcept('{"title":"THE original idea!","angle":"A story"}',[{title:'The Original Idea'}]),/duplicates/);
 assert.match(researchPrompt('arcade','games',[]),/Do not copy/);
});
