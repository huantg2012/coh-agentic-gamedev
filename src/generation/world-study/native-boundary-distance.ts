import type { NativeSpatialPrimitive } from './native-spatial-geometry';

/** Squared Euclidean distance from each 8px cell centre to the nearest VOID
 * edge. The closest point on an 8px grid edge is an endpoint or its midpoint.
 * In 4px units all three are integral, as are every query and squared distance.
 * Other footprints and larger custom grids stay on the general geometry path. */
export function nativeBoundarySquares(edges: readonly NativeSpatialPrimitive[], cols: number, rows: number) {
  // The admitted 3072 x 2304 frame needs < 0.9 MiB including scratch space.
  if (!edges.length || !Number.isInteger(cols) || !Number.isInteger(rows) ||
      cols < 1 || rows < 1 || cols > 384 || rows > 288) return;
  const height = 2 * rows + 1, empty = 0xffff;
  const horizontal = new Uint16Array(height * cols).fill(empty);
  function seed(x: number, y: number) {
    const i = y * cols + (x >> 1);
    if (x & 1) horizontal[i] = 0;
    else {
      // A vertical grid line is one half-cell from both adjacent centres.
      if (x > 0 && horizontal[i - 1]! > 1) horizontal[i - 1] = 1;
      if (x < 2 * cols && horizontal[i]! > 1) horizontal[i] = 1;
    }
  }
  for (const { points: p } of edges) {
    if (p.length !== 4) return;
    const x = p[0]! / 8, y = p[1]! / 8, u = p[2]! / 8, v = p[3]! / 8;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(u) || !Number.isInteger(v) ||
        Math.min(x, u) < 0 || Math.max(x, u) > cols || Math.min(y, v) < 0 || Math.max(y, v) > rows ||
        Math.abs(x - u) + Math.abs(y - v) !== 1) return;
    seed(2 * x, 2 * y);
    seed(x + u, y + v);
    seed(2 * u, 2 * v);
  }
  for (let start = 0; start < horizontal.length; start += cols) {
    const end = start + cols;
    for (let i = start + 1; i < end; i++) horizontal[i] = Math.min(horizontal[i]!, horizontal[i - 1]! + 2);
    for (let i = end - 2; i >= start; i--) horizontal[i] = Math.min(horizontal[i]!, horizontal[i + 1]! + 2);
  }

  // Each occupied row y contributes dx² + (q-y)² at query height q. Keep
  // the lower envelope in row order. The first integer q where a new row
  // wins is the ceiling of their crossing. The numerator is integral below
  // 1e6 and denominator <= 1152, so rounding cannot cross an integer.
  const source = new Uint16Array(height), bias = new Int32Array(height), first = new Int32Array(height);
  const squared = new Uint32Array(cols * rows);
  for (let col = 0; col < cols; col++) {
    let last = -1;
    for (let y = 0; y < height; y++) {
      const dx = horizontal[y * cols + col]!;
      if (dx === empty) continue;
      const b = dx * dx + y * y;
      let crossing = 0;
      while (last >= 0) {
        crossing = Math.ceil((b - bias[last]!) / (2 * (y - source[last]!)));
        if (crossing > first[last]!) break;
        last--;
      }
      last++;
      first[last] = last ? crossing : 0;
      source[last] = y;
      bias[last] = b;
    }
    let nearest = 0;
    for (let row = 0; row < rows; row++) {
      const q = 2 * row + 1;
      while (nearest < last && first[nearest + 1]! <= q) nearest++;
      squared[row * cols + col] = 16 * (bias[nearest]! + q * (q - 2 * source[nearest]!));
    }
  }
  return squared;
}
