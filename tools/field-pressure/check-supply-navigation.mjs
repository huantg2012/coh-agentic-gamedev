// node --import tsx tools/field-pressure/check-supply-navigation.mjs
import assert from 'node:assert/strict';
import { AutomaticSupplyNavigation, expeditionGraph } from '../../src/generation/world-study/automatic-supply-navigation.ts';
import { createAutomaticSupplyPolicy } from '../../src/generation/world-study/automatic-supply-policy.ts';
import { bodyDisplacementFraction, bodyHasSupport } from '../../src/systems/ai/physical-grid.ts';
import { TileGrid } from '../../src/systems/tile-grid.ts';
import { TileType } from '../../src/types/game-types.ts';

const policy = createAutomaticSupplyPolicy('severe');
const directions = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const cols = 5, rows = 5;
const fixture = tileSize => new TileGrid({ cols, rows, tileSize,
  tiles: Array.from({ length: rows }, () => Array(cols).fill(TileType.FLOOR)) });

// Sweep every directed edge. Use an ordered set per distance bucket so a
// cheaper path in the same bucket retains the original insertion order.
function reference(grid, cells, queries) {
  const edges = new Map(), unit = grid.tileSize;
  for (const cell of cells) {
    const x = cell % cols, y = Math.floor(cell / cols), point = grid.tileToWorld(x, y, {});
    assert(bodyHasSupport(grid, point, 10, 10));
    const neighbours = [];
    for (const [dx, dy] of directions) {
      const next = (y + dy) * cols + x + dx;
      if (x + dx < 0 || x + dx >= cols || y + dy < 0 || y + dy >= rows || !cells.has(next)) continue;
      if (bodyDisplacementFraction(grid, point, 10, 10, dx * unit, dy * unit) === 1)
        neighbours.push([next, Math.hypot(dx, dy) * unit]);
    }
    edges.set(cell, neighbours);
  }

  const distance = new Float64Array(cols * rows).fill(Infinity);
  const beforeEdge = [], completed = [], bucket = cost => Math.floor(cost / (.75 * unit));
  for (const [index, sources] of queries.entries()) {
    const queues = [];
    const offer = (cell, cost) => {
      if (cost >= distance[cell]) return;
      distance[cell] = cost;
      (queues[bucket(cost)] ??= new Set()).add(cell);
    };
    for (const source of sources) offer(source, 0);
    for (let at = 0; at < queues.length; at++) {
      for (const cell of queues[at] ?? []) {
        if (bucket(distance[cell]) !== at) continue;
        for (const [next, cost] of edges.get(cell)) {
          beforeEdge.push({ index, distance: distance.slice() });
          offer(next, distance[cell] + cost);
        }
      }
    }
    completed.push({ visits: beforeEdge.length, distance: distance.slice() });
  }
  return { beforeEdge, completed };
}

let cases = 0, interruptions = 0;
function check(grid, cells, queries) {
  const graph = expeditionGraph(grid), graphEdgeChecks = cells.size * 8;
  const origin = new Float64Array(cols * rows).fill(Infinity);
  for (const cell of cells) origin[cell] = 0;
  const { beforeEdge, completed } = reference(grid, cells, queries);
  // Reuse one distance field across all source additions. An over-budget
  // visit counts, but it cannot change the neighbour's tentative distance.
  for (let budget = 0; budget <= beforeEdge.length; budget++) {
    const limit = { ...policy, maxWorkEdges: graphEdgeChecks + budget };
    const nav = new AutomaticSupplyNavigation(grid, origin, limit, graph), distance = nav.emptyDistances();
    const stop = beforeEdge[budget];
    cases++;
    for (const [index, sources] of queries.entries()) {
      const work = { graphEdgeChecks, routeQueries: index + 1,
        routeEdgeVisits: stop?.index === index ? budget + 1 : completed[index].visits };
      if (stop?.index === index) {
        assert.throws(() => nav.addSources(distance, sources), {
          message: 'Automatic supply rejected: navigation-work-budget',
          diagnostics: { automaticSupply: { stage: 'navigation', reason: 'navigation-work-budget', work } },
        });
        assert.deepEqual(nav.work, work);
        assert.deepEqual(distance, stop.distance);
        interruptions++;
        break;
      }
      nav.addSources(distance, sources);
      assert.deepEqual(nav.work, work);
      assert.deepEqual(distance, completed[index].distance);
    }
  }
  return completed[0].distance;
}

for (const unit of [8, 12, 24]) {
  const grid = fixture(unit);
  for (let mask = 0; mask < 256; mask++) {
    const cells = new Set([12]);
    for (const [bit, cell] of [6, 7, 8, 11, 13, 16, 17, 18].entries()) if (mask & (1 << bit)) cells.add(cell);
    const queries = [[12, 12], [6, 8, 16], [12, 18], [6], [11, 12, 13]];
    check(grid, cells, queries.map(sources => sources.filter(cell => cells.has(cell))));
  }
}
// A reduced seat list alone does not block an open diagonal. A real wall
// can clip the moving body even when both endpoints still fit.
const corner = fixture(8);
assert.equal(check(corner, new Set([6, 12]), [[6]])[12], Math.SQRT2 * 8);
corner.setTile(0, 3, TileType.WALL);
assert.equal(check(corner, new Set([6, 12]), [[6]])[12], Infinity);
assert.equal(check(corner, new Set([6, 7, 12]), [[6], [12]])[12], 16);
// At 24px the body fits in an edge tile. East must not wrap to the next row.
const edge = check(fixture(24), new Set(Array.from({ length: 25 }, (_, i) => i)), [[4], [0, 24]]);
assert(edge[5] > 4 * 24, 'Reaching the next row must include the full horizontal crossing');
console.log('PASS supply navigation', { cases, interruptions });
