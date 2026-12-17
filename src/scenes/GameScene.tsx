import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../state/store';
import { World, MAX_CARGO } from '../game/world';
import { expandNeighborhoodIfNeeded } from '../game/neighborhoodGen';
import { isDown, consumePress, clearFramePresses } from '../game/input';
import { CAMERA } from '../config/constants';
import { SceneEnvironment } from '../render/SceneEnvironment';
import { TileMapMesh } from '../render/TileMapMesh';
import { AssetInstance } from '../render/AssetInstance';
import { useHudStore } from '../state/hudStore';

const _camTarget = new THREE.Vector3();

export function GameScene() {
  const map = useGameStore((s) => s.map);
  const mapVersion = useGameStore((s) => s.mapVersion);
  const expandMap = useGameStore((s) => s.expandMap);
  const tileTypes = useGameStore((s) => s.tileTypes);
  const presets = useGameStore((s) => s.presets);
  const vehicleConfigs = useGameStore((s) => s.vehicleConfigs);
  const weaponConfigs = useGameStore((s) => s.weaponConfigs);
  const presetVersion = useGameStore((s) => s.presetVersion);
  const startRequested = useHudStore((s) => s.startRequested);

  const world = useMemo(
    () => new World(map, tileTypes, vehicleConfigs, weaponConfigs),
    // Recreate World only when a brand-new map is imported (mapVersion) or tileTypes change,
    // NOT on seamless residential neighborhood expansion!
    [mapVersion, tileTypes], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    world.vehicleConfigs = vehicleConfigs;
  }, [world, vehicleConfigs]);

  const lastStartReq = useRef(0);
  useEffect(() => {
    if (startRequested > lastStartReq.current) {
      lastStartReq.current = startRequested;
      world.startShift();
    }
  }, [startRequested, world]);

  const playerRef = useRef<THREE.Group>(null);
  const vehicleRefs = useRef(new Map<number, THREE.Group>());
  const propRefs = useRef(new Map<number, THREE.Group>());
  const dogRefs = useRef(new Map<number, THREE.Group>());
  const pedRefs = useRef(new Map<number, THREE.Group>());
  const bagRefs = useRef(new Map<number, THREE.Group>());
  const beaconRefs = useRef(new Map<number, THREE.Mesh>());
  const arrowRef = useRef<THREE.Group>(null);
  const projectileMeshRef = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();

  const [, setTick] = useState(0);
  const tickAccum = useRef(0);
  const expandAccum = useRef(0);
  const clockRef = useRef(0);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    clockRef.current += dt;

    // Allow Enter to start/restart shift quickly
    if (world.phase === 'ready' && consumePress('Enter')) {
      world.startShift();
    }

    // Cycle in-truck FM radio station with R key
    if (consumePress('KeyR')) {
      const st = useHudStore.getState().cycleRadio();
      world.events.unshift({
        id: Date.now() + Math.random(),
        text: `FM RADIO: ${st.name} — ${st.subtitle}`,
        color: st.color,
        timeBonus: 0,
      });
      if (world.events.length > 5) world.events.length = 5;
    }

    const easySteer = useHudStore.getState().easySteer;
    const input = {
      forward: (isDown('KeyW') || isDown('ArrowUp') ? 1 : 0) + (isDown('KeyS') || isDown('ArrowDown') ? -1 : 0),
      steer: (isDown('KeyA') || isDown('ArrowLeft') ? 1 : 0) + (isDown('KeyD') || isDown('ArrowRight') ? -1 : 0),
      easySteer,
      handbrake: isDown('KeyC') || isDown('ControlLeft'),
      boost: isDown('ShiftLeft') || isDown('ShiftRight'),
      smartToss: consumePress('Space'),
      tossLeft: consumePress('KeyQ') || consumePress('MouseLeft'),
      tossRight: consumePress('KeyE') || consumePress('MouseRight'),
      horn: consumePress('KeyH'),
      fire: isDown('Space') && world.player.inVehicle === null,
      interact: consumePress('KeyF'),
    };
    world.step(input, dt);
    clearFramePresses();

    // Seamlessly expand residential neighborhood when driving near any map edge
    expandAccum.current += dt;
    if (world.phase === 'playing' && expandAccum.current > 0.4) {
      expandAccum.current = 0;
      const expanded = expandNeighborhoodIfNeeded(world.map, world.player.x, world.player.z);
      if (expanded) {
        world.updateMap(expanded);
        expandMap(expanded);
      }
    }

    // Sync player on foot + bold top-down walk cycle animation
    const p = world.player;
    if (playerRef.current) {
      const swing = p.isMoving ? Math.sin(p.walkCycle) * 1.05 : 0;
      const bob = p.isMoving ? Math.abs(Math.sin(p.walkCycle)) * 0.14 : 0;
      playerRef.current.position.set(p.x, bob, p.z);
      playerRef.current.rotation.y = p.heading;
      playerRef.current.visible = p.inVehicle === null;

      const legL = playerRef.current.getObjectByName('legL');
      const legR = playerRef.current.getObjectByName('legR');
      const armL = playerRef.current.getObjectByName('armL');
      const armR = playerRef.current.getObjectByName('armR');
      if (legL) legL.rotation.x = swing;
      if (legR) legR.rotation.x = -swing;
      if (armL) armL.rotation.x = -swing * 0.95;
      if (armR) armR.rotation.x = swing * 0.95;
    }

    // Sync vehicles (including airborne jump height & nose pitch!)
    for (const v of world.vehicles) {
      const g = vehicleRefs.current.get(v.id);
      if (g) {
        g.position.set(v.state.x, v.y, v.state.z);
        g.rotation.order = 'YXZ';
        g.rotation.set(v.pitch, v.state.heading, 0);
      }
    }

    // Sync knockable palm trees & tropical hibiscus bushes
    for (const prop of world.props) {
      const g = propRefs.current.get(prop.id);
      if (g) {
        g.position.set(prop.x, 0, prop.z);
        g.rotation.order = 'YXZ';
        g.rotation.set(prop.tilt, prop.knocked ? prop.fallDir : prop.baseRotY, 0);
      }
    }

    // Sync animated Watchdogs (bounding legs + wagging tail!)
    for (const dog of world.dogs) {
      const g = dogRefs.current.get(dog.id);
      if (g) {
        const bounce = dog.chasing ? Math.abs(Math.sin(dog.runCycle)) * 0.24 : 0;
        g.position.set(dog.x, bounce, dog.z);
        g.rotation.y = dog.heading;
        const fLegs = g.getObjectByName('frontLegs');
        const bLegs = g.getObjectByName('backLegs');
        const tail = g.getObjectByName('tail');
        const stride = dog.chasing ? Math.sin(dog.runCycle) * 0.85 : Math.sin(dog.runCycle) * 0.35;
        if (fLegs) fLegs.rotation.x = stride;
        if (bLegs) bLegs.rotation.x = -stride;
        if (tail) tail.rotation.z = Math.sin(clockRef.current * (dog.chasing ? 18 : 7) + dog.id) * 0.45;
      }
    }

    // Sync pedestrians
    for (const ped of world.peds) {
      const g = pedRefs.current.get(ped.id);
      if (g) {
        g.position.set(ped.x, 0, ped.z);
        g.rotation.y = ped.heading;
      }
    }

    // Sync flying grocery bags
    for (const bag of world.bags) {
      const g = bagRefs.current.get(bag.id);
      if (g) {
        g.position.set(bag.x, bag.y, bag.z);
        g.rotation.set(bag.rotY * 0.6, bag.rotY, bag.rotY * 0.4);
      }
    }

    // Animate delivery beacons
    for (const t of world.targets) {
      const m = beaconRefs.current.get(t.id);
      if (m) {
        m.position.y = 2.4 + Math.sin(clockRef.current * 4 + t.id) * 0.35;
        m.rotation.y = clockRef.current * 2.2;
      }
    }

    // Point floating GPS arrow toward Depot when low/empty on cargo, otherwise nearest delivery target
    if (arrowRef.current) {
      if (world.phase === 'playing') {
        let destX: number | null = null;
        let destZ: number | null = null;
        if (world.cargo === 0 && world.depot) {
          destX = world.depot.x;
          destZ = world.depot.z;
        } else if (world.targets.length > 0) {
          let nearest = world.targets[0];
          let bestD2 = Infinity;
          for (const t of world.targets) {
            const dx = t.x - p.x;
            const dz = t.z - p.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2) {
              bestD2 = d2;
              nearest = t;
            }
          }
          destX = nearest.x;
          destZ = nearest.z;
        }
        if (destX !== null && destZ !== null) {
          const d2 = (destX - p.x) ** 2 + (destZ - p.z) ** 2;
          const angle = Math.atan2(destX - p.x, destZ - p.z);
          arrowRef.current.visible = d2 > 20;
          arrowRef.current.position.set(p.x + Math.sin(angle) * 3.8, 3.3, p.z + Math.cos(angle) * 3.8);
          arrowRef.current.rotation.y = angle;
        } else {
          arrowRef.current.visible = false;
        }
      } else {
        arrowRef.current.visible = false;
      }
    }

    // Sync projectiles
    const pm = projectileMeshRef.current;
    if (pm) {
      const dummy = new THREE.Object3D();
      const n = Math.min(world.projectiles.length, 64);
      for (let i = 0; i < n; i++) {
        const pr = world.projectiles[i];
        dummy.position.set(pr.x, 1.1, pr.z);
        dummy.updateMatrix();
        pm.setMatrixAt(i, dummy.matrix);
      }
      pm.count = n;
      pm.instanceMatrix.needsUpdate = true;
    }

    // Fixed-angle top-down camera: smoothly follows truck position without ever rotating/tilting
    const shakeX = world.cameraShake > 0 ? (Math.random() - 0.5) * world.cameraShake * 1.1 : 0;
    const shakeZ = world.cameraShake > 0 ? (Math.random() - 0.5) * world.cameraShake * 1.1 : 0;
    _camTarget.set(p.x + shakeX, CAMERA.height, p.z - CAMERA.lag + shakeZ);
    camera.position.lerp(_camTarget, Math.min(1, CAMERA.followLerp * dt));
    camera.lookAt(camera.position.x, 0, camera.position.z + CAMERA.lag);

    // Sync HUD + React list updates (~12 Hz)
    tickAccum.current += dt;
    if (tickAccum.current > 0.08) {
      tickAccum.current = 0;
      setTick((t) => t + 1);
      useHudStore.getState().update({
        phase: world.phase,
        endReason: world.endReason,
        timeLeft: world.timeLeft,
        cargo: world.cargo,
        maxCargo: MAX_CARGO,
        health: p.health,
        weapon: p.weaponId,
        ammo: p.ammo,
        score: world.score,
        deliveries: world.deliveries,
        bullseyes: world.bullseyes,
        vipDeliveries: world.vipDeliveries,
        bagsThrown: world.bagsThrown,
        eggsBumped: world.eggsBumped,
        topSpeed: world.topSpeed,
        bonusTimeEarned: world.bonusTimeEarned,
        streak: world.streak,
        bestStreak: world.bestStreak,
        multiplier: world.multiplier,
        boostEnergy: world.boostEnergy,
        inVehicle: p.inVehicle !== null,
        speed: p.inVehicle !== null
          ? Math.abs(world.vehicles.find((v) => v.id === p.inVehicle)?.state.speed ?? 0)
          : 0,
        events: [...world.events],
        playerX: p.x,
        playerZ: p.z,
        playerHeading: p.heading,
        targets: world.targets.map((t) => ({ id: t.id, x: t.x, z: t.z, vip: t.vip })),
        depot: world.depot ? { x: world.depot.x, z: world.depot.z } : null,
        dogs: world.dogs.map((d) => ({ x: d.x, z: d.z })),
      });
    }
  });

  const pedPreset = presets['player'] && {
    ...presets['player'],
    id: 'pedestrian',
    builtin: 'pedestrian',
    modelUrl: '',
  };

  return (
    <group key={presetVersion}>
      <SceneEnvironment />
      <TileMapMesh map={map} />

      {/* Player on foot */}
      <AssetInstance preset={presets['player']} ref={playerRef} />

      {/* Floating GPS directional arrow (turns green when directing back to Depot!) */}
      <group ref={arrowRef} visible={false}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.65, 1.5, 4]} />
          <meshStandardMaterial
            color={world.cargo === 0 ? '#4ade80' : '#22e6ff'}
            emissive={world.cargo === 0 ? '#22c55e' : '#ff4fa3'}
            emissiveIntensity={0.85}
          />
        </mesh>
      </group>

      {/* Fresh Delivery Warehouse Loading / Restock Zone */}
      {world.depot && (
        <group position={[world.depot.x, 0.1, world.depot.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.4, 4.1, 32]} />
            <meshBasicMaterial color="#4ade80" transparent opacity={world.cargo < MAX_CARGO ? 0.92 : 0.45} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
            <circleGeometry args={[3.4, 32]} />
            <meshBasicMaterial color="#22c55e" transparent opacity={world.cargo === 0 ? 0.34 : 0.14} side={THREE.DoubleSide} />
          </mesh>
          {world.cargo <= 2 && (
            <mesh position={[0, 4.5, 0]}>
              <cylinderGeometry args={[0.3, 1.6, 9, 12, 1, true]} />
              <meshBasicMaterial color="#4ade80" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          )}
        </group>
      )}

      {/* Neighborhood Watchdogs */}
      {world.dogs.map((dog) => (
        <group key={dog.id}>
          <AssetInstance
            preset={presets['dog']}
            position={[dog.x, 0, dog.z]}
            rotationY={dog.heading}
            ref={(g) => {
              if (g) dogRefs.current.set(dog.id, g);
              else dogRefs.current.delete(dog.id);
            }}
          />
          {dog.chasing && (
            <mesh position={[dog.x, 0.12, dog.z]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.9, 1.35, 18]} />
              <meshBasicMaterial color="#ef4444" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      ))}

      {/* Active Delivery Targets (Porch Zones + Bullseye Mats + Light Beams) */}
      {world.targets.map((t) => {
        const mainColor = t.vip ? '#ff4fa3' : '#22e6ff';
        const innerColor = t.vip ? '#ffd166' : '#0077ff';
        return (
          <group key={t.id} position={[t.x, 0.08, t.z]}>
            {/* Outer delivery zone ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.9, 3.5, 28]} />
              <meshBasicMaterial color={mainColor} transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
            {/* Soft translucent delivery pad */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
              <circleGeometry args={[3.5, 28]} />
              <meshBasicMaterial color={mainColor} transparent opacity={0.18 + t.curbsideProgress * 0.35} side={THREE.DoubleSide} />
            </mesh>
            {/* Inner BULLSEYE porch mat */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
              <circleGeometry args={[1.55, 24]} />
              <meshBasicMaterial color={innerColor} transparent opacity={0.7} side={THREE.DoubleSide} />
            </mesh>
            {/* Vertical light beacon */}
            <mesh position={[0, 4.5, 0]}>
              <cylinderGeometry args={[0.25, 1.35, 9, 12, 1, true]} />
              <meshBasicMaterial color={mainColor} transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            {/* Floating rotating grocery crate marker */}
            <mesh
              position={[0, 2.4, 0]}
              ref={(m) => {
                if (m) beaconRefs.current.set(t.id, m);
                else beaconRefs.current.delete(t.id);
              }}
            >
              <boxGeometry args={[0.95, 0.95, 0.95]} />
              <meshStandardMaterial color={mainColor} emissive={mainColor} emissiveIntensity={0.65} />
            </mesh>
          </group>
        );
      })}

      {/* Flying Grocery Bags */}
      {world.bags.map((bag) => (
        <group
          key={bag.id}
          position={[bag.x, bag.y, bag.z]}
          ref={(g) => {
            if (g) bagRefs.current.set(bag.id, g);
            else bagRefs.current.delete(bag.id);
          }}
        >
          {/* Kraft grocery bag */}
          <mesh castShadow>
            <boxGeometry args={[0.55, 0.65, 0.42]} />
            <meshStandardMaterial color="#c68b59" roughness={0.8} />
          </mesh>
          {/* Royal blue band */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.57, 0.16, 0.44]} />
            <meshStandardMaterial color="#0057b8" roughness={0.5} />
          </mesh>
          {/* Fresh produce peeking out top */}
          <mesh position={[0.1, 0.42, 0]}>
            <boxGeometry args={[0.16, 0.28, 0.16]} />
            <meshStandardMaterial color="#22c55e" />
          </mesh>
          <mesh position={[-0.12, 0.38, 0.05]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        </group>
      ))}

      {/* Persistent Grocery Messes from Missed Tosses (torn bag, splattered egg, spilled produce!) */}
      {world.messes.map((mess) => (
        <group key={mess.id} position={[mess.x, 0.16, mess.z]} rotation={[0, mess.rotY, 0]}>
          {/* Crushed/torn kraft paper bag lying flat */}
          <mesh position={[-0.25, 0.05, -0.1]} rotation={[0.15, 0.4, 1.35]}>
            <boxGeometry args={[0.45, 0.58, 0.18]} />
            <meshStandardMaterial color="#b97f4c" roughness={0.92} />
          </mesh>
          {/* Spilled milk / egg-white puddle */}
          <mesh position={[0.22, 0.01, 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.58, 12]} />
            <meshStandardMaterial color={mess.variant === 0 ? '#f8fafc' : '#fff8dc'} roughness={0.35} />
          </mesh>
          {/* Cracked yellow egg yolk */}
          <mesh position={[0.26, 0.03, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.2, 10]} />
            <meshStandardMaterial color="#facc15" roughness={0.25} />
          </mesh>
          {/* Splat tomato / red sauce */}
          <mesh position={[-0.38, 0.02, 0.34]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.28, 10]} />
            <meshStandardMaterial color="#ef4444" roughness={0.4} />
          </mesh>
          {/* Rolled stray produce (lime / orange / apple) */}
          <mesh position={[0.58, 0.11, -0.22]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshStandardMaterial color={mess.variant === 1 ? '#fb923c' : '#22c55e'} roughness={0.6} />
          </mesh>
          <mesh position={[-0.12, 0.1, 0.56]}>
            <sphereGeometry args={[0.11, 8, 8]} />
            <meshStandardMaterial color={mess.variant === 2 ? '#ef4444' : '#f59e0b'} roughness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Ground Delivery Bursts & Splat Effects */}
      {world.effects.map((ef) => {
        const progress = 1 - ef.life / ef.maxLife;
        const scale = 0.5 + progress * 1.4;
        return (
          <mesh
            key={ef.id}
            position={[ef.x, 0.15, ef.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[scale, scale, 1]}
          >
            <ringGeometry args={[ef.radius * 0.45, ef.radius, 20]} />
            <meshBasicMaterial color={ef.color} transparent opacity={Math.max(0, 1 - progress)} side={THREE.DoubleSide} />
          </mesh>
        );
      })}

      {/* Vehicles */}
      {world.vehicles.filter((v) => v.alive).map((v) => (
        <AssetInstance
          key={v.id}
          preset={presets[v.presetId] ?? presets['sedan']}
          ref={(g) => {
            if (g) vehicleRefs.current.set(v.id, g);
            else vehicleRefs.current.delete(v.id);
          }}
        />
      ))}

      {/* Wrecks */}
      {world.vehicles.filter((v) => !v.alive).map((v) => (
        <mesh key={`wreck-${v.id}`} position={[v.state.x, 0.4, v.state.z]} rotation={[0, v.state.heading, 0]}>
          <boxGeometry args={[1.8, 0.7, 4]} />
          <meshStandardMaterial color="#1c1c1c" roughness={1} />
        </mesh>
      ))}

      {/* Pedestrians */}
      {pedPreset && world.peds.filter((pd) => pd.alive).map((pd) => (
        <AssetInstance
          key={pd.id}
          preset={pedPreset}
          ref={(g) => {
            if (g) pedRefs.current.set(pd.id, g);
            else pedRefs.current.delete(pd.id);
          }}
        />
      ))}

      {/* Knockable palm trees & tropical bushes */}
      {world.props.map((prop) => (
        <AssetInstance
          key={prop.id}
          preset={presets[prop.presetId]}
          position={[prop.x, 0, prop.z]}
          rotationY={prop.baseRotY}
          ref={(g) => {
            if (g) propRefs.current.set(prop.id, g);
            else propRefs.current.delete(prop.id);
          }}
        />
      ))}

      {/* Static map objects (houses, warehouse, ramps, streetlights, barrels) */}
      {map.objects.map((o, i) => {
        if (o.presetId === 'tree' || o.presetId === 'bush' || o.presetId === 'dog') return null;
        if (o.presetId === 'barrel') {
          const b = world.barrels.find((b) => Math.abs(b.x - o.position.x) < 0.01 && Math.abs(b.z - o.position.z) < 0.01);
          if (b && !b.alive) return null;
        }
        if (weaponConfigs[o.presetId]) {
          const pk = world.pickups.find((p) => Math.abs(p.x - o.position.x) < 0.01 && Math.abs(p.z - o.position.z) < 0.01);
          if (pk?.taken) return null;
        }
        if (!presets[o.presetId]) return null;
        return (
          <AssetInstance
            key={i}
            preset={presets[o.presetId]}
            position={[o.position.x, o.position.y, o.position.z]}
            rotationY={o.rotationY}
          />
        );
      })}

      {/* Projectiles */}
      <instancedMesh ref={projectileMeshRef} args={[undefined, undefined, 64]} frustumCulled={false}>
        <sphereGeometry args={[0.08, 6, 6]} />
        <meshBasicMaterial color="#ffd866" />
      </instancedMesh>
    </group>
  );
}
