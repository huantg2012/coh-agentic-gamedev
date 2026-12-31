// node --import tsx tools/map-workshop/check-crossing-probe.ts
import assert from 'node:assert/strict';
import {
  CrossingBlockedError, probeCrossing, type CrossingInput, type CrossingSample,
} from '@/dev/map-workshop/crossing-probe';
import { FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { INFILTRATOR_FORM } from '@/generation/contamination-draw';
import type { GeneratedRiftLayout } from '@/generation/types';
import { packSurface, type RiftBlock } from '@/generation/world-study/rift-surface';
import { TileGrid } from '@/systems/tile-grid';
import { TileType } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import { measureCrossing } from '../field-pressure/traverse';

const cols = 64, rows = 48, size = cols * rows;
const tiles = Array.from({ length: rows }, () => Array<number>(cols).fill(TileType.FLOOR));
const tileMap = { cols, rows, tileSize: 8, tiles };
const margin = new Float32Array(size).fill(64);
const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b);
function terrain(structures: RiftBlock[] = []) {
  const surface = packSurface({ tileMap }, { archetype: 'grove', name: '', places: [], links: [] },
    new Float32Array(size), new Float32Array(size), structures, []);
  return new TileGrid(tileMap, surface);
}
const grid = terrain();
function guard(col: number, row: number): EnemySpawnData {
  const spawn = { col, row };
  return {
    id: col + '/' + row, spawn, facing: 180, type: 'infiltrator', form: INFILTRATOR_FORM,
    patrol: { mode: 'static', waypoints: [spawn] },
  };
}

const base: CrossingInput = {
  grid, margin, guards: [], pollution: 15, sightScale: 1,
  start: { x: 67, y: 140 }, exit: { x: 89, y: 153 },
};
function trip(changes: Partial<CrossingInput> = {}) {
  const input = { ...base, ...changes };
  const frames: CrossingSample[] = [], ends: CrossingSample[] = [];
  const stats = probeCrossing(input, (s) => frames.push(s), (s) => ends.push(s));
  assert.equal(ends.length, 1);
  assert.equal(ends[0]!.elapsed, stats.walkMs + 2000);
  assert.equal(ends[0]!.elapsed, frames.length * 100);
  assert.deepEqual(ends[0]!.position, input.exit);
  assert.equal(ends[0]!.yaw, frames.at(-1)!.yaw);
  assert.equal(ends[0]!.waiting, false);
  return { frames, end: ends[0]!, stats };
}

// A non-centred diagonal of 25.55 units takes four equal ticks. Neither
// a whole-tile snap nor an 80-unit/s partial final tick is admissible.
{
  const { frames, end, stats } = trip();
  assert.equal(stats.walkMs, 400);
  assert.equal(stats.firstMs, -1);
  assert.equal(stats.openingSight.firstMs, null);
  assert.equal(stats.seen + stats.openingSight.seen, 0);
  assert.equal(stats.gapMs, 2400);
  assert.equal(stats.openingSight.gapMs, 2400);
  for (const [i, s] of [...frames, end].entries()) {
    const u = Math.max(0, i - 20) / 4;
    assert.equal(s.elapsed, 100 * i);
    assert.equal(s.waiting, i < 20);
    assert.equal(s.yaw, i < 20 ? 0 : Math.atan2(13, 22));
    assert.deepEqual(s.position, { x: 67 + 22 * u, y: 140 + 13 * u });
    near(s.walked, Math.hypot(22, 13) * u);
  }
}

// The historical cone is slightly narrower than ±45°. It tests what
// the keeper can see, independent of the guard's own facing or hearing.
for (const cosine of [0.713999, 0.714001]) {
  const start = { x: 276 - 96 * cosine, y: 140 - 96 * Math.sqrt(1 - cosine ** 2) };
  const { frames } = trip({ start, guards: [guard(34, 17)] });
  const expected = cosine > 0.714 ? [0] : [];
  assert.deepEqual(frames[0]!.reference, expected);
  assert.deepEqual(frames[0]!.identified, expected);
}

