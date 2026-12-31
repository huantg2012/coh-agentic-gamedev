// Verify the generation shortcut against the production swept body, including
// tangencies and supported endpoints with an unsupported middle.
import assert from 'node:assert/strict';
import { bodyDisplacementFraction as checked, bodyPathClear } from '@/systems/ai/physical-grid';
import type { WalkGrid } from '@/types/map-types';

let state = 0x1f327693;
const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
let tests = 0;
for (const tileSize of [0.5, 1, 5.5, 8, 16]) {
  const cols = 59,
    rows = 43;
  const tiles = Uint8Array.from({ length: cols * rows }, () => Number(rand() > 0.06));
  const walk: WalkGrid = {
    cols,
    rows,
    tileSize,
    version: 1,
    isWalkable: (x, y) => tiles[y * cols + x] === 1,
  };
  function compare(x: number, y: number, w: number, h: number, dx: number, dy: number) {
    const p = { x, y };
    const exact = checked(walk, p, w, h, dx, dy);
    const clear = bodyPathClear(walk, p, w, h, dx, dy);
    assert.equal(clear, exact === 1, [tileSize, x, y, w, h, dx, dy].join('/'));
    tests++;
  }
  for (let k = 0; k < 3200; k++) {
    const pos = (size: number) => {
      const v = rand() * (size + 2) - 1;
      return (k % 3 ? v : Math.round(v * 2) / 2) * tileSize;
    };
    const a = pos(cols),
      b = pos(rows),
      x = pos(cols),
      y = pos(rows);
    const w = [0, tileSize, 10, 13, 17, 22, 24][k % 7]!;
    const h = k % 5 ? w : rand() * 19;
    compare(a, b, w, h, x - a, y - b);
    compare(x, y, w, h, a - x, b - y);
  }
  tiles.fill(1);
  tiles[21 * cols + 28] = 0;
  const middle = 28.5 * tileSize;
  for (const d of [-1e-4, -1e-6, -1e-9, 0, 1e-9, 1e-6, 1e-4]) {
    for (const sign of [-1, 1])
      for (const half of [0, tileSize, 2.5 * tileSize]) {
        const x = middle + sign * (tileSize / 2 + half + d);
        const y = x - tileSize * 7;
        compare(x, 6 * tileSize, half, half, 0, 30 * tileSize);
        compare(6 * tileSize, y, half, half, 43 * tileSize, 0);
        compare(x - 16 * tileSize, y + 16 * tileSize, half, half, 32 * tileSize, -32 * tileSize);
      }
  }
  // Each diagonal intersects (or just grazes) the only obstacle. Cover
  // all four directions and both sides of the row clipping thresholds.
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      for (const spanX of [10 * tileSize - 1e-8, 10 * tileSize, 10 * tileSize + 1e-8, 34 * tileSize]) {
        for (const spanY of [4 * tileSize - 1e-8, 4 * tileSize, 4 * tileSize + 1e-8, 25 * tileSize]) {
          const cornerX = (sx > 0 ? 28 : 29) * tileSize;
          const cornerY = (sy > 0 ? 22 : 21) * tileSize;
          for (const shift of [-1e-4, -1e-6, 0, 1e-6, 1e-4]) {
            const x = cornerX - (sx * spanX) / 2,
              y = cornerY - sy * (spanY / 2 + shift);
            compare(x, y, 0, 0, sx * spanX, sy * spanY);
            compare(x + sx * spanX, y + sy * spanY, 0, 0, -sx * spanX, -sy * spanY);
          }
        }
      }
    }
  const center = { x: 12 * tileSize, y: 21.5 * tileSize };
  const known = checked(walk, center, 0, 0, 32 * tileSize, 0);
  assert(Math.abs(known - (16 * tileSize + 1e-6 - 0.0001) / (32 * tileSize)) < 1e-13);
  assert(!bodyPathClear(walk, center, 0, 0, 32 * tileSize, 0));
  assert(bodyPathClear(walk, { ...center, y: 21 * tileSize }, 0, 0, 32 * tileSize, 0));
  for (const invalid of [NaN, Infinity, -Infinity]) {
    compare(50, 50, 10, 10, invalid, 0);
    assert(!bodyPathClear(walk, center, 0, 0, 1, invalid));
    assert(!bodyPathClear(walk, center, invalid, 0, 1, 0));
  }
  compare(120, 120, 10, 10, 0, 0);
  compare(-100, 200, 10, -1, 100, 100);
}
console.log('Swept patrols, body widths and exact grid boundaries:', tests);
