import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  asin,
  at,
  black,
  brass,
  brick,
  cast,
  cos,
  delta,
  end,
  facing,
  joint,
  kilnStone,
  mix,
  mortar,
  rust,
  sample,
  scale,
  sin,
  slag,
  steel,
  stud,
  sweep,
  tangent,
  vary,
  type Plane,
  type Profile,
} from './forge';

const flare: Profile = [
  [0, 104],
  [4, 103],
  [64, 88],
  [68, 87],
  [72, 82],
  [80, 72],
  [84, 68],
  [92, 60],
  [96, 56],
  [100, 52],
  [104, 47],
  [108, 43],
  [116, 36],
  [120, 33],
  [128, 28],
  [132, 27],
  [142, 26],
];
export const outside = (h: number) => sample(flare, h);
export const inside = (h: number) =>
  sample(
    [
      [0, 84],
      [54, 84],
      [60, 81],
      [68, 76],
      [72, 72],
      [80, 63],
      [88, 53],
      [96, 39],
      [103, 22],
      [105, 16],
    ],
    h,
  );

// The winding engine is let into the outer skin. Its pocket stops well
// short of the inner firebrick. The winch, drum and spokes are full depth.
const pocket = (a: number, h: number) =>
  Math.max(0, Math.min(1, (14.4 - Math.abs(delta(a + 43))) * 0.224)) *
  Math.max(0, Math.min(1, (h - 9) * 0.113, (43 - h) * 0.222)) *
  5.81;
const salt = [
  [30, 49, 15, 9],
  [49, 38, 10, 11],
  [7, 76, 11, 13],
  [-36, 22, 8, 9],
  [81, 53, 16, 6],
  [128, 22, 12, 16],
  [141, 76, 13, 12],
  [147, 45, 10, 8],
  [215, 51, 13, 11],
  [246, 93, 13, 7],
  [296, 74, 9, 10],
  [324, 104, 17, 8],
  [70, 112, 14, 10],
] as const;
export function burnt(a: number, h: number, k: number): P {
  const wash = salt.some(([u, v, w, d]) => (delta(a - u) / w) ** 2 + ((h - v) / d) ** 2 < 1);
  if (wash && vary(k, 3) > 0.28) return brick(k, 'lime');
  if (
    Math.abs(delta(a - 183)) < 8 + vary(k) * 7 ||
    (Math.abs(delta(a + 46)) < 17 && h < 41) ||
    h < 4 ||
    h >= 124
  )
    return brick(k, 'smoked');
  return brick(k);
}

