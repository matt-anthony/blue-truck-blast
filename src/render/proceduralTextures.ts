import * as THREE from 'three';
import type { TileType } from '../types';

const SIZE = 128;

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  return [c, c.getContext('2d')!];
}

function noise(ctx: CanvasRenderingContext2D, amount: number, alpha: number) {
  // deterministic speckle
  let seed = 1234;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.globalAlpha = alpha;
  for (let i = 0; i < amount; i++) {
    const v = Math.floor(rand() * 60);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * SIZE, rand() * SIZE, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function asphalt(ctx: CanvasRenderingContext2D, base: string) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, SIZE, SIZE);
  noise(ctx, 400, 0.35);
}

function dashedLine(ctx: CanvasRenderingContext2D, vertical: boolean) {
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  if (vertical) {
    ctx.moveTo(SIZE / 2, 0);
    ctx.lineTo(SIZE / 2, SIZE);
  } else {
    ctx.moveTo(0, SIZE / 2);
    ctx.lineTo(SIZE, SIZE / 2);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

export function generateTileTexture(tile: TileType): THREE.Texture {
  const [canvas, ctx] = makeCanvas();
  switch (tile.texture) {
    case 'asphalt_h':
      asphalt(ctx, tile.color);
      dashedLine(ctx, false);
      break;
    case 'asphalt_v':
      asphalt(ctx, tile.color);
      dashedLine(ctx, true);
      break;
    case 'asphalt_x':
      asphalt(ctx, tile.color);
      break;
    case 'pavement': {
      ctx.fillStyle = tile.color;
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 2; i++) {
        ctx.strokeRect((i * SIZE) / 2, 0, SIZE / 2, SIZE / 2);
        ctx.strokeRect((i * SIZE) / 2, SIZE / 2, SIZE / 2, SIZE / 2);
      }
      noise(ctx, 150, 0.2);
      break;
    }
    case 'grass':
      ctx.fillStyle = tile.color;
      ctx.fillRect(0, 0, SIZE, SIZE);
      noise(ctx, 500, 0.25);
      break;
    case 'water': {
      // 100% mathematically seamless (toroidal-periodic) Miami turquoise water with caustic webs.
      // Every wave term uses integer harmonics of 2*PI*(x/SIZE) and 2*PI*(y/SIZE) so edges match identically.
      const img = ctx.createImageData(SIZE, SIZE);
      const data = img.data;
      const tau = Math.PI * 2;

      for (let y = 0; y < SIZE; y++) {
        const v = (y / SIZE) * tau;
        for (let x = 0; x < SIZE; x++) {
          const u = (x / SIZE) * tau;

          // Layered periodic swells
          const swell =
            0.45 * Math.sin(u * 2 + v * 1) +
            0.35 * Math.cos(u * 1 - v * 2 + 0.8) +
            0.2 * Math.sin(u * 3 + v * 2 - 0.5);

          // Intersecting caustic ridges (sharp bright lines where wave interference peaks)
          const w1 = Math.sin(u * 3 + v * 2 + 0.6 * Math.sin(u * 1 - v * 2));
          const w2 = Math.cos(u * 2 - v * 3 + 0.6 * Math.cos(u * 2 + v * 1));
          const caustic = Math.pow(Math.max(0, 1 - Math.abs(w1 + w2) * 0.65), 3.2);

          // Fine sunlit micro-ripples
          const sparkle = Math.pow(
            Math.max(0, Math.sin(u * 5 - v * 4 + 1.2) * Math.cos(u * 4 + v * 5)),
            4,
          );

          // Rich Miami turquoise base + aqua caustics + subtle warm sunset gold glint
          const baseR = 9 + swell * 5 + caustic * 78 + sparkle * 155;
          const baseG = 162 + swell * 14 + caustic * 76 + sparkle * 72;
          const baseB = 196 + swell * 12 + caustic * 54 + sparkle * 38;

          const idx = (y * SIZE + x) * 4;
          data[idx] = Math.max(0, Math.min(255, baseR));
          data[idx + 1] = Math.max(0, Math.min(255, baseG));
          data[idx + 2] = Math.max(0, Math.min(255, baseB));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      break;
    }
    case 'pool': {
      // Crisp white stone coping frame around a bright tiled Miami backyard swimming pool
      ctx.fillStyle = '#efe5ec';
      ctx.fillRect(0, 0, SIZE, SIZE);
      const pad = 11;
      const pGrad = ctx.createLinearGradient(pad, pad, SIZE - pad, SIZE - pad);
      pGrad.addColorStop(0, '#0ea5e9');
      pGrad.addColorStop(0.5, '#22e6ff');
      pGrad.addColorStop(1, '#06b6d4');
      ctx.fillStyle = pGrad;
      ctx.fillRect(pad, pad, SIZE - pad * 2, SIZE - pad * 2);

      // Underwater pool tile grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      for (let p = pad + 14; p < SIZE - pad; p += 14) {
        ctx.beginPath();
        ctx.moveTo(p, pad);
        ctx.lineTo(p, SIZE - pad);
        ctx.moveTo(pad, p);
        ctx.lineTo(SIZE - pad, p);
        ctx.stroke();
      }

      // Bright water shimmer streaks inside pool
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2.2;
      for (let r = pad + 18; r < SIZE - pad - 8; r += 26) {
        ctx.beginPath();
        ctx.moveTo(pad + 10, r);
        ctx.quadraticCurveTo(SIZE / 2, r - 8, SIZE - pad - 10, r + 2);
        ctx.stroke();
      }

      // Inner pool shadow rim
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(pad + 1, pad + 1, SIZE - pad * 2 - 2, SIZE - pad * 2 - 2);
      break;
    }
    case 'bridge': {
      // Elevated Miami canal bridge deck with concrete expansion joints, curbs & sunset centerline
      ctx.fillStyle = tile.color;
      ctx.fillRect(0, 0, SIZE, SIZE);
      noise(ctx, 220, 0.25);

      // Expansion joint seams
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(SIZE * 0.25, 0);
      ctx.lineTo(SIZE * 0.25, SIZE);
      ctx.moveTo(SIZE * 0.75, 0);
      ctx.lineTo(SIZE * 0.75, SIZE);
      ctx.stroke();

      // Pastel Art-Deco white/pink bridge edge curbs (North & South edges of deck)
      ctx.fillStyle = '#f3d9e6';
      ctx.fillRect(0, 0, SIZE, 10);
      ctx.fillRect(0, SIZE - 10, SIZE, 10);
      ctx.fillStyle = '#ff6b9d';
      ctx.fillRect(0, 10, SIZE, 3);
      ctx.fillRect(0, SIZE - 13, SIZE, 3);

      // Dashed sunset-gold road centerline
      dashedLine(ctx, false);
      break;
    }
    case 'facade': {
      ctx.fillStyle = tile.color;
      ctx.fillRect(0, 0, SIZE, SIZE);
      // Art-Deco horizontal trim stripe
      ctx.fillStyle = 'rgba(255, 224, 178, 0.35)';
      ctx.fillRect(0, 0, SIZE, 8);
      // Mix of twilight glass + warm sunset/cyan lit windows
      let idx = 0;
      for (let y = 14; y < SIZE - 12; y += 26) {
        for (let x = 10; x < SIZE - 10; x += 24) {
          idx++;
          if (idx % 5 === 0) ctx.fillStyle = 'rgba(255, 214, 112, 0.85)';
          else if (idx % 7 === 0) ctx.fillStyle = 'rgba(56, 232, 255, 0.72)';
          else ctx.fillStyle = 'rgba(34, 22, 58, 0.82)';
          ctx.fillRect(x, y, 14, 16);
        }
      }
      break;
    }
    case 'none':
    default:
      ctx.fillStyle = tile.color;
      ctx.fillRect(0, 0, SIZE, SIZE);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function textureFromImageUrl(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        resolve(tex);
      },
      undefined,
      reject,
    );
  });
}
