import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { Element3D } from './types';

// Premade CC0 library models (KayKit/Kenney) are served by the Electron main
// process over the czasset:// protocol. The manifest id is the URL path, for
// example czasset://asset/kaykit/kaykit-character-pack-adventures-1-0/barbarian
export function modelAssetUrl(asset: string) {
  return `czasset://asset/${asset}`;
}

export type LibraryModel = {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  height: number;
  baseY: number;
};

export type ModelInstance = {
  wrapper: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  action: THREE.AnimationAction | null;
  duration: number;
  once: boolean;
  asset: string;
};

const loader = new GLTFLoader();
const cache = new Map<string, Promise<LibraryModel>>();

export function loadLibraryModel(asset: string): Promise<LibraryModel> {
  const existing = cache.get(asset);
  if (existing) return existing;
  const job = new Promise<LibraryModel>((resolve, reject) => {
    loader.load(modelAssetUrl(asset), gltf => {
      const scene = gltf.scene as THREE.Group;
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const height = Math.max(0.0001, box.max.y - box.min.y);
      scene.traverse(object => {
        object.userData.shared = true; // cloned geometry/material is cached; never dispose per shot
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
      resolve({ scene, animations: gltf.animations || [], height, baseY: box.min.y });
    }, undefined, error => {
      reject(error instanceof Error ? error : new Error(String(error)));
    });
  });
  cache.set(asset, job);
  job.catch(() => cache.delete(asset));
  return job;
}

// Action -> clip candidates. Keep in sync with electron/library.cjs so the
// director prompt only advertises clips the renderer can actually play.
const ACTION_CLIPS: Record<string, string[]> = {
  idle: ['Idle', 'idle', 'Unarmed_Idle', 'Idle_A'],
  talk: ['Interact', 'interact', 'Talk', 'Unarmed_Idle'],
  walk: ['Walking_A', 'walk', 'Walk', 'Walking_B'],
  sit_down: ['Sit_Chair_Down', 'Sit_Chair_Idle', 'sit', 'Sitting'],
  jolt: ['Hit_A', 'Hit_B', 'hit', 'Hit'],
  blink: [],
};

function findClip(clips: THREE.AnimationClip[], candidates: string[]): THREE.AnimationClip | null {
  if (!clips.length || !candidates.length) return null;
  const lower = clips.map(clip => clip.name.toLowerCase());
  for (const candidate of candidates) {
    const at = lower.indexOf(candidate.toLowerCase());
    if (at >= 0) return clips[at];
  }
  for (const candidate of candidates) {
    const needle = candidate.toLowerCase();
    const at = lower.findIndex(name => name.includes(needle));
    if (at >= 0) return clips[at];
  }
  return null;
}

export function resolveActionClip(clips: THREE.AnimationClip[], action: string | undefined): { clip: THREE.AnimationClip | null; once: boolean } {
  const name = action || 'idle';
  const direct = findClip(clips, ACTION_CLIPS[name] || []);
  if (direct) return { clip: direct, once: name === 'sit_down' || name === 'jolt' };
  const idle = findClip(clips, ACTION_CLIPS.idle);
  if (idle) return { clip: idle, once: false };
  return { clip: clips[0] || null, once: false };
}

// Instantiates a per-shot clone with a mixer. Height is normalised to the
// primitive cast's proportions and the feet are placed at the wrapper origin.
export function createModelInstance(master: LibraryModel, item: Element3D): ModelInstance {
  const wrapper = new THREE.Group();
  wrapper.userData.shared = true;
  const root = cloneSkeleton(master.scene) as THREE.Group;
  const characterScale = Array.isArray(item.scale) ? Number(item.scale[1]) || 1 : 1;
  const targetHeight = 2.35 * characterScale;
  const factor = targetHeight / master.height;
  root.scale.multiplyScalar(factor);
  root.position.y = -master.baseY * factor;
  root.traverse(object => { object.userData.shared = true; });
  wrapper.add(root);

  const { clip, once } = resolveActionClip(master.animations, item.action);
  let mixer: THREE.AnimationMixer | null = null;
  let action: THREE.AnimationAction | null = null;
  if (clip) {
    mixer = new THREE.AnimationMixer(root);
    action = mixer.clipAction(clip);
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    if (once) action.clampWhenFinished = true;
    action.play();
  }
  return { wrapper, mixer, action, duration: clip ? clip.duration : 0, once, asset: item.asset || '' };
}

// Deterministic seek: rendering may request arbitrary frame times in any order,
// so set the clip time directly instead of accumulating mixer deltas.
export function updateModelInstance(instance: ModelInstance, item: Element3D, local: number) {
  const position = item.position;
  instance.wrapper.position.set(position[0], position[1], position[2]);
  const rotation = item.rotation || [0, 0, 0];
  instance.wrapper.rotation.set(rotation[0], rotation[1], rotation[2]);
  if (!instance.action || !instance.mixer || instance.duration <= 0) return;
  const elapsed = Math.max(0, local - (Number(item.actionAt) || 0));
  instance.action.time = instance.once ? Math.min(elapsed, instance.duration) : elapsed % instance.duration;
  instance.mixer.update(0);
}

// If a library model cannot be loaded (missing file, protocol unavailable),
// keep the shot populated with a simple silhouette instead of an empty frame.
export function createFallbackInstance(item: Element3D): ModelInstance {
  const wrapper = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 0.9, 6, 16),
    new THREE.MeshStandardMaterial({ color: item.color || '#90adb5', roughness: 0.8, metalness: 0.04 }),
  );
  mesh.position.y = 1.0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  wrapper.add(mesh);
  return { wrapper, mixer: null, action: null, duration: 0, once: false, asset: item.asset || '' };
}

export function preloadSceneModels(shotElements: Element3D[][]) {
  const assets = new Set<string>();
  for (const elements of shotElements) {
    for (const item of elements) if (item.type === 'model' && item.asset) assets.add(item.asset);
  }
  for (const asset of assets) void loadLibraryModel(asset).catch(() => {});
}
