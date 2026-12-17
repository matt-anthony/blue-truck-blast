import { useEffect, useRef } from 'react';
import { useGameStore } from '../state/store';
import { useHudStore } from '../state/hudStore';
import { TILE_SIZE } from '../config/constants';
import { RadarIcon } from './GameIcons';

const RADAR_W = 180;
const RADAR_H = 136;

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const map = useGameStore((s) => s.map);
  const playerX = useHudStore((s) => s.playerX);
  const playerZ = useHudStore((s) => s.playerZ);
  const playerHeading = useHudStore((s) => s.playerHeading);
  const targets = useHudStore((s) => s.targets);
  const depot = useHudStore((s) => s.depot);
  const dogs = useHudStore((s) => s.dogs);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ox = map.originTileX ?? 0;
    const oz = map.originTileZ ?? 0;
    const worldW = map.width * TILE_SIZE;
    const worldH = map.height * TILE_SIZE;
    const tileW = RADAR_W / map.width;
    const tileH = RADAR_H / map.height;

    // Match 3D top-down camera orientation: +Z is UP, +X is LEFT
    const toScreenX = (wx: number) => RADAR_W - ((wx - ox * TILE_SIZE) / worldW) * RADAR_W;
    const toScreenY = (wz: number) => RADAR_H - ((wz - oz * TILE_SIZE) / worldH) * RADAR_H;

    ctx.fillStyle = '#120a24';
    ctx.fillRect(0, 0, RADAR_W, RADAR_H);

    // Draw map tiles in Miami Vice twilight radar tones
    for (let rz = 0; rz < map.height; rz++) {
      for (let rx = 0; rx < map.width; rx++) {
        const t = map.tiles[rz * map.width + rx];
        if (t === 'road' || t === 'road_h' || t === 'road_v' || t === 'intersection') {
          ctx.fillStyle = '#332454';
        } else if (t === 'bridge') {
          ctx.fillStyle = '#9f7db8';
        } else if (t === 'driveway') {
          ctx.fillStyle = '#6d5785';
        } else if (t === 'house_pad' || t === 'house_coral' || t === 'house_peach') {
          ctx.fillStyle = '#c9628b';
        } else if (t === 'house_teal' || t === 'house_lavender') {
          ctx.fillStyle = '#6f5ca3';
        } else if (t === 'building') {
          ctx.fillStyle = '#5c315e';
        } else if (t === 'building_tall') {
          ctx.fillStyle = '#40275c';
        } else if (t === 'grass') {
          ctx.fillStyle = '#164e4d';
        } else if (t === 'pool') {
          ctx.fillStyle = '#22e6ff';
        } else if (t === 'water') {
          ctx.fillStyle = '#0891b2';
        } else {
          ctx.fillStyle = '#4a3569';
        }
        const sx = RADAR_W - (rx + 1) * tileW;
        const sy = RADAR_H - (rz + 1) * tileH;
        ctx.fillRect(sx, sy, tileW + 0.5, tileH + 0.5);
      }
    }

    // Draw Fresh Delivery Warehouse Depot (green square)
    if (depot) {
      const dx = toScreenX(depot.x);
      const dy = toScreenY(depot.z);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(dx - 5, dy - 5, 10, 10);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(dx - 5, dy - 5, 10, 10);
    }

    // Draw Watchdogs (red danger dots)
    for (const dog of dogs) {
      const gx = toScreenX(dog.x);
      const gy = toScreenY(dog.z);
      ctx.beginPath();
      ctx.arc(gx, gy, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#fde047';
      ctx.stroke();
    }

    // Draw active delivery targets
    for (const t of targets) {
      const tx = toScreenX(t.x);
      const ty = toScreenY(t.z);
      ctx.beginPath();
      ctx.arc(tx, ty, t.vip ? 5.6 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = t.vip ? '#ff4fa3' : '#22e6ff';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = t.vip ? '#ffd166' : '#ffffff';
      ctx.stroke();
    }

    // Draw player Blue Truck arrow
    const px = toScreenX(playerX);
    const py = toScreenY(playerZ);
    const dirX = -Math.sin(playerHeading);
    const dirY = -Math.cos(playerHeading);
    const angle = Math.atan2(dirY, dirX);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4.5, -4.4);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-4.5, 4.4);
    ctx.closePath();
    ctx.fillStyle = '#0077ff';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }, [map, playerX, playerZ, playerHeading, targets, depot, dogs]);

  return (
    <div className="minimap-wrap">
      <div className="minimap-header">
        <span className="minimap-title">
          <RadarIcon size={13} /> VICE RADAR
        </span>
        <span className="minimap-legend">
          <i className="dot-depot" /> DEPOT <i className="dot-dog" /> DOG
        </span>
      </div>
      <canvas ref={canvasRef} width={RADAR_W} height={RADAR_H} className="minimap-canvas" />
    </div>
  );
}
