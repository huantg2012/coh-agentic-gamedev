import type { SiteTool, V } from '@/systems/crystal/sites/design';
import {
  barnacle,
  crest,
  flesh,
  line,
  offset,
  oyster,
  root,
  vein,
  web,
  wine,
} from '@/systems/crystal/sites/soundings/shipyard';
import { crust, tooth } from '@/systems/crystal/sites/soundings/calcification';
import { H, calcite, exterior, mix, sine, unit, type Skin } from './yard';

type Fan = [station: number, height: number, length: number, halfWidth: number, rake: number];
type Point = [number, number];

function colony(s: SiteTool, k: Skin, patch: Fan[], facing: number) {
  const side = k.normal[1] || k.normal[0];
  const yaw = Math.atan2(k.normal[0], k.normal[1]) + (facing < 0 ? Math.PI : 0);
  for (const [i, [x, h, l, w, a]] of patch.entries()) {
    const phase = Math.sin(x * 0.64 + h * 0.48);
    const p = k.at(x, h, 0.1 * facing);
    const depth = facing < 0 ? 0.58 : 0.74;
    oyster(s, p, l, w, a, yaw + 0.08 * phase, depth);
    if (l > 7) {
      // A second valve tucks against the curled underside and peels
      // away on the higher end. The hinge stays buried in the wale.
      const q = k.at(x - 0.91, h - 0.67, 0.06);
      oyster(s, q, l * 0.8, w * 0.94, a + 0.14, yaw - 0.05 * phase, 0.93);
    }
    if (i % 3 === 1) {
      const axis = unit(offset(H, k.normal, 1.31 * facing));
      barnacle(s, k.at(x + 0.61, h + 0.25, 1.07 * facing), l * 0.21, axis);
      barnacle(s, k.at(x - 0.91, h - 0.28, 0.77 * facing), l * 0.13, axis);
    }
    if (i % 2 === 0 && h > 7) {
      const p = k.at(x - 0.74, h + 0.41, 0.93 * facing);
      tooth(s, p, 0.68, Math.min(h - 1.63, 2.9 + 4.32 * Math.abs(phase)), side * 0.18);
    }
  }
}

function tideMark(s: SiteTool, k: Skin, points: Point[], size: number, d = 0) {
  for (let i = 1; i < points.length; i++) {
    const [a, h] = points[i - 1]!,
      [b, z] = points[i]!;
    const n = Math.ceil((b - a) * 1.3);
    const body: V[] = [],
      fold: V[] = [],
      spurs: V[] = [],
      lip: V[] = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        x = mix(a, b, t),
        y = mix(h, z, t),
        w = size * (0.54 + 0.46 * sine(t));
      const k1 = Math.sin(1.63 * x),
        k2 = Math.cos(x * 3.86 + y * 0.33);
      const drip = 1.21 * Math.max(0, k2) ** 4 + 0.44 * Math.max(0, k1);
      body.push(k.at(x, y + w * (0.44 + 0.15 * k1), d - 0.2));
      fold.push(k.at(x, y + w * (0.31 + 0.17 * k2), d + w * 0.68));
      lip.push(k.at(x, y + w * (0.094 * k2), d + w * (0.79 + 0.13 * k1)));
      spurs.push(k.at(x, Math.max(0.09, y - w * (0.24 + drip)), d + w * 0.31));
    }
    web(s, body, fold, calcite, false);
    web(s, fold, lip, crest, false);
    web(s, lip, spurs, root, false);
    if (i % 2 === 0) s.tube(lip, 0.21, calcite, 5);
  }
}

