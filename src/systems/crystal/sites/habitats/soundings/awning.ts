import type { SiteTool, V } from '@/systems/crystal/sites/design';
import {
  blend,
  bone,
  cable,
  flesh,
  hemp,
  line,
  offset,
  sail,
  tau,
  tow,
  vein,
  web,
  wine,
} from '@/systems/crystal/sites/soundings/shipyard';
import { H, brine, circle, mix, sine, skin } from './yard';

/** Height of the load-bearing film. The two lobes pull the whole
 * sheet down. Their hems and the flutes between seams sample this
 * same field, so the underside follows the outside even under load. */
function level(u: number, v: number) {
  const x = (u + 40) / 96,
    y = v / 64;
  const m = Math.hypot(u + 32, v - 48),
    a = Math.hypot(u - 49, v - 62);
  const b = Math.hypot(u + 33, v + 62),
    c = Math.hypot(u - 49, v + 62);
  const tension =
    17.1 * Math.exp(-m / 24) +
    11.62 * Math.exp(-a / 23.6) +
    2.97 * Math.exp(-b / 17.3) +
    4.92 * Math.exp(-c / 14.41);
  const slope = 53.04 + 6.21 * (1 - y * y) + 0.92 * Math.sin(x * 4.4 - y) - 1.08 * sine(x);
  const pleats =
    1.61 * Math.sin(13 * Math.atan2(v - 48, u + 32) + 0.035 * m) * Math.exp(-m / 41) +
    0.77 * Math.sin(10 * Math.atan2(v - 62, u - 49) - 0.07 * a) * Math.exp(-a / 31);
  const creases = 0.36 * Math.cos(0.45 * u + 0.088 * v) + 0.27 * Math.cos(0.31 * v + 0.071 * u);
  const one = Math.hypot((u - 10) / 16, (v + 12) / 18.8);
  const two = Math.hypot((u + 10) / 11.3, (v - 25) / 13.4);
  const load = 7.98 * Math.exp(-1.2 * one * one) + 6.44 * Math.exp(-1.43 * two * two);
  return Math.max(50.56, slope + tension + pleats + creases - load);
}

const sheet = (u: number, v: number, dh = 0): V => [u, v, level(u, v) + dh];
type UV = [number, number];

function canopy(s: SiteTool) {
  const us = 36,
    vs = 44;
  const grid = Array.from({ length: us + 1 }, (_, i) =>
    line(vs, (t) => sheet(-40 + (96 * i) / us, -64 + 128 * t)),
  );
  const thickness = 0.54;
  let before: V[] | undefined;
  for (const [i, top] of grid.entries()) {
    const lower = top.map((p) => offset(p, H, -thickness));
    if (i) {
      web(s, grid[i - 1]!, top, i % 4 === 0 ? skin : wine, false);
      web(s, lower, before!, i % 7 === 4 ? wine : skin, false);
      for (const j of [0, vs]) s.quad(grid[i - 1]![j]!, top[j]!, lower[j]!, before![j]!, vein);
    } else web(s, top, lower, vein, false);
    if (i === us) web(s, lower, top, vein, false);
    before = lower;
  }
  for (const j of [0, vs]) {
    const rim = grid.map((top) => top[j]!);
    s.tube(rim, 0.68, vein, 8);
    const lip = rim.map((p, i) => offset(p, [0, j === 0 ? 0.32 : -0.32, 0.31 + 0.09 * Math.sin(2 * i)]));
    s.tube(lip, 0.43, flesh, 6);
    for (const i of [2, 6, 10, 19, 26, 31, 34]) {
      const p = rim[i]!;
      const v = j === 0 ? -1 : 1;
      const u = p[0];
      const l = Math.min(p[2] - 49.47, 1.27 + 2.37 * Math.abs(Math.sin(u)));
      s.tube(
        [offset(p, [-0.64, 0, 0]), offset(p, [0, -0.28 * v, -l * 0.31]), offset(p, [0.12, -0.37 * v, -l])],
        [0.72, 0.46, 0.04],
        skin,
        6,
      );
    }
  }
  for (const i of [0, us]) {
    s.tube(grid[i]!, 0.72, vein, 8);
    s.tube(
      grid[i]!.map((p) => offset(p, [i === 0 ? 0.34 : -0.34, 0, 0.38])),
      0.46,
      brine,
      6,
    );
  }
}

