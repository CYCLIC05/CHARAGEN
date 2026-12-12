'use strict';

// Image generation providers for scene art assets. Cloud (fal.ai Flux, Google
// Gemini) or a local ComfyUI endpoint, selected by the image_provider setting.
// Results are cached on disk per prompt hash inside the project folder and
// returned as file paths; the caller decides how to embed them.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { checkedFetch } = require('./providers.cjs');

const SIZES = Object.freeze({ vertical: { width: 720, height: 1280 }, wide: { width: 1280, height: 720 } });

function cacheDir(dir) { const assets = path.join(dir, 'assets'); fs.mkdirSync(assets, { recursive: true }); return assets; }
function cacheKey(provider, prompt, size) { return crypto.createHash('sha256').update(`${provider}|${size.width}x${size.height}|${String(prompt).trim().toLowerCase()}`).digest('hex').slice(0, 20); }

async function falImage(prompt, dir, key, size, onLog = () => {}, signal) {
  if (!key) throw new Error('Add a fal API key in Settings to generate images.');
  const headers = { Authorization: `Key ${key}`, 'Content-Type': 'application/json' };
  const submit = await checkedFetch('https://queue.fal.run/fal-ai/flux/dev', { method: 'POST', signal, headers, body: JSON.stringify({ prompt, num_images: 1, image_size: size, output_format: 'png' }) });
  const queued = await submit.json();
  if (!queued.status_url || !queued.response_url) throw new Error('fal did not return a queue URL.');
  for (let i = 0; i < 100; i++) {
    await new Promise(resolve => setTimeout(resolve, 3000));
    const status = await (await checkedFetch(queued.status_url, { headers, timeout: 30000 })).json();
    onLog(`Image: ${status.status}\n`);
    if (status.status === 'COMPLETED') {
      if (status.error) throw new Error(`fal image generation failed: ${status.error}`);
      const result = await (await checkedFetch(queued.response_url, { headers })).json();
      const imageUrl = result.images?.[0]?.url;
      if (!imageUrl) throw new Error('fal returned no image.');
      const parsed = new URL(imageUrl);
      if (parsed.protocol !== 'https:') throw new Error('The image URL must use HTTPS.');
      return Buffer.from(await (await checkedFetch(imageUrl, { timeout: 120000 })).arrayBuffer());
    }
  }
  throw new Error('fal image generation timed out.');
}

async function geminiImage(prompt, dir, key, size, onLog = () => {}, signal, model = 'gemini-2.5-flash-image') {
  if (!key) throw new Error('Add a Google AI Studio API key in Settings to generate images.');
  const aspect = size.width > size.height ? 'wide 16:9 landscape' : 'tall 9:16 portrait';
  const response = await checkedFetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', signal,
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: `${prompt} Composed as a ${aspect} image, no text or lettering in the image.` }] }] }),
  });
  const result = await response.json();
  const parts = result.candidates?.[0]?.content?.parts || [];
  const data = parts.map(part => part.inlineData?.data).find(Boolean);
  if (!data) throw new Error(`Gemini returned no image: ${JSON.stringify(result.error || result.promptFeedback || {}).slice(0, 200)}`);
  return Buffer.from(data, 'base64');
}

async function comfyImage(prompt, dir, url, size, onLog = () => {}, signal) {
  if (!url) throw new Error('Add your ComfyUI address (for example http://127.0.0.1:8188) in Settings.');
  const base = url.replace(/\/+$/, '');
  const nodes = await (await checkedFetch(`${base}/object_info/CheckpointLoaderSimple`, { timeout: 10000 })).json();
  const list = nodes?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
  if (!Array.isArray(list) || !list.length) throw new Error('ComfyUI reported no checkpoints; load a model there first.');
  const clientId = crypto.randomUUID();
  const workflow = {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: list[0] } },
    '2': { class_type: 'CLIPTextEncode', inputs: { text: prompt, clip: ['1', 1] } },
    '3': { class_type: 'CLIPTextEncode', inputs: { text: 'blurry, low quality, text, watermark', clip: ['1', 1] } },
    '4': { class_type: 'EmptyLatentImage', inputs: { width: size.width, height: size.height, batch_size: 1 } },
    '5': { class_type: 'KSampler', inputs: { seed: Math.floor(Math.random() * 1e9), steps: 20, cfg: 7, sampler_name: 'euler', scheduler: 'normal', denoise: 1, model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0] } },
    '6': { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    '7': { class_type: 'SaveImage', inputs: { images: ['6', 0], filename_prefix: 'creatorize' } },
  };
  const queued = await (await checkedFetch(`${base}/prompt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: workflow, client_id: clientId }), signal })).json();
  const promptId = queued.prompt_id;
  if (!promptId) throw new Error(`ComfyUI did not accept the workflow: ${JSON.stringify(queued).slice(0, 200)}`);
  for (let i = 0; i < 200; i++) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    const history = await (await checkedFetch(`${base}/history/${promptId}`, { timeout: 15000 })).json();
    const entry = history?.[promptId];
    if (!entry) continue;
    const outputs = entry.outputs || {};
    const saved = Object.values(outputs).flatMap(output => output.images || [])[0];
    if (saved) {
      if (entry.status?.status_str === 'error') throw new Error('ComfyUI reported an error for this prompt.');
      const params = new URLSearchParams({ filename: saved.filename, subfolder: saved.subfolder || '', type: saved.type || 'output' });
      return Buffer.from(await (await checkedFetch(`${base}/view?${params}`, { timeout: 60000 })).arrayBuffer());
    }
    onLog(`Image: rendering (${i * 2}s)\n`);
  }
  throw new Error('ComfyUI image generation timed out.');
}

// Generates (or loads from cache) one image. Returns the cached file path.
async function generateImage(options) {
  const { provider, prompt, dir, onLog = () => {}, signal, format = 'vertical' } = options;
  if (!String(prompt || '').trim()) throw new Error('Write an image prompt first.');
  const size = SIZES[format] || SIZES.vertical;
  const key = cacheKey(provider, prompt, size);
  const file = path.join(cacheDir(dir), `${key}.png`);
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) return { file, cached: true };
  let buffer;
  if (provider === 'fal') buffer = await falImage(prompt, dir, options.falKey, size, onLog, signal);
  else if (provider === 'gemini') buffer = await geminiImage(prompt, dir, options.geminiKey, size, onLog, signal, options.model);
  else if (provider === 'comfyui') buffer = await comfyImage(prompt, dir, options.comfyUrl, size, onLog, signal);
  else throw new Error('Choose an image provider in Settings (fal, Gemini or ComfyUI).');
  if (!buffer || buffer.length < 1000) throw new Error('The image provider returned an empty file.');
  fs.writeFileSync(file, buffer);
  const manifestFile = path.join(cacheDir(dir), 'manifest.json');
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch {}
  manifest[key] = { prompt, provider, created: new Date().toISOString() };
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  return { file, cached: false };
}

module.exports = { generateImage, SIZES };