function sinews(s: SiteTool, k: Skin, x: number, width: number, h: number) {
  // A stranded holdfast climbs out of the tide line. Branches share
  // vertices at the crotch, then disappear separately beneath planks.
  const scale = 0.77 + 0.22 * Math.abs(Math.sin(x * 0.55));
  const root = (t: number, sign: number) => {
    const z = 0.25 + t * h;
    const dx = sign * width * 0.5 * ((1 - t) ** 2.78 + 0.09) + 0.068 * width * Math.sin(t * 5.1 + x);
    const fork = Math.min(1, t * 1.5) * Math.max(0, t - 0.67) * width;
    return k.at(x + dx + fork * 0.13, z, 0.01 + scale * (1 - t) ** 1.21 * (1 + 0.35 * Math.cos(x + t * 6)));
  };
  const stem = line(7, (t) =>
    k.at(x + 0.057 * width * Math.sin(5.1 * t + x), 0.37 + t * h, 0.02 + scale * (1 - t) ** 0.88 * 2.46),
  );
  const a = line(7, (t) => root(t, -1)),
    b = line(7, (t) => root(t, 1));
  web(s, a, stem, wine, false);
  web(s, stem, b, vein, false);
  for (const q of [a, b]) s.tube(q, [0.23, 0.37, 0.34, 0.23, 0.19, 0.16, 0.14, 0.05], flesh, 5);
  s.tube(stem, [0.33, 0.79, 0.76, 0.62, 0.54, 0.46, 0.37, 0.17], wine, 6);
  const side = Math.cos(x) > 0.0 ? 1 : -1;
  s.tube(
    [stem[3]!, k.at(x + side * 1.74, h * 0.63, 1.07), k.at(x + side * width * 0.38, h * 0.95, 0.07)],
    [0.61, 0.49, 0.17],
    vein,
    6,
  );
}

function wash(s: SiteTool, k: Skin, points: Point[], side = 1) {
  for (const [i, [x, h]] of points.entries()) {
    const r = 1.16 + 0.49 * Math.sin(0.623 * x);
    const axis = unit(offset(k.normal, H, 0.69));
    const p = k.at(x, h, 0.14 * side);
    crust(
      s,
      p,
      offset([0, 0, 0], k.axis, r * 2.35),
      offset([0, 0, 0], H, r * 0.87),
      offset([0, 0, 0], k.normal, r * 1.3),
    );
    const q = k.at(x + 0.91, h + 0.81, r * 0.51);
    barnacle(s, q, r, axis);
    if (i % 2 === 0) {
      barnacle(s, k.at(x - 0.71, h + 0.52, 0.69), r * 0.66, axis);
      barnacle(s, k.at(x + 1.77, h - 0.07, 0.53), r * 0.57, axis);
    }
  }
}

