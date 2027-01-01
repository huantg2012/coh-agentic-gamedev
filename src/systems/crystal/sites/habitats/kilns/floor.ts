import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  at,
  black,
  brass,
  brick,
  cast,
  cos,
  facing,
  kilnStone,
  mix,
  mortar,
  rust,
  scale,
  sin,
  steel,
  stud,
  sweep,
  vary,
  type Plane,
} from './forge';

const oak: P = ['wood', 0x624230],
  tar: P = ['wood', 0x493229],
  glazed: P = ['ceramic', 0x81533c];
const transfer = 55,
  rim = 17;
const bed: Plane = (u, v, h) => [u, v, h];
const darkstone: P = ['stone', 0x58443c];
function pave(s: SiteTool) {
  // A flush continuous setting bed. The two tongues meet their respective
  // portals along the circular foundation instead of projecting square mats.
  sweep(
    s,
    120,
    (t) => [at(23.6, t * 360, 0), at(84.47, t * 360, 0), at(84.47, t * 360, 0.107), at(23.6, t * 360, 0.107)],
    mortar,
  );
  const radii = [23.8, 30.2, 39.8, 47.2, 55.1, 63.6, 72.4, 84.42];
  for (let i = 1; i < radii.length; i++) {
    const r = radii[i - 1]!,
      R = radii[i]!,
      n = Math.round((Math.PI * (r + R)) / (i % 2 ? 9.33 : 12.58));
    for (let j = 0; j < n; j++) {
      const a = ((j + (i % 2 ? 0.5 : 0)) * 360) / n,
        k = i * 121 + j;
      const p: Plane = (u, v, d) => at(mix(r, R, v), a + (u * 360) / n, 0.159 + d);
      const tint =
        i === 1 ? brick(k, 'smoked') : i === 7 ? brick(k, 'fire') : vary(k, 3) < 0.61 ? kilnStone : darkstone;
      facing(s, p, (Math.PI * (R + r)) / n, R - r, 0.127 + vary(k) * 0.061, tint, k);
    }
  }
  for (const side of [0, 1]) {
    const gap = side === 0 ? 32.21 : 25.64;
    const location = (x: number, r: number, h: number): V => {
      const y = Math.sqrt(r * r - x * x);
      return side === 0 ? [x, y, h] : [y, x, h];
    };
    sweep(
      s,
      20,
      (t) => {
        const x = gap * (2 * t - 1);
        return [
          location(x, 83.92, 0),
          location(x, 103.89, 0),
          location(x, 103.89, 0.085),
          location(x, 83.92, 0.085),
        ];
      },
      mortar,
      true,
    );
    const n = side === 0 ? 8 : 6;
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < n; j++) {
        const p: Plane = (u, v, d) =>
          location(gap * ((2 * (j + u)) / n - 1), 84.34 + 6.51 * (i + v), 0.158 + d);
        facing(
          s,
          p,
          8,
          6.51,
          0.131 + (i === 2 ? -0.086 : 0.011),
          i === 2 ? darkstone : brick(i * 31 + j, 'smoked'),
          i * 4 + j,
        );
      }
  }
  for (const r of [29.92, 73.02]) {
    sweep(
      s,
      90,
      (t) => [
        at(r - 0.22, 360 * t, 0.15),
        at(r + 0.22, 360 * t, 0.15),
        at(r + 0.22, 360 * t, 0.37),
        at(r - 0.22, 360 * t, 0.37),
      ],
      rust,
    );
  }
}

