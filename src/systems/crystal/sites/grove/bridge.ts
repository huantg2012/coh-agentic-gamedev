import { rise, type SiteTool, type V, type P } from '../design';
import { add, blade, heart, wet, noise, rosette, split, vein, vine, moss } from './fibres';
import {
  black,
  bronze,
  earth,
  floodScale,
  iron,
  oak,
  rust,
  tar,
  timber,
  socket,
  worn,
  patina,
} from './waterworks';

const slate: P[] = [
  ['slate', 0x44515a],
  ['slate', 0x4c4d48],
  ['slate', 0x454847],
  ['slate', 0x454e4e],
  ['slate', 0x41484c],
  ['slate', 0x4e4a3e],
];
const mortar: P = ['stone', 0x35312d],
  sheen: P = ['slate', 0x656562];

const at = (u: number, v: number, h = 0): V => [u, v, rise(u) + h];
const shade = (k: number) => slate[Math.floor(noise(k) * slate.length)]!;
const row = (x: number, y: number, z: number): V => [x, y, Math.max(0, rise(x) - z)];

/** Walking surface follows both grade breaks exactly. Bevels return
 * beneath that datum. No crest or nail is allowed over the walking lane. */
function causeway(s: SiteTool, bed: SiteTool) {
  for (const start of [-144, -48, 48]) {
    for (let j = 0; j < 8; j++) {
      const v = -32 + j * 8,
        w = v + 8,
        stagger = j % 2;
      const count = 8 + stagger;
      for (let i = 0; i < count; i++) {
        const u = start + Math.max(0, 12 * i - 6 * stagger),
          end = start + Math.min(96, 12 * (i + 1) - 6 * stagger);
        const k = u + j * 53.6,
          bevel = 0.107 + noise(k) * 0.15;
        const x0 = u + bevel,
          x1 = end - bevel,
          y0 = v + bevel,
          y1 = w - bevel;
        const top = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
        const bottom = [row(u, v, 0.32), row(end, v, 0.32), row(end, w, 0.32), row(u, w, 0.32)];
        bed.quad(top[0]!, top[1]!, top[2]!, top[3]!, shade(k + 11));
        for (let l = 0; l < 4; l++) {
          const n = (l + 1) % 4;
          s.quad(top[l]!, top[n]!, bottom[n]!, bottom[l]!, noise(k + l) > 0.8 ? sheen : mortar);
        }
        if (j === 7 || j === 0) {
          const edge = j === 0 ? -32 : 32;
          s.quad(
            row(u, edge, 0.32),
            row(end, edge, 0.32),
            row(end, edge, 2.16),
            row(u, edge, 2.16),
            shade(k),
          );
        }
      }
    }
    for (const v of [-31.97, 31.97]) {
      const sgn = Math.sign(v);
      for (let u = start; u < start + 96; u += 8) {
        const v0 = v - sgn * 4.36;
        const bottom = (a: number, f: number) => row(a, f, 5);
        s.quad(row(u, v, 2.16), row(u + 8, v, 2.16), bottom(u + 8, v), bottom(u, v), timber);
        s.quad(bottom(u, v), bottom(u + 8, v), bottom(u + 8, v0), bottom(u, v0), tar);
      }
    }
  }
  // Multiple transverse joists leave their lower faces flush. The
  // underside of each beam is a real support for a character below.
  for (let i = 0; i < 12; i++) {
    const x = -44 + i * 8;
    s.box([x, 0, 43.31], [7.99, 55.34, 4.32], i % 3 ? timber : oak, 0.141);
    for (const v of [-1, 1]) {
      const z = v * 30.73;
      s.box([x, z, 43.4], [5.72, 2.42, 4.05], i % 4 ? shade(i) : earth, 0.314);
      s.tube(
        [
          [x, v * 31.82, 43.22],
          [x, v * 31.99, 43.22],
        ],
        0.55,
        iron,
        7,
      );
    }
  }
  s.box([0, 0, 41.086], [96, 55.44, 0.172], tar);
}

