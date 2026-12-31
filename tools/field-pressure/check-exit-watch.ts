// node --import tsx tools/field-pressure/check-exit-watch.ts
import assert from 'node:assert/strict';
import type { GeneratedRiftLayout } from '@/generation/types';
import { watchLane } from '@/generation/world-study/field-watch-lanes';
import { vacatedExit, sharedShoulder } from '@/generation/world-study/field-exit-watch';
import type { EnemySpawnData } from '@/types/map-types';
import { TileType } from '@/types/game-types';
import { TileGrid } from '@/systems/tile-grid';

const cols = 100,
  rows = 80;
const tiles = Array.from({ length: rows }, () => Array<number>(cols).fill(TileType.FLOOR));
const grid = new TileGrid({ cols, rows, tiles, tileSize: 8 });
const margin = new Float32Array(cols * rows).fill(128);
const lane = (y: number) =>
  watchLane([
    { x: 52, y },
    { x: 748, y },
  ]);
function guard(id: string, group: number, col: number, row: number, solo = true): EnemySpawnData {
  const spawn = { col, row };
  return {
    id,
    spawn,
    type: 'infiltrator',
    facing: 0,
    patrol: { mode: 'pingpong', waypoints: [spawn, { col: col + 6, row }] },
    watch: { group, duty: 'crossing', formation: solo ? 'single' : 'abreast' },
  };
}
const a = guard('watch', 6, 27, 47);
const b = guard('pair1', 9, 52, 55, false),
  c = guard('pair2', 9, 52, 59, false);
const layout = {
  spawnPoint: { x: 52, y: 420 },
  extractionPoint: { position: { x: 748, y: 420 } },
  enemySpawns: [a, b, c],
} as GeneratedRiftLayout;
const away = [guard(a.id, 6, 27, 15), guard(b.id, 9, 52, 18, false), guard(c.id, 9, 52, 22, false)];
const moved = (...team: EnemySpawnData[]) =>
  vacatedExit(grid, layout, margin, new Map(team.map((p) => [p.id, p])), 184);
// Moving two actors of the same formation, or leaving any old crossing
// in view, must not trigger a second round of postings.
assert.equal(moved(...away.slice(1)), undefined);
assert.equal(moved(away[0]!, away[1]!, c), undefined);
const joint = moved(...away);
assert(joint);
assert.equal(joint.single, a);
const target = { x: 260, y: 244 };
const spare = () => sharedShoulder(grid, joint.lane, [lane(244)], target, 184, () => true);
assert.equal(
  sharedShoulder(grid, joint.lane, [lane(244)], target, 184, () => false),
  undefined,
);
assert.equal(
  sharedShoulder(grid, joint.lane, [lane(20)], target, 184, () => true),
  undefined,
);
const beat = spare();
assert(beat);
assert.deepEqual(spare(), beat);
for (const p of [beat.a, beat.b]) {
  assert.equal(p.x % 16, 4);
  assert.equal(p.y % 16, 4);
  assert(p.y >= 308 && p.y < 420, JSON.stringify(p));
}
assert.deepEqual(layout.enemySpawns, [a, b, c]);
// If the former posts were also blind from the road, the joint move
// needn't be cancelled. A building cuts both patrols off behind it.
for (const col of tiles[43]!.keys()) {
  tiles[43]![col] = TileType.WALL;
  tiles[57]![col] = TileType.WALL;
}
const behind = {
  ...layout,
  enemySpawns: [
    guard('watch', 6, 27, 30),
    guard('pair1', 9, 52, 66, false),
    guard('pair2', 9, 52, 70, false),
  ],
};
assert.equal(vacatedExit(grid, behind, margin, new Map(away.map((p) => [p.id, p])), 184), undefined);
console.log('直达撤离的单组、双组、遮挡、侧路与无候选检查通过');
