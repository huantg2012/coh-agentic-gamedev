import { flueHeight } from '@/generation/world-study/rift-canopy';
import type { P, Room, SiteTool, V } from '../design';
import {
  black,
  bolt,
  brick,
  cast,
  glint,
  join,
  lathe,
  mortar,
  pennant,
  rust,
  scale,
  steel,
  turns,
  variation,
} from './ironwork';

const oak: P = ['wood', 0x50382d];
const sheets = [0x774334, 0x60433a, 0x8b4d39, 0x453a38, 0x514543, 0x635452, 0x8a503c, 0x724b40];

function beams(s: SiteTool, w: number, d: number, h: number, wall: number) {
  // Continuous underside closes the hood at the eaves. Keep the ceiling divided across the span
  // so two adjacent supports following a slope cannot pull a full-width quad through the joists.
  const n = Math.ceil(w / 4),
    m = Math.ceil(d / 4);
  const underside = (i: number, j: number): V => [((2 * i) / n - 1) * w, ((2 * j) / m - 1) * d, h + 2.63];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      s.quad(underside(i, j), underside(i + 1, j), underside(i + 1, j + 1), underside(i, j + 1), black);
    }
  const spans = Math.ceil((w - 2) / 5.42) * 2;
  for (let i = 0; i <= spans; i++) {
    const u = ((2 * i) / spans - 1) * (w - 1.77);
    const g = i % 2 === 0;
    const reach = d - 0.36 - variation(i, 1) * 0.71;
    const y = g ? 0.06 : 0.85;
    s.box([u, 0, h + 1.46 + y * 0.5], [g ? 2.84 : 1.55, reach * 2, 2.92 - y], oak, 0.16);
    if (!g) continue;
    for (const side of [-1, 1]) {
      s.box([u, side * (reach - 1.4), h + 1.55], [3.04, 1.24, 3.05], scale, 0.12);
      bolt(s, [u, side * reach, h + 1.41], side > 0 ? 'front' : 'back', 0.44, steel);
    }
  }
  for (const side of [-1, 1]) {
    for (const u of [wall - 3, wall - 21.32]) {
      s.box([side * u, 0, h + 1.56], [3.67, d * 2 - 4.62, 3.12], oak, 0.21);
    }
    for (const z of [d - 3, d - 13.71]) {
      s.box([0, side * z, h + 1.51], [w * 2 - 0.4, 3.62, 3.02], oak, 0.17);
    }
    s.box([0, side * (d - 3.81), h + 2.22], [w * 2 - 0.8, 1.26, 2.06], scale, 0.15);
    s.box([side * (w - 2.13), 0, h + 2.22], [1.26, d * 2 - 0.56, 2.06], scale, 0.15);
    for (let i = -1; i <= 1; i++) {
      if (side > 0) s.box([0, i * (d - 17) * 0.56, h + 1.48], [2 * wall - 4, 2.18, 2.77], oak, 0.16);
      s.box([side * (wall - 3), i * (d - 17) * 0.56, h + 1.59], [4.04, 3.17, 3.18], scale, 0.15);
    }
  }
  const window = wall * 2 - 48;
  // Hoist eyes hang over the low wall, well outside both through openings.
  s.box([0, d - 4.16, h + 0.76], [window + 5, 4.83, 1.52], oak, 0.19);
  s.box([0, d - 1.73, h + 0.87], [window + 4.7, 0.46, 1.31], scale, 0.11);
  for (const dir of [-1, 0, 1]) {
    const u = dir * window * 0.317,
      drop = dir === 0 ? 1.17 : 0;
    s.box([u, d - 4.01, h + 0.61], [2.17, 5.84, 2.81], scale, 0.13);
    bolt(s, [u, d - 1.11, h + 0.56], 'front', 0.54);
    s.tube(
      [
        [u, d - 3.61, h - 0.55],
        [u, d - 3.61, h - 1.88 - drop],
      ],
      0.43,
      steel,
      8,
    );
    s.ring([u, d - 3.61, h - 1.81 - drop], 'u', 0.77, 0.29, scale, 12, 6);
    s.ring([u, d - 3.61, h - 3.21 - drop], 'v', 1.19, 0.31, steel, 14, 6);
  }
}

// A straight ray from the axis meets the drawing rectangle at B. The neck at r=17
// and the eave at r=B are joined by h = 90.25 - 22.8 ((r-17)/(B-17))^0.78.
function slope(w: number, d: number, side: number, h: number) {
  const length = side % 2 === 0 ? w * 2 : d * 2;
  const point = (u: number, t: number, y: number): V => {
    const a = side === 0 || side === 1 ? 1 : -1;
    const x = side % 2 === 0 ? (2 * u - 1) * w * a : w * a;
    const v = side % 2 === 0 ? d * a : (1 - 2 * u) * d * a;
    const k = t + ((1 - t) * 17) / Math.hypot(x, v);
    return [x * k, v * k, flueHeight(t, h) + y];
  };
  return { length, point };
}

