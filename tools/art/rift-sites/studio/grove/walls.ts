import type { Room, SiteTool, P, V } from '../design';
import { add, blade, heart, wet, noise, rosette, split, vein, vine, moss } from './fibres';
import {
  black,
  bronze,
  concrete,
  earth,
  floodScale,
  iron,
  oak,
  overflow,
  rust,
  tar,
  timber,
} from './waterworks';
import { canopy } from './canopy';

const concreteFaces: P[] = [
  concrete,
  ['stone', 0x958677],
  ['stone', 0x837b6d],
  ['stone', 0x7a6e59],
  ['stone', 0xa4937f],
];
const woodFaces: P[] = [oak, timber, tar, ['wood', 0x534236], ['wood', 0x42372d]];
const plank = (x: number) => woodFaces[Math.floor(noise(x) * woodFaces.length)]!;

function stud(s: SiteTool, a: V, b: V, width: number, side: number) {
  s.beam(a, b, width, 1.64, timber, 0.147);
  for (const k of [0.17, 0.83]) {
    const at: V = [a[0] + (b[0] - a[0]) * k, a[1] + side * 0.79, a[2] + (b[2] - a[2]) * k];
    s.tube([at, add(at, [0, side * 0.3, 0])], 0.261, iron, 6);
  }
}
function socketStone(s: SiteTool, x: number, v: number, side: number, h: number) {
  const centre: V = [x, v, h];
  s.box(centre, [3.4, 1.07, 6.21], iron, 0.224);
  s.box([x, v + side * 0.59, h], [2.24, 0.58, 5.82], rust, 0.096);
  for (const z of [-1.87, 1.87]) {
    s.tube(
      [
        [x, v + side * 0.74, z + h],
        [x, v + side * 1.23, z + h],
      ],
      0.408,
      bronze,
      7,
    );
  }
}
function feet(s: SiteTool, x: number, v: number, span: number, h: number, side = 1) {
  for (let i = 0; i < Math.ceil(span / 3.8); i++) {
    const u = x - span * 0.5 + 1.99 + noise(i * 1.518) * Math.max(0, span - 4);
    const r = 0.52 + 0.72 * noise(i + x + 23);
    const at: V = [u, v + noise(i + x) * 0.52 * side, h + r * 0.68];
    s.oval(at, [r * 1.32, r * 0.87, r * 0.63], i % 2 ? earth : moss, 6, 3);
    if (i % 3 === 0) rosette(s, at, r * 0.82, u, side);
    if (i % 2 === 1)
      s.oval([u + 0.33, v + 0.27 * side, h + r * 1.61], [r * 0.88, r * 0.56, r * 0.69], moss, 6, 3);
  }
}
function post(s: SiteTool, a: Room, left: boolean) {
  const r = a.length * 0.5,
    F = a.depth * 0.5,
    H = a.height,
    c = (r - 12) * (left ? -1 : 1);
  // Sheltered face and the returns are still a timber shoring system.
  s.box([c, F - 10.14, H / 2], [23.4, 9.86, H], earth, 0.42);
  for (let i = 0; i < 4; i++) {
    const u = c - 8.87 + i * 5.92;
    s.box([u, F - 14.68, H * 0.5], [5.83, 1.1, H - 0.34], plank(i + c), 0.138);
    for (const h of [3.4, H - 3.4])
      s.tube(
        [
          [u, F - 15, h],
          [u, F - 15.52, h],
        ],
        0.29,
        iron,
        7,
      );
  }
  for (const sign of [-1, 1]) {
    const x = c + sign * 10.17;
    s.box([x, F - 8.92, H / 2], [3.3, 13.97, H], timber, 0.29);
    for (const z of [3.7, H - 4.25]) {
      s.box([x, F - 9.18, z], [3.62, 13.63, 2.13], black, 0.145);
      for (const y of [F - 4.53, F - 13.87])
        s.tube(
          [
            [x, y, z],
            [x + sign * 1.827, y, z],
          ],
          0.446,
          bronze,
          6,
        );
    }
    for (const y of [F - 12.6, F - 4.68])
      s.box([x + sign * 1.572, y, H / 2], [0.352, 1.81, H - 0.28], oak, 0.081);
    stud(s, [x, F - 14.83, 0.15], [x - sign * 1.4, F - 14.83, H - 0.29], 2.22, -1);
  }
  // Old exposed lime. The holes and chips continue around the corners.
  for (let j = 0; j < 4; j++) {
    const w = 5.77,
      u = c + (j - 1.5) * w;
    const front = F - 6.86 + 0.58 * noise(u);
    s.box([u, front, H / 2], [w - 0.032, 4.64, H], concreteFaces[(j + (left ? 1 : 0)) % 5]!, 0.36);
    for (let i = 0; i < 3; i++) {
      const k = 2.8 + noise(34.17 * i + u) * 17;
      const y = front + 2.365;
      s.tri([u - 1.6, y, 0], [u - 0.2, y, k + 0.5], [u + 0.36, y, 0], i % 2 ? earth : moss);
      const t = H - 8 - noise(i * 25.3 + u) * 11;
      const p: V[] = [
        [u + 2.52, y, t],
        [u + 1.12, y, t - 2.2],
        [u + 1.68, y, t - 3.9],
        [u - 0.65, y, t - 6.29],
      ];
      s.tube(p, [0.108, 0.142, 0.081, 0.01], earth, 4);
    }
  }
  s.box([c, F - 6.91, H - 1.63], [23.81, 10.3, 3.23], timber, 0.26);
  s.box([c, F - 5.71, 1.78], [23.49, 8.72, 3.48], earth, 0.37);
  if (left) {
    const u = c - 12;
    floodScale(s, [u + 18.8, F - 1.03, 2.02], H - 5.2, 7.06, 2.68);
    overflow(s, u + 9.37, F - 6.34, 14.72, 1, 2.136);
    vine(
      s,
      [
        [u + 2.42, F - 3.71, 0.61],
        [u + 4.23, F - 3.55, 10.2],
        [u + 2.83, F - 4.86, 21.94],
        [u + 7.52, F - 4.15, 35.34],
        [u + 8.17, F - 4.91, 46.37],
        [u + 6.6, F - 4.73, H - 1.19],
      ],
      1.93,
      3.06,
      0.95,
      2.11,
      5,
      heart,
      4,
    );
    vine(
      s,
      [
        [u + 12.36, F - 3.21, 0.61],
        [u + 13.78, F - 2.63, 6.8],
        [u + 12.44, F - 3.41, 15.82],
        [u + 7.63, F - 3.81, 21.44],
        [u + 3.29, F - 3.81, 37.59],
        [u + 7.06, F - 5.11, H - 1.17],
      ],
      0.77,
      1.93,
      1.31,
      1,
      3,
      wet,
    );
    vine(
      s,
      [
        [u + 1.5, F - 12.73, 0.79],
        [u + 1.67, F - 7.57, 12.73],
        [u + 3.53, F - 3.49, 19.57],
        [u + 9.48, F - 2.41, 28.71],
        [u + 10.72, F - 2.7, 43],
        [u + 7.7, F - 4.63, H - 1.65],
      ],
      0.86,
      1.02,
      1.4,
      2.71,
      2,
      vein,
    );
    s.box([u + 18.8, F - 2.72, H * 0.5], [7.82, 2.87, H - 2.1], timber, 0.15);
    for (const k of [1, -1]) {
      const w = k === 1 ? 4.48 : 2.24;
      vine(
        s,
        [
          [u + w, F - 1.42, 0.72],
          [u + 6.56, F - 2.18, 5.43],
          [u + 5.63, F - 1.25, 12.48],
          [u + 8.71, F - 1.57, 22.65],
          [u + 4.12, F - 2.16, 29.35],
          [u + 4.45, F - 2.69, 42.53],
          [u + 6.6 + k, F - 3.4, H - 0.43],
        ],
        0.63,
        0.88,
        2.38,
        k,
        3,
        wet,
        4,
      );
    }
    vine(
      s,
      [
        [u + 14.41, F - 2.4, 0.77],
        [u + 11.18, F - 2.13, 5.61],
        [u + 13.24, F - 2.55, 15.11],
        [u + 10.38, F - 1.17, 21.32],
        [u + 4.23, F - 2.36, 33.53],
      ],
      0.42,
      0.59,
      1.6,
      3.85,
      2,
      vein,
      4,
    );
    for (let i = 0; i < 4; i++) {
      const z = 10 + i * 11;
      rosette(s, [u + 4.53 + (i % 2) * 2, F - 2.71, z], 1.71, i, 1, 4.33);
    }
  } else {
    const u = r - 24;
    // The split walks up the pier. The lower shear shows broken facets,
    // while the two longest blades retain a continuous polished edge.
    blade(s, [u + 3.44, F - 3.29, 1.27], [r - 1.21, F - 2.48, H - 1.37], 3.65, 2.02, 4);
    blade(s, [u + 3.25, F - 2.89, 1.24], [r - 1.06, F - 2.47, 37.61], 2.59, 1.65, 11.38);
    blade(s, [u + 3.28, F - 3.24, 3.36], [r - 10.28, F - 1.03, 46.16], 2.04, 1.46, 9);
    blade(s, [u + 3.63, F - 2.6, 1.36], [r - 2.74, F - 1.86, 21.23], 2.35, 1.12, 2.32);
    blade(s, [u + 2.08, F - 1.82, 1.31], [r - 12.82, F - 1.51, 22.12], 1.82, 1.12, 6.4);
    for (let i = 0; i < 7; i++) {
      const z = i * 4 + 0.87;
      const x = u + 2.15 + i * 2.2;
      blade(
        s,
        [x, F - 1.28, z],
        [x + 2.22 + noise(i) * 5, F - 0.74, z + 4 + noise(i * 11) * 6],
        1.07,
        0.6,
        7 + i,
      );
    }
    vine(
      s,
      [
        [u + 7.87, F - 1.19, 0.29],
        [u + 7.58, F - 1.14, 2.06],
        [u + 10.37, F - 1.12, 5.92],
        [u + 12.7, F - 1.11, 7.73],
        [r - 2.3, F - 2.51, 17.41],
      ],
      0.62,
      0.086,
      0.5,
      2,
      2,
    );
    socketStone(s, r - 4.51, F - 3.19, 1, H - 5.47);
  }
  for (const j of [-1, 1]) {
    const x = c + j * 10.37;
    for (const h of [5, 18, H - 5]) {
      s.box([x, F - 2.14, h], [2.78, 1.46, 3.65], black, 0.14);
      for (const dz of [-1, 1])
        s.tube(
          [
            [x, F - 1.55, h + dz],
            [x, F - 0.92, h + dz],
          ],
          0.345,
          bronze,
          6,
        );
    }
  }
  feet(s, c, F - 2.13, 23, 0.12);
  for (let i = 0; i < 5; i++) {
    const x = c - 8.4 + i * 4.07;
    if (i === 2 && left) continue;
    rosette(s, [x, F - 1.88, 1.89 + noise(x) * 1.73], 1.21, x, 1, 1.06);
  }
}

