/** Repeating 28 cm samples. The sculpt carries the wood species, bark scars,
 * leather dye and contact wear. Only the finish and its relief repeat here. */
import { bell, clamp, smooth } from '../arsenal/craft.mjs';
import { lerp, rand, tau } from '../sculpt.mjs';

const size = 256;
const grids = new Map();
const wrap = (i, n) => ((i % n) + n) % n;

// Wrap the lattice, not the displacement. This also keeps a bent fibre
// continuous when the grain coordinate crosses either end of the tile.
function noise(x, y, cols, rows, seed) {
  const u = ((x + seed * 29) * cols) / size;
  const v = ((y + seed * 37) * rows) / size;
  const i = Math.floor(u),
    j = Math.floor(v);
  const a = wrap(i, cols),
    b = (a + 1) % cols;
  const c = wrap(j, rows),
    d = (c + 1) % rows;
  const p = smooth(0, 1, u - i),
    q = smooth(0, 1, v - j);
  const key = (seed * size + rows) * size + cols;
  let grid = grids.get(key);
  if (!grid) {
    grid = new Float64Array(cols * rows);
    for (let t = 0; t < rows; t++)
      for (let s = 0; s < cols; s++) grid[t * cols + s] = rand(seed * size * size + s + t * size);
    grids.set(key, grid);
  }
  const top = lerp(grid[c * cols + a], grid[c * cols + b], p);
  const bottom = lerp(grid[d * cols + a], grid[d * cols + b], p);
  return 2 * lerp(top, bottom, q) - 1;
}

function finish(light, warmth, height, rough) {
  return [
    clamp(light + warmth, 0, 255),
    clamp(light, 0, 255),
    clamp(light - 1.5 * warmth, 0, 255),
    height,
    clamp(rough),
    0,
  ];
}

export function timberField(x, y, k, id) {
  const birch = !id.startsWith('cane_d');
  const sway = (birch ? 4 : 9) * noise(x, y, 4, 2, 1) + 2 * noise(x, y, 7, 5, 2);
  const burl = noise(x + sway, y, 11, 3, 3);
  const u = x + sway + (birch ? 3 : 7) * burl + 0.52 * noise(x, y, 13, 16, 4);
  const v = y + 0.75 * noise(x, y, 21, 7, 5);
  // Long, comparatively flat growth bands. The open vessels and short
  // checks wander along them, narrowing as the grain turns around a burl.
  const band = noise(u, v, 26, 3, 6);
  const late = smooth(0.08, 0.76, band + 0.32 * noise(u, v, 49, 4, 7));
  const wave = (9 * u) / size + 0.69 * noise(u, v, 6, 2, 34);
  const roll = Math.sin(tau * wave);
  const line = bell(roll / 0.31) * (0.77 + 0.26 * burl + 0.17 * band);
  const strand = noise(u, v, 106, 5, 8);
  const fibre = noise(u + 0.21 * strand, v, 187, 27, 9);
  const pore = smooth(0.57, 1.02, fibre + 0.29 * strand + 0.24 * late);
  const split = smooth(0.64, 0.94, noise(u, v, 132, 5, 10)) * smooth(-0.6, 0.51, strand + 0.3 * fibre);
  const dust = rand(k) - 0.5;
  const stain = noise(x, y, 9, 7, 11) + 0.53 * noise(u, v, 43, 23, 12);
  const oil = smooth(-0.67, 0.7, stain - 0.31 * late - 0.28 * pore);
  const grain = 0.62 * strand - 0.41 * fibre + 0.18 * dust;
  const trough = (0.31 * pore + 0.43 * split) * (1 - 0.42 * oil);
  const height = 0.15 * grain + 0.18 * band - 0.14 * line + 0.24 * burl - trough;
  const rough = 0.68 + 0.11 * line - 0.24 * oil + 0.43 * trough - 0.08 * grain;

  if (birch) {
    // Fine lenticels across the peeled bark. A pale curled edge borders
    // each opening. Leave the long horizontal cuts to the carved shaft.
    const across = y + 3.8 * noise(x, y, 5, 9, 13) + 0.6 * noise(x, y, 32, 18, 14);
    const fleck = (t) => {
      const breakage = 0.74 * noise(x, t, 18, 97, 15) + 0.36 * noise(x, t, 51, 114, 35);
      return smooth(0.53, 1.01, breakage + 0.21 * stain + 0.29 * dust);
    };
    const cut = fleck(across),
      curl = fleck(across - 1.4);
    const light = 235 + 14 * grain - 17 * late - 16 * stain - 63 * trough + 36 * curl - 84 * cut - 17 * line;
    return finish(
      light,
      3 + 13 * cut + 5 * stain + 4 * late,
      height * 0.72 + 0.23 * curl - 0.41 * cut,
      rough + 0.155 + 0.24 * cut - 0.11 * curl,
    );
  }
  // Broken capillaries cut through the long growth bands in exposed ebony.
  const vessel =
    smooth(0.37, 0.94, fibre + 0.36 * strand + 0.18 * stain) * smooth(-0.63, 0.72, noise(u, v, 107, 64, 51));
  const light = 233 + 25 * grain - 37 * late - 16 * stain - 113 * trough - 55 * line - 91 * vessel;
  return finish(light, 4 + 7 * late + 6 * stain, height - 0.22 * vessel, rough + 0.12 * vessel);
}