function skirt(s: SiteTool, w: number, d: number, h: number) {
  for (let side = 0; side < 4; side++) {
    const { length, point } = slope(w, d, side, h);
    const spans = Math.ceil(length / 6);
    const skin = (i: number, j: number) => point(i / spans, j / 10, -0.69);
    for (let i = 0; i < spans; i++) {
      for (let j = 0; j < 10; j++) {
        s.quad(skin(i, j), skin(i + 1, j), skin(i + 1, j + 1), skin(i, j + 1), scale);
      }
      const a = skin(i, 10),
        b = skin(i + 1, 10);
      s.quad(a, b, [b[0], b[1], h + 2.63], [a[0], a[1], h + 2.63], black);
      s.tri([0, 0, h + 25.56], skin(i, 0), skin(i + 1, 0), black);
    }
    for (let row = 0; row < 3; row++) {
      const count = Math.max(4, Math.round(length / (12.1 + 5.3 * row)));
      const code = 27 * side + row * 83;
      const seam = (i: number) =>
        i === 0 || i === count
          ? i / count
          : (i + 0.31 * (variation(i, code) - 0.5) + (row === 1 ? 0.29 : -0.12)) / count;
      const lo = row === 0 ? 0.594 : row === 1 ? 0.261 : 0;
      const hi = row === 0 ? 1 : row === 1 ? 0.696 : 0.363;
      for (let i = 0; i < count; i++) {
        const style = i + code * 19;
        const start = Math.max(0, seam(i) - 0.033 / count);
        const end = Math.min(1, seam(i + 1) + 0.039 / count);
        const steelSheet: P = ['iron', sheets[Math.floor(variation(style, 1) * sheets.length)]!];
        const lap = 0.14 + row * 0.91 + 0.28 * variation(style, 2);
        const cut = row === 0 ? 0.044 * variation(style, 3) - 0.033 : 0.051 * (variation(style, 3) - 0.57);
        const corner = (x: number) => hi - cut - 0.037 * (x - 0.5) * (variation(style, 4) - 0.5);
        const plate = (x: number, j: number, q: number) => {
          const u = start + x * (end - start);
          const crack = j === 3 && style % 3 !== 0 && x === 0.52 ? 0.064 : 0;
          const split = (j === 3 ? (row === 0 ? 0.031 : 0.052) : 0.004) * variation(style, x * 47) + crack;
          const t = lo + ((Math.min(1, corner(x) - split) - lo) * j) / 3;
          const lip = x < 0.13 ? 0.49 * (1 - x / 0.13) : 0;
          const warp = (0.15 + (0.69 * j) / 3) * (variation(style, 30 * x + 0.1) - 0.41);
          const curl = (j / 3) ** 3 * (0.51 + variation(style, 9) * 0.59);
          return point(u, t, lap + lip + warp + curl + q);
        };
        let prev: V[] | undefined;
        for (const x of [0, 0.071, 0.212, 0.36, 0.456, 0.52, 0.58, 0.734, 0.88, 1]) {
          const next = [
            plate(x, 0, 0),
            plate(x, 1, 0),
            plate(x, 2, 0),
            plate(x, 3, 0),
            plate(x, 3, -0.86),
            plate(x, 2, -0.52),
            plate(x, 1, -0.47),
            plate(x, 0, -0.38),
          ];
          if (prev) join(s, prev, next, steelSheet);
          else
            for (let j = 0; j < 3; j++) {
              s.quad(next[j]!, next[j + 1]!, next[6 - j]!, next[7 - j]!, rust);
            }
          prev = next;
        }
        for (let j = 0; j < 3; j++) {
          s.quad(prev![j]!, prev![j + 1]!, prev![6 - j]!, prev![7 - j]!, rust);
        }
        for (const x of [0.071, 0.88]) {
          const a = plate(x, 3, 0),
            b = plate(x, 2, 0);
          const pos: V = [a[0] * 0.69 + b[0] * 0.31, a[1] * 0.69 + b[1] * 0.31, a[2] * 0.69 + b[2] * 0.31];
          s.tube(
            [
              [pos[0], pos[1], pos[2] - 0.3],
              [pos[0], pos[1], pos[2] + 0.32],
            ],
            [0.52, 0.41],
            steel,
            6,
          );
        }
      }
    }
  }
}

