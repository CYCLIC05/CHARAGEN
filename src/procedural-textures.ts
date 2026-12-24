import * as THREE from 'three';

const cache=new Map<string,THREE.CanvasTexture>();

function canvasTexture(kind:string){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;
  if(kind.replace(/^floor-/,'')==='brick'){
    ctx.fillStyle='#d3b29a';ctx.fillRect(0,0,512,512);
    const colors=['#824d43','#96584a','#a36550','#75463f','#ad6d55'];
    for(let row=0;row<12;row++)for(let col=0;col<5;col++){
      const x=col*112+(row%2)*56+5,y=row*43+4,w=104,h=35;
      ctx.fillStyle=colors[(row*7+col*3)%colors.length];ctx.fillRect(x,y,w,h);
      ctx.fillStyle='rgba(255,224,194,.12)';ctx.fillRect(x+4,y+3,w-8,3);
      ctx.fillStyle='rgba(26,18,20,.12)';ctx.fillRect(x+4,y+h-4,w-8,3);
    }
  }else if(kind.replace(/^floor-/,'')==='wood'){
    ctx.fillStyle='#694a37';ctx.fillRect(0,0,512,512);
    for(let row=0;row<8;row++){
      const y=row*64;ctx.fillStyle=['#886044','#77533a','#93694a','#805a3e'][row%4];ctx.fillRect(0,y,512,61);
      for(let line=0;line<10;line++){const yy=y+7+line*5;ctx.fillStyle=line%3?'rgba(45,29,20,.12)':'rgba(222,177,123,.13)';ctx.fillRect(0,yy,512,1);}
      ctx.fillStyle='#49372c';ctx.beginPath();ctx.arc((row*89)%512,y+32,4,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='rgba(37,26,21,.75)';for(let row=1;row<8;row++)ctx.fillRect(0,row*64-2,512,4);
  }else if(kind.replace(/^floor-/,'')==='stone'){
    ctx.fillStyle='#303c3d';ctx.fillRect(0,0,512,512);
    for(let row=0;row<7;row++)for(let col=0;col<5;col++){
      const x=col*112+(row%2)*54+4,y=row*74+4;
      ctx.fillStyle=['#52605d','#5b6662','#485653','#64716b'][(row+col*2)%4];ctx.beginPath();ctx.ellipse(x+48,y+32,50,29,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='rgba(218,222,199,.08)';ctx.beginPath();ctx.ellipse(x+40,y+22,33,12,-.1,0,Math.PI*2);ctx.fill();
    }
  }else if(kind.replace(/^floor-/,'')==='snow'){
    const gradient=ctx.createLinearGradient(0,0,512,512);
    gradient.addColorStop(0,'#f5f8fa');gradient.addColorStop(.52,'#dbe5ed');gradient.addColorStop(1,'#eef3f6');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,512,512);
    let seed=1847;
    for(let i=0;i<3200;i++){
      seed=(seed*1664525+1013904223)>>>0;
      const x=seed%512;
      seed=(seed*1664525+1013904223)>>>0;
      const y=seed%512;
      const size=1+(seed%4);
      ctx.fillStyle=i%3?'rgba(122,151,174,.08)':'rgba(255,255,255,.48)';
      ctx.fillRect(x,y,size,size);
    }
    for(let row=0;row<16;row++){
      const y=19+row*31;
      ctx.fillStyle=row%2?'rgba(190,207,220,.12)':'rgba(255,255,255,.16)';
      ctx.fillRect(0,y,512,2);
    }
  }else{
    ctx.fillStyle='#687477';ctx.fillRect(0,0,512,512);
    for(let y=0;y<512;y+=3)for(let x=0;x<512;x+=3){ctx.fillStyle=(x+y)%2?'rgba(255,255,255,.025)':'rgba(0,0,0,.035)';ctx.fillRect(x,y,1,1);}
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;if(kind.startsWith('floor-'))texture.repeat.set(5,5);texture.anisotropy=4;texture.needsUpdate=true;return texture;
}

export function proceduralTexture(kind?:string){
  if(!kind)return undefined;
  let texture=cache.get(kind);if(!texture){texture=canvasTexture(kind);cache.set(kind,texture);}return texture;
}