function tendon(s: SiteTool, from: UV, to: UV, bend: number, size: number, under = false) {
  const [a, b] = from,
    [u, v] = to;
  const norm = Math.hypot(u - a, v - b);
  const t = (f: number): V => {
    const wobble = bend * sine(f) + 0.64 * Math.sin(f * tau * 1.71) * sine(f);
    const x = mix(a, u, f) - (wobble * (v - b)) / norm,
      y = mix(b, v, f) + (wobble * (u - a)) / norm;
    return sheet(x, y, mix(under ? -0.56 : 0.16, -0.285, Math.max(0, 1 - 11 * Math.min(f, 1 - f))));
  };
  const lead = line(Math.max(6, Math.ceil(norm / 3.51)), t);
  s.tube(
    lead,
    lead.map((_, j) => size * (0.25 + 0.75 * (1 - j / (lead.length - 1)) ** 0.71)),
    under ? vein : size > 0.53 ? vein : flesh,
    6,
  );
  if (size > 0.58) {
    const trim = lead.map((p, j) =>
      offset(p, [0.21, 0.31, j === 0 || j === lead.length - 1 ? -0.09 : 0.18 + 0.21 * Math.sin(j * 0.62)]),
    );
    s.tube(
      trim,
      trim.map((_, i) => mix(0.28, 0.08, i / (trim.length - 1))),
      skin,
      5,
    );
  }
}

/** A pendant blister, with a narrow adhered throat, an asymmetric
 * swelling and four converging tendons at the weighted pole. */
function bladder(s: SiteTool, u: number, v: number, w: number, drop: number) {
  const anchor = level(u, v);
  const len = Math.min(anchor - 49.56, drop);
  const fit = (r: number, t: number, a: number): V => [
    u + w * (Math.cos(a) * r + 0.21 * t * t),
    v + w * (Math.sin(a) * r * 0.84 - 0.24 * t),
    anchor - len * t + 0.15 * r * Math.cos(a * 3),
  ];
  const shape: UV[] = [
    [0.24, -0.058],
    [0.46, 0.17],
    [0.86, 0.41],
    [1, 0.63],
    [0.91, 0.77],
    [0.69, 0.9],
    [0.43, 0.97],
    [0.08, 1],
  ];
  const lines = shape.map(([r, t]) => circle(13, (a) => fit(r, t, a)));
  for (let i = 1; i < lines.length; i++) web(s, lines[i - 1]!, lines[i]!, i === 3 || i === 4 ? brine : skin);
  for (let i = 0; i < 5; i++) {
    const path = shape.map(([r, t]) => fit(r, i === 4 && t < 0 ? 0 : t, (tau * i) / 5 + 0.54 * t));
    s.tube(path, [0.21, 0.27, 0.18, 0.14, 0.12, 0.09, 0.061, 0.035], vein, 5);
  }
  const rim = lines[1]!;
  s.tube([...rim, rim[0]!], 0.22, flesh, 5, false);
}

