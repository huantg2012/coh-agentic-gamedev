import type { SiteTool, V } from '@/systems/crystal/sites/design';
import {
  barnacle,
  bone,
  brass,
  cable,
  copper,
  crest,
  heartwood,
  hemp,
  iron,
  line,
  oak,
  offset,
  root,
  salts,
  strap,
  tau,
  tow,
} from '@/systems/crystal/sites/soundings/shipyard';
import { crust, tooth } from '@/systems/crystal/sites/soundings/calcification';
import {
  U,
  VAxis,
  calcite,
  circle,
  cross,
  exposed,
  loft,
  mix,
  pin,
  rust,
  spline,
  sub,
  truss,
  unit,
} from './yard';

const near: V[] = [
  [-111.85, 64.45, 0.49],
  [-111.41, 65.11, 14],
  [-110.79, 66.41, 28],
  [-109.65, 66.62, 39],
  [-108.96, 65.42, 46],
  [-104.31, 62.1, 57],
  [-96, 55, 69],
  [-87, 49.16, 77.19],
  [-79.29, 46.71, 81.84],
];
const far: V[] = [
  [-86.11, -66.44, 0.63],
  [-84.84, -66.85, 14],
  [-83.5, -67.02, 26],
  [-81.04, -67.15, 39],
  [-78.37, -64.43, 50],
  [-73.36, -59.07, 62],
  [-64.41, -52.66, 76],
  [-54.38, -46.1, 87.4],
  [-42.15, -43.46, 95.66],
];

function rib(s: SiteTool, back: boolean) {
  const nodes = back ? far : near;
  const widths = back
    ? [5.47, 4.87, 4.47, 4.22, 4.01, 3.77, 3.06, 2.21, 0.21]
    : [5.61, 4.72, 4.24, 3.78, 3.51, 3.26, 2.46, 1.81, 0.17];
  const path = spline(nodes, 4);
  const size = path.map((_, i) =>
    mix(widths[Math.floor(i / 4)]!, widths[Math.min(8, Math.floor(i / 4) + 1)]!, (i % 4) / 4),
  );
  const face: V = back ? [0, -1, 0] : VAxis;
  truss(s, path, size, heartwood, crest, face, 13);
  const point = (i: number, a: number, w: number): V => {
    const p = path[i]!;
    const normal = unit(sub(path[i + 1] ?? p, path[i - 1] ?? p));
    const across = unit(cross(normal, face));
    const out = unit(cross(across, normal));
    return offset(offset(p, across, w * size[i]! * Math.cos(a)), out, 0.87 * w * size[i]! * Math.sin(a));
  };
  for (const phase of [2.91, 3.54, 4.57, 5.67, 6.1]) {
    const vein = path.map((_, i) => point(i, phase + 0.131 * Math.cos(0.46 * i + phase), 0.968));
    s.tube(
      vein,
      size.map((r, i) => r * (0.068 + 0.043 * Math.sin(0.54 * i + phase))),
      phase > 5 ? root : exposed,
      5,
    );
  }
  // The iron cramp is forged around the real cross-section at the root,
  // not a horizontal band intersecting a diagonal bone.
  const j = back ? 8 : 10;
  const tangent = unit(sub(path[j + 1]!, path[j - 1]!));
  const section = (z: number, w: number) => circle(16, (a) => offset(point(j, a, w), tangent, z));
  loft(s, [section(-2.24, 1), section(-1.9, 1.14), section(1.9, 1.14), section(2.27, 1)], rust, false);
  for (const a of [0.74, 1.51, 2.34, 3.09, 4.07, 5.22]) {
    const n = unit(sub(point(j, a, 1), path[j]!));
    pin(s, point(j, a, 1.15), n, 0.71, brass);
  }
  for (const [i, h] of [
    [13, 4.8],
    [18, 5.3],
    [22, 2.6],
    [25, 4.2],
    [28, 1.41],
  ] as const) {
    const p = point(i, back ? 2.76 : 0.4, 0.93),
      q = point(i + 1, back ? 2.78 : 0.36, 0.94);
    const centre = offset(q, [-0.73, 0, h * 0.4]);
    s.tube([p, centre, offset(q, [-1.2, 0.14, h])], [1.67, 1.11, 0.07], exposed, 6);
    s.tube([point(i, 1.61, 0.77), centre, offset(q, [1, -0.21, h * 0.81])], [0.94, 0.84, 0.06], calcite, 5);
  }
  const flank = back ? 3.17 : 5.82;
  for (const [i, len] of [
    [19, 4.3],
    [22, 7.51],
    [23, 3.42],
    [26, 5.11],
    [28, 12.14],
    [29, 5.77],
    [31, 8.36],
  ] as const) {
    const p = point(i, flank, 0.86);
    tooth(s, p, i === 28 ? 0.71 : 0.47, len, 0.21 * Math.sin(i));
    if (i === 22 || i === 29) barnacle(s, p, 0.83, face);
  }
  for (const i of [10, 15, 16, 18, 22, 24, 27, 30]) {
    const p = point(i, 1.98, 0.94);
    const along = unit(sub(path[i + 1]!, path[i - 1]!));
    crust(
      s,
      p,
      offset([0, 0, 0], along, size[i]! * 0.84),
      offset([0, 0, 0], unit(cross(face, along)), size[i]! * 0.31),
      offset([0, 0, 0], face, size[i]! * 0.19),
    );
  }
}