const split: Profile[] = [
  [
    [0, 34],
    [4, 33],
    [5, 31],
    [8, 27],
    [11, 27],
    [12, 25],
    [16, 29],
    [19, 29],
    [21, 33],
    [24, 31],
    [25, 27],
    [28, 28],
    [29, 25],
    [33, 24.65],
    [34, 27],
    [37, 27],
    [39, 25],
    [42, 25],
    [43, 20],
    [45, 15],
    [47, 13],
    [49, 9],
    [51, 3],
    [52, 0],
  ],
  [
    [0, 31],
    [3, 32],
    [5, 29],
    [8, 27],
    [9, 28],
    [12, 31],
    [13, 29],
    [16, 25],
    [18, 27],
    [19, 25],
    [24, 25],
    [26, 29],
    [29, 30],
    [31, 27],
    [33, 27],
    [34, 24.6],
    [38, 25],
    [39, 27],
    [42, 26],
    [43, 21],
    [44, 15],
    [47, 12],
    [48, 9],
    [50, 5],
    [52, 0],
  ],
];
const torn = (side: number, h: number) => sample(split[side]!, h);
const cut = (h: number) => Math.sqrt(Math.max(0, 33.55 ** 2 - Math.max(0, h - 28) ** 2));
type Ends = (r: number, h: number) => [number, number];
type Sector = { span: Ends; steps: number; open?: 'start' | 'end' };
const sectors: Sector[] = [
  { span: (r, h) => [asin(cut(h) / r), 30], steps: 9, open: 'start' },
  { span: () => [30, 58], steps: 8 },
  { span: (r, h) => [58, 90 - asin(torn(0, h) / r)], steps: 9, open: 'end' },
  { span: (r, h) => [90 + asin(torn(1, h) / r), 120], steps: 9, open: 'start' },
  { span: () => [120, 298], steps: 49 },
  { span: () => [298, 330], steps: 16 },
  { span: (r, h) => [330, 360 - asin(cut(h) / r)], steps: 9, open: 'end' },
];
// Collapsed outer courses have lost some of the backing as well as their
// facing. The interior scars are recesses, never projections into the route.
const spalls = [
  [66, 1, 9, 8, 4.87],
  [70, 21, 9, 12, 2.22],
  [64, 38, 7, 8, 1.74],
  [77, 46, 7, 7, 2.77],
  [111, 6, 9, 9, 4.44],
  [113, 30, 8, 9, 2.86],
  [102, 45, 6, 8, 1.93],
  [48, 30, 8, 6, 1.81],
  [164, 21, 7, 11, 1.4],
  [206, 52, 9, 7, 1.74],
  [216, 43, 6, 8, 1.47],
] as const;
const blister = [
  [131, 27, 10, 10, 2.6],
  [127, 36, 7, 8, 2.2],
  [246, 19, 7, 11, 1.85],
] as const;
function loss(a: number, h: number, outer: boolean) {
  let d = 0;
  for (const [u, v, w, b, r] of outer ? spalls : blister) {
    const x = delta(a - u) / w;
    if (Math.abs(x) > 1) continue;
    d = Math.max(d, (1 - x * x - ((h - v) / b) ** 2) * r);
  }
  return d;
}
function wallPoint(part: Sector, h: number, t: number, outer: boolean, relief: number, offset = 0): V {
  const r = outer ? outside(h) - 0.61 + relief : inside(h) + 0.54 - relief;
  const angle = (R: number) => {
    const [l, b] = part.span(R, h);
    return mix(l + (part.open === 'start' ? 0 : offset), b + (part.open === 'end' ? 0 : offset), t);
  };
  const a = angle(r),
    d = loss(a, h, outer);
  const R = outer ? Math.min(103.98, r - pocket(a, h) - d) : r + d;
  return at(R, d ? angle(R) : a, h);
}

// The two halves of a sheared stretcher retain separate, irregular ends.
// The deep joint exposes the damaged, but continuous, structural bed.
function shear(s: SiteTool, p: Plane, k: number, mat: P, outward: boolean) {
  const cut = 0.26 + 0.39 * vary(k, 41);
  const split = [
    [
      [0.02, 0.04],
      [cut, 0.04],
      [cut + 0.08, 0.38],
      [cut - 0.13, 0.86],
      [0.09, 0.95],
      [0.02, 0.71],
    ],
    [
      [cut + 0.13, 0.09],
      [0.88, 0.04],
      [0.98, 0.31],
      [0.96, 0.97],
      [cut + 0.17, 0.89],
      [cut + 0.04, 0.68],
    ],
  ] as const;
  for (const [side, shape] of split.entries()) {
    if (side && vary(k, 101) < 0.26) continue;
    const depth = outward ? 0.64 + vary(k, side) * 0.79 : 0.47;
    const base = shape.map(([u, v]) => p(u, v, -0.59));
    const rim = shape.map(([u, v]) => p(u, v, 0.16));
    const top = shape.map(([u, v], i) =>
      p(mix(u, side ? 0.82 : 0.18, 0.11), mix(v, 0.5, 0.11), depth * (0.51 + 0.46 * vary(k, i))),
    );
    joint(s, base, rim, mat);
    joint(s, rim, top, side ? mat : brick(k, 'smoked'));
    end(s, top, mat);
  }
}