// Exactly 205 units counts. The grade-dependent sample can be shorter
// OR longer. The last camera marker must not introduce a first sighting.
{
  const start = { x: 71, y: 140 }, guards = [guard(34, 17), guard(37, 17)];
  const severe = trip({ start, guards, sightScale: 0.76 }).frames[0]!;
  assert.deepEqual(severe.reference, [0]);
  assert.deepEqual(severe.identified, []);
  const low = trip({ start, guards, sightScale: 1.32 }).frames[0]!;
  assert.deepEqual(low.reference, [0]);
  assert.deepEqual(low.identified, [0, 1]);
  const input = { ...base, start: { x: 63, y: 140 }, exit: start, guards };
  const { stats, end } = trip(input);
  assert.deepEqual(end.reference, [0]);
  assert.equal(stats.seen, 0);
  assert.equal(stats.firstMs, -1);
  assert.equal(stats.gapMs, 2100);
  assert.deepEqual(stats, probeCrossing(input));
}

// After two seconds turn south. The same guard appears on four ticks;
// the trailing 2.6 s gap is longer than the initial 2 s gap.
{
  const { stats } = trip({ start: { x: 60, y: 60 }, exit: { x: 60, y: 300 }, guards: [guard(7, 11)] });
  for (const result of [stats, stats.openingSight]) {
    assert.equal(result.firstMs, 2000);
    assert.equal(result.seen, 1);
    assert.equal(result.gapMs, 2600);
  }
}

// 8 units at 32/s plus a 100 ms pause per leg. Arrival at 250 ms falls
// between frames. The exit at 2400 ms is 300 ms into the fourth cycle.
{
  const moving: EnemySpawnData = {
    ...guard(24, 17), form: { ...INFILTRATOR_FORM, substrate: 'insect_remnant' },
    patrolRules: { ...FIELD_PRESSURE[0]!, patrolSpeed: 32 },
    patrol: { mode: 'pingpong', waypoints: [{ col: 24, row: 17 }, { col: 25, row: 17 }], pauseMs: 100 },
  };
  const { frames, end } = trip({ guards: [moving] });
  near(frames[3]!.actors[0]!.x, 204);
  near(frames[4]!.actors[0]!.x, 202.4);
  assert.equal(frames[4]!.facings[0], Math.PI);
  near(frames.at(-1)!.actors[0]!.x, 202.4);
  assert.deepEqual(end.actors[0], { x: 204, y: 140 });
  assert.equal(end.facings[0], 0);
}

// A low wall diverts the body but leaves eye-level sight clear. A high
// one masks both probes. A continuous barrier has no endpoint callback.
{
  const wall: RiftBlock = {
    kind: 'wall', place: 'test', x: 140, y: 140, sizeX: 8, sizeY: 64, height: 20, bottom: 0,
  };
  const input = { ...base, exit: { x: 276, y: 140 }, guards: [guard(24, 17)] };
  const low = trip({ ...input, grid: terrain([wall]) });
  assert(low.end.walked > 209);
  assert.deepEqual(low.frames[0]!.identified, [0]);
  const high = trip({ ...input, grid: terrain([{ ...wall, height: 56 }]) });
  assert.deepEqual(high.frames[0]!.reference, []);
  assert.deepEqual(high.frames[0]!.identified, []);
  const blocked = terrain([{ ...wall, sizeY: 800 }]);
  assert.throws(() => probeCrossing({ ...input, grid: blocked }, undefined, () => assert.fail()), CrossingBlockedError);
  const shore = new Float32Array(size); // only the 10-unit final fallback is admitted
  assert.equal(trip({ ...input, margin: shore }).end.walked, 209);
  for (let row = 0; row < rows; row++) shore[row * cols + 17] = -1;
  assert.throws(() => trip({ ...input, margin: shore }), CrossingBlockedError);
}

// Compatibility adapter reports a rounded pixel count but converts the
// unrounded hypotenuse to metres. It never forwards the camera endpoint.
{
  const layout = {
    spawnPoint: { x: 68, y: 140 }, extractionPoint: { position: { x: 76, y: 140 } },
    tileMap, walkableMask: grid, enemySpawns: [guard(21, 22)],
    kindlingNodes: [{ position: { x: 68, y: 140 } }], contaminantNodes: [],
  } as unknown as GeneratedRiftLayout;
  let count = 0;
  const result = measureCrossing(layout, { cols, rows, tileSize: 8, expanded: true, margin, hollows: [] },
    { fieldSightPercent: 76 }, (...args) => {
      assert.equal(args.length, 4);
      count++;
    });
  assert.equal(count, 21);
  assert.equal(result.nearest, 111);
  assert.equal(result.nearestDistance, '5.8 米');
  assert.equal(result.guarded, 1);
  assert.equal(result.front, true);
  assert.equal(result.centred, false);
}
console.log('直达撤离的地面通路、两种视距、巡逻相位、时间和终点检查通过');
