import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  at,
  black,
  brass,
  brick,
  cast,
  cos,
  cotton,
  facing,
  glint,
  kilnStone,
  lining,
  mix,
  mortar,
  pad,
  rust,
  sample,
  scale,
  sin,
  soot,
  steel,
  stud,
  sweep,
  tangent,
  vary,
  wire,
  type Plane,
  type Profile,
} from './forge';
import { burnt, inside, outside } from './wall';

function dome(s: SiteTool) {
  // A complete masonry support between the weather skin and the hot vault.
  // The flue has a dark seat above the collar, not a hole into the room.
  const heights = [68, 72, 80, 84, 88, 92, 96, 100, 103, 104, 105, 108, 116, 120, 128, 132];
  const throat = (h: number) =>
    h < 105
      ? inside(h)
      : sample(
          [
            [105, 16],
            [112, 19],
            [128, 20.5],
            [132, 20.5],
          ],
          h,
        );
  const profile: [number, number][] = [
    ...heights.map((h): [number, number] => [outside(h) - 0.61, h]),
    ...[...heights].reverse().map((h): [number, number] => [throat(h) + 0.54, h]),
  ];
  sweep(s, 96, (t) => profile.map(([r, h]) => at(r, 360 * t, h)), mortar);
  for (let h = 68; h < 132; h += 4) {
    const raised = [68, 80, 96, 104].includes(h),
      r = outside(h + 2);
    const n = Math.round((2 * Math.PI * r) / (raised ? 7 : 9));
    for (let i = 0; i < n; i++) {
      const a = ((i + (h % 8 ? 0.52 : 0.02)) * 360) / n,
        k = h * 71 + i;
      facing(
        s,
        (x, y, d) => at(outside(h + y * 4) - 0.61 + d, a + (x * 360) / n, h + y * 4),
        (2 * Math.PI * r) / n,
        4,
        (raised ? 2.04 : 0.51) + 0.074 * vary(k),
        burnt(a + 180 / n, h + 2, k),
        k,
      );
    }
    const extent = throat(h + 2);
    const liningCount = Math.round((extent * 2 * Math.PI) / 9.53);
    for (let i = 0; i < liningCount; i++) {
      const angle = ((i + (h % 8 ? 0.2 : 0.72)) * 360) / liningCount;
      const p: Plane = (u, v, d) =>
        at(throat(h + 4 * v) + 0.54 - d, angle + (360 * u) / liningCount, h + 4 * v);
      facing(
        s,
        p,
        (extent * 2 * Math.PI) / liningCount,
        4,
        0.44,
        h > 98 ? soot : brick(i * 243 + h, 'smoked'),
        h * 66 + i,
      );
    }
  }
  sweep(
    s,
    56,
    (t) => [at(0, 0, 106), at(19, 360 * t, 106), at(19, 360 * t, 107), at(0, 0, 107)],
    soot,
    false,
    false,
  );
}
function ribs(s: SiteTool) {
  for (const angle of [30, 61, 119, 151, 187, 224, 260, 298, 330]) {
    // Each skewback rests on the outer wall at H50. Its underside retreats
    // inward above the player, not into either approach.
    const shoe = (h: number, w: number, r: number, d: number) => {
      const p = tangent(r, angle, h);
      return [
        p(-w, 0, d),
        p(w, 0, d),
        p(w, 0, 0.4),
        p(w - 0.47, 0, -0.13),
        p(0.47 - w, 0, -0.13),
        p(-w, 0, 0.4),
      ];
    };
    cast(
      s,
      [shoe(50.1, 3.61, 83.1, 2.12), shoe(56.9, 4.49, 77.78, 6.02), shoe(58, 4.67, 76.7, 7.82)],
      kilnStone,
    );
    cast(s, [shoe(58, 4.57, 76.69, 7), shoe(59.08, 4.41, 76.62, 6)], rust);
    const section = (h: number, cut: number) => {
      const w = mix(3.38, 1.81, (h - 59) / 44) - cut;
      const p = tangent(inside(h), angle, h);
      return [
        p(-w, 0, 0.87),
        p(w, 0, 0.87),
        p(w, 0, -2.97 + cut),
        p(w - 0.47, 0, -3.53 + cut),
        p(0.47 - w, 0, -3.53 + cut),
        p(-w, 0, -2.97 + cut),
      ];
    };
    const lengths = [59, 64, 69, 74, 79, 84, 89, 93, 97, 100, 103.7];
    for (let i = 1; i < lengths.length; i++) {
      const lo = lengths[i - 1]!,
        hi = lengths[i]!;
      cast(
        s,
        [section(lo, 0.25), section(lo + 0.17, 0), section(hi - 0.17, 0), section(hi, 0.25)],
        brick(angle * 9 + i, i === 2 || i === 9 ? 'lime' : 'smoked'),
      );
    }
    const face = tangent(-77.23, angle + 180, 57.4);
    pad(s, face, 6.22, 3.42, -0.7, 1.01, black);
    for (const x of [-1.95, 1.95]) stud(s, face, x, 0, 0.31, 0.56, brass);
  }
  for (const h of [70, 90]) {
    const r = inside(h),
      d = h === 70 ? 0.93 : 1.46;
    sweep(
      s,
      84,
      (t) => [
        at(r + d + 0.95, t * 360, h - 1),
        at(r + d - 0.67, t * 360, h - 1),
        at(r - d - 0.67, t * 360, h + 1),
        at(r - d + 0.95, t * 360, h + 1),
      ],
      black,
    );
  }
}
function throat(s: SiteTool) {
  // The capped furnace left in the cutaway has a continuous smoke return
  // to this central post. Build the transition in the removable member.
  const flanks: Profile = [
    [63.94, 23.95],
    [68, 23.6],
    [74, 20],
    [80, 16],
    [87, 15],
    [94, 17],
    [99, 20],
    [104, 23],
  ];
  sweep(s, 48, (t) => flanks.map(([h, r]) => at(r - 0.53, 360 * t, h)), lining, false, false);
  for (let h = 64; h < 104; h += 4) {
    const count = Math.round(sample(flanks, h + 2) * 0.94);
    for (let j = 0; j < count; j++) {
      facing(
        s,
        (u, v, z) =>
          at(sample(flanks, h + 4 * v) - 0.53 + z, ((j + (h % 8 ? 0.03 : 0.5) + u) * 360) / count, h + 4 * v),
        6.65,
        4,
        0.49,
        brick(j + h * 11, h > 82 ? 'smoked' : 'fire'),
        j + h * 133,
      );
    }
  }
  for (const [r, h] of [
    [23.74, 67],
    [15.98, 84],
    [20.12, 99],
  ] as const) {
    sweep(
      s,
      48,
      (t) => [
        at(r - 1, 360 * t, h - 1),
        at(r + 1.09, 360 * t, h - 1),
        at(r + 1, 360 * t, h + 1),
        at(r - 1, 360 * t, h + 1),
      ],
      scale,
    );
  }
}
function rim(s: SiteTool) {
  const crest = [
    134, 136, 138, 142, 143, 140, 141, 142, 141, 137, 134, 133, 134, 134, 137, 137, 142, 141, 139, 142, 143,
    139, 135, 134,
  ];
  for (const [i, top] of crest.entries()) {
    const left = i * 15,
      right = left + 15;
    const ring = (h: number, d: number, broke: boolean) => {
      const r = outside(h),
        a = left + 0.13 + d,
        b = right - 0.13 - d;
      const drop = (j: number) => (broke ? vary(i, j) * 1.08 : 0);
      return [
        at(r - d, a, h - drop(1)),
        at(r - d, b, h - drop(3)),
        at(20.62 + d, b, h - drop(5)),
        at(20.62 + d, a, h - drop(8)),
      ];
    };
    for (let h = 132; h < top; h += 4) {
      const H = Math.min(h + 4, top),
        broken = H === top;
      const ash = brick(i + h, h === 132 ? 'smoked' : 'outer');
      if (H - h === 1) cast(s, [ring(h, 0, false), ring(H, 0.31, true)], ash);
      else
        cast(
          s,
          [
            ring(h, 0.11, false),
            ring(h + 0.22, 0, false),
            ring(H - (broken ? 1.35 : 0.26), 0.04, false),
            ring(H, broken ? 0.43 : 0.12, broken),
          ],
          ash,
        );
    }
    const a = left + 7.5;
    if (i % 4 === 1) {
      const q = tangent(26.1, a, top - 0.26);
      s.tube(
        [q(-1.4, -6, -0.16), q(-0.92, -4.1, 0.29), q(-0.54, -2.77, 0.28), q(1, -0.88, -0.05)],
        0.145,
        soot,
        5,
      );
    }
  }
}
function drifters(s: SiteTool) {
  // Fragments lift away from the stack. Their positions are shared across
  // the three plates, including the two half bricks behind the rim.
  const loose = [
    [-36, 14, 138, 3.4, 6.2, 21],
    [-39, -7, 147, 2.1, 3.2, -18],
    [-26, 32, 152, 2.4, 4.1, 25],
    [3, 14, 146, 1.7, 2.3, -32],
    [27, -34, 149, 3.6, 2.5, 32],
    [32, -25, 136, 1.6, 2.8, -21],
    [18, -15, 153, 1.45, 2.8, -27],
    [-33, 9, 132, 1.7, 2.4, 14],
  ] as const;
  loose.forEach(([u, v, h, w, d, tilt], i) => {
    const frame = (off: number, z: number): V[] =>
      [
        [-0.46, -0.3],
        [-0.32, 0.53],
        [0.35, 0.4],
        [0.48, -0.19],
        [0, -0.49],
      ].map(([x, y]) => {
        const r = x! * w * z,
          b = y! * d * z;
        return [u + r * cos(tilt) - b * sin(tilt), v + off + 0.12 * b, h + r * sin(tilt) + b * cos(tilt)];
      });
    cast(s, [frame(-w * 0.39, 0.67), frame(-w * 0.25, 0.97), frame(w * 0.38, 0.81)], brick(i * 6 + 5));
  });
}