function furnace(s: SiteTool, base: number) {
  const centre: V = [0, 0, base];
  // The opaque outer shell can be seen through the joints of the staggered courses.
  const edge = (h: number) => 15.07 + (h < 30 ? 0.59 * (30 - h) : 0.289 * (h - 30));
  const polar = (a: number, r: number, h: number): V => [r * Math.cos(a), r * Math.sin(a), base + h];
  lathe(
    s,
    centre,
    'top',
    [
      [16.78, 25.21],
      [14.99, 30],
      [18.86, 44.42],
      [14.37, 44.42],
      [11.09, 30],
      [12.05, 25.21],
    ],
    mortar,
    48,
  );
  for (let row = 0; row < 6; row++) {
    const y = 25.56 + row * 3.37;
    const n = 22 + (row > 3 ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * (row % 2)) * turns) / n;
      const p = brick(i + 14, row - 1, 0.44 + 0.34 * Math.sin(3 * a + 0.59 * row));
      const wall = (ang: number) => {
        const low = edge(y) + 0.16 + 0.19 * variation(i, row);
        const high = edge(y + 3.31) + 0.17 + 0.17 * variation(i + 12, row);
        const inner = (h: number) => 10.54 + Math.max(0, h - 30) * 0.202;
        return [
          polar(ang, low, y),
          polar(ang, high, y + 3.14),
          polar(ang, high - 0.19, y + 3.32),
          polar(ang, inner(y + 3.31) + 0.15, y + 3.32),
          polar(ang, inner(y + 3.31), y + 3.13),
          polar(ang, inner(y), y),
        ];
      };
      cast(s, [wall(a + 0.0037), wall(a + turns / n - 0.0037)], p);
    }
  }
  const bands = [
    [28.61, 17.52, 2.43],
    [44.45, 20.99, 2.81],
  ] as const;
  for (const [z, r, d] of bands) {
    const lo = z - d / 2,
      hi = z + d / 2;
    lathe(
      s,
      centre,
      'top',
      [
        [r - 2.07, lo],
        [r - 0.21, lo],
        [r, lo + 0.25],
        [r, hi - 0.18],
        [r - 0.18, hi],
        [r - 1.86, hi],
        [r - 2.07, hi - 0.23],
      ],
      scale,
      48,
    );
    for (let i = 0; i < 24; i++) {
      const a = (i * turns) / 24;
      if (i % 6 !== 0) {
        s.tube(
          [polar(a, r - 0.12, z), polar(a, r + 0.24, z), polar(a, r + 0.38, z)],
          [0.44, 0.43, 0.23],
          steel,
          6,
        );
        continue;
      }
      const h = z > 40 ? 43.51 : z;
      const tangential = i % 12 === 0;
      s.box(polar(a, r + 0.02, h), tangential ? [1.37, 2.71, 4.98] : [2.71, 1.37, 4.98], scale, 0.16);
      for (const y of [h - 1.2, h + 1.2]) {
        s.tube([polar(a, r + 0.51, y), polar(a, r + 1.13, y)], [0.52, 0.43], steel, 6);
      }
    }
  }
  // Deep well, scorched by the draught. A recessed lid closes it above the weatherproof ceiling.
  s.tube(
    [
      [0, 0, base + 25.36],
      [0, 0, base + 25.87],
    ],
    11.23,
    black,
    36,
  );
}

function vane(s: SiteTool, w: number, d: number, base: number) {
  const u = w - 17.86,
    v = d - 4.4;
  const at = (h: number): V => [u + 0.059 * h, v - 0.013 * h, base + h];
  s.box([u + 0.11, v, base + 3.49], [3.87, 5.44, 6.96], scale, 0.24);
  s.box([u + 0.11, v, base + 7.06], [4.48, 6.39, 0.76], steel, 0.16);
  for (const x of [-1.22, 1.22])
    for (const z of [-1.94, 1.94]) {
      bolt(s, [u + x, v + z, base + 7.45], 'top', 0.46);
    }
  s.tube([at(5.73), at(24.87), at(40.88)], [1.12, 0.82, 0.51], scale, 10);
  for (const h of [9.1, 23.93, 26.06, 29.12, 38.91, 40.08]) {
    s.tube([at(h - 0.48), at(h), at(h + 0.5)], [0.96, 1.21, 0.98], h === 23.93 ? glint : rust, 10);
  }
  s.tube([at(40.42), at(41.62), at(44.93)], [0.46, 1.33, 0.02], steel, 8);
  pennant(s, at(34.12), 15.47, 8.84, 8.57, -6.19);
}

export function hood(s: SiteTool, r: Room) {
  const w = r.roofLength / 2,
    d = r.depth / 2;
  beams(s, w, d, r.height, r.length / 2);
  skirt(s, w, d, r.height);
  furnace(s, r.height);
  vane(s, w, d, r.height);
}
