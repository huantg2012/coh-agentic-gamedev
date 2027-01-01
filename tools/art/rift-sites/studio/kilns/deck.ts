import { rise, type P, type SiteTool, type V } from '../design';
import { black, bolt, brick, cast, join, rust, scale, steel, variation } from './ironwork';

const bays = [-144, -48, 48] as const;
const bright: P = ['iron', 0x988a7d];
const clinker: P = ['brick', 0x6b3f34];
const sidePlate: P = ['iron', 0x784936];

// Offset the profile vertically, flattening all construction layers into a common toe at grade.
function pt(u: number, v: number, offset: number): V {
  const top = rise(u);
  return [u, v, top + offset * Math.min(1, top / 5)];
}

function surface(s: SiteTool) {
  // A sealed bed between the side channels. Its ends are also the two abutment joints.
  const section = (u: number) => [
    pt(u, -29.38, -0.97),
    pt(u, -11.8, -0.97),
    pt(u, 11.8, -0.97),
    pt(u, 29.38, -0.97),
    pt(u, 29.38, -2.53),
    pt(u, 11.8, -2.53),
    pt(u, -11.8, -2.53),
    pt(u, -29.38, -2.53),
  ];
  for (let u = -144; u < 144; u += 4) join(s, section(u), section(u + 4), clinker);
  for (let i = 0; i < 72; i++) {
    const start = -144 + i * 4;
    for (const [v0, v1, n] of [
      [-25.7, -12.69, 2],
      [-10.91, 10.91, 3],
      [12.69, 25.7, 2],
    ] as const) {
      const count = n + (i % 2);
      const edge = (k: number) =>
        k === 0
          ? v0
          : k === count
            ? v1
            : v0 + ((v1 - v0) * (k - 0.47 * (i % 2) + 0.14 * (variation(i, k) - 0.5))) / n;
      for (let j = 0; j < count; j++) {
        const a = edge(j) + 0.027,
          b = edge(j + 1) - 0.027;
        const lower = -0.055 - variation(i, j + v1) * 0.172;
        const outline = (inset: number, offset: number) => {
          const x = start + (i === 0 ? 0 : inset),
            y = start + 4 - (i === 71 ? 0 : inset);
          return [
            pt(x, a + inset, offset),
            pt(x, b - inset, offset),
            pt(y, b - inset, offset),
            pt(y, a + inset, offset),
          ];
        };
        const foot = outline(0, -1.17),
          shoulder = outline(0.045, lower - 0.19),
          cap = outline(0.18, lower);
        const p = brick(i + j + v1, j, 0.31 + 0.26 * Math.cos(start / 19 + v1 * 0.13));
        join(s, foot, shoulder, p);
        join(s, shoulder, cap, p);
        s.quad(cap[0]!, cap[1]!, cap[2]!, cap[3]!, p);
      }
    }
  }
}

type Profile = [across: number, depth: number][];
function channel(s: SiteTool, side: number, path: Profile, p: P) {
  const cut = (u: number) => path.map(([v, y]) => pt(u, side * v, y));
  for (const start of bays) {
    let last = cut(start);
    for (let j = 1; j <= 8; j++) {
      const next = cut(start + 12 * j);
      join(s, last, next, p);
      last = next;
    }
  }
}

function rail(s: SiteTool, side: number) {
  // Running faces at v = ±11.8 are exactly flush with rise(u), including both transitions.
  channel(
    s,
    side,
    [
      [10.67, -1.12],
      [10.67, -0.43],
      [11.41, -0.31],
      [11.41, -0.15],
      [12.19, -0.15],
      [12.19, -0.31],
      [12.93, -0.43],
      [12.93, -1.12],
    ],
    black,
  );
  channel(
    s,
    side,
    [
      [11.14, -0.37],
      [11.14, -0.12],
      [11.29, 0],
      [12.31, 0],
      [12.46, -0.12],
      [12.46, -0.37],
    ],
    bright,
  );
  for (let i = -17; i <= 17; i++) {
    const u = i * 8;
    const strip = (x: number) => [
      pt(x, side * 9.84, -0.59),
      pt(x, side * 9.84, -0.14),
      pt(x, side * 13.76, -0.14),
      pt(x, side * 13.76, -0.59),
    ];
    cast(s, [strip(u - 0.64), strip(u), strip(u + 0.64)], scale);
    for (const v of [10.41, 13.19]) bolt(s, pt(u, side * v, -0.19), 'top', 0.214, steel);
    if (i % 3 !== 0) continue;
    // Flush inspection treads between adjacent pavers, with three transverse grip flutes.
    const tie = (x: number) => [
      pt(x, side * 0.013, -0.35),
      pt(x, side * 0.013, -0.052),
      pt(x, side * 10.93, -0.052),
      pt(x, side * 10.93, -0.35),
    ];
    cast(s, [tie(u - 1.01), tie(u), tie(u + 1.01)], sidePlate);
    for (const t of [-0.62, 0, 0.62]) {
      const x = u + t;
      s.quad(
        pt(x - 0.09, side * 0.27, -0.046),
        pt(x, side * 0.27, 0),
        pt(x, side * 10.23, 0),
        pt(x - 0.09, side * 10.23, -0.046),
        steel,
      );
    }
  }
}

