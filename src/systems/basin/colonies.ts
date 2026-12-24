import * as T from 'three';
import type { Species } from '@/generation/world-study/crystal-fauna';
import type { Shell } from '../crystal/colony-shell';
import { randomStream } from '../crystal/forest';
import { Clay, sin, cos, TAU, type Point } from '../cinder/craft';

const arch = (x: number) => sin(Math.PI * x);

const { pow, abs } = Math;
// Curved laminaria. The hanging bladders start exactly on the lower seam
// of their blade and narrow into threads. Backlit holes are in the shader.
function bladder(s: Shell) {
  const count = 3 + s.stage;
  for (let j = 0; j < count; j++) {
    const a = j * 2.41;
    const h = j ? 6.05 + 1.64 * cos(a) + 0.91 * s.stage : 10.84 + s.stage * 0.59;
    const length = j ? 4.61 + 1.23 * sin(a) : 6.48;
    function blade(t: number, edge: number): Point {
      const w = (0.15 + 1.43 * arch(t) ** 0.52) * (1.05 - t * 0.53);
      const x = length * (-0.48 + 0.97 * t + 0.29 * t * t - 0.26 * sin(t * 5.32)) + 0.34 * cos(a);
      const y = h * (1 - (1 - t) ** 3) + 0.71 * sin(6.33 * t) + edge * w * 0.49 - 1.86 * t ** 6;
      const z = 1.13 * sin(a + 4.1 * t) + w * edge + 0.16 * sin(7 * edge + t * 4);
      return [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)];
    }
    s.patch(4, 10, [2, 5], (u, v) => [...blade(v, u * 2 - 1), 0.07, 0.073 + 0.19 * u, 0.08 + 0.06 * v]);
    for (let i = 0; i < 2; i++) {
      const root = blade(0.49 + i * 0.34, -0.91);
      const w = (i ? 0.75 : 1.17) * (j ? 0.77 : 1);
      const fall = w * (3.23 + 0.47 * j);
      s.patch(i ? 6 : 8, i ? 5 : 6, i ? [3, 2] : [4, 3], (u, v) => {
        const r = w * arch(v) ** 0.7 * (1.83 - 1.71 * v);
        return [
          root[0] + r * cos(u * TAU),
          root[1] - fall * (1 - v),
          root[2] + r * sin(u * TAU),
          0.96,
          0.11,
          0.22 + 0.68 * v,
        ];
      });
    }
  }
}

function polyps(s: Shell) {
  const h = 7.49 + 0.48 * s.stage;
  const r = 3.18 + 0.21 * s.stage;
  const ribs = 18 + s.stage * 4;
  function lip(a: number): Point {
    return [1.22 + r * cos(a), h + 0.39 * cos(10 * a) + 0.77 * sin(a), r * sin(a)];
  }
  s.patch(30, 8, [13, 3], (u, v) => {
    const a = TAU * u + (0.28 - v * 0.28);
    const d = (0.62 + 0.33 * pow(v, 4) + 0.26 * pow(1 - v, 4) + 0.05 * cos(10 * a)) * r;
    const edge = lip(a);
    return [
      1.22 * v * v + d * cos(a),
      edge[1] * v,
      d * sin(a),
      v > 0.83 ? 0.97 : 0.32 + 0.05 * cos(a * 10),
      0.18,
      0.03,
    ];
  });
  s.patch(30, 3, [13, 1], (u, v) => {
    const a = u * TAU,
      q = lip(a);
    const d = r * (1 - 0.99 * v);
    return [1.22 + d * cos(a), q[1] - 2.51 * v * v, d * sin(a), 1, 0.17, -1];
  });
  for (let i = 0; i < ribs; i++) {
    const a = (i * TAU) / ribs;
    const tip = lip(a);
    const l = 3.67 + 0.64 * sin(i * 7.17) + 0.59 * s.stage;
    const turn = sin(i * 0.72);
    s.patch(2, 6, [1, 2], (u, v) => {
      const w = (u - 0.5) * 0.32 * (1.01 - v) ** 0.61;
      const reach = 2.69 * v + 0.43 * sin(v * 5.14);
      const x = cos(a) * reach - sin(a) * w;
      const z = sin(a) * reach + cos(a) * w + 0.19 * sin(v * 8 + turn);
      return [
        tip[0] + x + 2.81 * v * v + 0.39 * turn * sin(v * 5),
        tip[1] + l * v + 0.72 * sin(3 * i) * v * v,
        tip[2] + z,
        0.95 - v * 0.61,
        0.46 + v * 0.37,
        0.31 + 0.64 * v,
      ];
    });
  }
}

