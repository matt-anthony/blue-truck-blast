import type { MapData, TileType, VehicleConfig, WeaponConfig } from '../types';
import { CollisionGrid } from './collision';
import { stepVehicle, type VehicleState } from './vehiclePhysics';
import { TILE_SIZE, PLAYER_RADIUS } from '../config/constants';
import { sfx } from './sound';

export type ShiftPhase = 'ready' | 'playing' | 'finished';

export interface PlayerState {
  x: number; z: number; heading: number;
  health: number;
  inVehicle: number | null;
  weaponId: string | null;
  ammo: number;
  walkSpeed: number;
  isMoving: boolean;
  walkCycle: number;
}

export interface WorldVehicle {
  id: number;
  presetId: string;
  state: VehicleState;
  y: number;
  vy: number;
  pitch: number;
  knockVx: number;
  knockVz: number;
  angVel: number;
  stuntReady: boolean;
  jumpedWater: boolean;
  lastSafeX: number;
  lastSafeZ: number;
  health: number;
  alive: boolean;
  traffic: boolean;
}

export interface KnockableProp {
  id: number;
  presetId: 'tree' | 'bush';
  x: number;
  z: number;
  baseRotY: number;
  knocked: boolean;
  fallDir: number;
  tilt: number;
  tiltVel: number;
  slideVx: number;
  slideVz: number;
}

export interface RampObj {
  x: number;
  z: number;
  rotY: number;
  wide: boolean;
}

export interface DepotZone {
  x: number;
  z: number;
}

export interface Watchdog {
  id: number;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  heading: number;
  chasing: boolean;
  runCycle: number;
  barkCooldown: number;
}

export interface Ped {
  id: number; x: number; z: number; heading: number;
  alive: boolean; timer: number;
}

export interface Projectile {
  x: number; z: number; dx: number; dz: number; life: number; damage: number;
}

export interface GroceryBag {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  bounces: number;
  active: boolean;
}

export interface DeliveryTarget {
  id: number;
  x: number;
  z: number;
  vip: boolean;
  curbsideProgress: number;
}

export interface GroundEffect {
  id: number;
  x: number;
  z: number;
  color: string;
  radius: number;
  life: number;
  maxLife: number;
}

export interface GroceryMess {
  id: number;
  x: number;
  z: number;
  rotY: number;
  variant: number;
}

export interface ScoreEvent {
  id: number;
  text: string;
  color: string;
  timeBonus: number;
}

export interface Barrel {
  id: number; x: number; z: number; alive: boolean; explodeTimer: number;
}

export interface Pickup {
  id: number; x: number; z: number; weaponId: string; taken: boolean;
}

export interface WorldInput {
  forward: number; // -1..1 (W/Up = +1, S/Down = -1)
  steer: number; // -1..1 (A/Left = +1, D/Right = -1)
  easySteer: boolean;
  handbrake: boolean;
  boost: boolean;
  smartToss: boolean;
  tossLeft: boolean;
  tossRight: boolean;
  horn: boolean;
  fire: boolean;
  interact: boolean;
}

const PLAYER_WALK_SPEED = 6;
const ENTER_RANGE = 3.8;
const EXPLOSION_RADIUS = 5;
const EXPLOSION_DAMAGE = 80;

export const SHIFT_DURATION = 60;
export const MAX_CARGO = 8;
const ACTIVE_TARGET_COUNT = 4;
const TOSS_COOLDOWN = 0.25;
const TOSS_SIDE_SPEED = 15.5;
const TOSS_UP_SPEED = 6.8;
const GRAVITY = 22;

const BULLSEYE_RADIUS = 2.0;
const DELIVERY_RADIUS = 4.1;
const CURBSIDE_RADIUS = 5.4;
const CURBSIDE_HOLD_TIME = 0.32;

export class World {
  grid: CollisionGrid;
  player: PlayerState;
  vehicles: WorldVehicle[] = [];
  peds: Ped[] = [];
  projectiles: Projectile[] = [];
  bags: GroceryBag[] = [];
  targets: DeliveryTarget[] = [];
  effects: GroundEffect[] = [];
  messes: GroceryMess[] = [];
  props: KnockableProp[] = [];
  ramps: RampObj[] = [];
  depot: DepotZone | null = null;
  dogs: Watchdog[] = [];
  events: ScoreEvent[] = [];
  barrels: Barrel[] = [];
  pickups: Pickup[] = [];

  phase: ShiftPhase = 'ready';
  endReason: 'time' | 'dog' = 'time';
  timeLeft = SHIFT_DURATION;
  cargo = MAX_CARGO;
  score = 0;
  deliveries = 0;
  bullseyes = 0;
  vipDeliveries = 0;
  bagsThrown = 0;
  eggsBumped = 0;
  topSpeed = 0;
  bonusTimeEarned = 0;
  streak = 0;
  bestStreak = 0;
  boostEnergy = 100;
  cameraShake = 0;

  private fireCooldown = 0;
  private tossCooldown = 0;
  private crashCooldown = 0;
  private lastCountdownSec = -1;
  private nextId = 1;
  private candidateSpots: { x: number; z: number }[] = [];

  map: MapData;
  tileTypes: TileType[];
  vehicleConfigs: Record<string, VehicleConfig>;
  weaponConfigs: Record<string, WeaponConfig>;

  constructor(
    map: MapData,
    tileTypes: TileType[],
    vehicleConfigs: Record<string, VehicleConfig>,
    weaponConfigs: Record<string, WeaponConfig>,
  ) {
    this.map = map;
    this.tileTypes = tileTypes;
    this.vehicleConfigs = vehicleConfigs;
    this.weaponConfigs = weaponConfigs;
    this.grid = new CollisionGrid(map, tileTypes);
    this.player = {
      x: map.playerSpawn.position.x,
      z: map.playerSpawn.position.z,
      heading: map.playerSpawn.rotationY,
      health: 100,
      inVehicle: null,
      weaponId: null,
      ammo: 0,
      walkSpeed: PLAYER_WALK_SPEED,
      isMoving: false,
      walkCycle: 0,
    };

    this.buildCandidateDeliverySpots();
    this.resetEntities();
  }

