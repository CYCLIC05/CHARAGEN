'use strict';

// Installed model library (GLB packs on disk) plus the local code-built cast.
// The app-facing index is <root>/manifest.json, generated from installed packs.
// This module owns:
//   - locating and caching the index,
//   - a compact cast menu for the 3D Cartoon director prompt,
//   - the czasset:// protocol the renderers use to load GLB files,
//   - the Library page payload.
// It has no top-level Electron dependency so it can be unit-tested with node.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CODE_BUILT_CHARACTERS } = require('./core/code-built-characters.cjs');

const SCHEME = 'czasset';
const DIRECTOR_CAST_LIMIT = 32;
const CONTENT_TYPES = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
};

// Clips the Three.js cartoon adapter knows how to time. Keep in sync with
// src/model-assets.ts; the prompt only advertises what the renderer can play.
const ACTION_CLIPS = {
  idle: ['Idle', 'idle', 'Unarmed_Idle', 'Idle_A'],
  talk: ['Interact', 'interact', 'Talk', 'Unarmed_Idle'],
  walk: ['Walking_A', 'walk', 'Walk', 'Walking_B'],
  sit_down: ['Sit_Chair_Down', 'Sit_Chair_Idle', 'sit', 'Sitting'],
  jolt: ['Hit_A', 'Hit_B', 'hit', 'Hit'],
  throw: ['Throw', 'throw'],
  pick_up: ['PickUp', 'pick-up', 'Pickup'],
  blink: [],
};

const ASSET_ID = /^[a-z0-9][a-z0-9/_-]{2,180}$/;

function defaultRoot() {
  return path.join(os.homedir(), 'Assets', 'LIBRARY');
}

function slug(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeId(id) {
  return typeof id === 'string' ? id.trim().replace(/^\/+/, '') : '';
}

function matchesAssetId(id) {
  return ASSET_ID.test(id) && !id.split('/').includes('..');
}

function hasActionClip(clips, action) {
  const list = ACTION_CLIPS[action] || [];
  if (!list.length) return null;
  const lower = clips.map(name => String(name).toLowerCase());
  for (const candidate of list) {
    const at = lower.indexOf(candidate.toLowerCase());
    if (at >= 0) return clips[at];
  }
  for (const candidate of list) {
    const needle = candidate.toLowerCase();
    const at = lower.findIndex(name => name.includes(needle));
    if (at >= 0) return clips[at];
  }
  return null;
}

// Builds the runtime index from a parsed manifest. Tolerates a manifest written
// by an older or newer generator: unknown extra fields are ignored.
function buildIndex(manifest, root) {
  const assets = [];
  const byId = new Map();
  for (const source of Array.isArray(manifest?.assets) ? manifest.assets : []) {
    if (!source || typeof source.id !== 'string' || typeof source.file !== 'string') continue;
    const id = normalizeId(source.id);
    if (!id || byId.has(id)) continue;
    const asset = {
      id,
      name: typeof source.name === 'string' ? source.name : path.basename(source.file).replace(/\.(glb|gltf)$/i, ''),
      source: typeof source.source === 'string' ? source.source : '',
      pack: typeof source.pack === 'string' ? source.pack : '',
      kind: ['character', 'environment', 'prop'].includes(source.kind) ? source.kind : 'prop',
      format: typeof source.format === 'string' ? source.format : path.extname(source.file).slice(1).toLowerCase(),
      file: String(source.file).replace(/\\/g, '/'),
      animations: Array.isArray(source.animations) ? source.animations.filter(name => typeof name === 'string') : [],
      skinned: !!source.skinned,
      meshes: Number.isFinite(source.meshes) ? source.meshes : null,
      KB: Number.isFinite(source.KB) ? source.KB : 0,
    };
    byId.set(id, asset);
    assets.push(asset);
  }
  return {
    root,
    manifestPath: path.join(root, 'manifest.json'),
    generated: typeof manifest?.generated === 'string' ? manifest.generated : '',
    licenses: manifest?.licenses && typeof manifest.licenses === 'object' ? manifest.licenses : {},
    assets,
    byId,
  };
}

// Fallback scan when manifest.json is missing: the folder is still usable.
function scanDirectory(root) {
  const assets = [];
  const seen = new Set();
  const walk = (dir, depth) => {
    if (depth > 6 || assets.length > 4000) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (/\.(glb|gltf)$/i.test(entry.name)) {
        const rel = path.relative(root, full).split(path.sep);
        const id = rel.map(part => part.replace(/\.(glb|gltf)$/i, '')).map(slug).filter(Boolean).join('/');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        assets.push({
          id,
          name: entry.name.replace(/\.(glb|gltf)$/i, '').replace(/_/g, ' '),
          source: rel[0] || '',
          pack: rel.length > 2 ? rel[1] : '',
          kind: /character|adventur|skeleton|protagonist|survivor/i.test(full) ? 'character' : /kit|dungeon|city|nature|castle|town|furniture|bits|space/i.test(full) ? 'environment' : 'prop',
          format: path.extname(entry.name).slice(1).toLowerCase(),
          file: path.relative(root, full).replace(/\\/g, '/'),
          animations: [],
          skinned: false,
          meshes: null,
          KB: Math.round(fs.statSync(full).size / 1024),
        });
      }
    }
  };
  walk(root, 0);
  return { root, manifestPath: path.join(root, 'manifest.json'), generated: '', licenses: {}, assets, byId: new Map(assets.map(asset => [asset.id, asset])) };
}