// Blue-black valves close around a recessed mantle. A fine sawtooth row
// belongs to each lip, so its bite follows the exact same displacement.
function seam(s: Shell) {
  const h = 11.3 + s.stage * 0.68,
    teeth = 9 + 2 * s.stage;
  for (const side of [-1, 1]) {
    const curve = (t: number) => pow(Math.max(0.0001, arch(t)), 0.74);
    const breadth = (t: number) => curve(t) * (3.72 + 0.84 * (1 - t));
    const opening = (t: number) => curve(t) * (1.64 + 0.61 * cos(t * 2.4));
    const lip = (t: number) => 2.39 * curve(t);
    s.patch(12, 13, [5, 6], (u, t) => {
      const a = u * 2.37;
      const x = opening(t) * cos(a * 0.63) + breadth(t) * sin(a) * 0.86;
      return [side * x + 0.34 * t, h * t, lip(t) * cos(a) - 0.49 * u, 0.042, u < 0.09 ? 0.21 : 0.023, 0.028];
    });
    s.patch(4, 11, [2, 6], (u, t) => {
      const b = opening(t);
      return [
        side * b * (1 - u) + 0.34 * t,
        h * t,
        lip(t) * (1 - 0.94 * u) + 0.05,
        0.96 - u * 0.58,
        0.09,
        0.23 * (1 - u),
      ];
    });
    for (let j = 0; j < teeth; j++) {
      const u = 0.12 + (0.74 * j) / teeth;
      const p = opening(u);
      s.patch(2, 2, [1, 1], (v, t) => {
        const y = u + (((v - 0.5) * 0.78) / teeth) * (1 - 0.96 * t) + 0.021 * t;
        const x = p * (1 - 0.45 * t);
        return [
          side * x + 0.34 * u,
          h * y,
          lip(u) + 0.094 + 0.19 * arch(v) - 0.32 * t,
          0.39,
          0.75 + 0.24 * t,
          0.31,
        ];
      });
    }
  }
}

function bubbles(s: Shell) {
  const rand = randomStream(4213);
  const curl = (t: number) => TAU * (1.06 * t + 0.1);
  for (let i = 0; i < 11 + 6 * s.stage; i++) {
    const v = (i * 0.618034) % 1,
      a = curl(v);
    const r = 0.26 + 0.25 * rand(),
      w = i % 6 ? 0.026 + 0.045 * rand() : 0.097 + 0.097 * rand();
    const q: Point = [r * cos(a) + 0.17 * (rand() - 0.5), v * 37 + 1.88, r * sin(a) + 0.31 * (rand() - 0.5)];
    if (s.distant && i > 9 && i % 3 !== 0) continue;
    s.patch(
      i % 6 ? 6 : 10,
      i % 6 ? 4 : 6,
      i % 6 ? [3, 2] : [5, 3],
      (u, t) => {
        const b = TAU * u,
          d = arch(t) * w;
        return [q[0] + d * cos(b), q[1] - w * 33 * cos(Math.PI * t), q[2] + d * sin(b), 0.97, 0.91, 0.56];
      },
      q,
    );
  }
  for (let j = 0; j < 4; j++) {
    if (s.distant && j > 1) break;
    s.patch(2, 24, [1, 11], (u, v) => {
      const a = curl(v) + 0.18 * cos(v * 7 + j);
      const r = 0.319 + 0.031 * sin(v * 11 + j * 0.54) + 0.068 * cos(j * 4.7) + 0.029 * u;
      return [cos(a) * r, 39 * v + 1.27 * sin(v * 12 + j), sin(a) * r, 0.71, 0.53, u === 0.5 ? 0.91 : 0.17];
    });
  }
}

