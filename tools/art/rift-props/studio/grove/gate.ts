import type { P, SiteTool, V } from '../../../../../src/systems/crystal/sites/design';
import {
  add,
  blade,
  noise,
  moss,
  rosette,
  spline,
  tau,
} from '../../../../../src/systems/crystal/sites/grove/fibres';
import {
  bronze,
  floodScale,
  iron,
  oak,
  patina,
  rust,
  tar,
  timber,
  worn,
} from '../../../../../src/systems/crystal/sites/grove/waterworks';

const grey: P = ['slate', 0x58564a],
  pale: P = ['stone', 0x726959];
const fibres: P[] = [
  ['bark', 0xe5d3b1],
  ['bark', 0xcebc9e],
  ['bark', 0x807462],
  ['bark', 0xb7ac98],
  ['bark', 0x8c7664],
];

// The head of each runner bears on the next stone behind, so the downstream
// view is almost vertical while the upstream view steps down to the bed.
function piers(s: SiteTool) {
  for (const f of [-1, 1]) {
    const u = f * 10.1;
    s.box([u, -2.25, 2.32], [3.8, 19.5, 4.64], grey, 0.37);
    for (let i = 0; i < 4; i++) {
      const v = 4.25 - 4.15 * i,
        h = 10.91 - i * 2.25;
      s.box([u, v, 4.6 + h / 2], [3.76, 4.12, h], i % 2 ? grey : pale, 0.29);
      const x = f * (11.88 - 0.16 * noise(i * 6.3));
      for (let j = 0; j < 4; j++) {
        const y = v + noise(i * 8 + j) * 2.88 - 1.44;
        const z = 5 + h * noise(i * 4 + j) * 0.57;
        s.tri([x, y, z], [f * 11.92, y + 0.16, z + 0.24], [x, y + 0.43, z + 0.6], grey);
      }
      if (i === 0) continue;
      s.oval([u, v + 0.41, 4.6 + h], [1.3, 1.15, 0.19 + 0.14 * noise(i * 6)], moss, 8, 4);
      if (i === 1 || i === 3) rosette(s, [u + 0.54 * f, v + 1.03, 4.84 + h], 0.78, u + i);
    }
    for (const d of [-1, 1]) {
      const v = d > 0 ? 6.57 : -1.2;
      s.box([f * 9.02, v, 7.91], [1.81, 0.84, 15.46], iron, 0.14);
      s.box([f * 9.02, v + 0.39 * d, 7.88], [0.74, 0.39, 15.29], patina, 0.061);
      for (let j = 0; j < 3; j++) {
        const h = 2.22 + j * 5;
        s.tube(
          [
            [f * 9.02, v + 0.37 * d, h],
            [f * 9.02, v + 0.82 * d, h],
          ],
          0.39,
          bronze,
          6,
        );
      }
    }
    s.box([f * 8.12, 2.59, 7.9], [0.49, 7.9, 15.39], rust, 0.116);
    s.box([0, dryEdge(f), 0.84], [16.84, 1.18, 1.67], grey, 0.24);
  }
  floodScale(s, [-10.8, 6.65, 4.38], 10.68, 1.44, 0.54);
}
function dryEdge(f: number) {
  return f < 0 ? -0.7 : 4.16;
}

