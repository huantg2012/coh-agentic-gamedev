import { GAME_CONSTANTS } from '@/config/constants';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import type { TileGrid } from '@/systems/tile-grid';

const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;

/** At an 8px cell centre the 20px square intersects exactly three columns
 * and three rows. Test the same nine tiles with two sliding passes, including
 * the unsupported outer ring. Other body/tile sizes keep the general test. */
export function nativeBodySeats(grid: TileGrid): Uint8Array {
  const { cols, rows, tileSize } = grid;
  const seats = new Uint8Array(cols * rows);
  if (tileSize !== 8 || half !== 10) {
    for (let i = 0; i < seats.length; i++) {
      const p = { x: (i % cols + .5) * tileSize, y: (Math.floor(i / cols) + .5) * tileSize };
      seats[i] = Number(bodyHasSupport(grid, p, half, half));
    }
    return seats;
  }
  const horizontal = new Uint8Array(seats.length);
  for (let y = 0; y < rows; y++) {
    let run = 0;
    for (let x = 0; x < cols; x++) {
      run = grid.isWalkable(x, y) ? run + 1 : 0;
      if (run >= 3) horizontal[y * cols + x - 1] = 1;
    }
  }
  for (let cell = cols; cell < seats.length - cols; cell++)
    seats[cell] = horizontal[cell - cols]! & horizontal[cell]! & horizontal[cell + cols]!;
  return seats;
}

export interface NativeSafePaths {
  readonly parents: Int32Array;
  readonly approach: Float64Array;
}

/** Trace the same protected cardinal route used by Host placement. Content
 * rolls can select new exits, but the predecessor tree is terrain-only. */
export function nativeCardinalRoutes(grid: TileGrid, seats: Uint8Array, start: number,
  mode: 'supported' | 'sweep' | 'legacy', keepPaths = true) {
  const { cols, tileSize } = grid;
  const reachable = new Uint8Array(seats.length), queue = new Int32Array(seats.length);
  const paths: NativeSafePaths | undefined = keepPaths ? {
    parents: new Int32Array(seats.length).fill(-1), approach: new Float64Array(seats.length).fill(Infinity),
  } : undefined;
  if (paths) { paths.parents[start] = start; paths.approach[start] = 0; }
  // Adjacent supported squares cover their axial sweep when they overlap.
  // An unverified mask still needs a full sweep on each spatial step.
  const sweep = mode === 'sweep' || (mode === 'supported' && tileSize > 2 * half);
  let tail = 1;
  queue[0] = start; reachable[start] = 1;
  const offsets = [-1, 1, -cols, cols]; // frozen Host tie order: W E N S
  for (let i = 0; i < tail; i++) {
    const cell = queue[i]!, col = cell % cols;
    for (let dir = 0; dir < 4; dir++) {
      const next = cell + offsets[dir]!;
      if (!seats[next] || reachable[next] || (dir === 0 && !col) || (dir === 1 && col === cols - 1)) continue;
      if (sweep) {
        const p = { x: (col + .5) * tileSize, y: (Math.floor(cell / cols) + .5) * tileSize };
        const dx = (next % cols + .5) * tileSize - p.x, dy = (Math.floor(next / cols) + .5) * tileSize - p.y;
        if (bodyDisplacementFraction(grid, p, half, half, dx, dy) < 1) continue;
      }
      if (paths) {
        paths.parents[next] = cell;
        paths.approach[next] = paths.approach[cell]! + tileSize;
      }
      queue[tail++] = next;
      reachable[next] = 1;
    }
  }
  return { reachable, count: tail, paths };
}