  get multiplier(): number {
    return Math.min(8, 1 + Math.floor(this.streak / 2));
  }

  /** Seamlessly updates the collision grid, delivery pool, and new props when the neighborhood expands. */
  updateMap(newMap: MapData) {
    const prevCount = this.map.objects.length;
    this.map = newMap;
    this.grid = new CollisionGrid(newMap, this.tileTypes);
    this.buildCandidateDeliverySpots();
    for (let i = prevCount; i < newMap.objects.length; i++) {
      const o = newMap.objects[i];
      if (o.presetId === 'tree' || o.presetId === 'bush') {
        this.props.push({
          id: this.nextId++,
          presetId: o.presetId,
          x: o.position.x,
          z: o.position.z,
          baseRotY: o.rotationY,
          knocked: false,
          fallDir: 0,
          tilt: 0,
          tiltVel: 0,
          slideVx: 0,
          slideVz: 0,
        });
      } else if (o.presetId === 'ramp' || o.presetId === 'bridge_ramp') {
        this.ramps.push({
          x: o.position.x,
          z: o.position.z,
          rotY: o.rotationY,
          wide: o.presetId === 'bridge_ramp',
        });
      }
    }
    this.pushEvent('NEW NEIGHBORHOOD EXPANDED!', '#22e6ff', 0);
  }

  private buildCandidateDeliverySpots() {
    const spots: { x: number; z: number }[] = [];
    const { width, height, tiles } = this.map;
    const ox = this.map.originTileX ?? 0;
    const oz = this.map.originTileZ ?? 0;

    const isRoad = (t: string) => t === 'road' || t === 'road_h' || t === 'road_v' || t === 'intersection';
    const isHouseOrBldg = (t: string) =>
      t === 'house_pad' ||
      t === 'house_coral' ||
      t === 'house_teal' ||
      t === 'house_peach' ||
      t === 'house_lavender' ||
      t === 'building' ||
      t === 'building_tall';

    // Prefer front-yard grass tiles sitting right between a single-family house and a sidewalk!
    for (let rz = 1; rz < height - 1; rz++) {
      for (let rx = 1; rx < width - 1; rx++) {
        const t = tiles[rz * width + rx];
        const neighbors = [
          tiles[(rz - 1) * width + rx],
          tiles[(rz + 1) * width + rx],
          tiles[rz * width + (rx - 1)],
          tiles[rz * width + (rx + 1)],
        ];
        const nearHouse = neighbors.some(isHouseOrBldg);
        const nearSidewalk = neighbors.includes('sidewalk');
        const nearRoad = neighbors.some(isRoad);

        if ((t === 'driveway' || t === 'grass') && nearHouse && nearSidewalk) {
          spots.push({
            x: (ox + rx + 0.5) * TILE_SIZE,
            z: (oz + rz + 0.5) * TILE_SIZE,
          });
        } else if (t === 'sidewalk' && nearHouse && nearRoad) {
          spots.push({
            x: (ox + rx + 0.5) * TILE_SIZE,
            z: (oz + rz + 0.5) * TILE_SIZE,
          });
        }
      }
    }

    // Fallback for custom Tiled maps
    if (spots.length < ACTIVE_TARGET_COUNT) {
      for (let rz = 1; rz < height - 1; rz++) {
        for (let rx = 1; rx < width - 1; rx++) {
          if (tiles[rz * width + rx] === 'sidewalk') {
            spots.push({ x: (ox + rx + 0.5) * TILE_SIZE, z: (oz + rz + 0.5) * TILE_SIZE });
          }
        }
      }
    }
    this.candidateSpots = spots;
  }

  private resetEntities() {
    this.vehicles = [];
    this.peds = [];
    this.projectiles = [];
    this.bags = [];
    this.targets = [];
    this.effects = [];
    this.messes = [];
    this.props = [];
    this.ramps = [];
    this.depot = null;
    this.dogs = [];
    this.events = [];
    this.barrels = [];
    this.pickups = [];

    let playerTruckId: number | null = null;
    for (const v of this.map.vehicleSpawns) {
      const id = this.nextId++;
      this.vehicles.push({
        id,
        presetId: v.presetId,
        state: { x: v.position.x, z: v.position.z, heading: v.rotationY, speed: 0, lateral: 0 },
        y: 0,
        vy: 0,
        pitch: 0,
        knockVx: 0,
        knockVz: 0,
        angVel: 0,
        stuntReady: false,
        jumpedWater: false,
        lastSafeX: v.position.x,
        lastSafeZ: v.position.z,
        health: 100,
        alive: true,
        traffic: v.traffic ?? false,
      });
      if (playerTruckId === null && (v.presetId === 'blue_truck' || !v.traffic)) {
        playerTruckId = id;
      }
    }

    const truck = this.vehicles.find((v) => v.id === playerTruckId);
    if (truck) {
      truck.traffic = false;
      this.player = {
        x: truck.state.x,
        z: truck.state.z,
        heading: truck.state.heading,
        health: 100,
        inVehicle: truck.id,
        weaponId: null,
        ammo: 0,
        walkSpeed: PLAYER_WALK_SPEED,
        isMoving: false,
        walkCycle: 0,
      };
    } else {
      this.player = {
        x: this.map.playerSpawn.position.x,
        z: this.map.playerSpawn.position.z,
        heading: this.map.playerSpawn.rotationY,
        health: 100,
        inVehicle: null,
        weaponId: null,
        ammo: 0,
        walkSpeed: PLAYER_WALK_SPEED,
        isMoving: false,
        walkCycle: 0,
      };
    }

    for (const p of this.map.pedestrianSpawns) {
      this.peds.push({ id: this.nextId++, x: p.x, z: p.z, heading: 0, alive: true, timer: 0 });
    }
    for (const o of this.map.objects) {
      if (o.presetId === 'barrel') {
        this.barrels.push({ id: this.nextId++, x: o.position.x, z: o.position.z, alive: true, explodeTimer: -1 });
      } else if (o.presetId === 'tree' || o.presetId === 'bush') {
        this.props.push({
          id: this.nextId++,
          presetId: o.presetId,
          x: o.position.x,
          z: o.position.z,
          baseRotY: o.rotationY,
          knocked: false,
          fallDir: 0,
          tilt: 0,
          tiltVel: 0,
          slideVx: 0,
          slideVz: 0,
        });
      } else if (o.presetId === 'ramp' || o.presetId === 'bridge_ramp') {
        this.ramps.push({
          x: o.position.x,
          z: o.position.z,
          rotY: o.rotationY,
          wide: o.presetId === 'bridge_ramp',
        });
      } else if (o.presetId === 'warehouse') {
        // Loading bay sits 7.5 units in front of the warehouse (along its facing direction)
        this.depot = {
          x: o.position.x + Math.sin(o.rotationY) * 7.5,
          z: o.position.z + Math.cos(o.rotationY) * 7.5,
        };
      } else if (o.presetId === 'dog') {
        this.dogs.push({
          id: this.nextId++,
          homeX: o.position.x,
          homeZ: o.position.z,
          x: o.position.x,
          z: o.position.z,
          heading: o.rotationY,
          chasing: false,
          runCycle: 0,
          barkCooldown: 0,
        });
      } else if (this.weaponConfigs[o.presetId]) {
        this.pickups.push({ id: this.nextId++, x: o.position.x, z: o.position.z, weaponId: o.presetId, taken: false });
      }
    }

    this.refillTargets();
  }

