// Single source of truth for world constants.
// Both GameScene and the Asset Editor preview MUST import from here.

export const TILE_SIZE = 4; // world units per map tile
export const WORLD_SCALE = 1; // global scale multiplier
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_RADIUS = 0.4;

export const CAMERA = {
  /** Height of the top-down chase camera above the focus target */
  height: 26,
  /** Lag distance behind the target along -Z of travel */
  lag: 6,
  fov: 55,
  near: 0.1,
  far: 500,
  /** Smoothing factor for camera follow (per-second lerp rate) */
  followLerp: 8,
} as const;

export const LIGHTING = {
  ambientIntensity: 0.85,
  ambientColor: '#c98be0',
  hemiSkyColor: '#ff8fb8',
  hemiGroundColor: '#24163d',
  hemiIntensity: 0.65,
  sunIntensity: 1.85,
  sunColor: '#ffba7a',
  sunPosition: [52, 48, 32] as [number, number, number],
  shadowMapSize: 2048,
} as const;

export const PHYSICS = {
  fixedDelta: 1 / 60,
  maxSubSteps: 4,
} as const;