function channels(s: SiteTool) {
  const mast: UV = [-32, 48],
    stem: UV = [49, 62],
    back: UV = [-33, -62],
    far: UV = [49, -62];
  const paths: [UV, UV, number, number][] = [
    [mast, [-38, -26], -2.2, 0.71],
    [mast, back, 8.7, 0.88],
    [mast, [-9, -62], 12.3, 0.72],
    [mast, [-21, -7], 1.3, 0.56],
    [mast, [-6, 10], 3.6, 0.56],
    [mast, [12, 4], 4, 0.8],
    [mast, [49, 7], -6.2, 0.74],
    [mast, stem, -10.71, 0.92],
    [mast, [23, 63], -0.4, 0.61],
    [back, [7, -30], -4.21, 0.73],
    [back, far, 12.84, 0.88],
    [back, [8, -49], -5.34, 0.49],
    [far, [29, -18], 3.46, 0.81],
    [far, [29, 1], 6.22, 0.64],
    [far, stem, 10.81, 0.84],
    [stem, [24, -13], 4.7, 0.71],
    [stem, [-9, 11], 2.1, 0.55],
    [stem, [4, 24], -5, 0.83],
    [stem, [52, 16], 0.34, 0.65],
    [[16, -28], [36, -57], -2.1, 0.48],
    [[-11, -8], [-23, -32], -1, 0.37],
    [[-28, 4], [-14, -15], 1.7, 0.36],
    [[37, 34], [14, 14], 1.67, 0.46],
    [[21, 44], [28, 61], -2.6, 0.34],
  ];
  for (const [a, b, r, w] of paths) {
    tendon(s, a, b, r, w);
    if (w > 0.68) tendon(s, a, b, r, w * 0.71, true);
  }
  // Loaded water pockets have a rolled compression edge and radiating
  // seams. Their deep lobes remain above the H48 playable envelope.
  for (const [u, v, a, b] of [
    [10, -12, 16, 18.8],
    [-10, 25, 11.3, 13.4],
  ] as const) {
    for (const f of [0.74, 1.08]) {
      const rim = line(28, (t) =>
        sheet(u + a * f * Math.cos(t * tau), v + b * f * Math.sin(t * tau), f === 0.74 ? -0.54 : 0.12),
      );
      s.tube(rim, f === 0.74 ? 0.32 : 0.48, f === 0.74 ? flesh : vein, 6, false);
    }
    for (let i = 0; i < 7; i++) {
      const q = (i * tau) / 7;
      tendon(
        s,
        [u + a * 1.07 * Math.cos(q), v + b * 1.07 * Math.sin(q)],
        [u + 0.34 * a * Math.cos(q - 0.53), v + 0.34 * b * Math.sin(q - 0.53)],
        0.7,
        0.33,
        true,
      );
    }
  }
  for (const [x, y, w, h] of [
    [-21, 61, 2.16, 6.1],
    [-13, 62.1, 1.42, 4.55],
    [-4, 61.35, 2.89, 7.4],
    [1.12, 61.92, 1.28, 4.01],
    [18, 62.2, 1.94, 4.2],
    [35, 61, 2.54, 6.4],
    [39, 60.7, 1.37, 3.11],
    [-36, -22, 3.27, 7.7],
    [-37.3, -14.41, 2.26, 6.1],
    [51, -27, 2.6, 5.82],
    [33, 23, 3.68, 7.46],
    [31, 29, 1.63, 5.73],
    [-22.7, -32, 2.74, 6.36],
    [1, -38, 2.69, 6.1],
  ] as const)
    bladder(s, x, y, w, h);
}

/** Scalloped, torn selvage beneath the live eaves. Each tear is
 * confined to the lower fringe, below the continuous bearing surface. */