function stones(s: SiteTool, side: number, sign: number) {
  const v = sign * 24.19;
  const face = (x: number, h: number, q = 0): V => [side * x, v + sign * q, h];
  s.tri(face(48, 0), face(48, 45.31), face(144, 0), mortar);
  s.quad(face(48, 0), face(144, 0), face(144, 0, -24.21), face(48, 0, -24.21), earth);
  for (let j = 0; j < 8; j++) {
    const h = j * 4.87,
      height = (j + 1) * 4.87 - 0.2;
    const end = 144 - ((height + 1.51) * 96) / 46;
    let a = 48;
    for (let i = 0; a < end - 0.02; i++) {
      const seed = side * 17.14 + i * 23.41 + j * 11.33;
      const b = Math.min(end, a + (i === 0 && j % 2 ? 6.7 : 11.29 + noise(seed) * 4.42));
      const angle = side > 0 ? 0.48 : 1;
      const depth = 0.7 + noise(seed * 1.61) * 1.77;
      const A = face(a, h, depth),
        B = face(b, h + 0.46 * angle, depth * 0.79);
      const C = face(b, height - 0.2, depth * 0.68),
        D = face(a, height, depth);
      s.quad(A, B, C, D, shade(seed));
      s.quad(D, C, face(b, height - 0.21), face(a, height), sheen);
      s.quad(A, D, face(a, height), face(a, h), mortar);
      s.quad(B, C, face(b, height - 0.22), face(b, h + 0.46), mortar);
      s.quad(A, B, face(b, h + 0.46), face(a, h), mortar);
      a = b;
    }
  }
  for (let j = 0; j < 11; j++) {
    const x = 51 + 8.1 * j,
      X = x + 10.8;
    const a = face(x, rise(x) - 2.06, 2.26),
      b = face(X, Math.max(0.28, rise(X) - 2.08), 3.47);
    const c = face(X - 1.1, Math.max(0.17, rise(X) - 4.91), 2.97),
      d = face(x + 0.08, rise(x) - 6.72, 3.02);
    s.quad(a, b, c, d, shade(j * 1.17));
    s.quad(a, b, add(b, [0, -sign * 4.27, 0]), add(a, [0, -sign * 4.27, 0]), sheen);
  }
  // Three large, forward-sheared bedding planes grow out of the bank.
  if (side > 0)
    for (let i = 0; i < 7; i++) {
      const u = 51 + 1.28 * i,
        end = 101 - i * 4.3;
      const h = 2.2 + i * 3.51;
      const low = face(u, h, 3.85),
        high = face(end, Math.min(h + 9.26, rise(end) - 3.11), 4.09);
      s.quad(low, high, add(high, [0, 0, 1.31]), add(low, [0, 0, 2.41]), shade(i * 14.1));
      s.quad(
        add(low, [0, 0, 2.41]),
        add(high, [0, 0, 1.31]),
        add(high, [0, -sign * 3.62, 3.15]),
        add(low, [0, -sign * 3.62, 3.12]),
        sheen,
      );
    }
  // Arched straps and kidney plates secure the right bank. The roots go
  // through slots on the opposite side rather than mirroring the sockets.
  if (side > 0)
    for (let i = 0; i < 4; i++) {
      const start = 73 + 12.46 * i,
        points: V[] = [];
      const atBend = (t: number) =>
        face(start - 9.23 * Math.sin(t * 1.56), 0.85 + (rise(start) - 3.51) * (1 - Math.cos(t * 1.56)), 5.11);
      for (let j = 0; j <= 9; j++) points.push(atBend(j / 9));
      for (let j = 1; j < points.length; j++)
        s.beam(points[j - 1]!, points[j]!, 1.73, 1.39, i === 0 ? patina : iron, 0.173);
      for (const t of [0.13, 0.47, 0.79]) {
        const a = atBend(t);
        s.tube([a, add(a, [0, sign * 1.04, 0])], 0.53, bronze, 6);
      }
      vine(
        s,
        [
          face(start - 2, 1.13, 5.87),
          face(start - 1.1, 2.6, 5.81),
          face(start - 5, 6, 5.31),
          face(start - 9.47, rise(start) - 3, 4.21),
          face(start - 12.68, rise(start) + 0.41, 3.06),
        ],
        0.94,
        0.69,
        0.67,
        i,
        2,
        wet,
      );
    }
  const lip = side * 48;
  for (let j = 0; j < 6; j++) {
    const z = sign * (j + 0.5) * 5.31;
    s.box([lip + side * 1.77, z, 20.54], [3.16, 5.28, 41.08], shade(31.74 * j), 0.128);
  }
  for (const z of [5, 18, 29]) {
    s.box([lip + side * 1.772, z * sign, 20.52], [3.46, 4.17, 41.04], z === 29 ? oak : tar, 0.31);
    for (const h of [3, 33, 39]) {
      s.box([lip + side * 1.753, z * sign, h], [3.5, 4.28, 2.07], iron, 0.14);
      s.tube(
        [
          [lip + side * 0.37, z * sign, h],
          [lip, z * sign, h],
        ],
        0.38,
        rust,
        7,
      );
    }
  }
}

