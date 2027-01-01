import type { P, SiteTool, V } from '../design';
import { add, blade, heart, moss, noise, rosette, sap, split, tau, vein, vine, wet } from './fibres';
import { black, bronze, iron, patina, rust, oak, worn, instrument } from './waterworks';

const net: P = ['iron', 0x434d50],
  oxide: P = ['bronze', 0x41776a];

/** The old strainer slits are openings between individual ribs. A second
 * shell of dark lined mesh sits behind the rolled brass lip. */
function inlet(s: SiteTool) {
  const p = (i: number, f: number, x = -22.96): V => {
    const a = (i * Math.PI) / 28,
      r = 4.15 + f * 3.12;
    return [x - 0.49 * Math.sin(a) - 0.23 * (1 - f), r * Math.cos(a), 5.01 + r * Math.sin(a)];
  };
  const arc = (f: number, x: number) => Array.from({ length: 29 }, (_, i) => p(i, f, x));
  for (let i = 0; i < 28; i++) {
    const a = i,
      b = i + 1;
    s.quad(p(a, 1), p(b, 1), p(b, 1, -17.9), p(a, 1, -17.9), i % 7 === 0 ? rust : oxide);
    s.quad(p(a, 0, -22.16), p(b, 0, -22.16), p(b, 1, -22.16), p(a, 1, -22.16), black);
    s.quad(p(a, 0, -17.85), p(b, 0, -17.85), p(b, 1, -17.85), p(a, 1, -17.85), net);
    s.quad(p(a, 0), p(b, 0), p(b, 0, -17.8), p(a, 0, -17.8), black);
    if (i % 3 === 1) {
      for (const f of [0, 1]) {
        const d = f === 0 ? 0.135 : -0.135;
        const mid = p(i + 0.5, f + d * 0.53);
        s.tri(p(a, f), p(a, f + d), mid, rust);
        s.tri(p(b, f), p(b, f + d), mid, bronze);
        s.tri(p(a, f), mid, p(b, f), patina);
      }
      for (const q of [a, b])
        s.quad(p(q, 0.1), p(q, 0.9), p(q, 0.9, -22.14), p(q, 0.1, -22.14), q === b ? iron : bronze);
    } else {
      s.quad(p(a, 0), p(a, 1), p(b, 1), p(b, 0), i % 4 ? oxide : patina);
      if (i % 3 === 2) s.tube([p(a, 0.07), p(a, 0.93)], 0.081, worn, 4);
    }
  }
  for (const x of [-22.85, -18.32]) {
    s.tube(arc(1, x), 0.44, rust, 8);
    s.tube(arc(0.93, x - 0.13), 0.095, worn, 5);
    for (let j = 0; j <= 28; j += 4) {
      const a = p(j, 1, x);
      s.tube([add(a, [0.17, 0, 0]), add(a, [-0.4, 0, 0])], 0.176, bronze, 6);
    }
  }
  s.tube(arc(0.02, -22.97), 0.186, bronze, 6);
  for (const sign of [-1, 1]) {
    const u = 4.1 * sign;
    s.box([-20.65, 5.6 * sign, 2.5], [4.71, 3.04, 5], patina, 0.35);
    s.beam([-22.82, u, 0.21], [-22.91, u, 5.26], 0.42, 0.41, rust, 0.07);
    s.box([-20.76, 6.58 * sign, 5.23], [5.27, 1.55, 1.03], bronze, 0.12);
    for (const x of [-22, -20.6, -19.2])
      s.tube(
        [
          [x, sign * 7, 5.28],
          [x, sign * 7.65, 5.28],
        ],
        0.26,
        iron,
        6,
      );
    for (let j = 0; j < 4; j++)
      s.tube(
        [
          [-22.44 + j * 1.09, 7.21 * sign, 5.77],
          [-22.4 + j * 1.11, 6.79 * sign, 7.78],
        ],
        0.29,
        black,
        6,
      );
  }
  // Pipe elbow leading back into the basket, pressure dial on its yoke.
  s.tube(
    [
      [-19.3, -6.1, 3.57],
      [-18.92, -6.72, 3.57],
      [-17.99, -7, 3.57],
      [-15.62, -7, 3.57],
      [-14.78, -6.61, 3.53],
      [-14.1, -5.44, 3.49],
    ],
    0.78,
    rust,
    9,
  );
  s.ring([-17.02, -7, 3.57], 'u', 0.78, 0.164, bronze, 12, 5);
  s.beam([-15.95, 6.24, 5.58], [-16.58, 6.15, 12.17], 0.76, 0.96, bronze, 0.15);
  s.box([-16.51, 6.38, 9], [3.82, 1.5, 0.84], patina, 0.1);
  instrument(s, [-16.53, 6.86, 12.77], 2.71);
  s.tube(
    [
      [-18.68, 6.16, 11.82],
      [-18.22, 6.65, 14.28],
      [-16.95, 6.08, 15.74],
      [-14.59, 5.2, 15.24],
    ],
    0.42,
    wet,
    6,
  );
}

