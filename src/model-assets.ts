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
  actionAvailable: boolean;
};

export type AttachmentCharacter = { data: Element3D; model?: ModelInstance };
export type HandTransform = { position: THREE.Vector3; quaternion: THREE.Quaternion };
export type PropAttachmentRuntime = {
  releaseHolder?: AttachmentCharacter;
  pickupHolder?: AttachmentCharacter;
  releaseTransform?: HandTransform | null;
  pickupTransform?: HandTransform | null;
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
  throw: ['Throw', 'throw'],
  pick_up: ['PickUp', 'pick-up', 'Pickup'],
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
  if (direct) return { clip: direct, once: name === 'sit_down' || name === 'jolt' || name === 'throw' || name === 'pick_up' };
  const idle = findClip(clips, ACTION_CLIPS.idle);
  if (idle) return { clip: idle, once: false };
  return { clip: clips[0] || null, once: false };
}

// Instantiates a per-shot clone with a mixer. Height is normalised once; the
// wrapper applies the requested character scale independently.
export function createModelInstance(master: LibraryModel, item: Element3D): ModelInstance {
  const wrapper = new THREE.Group();
  wrapper.userData.shared = true;
  const root = cloneSkeleton(master.scene) as THREE.Group;
  const factor = 2.35 / master.height;
  root.scale.multiplyScalar(factor);
  root.position.y = -master.baseY * factor;
  root.traverse(object => { object.userData.shared = true; });
  wrapper.add(root);

  const { clip, once } = resolveActionClip(master.animations, item.action);
  const actionAvailable = !!findClip(master.animations, ACTION_CLIPS[item.action || 'idle'] || []);
  let mixer: THREE.AnimationMixer | null = null;
  let action: THREE.AnimationAction | null = null;
  if (clip) {
    mixer = new THREE.AnimationMixer(root);
    action = mixer.clipAction(clip);
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    if (once) action.clampWhenFinished = true;
    action.play();
  }
  return { wrapper, mixer, action, duration: clip ? clip.duration : 0, once, asset: item.asset || '', actionAvailable };
}

// Deterministic seek: rendering may request arbitrary frame times in any order,
// so set the clip time directly instead of accumulating mixer deltas.
export function updateModelInstance(instance: ModelInstance, item: Element3D, local: number) {
  const position = new THREE.Vector3(...item.position);
  const rotation = item.rotation || [0, 0, 0];
  instance.wrapper.rotation.set(rotation[0], rotation[1], rotation[2]);
  if (item.travel) {
    const destination = new THREE.Vector3(...item.travel.to);
    const delta = destination.clone().sub(position);
    const t = Math.max(0, Math.min(1, (local - item.travel.startAt) / item.travel.duration));
    const eased = t * t * (3 - 2 * t);
    instance.wrapper.position.copy(position).lerp(destination, eased);
    if (delta.x * delta.x + delta.z * delta.z > 1e-8) {
      instance.wrapper.rotation.y = Math.atan2(delta.x, delta.z);
    }
  } else {
    instance.wrapper.position.copy(position);
  }
  if (!instance.action || !instance.mixer || instance.duration <= 0) return;
  const elapsed = Math.max(0, local - (Number(item.actionAt) || 0));
  instance.action.time = instance.once ? Math.min(elapsed, instance.duration) : elapsed % instance.duration;
  instance.mixer.update(0);
}

function normalizedBoneName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function handBone(instance: ModelInstance, hand: 'left' | 'right') {
  const candidates = hand === 'right'
    ? ['hand.r', 'RightHand', 'mixamorigRightHand', 'hand-right', 'arm-right']
    : ['hand.l', 'LeftHand', 'mixamorigLeftHand', 'hand-left', 'arm-left'];
  const bones: THREE.Bone[] = [];
  instance.wrapper.traverse(object => {
    if (object instanceof THREE.Bone) bones.push(object);
  });
  for (const candidate of candidates) {
    const name = normalizedBoneName(candidate);
    const match = bones.find(bone => normalizedBoneName(bone.name) === name);
    if (match) return match;
  }
  return null;
}

export function modelHandWorldTransform(instance: ModelInstance, hand: 'left' | 'right', offset: [number, number, number], rotationOffset: [number, number, number]): HandTransform | null {
  const bone = handBone(instance, hand);
  if (!bone) return null;
  instance.wrapper.updateWorldMatrix(true, true);
  const position = bone.localToWorld(new THREE.Vector3(...offset));
  const quaternion = bone.getWorldQuaternion(new THREE.Quaternion())
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotationOffset)));
  return { position, quaternion };
}

export function modelHandWorldPosition(instance: ModelInstance, hand: 'left' | 'right', offset: [number, number, number]) {
  return modelHandWorldTransform(instance, hand, offset, [0, 0, 0])?.position ?? null;
}

export function sampleModelHandWorldTransform(instance: ModelInstance, item: Element3D, local: number, hand: 'left' | 'right', offset: [number, number, number], rotationOffset: [number, number, number]): HandTransform | null {
  const previousTime = instance.action?.time;
  updateModelInstance(instance, item, local);
  const transform = modelHandWorldTransform(instance, hand, offset, rotationOffset);
  if (previousTime !== undefined && instance.action && instance.mixer) {
    instance.action.time = previousTime;
    instance.mixer.update(0);
    instance.wrapper.updateWorldMatrix(true, true);
  }
  return transform;
}

