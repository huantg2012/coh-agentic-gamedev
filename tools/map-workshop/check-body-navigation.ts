// node --import tsx tools/map-workshop/check-body-navigation.ts
import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '@/config/constants';
import { createR100AutomaticRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { bodyDisplacementFraction, bodyHasSupport, createMovementOccluders } from '@/systems/ai/physical-grid';
import { GridPathfinder } from '@/systems/pathfinding';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';
import type { WalkGrid } from '@/types/map-types';
import { hasClearPath, hasLineOfSight } from '@/utils/grid-raycast';

const { BODY_SIZE: width, MAX_PATH_POINTS, ASTAR_MAX_NODES: limit } = GAME_CONSTANTS.AI;
const buffer = (size: number = MAX_PATH_POINTS) => Array.from({ length: size }, () => ({ x: 0, y: 0 }));
const fixture = (rows: string[]) => new TileGrid({
  cols: rows[0]!.length, rows: rows.length, tileSize: 8,
  tiles: rows.map(row => [...row].map(tile => tile === '#' ? TileType.WALL : TileType.FLOOR)),
});

function verify(grid: WalkGrid, size: number = width) {
  const movement = createMovementOccluders(grid), pf = new GridPathfinder(grid, movement, size);
  const out = buffer(), half = size / 2;
  const supported = (p: Vector2) => bodyHasSupport(grid, p, half, half);
  const legal = (a: Vector2, b: Vector2) => supported(a) && supported(b) &&
    ((a.x === b.x && a.y === b.y) || bodyDisplacementFraction(grid, a, half, half, b.x - a.x, b.y - a.y) === 1);
  function route(a: Vector2, b: Vector2) {
    const direct = hasClearPath(movement, a, b, size);
    assert.equal(direct, legal(a, b), 'shortcut must agree with the full physics sweep');
    const count = pf.findPath(a, b, out, limit);
    assert(count > 0, `no path from ${a.x},${a.y} to ${b.x},${b.y}`);
    let previous = a;
    for (let i = 0; i < count; i++) {
      const p = out[i]!;
      assert(legal(previous, p), `invalid segment ${i} from ${previous.x},${previous.y} to ${p.x},${p.y}`);
      previous = p;
    }
    assert.deepEqual(previous, b);
    return direct;
  }
  return { pf, out, movement, supported, legal, route };
}

// Local 13×11 crop of ruptured-film r14 low, seed 156, origin (800,496).
// The old search emitted five unsupported turns and the old three-ray shortcut
// clipped a wall after just one quarter of the displacement.
{
  const grid = fixture([
    '....#####..##', '.....####..##', '.....####..##', '.....###....#',
    '.....###.....', '......##.....', '.............', '.............',
    '.............', '.............', '.............',
  ]);
  const { pf, out, movement, supported, legal, route } = verify(grid);
  const a = { x: 28, y: 36 }, b = { x: 76, y: 36 }, clipped = { x: 36, y: 60 };
  const old = pf.findPatrolPath(a, b, out, limit);
  assert.equal(old, 7, 'frozen patrol reconstruction changed');
  assert(out.slice(0, 5).every(p => !supported(p)));
  assert(hasLineOfSight(movement, a, clipped));
  assert(!hasClearPath(movement, a, clipped, width));
  assert(!route(a, b));
  route(b, a);
  route({ x: 27.75, y: 37.5 }, { x: 75.1, y: 34.8 });
  const one = buffer(1);
  assert.equal(pf.findPath(a, b, one, limit), 1);
  assert(legal(a, one[0]!));
  assert.notDeepEqual(one[0], b);
  route(one[0]!, b);
  assert.equal(pf.findPath(a, b, [], limit), 0);
  assert.equal(pf.findPath(a, b, out, 1), 0);
  assert.equal(pf.getStats().nodesExpanded, 1);
}

// A point can thread a 16 px door. The body needs the third tile to open.
{
  const grid = fixture(Array.from({ length: 9 }, (_, r) => r === 3 || r === 4 ? '..............' : '.......#......'));
  const { pf, out, movement, route } = verify(grid);
  const a = { x: 28, y: 36 }, b = { x: 84, y: 36 };
  assert.equal(new GridPathfinder(grid, movement).findPath(a, b, out, limit), 1);
  assert(hasClearPath(movement, a, b, 0));
  assert.equal(pf.findPath(a, b, out, limit), 0);
  grid.setTile(7, 5, TileType.FLOOR);
  assert(route(a, b));
  grid.setTile(7, 5, TileType.VOID);
  assert.equal(pf.findPath(a, b, out, limit), 0);
  const edge = { x: 46, y: 14 }, overlap = { x: 46.1, y: 14 };
  assert(route(edge, edge));
  assert(route(edge, { x: 46, y: 58 }));
  assert(!hasClearPath(movement, edge, { x: 46, y: 58 }, width, 43));
  assert(!hasClearPath(movement, overlap, overlap, width));
  assert.equal(pf.findPath(overlap, edge, out, limit), 0);
  assert.equal(pf.findPath(edge, overlap, out, limit), 0);
  assert(pf.findNearestWalkable(overlap.x, overlap.y, out[0]!, 0));
  assert.deepEqual(out[0], { x: 44, y: 12 });
  assert(!pf.findNearestWalkable(60, 12, out[0]!, 0));
}

{
  const seam = verify(fixture(['.#', '#.']), 2);
  assert.equal(seam.pf.findPath({ x: 4, y: 4 }, { x: 12, y: 12 }, seam.out, limit), 0);
  // Both exact endpoints fit, even though the second cell centre overlaps the wall.
  const { route } = verify(fixture(Array(5).fill('....#')), 12);
  const a = { x: 12.4, y: 20 }, b = { x: 25, y: 20 };
  assert(route(a, b));
  assert(route(b, a));
}

// Bound actual work instead of asserting a wall-clock time on shared CI hardware.
{
  let probes = 0;
  const open = verify({
    cols: 256, rows: 256, tileSize: 8, version: 0,
    isWalkable(col, row) { probes++; return col >= 0 && row >= 0 && col < 256 && row < 256; },
  });
  const a = { x: 12, y: 12 }, b = { x: 2020, y: 2020 };
  assert.equal(open.pf.findPath(a, b, open.out, limit), 1);
  assert(probes < 30000, `long diagonal sampled ${probes} cells`);
  assert.deepEqual(open.out[0], b);
}

// Dynamic pursuit probes around every authored spawn. This is a navigation
// contract over nine real grids, independent of frame timing or save slots.
for (const world of ['crystal-fibre', 'cinder-ridge', 'ruptured-film'] as const) {
  for (const grade of ['low', 'medium', 'severe'] as const) {
    const seed = world === 'cinder-ridge' ? 92 : 156;
    const { layout } = createR100ProductionMap(createR100AutomaticRecipe(world, seed, grade, true, true));
    const grid = new TileGrid(layout.tileMap);
    const { pf, route, supported } = verify(grid);
    let direct = 0, detours = 0;
    for (const { spawn } of layout.enemySpawns) {
      const a = grid.tileToWorld(spawn.col, spawn.row, { x: 0, y: 0 });
      assert(supported(a));
      for (const dx of [-96, 0, 96]) for (const dy of [-96, 0, 96]) {
        const b = { x: a.x + dx, y: a.y + dy };
        if ((!dx && !dy) || !supported(b)) continue;
        if (route(a, b)) direct++;
        else detours++;
      }
    }
    assert(direct + detours > 0);
    console.log(world, grade, { direct, detours, avgMs: +pf.getStats().avgMs.toFixed(3) });
  }
}