function windowSill(s: SiteTool, a: Room) {
  const n = a.length - 48,
    r = n * 0.5,
    F = a.depth * 0.5,
    S = a.sill;
  s.box([0, F - 8.58, (S - 2.1) * 0.5], [n, 13.62, S - 2.1], earth, 0.38);
  const count = Math.ceil(n / 7.6),
    w = n / count;
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * w - r;
    const z = S - 2.02 - noise(i) * 0.77;
    s.box([x, F - 3.11, z * 0.5], [w - 0.07, 2.39, z], concreteFaces[(i + 1) % 5]!, 0.24);
    s.box([x, F - 14.96, (S - 1.71) / 2], [w - 0.11, 1.71, S - 1.71], plank(x), 0.124);
    if (i % 2 === 0) rosette(s, [x, F - 1.71, 11.2 + noise(i) * 1.86], 0.92, i * 7, 1, 4.11);
    s.box([x, F - 8.21, S - 1.25], [w - 0.065, 14.59, 2.5], i % 2 ? oak : timber, 0.127);
  }
  for (const i of [-1, 1]) {
    const pts: V[] = Array.from({ length: 10 }, (_, j) => [
      -r + 1 + ((n - 2) * j) / 9,
      F - 2.08 + i * 0.62 * Math.sin(j * 2.3),
      S - 2.17 + i * (1.27 * Math.cos(j * 1.37)) - 0.92,
    ]);
    vine(s, pts, 1.02, 0.76, 1.6, 1.44 * i, 3, i < 0 ? wet : split, 2);
  }
  vine(
    s,
    [
      [-r + 0.9, F - 5.92, S - 1.16],
      [-r * 0.55, F - 4.77, S - 1.94],
      [-0.26 * r, F - 1.97, S - 1.55],
      [0, F - 1.36, S - 4.6],
      [r * 0.21, F - 1.49, 8.15],
      [r * 0.25, F - 1.6, 3.92],
    ],
    0.74,
    0.09,
    0.77,
    3,
    2,
    vein,
  );
  for (let j = 0; j < Math.ceil(n / 6); j++) {
    const u = -r + 2.47 + (n - 4.94) * noise(5.43 * j);
    const h = noise(u) * 6 + 2;
    vine(
      s,
      [
        [u - 0.45, F - 1.61, 0.3],
        [u - 1.12, F - 1.69, 3.87],
        [u, F - 1.68, 6.12],
        [u + 0.75, F - 1.37, h + 3.64],
      ],
      0.49,
      0.11,
      0.54,
      j,
      1,
      wet,
      2,
    );
    if (j % 2) rosette(s, [u, F - 1.61, 5.46], 1.12, 2.34 * j, 1, 2.2);
  }
  feet(s, 0, F - 1.58, n - 2, 0.11);
}

