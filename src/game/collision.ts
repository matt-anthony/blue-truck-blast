import { TILE_SIZE } from '../config/constants';
import type { MapData, TileType, TileTypeId } from '../types';

export class CollisionGrid {
  private solid: boolean[];
  private solidAirborne: boolean[];
  private water: boolean[];
  private drivable: boolean[];
  readonly width: number;
  readonly height: number;
  readonly originTileX: number;
  readonly originTileZ: number;

  constructor(map: MapData, tileTypes: TileType[]) {
    const byId = new Map<TileTypeId, TileType>(tileTypes.map((t) => [t.id, t]));
    this.width = map.width;
    this.height = map.height;
    this.originTileX = map.originTileX ?? 0;
    this.originTileZ = map.originTileZ ?? 0;
    this.solid = map.tiles.map((id) => byId.get(id)?.solid ?? true);
    // When airborne (jumping a canal or pool), water/pools do NOT block horizontal flight!
    this.solidAirborne = map.tiles.map((id) => {
      if (id === 'water' || id === 'pool') return false;
      return byId.get(id)?.solid ?? true;
    });
    this.water = map.tiles.map((id) => id === 'water' || id === 'pool');
    this.drivable = map.tiles.map((id) => byId.get(id)?.drivable ?? false);
  }

  private index(wx: number, wz: number): number {
    const tx = Math.floor(wx / TILE_SIZE) - this.originTileX;
    const tz = Math.floor(wz / TILE_SIZE) - this.originTileZ;
    if (tx < 0 || tz < 0 || tx >= this.width || tz >= this.height) return -1;
    return tz * this.width + tx;
  }

  isSolidAt(wx: number, wz: number, airborne = false): boolean {
    const i = this.index(wx, wz);
    if (i === -1) return true;
    return airborne ? this.solidAirborne[i] : this.solid[i];
  }

  isWaterAt(wx: number, wz: number): boolean {
    const i = this.index(wx, wz);
    return i === -1 ? false : this.water[i];
  }

  isDrivableAt(wx: number, wz: number): boolean {
    const i = this.index(wx, wz);
    return i === -1 ? false : this.drivable[i];
  }

  /**
   * Circle-vs-grid resolve with smooth axis-separated wall-sliding.
   */
  resolveCircle(
    x: number,
    z: number,
    radius: number,
    prevX: number,
    prevZ: number,
    airborne = false,
  ): [number, number] {
    let nx = x;
    let nz = z;
    if (this.isSolidAt(nx + radius, prevZ, airborne) || this.isSolidAt(nx - radius, prevZ, airborne)) nx = prevX;
    if (this.isSolidAt(nx, nz + radius, airborne) || this.isSolidAt(nx, nz - radius, airborne)) nz = prevZ;
    if (
      this.isSolidAt(nx + radius * 0.7, nz + radius * 0.7, airborne) ||
      this.isSolidAt(nx - radius * 0.7, nz - radius * 0.7, airborne) ||
      this.isSolidAt(nx + radius * 0.7, nz - radius * 0.7, airborne) ||
      this.isSolidAt(nx - radius * 0.7, nz + radius * 0.7, airborne)
    ) {
      const canX =
        !this.isSolidAt(nx + radius * 0.7, prevZ + radius * 0.7, airborne) &&
        !this.isSolidAt(nx - radius * 0.7, prevZ - radius * 0.7, airborne) &&
        !this.isSolidAt(nx + radius * 0.7, prevZ - radius * 0.7, airborne) &&
        !this.isSolidAt(nx - radius * 0.7, prevZ + radius * 0.7, airborne);
      const canZ =
        !this.isSolidAt(prevX + radius * 0.7, nz + radius * 0.7, airborne) &&
        !this.isSolidAt(prevX - radius * 0.7, nz - radius * 0.7, airborne) &&
        !this.isSolidAt(prevX + radius * 0.7, nz - radius * 0.7, airborne) &&
        !this.isSolidAt(prevX - radius * 0.7, nz + radius * 0.7, airborne);
      if (canX) nz = prevZ;
      else if (canZ) nx = prevX;
      else {
        nx = prevX;
        nz = prevZ;
      }
    }
    return [nx, nz];
  }
}