function sluice(s: SiteTool) {
  // Two independent socket depths meet a Y-coupling on the unseen face.
  for (const sign of [-1, 1]) {
    for (const h of [7.25, 19.93]) {
      const p: V = [-65.2, 28.89 * sign, h];
      s.tube([[-65.2, 22.18 * sign, h], p], 4.67, patina, 16);
      socket(s, p, 4.91, sign, black, 10);
      if (sign < 0) {
        s.tube(
          [
            [-64, -29.23, h],
            [-66.14, -29.27, h],
            [-69, -29.27, h + (13.5 - h) * 0.23],
            [-73, -29.16, 13.58],
            [-78.11, -29.1, 13.58],
          ],
          2.37,
          bronze,
          12,
        );
        s.ring([-68.1, -29.27, h + (13.5 - h) * 0.16], 'u', 2.3, 0.31, worn, 13, 5);
      }
    }
    if (sign < 0) {
      s.tube(
        [
          [-75, -28.8, 13.58],
          [-93, -28.8, 13.58],
        ],
        2.79,
        bronze,
        12,
      );
      for (const x of [-77, -84, -91])
        s.ring([x, -28.8, 13.58], 'u', 2.88, 0.26, x === -84 ? worn : rust, 12, 5);
      continue;
    }
    s.box([-75.17, 26.21, 14.84], [8.35, 6.43, 29.67], earth, 0.46);
    floodScale(s, [-75.21, 30.47, 0.54], 28.01, 6.32, 2.27);
    for (let i = 0; i < 5; i++) {
      const u = -59.87 + i * 1.12;
      blade(
        s,
        [u, 28.62, 1.51],
        [-49.71 - i * 0.43, 29.85, 33.4 - i * 4.68],
        2.28 - i * 0.18,
        1.48,
        i * 1.49,
      );
    }
  }
}