function backing(s: SiteTool, part: Sector) {
  const { steps } = part;
  const breaks = [
    0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 61, 61.55, 64, 68,
  ];
  // Retain the silhouette of every exposed cleft on the thickness of both
  // jambs. The stone core alone keeps the room closed behind the joints.
  if (part === sectors[2] || part === sectors[3]) {
    for (const [h] of split[part === sectors[2] ? 0 : 1]!) if (!breaks.includes(h)) breaks.push(h);
    breaks.sort((a, b) => a - b);
  }
  const arcAt = (h: number, outer: boolean) =>
    Array.from({ length: steps + 1 }, (_, i) => wallPoint(part, h, i / steps, outer, 0));
  let rim = arcAt(0, true),
    lining = arcAt(0, false);
  joint(s, rim, lining, mortar, false);
  for (const h of breaks.slice(1)) {
    const a = arcAt(h, true),
      b = arcAt(h, false);
    joint(s, rim, a, mortar, false);
    joint(s, b, lining, mortar, false);
    if (part.open && h <= (part === sectors[2] || part === sectors[3] ? 52 : 61.55)) {
      const j = part.open === 'start' ? 0 : steps;
      s.quad(rim[j]!, lining[j]!, b[j]!, a[j]!, mortar);
    }
    rim = a;
    lining = b;
  }
  joint(s, lining, rim, kilnStone, false);
}
function courses(s: SiteTool, part: Sector, side: number, outer: boolean) {
  // The torn lintel's spring is between two ordinary bed joints. Keep a
  // half-course on each side of H42 so no diagonal cuts across the opening.
  for (let h = 0; h < 68; ) {
    const height = (side === 2 || side === 3) && (h === 40 || h === 42) ? 2 : 4;
    const mid = h + height * 0.5;
    const r = outer ? outside(mid) : inside(mid),
      [a, b] = part.span(r, mid);
    const w = (Math.PI * (b - a) * r) / 180;
    const count = Math.max(1, Math.round(w / (outer ? 9.1 : 9.75))),
      offset = h % 8 ? 0 : 0.48;
    const marks = [0];
    for (let j = 1; j < count + offset; j++) marks.push((j - offset) / count);
    marks.push(1);
    for (let j = 1; j < marks.length; j++) {
      const lo = marks[j - 1]!,
        hi = marks[j]!,
        k = h * 181 + j * 7 + side * 2039 + (outer ? 0 : 111);
      const d = (outer ? 0.51 : 0.44) + vary(k, 2) * 0.094;
      const stagger = Math.floor(h / 4) % 2 ? 1.67 : -1.38;
      const form: Plane = (x, y, z) => wallPoint(part, h + height * y, mix(lo, hi, x), outer, z, stagger);
      const angle = mix(a, b, (hi + lo) / 2);
      const mat = outer ? burnt(angle, mid, k) : brick(k, h >= 44 || vary(k, 5) < 0.34 ? 'smoked' : 'fire');
      const recess = loss(angle, mid, outer);
      if (recess > 0.28 && (recess > 0.92 || vary(k, 17) > 0.49)) {
        shear(s, form, k, outer ? mat : brick(k, 'smoked'), outer);
      } else facing(s, form, w * (hi - lo), height, d, mat, k);
    }
    h += height;
  }
}