function loadIndex(root, options = {}) {
  const resolved = path.resolve(root || defaultRoot());
  const manifestPath = path.join(resolved, 'manifest.json');
  let stat = null;
  try { stat = fs.statSync(manifestPath); } catch { stat = null; }
  if (!stat) {
    try {
      if (!fs.statSync(resolved).isDirectory()) return { root: resolved, exists: false, assets: [], byId: new Map(), assetsById: new Map() };
    } catch {
      return { root: resolved, exists: false, assets: [], byId: new Map(), assetsById: new Map() };
    }
    if (options.scan === false) return { root: resolved, exists: false, assets: [], byId: new Map() };
    return scanDirectory(resolved);
  }
  const stamp = `${stat.mtimeMs}:${stat.size}`;
  if (!options.refresh && loadIndex.cache && loadIndex.cache.path === manifestPath && loadIndex.cache.stamp === stamp) {
    return loadIndex.cache.index;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const index = buildIndex(manifest, resolved);
  loadIndex.cache = { path: manifestPath, stamp, index };
  return index;
}

function assetFile(index, id) {
  const asset = index.byId.get(normalizeId(id));
  if (!asset) return null;
  const root = path.resolve(index.root);
  const file = path.resolve(root, asset.file);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  try { return fs.statSync(file).isFile() ? file : null; } catch { return null; }
}

function castMenu(index, limit = DIRECTOR_CAST_LIMIT) {
  const preferred = /adventur|skeleton|blocky|protagonist|survivor|retro/i;
  const candidates = Array.isArray(index?.assets)
    ? index.assets.filter(asset => asset.kind === 'character' && hasActionClip(asset.animations, 'idle'))
    : [];
  candidates.sort((a, b) => {
    const pa = preferred.test(a.pack) ? 0 : 1, pb = preferred.test(b.pack) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (b.animations.length !== a.animations.length) return b.animations.length - a.animations.length;
    return a.name.localeCompare(b.name);
  });
  const seen = new Set();
  const menu = [];
  for (const asset of candidates) {
    // One representative per pack first, so a small prompt still offers variety.
    if (seen.has(asset.pack)) continue;
    seen.add(asset.pack);
    menu.push(asset);
    if (menu.length >= limit) break;
  }
  // Fill any remaining slots with extra named characters from the same packs.
  for (const asset of candidates) {
    if (menu.length >= limit) break;
    if (menu.includes(asset)) continue;
    menu.push(asset);
  }
  return [...menu, ...CODE_BUILT_CHARACTERS];
}

function directorCatalog(index, limit = DIRECTOR_CAST_LIMIT) {
  const menu = castMenu(index, limit);
  if (!menu.length) return '';
  const lines = menu.map(asset => {
    if (asset.procedural) {
      return `- ${asset.id} | ${asset.name} | code-built 2D character | pack: ${asset.pack} | actions: ${asset.actions.join(', ')} | controls: ${asset.controls}`;
    }
    const supported = ['idle', 'talk', 'walk', 'sit_down', 'jolt', 'throw', 'pick_up']
      .map(action => [action, hasActionClip(asset.animations, action)])
      .filter(([, clip]) => clip)
      .map(([action, clip]) => `${action}=${clip}`);
    return `- ${asset.id} | ${asset.name} | ${supported.join(', ') || 'idle only'}`;
  });
  return [
    '## Animation cast catalog (local Creatorize and installed premade assets)',
    'Use the narration script to automatically match each visible story character to a suitable model or code-built Creatorize character in this catalog. Put its exact id in the character `asset` field and keep it unchanged across every shot; do not ask the owner to choose. Code-built characters use the app-native 2D cutout renderer and need no external file. Only direct actions listed for each character. If none fits the role or look, omit `asset` and use the original fallback character.',
    ...lines,
  ].join('\n');
}

function listPayload(index) {
  if (!index || !index.assets || !index.assets.length) {
    return {
      root: index ? index.root : defaultRoot(),
      exists: false,
      generated: '',
      licenses: {},
      counts: { assets: 0, characters: 0, environments: 0, props: 0, packs: 0, clips: 0 },
      assets: [],
    };
  }
  const counts = { assets: 0, characters: 0, environments: 0, props: 0, packs: 0, clips: 0 };
  const packs = new Set();
  const clips = new Set();
  const assets = index.assets.map(asset => {
    counts.assets++;
    if (asset.kind === 'character') counts.characters++;
    else if (asset.kind === 'environment') counts.environments++;
    else counts.props++;
    if (asset.pack) packs.add(`${asset.source}/${asset.pack}`);
    for (const clip of asset.animations) clips.add(clip);
    return {
      id: asset.id,
      name: asset.name,
      source: asset.source,
      pack: asset.pack,
      kind: asset.kind,
      format: asset.format,
      skinned: asset.skinned,
      KB: asset.KB,
      clips: asset.animations.length,
      file: asset.file,
    };
  });
  counts.packs = packs.size;
  counts.clips = clips.size;
  return {
    root: index.root,
    exists: true,
    generated: index.generated,
    licenses: index.licenses,
    counts,
    assets,
  };
}

// Registers the custom scheme. Must run before app.ready; call once at startup.
function registerScheme(protocol) {
  if (registerScheme.done) return;
  protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, bypassCSP: true },
  }]);
  registerScheme.done = true;
}