function wall(s: SiteTool, a: Room) {
  const n = a.length,
    r = n / 2,
    H = a.height,
    F = -a.depth * 0.5;
  s.box([0, F + 8.93, H / 2], [n, 9.36, H], earth, 0.32);
  const panels = Math.ceil(n / 7.3),
    w = n / panels;
  for (let i = 0; i < panels; i++) {
    const u = (i + 0.5) * w - r;
    s.box([u, F + 4.31, H / 2], [w - 0.064, 2.68, H - 0.37], concreteFaces[i % 5]!, 0.22);
    s.box([u, F + 13.64, H / 2], [w - 0.07, 1.12, H - 0.38], plank(u * 1.75), 0.17);
    for (const h of [4.35, H - 4.33])
      s.tube(
        [
          [u, F + 14, h],
          [u, F + 14.46, h],
        ],
        0.296,
        iron,
        6,
      );
    const v = F + 2.91;
    const height = 5.13 + 17 * noise(i);
    s.tri([u - 1.86, v, 1.98], [u + 0.77, v, height], [u + 2.08, v, 1.98], earth);
    if (i % 3 === 1) rosette(s, [u - 1.58, F + 2.94, 3 + noise(i * 2.31) * 8], 1.41, i, -1, 1.81);
  }
  for (const h of [1.86, H - 1.86]) s.box([0, F + 8.13, h], [n - 0.21, 13.72, 3.64], timber, 0.29);
  const cols = Math.ceil(n / 13.72);
  for (let j = 0; j <= cols; j++) {
    const x = (n - 4) * (j / cols - 0.5);
    s.box([x, F + 2.62, H / 2], [2.81, 3.77, H - 0.018], oak, 0.24);
    stud(s, [x, F + 14.82, 0.24], [x - 0.21, F + 14.82, H - 0.25], 2.38, 1);
    for (const z of [5.23, H - 4])
      s.tube(
        [
          [x, F + 1, z],
          [x, F + 0.41, z],
        ],
        0.373,
        iron,
        7,
      );
    if (j > 0) stud(s, [x - 1.28, F + 14.83, H - 11.47], [x - 10.52, F + 14.83, H - 2], 2.03, 1);
    if (j % 3 === 1) socketStone(s, x, F + 1.48, -1, 11.42);
  }
  // Sink the copper elbow into the first panel, leaving room for the bend.
  overflow(s, -r + 9.26, F + 5.31, 15.83, -1, 1.78);
  for (let j = 0; j < 2; j++)
    vine(
      s,
      [
        [-r + 2.4, F + 2.13, 1.83],
        [-r + 5.43, F + 2.07, 9.3],
        [-r + 3.14, F + 2.18, 27.86],
        [-r + 7.42 + j * 4.82, F + 2.08, 40.54],
        [-r + 7.71, F + 3.46, H - 1.58],
      ],
      0.74 + j * 0.16,
      1.09,
      1.22 + j * 0.73,
      j,
      3,
    );
  for (const sign of [-1, 1]) {
    const x = sign * (r - 1.36);
    s.box([x, F + 8.1, H / 2], [2.67, 14.23, H], oak, 0.16);
    for (const z of [3.71, H - 3.71]) {
      s.box([x, F + 8, z], [2.716, 14.5, 2.1], iron, 0.086);
      for (const v of [F + 2.33, F + 13.73])
        s.tube(
          [
            [x, v, z],
            [x + sign * 1.359, v, z],
          ],
          0.42,
          rust,
          6,
        );
    }
  }
  feet(s, 0, F + 2.26, n - 2, 0.3, -1);
}

export function room(s: SiteTool, a: Room) {
  if (a.part === 'roof') canopy(s, a);
  else if (a.part === 'wall') wall(s, a);
  else if (a.part === 'cover') windowSill(s, a);
  else post(s, a, a.part === 'left');
}
