import {
  type Tool,
  type V,
  type P,
  pt,
  PI,
  cos,
  sin,
  both,
  bronze,
  oxide,
  pale,
  iron,
  tile,
  arc,
  band,
  bolt,
  debris,
  shift,
} from './bench';
const wet: P = ['bark', 0x655042],
  silver: P = ['bark', 0xb8ab91],
  shadow: P = ['slate', 0x44464a],
  lichen: P = ['moss', 0x85804a];
/** Splitting plane follows the shear of the exposed seam. A pinched tip
 * grows out of a much wider heel. Never put the glass in the bedding. */
export function outcrop(s: Tool, f: Tool) {
  const scales: P[] = [shadow, ['slate', 0x676865], ['stone', 0x565550], ['slate', 0x464e51]];
  function flake(x: number, y: number, z: number, d: number, v: number, r: number, i: number, glass = false) {
    const section = (t: number, w: number, h: number): V[] => {
      const u = x - (1 - t) * d,
        a = y + v * (1 - t) + sin(t * 4 + i) * 0.28,
        b = z * t + h;
      return [
        [u - r * 0.09, a + w * 0.78, b - 1.1 * w],
        [u + w * 0.33, a + w, b - 0.33 * w],
        [u, a + w * 0.79, b],
        [u - w * 0.16, a - 0.23 * w, b + 0.21 * w],
        [u, a - w * 0.91, b - 0.24 * w],
        [u, a - w, b - 1.53 * w],
        [u, a - 0.21 * w, b - 1.79 * w],
      ];
    };
    // Reversing the lower contour keeps the broad split face on top.
    const p = glass ? (['jade', 0x358e7e] as P) : scales[i % 4]!;
    band(
      s,
      [
        section(0, r * 0.62, -2.1),
        section(0.22, r * 0.83, 0.79 + 0.41 * sin(i * 3.67)),
        section(0.38, r, 1.34),
        section(0.58, r * 0.92, 0.3 + 0.44 * cos(i)),
        section(0.77, r * 0.72, -0.52),
        section(1, 0.06, 0),
      ],
      p,
      glass ? ['jade', 0x93d8b1] : scales[(i + 1) % 4],
    );
  }
  for (let i = 0; i < 19; i++) {
    const v = sin(i * 2.47) * 10.3;
    const z = 21.43 - 1.09 * Math.abs(v) - (i % 4);
    flake(13 + 7 * sin(i * 3.44), v, z, 30 + (i % 5), -v * 0.34, 3.64 + 0.65 * sin(i * 13), i);
  }
  flake(20, 4, 21.83, 35, 1, 3.31, 3, true);
  flake(19.2, 5.52, 20.19, 34, 0, 1.68, 5, true);
  flake(11, -7.78, 13.2, 24, 1, 1.43, 8, true);
  for (let i = 0; i < 10; i++) flake(17 * sin(i * 3.77) + 3, 11 * sin(i * 2.18), 3.2 + (i % 4), 8, 1, 2.6, i);
  const tendon = (p: V[], r: number[], wood: P) => {
    f.tube(p, r, wood, 9);
    for (let k = 0; k < 4; k++) {
      f.tube(
        p.map(([x, y, z], i) => [
          x + r[i]! * 0.83 * cos(k + i * 0.9),
          y + r[i]! * 0.93 * sin(k * 2 + i * 0.54),
          z + 0.77 * r[i]! * cos(k * 2 + i * 0.54),
        ]),
        r.map((v) => v * 0.28),
        k % 3 ? silver : wet,
        5,
      );
    }
  };
  tendon(
    [
      [-20, 11, -2],
      [-17, 11, 3],
      [-14, 10, 7],
      [-10, 10.1, 10],
      [-7, 9, 11.6],
      [-2, 9, 12.2],
      [5, 8.4, 14.69],
      [9, 6.1, 16.2],
      [14, 5.8, 19.4],
    ],
    [1.12, 1.78, 1.61, 2, 1.48, 1.17, 0.88, 0.45, 0.04],
    silver,
  );
  tendon(
    [
      [-10, 10, 10],
      [-11, 11.8, 7],
      [-9.5, 13.4, 4.9],
      [-5, 14, 2],
      [0, 13.7, -0.7],
    ],
    [1, 0.91, 0.71, 0.56, 0.08],
    silver,
  );
  tendon(
    [
      [-15, 11, 4],
      [-19, 7, 6],
      [-17, 1, 9.5],
      [-12, -6, 11],
      [-7, -8, 10.81],
      [2, -10, 9],
      [7, -12, 5.3],
      [13, -14, -1],
    ],
    [0.66, 0.8, 1.16, 1.47, 1.51, 1.27, 1, 0.7],
    wet,
  );
  for (let i = 0; i < 9; i++) {
    const a = i * 2.48;
    const u = -10 + 4 * sin(a),
      v = 10 + 1.1 * cos(a);
    const x = 4 + 1.34 * i;
    f.tube(
      [
        [u, v, 10],
        [u + 1, v + 1.1, 8.8 + cos(a)],
        [u + 3, v + 1.35, 7.5],
        [u + x * 0.54, 12.2 + 1.41 * sin(a * 1.7), 5.22],
        [u + x * 0.76, 13, 4.22 + 1.28 * sin(a)],
        [u + x, 11.3 + 2.2 * cos(a), 2.28],
        [u + x + 3.12, 10.9, -0.68],
      ],
      [0.38, 0.41, 0.35, 0.32, 0.23, 0.18, 0.03],
      i % 3 ? wet : silver,
      5,
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 1.77,
      x = -14 + sin(a) * 2,
      v = 5 + 3.3 * cos(a);
    f.tube(
      [
        [x, v, 8],
        [x - 1.4, v - 1, 6.55],
        [x - 3, v - 1.31, 3.8],
        [x - 6, v - 1.55, -0.93],
      ],
      [0.55, 0.56, 0.39, 0.08],
      i % 3 ? wet : silver,
      6,
    );
  }
  for (let i = 0; i < 39; i++) {
    const a = i * 3.13 + i * 0.28;
    debris(
      f,
      [sin(a) * 17 - 3, cos(a) * 12, 0.41 + sin(i) * 0.34],
      0.34 + (i % 7) * 0.21,
      i,
      i % 5 ? scales[i % 4]! : lichen,
    );
  }
  for (const [x, y, z] of [
    [-16, 10, 5],
    [-9, 10, 11],
    [-11, -8, 10],
    [4, 10, 1],
  ] as V[])
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4,
        h = 0.68 + (k % 4) * 0.28;
      const tip: V = [x + cos(a) * h * 1.36, y + sin(a) * h, z + h];
      f.tube(
        [[x, y, z - 0.5], tip, shift(tip, -0.36)],
        [0.05, 0.27, 0.04],
        k % 2 ? lichen : ['moss', 0xb19c60],
        5,
      );
    }
}
/** A shallow enamel channel feeds two half-round trash screens. */
export function cradle(s: Tool, f: Tool) {
  const enamel: P = ['ceramic', 0x548988],
    grate: P = ['iron', 0x91846f];
  s.box([0, 0, 0.2], [12.8, 11, 1.06], enamel, 0.27);
  for (const d of both) {
    const x = d * 6,
      a = ((d - 1) * PI) / 2;
    const bed = (r: number, t: number, z: number) => pt(a + t, r, z, x);
    for (let i = -5; i < 5; i++) {
      const b = i * 0.314;
      tile(s, a + b, a + b + 0.315, 4.58, 9, -0.52, 0.33, iron, 0.07, x);
      tile(s, a + b + 0.01, a + b + 0.31, 8.46, 9.4, -0.38, 1.87 + (i % 2) * 0.13, oxide, 0.13, x);
      tile(s, a + b, a + b + 0.315, 4.31, 5.09, 0.14, 2.06, bronze, 0.07, x);
      for (let j = 0; j < 2; j++) {
        const t = b + 0.07 + j * 0.153;
        s.beam(bed(4.91, t, 1.63), bed(8.64, t, 1.52), 0.39, 0.52, grate, 0.08);
      }
      if (i % 2 === 0) {
        const p = bed(8.99, b, 2.11);
        f.beam(bed(7.8, b, 2.01), bed(9.61, b, 2.01), 0.76, 0.22, bronze, 0.07);
        bolt(f, p, 0.26, iron);
      }
    }
    for (let i = 0; i < 18; i++) {
      const b = a - PI / 2 + (PI * i) / 18;
      const y = 4.63,
        h = 1.82 + 0.25 * sin(i * 5);
      s.quad(
        pt(b, 2.97, 0.53, x),
        pt(b, y, h, x),
        pt(b + 0.175, y, h, x),
        pt(b + 0.175, 2.97, 0.53, x),
        enamel,
      );
    }
    for (const r of [5.1, 8.35]) f.tube(arc(a - 1.56, a + 1.56, r, 1.92, 24, x), 0.12, bronze, 5);
    s.box([0, d * 5.31, 1.04], [12.3, 1, 1.71], iron, 0.14);
    s.box([0, d * 4.52, 1.22], [12, 0.83, 1.3], enamel, 0.23);
    f.tube(
      [
        [-6.1, 5.82 * d, 1.85],
        [6.1, 5.82 * d, 1.85],
      ],
      0.19,
      oxide,
      7,
    );
    for (const q of both) {
      f.box([q * 4.1, 5.33 * d, 1.53], [1.17, 2.15, 2.6], bronze, 0.15);
      bolt(f, [q * 4.1, 5.39 * d, 2.83], 0.34);
    }
  }
  f.tube(
    [
      [-8, -6, 0.3],
      [-6, -7.21, 1.8],
      [4, -7.21, 2],
      [8, -6, 1.1],
    ],
    0.44,
    oxide,
    7,
  );
  for (let i = 0; i < 5; i++)
    f.tube(
      [
        [-5, 6, 0.4],
        [-9, 5.5, 1.87],
        [-11, 6, 2.34],
        [-12 + i * 0.42, 7.51, 0.8],
        [-13 + i * 0.62, 8.5, 0],
      ],
      [0.16, 0.23, 0.18, 0.12, 0.04],
      i % 2 ? wet : silver,
      5,
    );
}
export function apron(s: Tool, f: Tool) {
  const wood: P[] = [
    ['wood', 0x76614d],
    ['wood', 0x806853],
    ['wood', 0x635443],
  ];
  for (const d of both) {
    const a = (d * PI) / 2 + 0.24,
      b = a + PI - 0.48;
    for (let i = 0; i < 18; i++) {
      const p = a + ((b - a) * i) / 18,
        q = p + (b - a) / 18;
      tile(s, p + 0.003, q - 0.003, 14, 24.7, -1.96, 1.35 + 0.05 * sin(i * 4), wood[i % 3]!, 0.12);
      tile(
        f,
        p + 0.004,
        q - 0.004,
        21.79,
        24.29,
        1.27,
        1.65,
        i === 3 || i === 12 ? ['ceramic', 0xa34730] : pale,
      );
      for (let j = 0; j < 4; j++) {
        const angle = p + (q - p) * (j + 0.4) * 0.25;
        f.beam(pt(angle, j ? 23.45 : 22.48, 1.68), pt(angle, 24.15, 1.68), 0.118, 0.064, iron);
      }
      bolt(f, pt((p + q) * 0.5, 15.43, 1.4), 0.19, bronze);
    }
    for (const r of [14, 21.51, 24.77]) {
      f.tube(arc(a, b, r, 1.56, 42), 0.236, oxide, 6);
      f.tube(arc(a, b, r, 1.76, 42), 0.093, bronze, 5);
    }
    for (const t of [a, b]) {
      s.beam(pt(t, 13.62, 0.4), pt(t, 25.13, 0.4), 1.03, 2.98, iron, 0.16);
      for (const r of [14.42, 23.93]) bolt(f, pt(t, r, 1.9), 0.32);
    }
    for (const t of [a + 0.482, b - 0.482]) {
      const p = pt(t, 22.9, 1.54),
        u = (r: number, h: number) => pt(t, r, h);
      f.box(p, [3.18, 3.18, 0.79], iron, 0.14);
      f.tube(
        [
          u(22.9, 1.64),
          u(22.9, 5.19),
          u(22.62, 6.13),
          u(22.06, 6.43),
          u(20.23, 6.43),
          u(19.94, 6.12),
          u(19.94, 5.53),
        ],
        0.45,
        oxide,
        10,
      );
      for (const [y, r] of [
        [2.18, 1.18],
        [3.1, 0.71],
        [4.97, 0.66],
      ] as const)
        f.tube([u(22.9, y - 0.22), u(22.9, y + 0.17)], r, bronze, 10);
      f.tube([u(19.94, 5.42), u(19.94, 5.71)], 0.58, bronze, 10);
      f.tube([u(19.94, 5.38), u(19.94, 5.44)], 0.37, iron, 9);
      for (let k = 0; k < 4; k++) bolt(f, pt((k * PI) / 2 + 0.73, 1.64, 1.96, p[0], p[1]), 0.16);
    }
  }
}
