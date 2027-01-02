import {
  type Tool,
  type V,
  type P,
  seq,
  pt,
  PI,
  tau,
  cos,
  sin,
  both,
  bronze,
  oxide,
  iron,
  arc,
  band,
  join,
  bolt,
  shift,
} from './bench';
const nacre: P = ['shell', 0xd6be9a],
  shell: P = ['shell', 0xa8987b],
  red: P = ['membrane', 0x924344],
  sinew: P = ['membrane', 0xc18172],
  wood: P = ['wood', 0x526461],
  twine: P = ['rope', 0xb38a5c],
  pitch: P = ['wood', 0x483b36];
function barnacle(s: Tool, p: V, r: number, i: number) {
  const rim = (z: number, k: number) =>
    seq(6, (_, j) =>
      pt(
        (j * tau) / 7,
        r * (k + 0.057 * sin(i + j)),
        p[2] + r * z + 0.09 * r * cos(j * 3 + i),
        p[0] + z * 0.3 * r,
        p[1] + z * 0.11 * r,
      ),
    );
  const rows = [rim(-0.54, 1), rim(0.21, 0.91), rim(0.85, 0.52), rim(0.89, 0.35), rim(0.29, 0.21)];
  for (let n = 1; n < rows.length; n++)
    join(s, rows[n - 1]!, rows[n]!, (j) => (n === 4 ? pitch : n === 3 || j % 3 ? nacre : shell));
  s.tube([shift(p, 0.27 * r), shift(p, 0.45 * r)], 0.31 * r, pitch, 6);
}
/** The internal gill arches are stretched sockets. Their feet splay before
 * they meet the rock. Spanning membrane peels from the calcified roof lip. */
