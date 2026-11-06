// Pure timing for a hand attachment. End is exclusive so adjacent holds do not overlap.
export function attachmentWeight(time, start, end, pickupDuration = 0) {
  if (![time,start,end,pickupDuration].every(Number.isFinite) || end <= start || time < start || time >= end) return 0;
  if (pickupDuration <= 0) return 1;
  const t = Math.max(0, Math.min(1, (time - start) / pickupDuration));
  return t * t * (3 - 2 * t);
}
