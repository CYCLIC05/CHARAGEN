'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const library = require('./library.cjs');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'creatorize-library-'));
  const write = (rel, body = 'glTF') => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  };
  write('KayKit/Adventures/Characters/gltf/Barbarian.glb');
  write('KayKit/Adventures/Characters/gltf/Knight.glb');
  write('KayKit/Skeletons/Characters/gltf/Skeleton.glb');
  write('Kenney/blocky-characters/Models/GLB/character-a.glb');
  write('Kenney/nature-kit/Models/GLB/tree.glb');
  const manifest = {
    version: 1,
    generated: '2026-12-11T00:00:00.000Z',
    licenses: { KayKit: 'CC0 1.0', Kenney: 'CC0 1.0' },
    assets: [
      { id: 'kaykit/adventures/barbarian', name: 'Barbarian', source: 'KayKit', pack: 'KayKit-Adventures', kind: 'character', file: 'KayKit/Adventures/Characters/gltf/Barbarian.glb', animations: ['Idle', 'Walking_A', 'Interact', 'Sit_Chair_Down', 'Hit_A', 'Careless_Extra'], skinned: true, KB: 40 },
      { id: 'kaykit/adventures/knight', name: 'Knight', source: 'KayKit', pack: 'KayKit-Adventures', kind: 'character', file: 'KayKit/Adventures/Characters/gltf/Knight.glb', animations: ['Idle', 'Walking_A'], skinned: true, KB: 40 },
      { id: 'kaykit/skeletons/skeleton', name: 'Skeleton', source: 'KayKit', pack: 'KayKit-Skeletons', kind: 'character', file: 'KayKit/Skeletons/Characters/gltf/Skeleton.glb', animations: ['Idle'], skinned: true, KB: 40 },
      { id: 'kenney/blocky-characters/character-a', name: 'Character A', source: 'Kenney', pack: 'blocky-characters', kind: 'character', file: 'Kenney/blocky-characters/Models/GLB/character-a.glb', animations: ['idle', 'walk', 'sit'], skinned: true, KB: 10 },
      { id: 'kenney/nature-kit/tree', name: 'Tree', source: 'Kenney', pack: 'nature-kit', kind: 'environment', file: 'Kenney/nature-kit/Models/GLB/tree.glb', animations: [], skinned: false, KB: 2 },
    ],
  };
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 1));
  return root;
}

test('loads the manifest, keeps ids unique, and reports library counts', () => {
  const root = fixture();
  library._resetForTests();
  const index = library.loadIndex(root, { refresh: true });
  assert.strictEqual(index.assets.length, 5);
  assert.strictEqual(index.byId.size, 5);

  const payload = library.listPayload(index);
  assert.strictEqual(payload.exists, true);
  assert.strictEqual(payload.counts.assets, 5);
  assert.strictEqual(payload.counts.characters, 4);
  assert.strictEqual(payload.counts.environments, 1);
  assert.strictEqual(payload.counts.packs, 4);
  assert.strictEqual(payload.counts.clips, 9);
  assert.strictEqual(payload.licenses.KayKit, 'CC0 1.0');
  const tree = payload.assets.find(asset => asset.id === 'kenney/nature-kit/tree');
  assert.strictEqual(tree.kind, 'environment');
  assert.strictEqual(tree.clips, 0);
});

test('resolves only manifest files inside the library root', () => {
  const root = fixture();
  library._resetForTests();
  const index = library.loadIndex(root, { refresh: true });
  const file = library.assetFile(index, 'kaykit/adventures/barbarian');
  assert.ok(file && file.endsWith(path.join('Characters', 'gltf', 'Barbarian.glb')));
  assert.strictEqual(library.assetFile(index, 'kaykit/adventures/missing'), null);
  assert.strictEqual(library.assetFile(index, '../../../etc/passwd'), null);
  assert.strictEqual(library.assetFile(index, 'kaykit/../adventures/barbarian'), null);
});

