// node --import tsx tools/native-spatial/check-boundary-distance.mjs
import assert from 'node:assert/strict';
import { nativeBoundarySquares } from '../../src/generation/world-study/native-boundary-distance.ts';
import {
  nativeBoundaryDistance, nativeCellPoint, nativePrimitive, nativePrimitiveDistance, nativePrimitiveTree,
  nativeVoidCellBoundary,
} from '../../src/generation/world-study/native-spatial-geometry.ts';

let fields = 0, centres = 0, other = 0;
function compare(edges, cols, rows, eligible = true) {
  const tree = nativePrimitiveTree(edges);
  const distance = nativeBoundaryDistance(edges, cols, rows);
  const squared = nativeBoundarySquares(edges, cols, rows);
  assert.equal(!!squared, eligible);
  for (let i = 0; i < cols * rows; i++) {
    const p = nativeCellPoint(i, cols);
    const original = nativePrimitiveDistance(tree, p.x, p.y);
    if (squared) assert.equal(Math.sqrt(squared[i]), original);
    assert.equal(distance(p), original);
    centres++;
  }
  // Include subdivision centres, arbitrary continuous coordinates and points
  // just off the lattice. None may be rounded to a cell or clipped to the map.
  for (const [x, y] of [[2, 6], [7.75, 0.25], [4, 4 + 1e-10], [4 - 1e-10, 4],
    [0, 0], [8, 0], [-4, 4], [4, -4], [cols * 8 + 4, 4], [4, rows * 8 + 4]]) {
    assert.equal(distance({ x, y }), nativePrimitiveDistance(tree, x, y));
    other++;
  }
  fields++;
}

function mask(cols, rows, occupied) {
  const cells = Array.from({ length: cols * rows }, (_, i) => i).filter(occupied);
  compare(nativeVoidCellBoundary(cells, cols, rows, -1), cols, rows, !!cells.length);
}
// All 3x3 masks include a closed hole, disconnected islands, corner contacts,
// edge ties, empty domains and cells touching all four sides of the frame.
for (let bits = 0; bits < 512; bits++) mask(3, 3, i => bits & (1 << i));
let state = 73;
function random(n) {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return Math.floor(state / 0x100000000 * n);
}
for (let i = 0; i < 120; i++) {
  const limit = 1 + random(99);
  mask(1 + random(32), 1 + random(32), () => random(100) < limit);
}
const edge = points => nativePrimitive(points, -1);
const corner = edge([0, 8, 0, 0]);
compare([corner], 384, 288);
compare([corner, edge([3072, 2304, 3064, 2304]), corner], 384, 288);
compare([corner], 1, 288);
compare([corner], 384, 1);
compare([corner], 385, 1, false);
compare([corner], 1, 289, false);
for (const points of [[0, 0, 16, 0], [8, 8, 0, 0], [1, 0, 9, 0], [0, -8, 0, 0],
  [8, 0, 16, 16, 8, 16], [16, 16, 24, 16], [0, 0, 0, 0]]) {
  compare([corner, edge(points)], 2, 2, false);
}
console.log({ fields, centres, other });