// Full-depth voussoirs, with a distinct, steel-bound edge and a true
// cylindrical back. The joint behind each wedge is itself a second arch.
function gatePoint(x: number, h: number, t: number, lip = 0): V {
  const r = mix(inside(h), Math.min(103.49, outside(h) + lip), t);
  return [x, Math.sqrt(r * r - x * x), h];
}
function gate(s: SiteTool) {
  const arch = (a: number, r: number, t: number, lip: number) =>
    gatePoint(r * sin(a), 28 + r * cos(a), t, lip);
  sweep(
    s,
    48,
    (f) => [
      arch(f * 180 - 90, 32.2, 0, 0),
      arch(f * 180 - 90, 39.6, 0, 0),
      arch(f * 180 - 90, 39.6, 1, 0),
      arch(f * 180 - 90, 32.2, 1, 0),
    ],
    mortar,
    true,
  );
  for (const d of [-1, 1]) {
    const jamb = (h: number, t: number, x: number, dist: number) => gatePoint(d * x, h, t, dist);
    cast(
      s,
      [0, 28].map((h) => [
        jamb(h, 0, 32.2, 0),
        jamb(h, 1, 32.2, 0),
        jamb(h, 1, 39.7, 0),
        jamb(h, 0, 39.7, 0),
      ]),
      mortar,
    );
    for (let i = 0; i < 7; i++) {
      const layer = (v: number, e: number) => [
        jamb(i * 4 + 0.066 + e, v, 32 + e, 1.23),
        jamb(i * 4 + 0.066 + e, v, 40 - e, 1.23),
        jamb(i * 4 + 3.942 - e, v, 40 - e, 1.23),
        jamb(i * 4 + 3.942 - e, v, 32 + e, 1.23),
      ];
      cast(s, [layer(0, 0.09), layer(0.018, 0), layer(0.981, 0), layer(1, 0.16)], brick(i * 21 + d));
    }
    const surround = (h: number, x: number, l: number) => jamb(h, 1, x, l);
    cast(
      s,
      [0.09, 28].map((h) => [
        surround(h, 40, -0.5),
        surround(h, 43, -0.5),
        surround(h, 43, 2.08),
        surround(h, 40, 2.08),
      ]),
      scale,
    );
    for (let h = 7.85; h < 28; h += 5.63) {
      const [u, v] = surround(h, 41.5, 2.08);
      stud(s, (x, y, z) => [u + x, v + z, h + y], 0, 0, 0, 0.58, steel);
    }
    const foot = (h: number, e: number) => [
      jamb(h, 0.61, 32 + e, 2),
      jamb(h, 0.61, 44 - e, 2),
      jamb(h, 1, 44 - e, 2),
      jamb(h, 1, 32 + e, 2),
    ];
    const steps = [foot(0, 0), foot(5.54, 0), foot(6, 0.43)];
    cast(s, d < 0 ? steps.map((row) => row.reverse()) : steps, kilnStone);
    for (const x of [34.3, 41.48]) {
      const [u, v] = jamb(3, 1, x, 2);
      stud(s, (a, b, z) => [u + a, v + z, 3 + b], 0, 0, 0, 0.68, brass);
    }
  }
  for (let j = 0; j < 23; j++) {
    const a = (j * 180) / 23 - 90,
      b = ((j + 1) * 180) / 23 - 90;
    const ring = (t: number, e: number) => {
      const lip = j === 11 ? 1.71 : 1.26 + vary(j, 6) * 0.23;
      return [
        arch(a + 0.093 + e, 32 + e, t, lip),
        arch(b - 0.093 - e, 32 + e, t, lip),
        arch(b - 0.093 - e, 40 - e, t, lip),
        arch(a + 0.093 + e, 40 - e, t, lip),
      ];
    };
    cast(
      s,
      [ring(0, 0.12), ring(0.035, 0), ring(0.979, 0), ring(1, 0.22)],
      brick(76 + j, [4, 7, 8, 15, 18].includes(j) ? 'lime' : 'outer'),
    );
  }
  sweep(
    s,
    58,
    (t) => {
      const a = t * 180 - 90;
      return [
        [40, -0.76],
        [43, -0.76],
        [43, 1.9],
        [42.81, 2.09],
        [40.16, 2.09],
        [40, 1.9],
      ].map(([r, d]) => arch(a, r!, 1, d!));
    },
    scale,
    true,
  );
  for (let j = 0; j < 21; j++) {
    const [x, y, h] = arch(-85 + j * 8.5, 41.46, 1, 2.09);
    stud(s, (u, v, d) => [x + u, y + d, h + v], 0, 0, 0, 0.55, j % 4 ? steel : brass);
  }
}

