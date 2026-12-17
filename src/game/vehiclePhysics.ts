import type { VehicleConfig } from '../types';
import type { CollisionGrid } from './collision';

export interface VehicleState {
  x: number;
  z: number;
  heading: number; // radians, 0 = +Z
  /** Signed forward speed (negative = reversing) */
  speed: number;
  /** Lateral velocity for drift */
  lateral: number;
}

export interface VehicleInput {
  throttle: number; // -1..1
  steer: number; // -1..1 (1 = left)
  handbrake: boolean;
}

/** Off-road speed multiplier applied to max speed on sidewalks/lawns */
const OFFROAD_FACTOR = 0.72;

export function stepVehicle(
  state: VehicleState,
  input: VehicleInput,
  cfg: VehicleConfig,
  grid: CollisionGrid,
  dt: number,
  airborne = false,
): VehicleState {
  let { x, z, heading, speed, lateral } = state;

  const onRoad = airborne || grid.isDrivableAt(x, z);
  const maxFwd = cfg.maxSpeed * (onRoad ? 1 : OFFROAD_FACTOR);
  const maxRev = cfg.maxReverseSpeed * (onRoad ? 1 : OFFROAD_FACTOR);

  // Longitudinal acceleration / braking / coasting
  if (input.throttle > 0) {
    speed += cfg.acceleration * input.throttle * dt;
  } else if (input.throttle < 0) {
    if (speed > 0.5) speed -= cfg.brakeForce * dt;
    else speed += cfg.acceleration * 0.75 * input.throttle * dt;
  } else {
    const decel = cfg.friction * dt;
    if (Math.abs(speed) < decel * 5) speed *= Math.max(0, 1 - 8 * dt);
    else speed -= Math.sign(speed) * decel * 5;
  }
  if (input.handbrake) speed -= Math.sign(speed) * cfg.brakeForce * 0.65 * dt;
  speed = Math.min(maxFwd, Math.max(-maxRev, speed));

  // Responsive arcade steering curve: crisp at low residential speeds, stable at top speed
  const absSpeed = Math.abs(speed);
  const speedRatio =
    absSpeed > 0.25 ? Math.min(1.15, 0.48 + Math.sqrt(absSpeed / Math.max(1, cfg.maxSpeed)) * 0.72) : 0;
  const steerEffect = cfg.turnRate * input.steer * speedRatio * Math.sign(speed || 1);
  heading += steerEffect * dt;

  // Lateral drift slip
  const grip = input.handbrake ? cfg.grip * cfg.handbrakeGripMultiplier : cfg.grip;
  lateral += steerEffect * absSpeed * 0.1 * dt * (1 - grip) * 60;
  lateral *= Math.max(0, 1 - grip * 9 * dt);

  // Integrate with smooth wall-sliding
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  const prevX = x;
  const prevZ = z;
  const targetX = x + (sin * speed + cos * lateral) * dt;
  const targetZ = z + (cos * speed - sin * lateral) * dt;

  const radius = Math.max(cfg.halfExtents.x, cfg.halfExtents.z) * 0.62;
  const [rx, rz] = grid.resolveCircle(targetX, targetZ, radius, prevX, prevZ, airborne);

  const blockedX = Math.abs(rx - targetX) > 0.001;
  const blockedZ = Math.abs(rz - targetZ) > 0.001;
  if (blockedX && blockedZ) {
    // True corner/head-on impact
    speed *= -0.18;
    lateral = 0;
  } else if (blockedX || blockedZ) {
    // Grazing wall-slide: preserve momentum smoothly!
    speed *= 0.86;
    lateral *= 0.4;
  }

  return { x: rx, z: rz, heading, speed, lateral };
}
