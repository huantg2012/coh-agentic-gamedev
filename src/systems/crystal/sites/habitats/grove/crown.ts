import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  add,
  blade,
  bone,
  cross,
  diff,
  dir,
  heart,
  mix,
  moss,
  noise,
  rosette,
  rootFelt,
  sap,
  spline,
  split,
  tau,
  vein,
  vine,
  wet,
} from '@/systems/crystal/sites/grove/fibres';
import { rootCanal } from '@/generation/world-study/rift-habitats';
import { flake } from './channel';

const ivory: P = ['shell', 0xccbc9f],
  dry: P = ['bark', 0xa79072],
  grey: P = ['bark', 0x837867];
const rind: P[] = [wet, grey, vein, heart, split, grey, dry, vein];
const leaf: P[] = [['moss', 0xa49d62], ['moss', 0x848542], ['moss', 0x766439], ['shell', 0xb4a479], moss];

/** Compression wrinkles on the inside of the turn, silver strips where
 * the outside bark has split. The sap channels grow along the entire bend. */
function trunk(s: SiteTool, stem: V[], base: number, end: number, twist: number, seed: number) {
  const points = spline(stem, 5);
  const strands: V[][] = Array.from({ length: 22 }, () => []);
  let normal: V = [0, 1, 0];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!,
      f = i / (points.length - 1);
    const tangent = dir(diff(points[Math.min(points.length - 1, i + 1)]!, points[Math.max(0, i - 1)]!));
    let perp = cross(normal, tangent);
    if (Math.hypot(...perp) < 0.01) perp = cross([1, 0, 0], tangent);
    perp = dir(perp);
    normal = dir(cross(tangent, perp));
    for (let j = 0; j < strands.length; j++) {
      const v = (tau * j) / strands.length;
      const a = v + seed + twist * f + 0.07 * Math.sin(1.32 * i + v * 2.5);
      const r =
        (base + (end - base) * f) *
        (0.84 + 0.28 * noise(seed + j) + 0.057 * Math.cos(v * 3 + i) + 0.05 * Math.cos(2 * a + 6 * f));
      strands[j]!.push(add(add(p, perp, r * Math.cos(a)), normal, r * 0.82 * Math.sin(a)));
    }
  }
  const n = points.length - 1;
  for (let j = 0; j < strands.length; j++) {
    const near = strands[j]!,
      far = strands[(j + 1) % strands.length]!;
    const paint = rind[Math.floor(noise(3 * j + seed) * rind.length)]!;
    s.tri(near[0]!, points[0]!, far[0]!, heart);
    s.tri(near[n]!, far[n]!, points[n]!, grey);
    for (let i = 1; i <= n; i++) s.quad(near[i - 1]!, far[i - 1]!, far[i]!, near[i]!, paint);
    if (j % 4 === 2) continue;
    const start = Math.floor(noise(j * seed) * n * 0.18);
    const finish = n - Math.floor(noise(j * seed + 47) * n * 0.14);
    const side = near.slice(start, finish + 1);
    const radius = side.map(
      (_, i) =>
        (base + ((end - base) * (i + start)) / n) *
        (0.081 + 0.089 * noise(seed + j * 2.1)) *
        (0.7 + 0.37 * noise(seed * 7 + i)),
    );
    radius[radius.length - 1] = 0.04;
    s.tube(side, radius, j % 3 === 0 ? ivory : j % 3 === 1 ? dry : split, 5);
  }
}

function fern(s: SiteTool, p: V, size: number, seed: number) {
  s.oval(p, [size * 0.73, size * 0.46, size * 0.42], rootFelt, 8, 4);
  for (let j = 0; j < 7; j++) {
    const k = j * 2.32 + seed,
      f = noise(k),
      c = Math.cos(k),
      u = Math.sin(k);
    const to = (t: number, l = 0): V =>
      add(p, [(c * t + u * l) * size, (u * t - c * l) * size, size * (t * (2.38 + 0.82 * f) - 2.02 * t * t)]);
    const end = 0.64 + 0.62 * f;
    s.tube(
      [p, to(0.28 * end), to(0.53 * end), to(0.84 * end), to(end)],
      [0.15, 0.12, 0.09, 0.065, 0.013],
      leaf[j % 5]!,
      4,
    );
    for (let i = 1; i <= 6; i++) {
      const a = end * (0.17 + 0.115 * i);
      for (const sign of [-1, 1]) {
        const v = sign * (0.09 + 0.13 * Math.sin(a * 3));
        const tip = add(to(a + 0.12, v), [0, 0, 0.34 * f]);
        const x = to(a),
          y = to(a + 0.07),
          z = to(a + 0.14, v * 0.75);
        s.tri(x, tip, y, leaf[(i + j) % 5]!);
        s.tri(y, tip, z, leaf[(i + j + 1) % 5]!);
      }
    }
  }
}

