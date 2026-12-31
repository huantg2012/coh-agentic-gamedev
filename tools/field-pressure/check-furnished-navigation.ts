// node --import tsx tools/field-pressure/check-furnished-navigation.ts
import assert from 'node:assert/strict';
import { expeditionGraph } from '@/generation/world-study/automatic-supply-navigation';
import { watchGroundCosts } from '@/generation/world-study/field-watch-lanes';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';

const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const pollution = (p: Vector2) => (p.x + p.y * 3) % 71;
const position = (cell: number, cols: number, t: number) => ({ x: (cell % cols + .5) * t, y: (Math.floor(cell / cols) + .5) * t });

function field(cols: number, rows: number, unit = 8, furnished = true) {
  const tiles = Array.from({ length: rows }, () => Array<TileType>(cols).fill(TileType.FLOOR));
  const blocked = new Uint8Array(cols * rows), ramps = new Uint8Array(cols * rows);
  // Ground support on TileGrid reads exactly the wall and ramp masks.
  const surface = furnished ? { cols, rows, unit, blocked, ramps } as RiftSurface : undefined;
  return { grid: new TileGrid({ cols, rows, tiles, tileSize: unit }, surface), blocked, ramps };
}

// Independent reference using the full body tests at every cell and on every directed edge.
function checkCosts(grid: TileGrid, margin?: Float32Array) {
  const { cols, rows, tileSize: t } = grid;
  const seats = new Uint8Array(cols * rows), effort = new Float32Array(seats.length);
  for (let i = 0; i < seats.length; i++) {
    const p = position(i, cols, t);
    if (!bodyHasSupport(grid, p, 10, 10)) continue;
    seats[i] = 1;
    const exposure = Math.max(0, 1 - pollution(p) / 40);
    effort[i] = 1 + exposure * exposure * 1.8 + (exposure === 1 ? 2 : 0) + Math.max(0, 48 - (margin?.[i] ?? 48)) / 8 +
      (bodyHasSupport(grid, p, 16, 16) ? 0 : bodyHasSupport(grid, p, 12, 12) ? 1.6 : 2.5);
  }
  assert.deepEqual(watchGroundCosts(grid, margin, pollution), { seats, effort });
  return seats;
}

function checkEdges(grid: TileGrid, seats: Uint8Array, useDefault = false) {
  const { cols, rows, tileSize: t } = grid;
  const expected = new Uint8Array(cols * rows);
  for (let i = 0; i < seats.length; i++) if (seats[i]) {
    const p = position(i, cols, t);
    for (const [dir, [dx, dy]] of directions.entries()) {
      const x = i % cols + dx, y = Math.floor(i / cols) + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows || !seats[y * cols + x]) continue;
      if (bodyDisplacementFraction(grid, p, 10, 10, dx * t, dy * t) === 1) expected[i]! |= 1 << dir;
    }
  }
  assert.deepEqual(expeditionGraph(grid, useDefault ? undefined : seats).edges, expected);
  return expected;
}

function fixture(t: number, pattern: number) {
  const cols = 31, rows = 27, count = cols * rows;
  const { grid, blocked, ramps } = field(cols, rows, t);
  // A and B fit, but a diagonal from A to B clips this wall.
  blocked[10 * cols + 7] = 1;
  ramps[11 * cols + 13] = 1;
  if (pattern > 0) for (let i = 0; i < count; i++) {
    const k = (i * (23 + pattern) + Math.floor(i / cols) * 17) % 137;
    if (k === 0) blocked[i] = 1;
    else if (k === 1) ramps[i] = 1;
    else if (k < 5) grid.setTile(i % cols, Math.floor(i / cols), [TileType.VOID, TileType.WALL, TileType.FRACTURE][k - 2]!);
  }
  const seats = checkCosts(grid, Float32Array.from({ length: count }, (_, i) => i % 64));
  const edges = checkEdges(grid, seats);
  assert.deepEqual(expeditionGraph(grid).edges, edges);
  if (t === 8 && pattern === 0) {
    const a = 8 * cols + 8;
    assert(seats[a] && seats[a + cols + 1]);
    assert.equal(edges[a]! & (1 << 4), 0);
    checkEdges(grid, new Uint8Array(count).fill(1));
  }
}
for (const unit of [8, 12, 24]) for (let pattern = 0; pattern < 12; pattern++) fixture(unit, pattern);

// A valid centre covers 3×3 tiles. Exhaust its 16 surrounding cells and,
// independently, the entire 4×4 bounding box of one diagonal movement.
const ring = field(5, 5), square = field(4, 4);
const outer = Array.from({ length: 25 }, (_, i) => i).filter(i => i < 5 || i >= 20 || i % 5 === 0 || i % 5 === 4);
for (let mask = 0; mask < (1 << 16); mask++) {
  for (let bit = 0; bit < 16; bit++) {
    const occupied = (mask >> bit) & 1;
    ring.blocked[outer[bit]!] = occupied;
    square.ramps[bit] = occupied;
  }
  checkEdges(ring.grid, checkCosts(ring.grid));
  checkEdges(square.grid, checkCosts(square.grid), true);
}

// Missing corners in a *subset* of legal seats need not imply collision.
// With only cells 6 and 12 supplied, their SE step on open ground is legal.
const open = field(5, 5), original = checkCosts(open.grid);
const interior = Array.from(original.keys()).filter(i => original[i]);
assert.equal(interior.length, 9);
for (let mask = 0; mask < (1 << interior.length); mask++) {
  const seats = new Uint8Array(25);
  for (const [bit, i] of interior.entries()) seats[i] = (mask >> bit) & 1;
  const edges = checkEdges(open.grid, seats);
  if (seats[6] && seats[12]) assert(edges[6]! & (1 << 4));
}
// Change only one tile after sampling the seats. At tile 0 only seat 6
// goes stale. Even its cardinal steps must be tested against the new wall.
for (let i = 0; i < 25; i++) {
  open.blocked[i] = 1;
  const edges = checkEdges(open.grid, original);
  if (i === 0) assert.equal(edges[6], 0);
  open.blocked[i] = 0;
}

for (let cols = 1; cols <= 7; cols++) for (let rows = 1; rows <= 7; rows++) {
  for (const unit of [4, 8, 10, 12, 16, 20, 24]) for (const furnished of [false, true]) {
    const { grid } = field(cols, rows, unit, furnished);
    checkEdges(grid, checkCosts(grid));
    grid.setTile(cols >> 1, rows >> 1, TileType.WALL);
    checkEdges(grid, checkCosts(grid), true);
  }
}
console.log('PASS 36 furnished fixtures, 2 × 65,536 local obstacles, 512 subsets, stale seats and small maps');