export function outcrop(s: Tool, f: Tool) {
  const section = (i: number, q: number): V => {
    const y = (i - 3.5) * 3.44,
      t = q / 14,
      k = 1 - 0.027 * Math.abs(y);
    const a = t * 2.18 - 0.08;
    return [
      (-5 - 11 * cos(a) + (12.2 + 4.15 * sin(2.73 * i)) * t ** 4) * k + 0.38 * sin(q * 2.6 + i),
      y * (1 + 0.16 * cos(t * 4)) + 0.36 * sin(q * 1.35 + i * 2.41),
      (21.09 * sin(a) + 0.95 * sin(7 * t - i) + t * 0.61 * cos(2 * i)) * (0.76 + 0.24 * k),
    ];
  };
  for (let i = 0; i < 8; i++) {
    const curve = seq(14, (_, j) => section(i, j));
    const rib = curve.map(([x, y, z], j): V => [x + 2.5 * cos(j * 0.162), y, z - 1.54 * sin(j * 0.15)]);
    s.tube(
      curve,
      curve.map((_, j) => (1.11 + 0.41 * sin(j * 0.27 + 0.2 * i)) * (1 - 0.84 * (j / 14) ** 6)),
      i % 2 ? shell : nacre,
      8,
    );
    s.tube(
      rib,
      rib.map((_, j) => (1.44 + 0.31 * cos(i + j * 2)) * (1 - j * 0.051)),
      red,
      7,
    );
    const root = rib[6]!,
      joint = rib[10]!;
    const reach = 15.48 + 5.94 * sin(i * 1.72);
    const hip: V = [root[0] + 3.7 + sin(i * 4), root[1], 8.31 + 1.73 * sin(i * 5.4)];
    const heel: V = [reach * 0.62, root[1], 2.46 + sin(i * 0.78)];
    // Each web is pierced. Lines of tension wrap its opening and pull
    // towards a common attachment under the shell.
    const web = (u: number, v: number): V => [
      hip[0] + u * (heel[0] - hip[0]) + 2 * sin(v * PI) * u,
      hip[1] + 0.32 * cos(i + v * 2) + 0.55 * u,
      hip[2] + u * (heel[2] - hip[2]) - (0.79 + v * 6.1) * (1 - u * 0.61),
    ];
    for (let j = 0; j < 13; j++)
      for (let k = 0; k < 7; k++) {
        const a = j / 13,
          b = (j + 1) / 13,
          c = k / 7,
          e = (k + 1) / 7;
        if (((a - 0.43) / 0.24) ** 2 + ((c - 0.38) / 0.31) ** 2 < 1 || (k === 6 && j % 4 === 0)) continue;
        s.quad(web(a, c), web(b, c), web(b, e), web(a, e), k % 3 ? red : sinew);
      }
    f.tube(
      seq(16, (t) => web(0.47 + 0.247 * cos(t * tau), 0.43 + 0.304 * sin(t * tau))),
      0.17,
      sinew,
      5,
      false,
    );
    for (const edge of [0, 0.9])
      f.tube(
        seq(10, (t) => web(t, edge)),
        0.34,
        red,
        6,
      );
    f.tube(
      [root, [root[0] + 0.7, root[1], 6.7], web(0.48, 0.84), shift(heel, -0.48), [reach, root[1] + 2, -0.87]],
      [0.67, 0.64, 0.51, 0.68, 0.22],
      sinew,
      6,
    );
    for (const d of both) {
      const leg: V[] = [
        joint,
        [joint[0] - 2.9 + 1.24 * sin(i), joint[1], 12.8 + sin(i)],
        hip,
        [0.21 + 1.36 * cos(i), root[1] + d * 0.67, 4.98 + 1.43 * sin(i)],
        [heel[0], heel[1] + d * 0.81, heel[2]],
        [reach, root[1] * 1.13 + d * 1.69, -1.77],
      ];
      s.tube(leg, [1.22, 0.69, 1.26, 0.59, 0.57, 0.39], d === 1 ? red : sinew, 7);
      f.tube(
        leg.map(([x, y, z]): V => [x + 0.36, y + d * 0.68, z + 0.42]),
        [0.22, 0.24, 0.24, 0.16, 0.32, 0.25],
        sinew,
        5,
      );
      f.tube(
        [root, shift(leg[2]!, 1), [root[0] + 5, root[1] + 0.3, 4.6], [3.5, root[1] + d * 3, -1]],
        [0.94, 0.56, 0.46, 1],
        red,
        7,
      );
    }
    for (let j = 0; j < 3; j++) {
      const p = curve[14 - j]!,
        r = 1.9 + 1.4 * sin(i + j * 4.3);
      f.tube([p, [p[0] - 0.34, p[1] + 0.3, p[2] - 1.46], shift(p, -r - 1)], [0.21, 0.14, 0.01], sinew, 5);
    }
    if (!i) continue;
    for (let j = 0; j < 14; j++) {
      const a = section(i - 1, j),
        b = section(i, j),
        c = section(i, j + 1),
        d = section(i - 1, j + 1);
      s.quad(a, b, c, d, (i + j) % 4 ? shell : nacre);
      s.quad(shift(d, -0.64), shift(c, -0.64), shift(b, -0.64), shift(a, -0.64), red);
      if (j === 13) s.quad(d, c, shift(c, -0.64), shift(d, -0.64), nacre);
    }
  }
  for (let i = 0; i < 49; i++) {
    const j = (i * 5) % 8,
      t = 6 + (i % 6),
      p = section(j, t);
    barnacle(
      f,
      [p[0] - 0.74, p[1] + 0.9 * sin(i * 3.2), p[2] + 0.96],
      0.49 + 0.81 * (0.5 + 0.5 * sin(i * 2.3)),
      i,
    );
  }
  for (let i = 0; i < 7; i++) {
    const a = section(i, 7),
      b = section(i + 1, 7);
    s.tube([a, [a[0] + 0.68, a[1] + 1.61, 13.48], b], [0.35, 0.63, 0.43], sinew, 6);
  }
}
export function cradle(s: Tool, f: Tool) {
  const rail = (t: number, r: number, h: number): V => [
    sin(t) * r,
    -cos(t) * r * 0.91,
    h + cos(t * 2.57) * 0.28,
  ];
  for (const d of both) {
    for (let i = 0; i < 4; i++) {
      const a = i * 0.68,
        b = a + 0.66;
      const contour = (t: number): V[] => [
        rail(t, 14, 0.24),
        rail(t, 16.83, -0.51),
        rail(t, 17, 2.78),
        rail(t, 16.49, 3.46),
        rail(t, 14.3, 3.05),
      ];
      const pieces = Array.from({ length: 6 }, (_, j) => contour(d * (a + ((b - a) * j) / 5)));
      band(s, d === 1 ? [...pieces].reverse() : pieces, i % 3 ? wood : pitch);
      for (let k = 0; k < 2; k++)
        f.tube(
          seq(7, (t) => rail(d * (a + (b - a) * t), 14.7 + k, 3.16 + k * 0.17)),
          0.12,
          k === 1 ? twine : oxide,
          5,
        );
      for (let k = -1; k <= 1; k++) {
        const theta = d * (b + 0.024 * k);
        f.tube(
          [
            rail(theta, 13.42, 0),
            rail(theta, 13.65, 3.11),
            rail(theta, 14.76, 3.51),
            rail(theta, 16.73, 3.75),
            rail(theta, 17.31, 2.75),
            rail(theta, 16.8, -0.43),
            rail(theta, 14, -0.45),
          ],
          0.22,
          k ? twine : ['rope', 0x764838],
          6,
        );
      }
      const p = rail(d * b, 14.07, 3.39);
      f.oval(p, [0.64, 0.62, 0.59], twine, 7, 4);
    }
    for (let j = 0; j < 4; j++) {
      const a = d * (0.26 + 0.68 * j);
      const p = rail(a, 11.5, 1.74);
      if (j === 0 || j === 2) {
        f.oval(p, [1.24, 1.22, 1.5], j === 0 ? ['bark', 0xd89747] : iron, 10, 6);
        f.ring(p, 'v', 1.39, 0.11, twine, 14, 5);
        f.tube([rail(a, 14, 2.78), shift(p, 0.78), shift(p, -0.63)], 0.19, pitch, 5);
      }
    }
    for (let j = 0; j < 6; j++)
      barnacle(f, rail(d * (2.56 + 0.13 * sin(j)), 15.42 + sin(j * 5), 3.35), 0.23 + 0.18 * cos(j), j);
  }
  const knot = (j: number, row: number) => {
    const a = -2.45 + (j + 0.5 * row) * 0.216;
    return rail(a, 14.19 - 1.48 * row, 3.11 - row * 0.75 + 0.42 * cos(a * 8));
  };
  for (let row = 0; row < 4; row++)
    for (let j = 0; j < 22 - row; j++) {
      const p = knot(j, row + 1);
      s.tube([knot(j, row), p, knot(j + 1, row)], 0.112, twine, 5);
      if (row % 2 === 0) f.oval(p, [0.21, 0.24, 0.23], twine, 6, 3);
    }
}
export function apron(s: Tool, f: Tool) {
  for (const d of both) {
    const runner = (r: number, z: number) => {
      const bend = arc(-PI / 2, 0, r, z, 14, 0, -2.8);
      return [...bend, [r, 9, z], [r, 17, z], [r - 0.74, 22, z - 0.23]].map(
        ([x, y, h]): V => [x! * d, y!, h!],
      );
    };
    for (let j = 0; j < 3; j++) {
      const r = 16.68 + j * 2.46;
      const piece = runner(r, 0).map(([x, y], k): V[] => {
        const a = (Math.min(1, k / 14) * PI) / 2 - PI / 2;
        const p = (w: number, z: number): V => [x + d * w * cos(a), y + w * sin(a), z];
        return [p(-1.167, -1.69), p(1.17, -1.69), p(1.17, 2.6), p(0.91, 3.1), p(-0.91, 3.1), p(-1.167, 2.78)];
      });
      band(s, d === 1 ? piece.reverse() : piece, j === 1 ? pitch : wood);
      f.tube(runner(r, 3.07), 0.14, j === 1 ? bronze : oxide, 5);
    }
    const end = (y: number, w: number, z: number) =>
      [
        [(19 - w) * d, y, -1],
        [(19 + w) * d, y, -1],
        [(19 + w) * d, y, z - 0.37],
        [(18.5 + w) * d, y, z],
        [(19 - w) * d, y, z],
      ] as V[];
    const shoe = [end(17.45, 3.82, 3.53), end(20.65, 3.62, 3.53), end(23.81, 1.94, 2.51)];
    band(f, d === 1 ? shoe.reverse() : shoe, bronze);
    for (const w of [17, 20, 21]) bolt(f, [w * d, 19.33, 3.61], 0.29, iron);
    for (let j = 0; j < 5; j++) {
      const a = [-1.13, -0.54, -0.13, 0, 0][j]!,
        v = [-2.8, -2.8, -2.8, 4.31, 13.8][j]!;
      const strap = (r: number, t: number, h: number): V => [
        d * (r * cos(a) - sin(a) * t),
        v + r * sin(a) + t * cos(a),
        h,
      ];
      if (j % 2) {
        for (let k = 0; k < 5; k++) {
          const b = (k - 2) * 0.42;
          f.tube(
            [
              strap(15, b, 0),
              strap(15, b, 3.13),
              strap(16, b, 3.44),
              strap(22, b + 0.28, 3.43),
              strap(23, b + 0.28, 2.81),
              strap(23, b + 0.41, 0.25),
            ],
            0.243,
            ['rope', k % 2 ? 0xa14337 : 0x863f3d],
            6,
          );
        }
        for (let i = 0; i < 7; i++)
          barnacle(f, strap(23.23, sin(i * 12.96) * 3, 0.26), 0.53 + 0.24 * cos(i * 2), i);
      } else {
        f.beam(strap(14.9, 0, 3.22), strap(23.18, 0, 3.22), 1.46, 0.41, bronze, 0.1);
        for (const r of [16.3, 19.4, 22.1]) bolt(f, strap(r, 0, 3.43), 0.31, iron);
        for (const r of [15.16, 22.93]) f.beam(strap(r, 0, -0.68), strap(r, 0, 3.3), 0.69, 1.23, bronze, 0.1);
      }
    }
  }
  f.box([0, -19.41, 2.96], [8.37, 8.02, 1.28], iron, 0.23);
  f.tube(
    [
      [0, -19.45, 3.41],
      [0, -19.45, 4.28],
      [0, -19.45, 4.53],
      [0, -19.45, 5.61],
      [0, -19.45, 6.22],
      [0, -19.45, 6.77],
    ],
    [3.51, 3.45, 2.24, 2.24, 3.48, 3.38],
    bronze,
    22,
  );
  f.ring([0, -19.45, 6.73], 'h', 2.71, 0.18, oxide);
  bolt(f, [0, -19.45, 6.72], 0.79, iron);
  for (const d of both) for (const e of both) bolt(f, [3.47 * d, -19.41 + e * 3.17, 3.56], 0.32);
  f.tube(
    [
      [18.04, 23.7, 2.07],
      [19.3, 19.2, 4.2],
      [19.3, 14.03, 4.27],
      [18.54, 6, 3.96],
      [17.21, -4.47, 3.97],
      [16, -10, 3.99],
      [12.47, -15, 4.27],
      [7.22, -17.83, 4.77],
      [1.1, -21.87, 5.12],
      ...arc(-PI / 2, -PI * 1.43, 2.83, 5.14, 11, 0, -19.41),
      [2, -16, 4.4],
    ],
    0.58,
    ['rope', 0x967354],
    8,
  );
}
