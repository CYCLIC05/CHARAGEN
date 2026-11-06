// Seekable, procedural graphics for original arcade and editorial specimens.
export type GraphicShot = {title:string;duration:number;text:string;number?:string;kind?:'title'|'counter'|'card';visual?:'garden'|'seed'|'clock'|'money'|'abstract';words?:{text:string;start:number;end:number}[]};
export type GraphicScene = {kit:'graphics';style:'arcade-motiongraphics'|'motion-graphics-v3';shots:GraphicShot[]};

function shotAt(scene:GraphicScene,time:number) {
  let offset=0;
  for(const shot of scene.shots){if(time<offset+shot.duration)return {shot,local:Math.max(0,time-offset)};offset+=shot.duration;}
  return {shot:scene.shots[scene.shots.length-1],local:0};
}
function lines(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,maxWidth:number,lineHeight:number){
  let line='',row=0;
  for(const word of text.split(/\s+/)){const next=line?`${line} ${word}`:word;if(line&&ctx.measureText(next).width>maxWidth){ctx.fillText(line,x,y+row++*lineHeight,maxWidth);line=word;}else line=next;}
  if(line)ctx.fillText(line,x,y+row*lineHeight,maxWidth);
}
function ease(t:number){return 1-Math.pow(1-Math.max(0,Math.min(1,t)),3);}

export function drawGraphics(ctx:CanvasRenderingContext2D,scene:GraphicScene,time:number,width:number,height:number){
  const {shot,local}=shotAt(scene,time);if(!shot)return;
  ctx.save();ctx.setTransform(width/720,0,0,height/1280,0,0);ctx.clearRect(0,0,720,1280);
  const entrance=ease(local/0.5);
  if(scene.style==='arcade-motiongraphics'){
    ctx.fillStyle='#111d3c';ctx.fillRect(0,0,720,1280);
    ctx.strokeStyle='#223457';ctx.lineWidth=2;for(let x=0;x<720;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,1280);ctx.stroke();}for(let y=0;y<1280;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(720,y);ctx.stroke();}
    ctx.fillStyle='#e9f5ec';ctx.font='bold 30px monospace';ctx.textAlign='left';ctx.fillText('STORY MODE',40,72);ctx.textAlign='right';ctx.fillStyle='#ffd55c';ctx.fillText(`★ ${String(Math.floor((time/Math.max(1,scene.shots.reduce((a,s)=>a+s.duration,0)))*100)).padStart(2,'0')}`,680,72);
    ctx.fillStyle='#2c4364';ctx.fillRect(40,95,250,22);ctx.fillStyle='#f8784c';ctx.fillRect(44,99,242*Math.min(1,time/Math.max(1,scene.shots.reduce((a,s)=>a+s.duration,0))),14);
    ctx.textAlign='center';ctx.font='bold 60px monospace';ctx.fillStyle='#ffe3a4';lines(ctx,shot.text.toUpperCase(),360,245,620,76);
    // Original geometric illustrations; unspecified topics use a neutral graphic.
    const y=440+Math.round((1-entrance)*64/16)*16;
    if(shot.visual==='garden'){
    ctx.fillStyle='#9d614a';ctx.fillRect(216,y+256,288,64);ctx.fillRect(248,y+320,224,64);
    ctx.fillStyle='#55c99a';ctx.fillRect(344,y+112,32,160);ctx.fillRect(280,y+160,64,32);ctx.fillRect(376,y+192,64,32);
    ctx.fillStyle='#f8c85e';ctx.fillRect(312,y+32,96,96);ctx.fillStyle='#fa7c65';ctx.fillRect(328,y,64,32);ctx.fillRect(328,y+128,64,32);ctx.fillRect(280,y+48,32,64);ctx.fillRect(408,y+48,32,64);
    }else if(shot.visual==='seed'){
      ctx.fillStyle='#9d614a';ctx.fillRect(216,y+256,288,64);ctx.fillRect(248,y+320,224,64);ctx.fillStyle='#f8c85e';ctx.fillRect(328,y+192,64,64);
    }else if(shot.visual==='clock'){
      ctx.fillStyle='#f8c85e';ctx.fillRect(232,y+48,256,256);ctx.fillStyle='#111d3c';ctx.fillRect(264,y+80,192,192);ctx.fillStyle='#f8c85e';ctx.fillRect(344,y+112,32,96);ctx.fillRect(344,y+192,80,32);
    }else if(shot.visual==='money'){
      ctx.fillStyle='#f8c85e';ctx.fillRect(248,y+64,224,224);ctx.fillStyle='#a96a39';ctx.fillRect(280,y+96,160,160);ctx.fillStyle='#f8c85e';ctx.font='bold 110px monospace';ctx.fillText('$',360,y+215);
    }else{
      ctx.fillStyle='#54c6ba';ctx.fillRect(248,y+80,224,224);ctx.fillStyle='#111d3c';ctx.fillRect(280,y+112,160,160);ctx.fillStyle='#f8c85e';ctx.fillRect(328,y+160,64,64);
    }
    ctx.fillStyle='#fff2c7';ctx.font='bold 90px monospace';ctx.fillText((shot.number||'').slice(0,12),360,1020);
    ctx.font='bold 25px monospace';ctx.fillStyle='#8db4c8';ctx.fillText('STORY IN PROGRESS',360,1180);
  }else{
    ctx.fillStyle=shot.kind==='counter'?'#db816a':'#efede5';ctx.fillRect(0,0,720,1280);
    ctx.fillStyle='#202426';ctx.font='bold 22px sans-serif';ctx.textAlign='left';ctx.fillText('STORY / NOTES',50,70);ctx.textAlign='right';ctx.fillText('01',670,70);
    ctx.strokeStyle='#20242655';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(50,92);ctx.lineTo(670,92);ctx.stroke();
    ctx.save();ctx.translate(0,(1-entrance)*45);ctx.textAlign='left';ctx.fillStyle='#202426';ctx.font='900 75px sans-serif';lines(ctx,shot.text.toUpperCase(),50,210,620,90);ctx.restore();
    ctx.fillStyle='#272d30';ctx.fillRect(60,490,600,440);ctx.fillStyle='#e7d4ad';ctx.fillRect(82,512,556,396);ctx.strokeStyle='#7b817b';for(let y=555;y<850;y+=32){ctx.beginPath();ctx.moveTo(120,y);ctx.lineTo(600,y);ctx.stroke();}
    ctx.fillStyle='#d36e50';ctx.fillRect(120,680,Math.round(390*entrance),24);
    if(shot.number){ctx.fillStyle='#202426';ctx.font='900 105px sans-serif';ctx.textAlign='center';ctx.fillText(shot.number,360,1080);}
    ctx.fillStyle='#4e5956';ctx.textAlign='left';ctx.font='22px monospace';ctx.fillText('AN ORIGINAL VISUAL STORY',50,1210);
  }
  ctx.restore();
}