test('builds a compact cast menu with the clips each action maps to', () => {
  const root = fixture();
  library._resetForTests();
  const index = library.loadIndex(root, { refresh: true });
  const menu = library.castMenu(index, 3);
  const models = menu.filter(asset => !asset.procedural);
  const codeBuilt = menu.filter(asset => asset.procedural);
  assert.strictEqual(models.length, 3);
  assert.strictEqual(new Set(models.map(asset => asset.pack)).size, 3);
  assert.deepStrictEqual(codeBuilt.map(asset => asset.id), [
    'creatorize/teal-friend', 'creatorize/stripe-friend', 'creatorize/sash-friend',
    'creatorize/ember-friend', 'creatorize/moss-friend', 'creatorize/nova-friend',
    'creatorize/kemi', 'creatorize/tunde', 'creatorize/sade', 'creatorize/bola',
    'creatorize/funmi', 'creatorize/chidi', 'creatorize/ngozi', 'creatorize/emeka',
    'creatorize/halima', 'creatorize/yusuf', 'creatorize/lola', 'creatorize/segun',
  ]);

  const catalog = library.directorCatalog(index, 3);
  assert.match(catalog, /Animation cast catalog \(local Creatorize and installed premade assets\)/);
  assert.match(catalog, /kaykit\/adventures\/barbarian/);
  assert.match(catalog, /walk=Walking_A/);
  assert.match(catalog, /sit_down=Sit_Chair_Down/);
  assert.match(catalog, /jolt=Hit_A/);
  assert.match(catalog, /automatically match each visible story character/);
  assert.match(catalog, /do not ask the owner to choose/);
  assert.match(catalog, /creatorize\/teal-friend.*controls: mood, gaze, body\/head rotation, hand\/foot positions, root offset/);
  assert.match(catalog, /creatorize\/teal-friend.*actions: idle, talk, walk, wave, point, slap_fall, sit, sit_down, pick_up, throw, look_at, head_turn, reaction, jolt, blink/);
  assert.match(catalog, /creatorize\/kemi.*pack: Character Pack 1/);
  assert.match(catalog, /creatorize\/segun.*pack: Character Pack 1/);
  assert.doesNotMatch(catalog, /creatorize\/(77-skier|dew|ren)/);
  assert.doesNotMatch(catalog, /kenney\/nature-kit\/tree/);
});

test('excludes animated character assets that have no supported idle clip', () => {
  const root = fixture();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  manifest.assets.push({
    id: 'kenney/animated-characters/attack-only',
    name: 'Attack Only',
    source: 'Kenney',
    pack: 'animated-characters',
    kind: 'character',
    file: 'Kenney/animated-characters/attack-only.glb',
    animations: ['Attack'],
  });
  const index = library.buildIndex(manifest, root);

  assert.strictEqual(library.castMenu(index).some(asset => asset.id.endsWith('/attack-only')), false);
  assert.doesNotMatch(library.directorCatalog(index), /attack-only/);
});

test('tolerates a missing manifest by scanning the folder', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'creatorize-library-scan-'));
  const file = path.join(root, 'Pack', 'Models', 'Hero.glb');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'glTF');
  library._resetForTests();
  const index = library.loadIndex(root, { refresh: true });
  assert.strictEqual(index.assets.length, 1);
  assert.strictEqual(index.assets[0].format, 'glb');
  assert.ok(library.assetFile(index, index.assets[0].id));
});

test('rejects malformed asset ids and recognises action clips', () => {
  assert.strictEqual(library.matchesAssetId('kaykit/adventures/barbarian'), true);
  assert.strictEqual(library.matchesAssetId('../barbarian'), false);
  assert.strictEqual(library.matchesAssetId('Bad Id'), false);
  assert.strictEqual(library.hasActionClip(['Walking_A', 'Idle'], 'walk'), 'Walking_A');
  assert.strictEqual(library.hasActionClip(['walk'], 'walk'), 'walk');
  assert.strictEqual(library.hasActionClip(['Idle'], 'jolt'), null);
  assert.strictEqual(library.hasActionClip(['Idle'], 'blink'), null);
});

test('never throws when the library root does not exist', () => {
  library._resetForTests();
  const index = library.loadIndex(path.join(os.tmpdir(), 'creatorize-does-not-exist-xyz'));
  assert.strictEqual(index.assets.length, 0);
  const payload = library.listPayload(index);
  assert.strictEqual(payload.exists, false);
  assert.strictEqual(payload.counts.assets, 0);
  assert.deepStrictEqual(
    library.castMenu(index).filter(asset => asset.procedural).map(asset => asset.id),
    [
      'creatorize/teal-friend', 'creatorize/stripe-friend', 'creatorize/sash-friend',
      'creatorize/ember-friend', 'creatorize/moss-friend', 'creatorize/nova-friend',
      'creatorize/kemi', 'creatorize/tunde', 'creatorize/sade', 'creatorize/bola',
      'creatorize/funmi', 'creatorize/chidi', 'creatorize/ngozi', 'creatorize/emeka',
      'creatorize/halima', 'creatorize/yusuf', 'creatorize/lola', 'creatorize/segun',
    ],
  );
  assert.doesNotMatch(library.directorCatalog(index), /creatorize\/(77-skier|dew|ren)/);
});