function girder(s: SiteTool, side: number) {
  channel(
    s,
    side,
    [
      [25.42, -1.41],
      [25.42, -0.27],
      [25.66, 0.11],
      [29.73, 0.11],
      [30.04, -0.19],
      [30.04, -1.41],
    ],
    sidePlate,
  );
  channel(
    s,
    side,
    [
      [26.48, -1.13],
      [29.82, -1.13],
      [29.82, -1.74],
      [28.54, -1.74],
      [28.54, -4.18],
      [30.04, -4.18],
      [30.04, -4.72],
      [26.48, -4.72],
      [26.48, -4.18],
      [27.27, -4.18],
      [27.27, -1.74],
      [26.48, -1.74],
    ],
    scale,
  );
  channel(
    s,
    side,
    [
      [10.34, -2.31],
      [13.26, -2.31],
      [13.26, -2.97],
      [12.36, -2.97],
      [12.36, -4.31],
      [13.41, -4.31],
      [13.41, -5],
      [10.19, -5],
      [10.19, -4.31],
      [11.24, -4.31],
      [11.24, -2.97],
      [10.34, -2.97],
    ],
    black,
  );
  for (let u = -136; u <= 136; u += 8) {
    const face = side > 0 ? 'front' : 'back';
    bolt(s, pt(u, side * 28.54, -2.88), face, 0.49, steel);
    bolt(s, pt(u, side * 29.98, -0.63), face, 0.34, rust);
    if (u % 24 !== 0) continue;
    const patch = (x: number) => [
      pt(x, side * 28.36, -1.11),
      pt(x, side * 29.21, -1.11),
      pt(x, side * 29.21, -4.36),
      pt(x, side * 28.36, -4.36),
    ];
    cast(s, [patch(u - 1.78), patch(u), patch(u + 1.78)], sidePlate);
    for (const dk of [-1.06, 1.06])
      for (const y of [-2.03, -3.51]) {
        bolt(s, pt(u + dk, side * 29.2, y), face, 0.36, steel);
      }
  }
}

function crossSills(s: SiteTool) {
  for (let u = -42; u <= 42; u += 12) {
    s.box([u, 0, 42.89], [3.41, 55.7, 1.37], scale, 0.16);
    s.box([u, 0, 41.93], [1.71, 54.47, 1.64], black, 0.17);
    for (const side of [-1, 1]) {
      s.beam([u, side * 27.48, 42.52], [u + 8, side * 13.29, 42.52], 1.18, 1.36, scale, 0.15);
      s.box([u, side * 26.06, 42.32], [4.22, 3.53, 2.37], sidePlate, 0.16);
      bolt(s, [u, side * 27.79, 42.24], side > 0 ? 'front' : 'back', 0.41, steel);
    }
  }
  for (const side of [-1, 1]) {
    s.box([side * 46.48, 0, 42.48], [3.04, 55.14, 2.91], scale, 0.19);
    s.box([side * 46.48, 0, 41.26], [3.16, 55.94, 0.52], black, 0.11);
    for (let v = -24; v <= 24; v += 8) {
      s.box([side * 44.89, v, 42.49], [0.53, 2.68, 2.53], steel, 0.16);
      s.tube(
        [
          [side * 44.71, v, 42.49],
          [side * 44.12, v, 42.49],
        ],
        0.56,
        scale,
        6,
      );
    }
  }
}

export function walkway(s: SiteTool) {
  surface(s);
  for (const side of [-1, 1]) {
    rail(s, side);
    girder(s, side);
  }
  crossSills(s);
}