function rails(s: SiteTool, sign: number) {
  const rail = (u: number, h: number, delta = 0): V => at(u, sign * (27.13 + delta), h);
  for (const side of [-1, 1]) {
    const p = (u: number, h: number, delta = 0) => rail(u * side, h, delta);
    for (let j = 0; j < 4; j++) {
      const end = 140.17 - j * 7.83,
        a = side < 0 ? 84 : 73;
      // Keep the two gauges and the hollow pipe mouths clear of the wrap.
      const points: V[] = [
        p(46 + j * 0.61, 2.51 + j, noise(j) * 2.22),
        p(52.32, 4.98 + 2.17 * j, 1.75 - 0.78 * j),
        p(64.11, 3.52 + 3.46 * Math.cos(j * 1.56), 2.22 * Math.sin(j * 1.56)),
        p(a, 4.74 - 3.42 * Math.cos(j * 1.56), -1.62 * Math.sin(j * 1.56)),
        p(96.83, 1.93 + j * 1.64, 1.47 - j * 0.98),
        p(108.62, 7.91 - j * 1.94, j * 0.88 - 1.51),
        p(end, 0.86 + 0.24 * j, j * 0.76 - 1.51),
      ];
      vine(s, points, 1.09 + j * 0.19, 0.88, 1.11 + j * 0.16, j * 2.51, 3, j % 2 ? wet : split);
    }
    for (let j = 0; j < 3; j++) {
      const x = 78 + j * 16.21;
      const foot: V = [side * (x + 24), sign * 27.52, 1.41];
      vine(
        s,
        [
          p(x, 3.35),
          p(x + 5.1, 0.71, 1.63),
          [side * (x + 8.1), sign * 29.71, rise(x) * 0.54],
          [side * (x + 11.6), sign * 29.16, rise(x) * 0.21],
          foot,
        ],
        1.28,
        0.46,
        1.07,
        j * 1.83,
        3,
        j === 1 ? vein : heart,
      );
    }
    for (let j = 0; j < 4; j++) {
      const u = 50.13 + j * 21.3;
      const h = j === 0 ? 9 : 6.3;
      vine(
        s,
        [p(u - 2, 0), p(u, 3.76, 0.68), p(u + 0.91, h, 1.38), p(u + 4.17, 3.12, 0.39), p(u + 8, 1.76, 0.22)],
        1.32,
        0.78,
        0.91,
        j,
        3,
        wet,
      );
      rosette(s, p(u + 4.1, 4.72, 1.45), 1.67, u, sign, 3.74);
    }
    const wrap = (x: number, y: number, h: number): V => [x * side, sign * y, h];
    vine(
      s,
      [
        wrap(51.83, 27.16, 1.36),
        wrap(53, 29.36, 12.4),
        wrap(51.42, 29.49, 28.57),
        wrap(58.71, 28.46, 37.92),
        p(75, 0.48),
      ],
      1.41,
      0.91,
      0.94,
      1,
      4,
    );
    if (side < 0) {
      vine(
        s,
        [
          wrap(140.26, 26.38, 0.54),
          wrap(119.74, 29.65, 2.06),
          wrap(102.03, 28.76, 6.76),
          wrap(91.93, 28.11, 13.16),
          wrap(83.68, 27.29, 26.48),
          p(83.73, 2.11),
        ],
        1.38,
        0.74,
        0.8,
        3,
        4,
        split,
      );
      vine(
        s,
        [
          wrap(59, 28.11, 1.54),
          wrap(69.52, 29.71, 4.21),
          wrap(71.12, 28.59, 12.48),
          wrap(70.71, 29.58, 21.24),
          p(67, 1.83),
        ],
        1.07,
        0.82,
        0.88,
        1,
        2,
      );
    }
    if (side < 0)
      vine(
        s,
        [
          wrap(105.61, 27.51, 1.11),
          wrap(88.3, 29.44, 3.11),
          wrap(81.67, 29.58, 14.2),
          wrap(79.97, 27.74, 25.43),
          p(93, 2.75),
        ],
        1.59,
        0.85,
        0.93,
        1,
        3,
      );
  }
  for (let j = -5; j < 6; j++) {
    const u = j * 8.17;
    rosette(s, rail(u, 1.84, 2.62), 1.28, u * 6.71, sign, 5.42);
  }
  for (let i = 0; i < 3; i++) {
    const points: V[] = [];
    for (let j = 0; j <= 33; j++) {
      const a = (j * 2 * Math.PI) / 11 + i * 2.09;
      const u = (j / 33 - 0.5) * 105.33;
      points.push(rail(u, 5.06 + Math.cos(a) * 2.47 + 3.64 * (u / 52) ** 6, Math.sin(a) * 1.66));
    }
    vine(s, points, 1.51, 1.39, 2.58, i * 1.38, 3, i % 2 ? wet : heart, 1);
  }
  for (let i = -2; i <= 2; i++) {
    const u = i * 23.22;
    const high = Math.abs(i) === 2 ? 13.23 : 8.36;
    for (const shift of [-1, 1]) {
      vine(
        s,
        [
          rail(u + shift * 3.84, 0.45, -0.31),
          rail(u + shift * 1.97, high * 0.48, 1.62),
          rail(u, high),
          rail(u - shift * 7.53, high * 0.57, -0.31),
          rail(u - shift * 12.54, 5.36, -1.37),
        ],
        1.36,
        0.49,
        0.81,
        shift * 2.31,
        2,
        wet,
      );
    }
    rosette(s, rail(u + 1.12, high - 0.23, 0.18), 1.76, u * 0.13, sign, 3.42);
  }
}
export function bridge(s: SiteTool, deck: SiteTool) {
  causeway(s, deck);
  for (const sign of [-1, 1]) {
    stones(s, -1, sign);
    stones(s, 1, sign);
    rails(s, sign);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = (55 + i * 19.19) * side;
        rosette(s, [x, 29.04 * sign, 1.84 + noise(x) * 2.45], 1.56, x, sign);
        s.oval([x + 1.3, sign * 29.06, 1.07], [1.59, 1.18, 0.91], moss, 7, 4);
      }
    }
  }
  sluice(s);
}
