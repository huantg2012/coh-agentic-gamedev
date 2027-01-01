import type { SiteTool, P, V } from '@/systems/crystal/sites/design';
import {
  add,
  dir,
  mix,
  noise,
  rosette,
  moss,
  rootFelt,
  vine,
  vein,
  wet,
  bone,
  spline,
} from '@/systems/crystal/sites/grove/fibres';
import { bronze, patina, iron, worn, black } from '@/systems/crystal/sites/grove/waterworks';
import { rootCanal, spillway } from '@/generation/world-study/rift-habitats';

const rubble: P[] = [
  ['stone', 0x6e6557],
  ['stone', 0x685f4e],
  ['slate', 0x52554d],
  ['slate', 0x48494a],
  ['stone', 0x858178],
  ['slate', 0x6d6d61],
];
const bevel: P = ['slate', 0x797667],
  silt: P = ['stone', 0x423e35];
const toe: P = ['slate', 0x363933],
  mud: P = ['stone', 0x514b3a];
const shade = (seed: number, p = rubble) => p[Math.floor(noise(seed) * p.length)]!;

/** A distorted thin flake. Splayed, nicked corners and a line of exposed
 * cleavage keep the water's edge from reading as a stack of chamfered boxes. */
export function flake(s: SiteTool, p: V, q: V, r: V, t: V, seed: number, paint: P, thick = 0.78) {
  const h = 0.15 + 0.13 * noise(seed + 1),
    e = 0.04 + 0.14 * noise(seed + 4);
  const edge = [p, mix(q, p, e), mix(q, r, h), mix(r, q, 0.12), r, mix(t, r, 0.1), mix(t, p, h)];
  const mid = mix(mix(p, q, 0.54), mix(t, r, 0.61), 0.47);
  const centre = add(mid, [0, 0, 0.14 + 0.24 * noise(seed)]);
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i]!,
      b = edge[(i + 1) % edge.length]!;
    s.tri(centre, a, b, paint);
    s.quad(a, add(a, [0, 0, -thick]), add(b, [0, 0, -thick]), b, i === 1 || i === 4 ? bevel : toe);
  }
  if (noise(seed * 5) < 0.33) {
    const m = mix(p, q, 0.25 + 0.42 * noise(seed * 4));
    const end = mix(m, centre, 0.54);
    s.tri(add(m, [0, 0, 0.05]), add(mix(m, q, 0.04), [0, 0, 0.05]), add(end, [0, 0, 0.07]), toe);
  }
}

/** The submerged old shutterings are still just visible along the high
 * side of each bank. Project the block courses onto the bend, not a box. */
function face(s: SiteTool, a: V, b: V, seed: number, high = 1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 0.1) return;
  const along = dir([b[0] - a[0], b[1] - a[1], 0]),
    out: V = [along[1], -along[0], 0];
  const point = (t: number, d: number, z: number): V => [
    a[0] + along[0] * t + d * out[0],
    a[1] + along[1] * t + d * out[1],
    z,
  ];
  const height = (t: number) => a[2] + (b[2] - a[2]) * (t / l);
  // A continuous inner leaf seals the dark joint behind the ashlar.
  s.quad(point(0, 0, -0.4), point(l, 0, -0.4), b, a, silt);
  for (let j = 0; j < Math.max(a[2], b[2]); j += 6) {
    let x = 0;
    for (let i = 0; x < l - 0.05; i++) {
      const key = seed + i * 27.13 + j * 5.46;
      let end = Math.min(l, x + (i === 0 && j % 12 ? 4 : 8) + noise(key + 8) * 9);
      if (l - end < 4.5) end = l;
      const h = Math.min(height((x + end) / 2), j + 6);
      if (h > j + 1) {
        const ink = j < 1 ? toe : shade(key);
        const d = j < 1 ? 0.8 : -0.34 + noise(key) * 1.18,
          z = (j + h) / 2;
        s.beam(
          point(x + 0.085, d - 1 + 0.27 * noise(key * 3), z + (noise(key) - 0.5) * 0.41),
          point(end - 0.11, d - 0.88, z - (noise(key) - 0.5) * 0.39),
          3.45,
          h - j - 0.16,
          ink,
          0.2 + noise(key + 1) * 0.59,
        );
        if (noise(key * 8) > 0.56) {
          const lip = point(x + 0.16 * (end - x), d + 0.98, h - 0.59);
          const tear = point(x + 0.51 * (end - x), d + 0.95, h - 2.7 * noise(key));
          const folded = point(end - 0.32, d + 0.82, h - 1.44);
          s.tri(lip, tear, folded, toe);
          s.tri(lip, point(x + 0.19 * (end - x), d + 1.07, h - 0.76), tear, bevel);
          if (noise(key + 2) < 0.24) rosette(s, tear, 1.54, key, -1, 3.68);
        }
        if (high && j < 12 && noise(key + 1) < 0.59) {
          const p = point(0.58 * x + 0.42 * end, d + 0.95, j + 1.3);
          s.tri(p, add(p, out, 0.2), point(end - 0.51, d + 1, j + 1.7), mud);
          if (noise(key) > 0.87) rosette(s, p, 1.3, key);
        }
      }
      x = end;
    }
  }
}
/** Wound counter-clockwise in (U,V). */
function islet(s: SiteTool, line: V[], centre: V, seed: number) {
  for (let j = 0; j < line.length; j++) {
    const a = line[j]!,
      b = line[(j + 1) % line.length]!;
    face(s, a, b, seed + j * 12.1);
    s.tri(a, b, centre, shade(seed + j * 88));
    s.tri([b[0], b[1], -0.3], [a[0], a[1], -0.3], [centre[0], centre[1], -0.3], toe);
  }
}