function yoke(s: SiteTool) {
  s.box([0, 3.05, 18.46], [21.6, 3.22, 2.08], iron, 0.25);
  for (const f of [-1, 1]) {
    const u = f * 9.49;
    s.box([u, 3.05, 16.88], [2.84, 3.06, 2.94], iron, 0.18);
    // Forged concave fillet below each shoulder.
    const curve = (j: number, v: number): V => [
      f * (6.42 + 1.93 * Math.sin((j * tau) / 32)),
      v,
      15.69 + 1.91 * Math.cos((j * tau) / 32),
    ];
    for (let j = 0; j < 8; j++) {
      s.quad(curve(j, 1.54), curve(j, 4.56), curve(j + 1, 4.56), curve(j + 1, 1.54), iron);
      for (const v of [1.54, 4.56]) s.tri(curve(j, v), curve(j + 1, v), [8.59 * f, v, 17.75], iron);
    }
    s.box([f * 8.82, 3.05, 19.62], [3.83, 2.25, 0.59], rust, 0.17);
    // Clear bore at both ends of the lifting beam, with a worn inside edge.
    s.ring([f * 8.82, 3.05, 21.38], 'v', 1.181, 0.439, iron, 24, 12);
    s.ring([f * 8.82, 3.275, 21.38], 'v', 0.808, 0.076, worn, 24, 5);
    for (const v of [1.52, 4.59]) {
      const d = v < 3 ? -1 : 1;
      s.tube(
        [
          [u, v, 17.27],
          [u, v + 0.28 * d, 17.27],
        ],
        0.62,
        rust,
        12,
      );
      s.tube(
        [
          [u, v + 0.24 * d, 17.27],
          [u, v + 0.56 * d, 17.27],
        ],
        0.447,
        bronze,
        6,
      );
    }
  }
  s.box([0, 3.05, 18.52], [4.12, 3.9, 2.46], rust, 0.18);
  s.box([0, 3.05, 20.06], [2.76, 2.72, 0.77], bronze, 0.13);
  s.box([0, 3.05, 12.36], [4.17, 3.87, 0.76], bronze, 0.13);
  for (const f of [-1, 1])
    for (const d of [-1, 1]) {
      const u = f * 1.55,
        v = 3.05 + d * 1.23;
      s.tube(
        [
          [u, v, 12.68],
          [u, v, 12.91],
        ],
        0.17,
        iron,
        6,
      );
    }
  s.tube(
    [
      [0, 3.05, 12.52],
      [0, 3.05, 17.61],
    ],
    0.926,
    rust,
    18,
  );
  // A continuous square thread. Its land is polished only on the pressure face.
  const thread = (j: number, r: number, dh: number): V => [
    r * Math.cos((j * tau) / 18),
    3.05 + r * Math.sin((j * tau) / 18),
    12.59 + (j * 0.91) / 18 + dh,
  ];
  for (let i = 0; i < 94; i++) {
    const land = (a: number, b: number, c: number, d: number, p: P) =>
      s.quad(thread(i, a, b), thread(i + 1, a, b), thread(i + 1, c, d), thread(i, c, d), p);
    land(0.9, 0, 1.163, 0.061, rust);
    land(1.163, 0.061, 1.163, 0.31, bronze);
    land(1.163, 0.31, 0.9, 0.37, worn);
  }
}

function gate(s: SiteTool) {
  s.box([0, 1.59, 3.57], [16.87, 6.03, 4.61], timber, 0.16);
  // Split out a tapered, ragged bite from the upper plank. The splinters
  // follow the grain. The pressure pad is seated on the unbroken upper face.
  const start = -8.36,
    front = 4.58,
    back = -1.42;
  const point = (i: number, v: number): V => [
    start + (i * 16.72) / 24,
    v,
    7 + 0.096 * i + (noise(51.34 * i) - 0.51) * 0.57,
  ];
  for (let i = 0; i < 24; i++) {
    const a = point(i, front),
      b = point(i + 1, front),
      c = point(i + 1, back),
      d = point(i, back);
    const top = ([x, v]: V): V => [x, v, 12.05];
    s.quad(a, b, c, d, oak);
    s.quad(a, b, top(b), top(a), timber);
    s.quad(c, d, top(d), top(c), timber);
    s.quad(top(a), top(b), top(c), top(d), oak);
    if (i === 0 || i === 23) {
      const p = i === 0 ? d : c,
        q = i === 0 ? a : b;
      s.quad(p, q, top(q), top(p), tar);
    }
    if (i > 1 && i < 23 && noise(i * 0.77) > 0.25) {
      const tip = add(a, [-1.22 - noise(i), 0.49, -0.33 - noise(i) * 0.75]);
      const k = add(a, [0.18, -0.88, 0.59]);
      s.tri(a, b, tip, oak);
      s.tri(a, k, tip, timber);
      s.tri(k, b, tip, tar);
    }
  }
  for (let j = 0; j < 16; j++) {
    const u = noise(j) * 10.14 - 7.9,
      h = j % 2 ? 1.58 + noise(j + 19) * 3.81 : 9.67 + noise(j + 19) * 1.96;
    s.tri(
      [u, 4.624, h],
      [u + 0.6, 4.672, h + 0.07],
      [u + 1.62 + noise(j * 6) * 3.1, 4.655, h + 0.15],
      j % 3 ? oak : tar,
    );
  }
  for (const u of [-7.28, 7.28])
    for (const h of [3.57, 10.29])
      for (const v of [4.51, -1.28]) {
        s.tube(
          [
            [u, v, h],
            [u, v + Math.sign(v) * 0.39, h],
          ],
          0.398,
          bronze,
          6,
        );
      }
}