// The track is an inverted T with a crowned head. No rail, tie or counter-
// sunk key rises above 1.16, including where the radial shuttle meets it.
function rail(s: SiteTool, p: Plane, n: number) {
  sweep(
    s,
    n,
    (t) => [
      p(-0.89, t, 0.52),
      p(0.89, t, 0.52),
      p(0.89, t, 0.73),
      p(0.32, t, 0.73),
      p(0.32, t, 0.89),
      p(0.58, t, 0.89),
      p(0.58, t, 1.08),
      p(0.47, t, 1.16),
      p(-0.47, t, 1.16),
      p(-0.58, t, 1.08),
      p(-0.58, t, 0.89),
      p(-0.32, t, 0.89),
      p(-0.32, t, 0.73),
      p(-0.89, t, 0.73),
    ],
    steel,
    true,
  );
}
function turntable(s: SiteTool) {
  const at = (r: number, a: number, h: number): V => [r * sin(a), transfer + r * cos(a), h];
  s.tube(
    [
      [0, transfer, 0.14],
      [0, transfer, 0.422],
    ],
    rim,
    black,
    52,
  );
  sweep(
    s,
    56,
    (t) => [
      at(15.91, t * 360, 0.21),
      at(17.3, t * 360, 0.21),
      at(17.3, t * 360, 0.53),
      at(17.1, t * 360, 0.66),
      at(15.91, t * 360, 0.66),
    ],
    scale,
  );
  for (let i = 0; i < 16; i++) {
    const a = i * 22.5;
    const panel = (d: number, h: number) => [
      at(4.1, a + d, h),
      at(15.67, a + d, h),
      at(15.67, a + 11.25, h),
      at(15.67, a + 22.5 - d, h),
      at(4.1, a + 22.5 - d, h),
    ];
    cast(s, [panel(0.29, 0.4), panel(0.51, 0.57)], i % 2 ? rust : scale);
    const [u, v] = at(16.63, a + 11.25, 0.66);
    stud(s, bed, u, v, 0.67, 0.33, brass);
  }
  s.tube(
    [
      [0, transfer, 0.22],
      [0, transfer, 0.63],
    ],
    4.03,
    scale,
    24,
  );
  s.ring([0, transfer, 0.62], 'h', 3.53, 0.195, brass, 24, 5);
  stud(s, bed, 0, transfer, 0.6, 1.06, steel);
  for (const d of [-1, 1]) {
    for (const x of [-10, 10]) s.box([x, transfer + d * 7.4, 0.58], [3.32, 2.02, 0.29], black, 0.06);
    for (const y of [-10, 10]) {
      s.box([d * 4.15, transfer + y, 0.61], [5.24, 1.12, 0.21], black, 0.06);
      stud(s, bed, d * 4.15, transfer + y, 0.71, 0.31, steel);
    }
  }
}
function tracks(s: SiteTool) {
  const shoulder = Math.sqrt((rim + 0.25) ** 2 - 100);
  for (const x of [-10, 10]) {
    for (const [a, b] of [
      [29.31, transfer - shoulder],
      [transfer - shoulder + 0.39, transfer + shoulder - 0.39],
      [transfer + shoulder, 103.21],
    ] as const)
      rail(s, (u, t, h) => [x + u, mix(a, b, t), h], 1);
  }
  for (const y of [30.66, 38.76, 71.27, 78.03, 85.42, 92.91, 100.78]) {
    s.box([0, y, 0.386], [26.56, 2.06, 0.405], y < 80 ? tar : oak, 0.09);
    for (const x of [-10, 10]) {
      s.box([x, y, 0.586], [3.88, 1.57, 0.236], black, 0.05);
      for (const sign of [-1, 1]) stud(s, bed, x + sign * 1.41, y, 0.71, 0.351, steel);
    }
  }
  // The two circular tracks end precisely at the diameter of the transfer
  // plate. It can turn a loaded bogie 90 degrees without crossing the grate.
  for (const r of [45, 65]) {
    const a =
      (Math.acos((r * r + transfer * transfer - (rim + 0.53) ** 2) / (2 * r * transfer)) * 180) / Math.PI;
    rail(s, (x, t, h) => at(r + x, mix(a, 360 - a, t), h), r === 45 ? 80 : 112);
  }
  for (let j = 0; j < 33; j++) {
    const a = 20 + j * 10.02;
    s.beam(at(41.71, a, 0.393), at(68.37, a, 0.393), 1.94, 0.422, j % 3 ? oak : tar, 0.115);
    for (const r of [45, 65]) {
      s.beam(at(r - 1.82, a, 0.596), at(r + 1.82, a, 0.596), 1.42, 0.231, black);
      for (const sign of [-1, 1]) {
        const [u, v] = at(r + sign * 1.34, a, 0);
        stud(s, bed, u, v, 0.71, 0.346, j % 3 ? scale : rust);
      }
    }
  }
  // Fishplates at the repaired arc by the damaged lining. Their heads
  // sit below the running surface of the rail, clear of the wheel flanges.
  for (const [r, a] of [
    [45, 125.25],
    [65, 125.25],
    [65, 255.8],
  ] as const) {
    const p = (x: number, y: number, h: number) => at(r + x, a + (180 * y) / (Math.PI * r), h);
    for (const side of [-1, 1]) {
      const cheek = (t: number, d: number) => [
        p(side * 0.43, t, 0.49),
        p(side * (1.8 - d), t, 0.47),
        p(side * (1.64 - d), t, 0.78),
        p(side * 0.51, t, 0.88),
      ];
      cast(s, [cheek(-2.94, 0.3), cheek(-2.55, 0), cheek(2.54, 0), cheek(2.93, 0.3)], scale);
      for (const y of [-1.7, 1.71]) stud(s, p, side * 1.22, y, 0.812, 0.36, brass);
    }
  }
}
function scoria(s: SiteTool) {
  // Heavier clinker falls just at the ash mouth. Only a few chips reach
  // the rails, never a freestanding obstruction on the central walking line.
  for (const [base, r, n] of [
    [0, 26.91, 33],
    [205, 27.33, 17],
    [65, 78.76, 13],
    [112, 79.61, 9],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const k = base + i * 4.123;
      const a = base + 30 * (vary(k, 2) - 0.5),
        d = r + (vary(k) - 0.5) * 3.02;
      const p = (x: number, y: number, h: number): V => [d * sin(a) + x, d * cos(a) + y, h];
      const w = 0.34 + vary(k, 4) * 0.75,
        h = 0.47 + vary(k, 5) * 0.48;
      cast(
        s,
        [
          [p(-w, -0.63, 0.17), p(w, -0.52, 0.17), p(0.68 * w, 0.43, 0.17), p(-0.21 * w, 0.59, 0.17)],
          [p(-w * 0.78, -0.42, h), p(0.54 * w, -0.29, h * 0.88), p(0.44 * w, 0.29, h * 0.86), p(0, 0.25, h)],
        ],
        i % 3 ? brick(k, 'smoked') : glazed,
      );
    }
  }
}
export function rails(s: SiteTool) {
  pave(s);
  tracks(s);
  turntable(s);
  scoria(s);
}
