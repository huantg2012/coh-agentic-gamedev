// node --import tsx tools/field-pressure/check-watch-routes.mjs
import assert from 'node:assert/strict';
import { expeditionGraph } from '../../src/generation/world-study/automatic-supply-navigation.ts';
import { supplyRoads } from '../../src/generation/world-study/field-watch-lanes.ts';
import { expeditionRoutes } from '../../src/generation/world-study/r100-expedition.ts';
import { TileGrid } from '../../src/systems/tile-grid.ts';
import { TileType } from '../../src/types/game-types.ts';

const cols = 120, rows = 28;
const tiles = Array.from({ length: rows }, () => Array(cols).fill(TileType.FLOOR));
const grid = new TileGrid({ cols, rows, tiles, tileSize: 8 });
const graph = expeditionGraph(grid);
const cell = (x, y) => y * cols + x;
const source = cell(10, 10), diagonal = cell(11, 11), other = cell(18, 16), far = cell(110, 10);
const effort = new Float32Array(cols * rows).fill(1);
effort[diagonal] = 5; // Discovered directly, cheaper via two cardinal steps.
const full = expeditionRoutes(graph, source, Infinity, effort);
assert.equal(full.distance[diagonal], 8 + 8 * 5);
for (const targets of [[source], [diagonal], [diagonal, other], [other, diagonal, source, other]]) {
  const partial = expeditionRoutes(graph, source, Infinity, effort, targets);
  assert.equal(partial.parent[far], -1, 'A nearby target must not expand to the distant boundary');
  for (const target of targets) {
    for (let at = target; at !== source; at = full.parent[at]) {
      assert.equal(partial.distance[at], full.distance[at]);
      assert.equal(partial.parent[at], full.parent[at], 'Heap ties must retain the original predecessor');
    }
  }
}
assert.throws(() => expeditionRoutes(graph, 0, Infinity, effort, [0]), /lacks full body support/);
for (const line of tiles) line[60] = TileType.WALL;
const split = expeditionGraph(new TileGrid({ cols, rows, tiles, tileSize: 8 }));
assert.deepEqual(expeditionRoutes(split, source, Infinity, effort, [other, far]),
  expeditionRoutes(split, source, Infinity, effort), 'A disconnected goal must exhaust the reachable component');

// Exercise all five queries and compare the smoothed road at every pixel.
const from = cell(6, 15), supply = cell(23, 10), target = cell(31, 16), exit = cell(106, 15);
const point = i => ({ x: i % cols * 8 + 4, y: Math.floor(i / cols) * 8 + 4 });
const layout = {
  kindlingNodes: [{ tier: 'safe', position: point(from) }, { tier: 'contested', position: point(supply) }],
  contaminantNodes: [{ tier: 'contested', position: point(target) }],
  extractionPoint: { position: point(exit) },
  enemySpawns: [{ watch: { group: 1 }, patrol: { waypoints: [{ col: 17, row: 14 }, { col: 24, row: 15 }] } }],
};
function roads(stop) {
  const calls = [];
  const plan = supplyRoads(grid, layout, undefined, () => Infinity, (walk, seats, start, costs, targets) => {
    calls.push([start, targets]);
    return expeditionRoutes(expeditionGraph(walk, seats), start, Infinity, costs, stop ? targets : undefined).parent;
  });
  const volumes = [{ minCol: 2, minRow: 3, maxCol: 4, maxRow: 4 }];
  const released = plan.afterRelease(volumes);
  assert.equal(released, plan.afterRelease(volumes));
  const opposite = plan.oppositeBank({ volumes, paintCells: [point(cell(15,14))] });
  assert(plan.ground.every((v, i) => v === plan.seats[i] || v > 1));
  assert.deepEqual(calls, [[supply, [from, target]], [exit, [target]], [supply, [from]], [supply, [from]], [supply, [from]]]);
  return [...plan.roads, released, opposite].map(({ length, at }) => {
    assert(length > 0);
    return { length, points: Array.from({ length: Math.ceil(length) + 1 }, (_, i) => at(i)) };
  });
}
assert.deepEqual(roads(true), roads(false));
console.log('Watch routes preserve exact predecessor chains and all six smoothed roads');
