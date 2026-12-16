import * as T from 'three';
import type { Species } from '@/generation/world-study/crystal-fauna';
import type { Shell } from '../crystal/colony-shell';
import { randomStream } from '../crystal/forest';
import { Clay, sin, cos, TAU, type Point } from '../cinder/craft';

const arch = (x: number) => sin(Math.PI * x);

// Horizontal units for a moving volume are fractions of its live ellipse.
// Ground colonies use map units and a planted root. Layers are dye, nacre
// and transmitted light, which are animated by the same hit and death state.
function bladder(s: Shell) {
  s.patch(7, 6, (u, v) => {
    const a = u * TAU,
      r = (1.93 - v * 1.64) * (0.91 + 0.23 * cos(a * 4));
    return [
      v * v * 4.46 + r * cos(a),
      v * (10.41 + 4.1 * sin(v * 2.81)),
      r * sin(a),
      0.09 + 0.11 * v,
      0.16 * v,
      0.04,
    ];
  });
  for (let i = 0; i < 3 + s.stage; i++) {
    const a = 2.41 * i + 0.41,
      dist = 3.71 + 0.81 * cos(i * 2.11);
    const at = (t: number): Point => [
      3.61 * t + dist * cos(a) * t,
      3 + 8.1 * t - 2.97 * (i % 3) * t + arch(t) * 3.4,
      dist * sin(a) * t,
    ];
    s.patch(3, 5, (u, v) => {
      const [x, y, z] = at(v);
      const w = (u - 0.5) * (1.9 - 1.41 * v);
      return [x + w * sin(a), y + 0.42 * arch(u), z - w * cos(a), 0.14, 0.094 * arch(v), 0.068 * u];
    });
    const [x, y, z] = at(1);
    const h = 3.74 + 1.37 * sin(i * 1.6);
    s.patch(8, 6, (u, v) => {
      const b = u * TAU,
        r = h * 0.38 * arch(v) ** 0.71 * (0.36 + 1.04 * v);
      return [x + r * cos(b), y - h * v, z + r * sin(b), 0.82 + 0.18 * v, 0.36 * arch(v), 0.26 + 0.54 * v];
    });
    s.patch(2, 4, (u, v) => [
      x + (u - 0.5) * 0.17,
      y - h - v * (0.36 + 0.71 * (y - h)),
      z + v * v * 0.26,
      0.61,
      0.11,
      0.48,
    ]);
  }
}

function polyps(s: Shell) {
  const h = 7.42 + s.stage * 1.31;
  // Column, ruffled oral disc with a recess, and two staggered rings of
  // tapering tentacles. Leave the mouth in shadow even while it sways.
  const body = [
    [1.91, 0],
    [1.78, 0.22],
    [1.25, 0.4],
    [1.49, 0.63],
    [1.84, 0.78],
    [2.91, 0.91],
    [3.49, 1],
    [3.14, 1.06],
    [1.18, 0.94],
    [0.71, 0.87],
    [0.33, 0.5],
    [0, 0.39],
  ] as const;
  s.patch(24, 11, (u, v) => {
    const a = u * TAU,
      i = Math.round(v * 11);
    const [r, f] = body[i]!;
    const radius = r * (1 + 0.11 * cos(a * 11 + 0.037 * h * f) + 0.061 * sin(6 * a));
    const y = f * h + 0.11 * f * sin(9 * a) + 0.34 * Math.sin(a * 3) * v;
    return [
      1.16 * f * f + radius * cos(a),
      y,
      radius * sin(a),
      v < 0.55 ? 0.12 : v < 0.81 ? 0.94 : 0.04,
      0.31 * f,
      v < 0.47 ? 0.026 : i === 7 ? 0.96 : i === 8 ? 0.23 : 0.03,
    ];
  });
  const total = 20 + 3 * s.stage;
  for (let i = 0; i < total; i++) {
    const a = (TAU * i) / total,
      inner = i % 2;
    const dy = 3.1 + 1.54 * cos(i * 3.37) + 0.66 * inner;
    s.patch(4, 5, (u, v) => {
      const b = u * TAU,
        r0 = (inner ? 1.77 : 2.78) + (0.8 + 1.64 * (1 - inner)) * v;
      const r = r0 + 0.47 * sin(5.8 * v + a * 7) * v + 0.31 * cos(b) * (1 - v * 0.93);
      const angle = a + 0.22 * v + 0.11 * sin(7 * v + 1.1 * i) * v;
      const y =
        h * (inner ? 0.93 : 0.88) + dy * v - 0.44 * (1 - inner) * v ** 3 + sin(b) * 0.28 * (1 - v * 0.91);
      return [
        1.02 + r * cos(angle),
        y,
        r * sin(angle),
        0.28 + 0.56 * v,
        0.19 + 0.18 * v,
        0.06 + 0.61 * v ** 2,
      ];
    });
  }
}

