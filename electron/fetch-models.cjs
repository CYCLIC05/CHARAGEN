// Developer tool: download CC0 3D models from Poly Haven (glTF, 1k textures) into public/models/polyhaven/<id>/.
// Poly Haven assets are CC0 (public domain): free for any use, no credit required.
// Usage: node electron/fetch-models.cjs ArmChair_01 Sofa_01 ...
const fs = require('node:fs');
const path = require('node:path');
const UA = { 'User-Agent': 'CreatorizeDesktop/1.0 (local video tool)' };
const root = path.join(__dirname, '..', 'public', 'models', 'polyhaven');
(async () => {
  for (const id of process.argv.slice(2)) {
    const dir = path.join(root, id);
    if (fs.existsSync(path.join(dir, `${id}.gltf`))) { console.log(`${id}: already here`); continue; }
    const files = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers: UA })).json();
    const g = files?.gltf?.['1k']?.gltf;
    if (!g?.url) { console.log(`${id}: no 1k glTF`); continue; }
    fs.mkdirSync(dir, { recursive: true });
    const save = async (url, rel) => { const out = path.join(dir, rel); fs.mkdirSync(path.dirname(out), { recursive: true }); const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(`${r.status} ${url}`); fs.writeFileSync(out, Buffer.from(await r.arrayBuffer())); return fs.statSync(out).size; };
    let bytes = await save(g.url, `${id}.gltf`);
    for (const [rel, f] of Object.entries(g.include || {})) bytes += await save(f.url, rel);
    console.log(`${id}: ${(bytes / 1048576).toFixed(1)} MB`);
  }
})().catch(e => { console.error('FAILED', e.message); process.exitCode = 1; });
