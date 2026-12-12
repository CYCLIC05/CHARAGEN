// Pure shared sampling: preview, export and local checks agree at every seek.
export function positionAt(character, time) {
  const p = [...character.position];
  for (const move of character.moves || []) {
    if (time < move.at) break;
    const u = Math.max(0, Math.min(1, (time - move.at) / Math.max(.001, move.over)));
    for (let i = 0; i < 3; i++) p[i] += (move.to[i] - p[i]) * u;
    if (u < 1) break;
  }
  return p;
}
export function cameraForShot(flat, time) {
  const c = flat.direction || {on:[],view:'wide',move:'hold',duration:1};
  const subjects = (flat.characters || []).filter(x => c.on.includes(x.id));
  const points = subjects.map(x => positionAt(x, time));
  const centre = points.length ? points[0].map((_, i) => points.reduce((n,p) => n+p[i],0)/points.length) : [0,0,0];
  const spread = points.length ? Math.max(...points.map(p => Math.hypot(p[0]-centre[0],p[2]-centre[2]))) : 0;
  const grounded = subjects.length > 0 && subjects.every(x => x.pose === 'lie' || x.pose === 'ground-sit');
  const y = grounded ? (c.view === 'close' ? 1.02 : .72) : c.view === 'close' ? 1.48 : 1.02;
  const lying = subjects.length > 0 && subjects.every(x => x.pose === 'lie');
  const target = [centre[0], centre[1]+y, centre[2]-(lying?.75:0)];
  const height = {wide:4.1,medium:2.7,close:1.45,low:3.1,side:3.2,overhead:3.2}[c.view] || 2.7;
  const fov = 44, distance = Math.max(height, (spread*2+(c.view==='close'?.8:1.3))/(9/16)) / (2*Math.tan(fov*Math.PI/360));
  const push = c.move === 'push' ? 1 - .075*Math.max(0,Math.min(1,time/Math.max(.01,c.duration))) : 1;
  const d = distance*push;
  const angle = c.view === 'side' ? (c.yaw || 1.1) : c.yaw || 0;
  const position = c.view === 'overhead' ? [target[0],d,target[2]+.12] :
    [target[0]+Math.sin(angle)*d,c.view === 'low' ? .48 : y+.28,target[2]+Math.cos(angle)*d];
  // Hold/push retain the initial location; track follows translation exactly.
  if(c.move !== 'track' && time !== 0){
    const initial = cameraForShot(flat,0);
    const delta = target.map((v,i)=>v-initial.target[i]);
    for(let i=0;i<3;i++){target[i]-=delta[i];position[i]-=delta[i];}
  }
  return {position,target,fov};
}
