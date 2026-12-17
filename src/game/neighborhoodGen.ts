import type { MapData, MapObjectPlacement, TileTypeId } from '../types';
import { TILE_SIZE } from '../config/constants';

const BLOCK_SIZE = 14; // 2-tile street + 1-tile sidewalk + grass/driveway strip + 8 densely packed houses!
const MAX_TILES_AXIS = 86;
const EXPAND_MARGIN_TILES = 12;

const HOUSE_PRESETS = [
  'miami_spanish_villa',
  'miami_art_deco',
  'miami_midcentury',
  'miami_key_west',
  'miami_modern_cube',
] as const;

function hash2d(bx: number, bz: number, salt = 0): number {
  let n = (bx * 374761393 + bz * 668265263 + salt * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return Math.abs(n ^ (n >> 16));
}

/** Every 3rd vertical column (bx = 2, 5, -1, ...) carries a continuous North-South Miami Canal with bridges! */
function isCanalColumn(bx: number): boolean {
  return ((bx % 3) + 3) % 3 === 2;
}

/** Alternating canal crossings (including bz = 1 straight across from spawn!) have the bridge OUT with stunt ramps! */
function isBrokenBridge(bx: number, bz: number): boolean {
  return isCanalColumn(bx) && ((bz % 2) + 2) % 2 === 1;
}

function isParkBlock(bx: number, bz: number): boolean {
  return !isCanalColumn(bx) && !(bx === 1 && bz === 1) && hash2d(bx, bz, 7) % 8 === 0;
}

// 8 densely packed 2x2 single-family house lots around a normal 14x14 residential block:
// [minX, minZ, rotationY (facing street), drivewayLx, drivewayLz]
const RESIDENTIAL_LOTS: [number, number, number, number, number][] = [
  // North row (facing North: -Z, rotY = PI)
  [4, 4, Math.PI, 4, 3],
  [7, 4, Math.PI, 7, 3],
  [10, 4, Math.PI, 10, 3],
  // West & East mid-block lots
  [4, 7, -Math.PI / 2, 3, 8],
  [10, 7, Math.PI / 2, 12, 8],
  // South row (facing South: +Z, rotY = 0)
  [4, 10, 0, 5, 12],
  [7, 10, 0, 8, 12],
  [10, 10, 0, 11, 12],
];

// 6 waterfront single-family house lots flanking the North-South Miami Canal (cols 7..8):
const CANAL_WATERFRONT_LOTS: [number, number, number, number, number][] = [
  // West bank (facing West street, canal in backyard!)
  [4, 4, -Math.PI / 2, 3, 4],
  [4, 7, -Math.PI / 2, 3, 8],
  [4, 10, -Math.PI / 2, 3, 11],
  // East bank (facing East street, canal in backyard!)
  [10, 4, Math.PI / 2, 12, 4],
  [10, 7, Math.PI / 2, 12, 8],
  [10, 10, Math.PI / 2, 12, 11],
];

function getBlockLots(bx: number): [number, number, number, number, number][] {
  return isCanalColumn(bx) ? CANAL_WATERFRONT_LOTS : RESIDENTIAL_LOTS;
}

/**
 * Generates a deterministic 14x14 Miami residential block:
 * - 2-tile-wide paved avenues along North & West edges
 * - 1-tile-wide sidewalk framing every block
 * - Front yards with concrete driveways connecting each house to the sidewalk
 * - 8 densely packed single-family pastel Miami houses + backyard swimming pools
 * - Every 3rd column features a continuous shimmering North-South Miami Canal crossed by bridges!
 */
function sampleBlockTile(worldTx: number, worldTz: number): TileTypeId {
  const bx = Math.floor(worldTx / BLOCK_SIZE);
  const bz = Math.floor(worldTz / BLOCK_SIZE);
  const lx = ((worldTx % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;
  const lz = ((worldTz % BLOCK_SIZE) + BLOCK_SIZE) % BLOCK_SIZE;

  const canal = isCanalColumn(bx);
  const isRoadX = lx < 2;
  const isRoadZ = lz < 2;

  // Continuous North-South Miami Canal along lx = 7..8 on canal columns
  if (canal && (lx === 7 || lx === 8)) {
    if (isRoadZ) return isBrokenBridge(bx, bz) ? 'water' : 'bridge';
    return 'water';
  }

  if (isRoadX && isRoadZ) return 'intersection';
  if (isRoadX) return 'road_v';
  if (isRoadZ) return 'road_h';

  // 1-tile-wide sidewalk bordering every street (and stopping neatly at the canal bank)
  if (lx === 2 || lx === BLOCK_SIZE - 1 || lz === 2 || lz === BLOCK_SIZE - 1) {
    return 'sidewalk';
  }

  // Occasional tropical neighborhood park & lagoon
  if (isParkBlock(bx, bz)) {
    if (lx >= 6 && lx <= 9 && lz >= 6 && lz <= 9) return 'water';
    return 'grass';
  }

  // Concrete driveways & 2x2 house collision pads
  const lots = getBlockLots(bx);
  for (const [hx, hz, , dx, dz] of lots) {
    if (lx === dx && lz === dz) return 'driveway';
    if (lx >= hx && lx <= hx + 1 && lz >= hz && lz <= hz + 1) return 'house_pad';
  }

  // Sparkling backyard swimming pools in ~70% of standard residential blocks!
  if (!canal) {
    const poolSeed = hash2d(bx, bz, 53) % 10;
    if (poolSeed < 3) {
      // Horizontal twin-tile backyard pool
      if ((lx === 7 || lx === 8) && lz === 7) return 'pool';
    } else if (poolSeed < 5) {
      // Vertical twin-tile backyard pool
      if (lx === 7 && (lz === 7 || lz === 8)) return 'pool';
    } else if (poolSeed < 7) {
      // Two individual backyard pools behind North & South houses!
      if ((lx === 7 && lz === 6) || (lx === 8 && lz === 9)) return 'pool';
    }
  }

  return 'grass';
}

function generateBlockObjects(bx: number, bz: number): MapObjectPlacement[] {
  const objs: MapObjectPlacement[] = [];
  const baseX = bx * BLOCK_SIZE;
  const baseZ = bz * BLOCK_SIZE;
  const park = isParkBlock(bx, bz);
  const canal = isCanalColumn(bx);

  // 1. Spawn varied low-poly 3D Miami houses (plus the Fresh Delivery Warehouse on starting block 1,1!)
  if (!park) {
    const lots = getBlockLots(bx);
    for (let i = 0; i < lots.length; i++) {
      const [hx, hz, rotY] = lots[i];
      // Place the Fresh Delivery Warehouse on the NW corner lot of the starting block (1,1) facing North avenue!
      const isDepotLot = bx === 1 && bz === 1 && i === 0;
      const h = hash2d(bx, bz, 31 + i * 17);
      const presetId = isDepotLot ? 'warehouse' : HOUSE_PRESETS[h % HOUSE_PRESETS.length];
      objs.push({
        presetId,
        position: {
          x: (baseX + hx + 1) * TILE_SIZE,
          y: 0,
          z: (baseZ + hz + 1) * TILE_SIZE,
        },
        rotationY: rotY,
      });
    }
  }

  // 2. Lush Miami greenery: palm trees in front yards, canal banks, and backyard oases!
  const palmSpots: [number, number][] = park
    ? [
        [4, 4], [11, 4], [4, 11], [11, 11],
        [7, 4], [4, 7], [11, 8], [8, 11],
        [5, 5], [10, 10],
      ]
    : canal
      ? [
          // Waterfront canal bank palms + front yard corners
          [6, 3], [9, 3], [6, 6], [9, 6],
          [6, 9], [9, 9], [6, 12], [9, 12],
          [3, 3], [12, 3], [3, 12], [12, 12],
        ]
      : [
          // Front yard corner & between-house palms
          [3, 3], [6, 3], [9, 3], [12, 3],
          [3, 6], [12, 6], [3, 9], [12, 9],
          [3, 12], [6, 12], [9, 12], [12, 12],
          // Central backyard palm grove (skips pool tiles automatically!)
          [6, 7], [9, 8], [6, 8], [9, 7],
        ];

  for (let i = 0; i < palmSpots.length; i++) {
    const [lx, lz] = palmSpots[i];
    if (sampleBlockTile(baseX + lx, baseZ + lz) !== 'grass') continue;
    const h = hash2d(bx, bz, 100 + i * 7);
    if (park || canal || h % 2 === 0) {
      objs.push({
        presetId: 'tree',
        position: {
          x: (baseX + lx + 0.5) * TILE_SIZE,
          y: 0,
          z: (baseZ + lz + 0.5) * TILE_SIZE,
        },
        rotationY: (h % 628) / 100,
      });
    }
  }

  // 3. Flowering tropical hibiscus bushes along yard borders, side-yard dividers & canal banks
  const bushSpots: [number, number][] = canal
    ? [
        [6, 4], [9, 5], [6, 8], [9, 8], [6, 11], [9, 10],
        [3, 6], [12, 6], [3, 9], [12, 9],
      ]
    : [
        [5, 3], [8, 3], [11, 3],
        [3, 5], [12, 5], [3, 10], [12, 10],
        [4, 12], [7, 12], [10, 12],
        [6, 5], [9, 5], [6, 10], [9, 10],
        [8, 6], [7, 9],
      ];

  for (let i = 0; i < bushSpots.length; i++) {
    const [lx, lz] = bushSpots[i];
    if (sampleBlockTile(baseX + lx, baseZ + lz) !== 'grass') continue;
    const h = hash2d(bx, bz, 300 + i * 11);
    if (h % 3 !== 0) {
      objs.push({
        presetId: 'bush',
        position: {
          x: (baseX + lx + 0.5) * TILE_SIZE,
          y: 0,
          z: (baseZ + lz + 0.5) * TILE_SIZE,
        },
        rotationY: (h % 628) / 100,
      });
    }
  }

  // 4. Corner streetlight on the sidewalk
  objs.push({
    presetId: 'streetlight',
    position: {
      x: (baseX + 2.35) * TILE_SIZE,
      y: 0,
      z: (baseZ + 2.35) * TILE_SIZE,
    },
    rotationY: 0,
  });

  // 5. Dual Broken-Bridge Stunt Ramps flanking every "BRIDGE OUT" canal crossing!
  if (isBrokenBridge(bx, bz)) {
    // West bank ramp launching East (+X) across the canal gap
    objs.push({
      presetId: 'bridge_ramp',
      position: {
        x: (baseX + 6.35) * TILE_SIZE,
        y: 0,
        z: (baseZ + 1.0) * TILE_SIZE,
      },
      rotationY: Math.PI / 2,
    });
    // East bank ramp launching West (-X) across the canal gap
    objs.push({
      presetId: 'bridge_ramp',
      position: {
        x: (baseX + 9.65) * TILE_SIZE,
        y: 0,
        z: (baseZ + 1.0) * TILE_SIZE,
      },
      rotationY: -Math.PI / 2,
    });
  }

  // 6. Neon Stunt Jump Ramps on select avenues (for big air & clearing traffic!)
  const rampHash = hash2d(bx, bz, 505);
  if (!canal && rampHash % 2 === 0 && !(bx === 1 && bz === 1)) {
    // Horizontal street ramp on North avenue (lz = 0.5)
    objs.push({
      presetId: 'ramp',
      position: {
        x: (baseX + 7.5) * TILE_SIZE,
        y: 0,
        z: (baseZ + 0.6) * TILE_SIZE,
      },
      rotationY: rampHash % 4 === 0 ? Math.PI / 2 : -Math.PI / 2,
    });
  } else if (rampHash % 3 === 0) {
    // Vertical street ramp on West avenue (lx = 0.6)
    objs.push({
      presetId: 'ramp',
      position: {
        x: (baseX + 0.6) * TILE_SIZE,
        y: 0,
        z: (baseZ + 7.5) * TILE_SIZE,
      },
      rotationY: rampHash % 6 === 0 ? 0 : Math.PI,
    });
  }

  return objs;
}

/** Creates the initial 3x3 dense residential Miami neighborhood (44x44 tiles) with an East Miami Canal! */
export function createResidentialMap(): MapData {
  const blocksX = 3;
  const blocksZ = 3;
  const width = blocksX * BLOCK_SIZE + 2;
  const height = blocksZ * BLOCK_SIZE + 2;
  const tiles: TileTypeId[] = new Array(width * height);

  for (let tz = 0; tz < height; tz++) {
    for (let tx = 0; tx < width; tx++) {
      tiles[tz * width + tx] = sampleBlockTile(tx, tz);
    }
  }

  const objects: MapObjectPlacement[] = [];
  for (let bz = 0; bz < blocksZ; bz++) {
    for (let bx = 0; bx < blocksX; bx++) {
      objects.push(...generateBlockObjects(bx, bz));
    }
  }

  // Test Watchdogs stationed outside 2 houses near the starting neighborhood!
  objects.push(
    { presetId: 'dog', position: { x: 22.5 * TILE_SIZE, y: 0, z: 26.5 * TILE_SIZE }, rotationY: 0 },
    { presetId: 'dog', position: { x: 10.5 * TILE_SIZE, y: 0, z: 17.5 * TILE_SIZE }, rotationY: Math.PI },
  );

  // Spawn Blue Truck right on the central palm-lined avenue
  const spawnX = (BLOCK_SIZE + 1) * TILE_SIZE;
  const spawnZ = (BLOCK_SIZE + 1) * TILE_SIZE;

  const vehicleSpawns: MapObjectPlacement[] = [
    { presetId: 'blue_truck', position: { x: spawnX, y: 0, z: spawnZ }, rotationY: 0 },
    // Moving AI traffic
    { presetId: 'sedan', position: { x: 1 * TILE_SIZE, y: 0, z: 18 * TILE_SIZE }, rotationY: 0, traffic: true },
    { presetId: 'sedan', position: { x: 29 * TILE_SIZE, y: 0, z: 15 * TILE_SIZE }, rotationY: Math.PI / 2, traffic: true },
    { presetId: 'police', position: { x: 15 * TILE_SIZE, y: 0, z: 29 * TILE_SIZE }, rotationY: -Math.PI / 2, traffic: true },
    { presetId: 'sedan', position: { x: 29 * TILE_SIZE, y: 0, z: 32 * TILE_SIZE }, rotationY: Math.PI, traffic: true },
    { presetId: 'truck', position: { x: 18 * TILE_SIZE, y: 0, z: 1 * TILE_SIZE }, rotationY: Math.PI / 2, traffic: true },
    // Stopped / parked obstacle cars along residential curbs & avenues!
    { presetId: 'sedan', position: { x: 15.6 * TILE_SIZE, y: 0, z: 22 * TILE_SIZE }, rotationY: 0.08, traffic: false },
    { presetId: 'sedan', position: { x: 22 * TILE_SIZE, y: 0, z: 14.4 * TILE_SIZE }, rotationY: Math.PI / 2 - 0.05, traffic: false },
    { presetId: 'truck', position: { x: 14.4 * TILE_SIZE, y: 0, z: 7 * TILE_SIZE }, rotationY: Math.PI, traffic: false },
    { presetId: 'sedan', position: { x: 28.4 * TILE_SIZE, y: 0, z: 22 * TILE_SIZE }, rotationY: 0, traffic: false },
    { presetId: 'police', position: { x: 8 * TILE_SIZE, y: 0, z: 15.6 * TILE_SIZE }, rotationY: -Math.PI / 2, traffic: false },
    { presetId: 'sedan', position: { x: 22 * TILE_SIZE, y: 0, z: 28.4 * TILE_SIZE }, rotationY: Math.PI / 2, traffic: false },
  ];

  const pedestrianSpawns = [
    { x: 16.5 * TILE_SIZE, y: 0, z: 16.5 * TILE_SIZE },
    { x: 30.5 * TILE_SIZE, y: 0, z: 16.5 * TILE_SIZE },
    { x: 16.5 * TILE_SIZE, y: 0, z: 30.5 * TILE_SIZE },
    { x: 2.5 * TILE_SIZE, y: 0, z: 16.5 * TILE_SIZE },
    { x: 30.5 * TILE_SIZE, y: 0, z: 2.5 * TILE_SIZE },
    { x: 16.5 * TILE_SIZE, y: 0, z: 2.5 * TILE_SIZE },
  ];

  return {
    name: 'Vice Palms Estates',
    width,
    height,
    originTileX: 0,
    originTileZ: 0,
    tiles,
    objects,
    playerSpawn: { position: { x: spawnX, y: 0, z: spawnZ }, rotationY: 0 },
    vehicleSpawns,
    pedestrianSpawns,
  };
}

/**
 * Seamlessly expands the residential neighborhood by a full 14-tile block strip
 * whenever the player drives near any outer edge.
 */
export function expandNeighborhoodIfNeeded(map: MapData, playerX: number, playerZ: number): MapData | null {
  const ox = map.originTileX ?? 0;
  const oz = map.originTileZ ?? 0;
  const ptx = Math.floor(playerX / TILE_SIZE);
  const ptz = Math.floor(playerZ / TILE_SIZE);

  const expandWest = ptx - ox < EXPAND_MARGIN_TILES && map.width + BLOCK_SIZE <= MAX_TILES_AXIS;
  const expandEast = ox + map.width - ptx < EXPAND_MARGIN_TILES && map.width + BLOCK_SIZE <= MAX_TILES_AXIS;
  const expandNorth = ptz - oz < EXPAND_MARGIN_TILES && map.height + BLOCK_SIZE <= MAX_TILES_AXIS;
  const expandSouth = oz + map.height - ptz < EXPAND_MARGIN_TILES && map.height + BLOCK_SIZE <= MAX_TILES_AXIS;

  if (!expandWest && !expandEast && !expandNorth && !expandSouth) return null;

  const newOx = ox - (expandWest ? BLOCK_SIZE : 0);
  const newOz = oz - (expandNorth ? BLOCK_SIZE : 0);
  const newW = map.width + (expandWest ? BLOCK_SIZE : 0) + (expandEast ? BLOCK_SIZE : 0);
  const newH = map.height + (expandNorth ? BLOCK_SIZE : 0) + (expandSouth ? BLOCK_SIZE : 0);

  const newTiles: TileTypeId[] = new Array(newW * newH);
  for (let tz = 0; tz < newH; tz++) {
    for (let tx = 0; tx < newW; tx++) {
      const worldTx = newOx + tx;
      const worldTz = newOz + tz;
      const oldTx = worldTx - ox;
      const oldTz = worldTz - oz;
      if (oldTx >= 0 && oldTx < map.width && oldTz >= 0 && oldTz < map.height) {
        newTiles[tz * newW + tx] = map.tiles[oldTz * map.width + oldTx];
      } else {
        newTiles[tz * newW + tx] = sampleBlockTile(worldTx, worldTz);
      }
    }
  }

  const newObjects = [...map.objects];
  const minBx = Math.floor(newOx / BLOCK_SIZE);
  const maxBx = Math.floor((newOx + newW - 3) / BLOCK_SIZE);
  const minBz = Math.floor(newOz / BLOCK_SIZE);
  const maxBz = Math.floor((newOz + newH - 3) / BLOCK_SIZE);
  const oldMinBx = Math.floor(ox / BLOCK_SIZE);
  const oldMaxBx = Math.floor((ox + map.width - 3) / BLOCK_SIZE);
  const oldMinBz = Math.floor(oz / BLOCK_SIZE);
  const oldMaxBz = Math.floor((oz + map.height - 3) / BLOCK_SIZE);

  for (let bz = minBz; bz <= maxBz; bz++) {
    for (let bx = minBx; bx <= maxBx; bx++) {
      const wasExisting = bx >= oldMinBx && bx <= oldMaxBx && bz >= oldMinBz && bz <= oldMaxBz;
      if (!wasExisting) {
        newObjects.push(...generateBlockObjects(bx, bz));
      }
    }
  }

  return {
    ...map,
    width: newW,
    height: newH,
    originTileX: newOx,
    originTileZ: newOz,
    tiles: newTiles,
    objects: newObjects,
  };
}