function selvage(s: SiteTool) {
  for (const side of [-1, 1]) {
    const x0 = side > 0 ? -29.8 : -31.4;
    const x1 = side > 0 ? 40.3 : 43.6;
    const edge = (x: number, t: number): V => {
      const u = mix(x0, x1, x);
      const z = level(u, side * 64);
      const fold = 0.51 + 0.49 * Math.sin(Math.PI * 8.2 * x + 0.37 * side) ** 2;
      const l = Math.min(z - 49.74, (2.6 + 4.31 * fold) * (side > 0 ? 1 : 0.79));
      const front = t * (0.54 + 0.87 * Math.sin(23 * x + 1.3 * side));
      return [u, side * (64 - 0.48 + front), z - 0.15 - l * t];
    };
    sail(
      s,
      26,
      2,
      edge,
      [
        [1, 1],
        [5, 1],
        [7, 1],
        [11, 1],
        [14, 1],
        [19, 1],
        [21, 1],
        [23, 1],
      ],
      0.21,
      true,
    );
    s.tube(
      line(32, (t) => edge(t, 1)),
      0.24,
      flesh,
      5,
    );
    for (const x of [0.1, 0.26, 0.46, 0.67, 0.81]) {
      const p = edge(x, 0.02),
        q = edge(x, 0.73),
        r = edge(x + 0.07, 0.09);
      s.tube([p, q, r], [0.24, 0.51, 0.12], vein, 5);
    }
  }
  const mast: V = [-32, 48, 71.26],
    tip: V = [49, 62, 64.15];
  const brace = (x: number): V =>
    offset(blend(mast, tip, x), [0.61 * sine(x), -0.22 * sine(x), -7.64 * sine(x)]);
  s.tube(line(29, brace), 0.49, hemp, 6);
  for (const f of [0.08, 0.27, 0.41, 0.68, 0.87]) {
    const p = brace(f),
      q = sheet(p[0] + 1.61, p[1] + 0.4);
    s.tube([p, q], [0.36, 0.49], tow, 6);
  }
  // A pair of heavy sacs seen from the lower entry. The top of the
  // large central pool dimples deeply between its carrying ribs.
  bladder(s, -18.71, 10.1, 3.46, 9.77);
  bladder(s, 11.41, 33.4, 3.31, 8.48);
  bladder(s, 24.5, -41.5, 3.01, 8.41);
}

function stays(s: SiteTool) {
  const wires: [V, UV][] = [
    [
      [-32, 48, 71.24],
      [-39, 58],
    ],
    [
      [-32, 48, 70.74],
      [-27, 63],
    ],
    [
      [-32, 48, 71.21],
      [-39, 29],
    ],
    [
      [-32, 48, 72.2],
      [-7, 51],
    ],
    [
      [48, 62, 64.13],
      [54, 58],
    ],
    [
      [48, 62, 63.19],
      [38, 56],
    ],
    [
      [-33, -62, 54.9],
      [-39, -57],
    ],
    [
      [49, -62, 57.31],
      [46, -56],
    ],
  ];
  for (const [a, b] of wires) {
    const p = sheet(...b);
    const points = line(12, (t) => offset(blend(a, p, t), H, -0.77 * sine(t)));
    cable(s, points, 0.61, H, 7.93);
    s.oval(p, [0.85, 0.92, 0.53], bone, 7, 4);
  }
  // The snapped boom keeps only a ragged pennant. Nothing over the aft
  // chamber can take rain: the bearing sheet starts at U=-40.
  const rope = (t: number): V => [
    mix(-67.21, -32, t),
    mix(-58.96, 48, t),
    mix(59.46, 71.68, t) - 8.66 * sine(t),
  ];
  s.tube(line(29, rope), 0.57, hemp, 6);
  s.tube(
    line(29, (t) => offset(rope(t), [0.59, 0.34, 0.41 - 0.67 * sine(t)])),
    0.34,
    tow,
    5,
  );
  sail(
    s,
    17,
    3,
    (x, y) => {
      const a = rope(x);
      const width = (0.27 + 0.73 * sine(x)) * (0.68 + 0.18 * Math.sin(6.82 * x) + 0.15 * Math.cos(16 * x));
      const drop = Math.min(a[2] - 49.41, width * (5.45 + 2.31 * Math.cos(23.6 * x)));
      return offset(a, [-0.37 * y + 1.08 * width * sine(y), 0.15 * y, -drop * y]);
    },
    [
      [1, 1],
      [3, 1],
      [9, 1],
      [11, 1],
      [12, 1],
      [13, 2],
    ],
    0.24,
    true,
  );
  for (const t of [0.11, 0.24, 0.52, 0.83]) {
    const a = rope(t);
    s.tube(
      [a, offset(a, [0.18, -0.29, -2.1]), offset(a, [0.54, 0.21, -Math.min(6, a[2] - 49.37)])],
      [0.38, 0.29, 0.04],
      wine,
      5,
    );
  }
}

export function awning(s: SiteTool) {
  canopy(s);
  channels(s);
  selvage(s);
  stays(s);
}
