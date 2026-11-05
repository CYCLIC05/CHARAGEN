export type CameraPose = { position: [number, number, number]; target: [number, number, number]; fov?: number; roll?: number; at?: number; over?: number; cut?: boolean };
export function cameraEase(t: number): number;
export function blendCamera(a: CameraPose, b: CameraPose, t: number): CameraPose;
export function cameraAt(keys: CameraPose[], time: number): CameraPose;