const damask: P = ['cloth', 0xc04c2d],
  char: P = ['cloth', 0x712b1e];
function pennon(s: SiteTool) {
  const root: V = [-59.89, 20, 87],
    tip: V = [-57.51, 20, 132.72];
  const pole = (h: number): V => [mix(root[0], tip[0], (h - 87) / (132.72 - 87)), 20, h];
  s.tube([root, pole(95), tip], [0.81, 0.64, 0.43], scale, 10);
  for (const h of [96, 99.3, 121.9, 127.73, 130.1, 132.67]) {
    s.tube([pole(h - 0.48), pole(h + 0.45)], h < 110 ? 0.94 : 0.79, h > 120 ? brass : black, 10);
  }
  const saddle = tangent(62.28, -71.58, 91.35);
  pad(s, saddle, 7.6, 5.27, -2.22, 3.18, scale, 0.47);
  for (const sign of [-1, 1]) {
    s.beam(saddle(0, 5.97, 0.24), saddle(sign * 4.4, -1.64, -0.62), 1.09, 1.18, rust, 0.14);
    stud(s, saddle, sign * 2.44, -0.88, 0.96, 0.61, brass);
  }
  s.tube(
    [
      [-66, 20, 132.2],
      [-49.48, 20, 132.2],
    ],
    0.29,
    steel,
    7,
  );
  const spear = (v: number): V[] => [
    [-52, v, 131.32],
    [-49.16, v, 132.2],
    [-52, v, 133.22],
  ];
  cast(s, [spear(19.79), spear(20.24)], brass);
  for (const d of [-1, 1]) {
    const vane = (v: number): V[] => [
      [-65.3, v, 132.2],
      [-66.88, v, 132.2 + d * 1.62],
      [-63.29, v, 132.2 + d * 1.83],
      [-61.36, v, 132.2],
    ];
    cast(s, [vane(19.8), vane(20.2)], rust);
  }
  for (const h of [122.6, 127.19]) {
    const q = pole(h);
    s.ring(q, 'h', 0.87, 0.17, glint, 14, 5);
    s.tube([q, [-59.27, 20.1, h], [-60.56, 20, h + 0.25]], 0.21, wire, 6);
    s.ring([-60.82, 20, h + 0.13], 'v', 0.45, 0.12, brass, 12, 5);
  }

  // Split torn lengths retain separate selvages. The folds change in V,
  // so neither the reverse nor the side is a flat billboard.
  type Knot = readonly [number, number, number];
  const fabric = (x: number, y: number): V => {
    const wave = Math.min(1, x / 9);
    return [-60.08 - x, 20 + wave * (1.67 * sin(x * 16.8 + y * 6) + 0.68 * sin(41 * x + 18 * y)), y];
  };
  const cloth = (points: readonly Knot[], pleats: number, trim: P) => {
    const sections = points.map(([x, b, t]) =>
      Array.from({ length: pleats + 1 }, (_, j) => fabric(x, mix(b, t, j / pleats))),
    );
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1]!,
        b = sections[i]!;
      for (let j = 0; j < pleats; j++)
        s.quad(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!, j === 0 ? trim : j === 2 ? damask : cotton);
    }
    s.tube(
      sections.map((row) => row[pleats]!),
      0.076,
      trim,
      5,
    );
  };
  cloth(
    [
      [0, 122.51, 128.11],
      [2.4, 122, 127.91],
      [5, 120.8, 127.54],
      [9, 118.83, 126.1],
      [13, 117.22, 124.97],
      [17, 116.78, 124.36],
      [20, 117.14, 124.57],
      [22, 116.87, 124.78],
    ],
    5,
    char,
  );
  cloth(
    [
      [22, 121.63, 124.78],
      [26, 122.21, 125.61],
      [29, 123.71, 126.25],
      [33, 125.1, 127.49],
      [39, 126.22, 127.42],
      [43.6, 125.48, 126.81],
      [47.07, 126.27, 127.39],
      [52, 125.41, 125.56],
    ],
    3,
    cotton,
  );
  cloth(
    [
      [22, 119.3, 121.63],
      [26, 120.5, 122.3],
      [30, 120.58, 122.38],
      [33.2, 121.4, 123.28],
      [35, 120.87, 122.4],
      [39.1, 121.27, 123.1],
      [42, 120.93, 122],
      [46, 120, 120.13],
    ],
    2,
    char,
  );
  cloth(
    [
      [22, 116.87, 119.3],
      [24, 116.68, 118.09],
      [26.5, 116, 117.34],
      [30, 116.28, 117.49],
      [34.72, 115.05, 115.19],
    ],
    2,
    char,
  );
  for (const strand of [
    [
      [51, 125.59],
      [53.1, 124.35],
      [56, 124.14],
    ],
    [
      [45.44, 120.14],
      [47.73, 119.14],
      [50.77, 117.98],
    ],
    [
      [39.46, 127.33],
      [40.48, 127.59],
      [42.5, 127.2],
    ],
  ] as const)
    s.tube(
      strand.map(([x, y]) => fabric(x, y)),
      [0.17, 0.13, 0.036],
      char,
      5,
    );
}
export function vault(s: SiteTool) {
  dome(s);
  ribs(s);
  throat(s);
  rim(s);
  drifters(s);
  pennon(s);
}
