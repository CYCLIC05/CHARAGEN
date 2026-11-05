// Shared by the renderer and local checks. No hidden movement between authored keys.
export const cameraEase = t => {
  t = Math.max(0, Math.min(1, t));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export function blendCamera(a, b, t) {
  const lerp = (x, y) => x + (y - x) * t;
  return { ...b, position: a.position.map((v, i) => lerp(v, b.position[i])),
    target: a.target.map((v, i) => lerp(v, b.target[i])),
    fov: lerp(a.fov ?? 40, b.fov ?? 40), roll: lerp(a.roll ?? 0, b.roll ?? 0) };
}
export function cameraAt(keys, time) {
  const fallback = { position: [0, 1.6, 8], target: [0, 1.1, 0], fov: 40 };
  let pose = keys[0] || fallback, motion = null;
  const sample = t => !motion ? pose : t >= motion.at + motion.over ? motion.to : blendCamera(motion.from, motion.to, cameraEase((t - motion.at) / motion.over));
  for (let i = 1; i < keys.length; i++) {
    const key = keys[i], at = key.at ?? 0;
    if (at > time) break;
    // Even a malformed overlapping timeline starts the next move at the actual visible pose.
    pose = sample(at);
    if (key.cut || !(key.over > 0)) { pose = key; motion = null; }
    else motion = { from: pose, to: key, at, over: key.over };
  }
  return sample(time);
}