/** Two snapped whalebones. The longer of the two is rooted behind
 * the *far* side; its projection over the breach is clear below H48. */
export function horns(s: SiteTool) {
  rib(s, false);
  rib(s, true);
  const spur: V[] = [
    [-78.53, -64.8, 49],
    [-73.23, -61.74, 55.2],
    [-67.1, -58.57, 58.9],
    [-63.2, -58.11, 60.2],
  ];
  truss(
    s,
    spline(spur, 3),
    [3.5, 3.2, 2.86, 2.44, 2.28, 2.11, 1.87, 1.36, 0.74, 0.25],
    heartwood,
    bone,
    [0, -1, 0],
    9,
  );
  tooth(s, [-68.2, -59.1, 58], 0.64, 7.06, 0.26);
  const snag: V[] = [
    [-116, 56.51, 25],
    [-116.63, 57.4, 36],
    [-114.12, 57.3, 45],
    [-108.5, 55.7, 54.72],
  ];
  truss(s, spline(snag, 3), [3.1, 2.93, 2.62, 2.38, 2.1, 1.86, 1.36, 1.23, 0.71, 0.22], oak, bone, VAxis, 9);
  s.tube(
    [
      [-115.4, 57.9, 40],
      [-112.41, 58.6, 47.86],
      [-107.74, 57.2, 51.64],
    ],
    [1.9, 1.41, 0.12],
    exposed,
    7,
  );
  salts(s, [-116, 58.4, 42], [-109.81, 57.64, 50.54], 1.21, 1);
  // Exposed shoulders of the broken side. Rope fibres and salt cling
  // to the cleft but nothing projects into the walkable footprint.
  for (const i of [1, 2, 3, 4]) {
    const p: V = [-112.61 + 1.61 * i, 65.46, 30.63 + 1.04 * i];
    s.tube(
      [p, offset(p, [0.27, 0.56, i * 0.63]), offset(p, [0.61, 0.88, 5.61 - 0.6 * i])],
      [0.99, 0.53, 0.033],
      heartwood,
      6,
    );
  }
}