// Serves czasset://asset/<manifest id>. Only files present in the manifest and
// inside the library root are returned, so no path traversal is possible.
function registerHandler(protocol, rootProvider) {
  if (registerHandler.done) return;
  protocol.handle(SCHEME, request => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== 'asset') return new Response('Not found', { status: 404 });
      const id = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      const index = loadIndex(rootProvider());
      const file = assetFile(index, id);
      if (!file) return new Response('Unknown asset', { status: 404 });
      const body = fs.readFileSync(file);
      return new Response(body, {
        status: 200,
        headers: {
          'content-type': CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'access-control-allow-origin': '*',
          'cache-control': 'public, max-age=31536000, immutable',
        },
      });
    } catch {
      return new Response('Asset error', { status: 500 });
    }
  });
  registerHandler.done = true;
}

module.exports = {
  SCHEME,
  DIRECTOR_CAST_LIMIT,
  ACTION_CLIPS,
  defaultRoot,
  slug,
  matchesAssetId,
  hasActionClip,
  buildIndex,
  loadIndex,
  assetFile,
  castMenu,
  directorCatalog,
  listPayload,
  registerScheme,
  registerHandler,
  _resetForTests() {
    loadIndex.cache = null;
    registerScheme.done = false;
    registerHandler.done = false;
  },
};