// The gap between the two nearest grain centres falls to zero at a
// crease. Use different spacings for compressed skin and surface pores.
function cells(cols, rows, seed) {
  const offsets = (start) => Float64Array.from({ length: cols * rows }, (_, i) => 0.84 * rand(start + i));
  return { cols, rows, dx: offsets(seed), dy: offsets(seed + size * size) };
}
const creases = cells(11, 23, 31);
const pores = cells(57, 78, 873);

function gap(x, y, pattern) {
  const { cols, rows } = pattern;
  const u = (x * cols) / size,
    v = (y * rows) / size;
  const a = Math.floor(u),
    b = Math.floor(v);
  let near = Infinity,
    next = Infinity;
  for (let i = a - 1; i <= a + 1; i++) {
    for (let j = b - 1; j <= b + 1; j++) {
      const index = wrap(i, cols) + cols * wrap(j, rows);
      const dx = i + 0.08 + pattern.dx[index] - u;
      const dy = j + 0.08 + pattern.dy[index] - v;
      const d = dx * dx + dy * dy;
      next = Math.min(next, Math.max(near, d));
      near = Math.min(near, d);
    }
  }
  return Math.sqrt(next) - Math.sqrt(near);
}

export function hideField(x, y, k, _id) {
  const u = x + 4 * noise(x, y, 7, 6, 16) + 1.32 * noise(x, y, 36, 25, 17);
  const v = y + 6 * noise(x, y, 6, 5, 18) + 1.21 * noise(x, y, 26, 17, 19);
  const stain = noise(u, v, 8, 7, 20);
  const rub = noise(u, v, 21, 16, 21) + 0.54 * noise(u, v, 49, 41, 22);
  const nap = noise(u, v, 122, 135, 23);
  const dust = rand(k + 313) - 0.5;
  const oil = smooth(-0.67, 0.69, stain + 0.73 * rub + 0.16 * nap);
  const fold = bell(gap(u, v, creases) / 0.098) * smooth(-0.35, 0.73, rub + 0.46 * nap);
  const pit = smooth(0.5, 1, nap + 0.36 * dust);
  const grain = smooth(0, 0.48, gap(u, v, pores)) - 0.5;
  // Oil darkens and flattens the broad high points. Creases stay dry.
  const press = 1 - 0.43 * oil;
  const height = 0.35 * rub - 0.54 * fold + (0.26 * grain - 0.2 * pit - 0.1 * nap + 0.08 * dust) * press;
  const light = 222 - 22 * stain - 16 * rub - 51 * fold + 15 * grain - 37 * pit - 9 * nap + 10 * dust;
  const rough = 0.78 - 0.32 * oil + 0.23 * fold - 0.07 * grain + 0.16 * pit;
  return finish(light, 4 + 5 * stain + 6 * rub, height, rough);
}