function shoal(s: Shell) {
  const rand = randomStream(6172);
  for (let i = 0; i < 13 + s.stage * 5; i++) {
    const lead = i < 3;
    const t = i / (12 + s.stage * 5);
    const a = lead ? -0.61 - 1.56 * i : t * 3.84 - 0.7;
    const rad = (lead ? 0.24 : 0.31) + 0.31 * rand();
    const centre: Point = [rad * cos(a), (lead ? 6 + i * 6.1 : 6 + t * 18) + rand() * 4, rad * sin(a)];
    const size = lead ? 0.586 - 0.07 * i : 0.234 * (1 - 0.42 * t) + 0.089 * rand();
    const theta = lead ? 0.24 - 0.23 * i : -0.25 + 0.24 * a;
    if (s.distant && !lead && (s.remote ? i % 3 !== 0 : i % 3 === 1)) continue;
    function at(x: number, y: number, z: number): Point {
      const bow = 0.101 * x * x;
      return [
        centre[0] + size * (x * cos(theta) - (z + bow) * sin(theta)),
        centre[1] + size * 19 * (y + 0.105 * x * sin(0.7 + 1.4 * i) - 0.11 * x),
        centre[2] + size * (x * sin(theta) + (z + bow) * cos(theta)),
      ];
    }
    s.patch(
      lead ? 8 : 5,
      lead ? 7 : 4,
      lead ? [4, 3] : [3, 2],
      (u, v) => {
        const a = u * TAU,
          w = arch(v) ** 0.64 * (0.41 - 0.21 * v) + 0.027;
        return [
          ...at(0.81 - v * 1.45, w * sin(a), 0.61 * w * cos(a)),
          0.73,
          0.76 * pow(Math.max(0, -sin(a)), 3),
          0.19,
        ];
      },
      centre,
    );
    for (const side of [-1, 1]) {
      s.patch(
        2,
        2,
        [1, 1],
        (u, v) => [
          ...at(-0.59 - 0.49 * v + 0.136 * (1 - u) * v, side * (0.031 + 0.33 * v * u), 0.032 * sin(4 * v)),
          0.87,
          0.31 + 0.5 * u,
          0.36,
        ],
        centre,
      );
      if (lead) {
        s.patch(
          2,
          2,
          [1, 1],
          (u, v) => [...at(0.39 - 0.39 * v, 0.073 - 0.26 * v, 0.18 * side * (1 + v * u)), 0.48, 0.76, 0.21],
          centre,
        );
        s.patch(
          4,
          1,
          [3, 1],
          (u, v) => [
            ...at(0.594 + 0.081 * v * cos(TAU * u), 0.061 + 0.088 * v * sin(TAU * u), side * 0.183),
            0.014,
            0.14,
            -1,
          ],
          centre,
        );
      }
    }
    s.patch(
      2,
      2,
      [2, 1],
      (u, v) => [...at(0.28 - 0.67 * u, 0.21 + 0.29 * arch(u) * v, 0), 0.87, 0.62, 0.11],
      centre,
    );
  }
}