/** Set large fallen half-bricks first, then pack the cool slag into their
 * gaps. R is the distance from the kiln centre, V measures the sill. */
function spoil(s: SiteTool, sign: number) {
  const corner = (r: number, v: number, h: number): V => {
    const x = Math.min(103.94, Math.max(84.26, r)),
      y = Math.max(24.14, v);
    return [Math.sqrt(x * x - y * y), sign * y, Math.max(0, h)];
  };
  const stone = (
    key: number,
    r: number,
    v: number,
    h: number,
    length: number,
    width: number,
    rise: number,
    tilt: number,
    mat: P,
  ) => {
    const p = (x: number, y: number, z: number) =>
      corner(r + length * x, v + width * y + tilt * x * 0.77, h + rise * z + tilt * x);
    cast(
      s,
      [
        [
          p(-0.49, -0.42, 0),
          p(0.21, -0.5, 0),
          p(0.49, -0.34, 0),
          p(0.44, 0.41, 0),
          p(-0.31, 0.49, 0),
          p(-0.53, 0.1, 0),
        ],
        [
          p(-0.48, -0.37, 0.46),
          p(0.25, -0.46, 0.44),
          p(0.52, -0.3, 0.58),
          p(0.42, 0.42, 0.72),
          p(-0.3, 0.47, 0.61),
          p(-0.5, 0.11, 0.56),
        ],
        [
          p(-0.35, -0.27, 0.91),
          p(0.26, -0.33, 1),
          p(0.41, -0.23, 0.68 + vary(key) * 0.24),
          p(0.38, 0.29, 0.91),
          p(-0.27, 0.32, 0.83 + vary(key, 1) * 0.2),
          p(-0.41, 0.09, 0.84),
        ],
      ],
      mat,
    );
  };
  const pile =
    sign > 0
      ? [
          [98.8, 28.1, 0, 8.3, 5.8, 3.04, 1.24],
          [92.6, 28.7, 0, 5.6, 4.1, 3.1, -1.81],
          [88.4, 30.4, 0, 5.7, 6.6, 2.71, 0.86],
          [100.9, 33.4, 0, 5, 7.1, 2.5, -1.31],
          [99.5, 30.8, 1.95, 8.7, 4.4, 3.09, -1.27],
          [94.5, 31.6, 2.02, 5.1, 4.52, 3.46, 1.36],
          [97.9, 33.5, 4.11, 5.6, 4.1, 2.74, -2.64],
          [102, 27.1, 1.27, 3.4, 4.31, 2.23, 1.09],
        ]
      : [
          [91.6, 27.5, 0, 8.38, 4.43, 2.05, 1.72],
          [99.6, 29.25, 0, 7.9, 5.42, 3.03, -1.76],
          [96, 28.5, 1.61, 7.8, 4, 3.81, 2.64],
          [99.61, 32.17, 2.36, 5.78, 4.76, 3.52, -0.84],
          [100.03, 29.59, 3.57, 6.72, 3.52, 2.21, -1.94],
          [87.5, 28, 0, 5.4, 5.78, 3.62, -1.13],
        ];
  for (const [j, row] of pile.entries()) {
    stone(
      j,
      row[0]!,
      row[1]!,
      row[2]!,
      row[3]!,
      row[4]!,
      row[5]!,
      row[6]!,
      brick(3 * j + sign, j === 2 ? 'lime' : 'outer'),
    );
  }
  for (let i = 0; i < 31; i++) {
    const k = i * 138.7 + sign;
    const r = 85.94 + 16.51 * vary(k, 8),
      v = 24.54 + 2.33 * vary(k, 6),
      scale = 0.43 + vary(k, 1);
    stone(
      k,
      r,
      v,
      0,
      2.16 * scale,
      1.65 * scale,
      1.73 * scale,
      vary(k, 7) * 1.1 - 0.47,
      i % 4 ? slag : brick(k),
    );
  }
}
function breach(s: SiteTool) {
  // Broken radial headers reach the lining, including the jagged soffit.
  // Leave the player a 48 × 42 opening even behind the deepest broken edge.
  for (const side of [0, 1]) {
    const sign = side ? -1 : 1;
    const point = (h: number, t: number, w: number): V => {
      const r = Math.min(103.96, mix(inside(h) + 0.11, outside(h) - 0.08, t));
      const v = sign * Math.max(h <= 42 ? 24.08 : 0, torn(side, h) + w);
      return [Math.sqrt(r * r - v * v), v, h];
    };
    const keys = split[side]!;
    for (let j = 1; j < keys.length; j++) {
      const b = keys[j - 1]![0],
        t = keys[j]![0];
      const pieces = b < 26 ? 3 : 2;
      for (let i = 0; i < pieces; i++) {
        const k = j * 147 + i * 7 + side;
        const bite = 0.47 + vary(k, 9) * 2.38;
        const edge = (v: number, r: number, depth: number) => {
          const a = b + 0.048 + r,
            c = t - 0.05 - r;
          const q = (h: number, offset: number) => point(h, v, offset * depth);
          return [
            q(a, 2.39),
            q(a, -bite * 0.41),
            q(mix(a, c, 0.32 + vary(k, 1) * 0.23), -0.27 - bite),
            q(c, -0.66 * bite),
            q(c, 2.77),
          ];
        };
        const slip = j % 2 ? 0.19 : -0.13;
        const left = i === 0 ? 0.004 : (i + 0.018 + slip) / pieces;
        const right = i === pieces - 1 ? 1 + 0.079 * vary(k, 5) : (i + 0.982 + slip) / pieces;
        cast(
          s,
          [
            edge(left, 0.13, 0.61),
            edge(left + 0.039, 0, 1),
            edge(mix(left, right, 0.59), 0.03, 0.91 + 0.29 * vary(k, 4)),
            edge(right - 0.038, 0, 1.12),
            edge(right, 0.14, 0.45),
          ],
          brick(k, vary(k, 2) > 0.7 ? 'lime' : i === 0 ? 'smoked' : 'outer'),
        );
      }
    }
    spoil(s, sign);
  }
}
function ties(s: SiteTool) {
  // A stepped, repaired cold crack on the solid rear, never a third entrance.
  const chain: Profile = [
    [33, 194],
    [37, 194.3],
    [38, 198],
    [43, 201],
    [48, 202],
    [52, 207],
    [56, 211],
    [60, 212],
    [62, 216],
  ];
  const trace = chain.map(([h, a]) => at(outside(h) - 0.04, a, h));
  s.tube(trace, 0.17, black, 5);
  for (const [h, a] of [
    [45, 201],
    [55, 210],
    [19, 159],
  ] as const) {
    const p = tangent(outside(h), a, h);
    const end = (d: number) => p(4.12 * d, 0.46 * d, -0.115 * d);
    s.beam(end(-1), end(1), 0.76, 0.92, scale, 0.11);
    for (const sign of [-1, 1]) {
      const x = sign * 3.84;
      s.tube([p(x, 0.4 * sign, -1.16), p(x, 0.4 * sign, 0.46)], 0.74, rust, 6);
      stud(s, p, x, 0.4 * sign, 0.44, 0.53, steel);
    }
  }
}
export function skirt(s: SiteTool) {
  for (const [i, part] of sectors.entries()) {
    backing(s, part);
    courses(s, part, i, true);
    courses(s, part, i, false);
  }
  gate(s);
  breach(s);
  ties(s);
}
