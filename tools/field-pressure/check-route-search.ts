/** The public heap search is the reference for both bounded reveal order and
 * the coverage parent chains consumed by the local visibility certificate. */
import assert from 'node:assert/strict';
import { NATIVE_SPATIAL_DIRECTIONS, type NativeSpatialGeometry } from '@/generation/world-study/native-spatial-geometry';
import { createNativeRevealSearch, createNativeRouteSearch } from '@/generation/world-study/native-spatial-visibility';

const cols = 43, rows = 37, count = rows * cols;
const reachable = new Uint8Array(count), links8 = new Uint8Array(count);
for (let cell = 0; cell < count; cell++) {
  const x = cell % cols, y = Math.floor(cell / cols);
  reachable[cell] = Number(x !== 17 && !(x % 9 === 6 && y % 13 > 4));
  for (const [dir, [dx, dy]] of NATIVE_SPATIAL_DIRECTIONS.entries()) {
    if (x + dx < 0 || y + dy < 0 || x + dx >= cols || y + dy >= rows) continue;
    if (x === 27 && dx < 0) continue; // one-way crossing and a disconnected island
    links8[cell]! |= 1 << dir;
  }
}
const geometry = { reachable, links8, terrain: { cols, rows } } as NativeSpatialGeometry;
const reference = createNativeRouteSearch(geometry);
for (const stride of [1, 3, 4]) {
  const probes = Array.from(reachable.keys()).filter(cell =>
    reachable[cell] && cell % cols % stride === 0 && Math.floor(cell / cols) % stride === 0);
  const eligible = new Set(probes);
  for (const [min, max] of [[0, 0], [0, 11.314], [16, 88], [80, 240]] as const) {
    const search = createNativeRevealSearch(geometry, probes, min, max);
    for (let i = 0; i < probes.length; i += 7) {
      const start = probes[i]!, full = reference([start], max);
      const expected = full.visited.filter(cell => eligible.has(cell) && full.distance[cell]! >= min * 1000);
      const actual: number[] = [];
      search(start, (cell, cost) => {
        assert.equal(cost, full.distance[cell]);
        actual.push(cell);
        return false;
      });
      assert.deepEqual(actual, expected);
      actual.length = 0;
      search(start, cell => { actual.push(cell); return actual.length === 3; });
      assert.deepEqual(actual, expected.slice(0, 3));
    }
  }
}

const extend = createNativeRouteSearch(geometry, 'extend-coverage');
const sources: number[] = [];
for (const next of [2, 2, 34, 710, 11, 904, 401, 812, 1264, 1536]) {
  sources.push(next);
  const original = reference(sources, Infinity), updated = extend([next], Infinity);
  assert.deepEqual(updated.distance, original.distance);
  assert.deepEqual(updated.parent, original.parent);
  assert.deepEqual([...updated.visited].sort((a, b) => a - b), original.visited.sort((a, b) => a - b));
}
console.log('PASS ordered reveals, early termination, coverage extension, distances and parent ties');