// A bundle under compression flattens against the broken upper plank.
// Each strand twists from the old channel, through the breach and down
// over the downstream oak. Ends taper independently where the roots fork.
function whaleRoots(s: SiteTool) {
  const forks: V[][] = [
    [
      [-1.83, 5.76, 5.68],
      [-3.58, 5.51, 2.68],
      [-5.78, 6.85, 0.93],
      [-8.53, 7.91, 0.18],
    ],
    [
      [-0.68, 6.75, 5.44],
      [-1.92, 7.24, 2.39],
      [-1.26, 8.03, 1.05],
      [1.31, 9.74, 0.18],
    ],
    [
      [-1.65, 7.05, 4.87],
      [-2.38, 7.36, 2.63],
      [-2.5, 9.11, 1.14],
      [-0.17, 11.84, 0.18],
    ],
    [
      [-1.22, 6.82, 5.58],
      [-0.76, 6.01, 3.21],
      [2.58, 6.32, 1.08],
      [5.95, 8.73, 0.18],
    ],
    [
      [0.51, 6.05, 5.96],
      [0.67, 6.33, 4.45],
      [1.96, 6.24, 2.01],
      [6.92, 7.55, 0.21],
    ],
  ];
  for (let j = -2; j <= 2; j++) {
    const knots: V[] = [
      [2.83 * j - 1, -9.1 - noise(j * 5) * 2.56, 0.24],
      [j * 1.54 + Math.cos(j * 2.1), -5.47 - noise(j * 8), 1.16 + noise(j)],
      [j - 0.8 + Math.sin(j * 2.1), -3.86, 3.16 + noise(j * 5) * 2.31],
      [j - 0.56, -1.26, 6.75],
      [j + 0.63, 2.46, 6.57],
      [j + 0.83, 4.86, 6.61],
      ...forks[j + 2]!,
    ];
    const spine = spline(knots, 3);
    const r = spine.map(
      (_, i) =>
        0.087 +
        (j === 0 ? 1.31 : j === 2 ? 0.77 : 0.97) * Math.sin((i * Math.PI) / (spine.length - 1)) ** 0.84,
    );
    s.tube(spine, r, fibres[j + 2]!, 10);
    for (let k = 0; k < 4; k++) {
      const strand = spine.map((p, i) => {
        const theta = (k * tau) / 4 + i * 0.38 + j;
        const turn = Math.cos(theta);
        const bend = Math.sin((i * tau) / 18);
        return add(p, [Math.sin(theta), turn * bend, turn * Math.cos((i * tau) / 18)], r[i]! * 0.924);
      });
      s.tube(
        strand,
        r.map((a) => a * (0.248 + 0.037 * k)),
        fibres[(k + j + 3) % 5]!,
        5,
      );
    }
  }
  for (let j = 0; j < 4; j++) {
    const h = 7.9 + j * 1.29;
    blade(
      s,
      [1 + j * 0.3, 5.29, 6.09],
      [7.48 - j * 0.29, 6.24, h],
      0.53 + 0.31 * noise(j * 0.87),
      0.51,
      j + 3,
    );
  }
  for (let i = 0; i < 3; i++) {
    const twigs = spline(
      [
        [-2.2, 7.05, 2.74],
        [-0.53, 7.35, 5.83],
        [2.43, 6.72, 7.11 + i * 0.46],
        [3.98, 5.86, 8.81 + i * 0.51],
        [5.67 - i * 0.29, 4.53, 11.07],
      ],
      4,
    );
    s.tube(
      twigs,
      twigs.map((_, j) => 0.64 - 0.036 * j),
      fibres[i]!,
      7,
    );
  }
  rosette(s, [-7.12, 5.17, 5.63], 0.67, 7);
}
export function cover(frame: SiteTool, load: SiteTool) {
  piers(frame);
  gate(frame);
  yoke(load);
  whaleRoots(load);
}