export function sampleModelHandWorldPosition(instance: ModelInstance, item: Element3D, local: number, hand: 'left' | 'right', offset: [number, number, number]) {
  return sampleModelHandWorldTransform(instance, item, local, hand, offset, [0, 0, 0])?.position ?? null;
}

export function preparePropAttachment(prop: Element3D, characters: AttachmentCharacter[]): PropAttachmentRuntime {
  const attachment = prop.attachment;
  if (!attachment) return {};
  const rotationOffset = attachment.rotationOffset || [0, 0, 0];
  const byId = new Map(characters.map(character => [character.data.id, character]));
  const runtime: PropAttachmentRuntime = {};
  const holder = byId.get(attachment.holderId);
  if (!holder?.model) {
    console.warn(`Prop ${prop.id} cannot attach: rigged character ${attachment.holderId} is unavailable.`);
    return runtime;
  }
  runtime.releaseHolder = holder;
  runtime.releaseTransform = sampleModelHandWorldTransform(holder.model, holder.data, attachment.releaseAt, attachment.hand, attachment.offset, rotationOffset);
  if (!runtime.releaseTransform) console.warn(`Prop ${prop.id} cannot attach: ${attachment.hand} hand bone was not found on ${attachment.holderId}.`);
  if (!attachment.pickup) return runtime;

  const pickupHolder = byId.get(attachment.pickup.holderId);
  if (!pickupHolder?.model) {
    console.warn(`Prop ${prop.id} cannot be picked up: rigged character ${attachment.pickup.holderId} is unavailable.`);
    return runtime;
  }
  runtime.pickupHolder = pickupHolder;
  runtime.pickupTransform = sampleModelHandWorldTransform(
    pickupHolder.model,
    pickupHolder.data,
    attachment.pickup.startAt + attachment.pickup.duration,
    attachment.pickup.hand,
    attachment.pickup.offset,
    attachment.pickup.rotationOffset || [0, 0, 0],
  );
  if (!runtime.pickupTransform) console.warn(`Prop ${prop.id} cannot be picked up: ${attachment.pickup.hand} hand bone was not found on ${attachment.pickup.holderId}.`);
  return runtime;
}

export function updatePropAttachment(mesh: THREE.Object3D, prop: Element3D, runtime: PropAttachmentRuntime, local: number) {
  const attachment = prop.attachment;
  if (!attachment) return;
  const landing = new THREE.Vector3(...prop.position);
  const rotation = prop.rotation || [0, 0, 0];
  const landingQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation));
  const landAt = attachment.releaseAt + attachment.flightDuration;
  const rotationOffset = attachment.rotationOffset || [0, 0, 0];
  let position: THREE.Vector3 | null = null;
  let quaternion: THREE.Quaternion | null = null;
  const setPose = (transform: HandTransform) => {
    position = transform.position.clone();
    quaternion = transform.quaternion.clone();
  };
  if (local < attachment.releaseAt && runtime.releaseHolder?.model) {
    const transform = modelHandWorldTransform(runtime.releaseHolder.model, attachment.hand, attachment.offset, rotationOffset);
    if (transform) setPose(transform);
  } else if (local < landAt && runtime.releaseTransform) {
    const t = Math.max(0, Math.min(1, (local - attachment.releaseAt) / attachment.flightDuration));
    const ease = t * t * (3 - 2 * t);
    position = runtime.releaseTransform.position.clone().lerp(landing, ease);
    position.y += Math.sin(Math.PI * t) * 0.34;
    quaternion = runtime.releaseTransform.quaternion.clone().slerp(landingQuaternion, ease);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(Math.PI * t * 2) * 0.24));
  } else if (attachment.pickup && runtime.pickupHolder?.model && runtime.pickupTransform) {
    const pickup = attachment.pickup;
    const pickupEnd = pickup.startAt + pickup.duration;
    if (local < pickup.startAt) position = landing;
    else if (local < pickupEnd) {
      const t = Math.max(0, Math.min(1, (local - pickup.startAt) / pickup.duration));
      const ease = t * t * (3 - 2 * t);
      position = landing.clone().lerp(runtime.pickupTransform.position, ease);
      position.y += Math.sin(Math.PI * t) * 0.12;
      quaternion = landingQuaternion.clone().slerp(runtime.pickupTransform.quaternion, ease);
    } else {
      const transform = modelHandWorldTransform(runtime.pickupHolder.model, pickup.hand, pickup.offset, pickup.rotationOffset || [0, 0, 0]);
      if (transform) setPose(transform);
    }
  } else position = landing;
  if (position) {
    const parent = mesh.parent;
    mesh.position.copy(parent ? parent.worldToLocal(position.clone()) : position);
    if (quaternion) {
      if (parent) quaternion.premultiply(parent.getWorldQuaternion(new THREE.Quaternion()).invert());
      mesh.quaternion.copy(quaternion);
    } else mesh.quaternion.copy(landingQuaternion);
  }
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
  return { wrapper, mixer: null, action: null, duration: 0, once: false, asset: item.asset || '', actionAvailable: false };
}

export function preloadSceneModels(shotElements: Element3D[][]) {
  const assets = new Set<string>();
  for (const elements of shotElements) {
    for (const item of elements) if (item.type === 'model' && item.asset) assets.add(item.asset);
  }
  for (const asset of assets) void loadLibraryModel(asset).catch(() => {});
}