  startShift() {
    this.phase = 'playing';
    this.endReason = 'time';
    this.timeLeft = SHIFT_DURATION;
    this.cargo = MAX_CARGO;
    this.score = 0;
    this.deliveries = 0;
    this.bullseyes = 0;
    this.vipDeliveries = 0;
    this.bagsThrown = 0;
    this.eggsBumped = 0;
    this.topSpeed = 0;
    this.bonusTimeEarned = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.boostEnergy = 100;
    this.cameraShake = 0;
    this.lastCountdownSec = -1;
    this.resetEntities();
    this.pushEvent('SHIFT LIVE! SPACE TO SMART-TOSS', '#22e6ff', 0);
    sfx.startMusic();
  }

  private refillTargets() {
    if (this.candidateSpots.length === 0) return;
    while (this.targets.length < ACTIVE_TARGET_COUNT) {
      const hasVip = this.targets.some((t) => t.vip);
      const spot = this.pickNeighborhoodSpot();
      if (!spot) break;
      this.targets.push({
        id: this.nextId++,
        x: spot.x,
        z: spot.z,
        vip: !hasVip,
        curbsideProgress: 0,
      });
    }
  }

  private pickNeighborhoodSpot(): { x: number; z: number } | null {
    // Prefer spots within a fun driving radius (16..75 units from player) and spread out from other targets
    const nearby = this.candidateSpots.filter((s) => {
      const d2 = this.dist2(s.x, s.z, this.player.x, this.player.z);
      if (d2 < 14 * 14 || d2 > 75 * 75) return false;
      for (const t of this.targets) {
        if (this.dist2(s.x, s.z, t.x, t.z) < 20 * 20) return false;
      }
      return true;
    });
    const list = nearby.length > 0 ? nearby : this.candidateSpots;
    if (list.length === 0) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  private pushEvent(text: string, color: string, timeBonus = 0) {
    this.events.unshift({ id: this.nextId++, text, color, timeBonus });
    if (this.events.length > 5) this.events.length = 5;
  }

  private spawnEffect(x: number, z: number, color: string, radius = 1.6, maxLife = 0.7) {
    this.effects.push({ id: this.nextId++, x, z, color, radius, life: maxLife, maxLife });
  }

  private dist2(ax: number, az: number, bx: number, bz: number): number {
    const dx = ax - bx, dz = az - bz;
    return dx * dx + dz * dz;
  }

  step(input: WorldInput, dt: number) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.tossCooldown = Math.max(0, this.tossCooldown - dt);
    this.crashCooldown = Math.max(0, this.crashCooldown - dt);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);

    if (this.phase !== 'playing') {
      sfx.updateDriving(0, false, false, 0, false);
      this.stepTraffic(dt);
      this.stepPeds(dt);
      this.stepEffects(dt);
      return;
    }

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const ceilSec = Math.ceil(this.timeLeft);
    if (ceilSec <= 10 && ceilSec > 0 && ceilSec !== this.lastCountdownSec) {
      this.lastCountdownSec = ceilSec;
      sfx.countdownBeep(ceilSec <= 3);
    }
    if (this.timeLeft <= 0) {
      this.phase = 'finished';
      sfx.updateDriving(0, false, false, 0, false);
      sfx.shiftEnd();
      return;
    }

    if (input.horn) sfx.horn();
    if (input.interact) this.toggleVehicle();
    if (this.player.inVehicle !== null) this.stepDriving(input, dt);
    else {
      sfx.updateDriving(0, false, false, 0, false);
      this.stepOnFoot(input, dt);
    }

    if (input.smartToss) this.smartTossGrocery();
    else if (input.tossLeft) this.tossGrocery(1);
    else if (input.tossRight) this.tossGrocery(-1);