export function splitter(s: SiteTool) {
  const bank: V[] = [
    [-112, -88, 42],
    [-74, -88, 49],
    [-33, -88, 51],
    [-32, -81, 50],
    [14, -81, 49],
    [16, -88, 48],
    [20, -88, 48],
    [24, -60, 48],
    [24, -32, 45],
    [12, -3, 43],
    [6, 12, 49],
    [3, 17, 49],
    [-2, 17, 49],
    [-2, 11, 49],
    [-11, 11, 48],
  ];
  for (let u = -16; u >= -112; u -= 8) bank.push([u, rootCanal(u) - 36, u < -84 ? 46 : 49]);
  islet(s, bank, [-17, -43, 55], 539);
  // Separate shield on the prow carries the measuring staff and pipe.
  s.box([2.79, 14.8, 24.3], [9.35, 5.7, 49.3], rubble[4]!, 1.14);
  for (let i = 0; i < 5; i++) {
    const u = -12 - i * 3.9;
    const f = rootCanal(u) - 36;
    s.box([u, f - 0.28, 21.9 - i * 1.35], [4.8, 5.2, 43.8 - i * 2.7], shade(400 + i), 0.73);
  }
  // Filter inlets come through the quay at their old low-water datum.
  for (let j = 0; j < 3; j++) {
    const v = -73 + j * 16;
    const mount = 23.4;
    s.box([mount, v, 9.7], [3.8, 11.3, 11.9], rubble[5]!, 0.51);
    s.tube(
      [
        [25.1, v, 9.7],
        [25.65, v, 9.7],
      ],
      4.41,
      black,
      16,
    );
    s.ring([25.51, v, 9.7], 'u', 4.48, 0.5, bronze, 18, 6);
    for (let k = -2; k <= 2; k++) {
      const half = Math.sqrt(17 - (k * 1.45) ** 2);
      s.tube(
        [
          [25.8, v + 1.45 * k, 9.7 - half],
          [25.8, v + 1.45 * k, 9.7 + half],
        ],
        0.23,
        j === 1 ? patina : iron,
        5,
      );
    }
  }
}

