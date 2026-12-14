import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MapData, TileType, TileTypeId } from '../types';
import { TILE_SIZE } from '../config/constants';
import { generateTileTexture, textureFromImageUrl } from './proceduralTextures';
import { useGameStore } from '../state/store';

interface TileMapMeshProps {
  map: MapData;
}

interface TileBatch {
  tile: TileType;
  mesh: THREE.InstancedMesh;
}

function isHouseTile(id: TileTypeId): boolean {
  return id === 'house_coral' || id === 'house_teal' || id === 'house_peach' || id === 'house_lavender';
}

/**
 * One InstancedMesh per tile type + instanced roofs + bridge parapets + animated water shimmer.
 * Supports originTileX / originTileZ so the map can expand seamlessly in all 4 directions.
 */
export function TileMapMesh({ map }: TileMapMeshProps) {
  const tileTypes = useGameStore((s) => s.tileTypes);
  const overrides = useGameStore((s) => s.tileTextureOverrides);

  const { batches, roofMesh, railMesh } = useMemo<{
    batches: TileBatch[];
    roofMesh: THREE.InstancedMesh | null;
    railMesh: THREE.InstancedMesh | null;
  }>(() => {
    const ox = map.originTileX ?? 0;
    const oz = map.originTileZ ?? 0;

    const counts = new Map<TileTypeId, number>();
    let houseCount = 0;
    for (const id of map.tiles) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
      if (isHouseTile(id)) houseCount++;
    }

    const result: TileBatch[] = [];
    const dummy = new THREE.Object3D();

    for (const tile of tileTypes) {
      const count = counts.get(tile.id) ?? 0;
      if (count === 0) continue;

      const h = Math.max(0.02, Math.abs(tile.height));
      const geo = new THREE.BoxGeometry(TILE_SIZE, h, TILE_SIZE);
      const isLiquid = tile.id === 'water' || tile.id === 'pool';
      const mat = new THREE.MeshStandardMaterial({
        map: generateTileTexture(tile),
        roughness: isLiquid ? 0.18 : 0.88,
        metalness: isLiquid ? 0.22 : 0.04,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.castShadow = tile.height > 0.5;
      mesh.receiveShadow = true;

      let i = 0;
      for (let tz = 0; tz < map.height; tz++) {
        for (let tx = 0; tx < map.width; tx++) {
          if (map.tiles[tz * map.width + tx] !== tile.id) continue;
          dummy.position.set(
            (ox + tx) * TILE_SIZE + TILE_SIZE / 2,
            tile.height >= 0 ? tile.height / 2 : tile.height,
            (oz + tz) * TILE_SIZE + TILE_SIZE / 2,
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i++, dummy.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      result.push({ tile, mesh });
    }

    // Instanced terracotta hipped roofs over legacy tile-based houses
    let roofs: THREE.InstancedMesh | null = null;
    if (houseCount > 0) {
      const roofGeo = new THREE.ConeGeometry(TILE_SIZE * 0.76, 1.55, 4);
      const roofMat = new THREE.MeshStandardMaterial({
        color: '#d96b59',
        roughness: 0.78,
        metalness: 0.05,
      });
      roofs = new THREE.InstancedMesh(roofGeo, roofMat, houseCount);
      roofs.castShadow = true;
      roofs.receiveShadow = true;

      let r = 0;
      for (let tz = 0; tz < map.height; tz++) {
        for (let tx = 0; tx < map.width; tx++) {
          if (!isHouseTile(map.tiles[tz * map.width + tx])) continue;
          dummy.position.set(
            (ox + tx) * TILE_SIZE + TILE_SIZE / 2,
            2.9 + 0.77,
            (oz + tz) * TILE_SIZE + TILE_SIZE / 2,
          );
          dummy.rotation.set(0, Math.PI / 4, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          roofs.setMatrixAt(r++, dummy.matrix);
        }
      }
      roofs.instanceMatrix.needsUpdate = true;
    }

    // Instanced Art-Deco white bridge parapets along bridge edges bordering canal water
    const railPositions: [number, number][] = [];
    for (let tz = 0; tz < map.height; tz++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (map.tiles[tz * map.width + tx] !== 'bridge') continue;
        const northIsWater = tz > 0 && map.tiles[(tz - 1) * map.width + tx] === 'water';
        const southIsWater = tz < map.height - 1 && map.tiles[(tz + 1) * map.width + tx] === 'water';
        const cx = (ox + tx) * TILE_SIZE + TILE_SIZE / 2;
        const cz = (oz + tz) * TILE_SIZE + TILE_SIZE / 2;
        if (northIsWater) railPositions.push([cx, cz - TILE_SIZE / 2 + 0.14]);
        if (southIsWater) railPositions.push([cx, cz + TILE_SIZE / 2 - 0.14]);
      }
    }

    let rails: THREE.InstancedMesh | null = null;
    if (railPositions.length > 0) {
      const railGeo = new THREE.BoxGeometry(TILE_SIZE, 0.55, 0.24);
      const railMat = new THREE.MeshStandardMaterial({
        color: '#f8e6f0',
        roughness: 0.5,
        metalness: 0.1,
      });
      rails = new THREE.InstancedMesh(railGeo, railMat, railPositions.length);
      rails.castShadow = true;
      rails.receiveShadow = true;
      for (let i = 0; i < railPositions.length; i++) {
        const [rx, rz] = railPositions[i];
        dummy.position.set(rx, 0.36, rz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rails.setMatrixAt(i, dummy.matrix);
      }
      rails.instanceMatrix.needsUpdate = true;
    }

    return { batches: result, roofMesh: roofs, railMesh: rails };
  }, [map, tileTypes]);

  // Gently animate Miami canal water flow & shimmer
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    for (const { tile, mesh } of batches) {
      if (tile.id === 'water') {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat.map) {
          mat.map.offset.y = (mat.map.offset.y + dt * 0.08) % 1;
          mat.map.offset.x = (mat.map.offset.x + dt * 0.025) % 1;
        }
      }
    }
  });

  /* eslint-disable react-hooks/immutability */
  useEffect(() => {
    for (const { tile, mesh } of batches) {
      const url = overrides[tile.id];
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (url) {
        textureFromImageUrl(url).then((tex) => {
          material.map = tex;
          material.needsUpdate = true;
        });
      } else {
        material.map = generateTileTexture(tile);
        material.needsUpdate = true;
      }
    }
  }, [overrides, batches]);
  /* eslint-enable react-hooks/immutability */

  useEffect(() => {
    return () => {
      for (const { mesh } of batches) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      if (roofMesh) {
        roofMesh.geometry.dispose();
        (roofMesh.material as THREE.Material).dispose();
      }
      if (railMesh) {
        railMesh.geometry.dispose();
        (railMesh.material as THREE.Material).dispose();
      }
    };
  }, [batches, roofMesh, railMesh]);

  return (
    <>
      {batches.map(({ tile, mesh }) => (
        <primitive key={tile.id} object={mesh} />
      ))}
      {roofMesh && <primitive object={roofMesh} />}
      {railMesh && <primitive object={railMesh} />}
    </>
  );
}
