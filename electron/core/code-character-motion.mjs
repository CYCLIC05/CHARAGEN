const clamp = value => Math.max(0, Math.min(1, value));
const smootherstep = value => {
  const t = clamp(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function carve(progress) {
  return Math.sin(Math.PI * 2 * progress) * Math.sin(Math.PI * progress) ** 2;
}

function carveDerivative(progress) {
  const angle = Math.PI * 2 * progress;
  const halfAngle = Math.PI * progress;
  return 2 * Math.PI * Math.cos(angle) * Math.sin(halfAngle) ** 2
    + 2 * Math.PI * Math.sin(angle) * Math.sin(halfAngle) * Math.cos(halfAngle);
}

export function sampleCharacterPath(position, travel, local, action = 'idle') {
  const start = [...position];
  if (!travel || !Number.isFinite(travel.duration) || travel.duration <= 0) {
    return { position: start, progress: 0, speed: 0, heading: 0, bank: 0 };
  }

  const duration = travel.duration;
  const raw = clamp((local - travel.startAt) / duration);
  const progress = smootherstep(raw);
  const end = travel.to;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horizontalDistance = Math.hypot(dx, dz);
  const amplitude = action === 'ski' && horizontalDistance > 1e-6
    ? Math.min(1.05, horizontalDistance * 0.16)
    : 0;
  const offset = raw === 0 || raw === 1 ? 0 : amplitude * carve(progress);
  const perpendicularX = horizontalDistance > 1e-6 ? -dz / horizontalDistance : 0;
  const perpendicularZ = horizontalDistance > 1e-6 ? dx / horizontalDistance : 0;
  const positionAt = [
    start[0] + dx * progress + perpendicularX * offset,
    start[1] + dy * progress,
    start[2] + dz * progress + perpendicularZ * offset,
  ];

  const progressRate = 30 * raw * raw * (1 - raw) * (1 - raw) / duration;
  const lateralRate = amplitude * carveDerivative(progress) * progressRate;
  const velocityX = dx * progressRate + perpendicularX * lateralRate;
  const velocityY = dy * progressRate;
  const velocityZ = dz * progressRate + perpendicularZ * lateralRate;
  const speed = Math.hypot(velocityX, velocityY, velocityZ);
  const heading = Math.hypot(velocityX, velocityZ) > 1e-6
    ? Math.atan2(velocityX, velocityZ)
    : Math.atan2(dx, dz);
  const bank = action === 'ski'
    ? Math.max(-0.3, Math.min(0.3, -carveDerivative(progress) * amplitude * 0.12))
    : 0;

  return { position: positionAt, progress, speed, heading, bank };
}
