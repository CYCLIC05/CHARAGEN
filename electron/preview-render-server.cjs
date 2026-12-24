// Developer preview/export harness using the already installed browser and the app's actual renderer.
// node electron/preview-render-server.cjs <scene.json> <outDir> [port]
// Open the printed local URL. Rendering writes only into outDir. No AI or browser security changes.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const [file, output, port = '4318'] = process.argv.slice(2);
const scene = JSON.parse(fs.readFileSync(file, 'utf8'));
const out = path.resolve(output), dist = path.resolve(__dirname, '../dist');
fs.mkdirSync(path.join(out, 'frames'), { recursive: true });
const token = crypto.randomBytes(16).toString('hex');
let status = { state: 'waiting', frames: 0 }, encoding = false;
const html = mode => `<!doctype html><html><head><title>Creatorize Renderer Preview</title><style>body{margin:0;background:#10121b;color:#edf0f8;font:16px Arial;text-align:center}h1{font-size:20px;margin:16px}iframe{width:450px;height:800px;border:0;max-height:85vh}#status{margin:10px}</style></head><body><h1>Scene frame preview</h1><div id="status">Loading the renderer…</div><iframe src="/render.html"></iframe><script>
const scene=${JSON.stringify(scene).replace(/</g, '\\u003c')};
const token=${JSON.stringify(token)}, mode=${JSON.stringify(mode)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const iframe=document.querySelector('iframe');let w;
 for(let i=0;i<300;i++){w=iframe.contentWindow;if(w?.creatorizeRenderReady)break;await sleep(100);}
 if(!w?.creatorizeRenderReady)throw new Error('Renderer could not start.');
 w.setCreatorizeScene(scene);w.setCreatorizeCaptions(scene.captions||[],true);w.setCreatorizeLook({ink:true,grade:true,shadows:true,fog:true});
 w.document.querySelector('canvas').style.cssText='width:100%;height:auto;display:block';
 const duration=scene.shots.reduce((sum,shot)=>sum+Number(shot.duration||0),0),fps=30,totalFrames=Math.ceil(duration*fps);
 const times=mode==='video'?Array.from({length:totalFrames},(_,i)=>Math.min(duration-0.001,i/fps)):Array.from({length:9},(_,i)=>duration*(i+.5)/9);
 for(let i=0;i<times.length;i++){
  const time=times[i],data=await w.renderCreatorizeFrame(time,'jpeg');
  const response=await fetch('/'+token+'/frame/'+(mode==='video'?i:Math.round(time*1000)),{method:'POST',headers:{'Content-Type':'text/plain'},body:data});
  if(!response.ok)throw new Error(await response.text());
  document.getElementById('status').textContent='Rendering '+(i+1)+' / '+times.length;
  await sleep(5);
 }
 await fetch('/'+token+'/done?mode='+mode,{method:'POST'});
 document.getElementById('status').textContent=mode==='video'?'Frames complete. Saving the MP4…':'Frames ready for inspection.';
})().catch(async e=>{document.getElementById('status').textContent=e.message;await fetch('/'+token+'/error',{method:'POST',body:e.stack||e.message});});
</script></body></html>`;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/status') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(status)); return; }
    if (url.pathname === `/${token}`) { res.setHeader('Content-Type', 'text/html'); res.end(html(url.searchParams.get('mode') === 'video' ? 'video' : 'frames')); return; }
    if (req.method === 'POST' && url.pathname.startsWith(`/${token}/`)) {
      const chunks = []; let size = 0;
      for await (const b of req) { size += b.length; if (size > 8e6) throw new Error('Frame too large'); chunks.push(b); }
      const body = Buffer.concat(chunks).toString(), match = new RegExp(`^/${token}/frame/(\\d{1,6})$`).exec(url.pathname);
      if (match) {
        if (!body.startsWith('data:image/jpeg;base64,')) throw new Error('Expected JPEG');
        const id = Number(match[1]);
        fs.writeFileSync(path.join(out, 'frames', `frame-${String(id).padStart(6, '0')}.jpg`), Buffer.from(body.split(',')[1], 'base64'));
        status = { state: 'rendering', frames: status.frames + 1, last: id };
        if (id % 30 === 0) console.log(JSON.stringify(status));
      } else if (url.pathname.endsWith('/error')) { status = { state: 'error', message: body }; console.error(body); }
      else if (url.pathname.endsWith('/done')) {
        status.state = 'frames-ready'; console.log(JSON.stringify(status));
        if (url.searchParams.get('mode') === 'video' && !encoding) {
          encoding = true; status.state = 'encoding';
          const frameCount=Math.ceil(scene.shots.reduce((sum,shot)=>sum+Number(shot.duration||0),0)*30);
          const child = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', '30', '-i', path.join(out, 'frames/frame-%06d.jpg'), '-frames:v', String(frameCount), '-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, 'picture.mp4')], { windowsHide: true });
          let errors = ''; child.stderr.on('data', d => { errors += d; });
          child.on('error', e => { status = { state: 'error', message: e.message }; encoding = false; });
          child.on('exit', code => { status = code === 0 ? { state: 'complete', file: path.join(out, 'picture.mp4') } : { state: 'error', message: errors }; encoding = false; console.log(JSON.stringify(status)); });
        }
      } else { res.writeHead(404).end(); return; }
      res.end('ok'); return;
    }
    const local = path.resolve(dist, '.' + url.pathname);
    if (!local.startsWith(dist + path.sep) || !fs.existsSync(local) || !fs.statSync(local).isFile()) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[path.extname(local)] || 'application/octet-stream');
    fs.createReadStream(local).pipe(res);
  } catch (e) { res.writeHead(500).end(e.message); }
});
server.listen(Number(port), '127.0.0.1', () => {
  const info = { frames: `http://127.0.0.1:${port}/${token}`, video: `http://127.0.0.1:${port}/${token}?mode=video` };
  fs.writeFileSync(path.join(out, 'preview-url.json'), JSON.stringify(info)); console.log(JSON.stringify(info));
});
