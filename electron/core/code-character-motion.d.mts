export type CharacterTravel = {
  to: [number, number, number];
  startAt: number;
  duration: number;
};

export type CharacterMotionSample = {
  position: [number, number, number];
  progress: number;
  speed: number;
  heading: number;
  bank: number;
};

export function sampleCharacterPath(
  position: [number, number, number],
  travel: CharacterTravel | undefined,
  local: number,
  action?: string,
): CharacterMotionSample;