// A tall fluted bell with a pleated underside, a warm ovary, ruffled oral
// arms and much finer perimeter threads. No unlit planes crossing the bell.
function medusa(s: Shell) {
  const k = s.stage;
  s.patch(76, 13, [38, 6], (u, v) => {
    const a = TAU * u;
    const fold = 0.5 + 0.5 * cos(a * 19);
    const r = 0.68 * sin(v * 1.69) * (1 + 0.043 * fold + 0.016 * cos(a * 7));
    const y = 52.9 - 20 * (1 - cos(1.5 * v)) + 1.04 * fold * pow(v, 4);
    return [
      r * cos(a),
      y,
      r * sin(a),
      0.22 + 0.53 * fold,
      0.078 + 0.5 * pow(v, 6),
      0.12 + 0.35 * fold + 0.21 * pow(v, 5),
    ];
  });
  s.patch(76, 6, [38, 2], (u, v) => {
    const a = TAU * u,
      pleat = 0.5 + 0.5 * cos(a * 19);
    const r = (0.675 - 0.59 * v) * (1 + 0.043 * pleat + 0.016 * cos(a * 7));
    const y = 34.34 + 2.14 * arch(v) + 1.06 * pleat;
    return [r * cos(a), y, r * sin(a), 0.45, 0.27 + v * 0.51, 0.09 + 0.61 * pleat * v];
  });
  s.patch(24, 9, [11, 4], (u, v) => {
    const a = TAU * u,
      r = 0.263 * arch(v) ** 0.61 * (1 + 0.16 * cos(9 * a + 3 * v));
    return [r * cos(a), 30 + 10.31 * v, r * sin(a), 0.89, 0.89, 0.72];
  });
  for (let j = 0; j < 6 + k; j++) {
    const a = 2.4 * j;
    s.patch(6, 19, [3, 9], (u, v) => {
      const angle = a + 0.76 * sin(5 * v + j) + v * 2.84;
      const r = 0.151 + 0.078 * sin(v * 11 + j);
      const edge = (u - 0.5) * 0.27 * (1 - 0.88 * v);
      const ruffle = 0.097 * sin(v * 37 + u * 3 + 2 * j) * abs(2 * u - 1) * (1 - v);
      return [
        (r + ruffle) * cos(angle) + edge * sin(angle) + 0.23 * v,
        34 - v * (23.4 + 5.9 * cos(j)) + 0.96 * sin(u * 11 + v * 21),
        (r + ruffle) * sin(angle) - edge * cos(angle),
        0.66,
        0.38 * abs(2 * u - 1),
        0.23 + 0.16 * abs(2 * u - 1),
      ];
    });
  }
  const n = 24 + k * 6;
  for (let j = 0; j < n; j++) {
    if (s.distant && j % 2) continue;
    const a = (j / n) * TAU;
    s.patch(1, 19, [1, 7], (u, v) => {
      const r = 0.62 - 0.32 * v + 0.07 * sin(j * 0.7 + v * 11);
      const angle = a + 0.18 * sin(9.1 * v + j) + 0.42 * v;
      const w = (u - 0.5) * (0.024 - 0.017 * v);
      return [
        r * cos(angle) + w * sin(angle) + 0.186 * v,
        34.61 - v * (20.6 + 10.93 * cos(j * 7)),
        r * sin(angle) - w * cos(angle),
        0.31,
        0.41,
        0.61,
      ];
    });
  }
}

export function colony(s: Shell, id: Species['id']) {
  switch (id) {
    case 'Resin':
      bladder(s);
      break;
    case 'Moss':
      polyps(s);
      break;
    case 'Slick':
      seam(s);
      break;
    case 'Brume':
      bubbles(s);
      break;
    case 'Cinder':
      shoal(s);
      break;
    case 'Veil':
      medusa(s);
      break;
    default:
      throw new Error('破膜盆地未知群落 ' + id);
  }
  return s.geometry();
}

export function chip() {
  const g = new Clay();
  for (let j = 0; j < 5; j++) {
    const a = j / 5 - 0.4,
      b = a + 0.21;
    g.quad(
      [-0.61, 0.076, a * 0.71],
      [0.54, 0.11 * arch(a + 0.5), a],
      [0.61, 0.17 * arch(b + 0.5), b],
      [-0.68, 0.08, b * 0.71],
      0x793c4c,
      0xe8c8b1,
    );
  }
  const geo = g.geometry();
  geo.rotateZ(0.36);
  geo.name = '碎珠母';
  return geo;
}

export function chipMaterial() {
  return new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.28,
    metalness: 0.16,
  });
}