export function supply(s: SiteTool, cargo: SiteTool) {
  inlet(s);
  // Warped strips of sieve and a dark open filter bed.
  for (let i = 0; i < 5; i++) {
    const v = (i - 2) * 2.36;
    s.box([-0.07, v, 0.84], [39.7, 2.29, 1.68], i % 2 ? oak : split, 0.18);
  }
  for (const sign of [-1, 1]) {
    s.box([-0.3, sign * 5.51, 5.51], [36.2, 1.14, 7.96], split, 0.36);
    for (let i = 0; i < 10; i++) {
      const h = 2 + i * 0.81;
      const path: V[] = Array.from({ length: 9 }, (_, j) => [
        -18.42 + j * 4.65,
        sign * (5.87 + 0.18 * Math.sin(i + j * 0.5)),
        h + 0.18 * Math.sin(j * 1.43 + i * 0.14) + Math.pow(j - 4, 2) * 0.061,
      ]);
      s.tube(path, 0.124, i % 3 === 1 ? bronze : net, 5);
    }
  }
  s.box([-0.57, 0, 7.64], [35, 10.04, 4.12], black, 0.54);
  for (let i = -9; i <= 9; i++) {
    const z = i * 0.541,
      x = i * 0.08,
      h = 10.05 + 0.048 * Math.sin(i * 9);
    const pts: V[] = Array.from({ length: 11 }, (_, j) => [
      -18.4 + j * 3.73 + x,
      z + 0.047 * Math.sin(j + 0.3 * i),
      h + 0.62 * (1 - (z * z) / 27) + 0.085 * (j - 4.2) ** 2,
    ]);
    s.tube(pts, 0.194, i % 4 ? net : iron, 5);
  }
  for (const x of [-15, -10, -5, 0, 5, 10, 15]) {
    const h = 11 + 0.0055 * x * x;
    s.tube(
      [
        [x, -6, 9],
        [x, -5, h - 0.54],
        [x, 0, h],
        [x, 5, h - 0.54],
        [x, 6, 9],
      ],
      0.108,
      rust,
      5,
    );
  }
  // Arc of each hoop falls into a different gap of the long braid.
  for (let i = 0; i < 6; i++) {
    const x = -15 + i * 5.61,
      arch: V[] = [];
    for (let j = 0; j <= 12; j++) {
      const a = (tau * j) / 24,
        u = x + (j / 12 - 0.5) * 4.37;
      arch.push([u, 6.29 * Math.cos(a), 6.86 + Math.sin(a) * 6.42 + 0.008 * u * u]);
    }
    s.tube(arch, 0.55, heart, 7);
    s.tube(
      arch.map(([a, b, h]) => [a + 0.53, b, h + 0.31]),
      0.22,
      vein,
      5,
    );
    for (const y of [-1, 1]) {
      const u = x - 2.19 * y;
      if (Math.abs(u) > 16) continue;
      for (let k = -1; k <= 1; k++) {
        const p: V[] = [];
        for (let j = 0; j <= 8; j++) {
          const a = (tau * j) / 8;
          p.push([
            u + 0.29 * k + 0.16 * Math.cos(a),
            y * (6.28 + 0.64 * Math.cos(a)),
            6.87 + 0.77 * Math.sin(a) + k * 0.2,
          ]);
        }
        s.tube(p, 0.128, ['rope', 0x9b7a50], 4, false);
      }
    }
  }
  for (const sign of [-1, 1])
    for (const t of [-1, 1]) {
      const path: V[] = [];
      for (let j = 0; j <= 40; j++) {
        const x = -17 + j * 0.93;
        const a = (tau * j) / 12,
          k = (j - 20) / 20;
        path.push([
          x,
          (6.02 + 0.55 * t * Math.sin(a)) * sign,
          5.91 + (2.38 + 0.48 * k + 0.27 * Math.cos(j * 0.67)) * t * Math.cos(a) + 2.72 * k * k + 2.52 * k,
        ]);
      }
      s.tube(path, 0.66, heart, 7);
      for (let n = 0; n < 3; n++) {
        s.tube(
          path.map(([x, v, h], j) => {
            const a = j * 0.72 + (n * tau) / 3;
            return [x + 0.18 * Math.sin(a), v + sign * (0.64 * Math.cos(a) + 0.061), h + 0.69 * Math.sin(a)];
          }),
          n === 0 ? 0.235 : 0.177,
          n === 2 ? vein : wet,
          5,
        );
      }
    }
  for (const sign of [-1, 1]) {
    // Contain the shards with a crossed pair of stems, running up the end.
    vine(
      s,
      [
        [5, sign * 6.24, 1.19],
        [13, sign * 6.38, 2.71],
        [19, sign * 5.96, 5.96],
        [22.4, sign * 4.81, 10.37],
        [22.18, sign * 2.7, 12.63],
        [20.39, sign * 1.87, 12.63],
      ],
      0.72,
      0.48,
      0.84,
      1.13,
      2,
    );
    vine(
      s,
      [
        [8, sign * 6.51, 2.23],
        [15, sign * 5.38, 2.71],
        [20.92, sign * 3.31, 4.28],
        [22.83, -sign * 2.6, 6.11],
        [22.64, -sign * 5, 10.31],
      ],
      0.52,
      0.36,
      -0.7,
      1,
      1,
      wet,
    );
    vine(
      s,
      [
        [-22.75, sign * 6.76, 0.65],
        [-19.73, sign * 6.85, 1.33],
        [-14.63, sign * 6.51, 1.68],
        [-11.43, sign * 6.89, 3.21],
        [-5.5, sign * 6.73, 6.17],
        [1.61, sign * 6.8, 7.21],
        [13.47, sign * 6.46, 10.24],
        [19.13, sign * 5.82, 10.94],
        [22.45, sign * 3.71, 11.71],
      ],
      0.51,
      0.52,
      1.38,
      sign * 2.11,
      4,
      wet,
    );
    vine(
      s,
      [
        [-21.73, sign * 6.91, 0.26],
        [-16.6, sign * 6.99, 0.41],
        [-12, sign * 6.9, 0.52],
        [-6.84, sign * 6.57, 2.39],
        [-2.72, sign * 6.37, 2.65],
        [5.29, sign * 6.61, 1.38],
        [11.29, sign * 6.29, 1.73],
        [17.09, sign * 5.88, 4.76],
      ],
      0.19,
      0.49,
      1.27,
      1.03,
      3,
      wet,
    );
    for (let i = 0; i < 6; i++) {
      const v = sign * (6.72 - 0.14 * Math.sin(i * 2)),
        x = -14.26 + i * 5.55;
      const h = 6.98 + 0.24 * x + 0.005 * x * x;
      if (i === 0 && sign < 0) continue;
      for (let j = -1; j < 2; j++) s.ring([x + 0.26 * j, v, h], 'u', 0.713, 0.125, ['rope', 0xc69e66], 9, 4);
      if (i % 2) rosette(s, [x + 1.1, v, h + 0.41], 0.57, x * 2, sign, 1.86);
    }
    for (let i = 0; i < 3; i++)
      s.beam(
        [17 + 1.26 * i, sign * 4.8, 0.158],
        [19.71 + i, sign * (4.39 - 0.55 * i), 5],
        0.65,
        0.58,
        wet,
        0.105,
      );
  }
  for (let i = 0; i < 3; i++) {
    const v = (i - 1) * 2.31;
    vine(
      s,
      [
        [-22.58, v, 12.39 - Math.abs(v) * 0.26],
        [-20, v + 0.64, 12.4],
        [-17.57, v, 14.7],
        [-12.47, v - 1.02, 13.16],
        [-10, v + 0.01, 12.3],
      ],
      0.54,
      0.13,
      0.66,
      5 + i,
      2,
      wet,
    );
    rosette(s, [-21.96, v + 0.51, 12.5 - 0.082 * v * v], 1.16, i * 2.14, 1, 1.76);
  }
  for (let i = -2; i <= 2; i++) {
    const d = i * 2.13,
      k = Math.abs(i);
    blade(
      cargo,
      [8, d, 5.82],
      [22.91 - 0.33 * k + noise(i) * 0.66, d, 17.97 - 1.72 * k],
      2.64 - k * 0.34,
      1.21,
      i * 2.55,
    );
    blade(cargo, [14, d, 3], [23.24 - 0.37 * k, d + 0.39, 12.67 - k], 1.61, 1.21, 7 + i);
    if (k < 2)
      s.tube(
        [
          [6, d, 11],
          [11, d + 0.32, 11],
          [15.41, d + 0.61, 12],
          [21, d, 15.91 - k * 1.41],
        ],
        [0.7, 0.68, 0.45, 0.01],
        sap,
        5,
      );
  }
  vine(
    cargo,
    [
      [-22.68, 4.83, 10.15],
      [-21.21, 0.6, 12.61],
      [-18, -3, 13.95],
      [-9, -4.23, 12.45],
      [-4.1, -5.65, 10.42],
      [4.5, -4.96, 11.73],
      [15, -4.59, 12.54],
      [20.5, -2.38, 14.7],
    ],
    0.761,
    0.21,
    1.28,
    2.46,
    2,
    wet,
  );
  for (const [x, y, h] of [
    [-21.52, 2.5, 12],
    [-20.3, -2, 12.6],
    [-18.45, -4.6, 11.8],
    [-11, 5, 11.87],
    [2, -4.7, 11.87],
    [18, 5, 3.2],
  ] as const) {
    const sign = Math.sign(y);
    rosette(s, [x, y, h], 1.26, x, sign, Math.min(h - 1.2, 3.4));
    rosette(s, [x + 0.56, y + 0.61 * sign, h - 0.24], 0.91, x * 2.3, sign, 1.64);
    s.oval([x + 0.77, y, h - 0.12], [0.81, 0.49, 0.57], moss, 5, 3);
  }
}