function sunward(s: SiteTool) {
  const k = exterior(1);
  for (const [x, w, h] of [
    [-16, 10, 7],
    [-5, 13, 8],
    [18, 12, 12],
    [27, 15, 13.81],
    [36, 15, 16.24],
    [45, 18, 17.41],
    [62, 17, 21],
    [72, 13, 13.7],
    [87, 16, 19.8],
    [99, 17, 21.41],
  ] as const)
    sinews(s, k, x, w, h);
  tideMark(
    s,
    k,
    [
      [-23, 2.33],
      [-9, 3.76],
      [2, 4.08],
      [17, 6.21],
      [26, 8.56],
      [42, 12.54],
      [54, 18],
      [67, 24.32],
      [78, 31.23],
      [91, 39.14],
      [106, 47.2],
    ],
    2.06,
  );
  colony(
    s,
    k,
    [
      [12, 3.13, 4.1, 4.74, -0.15],
      [18, 4.3, 5.35, 6.15, -0.1],
      [25.83, 5.81, 4.9, 6.7, -0.28],
      [32.4, 7.5, 6.86, 7.74, -0.27],
      [41, 10.61, 5.17, 6.49, -0.39],
      [47.32, 13, 8.16, 7.1, -0.23],
      [53.84, 15.52, 7.83, 7.8, -0.41],
      [63.7, 21.27, 5.84, 6.41, -0.16],
      [70.41, 24.35, 10.47, 10, -0.31],
      [78.37, 29.94, 8.1, 7.43, -0.39],
      [84.1, 34.52, 9.43, 8.41, -0.27],
      [91.34, 37.16, 8.11, 6.73, -0.37],
      [98.76, 42.65, 5.72, 5.71, -0.32],
      [105.3, 46.15, 5.24, 4.86, -0.44],
      [53.64, 11.38, 3.64, 4.47, -0.2],
      [62.1, 14.23, 4.83, 5.93, -0.26],
      [73.79, 16.95, 5.08, 5.83, -0.45],
      [80.66, 20.24, 6.89, 6.29, -0.15],
      [88.4, 25.51, 5.11, 4.87, -0.28],
      [99.42, 31.26, 5.49, 5.28, -0.46],
    ],
    1,
  );
  wash(s, k, [
    [-20, 2.43],
    [-12, 8.7],
    [-7, 2.45],
    [4, 2.35],
    [9, 12.81],
    [36, 2.26],
    [43, 3.02],
    [51.8, 2.02],
    [56.6, 3.4],
    [71, 61.28],
    [60.4, 56.14],
    [81, 65.24],
    [93, 72.72],
  ]);
  const n: V = [0, 1, 0];
  for (const [x, z, h] of [
    [27.4, 29, 5],
    [42, 51, 6.5],
    [57, 56, 4],
    [67.4, 59, 5],
    [78, 64, 7],
    [80.68, 66, 3.71],
  ] as const) {
    const p = k.at(x, z, 0.43);
    tooth(s, p, 0.71, h, 0.42);
    crust(s, p, [2.18, 0, 0.71], [0, 0, 0.64], n);
  }
  colony(
    s,
    k,
    [
      [-114, 6.6, 5.48, 4, -0.37],
      [-110, 9.1, 6.71, 4.12, -0.26],
      [-108, 12.74, 4.35, 3.38, -0.47],
    ],
    1,
  );
  tideMark(
    s,
    k,
    [
      [-115, 6.1],
      [-111, 10.1],
      [-105, 15.2],
    ],
    1.86,
  );
  sinews(s, k, -109.7, 6.71, 12.87);
  // Torn secondary tissue catches on the lower run of the rail.
  const veins: V[] = [],
    edges: V[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18,
      x = 19 + 51 * t,
      y = 6.54 + 4.87 * t + 21.69 * t * t;
    veins.push(k.at(x, y, 0.4 + 1.23 * sine(t)));
    edges.push(k.at(x + 2.11 * t, y + 2.2 + 4.33 * sine(t) + 2.18 * Math.sin(t * 19), 0.48));
  }
  web(s, veins, edges, wine, false);
  s.tube(edges, 0.43, flesh, 5);
}

function shadow(s: SiteTool) {
  const k = exterior(-1);
  for (const [x, w, h] of [
    [-107, 7, 12],
    [-98, 13, 8],
    [-84, 13, 13],
    [-71, 16, 11],
    [-47, 18, 8],
    [-34, 16, 14],
    [-25, 12, 12],
    [-8, 13, 17],
    [4, 17, 16],
    [26, 22, 23],
    [37, 16, 18],
    [48, 10, 22],
  ] as const)
    sinews(s, k, x, w, h);
  tideMark(
    s,
    k,
    [
      [-109, 6.44],
      [-94, 8.13],
      [-82, 6.8],
      [-68, 7.63],
      [-53, 7.12],
      [-32, 9.86],
      [-16, 11.7],
      [-3, 13.65],
      [12, 16.3],
      [24, 19.37],
      [38, 23.55],
      [55, 31.23],
    ],
    2.03,
  );
  colony(
    s,
    k,
    [
      [-106.4, 5.94, 4.47, 4.71, 0.17],
      [-85, 5.7, 4.5, 5.9, 0.14],
      [-76, 6, 6.11, 6.55, 0.18],
      [-68, 6.7, 4.4, 3.78, 0.17],
      [-42, 6.34, 6.37, 5.72, 0.16],
      [-32, 7.5, 6.22, 7.56, 0.17],
      [-24, 8.1, 5.14, 4.92, 0.13],
      [-11.75, 9.81, 6.8, 7.78, 0.11],
      [-3, 11.14, 7.89, 7.65, 0.18],
      [10, 14, 8.27, 9.58, 0.21],
      [23, 17.93, 7.61, 8.23, 0.19],
      [32, 21.1, 7.21, 8.82, 0.31],
      [42, 25.88, 8.61, 6.9, 0.24],
      [48, 28.7, 5.47, 4.67, 0.23],
      [29.93, 11.77, 5.38, 5.18, 0.24],
      [38, 16.61, 5.76, 5.84, 0.23],
      [46.73, 19.63, 5.41, 4.71, 0.31],
    ],
    1,
  );
  wash(s, k, [
    [-101, 2.47],
    [-56, 2.15],
    [-51.41, 2.81],
    [-69.2, 44.91],
    [-63.24, 46.63],
    [-33.42, 48.83],
    [5, 48.31],
    [17, 3.01],
    [21, 2.01],
    [43, 10.89],
    [50, 4.11],
  ]);
  // The far lining is the first surface visible through the main tear.
  // This band is smaller and grows inward, between the heel knees.
  for (const [x, z] of [
    [-96.4, 4.2],
    [-91, 5.3],
    [-73, 6.3],
    [-68, 7.11],
    [-62, 7.83],
    [-48, 6.41],
    [-39, 7.29],
    [-7, 5.88],
    [6.61, 7.14],
    [12, 8.4],
    [25.7, 8.76],
  ] as Point[]) {
    const p = k.at(x, z, -4.84);
    oyster(s, p, 3.54, 3.66, -0.21, 0, 0.66);
    barnacle(s, p, 0.92, [0, 0.8, 1]);
  }
}

