// node --import tsx tools/field-pressure/check-opening-patrol.ts
import assert from 'node:assert/strict';
import { fieldPatrols } from '@/generation/world-study/field-patrols';
import { createHunt } from '@/generation/world-study/field-pressure';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import { TileGrid } from '@/systems/tile-grid';
import { TileType } from '@/types/game-types';

const cols = 144, rows = 100;
const grid = new TileGrid({ cols, rows, tileSize: 8, tiles: Array.from({ length: rows }, () => Array(cols).fill(TileType.FLOOR)) });
const seat = (col: number, row: number) => ({
  cell: row * cols + col, position: { x: col * 8 + 4, y: row * 8 + 4 }, pollutionDistance: 16,
});
const start = seat(24, 50), end = seat(130, 50);
const world = {
  layout: { spawnPoint: start.position, extractionPoint: end, seed: 23 }, pollution: { safeRoute: [] },
} as unknown as MasterWorld;
const hunt = createHunt('crystal-fibre', 'low');
assert(hunt.encounters);
const parent = new Int32Array(cols * rows).fill(-1);
const a = seat(46, 46), b = seat(46, 68);
let screened = false;
const far = { ...seat(100, 70), get pollutionDistance() { screened = true; return 16; } };
const patrol = (pair: (typeof a)[], encounters = true) => fieldPatrols(
  world, grid, [far, ...pair], [], parent, end.cell, { ...hunt.patrol, patrols: 1 },
  undefined, encounters ? hunt.encounters : undefined, [], [],
);
assert.throws(() => patrol([a]), /No full-body patrol crossing for post 0/);
assert(!screened, 'The opening failed before distant watch selection');
// Only A lies within 190 of the origin. Its 176px leg must still find B.
// Missing supply proves that the encounter branch reached the next check.
assert.throws(() => patrol([a, b]), /Missing contested supply for patrols/);
assert.deepEqual(patrol([a, b], false)[0]!.patrol.waypoints, [{ col: 46, row: 46 }, { col: 46, row: 68 }]);
assert(screened, 'Legacy patrols still use the complete lattice');
console.log('Opening patrol boundary and legacy fallback passed');