function rode(s: SiteTool) {
  // A three-strand hawser exits the bore and falls back in two bights.
  // Sampling the curve at intervals shorter than the braid pitch keeps
  // the individual strands distinct around the tightly doubled part.
  const path: V[] = [
    [108.61, 33.61, 73.4],
    [105.72, 33.41, 77.56],
    [104.08, 34.71, 82.13],
    [103.7, 38.14, 85.51],
    [103.7, 43.5, 86.41],
    [103.53, 51.31, 86.23],
    [102.1, 59.72, 83.4],
    [101, 66.3, 78.87],
    [100.62, 69.43, 73],
    [98.6, 69.85, 63],
    [96.86, 69.71, 50],
    [94, 69.2, 36],
    [90.22, 68.63, 24.21],
    [85.21, 67.63, 15.12],
    [79.31, 67.14, 8.87],
    [72.39, 66.26, 4.64],
    [65.49, 65.61, 2.65],
    [61.24, 66.92, 3.36],
    [61.14, 69.12, 5.31],
    [65.34, 69.61, 6.48],
    [73.13, 69.64, 5.76],
    [83, 68.93, 3.05],
    [93.77, 68.38, 1.98],
    [103.1, 68.73, 3.23],
    [110.26, 69.16, 2.44],
    [115.62, 68.61, 1.97],
  ];
  cable(s, spline(path, 7), 1.92, [0, 1, 0.4], 11.68);
  const p = path[path.length - 1]!;
  for (const [i, d] of [
    [0, [3.4, -2.1, -1]],
    [1, [3, 0.84, -0.8]],
    [2, [2.05, 1.07, 1.1]],
    [3, [2.84, -1.81, 0.3]],
  ] as [number, V][]) {
    s.tube(
      [p, offset(p, [1.23, 0.86 * Math.cos(i), 0.76 * Math.sin(i)]), offset(p, d)],
      [0.81, 0.49, 0.09],
      i % 2 ? hemp : tow,
      5,
    );
  }
  const droop: V[] = [
    [108, -34, 75.91],
    [107.61, -34, 80.71],
    [105.4, -36.11, 84.3],
    [103.9, -40.31, 86.41],
    [103.72, -45, 86.4],
    [103.5, -50, 86],
    [104, -54.2, 83.8],
    [105.28, -58.8, 80.54],
    [106.7, -62.1, 76.2],
    [108.21, -65, 71.61],
    [109.24, -67.7, 67.1],
    [109.85, -69.26, 62.4],
    [110, -69.61, 57.5],
    [109.94, -69.67, 52.61],
    [109.81, -69.59, 47.72],
    [109.32, -69.37, 42.83],
    [109.11, -69.21, 37.94],
    [109.46, -69.11, 33.05],
    [109.5, -68.92, 28.16],
    [109.11, -68.64, 23.27],
    [108.73, -68.13, 18.38],
    [108.48, -67.84, 13.49],
    [108.1, -67.38, 8.6],
    [109.66, -67.21, 4.16],
    [113.21, -67.82, 2.47],
    [116.21, -68.21, 2.52],
  ];
  for (const [i, c] of droop.entries()) {
    const n = unit(sub(droop[i + 1] ?? c, droop[i - 1] ?? c));
    const a = unit(cross(n, U)),
      b = unit(cross(n, a));
    const axis = i % 2 === 0 ? b : a;
    const ring = line(14, (t) =>
      offset(offset(c, axis, 1.62 * Math.sin(t * tau)), n, 2.96 * Math.cos(t * tau)),
    );
    s.tube(ring, 0.72, i % 3 ? rust : iron, 6, false);
  }
}

export function rigging(s: SiteTool) {
  rode(s);
  // Matching wear collars at both eyes. The wire runs on the inner
  // surface and the bolt heads sit on the outer lip.
  for (const sign of [-1, 1]) {
    // Belaying heel on the inner face, where the return of the hawser
    // (or the chain on the reverse cheek) is captured inside the bow.
    const anchor: V = [108.46, sign * 34, 74.32];
    s.box(anchor, [3.41, 9.35, 7.21], rust, 0.46);
    s.tube(
      [
        [106.63, sign * 30.51, 76.71],
        [106.63, sign * 37.56, 76.71],
      ],
      0.97,
      copper,
      9,
    );
    for (const v of [31, 37]) pin(s, [106.64, sign * v, 73], [-1, 0, 0], 0.87);
    const c: V = [103.7, sign * 47.1, 86.4];
    s.ring(offset(c, VAxis, sign * 0.96), 'v', 8.26, 0.32, copper, 24, 5);
    for (const x of [96.4, 110.79]) {
      const base: V = [x, sign * 47.12, 92.65];
      s.tube(
        [base, offset(base, [0.37, sign * 0.71, 1.37]), offset(base, [-0.82, sign * 0.84, 2.18])],
        [1.21, 0.73, 0.24],
        strap,
        6,
      );
    }
    const crown: V[] = [
      [92, sign * 46, 95.22],
      [97, sign * 46, 97.32],
      [105.71, sign * 43.2, 98.83],
      [111.42, sign * 35.61, 101.71],
      [114.37, sign * 27.61, 103.51],
      [115, sign * 18.06, 105.42],
    ];
    s.tube(crown, [0.4, 1.83, 1.95, 1.94, 1.46, 0.91], calcite, 8);
    for (const i of [1, 2, 3, 4]) {
      const p = offset(crown[i]!, [0, 0, 1.57]);
      crust(s, p, [2.19, -1.19 * sign, 0.91], [0.91, 1.69 * sign, 0], [0, 0, 1.32]);
      barnacle(s, offset(p, [1.31, 0.59 * sign, 0.54]), 0.87, [0.22, sign, 0.81]);
    }
    for (const [x, y, z, l] of [
      [117, 46, 92, 8.23],
      [115, 46, 90.2, 12.71],
      [90, 46, 95, 6.47],
      [107, 42, 101, 4.2],
      [113, 29, 104, 8.73],
    ] as const)
      tooth(s, [x, y * sign, z], 0.5, l, 0.41);
  }
}
