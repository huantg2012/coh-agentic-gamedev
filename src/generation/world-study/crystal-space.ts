import type { GeneratedRiftLayout } from '@/generation/types';
import { measureOutline } from '@/generation/outline-mask';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';
import type { TileMapData } from '@/types/map-types';

export interface Hollow {
  x: number;
  z: number;
  height: number;
  phase: number;
  // Directed edges in world coordinates. At walking height these are the
  // very same edges swept by the body and tested by sight rays.
  edges: [number, number, number, number][];
}
export interface CrystalSpace {
  cols: number;
  rows: number;
  tileSize: number;
  expanded: boolean;
  margin: Float32Array;
  hollows: Hollow[];
}
const directions = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

function regions(map: TileMapData, seed: number) {
  const { cols, rows, tiles, tileSize } = map;
  const outside = new Uint8Array(cols * rows);
  const seen = new Uint8Array(outside.length);
  const hollows: Hollow[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || tiles[Math.floor(start / cols)]![start % cols] !== TileType.VOID) continue;
    const queue = [start],
      edges: Hollow['edges'] = [];
    seen[start] = 1;
    let exterior = false,
      sx = 0,
      sz = 0;
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]!,
        x = cell % cols,
        z = Math.floor(cell / cols);
      sx += x + 0.5;
      sz += z + 0.5;
      for (const [dx, dz] of directions) {
        const nx = x + dx,
          nz = z + dz;
        const next = tiles[nz]?.[nx];
        if (next === undefined) {
          exterior = true;
          continue;
        }
        if (next === TileType.VOID) {
          const j = nz * cols + nx;
          if (!seen[j]) {
            seen[j] = 1;
            queue.push(j);
          }
        } else {
          const ax = (x + (dx > 0 || dz > 0 ? 1 : 0)) * tileSize,
            az = (z + (dz > 0 || dx < 0 ? 1 : 0)) * tileSize;
          edges.push([ax, az, ax - dz * tileSize, az + dx * tileSize]);
        }
      }
    }
    if (exterior) {
      for (const cell of queue) outside[cell] = 1;
      continue;
    }
    const phase = ((Math.imul(start ^ seed, 0x9e3779b1) >>> 0) / 4294967296) * Math.PI * 2;
    hollows.push({
      x: (sx * tileSize) / queue.length,
      z: (sz * tileSize) / queue.length,
      phase,
      height: 68 + Math.min(120, Math.sqrt(queue.length) * tileSize * 0.82) + Math.sin(phase) * 25,
      edges,
    });
  }
  return { outside, hollows };
}

// Two chamfer passes. Ignore internal absences even if the new treeline
// closes a narrow bay. Only the exterior exerts resistance.
function distances(mask: Uint8Array, cols: number, target: number) {
  const d = Float32Array.from(mask, (m) => (m === target ? 0 : Infinity));
  for (const step of [1, -1]) {
    for (let k = 0; k < d.length; k++) {
      const i = step === 1 ? k : d.length - 1 - k;
      if (d[i] === 0) continue;
      const prev = i - step * cols,
        x = i % cols;
      const left = x !== (step === 1 ? 0 : cols - 1),
        right = x !== (step === 1 ? cols - 1 : 0);
      d[i] = Math.min(
        d[i]!,
        1 + (d[prev] ?? Infinity),
        left ? 1 + d[i - step]! : Infinity,
        left ? Math.SQRT2 + (d[prev - step] ?? Infinity) : Infinity,
        right ? Math.SQRT2 + (d[prev + step] ?? Infinity) : Infinity,
      );
    }
  }
  return d;
}

function signedMargin(outside: Uint8Array, cols: number, tileSize: number) {
  const margin = distances(outside, cols, 1),
    outer = distances(outside, cols, 0);
  for (let i = 0; i < margin.length; i++) margin[i] = tileSize * (outside[i] ? 0.5 - outer[i]! : margin[i]! - 0.5);
  return margin;
}

/** Edited land already includes the outer trail. Re-identify open water
 * without expanding the coast again, as the workshop trial does. */
export function editedMargin(map: TileMapData) {
  const { outside } = regions(map, 0); // Seed only affects hollow ornament.
  return signedMargin(outside, map.cols, map.tileSize);
}

export function growCrystalSpace(source: GeneratedRiftLayout, expanded: boolean) {
  const map = source.tileMap,
    { cols, rows, tileSize } = map;
  const { outside, hollows } = regions(map, source.seed);
  let layout = source;
  if (expanded) {
    const original = distances(outside, cols, 0);
    const phase = source.seed % 997;
    const tiles = map.tiles.map((line, z) =>
      line.map((tile, x) => {
        const i = z * cols + x;
        if (!outside[i] || Math.min(x, z, cols - 1 - x, rows - 1 - z) < 1) return tile;
        const breadth =
          7.6 + 1.5 * Math.sin(x * 0.16 + z * 0.09 + phase) + 1.1 * Math.cos(z * 0.21 - x * 0.053 - phase);
        if (original[i]! > breadth) return tile;
        outside[i] = 0;
        return TileType.FLOOR;
      }),
    );
    const tileMap = { ...map, tiles };
    const land = Uint8Array.from(tiles.flat(), (v) => Number(v !== TileType.VOID));
    const outline = { ...source.ruins.outline, tileMap, land, metrics: measureOutline(land, cols, rows) };
    layout = { ...source, tileMap, walkableMask: new TileGrid(tileMap), ruins: { ...source.ruins, tileMap, outline } };
  }
  const margin = signedMargin(outside, cols, tileSize);
  const space: CrystalSpace = { cols, rows, tileSize, expanded, margin, hollows };
  return { layout, space };
}

/** Signed distance to the outer forest, in world units, positive on the trail. */
export function forestMargin(s: CrystalSpace, x: number, z: number) {
  const u = x / s.tileSize - 0.5,
    v = z / s.tileSize - 0.5;
  const a = Math.max(0, Math.min(s.cols - 1, u)),
    b = Math.max(0, Math.min(s.rows - 1, v));
  const i = Math.min(Math.floor(a), s.cols - 2),
    j = Math.min(Math.floor(b), s.rows - 2);
  const sample = (k: number) => s.margin[k]! * (1 - a + i) + s.margin[k + 1]! * (a - i);
  return (
    sample(i + j * s.cols) * (1 - b + j) +
    sample(i + (j + 1) * s.cols) * (b - j) -
    Math.hypot(u - a, v - b) * s.tileSize
  );
}
export function forestPressure(s: CrystalSpace, x: number, z: number) {
  const f = Math.max(0, Math.min(1, (86 - forestMargin(s, x, z)) / 68));
  return f * f * (3 - 2 * f) * (s.expanded ? 1 : 0.55);
}
export function resistOutward(s: CrystalSpace, p: Vector2, intent: Vector2) {
  const x = p.x,
    z = p.y,
    pressure = forestPressure(s, x, z);
  if (!pressure) return;
  const dx = forestMargin(s, x + 6, z) - forestMargin(s, x - 6, z);
  const dz = forestMargin(s, x, z + 6) - forestMargin(s, x, z - 6);
  const outward = -(dx * intent.x + dz * intent.y);
  if (outward <= 0) return;
  const gain = (pressure * outward) / (dx * dx + dz * dz);
  intent.x += gain * dx;
  intent.y += gain * dz;
}
