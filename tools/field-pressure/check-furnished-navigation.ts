// node --import tsx tools/field-pressure/check-furnished-navigation.ts
import assert from 'node:assert/strict';
import { expeditionGraph } from '@/generation/world-study/automatic-supply-navigation';
import { watchGroundCosts } from '@/generation/world-study/field-watch-lanes';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';

const cols = 31, rows = 27, count = cols * rows;
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const margin = Float32Array.from({ length: count }, (_, i) => i % 64);
const pollution = (p: Vector2) => (p.x + p.y * 3) % 71;
const position = (cell: number, t: number) => ({ x: (cell % cols + .5) * t, y: (Math.floor(cell / cols) + .5) * t });

function checkEdges(grid: TileGrid, seats: Uint8Array) {
  const t = grid.tileSize, expected = new Uint8Array(count);
  for (let i = 0; i < count; i++) if (seats[i]) {
    const p = position(i, t);
    for (const [dir, [dx, dy]] of directions.entries()) {
      const x = i % cols + dx, y = Math.floor(i / cols) + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows || !seats[y * cols + x]) continue;
      if (bodyDisplacementFraction(grid, p, 10, 10, dx * t, dy * t) === 1) expected[i]! |= 1 << dir;
    }
  }
  assert.deepEqual(expeditionGraph(grid, seats).edges, expected);
  return expected;
}

function fixture(t: number, pattern: number) {
  const tiles = Array.from({ length: rows }, () => Array<TileType>(cols).fill(TileType.FLOOR));
  const blocked = new Uint8Array(count), ramps = new Uint8Array(count);
  // A and B fit, but a diagonal from A to B clips this wall.
  blocked[10 * cols + 7] = 1;
  ramps[11 * cols + 13] = 1;
  if (pattern > 0) for (let i = 0; i < count; i++) {
    const k = (i * (23 + pattern) + Math.floor(i / cols) * 17) % 137;
    if (k === 0) blocked[i] = 1;
    else if (k === 1) ramps[i] = 1;
    else if (k < 5) tiles[Math.floor(i / cols)]![i % cols] = [TileType.VOID, TileType.WALL, TileType.FRACTURE][k - 2]!;
  }
  // Ground support on TileGrid reads exactly the wall and ramp masks.
  const grid = new TileGrid({ cols, rows, tiles, tileSize: t }, { cols, rows, unit: t, blocked, ramps } as RiftSurface);
  const seats = new Uint8Array(count), effort = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const p = position(i, t);
    if (!bodyHasSupport(grid, p, 10, 10)) continue;
    seats[i] = 1;
    const exposure = Math.max(0, 1 - pollution(p) / 40);
    effort[i] = 1 + exposure * exposure * 1.8 + (exposure === 1 ? 2 : 0) + Math.max(0, 48 - margin[i]!) / 8 +
      (bodyHasSupport(grid, p, 16, 16) ? 0 : bodyHasSupport(grid, p, 12, 12) ? 1.6 : 2.5);
  }
  assert.deepEqual(watchGroundCosts(grid, margin, pollution), { seats, effort });
  const edges = checkEdges(grid, seats);
  assert.deepEqual(expeditionGraph(grid).edges, edges);
  if (t === 8 && pattern === 0) {
    const a = 8 * cols + 8;
    assert(seats[a] && seats[a + cols + 1]);
    assert.equal(edges[a]! & (1 << 4), 0);
    checkEdges(grid, new Uint8Array(count).fill(1)); // untrusted pre-furnishing seats
  }
}
for (const unit of [8, 12, 24]) for (let pattern = 0; pattern < 12; pattern++) fixture(unit, pattern);
console.log('PASS furnished seats, effort and eight-way sweeps on 36 grids');