function seam(s: Shell) {
  for (const d of [-1, 1]) {
    const at = (u: number, v: number, inside: number): Point => {
      const lip = Math.max(0, arch(v)) ** 0.56;
      const radius = lip * (4.39 - 0.69 * v);
      return [
        d * (v * (2.51 + 0.42 * s.stage) + 0.36 + inside * lip * 2.04 + 0.57 * lip),
        v * (11 + s.stage * 1.21) + 0.16 * cos(v * 11),
        2.31 * v + radius * (2 * u - 1),
      ];
    };
    s.patch(13, 12, (u, v) => {
      const a = TAU * u,
        inner = sin(a) < 0;
      const [x, y, z] = at(0.5 + 0.51 * cos(a), v, (inner ? 0.14 : 0.87) * sin(a));
      const ridge = Math.cos(u * TAU * 7 + v * 1.6);
      return [
        x + 0.126 * ridge,
        y,
        z,
        inner ? 0.81 : 0.039,
        inner ? 0.07 : 0.17 + 0.126 * ridge,
        inner ? 0.19 + 0.25 * v : 0.026,
      ];
    });
    for (let j = 0; j < 7; j++) {
      const v = 0.21 + j * 0.108;
      s.patch(2, 2, (u, t) => {
        const [x, y, z] = at(1, v + 0.091 * u, 0);
        return [
          x - d * t * (0.84 + 1.47 * arch(v)) * arch(u),
          y + 0.53 * t * arch(u),
          z + 0.29 * t,
          0.34,
          0.81,
          0.23 + 0.43 * t,
        ];
      });
    }
  }
}

function bubbles(s: Shell) {
  const r = randomStream(7177);
  for (let i = 0; i < 37 + 12 * s.stage; i++) {
    const t = r(),
      a = t * 6.16 + r() * 1.06 + (i % 2) * Math.PI,
      h = 1.3 + t * 39;
    const f = 0.16 + r() * 0.54;
    const at: Point = [f * cos(a), h, 0.72 * f * sin(a)];
    const radius = 0.53 + 3.63 * r() ** 3;
    s.patch(
      radius >= 2 ? 13 : 7,
      radius >= 2 ? 8 : 5,
      (u, v) => {
        const b = u * TAU,
          q = arch(v) * radius;
        return [
          at[0] + (q * cos(b)) / 21,
          h + radius * cos(v * Math.PI),
          at[2] + (q * sin(b)) / 19,
          0.43 + 0.43 * t,
          0.39,
          0.27 + 0.31 * v,
        ];
      },
      at,
    );
  }
  for (let j = 0; j < 7; j++)
    s.patch(2, 28, (u, v) => {
      const t = TAU * v + 0.091 * j;
      const f = 0.38 + 0.063 * sin(v * 34 + j) + 0.026 * u;
      return [f * cos(t), v * 37 + 2.4 + 0.39 * u, f * 0.67 * sin(t), 0.72, 0.27, 0.27];
    });
}