function ends(s: SiteTool) {
  const k = exterior(1, true);
  for (const v of [-60, -43, -27, -16, -8, 4, 14, 23, 36, 56.45, 63.4])
    sinews(s, k, v, 10.41 + 2 * Math.sin(v), 10.34 + 6.7 * Math.sin(v * 0.24));
  tideMark(
    s,
    k,
    [
      [-64, 7],
      [-53, 12.31],
      [-34, 13.27],
      [-18, 17.3],
      [-4, 25.6],
      [12, 22.2],
      [27, 14.91],
      [43, 12.9],
      [63, 8.28],
    ],
    1.8,
  );
  colony(
    s,
    k,
    [
      [-61.7, 7.73, 5.2, 4.83, 0.17],
      [-53.57, 9.12, 4.6, 5.71, 0.28],
      [-41.34, 11.1, 6.28, 6.89, 0.23],
      [-31.2, 12.2, 6.41, 6.74, 0.36],
      [-22.77, 15.38, 5.77, 6.34, 0.23],
      [-15.52, 18.73, 6.21, 5.76, 0.44],
      [11.7, 22.32, 4.63, 4.25, -0.51],
      [18, 17.34, 6.17, 6.4, -0.31],
      [26, 14.31, 6.64, 6.44, -0.4],
      [33.7, 12.31, 5.23, 5.78, -0.34],
      [43, 9.18, 6.18, 5.64, -0.21],
      [59.1, 8.47, 5.41, 5.3, -0.21],
    ],
    1,
  );
  wash(s, k, [
    [-55.45, 2.48],
    [-34, 3.52],
    [-25.2, 72.9],
    [24.3, 2.88],
    [45.56, 2.74],
    [53.24, 4.42],
  ]);
  const a = exterior(-1, true);
  colony(
    s,
    a,
    [
      [43, 7.6, 4.6, 5.2, 0.42],
      [29, 6.84, 5.32, 6.49, 0.29],
      [37.61, 8, 6.5, 6.83, 0.43],
      [51.6, 12.3, 6.74, 5.15, 0.31],
    ],
    1,
  );
  tideMark(
    s,
    a,
    [
      [19, 3.2],
      [31, 6.11],
      [47, 9.8],
      [61, 14.7],
    ],
    1.77,
  );
  for (const v of [22, 32, 47, 56]) sinews(s, a, v, 11.4, 12.2);
}

export function reefs(s: SiteTool) {
  sunward(s);
  shadow(s);
  ends(s);
}