    this.stepTraffic(dt);
    this.stepVehicleImpulses(dt);
    this.stepKnockableProps(dt);
    this.stepDepotRestock();
    this.stepDogs(dt);
    this.stepPeds(dt);
    this.stepBags(dt);
    this.stepCurbsideDeliveries(dt);
    this.stepProjectiles(dt);
    this.stepBarrels(dt);
    this.stepEffects(dt);
    this.checkPickups();
  }

  /** Automatically throws a grocery bag toward the nearest glowing porch target! */
  private smartTossGrocery() {
    if (this.tossCooldown > 0) return;
    if (this.cargo <= 0) {
      this.tossCooldown = 0.55;
      this.pushEvent('OUT OF GROCERIES! HIT THE DEPOT!', '#ff4fa3', 0);
      sfx.emptyBuzz();
      return;
    }
    const p = this.player;
    let nearest: DeliveryTarget | null = null;
    let bestD2 = 28 * 28; // within 28 units
    for (const t of this.targets) {
      const d2 = this.dist2(p.x, p.z, t.x, t.z);
      if (d2 < bestD2) {
        bestD2 = d2;
        nearest = t;
      }
    }

    if (nearest) {
      this.tossCooldown = TOSS_COOLDOWN;
      this.cargo -= 1;
      const flightTime = (2 * TOSS_UP_SPEED) / GRAVITY; // ~0.62s
      const dx = nearest.x - p.x;
      const dz = nearest.z - p.z;
      const dist = Math.max(0.1, Math.sqrt(dx * dx + dz * dz));
      // Slight aim assist toward the porch while still rewarding close timing!
      const speed = Math.min(22, dist / flightTime);
      this.bags.push({
        id: this.nextId++,
        x: p.x + (dx / dist) * 1.1,
        y: 1.5,
        z: p.z + (dz / dist) * 1.1,
        vx: (dx / dist) * speed,
        vy: TOSS_UP_SPEED,
        vz: (dz / dist) * speed,
        rotY: p.heading,
        bounces: 0,
        active: true,
      });
      this.bagsThrown += 1;
      sfx.toss();
      if (this.cargo === 0) this.pushEvent('TRUCK EMPTY! RETURN TO FRESH DEPOT!', '#4ade80', 0);
      return;
    }

    // Fallback: toss right if no target is close
    this.tossGrocery(-1);
  }

  private tossGrocery(side: 1 | -1) {
    if (this.tossCooldown > 0) return;
    if (this.cargo <= 0) {
      this.tossCooldown = 0.55;
      this.pushEvent('OUT OF GROCERIES! HIT THE DEPOT!', '#ff4fa3', 0);
      sfx.emptyBuzz();
      return;
    }
    this.tossCooldown = TOSS_COOLDOWN;
    this.cargo -= 1;

    const p = this.player;
    const h = p.heading;
    const leftX = Math.cos(h);
    const leftZ = -Math.sin(h);

    let forwardSpeed = 0;
    if (p.inVehicle !== null) {
      const v = this.vehicles.find((vh) => vh.id === p.inVehicle);
      if (v) forwardSpeed = v.state.speed;
    }

    const vx = Math.sin(h) * forwardSpeed * 0.55 + leftX * side * TOSS_SIDE_SPEED;
    const vz = Math.cos(h) * forwardSpeed * 0.55 + leftZ * side * TOSS_SIDE_SPEED;

    this.bags.push({
      id: this.nextId++,
      x: p.x + leftX * side * 1.15,
      y: 1.5,
      z: p.z + leftZ * side * 1.15,
      vx,
      vy: TOSS_UP_SPEED,
      vz,
      rotY: h,
      bounces: 0,
      active: true,
    });
    this.bagsThrown += 1;
    sfx.toss();
    if (this.cargo === 0) this.pushEvent('TRUCK EMPTY! RETURN TO FRESH DEPOT!', '#4ade80', 0);
  }

  private completeTarget(target: DeliveryTarget, kind: 'bullseye' | 'good' | 'curbside') {
    this.targets = this.targets.filter((t) => t.id !== target.id);
    this.deliveries += 1;
    if (target.vip) this.vipDeliveries += 1;
    this.streak += 1;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;

    const mult = this.multiplier;
    const vipMult = target.vip ? 2 : 1;
    const base = kind === 'bullseye' ? 250 : kind === 'curbside' ? 150 : 100;
    const pts = base * mult * vipMult;
    this.score += pts;

    let timeBonus = 0;
    if (kind === 'bullseye') {
      this.bullseyes += 1;
      timeBonus = this.streak >= 3 ? 5 : 3;
      sfx.bullseye(this.streak);
    } else {
      timeBonus = this.streak >= 4 ? 3 : 2;
      sfx.delivery(this.streak);
    }
    this.bonusTimeEarned += timeBonus;
    this.timeLeft = Math.min(SHIFT_DURATION + 30, this.timeLeft + timeBonus);

    const vipTag = target.vip ? 'VIP 2x ' : '';
    const label =
      kind === 'bullseye'
        ? `BULLSEYE! ${vipTag}+${pts}`
        : kind === 'curbside'
          ? `CURBSIDE! ${vipTag}+${pts}`
          : `DELIVERED! ${vipTag}+${pts}`;
    const color = kind === 'bullseye' ? '#ffd166' : target.vip ? '#ff4fa3' : '#22e6ff';
    this.pushEvent(label, color, timeBonus);
    this.spawnEffect(target.x, target.z, color, kind === 'bullseye' ? 3.4 : 2.5, 0.85);

    this.refillTargets();
  }

  private stepBags(dt: number) {
    for (const bag of this.bags) {
      if (!bag.active) continue;
      const prevX = bag.x;
      const prevZ = bag.z;
      bag.x += bag.vx * dt;
      bag.z += bag.vz * dt;
      bag.y += bag.vy * dt;
      bag.vy -= GRAVITY * dt;
      bag.rotY += (9 + bag.bounces * 4) * dt;

      if (this.grid.isSolidAt(bag.x, bag.z)) {
        const hit = this.findHitTarget(bag.x, bag.z);
        if (hit) {
          this.completeTarget(hit.target, hit.dist <= BULLSEYE_RADIUS ? 'bullseye' : 'good');
          bag.active = false;
        } else if (bag.bounces < 2) {
          // Ricochet off house wall and tumble away!
          bag.x = prevX;
          bag.z = prevZ;
          bag.vx *= -0.52;
          bag.vz *= -0.52;
          bag.vy = Math.max(2.2, bag.vy * 0.5);
          bag.bounces += 1;
          sfx.toss();
        } else {
          this.onBagMiss(prevX, prevZ);
          bag.active = false;
        }
        continue;
      }

      if (bag.y <= 0.2) {
        const hit = this.findHitTarget(bag.x, bag.z);
        if (hit) {
          this.completeTarget(hit.target, hit.dist <= BULLSEYE_RADIUS ? 'bullseye' : 'good');
          bag.active = false;
        } else if (bag.bounces < 2) {
          // Bounce & tumble across the pavement before splattering!
          bag.y = 0.22;
          bag.vy = Math.max(2.8, Math.abs(bag.vy) * 0.48);
          bag.vx *= 0.64;
          bag.vz *= 0.64;
          bag.bounces += 1;
          this.spawnEffect(bag.x, bag.z, '#ffad73', 0.75, 0.28);
        } else {
          this.onBagMiss(bag.x, bag.z);
          bag.active = false;
        }
      }
    }
    this.bags = this.bags.filter((b) => b.active);
  }

  private findHitTarget(x: number, z: number): { target: DeliveryTarget; dist: number } | null {
    let best: DeliveryTarget | null = null;
    let bestD2 = DELIVERY_RADIUS * DELIVERY_RADIUS;
    for (const t of this.targets) {
      const d2 = this.dist2(x, z, t.x, t.z);
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = t;
      }
    }
    return best ? { target: best, dist: Math.sqrt(bestD2) } : null;
  }

  private onBagMiss(x: number, z: number) {
    if (this.streak > 0) {
      this.streak = 0;
      this.pushEvent('SPLAT! STREAK RESET', '#ff7a90', 0);
    }
    this.messes.push({
      id: this.nextId++,
      x,
      z,
      rotY: Math.random() * Math.PI * 2,
      variant: this.nextId % 3,
    });
    if (this.messes.length > 60) this.messes.shift();
    this.spawnEffect(x, z, '#ff4fa3', 1.25, 0.5);
    sfx.splat();
  }

  private stepCurbsideDeliveries(dt: number) {
    if (this.player.inVehicle === null || this.cargo <= 0) return;
    const v = this.vehicles.find((vh) => vh.id === this.player.inVehicle);
    if (!v) return;
    const slowEnough = Math.abs(v.state.speed) < 9.5;
    for (const t of [...this.targets]) {
      const d2 = this.dist2(v.state.x, v.state.z, t.x, t.z);
      if (slowEnough && d2 <= CURBSIDE_RADIUS * CURBSIDE_RADIUS) {
        t.curbsideProgress = Math.min(1, t.curbsideProgress + dt / CURBSIDE_HOLD_TIME);
        if (t.curbsideProgress >= 1) {
          this.cargo = Math.max(0, this.cargo - 1);
          this.completeTarget(t, 'curbside');
          if (this.cargo === 0) this.pushEvent('TRUCK EMPTY! RETURN TO FRESH DEPOT!', '#4ade80', 0);
        }
      } else {
        t.curbsideProgress = Math.max(0, t.curbsideProgress - dt * 2);
      }
    }
  }

  private stepDepotRestock() {
    if (!this.depot || this.cargo >= MAX_CARGO) return;
    const d2 = this.dist2(this.player.x, this.player.z, this.depot.x, this.depot.z);
    if (d2 <= 6.2 * 6.2) {
      const bonus = this.cargo <= 2 ? 3 : 0;
      this.cargo = MAX_CARGO;
      if (bonus > 0) {
        this.timeLeft = Math.min(SHIFT_DURATION + 30, this.timeLeft + bonus);
        this.bonusTimeEarned += bonus;
      }
      this.pushEvent(`RESTOCKED! ${MAX_CARGO}/${MAX_CARGO} BAGS`, '#4ade80', bonus);
      this.spawnEffect(this.depot.x, this.depot.z, '#4ade80', 4.0, 0.85);
      sfx.restock();
    }
  }

  private stepDogs(dt: number) {
    const p = this.player;
    const inTruck = p.inVehicle !== null;
    const truckSpeed = inTruck
      ? Math.abs(this.vehicles.find((vh) => vh.id === p.inVehicle)?.state.speed ?? 0)
      : 0;

    for (const dog of this.dogs) {
      dog.barkCooldown = Math.max(0, dog.barkCooldown - dt);
      const distHomeToPlayer = Math.sqrt(this.dist2(dog.homeX, dog.homeZ, p.x, p.z));
      const distDogToPlayer = Math.sqrt(this.dist2(dog.x, dog.z, p.x, p.z));

      const alertRadius = inTruck ? 11.5 : 14.5;
      const leashRadius = 24;

      if (!dog.chasing && distDogToPlayer < alertRadius) {
        dog.chasing = true;
        if (dog.barkCooldown <= 0) {
          dog.barkCooldown = 2.4;
          sfx.bark();
          this.pushEvent('WATCHDOG! RUN!', '#ef4444', 0);
        }
      } else if (dog.chasing && distHomeToPlayer > leashRadius) {
        dog.chasing = false;
      }

      if (dog.chasing) {
        // Sprint toward the player!
        const dx = p.x - dog.x;
        const dz = p.z - dog.z;
        const dist = Math.max(0.01, Math.sqrt(dx * dx + dz * dz));
        dog.heading = Math.atan2(dx, dz);
        const dogSpeed = 9.2;
        const nx = dog.x + (dx / dist) * dogSpeed * dt;
        const nz = dog.z + (dz / dist) * dogSpeed * dt;
        [dog.x, dog.z] = this.grid.resolveCircle(nx, nz, 0.45, dog.x, dog.z);
        dog.runCycle += dt * 18;

        if (dog.barkCooldown <= 0 && dist < 9) {
          dog.barkCooldown = 2.6;
          sfx.bark();
        }

        // Catch condition: catches player on foot OR if truck is stopped/crawling!
        const caughtOnFoot = !inTruck && dist < 1.55;
        const caughtStoppedTruck = inTruck && truckSpeed < 4.5 && dist < 2.4;
        if (caughtOnFoot || caughtStoppedTruck) {
          this.endReason = 'dog';
          this.phase = 'finished';
          sfx.updateDriving(0, false, false, 0, false);
          sfx.bark();
          sfx.shiftEnd();
          return;
        }
      } else {
        // Trot back to home yard
        const dx = dog.homeX - dog.x;
        const dz = dog.homeZ - dog.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 0.5) {
          dog.heading = Math.atan2(dx, dz);
          dog.x += (dx / dist) * 4.5 * dt;
          dog.z += (dz / dist) * 4.5 * dt;
          dog.runCycle += dt * 10;
        }
      }
    }
  }

  private stepEffects(dt: number) {
    for (const ef of this.effects) ef.life -= dt;
    this.effects = this.effects.filter((ef) => ef.life > 0);
  }

  private toggleVehicle() {
    const p = this.player;
    if (p.inVehicle !== null) {
      const v = this.vehicles.find((v) => v.id === p.inVehicle)!;
      p.inVehicle = null;
      p.x = v.state.x + Math.cos(v.state.heading) * 2.2;
      p.z = v.state.z - Math.sin(v.state.heading) * 2.2;
      return;
    }
    let bestBlueTruck: WorldVehicle | null = null;
    let bestD = ENTER_RANGE * ENTER_RANGE;
    let nearOtherCar = false;
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      const d = this.dist2(p.x, p.z, v.state.x, v.state.z);
      if (d < ENTER_RANGE * ENTER_RANGE) {
        if (v.presetId === 'blue_truck' && d < bestD) {
          bestD = d;
          bestBlueTruck = v;
        } else if (v.presetId !== 'blue_truck') {
          nearOtherCar = true;
        }
      }
    }
    if (bestBlueTruck) {
      p.inVehicle = bestBlueTruck.id;
      bestBlueTruck.traffic = false;
    } else if (nearOtherCar) {
      this.pushEvent("THAT'S NOT YOUR BLUE TRUCK!", '#ffad73', 0);
      sfx.emptyBuzz();
    }
  }

  private stepOnFoot(input: WorldInput, dt: number) {
    const p = this.player;
    let moved = false;

    if (input.easySteer) {
      // Easy screen-directional movement matching Easy Drive mode (+forward = +Z, +steer = +X)
      const dx = input.steer;
      const dz = input.forward;
      const len = Math.hypot(dx, dz);
      if (len > 0.01) {
        const ux = dx / len;
        const uz = dz / len;
        const targetHeading = Math.atan2(ux, uz);
        const diff = Math.atan2(
          Math.sin(targetHeading - p.heading),
          Math.cos(targetHeading - p.heading),
        );
        p.heading += diff * Math.min(1, 14 * dt);

        const speed = p.walkSpeed * (input.boost ? 1.4 : 1);
        const nx = p.x + ux * speed * dt;
        const nz = p.z + uz * speed * dt;
        [p.x, p.z] = this.grid.resolveCircle(nx, nz, PLAYER_RADIUS, p.x, p.z);
        moved = true;
      }
    } else {
      // Classic tank controls matching Classic Drive mode
      if (input.steer !== 0) p.heading += input.steer * 3.4 * dt;
      if (input.forward !== 0) {
        const speed = p.walkSpeed * input.forward * (input.forward < 0 ? 0.65 : input.boost ? 1.4 : 1);
        const nx = p.x + Math.sin(p.heading) * speed * dt;
        const nz = p.z + Math.cos(p.heading) * speed * dt;
        [p.x, p.z] = this.grid.resolveCircle(nx, nz, PLAYER_RADIUS, p.x, p.z);
        moved = true;
      }
    }

    p.isMoving = moved;
    if (moved) {
      p.walkCycle += dt * (input.boost ? 14 : 10);
    }

    if (input.fire && p.weaponId && this.fireCooldown === 0 && p.ammo > 0) {
      const w = this.weaponConfigs[p.weaponId];
      this.fireCooldown = 1 / w.fireRate;
      p.ammo--;
      this.projectiles.push({
        x: p.x + Math.sin(p.heading) * 0.8,
        z: p.z + Math.cos(p.heading) * 0.8,
        dx: Math.sin(p.heading) * w.projectileSpeed,
        dz: Math.cos(p.heading) * w.projectileSpeed,
        life: w.range / w.projectileSpeed,
        damage: w.damage,
      });
    }
  }

  private stepDriving(input: WorldInput, dt: number) {
    const v = this.vehicles.find((v) => v.id === this.player.inVehicle);
    if (!v || !v.alive) { this.player.inVehicle = null; return; }
    const baseCfg = this.vehicleConfigs[v.presetId] ?? Object.values(this.vehicleConfigs)[0];

    // Translate Easy Arcade Steering (screen-directional WASD) OR Classic Car Steering
    let throttle = input.forward;
    let steer = input.steer;
    if (input.easySteer) {
      const hasDir = input.forward !== 0 || input.steer !== 0;
      if (hasDir) {
        // Screen UP (+forward) = +Z, Screen LEFT (+steer) = +X
        const desiredHeading = Math.atan2(input.steer, input.forward);
        const diff = Math.atan2(
          Math.sin(desiredHeading - v.state.heading),
          Math.cos(desiredHeading - v.state.heading),
        );
        steer = Math.max(-1, Math.min(1, diff * 2.9));
        // If doing a tight 180 turn, ease throttle slightly so the truck pivots crisply
        throttle = Math.abs(diff) > 2.25 ? 0.35 : 1;
      } else {
        throttle = 0;
        steer = 0;
      }
    }

    const boosting = input.boost && throttle > 0 && this.boostEnergy > 4;
    if (boosting) {
      this.boostEnergy = Math.max(0, this.boostEnergy - 40 * dt);
    } else {
      this.boostEnergy = Math.min(100, this.boostEnergy + 22 * dt);
    }
    const cfg = boosting
      ? { ...baseCfg, maxSpeed: baseCfg.maxSpeed * 1.38, acceleration: baseCfg.acceleration * 1.45 }
      : baseCfg;

    const prevSpeed = Math.abs(v.state.speed);
    const isAirborne = v.y > 0.35;
    if (!isAirborne && !this.grid.isWaterAt(v.state.x, v.state.z)) {
      v.lastSafeX = v.state.x;
      v.lastSafeZ = v.state.z;
    }

    v.state = stepVehicle(
      v.state,
      { throttle, steer, handbrake: input.handbrake },
      cfg,
      this.grid,
      dt,
      isAirborne,
    );

    const absSpeed = Math.abs(v.state.speed);
    if (absSpeed > this.topSpeed) this.topSpeed = absSpeed;

    // Check Stunt Jump Ramps & Broken-Bridge Canal Ramps!
    if (v.y <= 0.12 && absSpeed > 7.5) {
      for (const ramp of this.ramps) {
        const hitR = ramp.wide ? 3.8 : 2.6;
        if (this.dist2(v.state.x, v.state.z, ramp.x, ramp.z) < hitR * hitR) {
          if (ramp.wide) {
            // Broken Bridge Super-Launch across the Miami Canal!
            v.vy = Math.min(16.5, 11.4 + absSpeed * 0.16);
            if (v.state.speed > 0) v.state.speed = Math.max(v.state.speed, 19.5);
          } else {
            v.vy = Math.min(13.5, 6.2 + absSpeed * 0.28);
          }
          v.y = 0.45;
          v.stuntReady = true;
          v.jumpedWater = false;
          sfx.toss();
          break;
        }
      }
    }

    // Airborne jump arc, mid-air canal tracking & landing bonus / splash recovery
    if (v.y > 0 || v.vy > 0) {
      if (this.grid.isWaterAt(v.state.x, v.state.z)) {
        v.jumpedWater = true;
      }
      v.y += v.vy * dt;
      v.vy -= 26 * dt;
      v.pitch = Math.max(-0.35, Math.min(0.45, -v.vy * 0.036));
      if (v.y <= 0) {
        v.y = 0;
        v.vy = 0;
        v.pitch = 0;
        this.cameraShake = Math.max(this.cameraShake, 0.26);

        if (this.grid.isWaterAt(v.state.x, v.state.z)) {
          // Fell short into the canal — splash & recover cleanly to the bank!
          this.spawnEffect(v.state.x, v.state.z, '#22e6ff', 3.4, 0.65);
          v.state.x = v.lastSafeX;
          v.state.z = v.lastSafeZ;
          v.state.speed = 0;
          v.stuntReady = false;
          v.jumpedWater = false;
          this.pushEvent('SPLASH! HIT THE RAMP FASTER!', '#22e6ff', 0);
          sfx.splat();
        } else if (v.stuntReady) {
          v.stuntReady = false;
          if (v.jumpedWater) {
            v.jumpedWater = false;
            this.score += 300;
            this.timeLeft = Math.min(SHIFT_DURATION + 30, this.timeLeft + 2);
            this.bonusTimeEarned += 2;
            this.pushEvent('CANAL JUMP! +300', '#ffd166', 2);
            this.spawnEffect(v.state.x, v.state.z, '#ffd166', 3.8, 0.75);
            sfx.bullseye(this.streak);
          } else {
            this.score += 100;
            this.pushEvent('STUNT AIR! +100', '#22e6ff', 0);
            this.spawnEffect(v.state.x, v.state.z, '#22e6ff', 2.8, 0.55);
            sfx.delivery(this.streak);
          }
        }
      }
    } else {
      v.pitch = 0;
    }

    // Update live diesel truck engine, turbo spool & tire screech sound!
    const speedNorm = absSpeed / Math.max(1, baseCfg.maxSpeed);
    const slipNorm = v.y > 0.2 ? 0 : Math.abs(v.state.lateral) / 10;
    sfx.updateDriving(speedNorm, throttle !== 0, boosting, slipNorm, true);

    // Pneumatic delivery truck air-brake hiss when braking hard from cruising speed
    if (v.y <= 0.1 && prevSpeed > 13 && (input.handbrake || (throttle <= 0 && Math.abs(v.state.speed) < prevSpeed - 0.55))) {
      sfx.airBrake();
    }

    // Only penalize hard head-on slams (not gentle curb slides)
    if (prevSpeed > 13 && v.state.speed < 0 && throttle > 0) {
      this.onCargoBump();
    }

    // Real momentum-transfer car-to-car collisions (skip if jumping OVER the car!)
    if (v.y < 1.55) {
      for (const other of this.vehicles) {
        if (!other.alive || other.id === v.id) continue;
        const d2 = this.dist2(v.state.x, v.state.z, other.state.x, other.state.z);
        if (d2 < 3.1 * 3.1) {
          const dist = Math.max(0.1, Math.sqrt(d2));
          const nx = (v.state.x - other.state.x) / dist;
          const nz = (v.state.z - other.state.z) / dist;
          const push = (3.1 - dist) * 0.65;
          v.state.x += nx * push * 0.55;
          v.state.z += nz * push * 0.55;
          other.state.x -= nx * push * 0.85;
          other.state.z -= nz * push * 0.85;

          // Transfer real knockback velocity & spin to the hit car!
          const impact = Math.max(6, prevSpeed * 0.88);
          other.knockVx -= nx * impact;
          other.knockVz -= nz * impact;
          other.angVel = (Math.sin(v.state.heading) * nz - Math.cos(v.state.heading) * nx >= 0 ? 1 : -1) * Math.min(7, 2.5 + prevSpeed * 0.18);
          other.state.speed *= 0.3;

          v.state.speed *= 0.52;
          this.spawnEffect((v.state.x + other.state.x) * 0.5, (v.state.z + other.state.z) * 0.5, '#ffd166', 1.7, 0.35);
          if (prevSpeed > 9) this.onCargoBump();
          else sfx.crash();
        }
      }
    }

    this.player.x = v.state.x;
    this.player.z = v.state.z;
    this.player.heading = v.state.heading;

    for (const b of this.barrels) {
      if (b.alive && b.explodeTimer < 0 && this.dist2(b.x, b.z, v.state.x, v.state.z) < 2.5) {
        b.explodeTimer = 0.2;
      }
    }
  }

  private onCargoBump() {
    if (this.crashCooldown > 0) return;
    this.crashCooldown = 1.5;
    this.cameraShake = 0.5;
    this.eggsBumped += 1;
    this.streak = 0;
    this.score = Math.max(0, this.score - 25);
    this.pushEvent('WATCH THE EGGS! -25', '#ffad73', 0);
    sfx.crash();
  }

  private stepVehicleImpulses(dt: number) {
    const damp = Math.exp(-4.2 * dt);
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      if (Math.abs(v.knockVx) > 0.08 || Math.abs(v.knockVz) > 0.08) {
        const tx = v.state.x + v.knockVx * dt;
        const tz = v.state.z + v.knockVz * dt;
        const [rx, rz] = this.grid.resolveCircle(tx, tz, 1.35, v.state.x, v.state.z);
        v.state.x = rx;
        v.state.z = rz;
        v.knockVx *= damp;
        v.knockVz *= damp;
      } else {
        v.knockVx = 0;
        v.knockVz = 0;
      }
      if (Math.abs(v.angVel) > 0.04) {
        v.state.heading += v.angVel * dt;
        v.angVel *= damp;
      } else {
        v.angVel = 0;
      }
    }
  }

  private stepKnockableProps(dt: number) {
    // Check moving vehicles knocking over palm trees and hibiscus bushes!
    for (const prop of this.props) {
      if (!prop.knocked) {
        for (const v of this.vehicles) {
          if (!v.alive || v.y > 1.5) continue;
          const spd = Math.abs(v.state.speed) + Math.hypot(v.knockVx, v.knockVz);
          if (spd < 2.0) continue;
          const hitR = prop.presetId === 'tree' ? 1.85 : 1.7;
          if (this.dist2(v.state.x, v.state.z, prop.x, prop.z) < hitR * hitR) {
            prop.knocked = true;
            prop.fallDir = Math.atan2(prop.x - v.state.x, prop.z - v.state.z);
            prop.tiltVel = 3.6 + Math.min(5, spd * 0.16);
            if (prop.presetId === 'bush') {
              const push = Math.min(10, 3.5 + spd * 0.32);
              prop.slideVx = Math.sin(prop.fallDir) * push;
              prop.slideVz = Math.cos(prop.fallDir) * push;
            }
            v.state.speed *= prop.presetId === 'tree' ? 0.88 : 0.96;
            this.spawnEffect(prop.x, prop.z, prop.presetId === 'bush' ? '#ff5c93' : '#22c55e', 1.4, 0.42);
            sfx.toss();
            break;
          }
        }
      } else {
        // Animate toppling over under gravity + ground bounce
        if (prop.tilt < Math.PI / 2 || Math.abs(prop.tiltVel) > 0.05) {
          prop.tiltVel += 9.5 * dt;
          prop.tilt += prop.tiltVel * dt;
          if (prop.tilt >= Math.PI / 2) {
            prop.tilt = Math.PI / 2;
            prop.tiltVel = Math.abs(prop.tiltVel) > 1.2 ? -prop.tiltVel * 0.28 : 0;
          }
        }
        if (Math.abs(prop.slideVx) > 0.05 || Math.abs(prop.slideVz) > 0.05) {
          const damp = Math.exp(-5.5 * dt);
          prop.x += prop.slideVx * dt;
          prop.z += prop.slideVz * dt;
          prop.slideVx *= damp;
          prop.slideVz *= damp;
        }
      }
    }
  }

  private stepTraffic(dt: number) {
    for (const v of this.vehicles) {
      if (!v.alive || !v.traffic || v.id === this.player.inVehicle) continue;
      const cfg = this.vehicleConfigs[v.presetId] ?? Object.values(this.vehicleConfigs)[0];
      const s = v.state;
      const aheadX = s.x + Math.sin(s.heading) * TILE_SIZE * 1.2;
      const aheadZ = s.z + Math.cos(s.heading) * TILE_SIZE * 1.2;
      let steer = 0;
      if (!this.grid.isDrivableAt(aheadX, aheadZ)) steer = 1;
      v.state = stepVehicle(s, { throttle: 0.36, steer, handbrake: false }, cfg, this.grid, dt);
    }
  }

  private stepPeds(dt: number) {
    for (const ped of this.peds) {
      if (!ped.alive) continue;
      ped.timer -= dt;
      if (ped.timer <= 0) {
        ped.heading = (((ped.id * 2654435761) % 628) / 100) + ped.timer;
        ped.timer = 2 + ((ped.id * 7919) % 30) / 10;
      }
      const speed = 1.4;
      const nx = ped.x + Math.sin(ped.heading) * speed * dt;
      const nz = ped.z + Math.cos(ped.heading) * speed * dt;
      if (!this.grid.isSolidAt(nx, nz) && !this.grid.isDrivableAt(nx, nz)) {
        ped.x = nx; ped.z = nz;
      } else {
        ped.heading += Math.PI / 2;
        ped.timer = 1;
      }
    }
  }

  private stepProjectiles(dt: number) {
    for (const pr of this.projectiles) {
      pr.x += pr.dx * dt;
      pr.z += pr.dz * dt;
      pr.life -= dt;
      if (pr.life <= 0) continue;
      if (this.grid.isSolidAt(pr.x, pr.z)) { pr.life = 0; continue; }
      for (const b of this.barrels) {
        if (b.alive && b.explodeTimer < 0 && this.dist2(b.x, b.z, pr.x, pr.z) < 0.7) {
          b.explodeTimer = 0.05; pr.life = 0;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  private stepBarrels(dt: number) {
    for (const b of this.barrels) {
      if (!b.alive || b.explodeTimer < 0) continue;
      b.explodeTimer -= dt;
      if (b.explodeTimer <= 0) {
        b.alive = false;
        this.spawnEffect(b.x, b.z, '#ffad73', 3.8, 0.6);
        const r2 = EXPLOSION_RADIUS * EXPLOSION_RADIUS;
        for (const v of this.vehicles) {
          if (v.alive && v.id !== this.player.inVehicle && this.dist2(v.state.x, v.state.z, b.x, b.z) < r2) {
            v.health -= EXPLOSION_DAMAGE;
            if (v.health <= 0) v.alive = false;
          }
        }
        for (const other of this.barrels) {
          if (other.alive && other.explodeTimer < 0 && this.dist2(other.x, other.z, b.x, b.z) < r2) {
            other.explodeTimer = 0.3;
          }
        }
      }
    }
  }

  private checkPickups() {
    if (this.player.inVehicle !== null) return;
    for (const pk of this.pickups) {
      if (!pk.taken && this.dist2(pk.x, pk.z, this.player.x, this.player.z) < 1.2) {
        pk.taken = true;
        this.player.weaponId = pk.weaponId;
        this.player.ammo += this.weaponConfigs[pk.weaponId].ammo;
      }
    }
  }
}