function shoal(s: Shell) {
  const r = randomStream(663);
  for (let i = 0; i < 11 + s.stage * 4; i++) {
    const a = i * 2.39,
      h = 4 + 26 * r();
    const radius = 0.26 + 0.39 * r();
    const center: Point = [cos(a) * radius, h, sin(a) * radius];
    const scale = 0.78 + 0.59 * r();
    const place = (x: number, y: number, z: number): Point => [
      center[0] + ((x * cos(a) - z * sin(a)) * scale) / 18,
      h + y * scale,
      center[2] + ((x * sin(a) + z * cos(a)) * scale) / 18,
    ];
    // Compressed laterally, broad gill plate in front, narrow peduncle.
    s.patch(
      13,
      11,
      (u, v) => {
        const b = u * TAU,
          f = arch(v) ** 0.66 * (0.26 + 1.19 * v) + 0.081 * (1 - v);
        const [x, y, z] = place(0.68 * f * cos(b), f * 1.58 * sin(b), (v - 0.46) * 8.46);
        return [x, y, z, 0.54 + 0.43 * cos(b), 0.08 + 0.46 * Math.max(0, -sin(b)), 0.14 + 0.17 * v];
      },
      center,
    );
    for (const side of [-1, 1]) {
      s.patch(
        4,
        6,
        (u, v) => {
          const [x, y, z] = place(
            0.29 * cos(v * 2.4),
            side * (v * (2.34 - 1.33 * u) + u * 0.23),
            -3.81 - v * (3.3 - 1.17 * u),
          );
          return [x, y, z, 0.88, 0.14, 0.49 - 0.36 * u];
        },
        center,
      );
      s.patch(
        3,
        4,
        (u, v) => {
          const [x, y, z] = place(
            side * (0.57 + 1.33 * v),
            0.19 - u * 0.56 - v * (0.52 + u * 0.26),
            1.24 - v * (2.41 + 0.83 * u),
          );
          return [x, y, z, 0.79, 0.28, 0.16 + 0.36 * u];
        },
        center,
      );
      s.patch(
        7,
        3,
        (u, v) => {
          const [x, y, z] = place(
            side * (0.59 + 0.17 * v),
            0.31 + 0.35 * v * cos(u * TAU),
            2.88 + 0.36 * v * sin(u * TAU),
          );
          return [x, y, z, v < 0.61 ? 0.01 : 0.84, 0.1, v < 0.61 ? -0.62 : 0.89];
        },
        center,
      );
      // A fine silver lateral line from operculum to tail.
      s.patch(
        2,
        10,
        (u, v) => {
          const f = 0.07 + 0.63 * v;
          const [x, y, z] = place(
            side * (0.69 * arch(f) ** 0.66 * (0.26 + 1.19 * f) + 0.049),
            0.1 + 0.21 * sin(v * 2.41) + u * 0.147,
            (f - 0.46) * 8.46,
          );
          return [x, y, z, 0.69, 0.73, 0.46 + 0.21 * u];
        },
        center,
      );
    }
    s.patch(
      4,
      6,
      (u, v) => {
        const [x, y, z] = place(0.12 * u, 0.71 + arch(v) * 1.57 * u, 1.41 - 4.2 * v - u * 1.66);
        return [x, y, z, 0.49 + 0.39 * v, 0.16, 0.24 + 0.37 * u];
      },
      center,
    );
  }
}

function medusa(s: Shell) {
  const rim = (a: number) => 0.83 + 0.045 * cos(a * 16);
  s.patch(64, 19, (u, v) => {
    const a = u * TAU,
      p = 1.85 * v;
    const r = sin(p) * rim(a);
    return [
      r * cos(a),
      36.2 + 13.1 * cos(p) + 0.84 * cos(a * 16) * v,
      r * sin(a),
      0.34 + 0.36 * v,
      0.18 + 0.22 * cos(16 * a),
      0.23 + 0.38 * v ** 9,
    ];
  });
  for (let i = 0; i < 20; i++) {
    const a = (TAU * i) / 20;
    s.patch(2, 13, (u, v) => {
      const b = a + 0.024 * u,
        r = sin(v * 1.81) * rim(b);
      return [r * cos(b), 36.4 + 13.1 * cos(v * 1.81) + v * 0.83 * cos(16 * b), r * sin(b), 0.63, 0.46, 0.61];
    });
    s.patch(3, 18, (u, v) => {
      const b = a + v * 0.49 + 0.019 * cos(TAU * u);
      const r = 0.65 + 0.11 * cos(7.21 * v + a) - 0.19 * v;
      return [
        r * cos(b),
        34.1 - v * (19.1 + 9.71 * cos(i * 2.81)) + 0.27 * sin(TAU * u),
        r * sin(b),
        0.62,
        0.28,
        0.29 + 0.31 * cos(v * 14),
      ];
    });
  }
  for (let j = 0; j < 6 + s.stage * 2; j++) {
    const a = j * 2.4;
    s.patch(7, 25, (u, v) => {
      const b = a + v * 3.78 + 0.49 * u;
      const f = 0.23 + 0.19 * (u - 0.31) + 0.098 * sin(47 * v + u * 3 + a);
      return [
        f * cos(b),
        37.16 - v * (32 + 2 * sin(a * 7)) + 0.49 * sin(v * 61 + u * TAU),
        f * sin(b),
        0.63,
        0.34 * u,
        0.37 + 0.31 * u,
      ];
    });
  }
  for (let j = 0; j < 5; j++)
    s.patch(13, 8, (u, v) => {
      const a = j * 2.4,
        r = 0.21 * arch(v);
      return [
        0.18 * cos(a) + r * cos(TAU * u),
        35 + 3.8 * cos(Math.PI * v),
        0.18 * sin(a) + r * sin(TAU * u),
        0.97,
        0.74,
        0.84,
      ];
    });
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