/** Swept retaining banks on either side of the fork. */
function berm(s: SiteTool, inner: V[], outer: V[], seed: number) {
  for (let i = 0; i < inner.length - 1; i++) {
    const a = inner[i]!,
      b = inner[i + 1]!,
      c = outer[i + 1]!,
      d = outer[i]!;
    const k = seed + i * 10.67;
    face(s, a, b, k);
    face(s, c, d, k + 56);
    if (!i) face(s, d, a, k - 8);
    if (i === inner.length - 2) face(s, b, c, k + 8);
    s.quad(a, b, c, d, mud);
    const h = mix(a, d, 0.37),
      t = mix(b, c, 0.37);
    flake(
      s,
      add(a, [0, 0, 0.37]),
      add(b, [0, 0, 0.38]),
      add(t, [0, 0, 0.48]),
      add(h, [0, 0, 0.56]),
      k,
      shade(k, rubble),
    );
    flake(s, h, t, c, d, k + 11, shade(k + 9));
    if (i % 3 === 1) {
      const p = mix(t, c, 0.26);
      s.oval(p, [2.9, 3.6, 1.8], rootFelt, 9, 4);
      rosette(s, add(p, [0.5, 1, 1.3]), 1.67, k);
    }
  }
}
export function banks(s: SiteTool) {
  const left: V[] = [],
    back: V[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = -112 + i * 8,
      v = rootCanal(u);
    const h = (u <= -72 ? 46 : u <= -56 ? 35 : 17.5) + noise(43 + i) * 1.12;
    left.push([u, v + 36, h]);
    back.push([u, Math.min(87.6, v + 63), h - 4 + noise(i) * 4]);
  }
  berm(s, left, back, 43.88);
  const right: V[] = [],
    edge: V[] = [];
  for (let i = 0; i <= 22; i++) {
    const v = 88 - i * 8,
      x = spillway(v);
    const z = 12.9 + noise(i * 0.7 + 5) * 4.3;
    right.push([x, v, z]);
    edge.push([Math.min(x + 25, 111), v, 16.2 + noise(i * 77) * 2.42]);
    if (i % 3) {
      const p: V = [x + 3.7, v - 2, z - 1];
      s.beam(p, [x + 13.3, v - 7, z + 2.7], 3.5, 2.4, shade(22.3 + i), 0.57);
      const colour: P = i % 2 ? moss : rootFelt;
      for (let j = 0; j < 4; j++)
        s.tube(
          [p, add(p, [0.2 * j, 1, 2.3]), add(p, [1.3 * j, -1.1, 3 + noise(i + j) * 3])],
          [0.32, 0.28, 0.03],
          colour,
          4,
        );
    }
  }
  berm(s, right, edge, 89.25);
  // Anchored older roots bulge through the outer face of the stonework.
  for (let j = 0; j < 5; j++) {
    const k = 29.63 * j + 7.16;
    const w = (t: number) => -111 + t * 74;
    const path: V[] = [];
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        u = w(t),
        h = (42 - j * 6.8) * (1 - 0.67 * t * t);
      path.push([
        u,
        rootCanal(u) + 62.4 + 2.3 * Math.sin(t * 9 + j) - Math.max(0, u + 50) * 0.38,
        Math.max(2, h + 3.87 * Math.sin(6 * t + 1.58 * j) + noise(k + i) * 2.92),
      ]);
    }
    vine(s, path, 3.94 - j * 0.35, 0.41 + noise(k), 0.63, k, 3, j % 2 ? vein : wet, 3);
    rosette(s, add(path[3]!, [0, 2.5, 0]), 2.19, k, 1, 7.83);
  }
  for (let i = 0; i < 9; i++) {
    const v = -74 + i * 17.49,
      k = 19.22 * i + 21.82;
    const x = spillway(v) + 21;
    const p: V = [x, v, 15.31];
    const b = add(p, [2, -5, 4 * noise(k)]);
    const c = add(p, [-5, -11, 1.6]);
    vine(s, [p, b, c, add(c, [-6, -1, -4])], 2.63, 0.38, 0.48, k, 2, wet);
    rosette(s, b, 2.2, k, 1, 3.48);
  }
  // Broken ties pin the battered cheek to its foundation.
  for (let j = 0; j < 8; j++) {
    const v = -76 + 21 * j;
    const x = spillway(v);
    const p: V = [x + 1, v, 11.1];
    s.ring(p, 'u', 1.04, 0.215, j % 2 ? iron : worn, 12, 4);
    s.tube([add(p, [-0.45, 0, 0]), add(p, [2, 0, 0])], 0.64, patina, 7);
  }
}

