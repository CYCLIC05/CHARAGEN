// Developer tool: drive the running Creatorize window (started with --remote-debugging-port=9333).
// Usage: node electron/app-drive.cjs eval "<js expression>"   -> prints the result
//        node electron/app-drive.cjs shot <file.png>          -> saves a screenshot of the window
const fs = require('node:fs');
let [mode, arg] = process.argv.slice(2);
if (mode === 'file') { arg = fs.readFileSync(arg, 'utf8'); mode = 'eval'; } // node electron/app-drive.cjs file <script.js>
(async () => {
  const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
  const page = list.find(p => p.type === 'page' && /index\.html/.test(p.url)) || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise(res => { const n = ++id; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
  if (mode === 'shot') {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(arg, Buffer.from(r.result.data, 'base64')); console.log('saved', arg);
  } else {
    const r = await send('Runtime.evaluate', { expression: arg, awaitPromise: true, returnByValue: true });
    console.log(JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description ?? r.result, null, 1));
  }
  ws.close();
})().catch(e => { console.error('FAILED', e.message); process.exitCode = 1; });