/** The island is a broken bed of slate and the root supporting its
 * crown is alive. Its oldest spar grew towards the drowned aqueduct. */
export function crown(s: SiteTool) {
  for (let j = 0; j < 9; j++) {
    const u = -106 + j * 13,
      front = Math.min(8, rootCanal(u) - 37);
    const count = Math.max(2, Math.ceil((front + 87) / 13));
    for (let i = 0; i < count; i++) {
      const k = 13.87 * i + j * 0.897;
      const v = -87 + ((front + 87) * i) / count,
        d = (front + 87) / count;
      const z = 50 + 4 * Math.sin(j * 0.38) + 6 * noise(k);
      const a: V = [u - 5, v, z - 4],
        b: V = [u + 10, v - 1, z - 1];
      const c: V = [u + 9, v + d + 3, z + 1],
        e: V = [u - 6, v + d, z - 3];
      flake(s, a, b, c, e, k, j % 3 ? ['slate', 0x444749] : ['slate', 0x525958], 5.8);
      if (noise(k * 4) < 0.34) fern(s, mix(b, c, 0.32), 2.9 + 1.5 * noise(k), k);
    }
  }

  // A triangular fan of long pressure fractures spans the lip of the
  // spillway. The heel of each tooth is buried in the slate or living wood.
  const seams: [V, V, number, number][] = [
    [[-9, -54, 46], [88, -52, 113], 14, 11],
    [[6, -38, 43], [65, -30, 105], 12.4, 10],
    [[-22, -27, 46], [43, -16, 96], 10.4, 8],
    [[-30, -71, 42], [43, -79, 90], 11.5, 9],
    [[-33, -54, 43], [7, -58, 83], 10, 9],
    [[-67, -68, 43], [-42, -65, 87], 8, 5.5],
    [[-55, -53, 42], [-8, -33, 77], 7.8, 5.1],
    [[-32, -11, 43], [4, -7, 79], 8, 7],
    [[-23, -4, 42], [-5, 7, 71], 6, 4.4],
    [[1, -76, 42], [27, -72, 73], 7, 6],
  ];
  seams.forEach(([base, tip, width, depth], i) => {
    const seed = 78 + 7.33 * i;
    blade(s, base, tip, width, depth, seed);
    const count = i < 5 ? 7 : 4;
    for (let j = 0; j < count; j++) {
      const c = seed + j * 5.18,
        side = j % 2 ? 1 : -1;
      const a = add(base, [(noise(c) - 0.5) * width, side * depth * 0.75, -0.6]);
      const b = add(mix(base, tip, 0.45 + noise(c + 24) * 0.42), [
        (noise(c + 3) - 0.5) * width,
        side * depth,
        noise(c + 12) * 6,
      ]);
      blade(s, a, b, width * (0.2 + 0.24 * noise(c)), depth * 0.41, c, [0.15, 1, -0.13]);
    }
  });
  const strands: [V[], number, number, number][] = [
    [
      [
        [-27, -8, 1],
        [-23, -4.37, 16],
        [-19, 1.07, 38],
        [-2, 10, 53],
        [25, -4, 69],
        [53, -23, 85],
        [77, -46, 100],
        [84, -52, 109],
      ],
      7.1,
      1.35,
      2.6,
    ],
    [
      [
        [18.49, -44, 2],
        [19.72, -38, 23],
        [20, -38, 47],
        [26, -43, 66],
        [51, -44, 79],
        [76, -51, 97],
        [85, -52, 109],
      ],
      7.2,
      1.54,
      -3.9,
    ],
    [
      [
        [10, 3.16, 2],
        [7.89, 7.4, 14],
        [7.58, 9, 39],
        [14, -6, 57],
        [35, -26, 73],
        [43, -28, 83],
      ],
      5.42,
      0.93,
      2.3,
    ],
    [
      [
        [-109, -81, 19],
        [-87, -84, 23],
        [-59, -80, 39],
        [-43, -72, 52],
        [-19, -69, 57],
        [21, -64, 70],
        [60, -57, 86],
        [75, -52, 97],
      ],
      8.85,
      2.1,
      -3.6,
    ],
    [
      [
        [-100, -67, 27],
        [-86, -65, 49],
        [-48, -52, 47],
        [-27, -43, 60],
        [0, -32, 62],
        [30, -27, 77],
        [57, -31, 97],
      ],
      8.54,
      1.8,
      3.4,
    ],
    [
      [
        [-65, -48, 20],
        [-52, -34, 36],
        [-37, -22, 43],
        [-32, -8, 50],
        [-17, -3, 55],
        [10, -9, 59],
        [25, -17, 75],
      ],
      5.48,
      1.73,
      -3.25,
    ],
    [
      [
        [-38, -86, 4],
        [-37, -83, 20],
        [-40, -84, 33],
        [-29, -82, 44],
        [-4, -78, 58],
        [19, -76, 63],
        [29, -71, 73],
      ],
      4.9,
      1.7,
      0.92,
    ],
    [
      [
        [-104, 17, 5],
        [-97, 20, 22],
        [-85, 43, 26],
        [-69, 55, 29],
        [-55, 65, 18],
        [-38, 76, 13],
      ],
      5.34,
      1.1,
      2.91,
    ],
  ];
  strands.forEach(([path, r, t, k], j) => trunk(s, path, r, t, k, j * 86.34 + 0.47));
  // The staff is bolted onto the prow between two surviving roots.
  // Strands cross the masonry joints, not the marked face of the gauge.
  for (let i = 0; i < 5; i++) {
    const line: V[] = [
      [17.77 + i * 1.27, -17 - i, 1.4],
      [16.37 + i * 1.58, -11 - i * 1.37, 14.63],
      [9.78 + i * 1.01, 9 - i * 2.35, 28],
      [10.94 + i * 0.79, 9 - i * 1.46, 40.2],
      [8.83 + i * 2.2, 7 - i, 50.38],
      [18.97 + i * 1.54, -3.07 - i * 1.51, 63.66],
      [36.7 + i, -14.3 - i * 2, 75.9],
    ];
    vine(s, line, 1.48, 1.14, 0.65, 86.47 * i, 2, i % 2 ? dry : grey, 3);
  }
  vine(
    s,
    [
      [-39, -18, 5],
      [-26, -2, 21],
      [-17, 6, 35],
      [-11, 11, 43],
      [-1, 15.6, 48.42],
      [14, 8, 57],
      [28, -7, 67],
    ],
    2.78,
    1.24,
    0.36,
    73.31,
    4,
    dry,
  );
  vine(
    s,
    [
      [-23, -3, 11],
      [-16, 7, 25],
      [-13, 10, 39],
      [-3, 16.3, 50.41],
      [16, 6, 58.3],
      [45, -17, 81.7],
      [64, -36, 91],
    ],
    1.77,
    0.6,
    -0.57,
    18.8,
    3,
    ivory,
  );
  const tips: V[] = [
    [75, -46, 99],
    [45, -25, 80],
    [14, -7, 62],
    [-51, -79, 44],
    [-14, -1, 46],
    [-76, -83, 34],
    [-41, -85, 37],
    [20, -46, 37],
  ];
  tips.forEach((point, i) => {
    const c = 46.11 + i * 8.27;
    const side = i < 3 || i === 4 ? 1 : -1;
    rosette(s, point, 1.93 + noise(c) * 2.69, c, side, 13.6);
    for (let j = 0; j < 4; j++) {
      const k = c + j * 6.413,
        off = (noise(k) * 2 - 1) * 2.6;
      const target = add(point, [off, side * 1.02, -11 * noise(k + 2) - 7]);
      const mid = add(mix(point, target, 0.22), [0.49, side * 1.72, 0]);
      vine(
        s,
        [point, mid, add(mix(point, target, 0.63), [-0.27, side * 1.1, 0]), target],
        0.48 + noise(k) * 0.42,
        0.03,
        0.57,
        k,
        1,
        j % 2 ? moss : bone,
        2,
      );
    }
  });
  // Water-polished mineral teeth at the foot of the open bank.
  for (let j = 0; j < 14; j++) {
    const c = 5.31 * j,
      f = noise(c * 3);
    const p: V = [18, -80 + 3.89 * j, 41 + 9 * f];
    if (f < 0.51) fern(s, add(p, [0.43, 0, 5]), 2.26 + f * 3, c);
    else {
      blade(s, p, add(p, [f * 16, 3.4, f * 17]), 2.8, 2.4, c);
      s.oval(p, [1.2, 1.7, 1.3], sap, 6, 4);
    }
  }
}