const wetStones: P[] = [
  ['slate', 0x3b494b],
  ['slate', 0x465051],
  ['slate', 0x4b5355],
  ['slate', 0x4c575a],
  ['slate', 0x434b4b],
];
export function course(s: SiteTool) {
  // Flush, compacted channel bed under the thin stones. Do not leave
  // the triangular seam at the fork dependent on a showroom backdrop.
  const dregs: P = ['slate', 0x2e3533];
  for (let j = 0; j < 15; j++) {
    const u = -112 + 8 * j;
    const a = (x: number, v: number): V => [x, Math.min(87.86, rootCanal(x) + v), 0.085];
    s.quad(a(u, -38), a(u + 8, -38), a(u + 8, 38), a(u, 38), dregs);
  }
  for (let j = 0; j < 22; j++) {
    const v = -88 + 8 * j;
    const a = (x: number, y: number): V => [x, y, 0.091];
    const from = (y: number) => (y < 0 ? 20 : Math.max(-32, 20 - y));
    s.quad(a(from(v), v), a(spillway(v) + 2, v), a(spillway(v + 8) + 2, v + 8), a(from(v + 8), v + 8), dregs);
  }
  s.quad([-33, -12, 0.074], [23, -12, 0.074], [23, 80, 0.074], [-33, 80, 0.074], dregs);
  // Pavers are laid on the same grade as the terrain. Split stones at the
  // junction converge on the divider instead of following a building grid.
  const route = (point: (t: number, w: number) => V, count: number, span: number, k: number) => {
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 7; j++) {
        const seed = 9.7 * i + j * 6.5 + k;
        const a = span * (j / 7 - 0.5),
          b = span * ((j + 1) / 7 - 0.5);
        const h = 0.24 + noise(seed) * 0.19;
        const z = (t: number, w: number) => add(point((i + t) / count, w), [0, 0, h]);
        flake(
          s,
          z(0.01, a + 0.13),
          z(0.99, a + 0.13),
          z(0.99, b - 0.13),
          z(0.01, b - 0.13),
          seed,
          shade(seed, wetStones),
        );
      }
      for (const j of [-1, 1]) {
        const a = point(i / count, j * (span * 0.48)),
          b = point((i + 1) / count, j * (span * 0.48));
        s.beam(add(a, [0, 0, 0.46]), add(b, [0, 0, 0.46]), 1.37, 0.72, bevel, 0.13);
      }
    }
  };
  route(
    (t, w) => {
      const u = -112 + 110 * t;
      return [u, Math.min(87.72, rootCanal(u) + w), 0];
    },
    13,
    65,
    74,
  );
  route(
    (t, w) => {
      const v = -88 + 154 * t;
      return [spillway(v) - 32 + w, v, 0.03];
    },
    18,
    56,
    80,
  );
  // The two stone gutters divide at the same point as the water. Shoes
  // have worn the brass gauge marks down to a thin line on the dark bed.
  const lines: V[][] = [
    [
      [-17, 87, 0.61],
      [-15, 61, 0.72],
      [-28, 40, 0.62],
      [-61, 12, 0.71],
      [-93, -6, 0.62],
      [-111, -14, 0.61],
    ],
    [
      [21, 87, 0.63],
      [22, 63, 0.72],
      [41, 42, 0.66],
      [62, -2, 0.71],
      [68, -37, 0.63],
      [68, -87, 0.64],
    ],
  ];
  for (const line of lines) {
    const curve = spline(line, 6);
    s.tube(curve, 0.45, toe, 6);
    s.tube(
      curve.map((p) => add(p, [0, 0, 0.31])),
      0.13,
      worn,
      5,
    );
  }
  for (let j = 0; j < 8; j++) {
    const k = 411 + 8.9 * j;
    const p: V = [-5 + 6 * noise(k), 18 + j * 0.9, 0.63];
    const xf = 7 + noise(k + 5) * 6;
    s.tube([p, add(p, [xf, 0.31, 0.03]), add(p, [xf + 1.6, -0.76, 0.02])], 0.23, j % 2 ? bone : toe, 4);
  }
  // Old apron and two narrow bronze gratings embedded flush at the fork.
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 8; i++) {
      const u = -31.6 + i * 8,
        v = 63 + j * 8;
      if (j < 1 && i < 2) continue;
      s.box([u + 4, v + 4, 0.11], [7.88, 7.88, 0.76], shade(j * 19 + i, wetStones), 0.17);
    }
  for (const [u, v] of [
    [-83, -13],
    [6, 69],
  ] as const) {
    s.box([u, v, 0.42], [5.1, 34, 0.41], black, 0.09);
    for (let j = 0; j < 18; j++) {
      const z = v + 1.85 * (j - 8.5);
      s.box([u, z, 0.71], [5.37, 0.86, 0.37], j % 6 ? patina : bronze, 0.105);
    }
    for (const a of [-1, 1]) s.box([u + a * 2.58, v, 0.65], [0.57, 34.04, 0.62], bronze, 0.08);
  }
}
