import type { Shell } from '../crystal/colony-shell';
import type { Species } from '@/generation/world-study/crystal-fauna';
import { randomStream } from '../crystal/forest';
import { Clay, type Point, sin, cos, TAU, paint } from './craft';
import { shale } from './shale';

const pi = Math.PI;
const bend = (x: number) => Math.sin(x * pi);

// Wax collects in fused bubbles. The scales are individual burnt films.
// Keep tips within the 8.8-unit limit used by the host's edge placement.
function wax(s: Shell) {
  const rand = randomStream(6714);
  for (let i = 0; i < 5 + s.stage * 2; i++) {
    const a = i * 2.4,
      r = i === 0 ? 0 : 2 + rand() * 2.32;
    const h = i === 0 ? 10 + s.stage : 2.1 + rand() * 5.7;
    const w = i === 0 ? 3.83 : 1.14 + rand() * 1.21;
    s.patch(13, 8, (u, v) => {
      const theta = u * TAU;
      const d =
        w * Math.pow(bend(v), 0.61) * (0.94 + 0.096 * cos(theta * 5 + 0.92 * v) + 0.05 * sin(theta * 3));
      const web = Math.pow(0.5 + 0.5 * sin(theta * 4.1 + v * 3.34), 7);
      return [
        r * sin(a) + d * sin(theta) + 0.64 * v,
        0.36 + v * h,
        r * cos(a) + d * cos(theta),
        0.56 + 0.4 * v,
        0.13 * web,
        0.33 + (0.49 * web + 0.21 * v) * bend(v),
      ];
    });
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.399,
      r = 2.36 + rand() * 2.13,
      h = 1.86 + rand() * 3.66;
    s.patch(6, 4, (u, v) => {
      const t = a + (u - 0.5) * (1.5 - 0.93 * v * v);
      const w = r + v * 2.94 + 0.42 * sin(7.8 * u);
      const y = h * v * (1.21 - 0.47 * v) + 0.52 * sin(4.4 * u + v * 1.22);
      return [w * sin(t), y, w * cos(t), 0.11, 0.048 + 0.092 * v, v > 0.92 ? 0.12 : 0.015];
    });
  }
}

function sieve(s: Shell) {
  const rand = randomStream(7124);
  for (let j = 0; j < 4 + s.stage; j++) {
    const theta = j * 2.39;
    const r = j === 0 ? 0 : 3.3 + rand() * 0.91;
    const w = j === 0 ? 3.32 : 1.11 + rand() * 0.99;
    const h = j === 0 ? 12 + s.stage : 3.8 + rand() * 6.83;
    const x = r * cos(theta),
      z = r * sin(theta);
    s.patch(21, 9, (u, v) => {
      const a = TAU * u;
      const rib = 0.5 + 0.5 * sin(a * 11);
      const d = w * (0.271 + 0.65 * v ** 5 + 0.31 * (1 - v) ** 3 + 0.053 * rib);
      return [
        x * v + d * cos(a),
        0.11 + h * v + 0.31 * sin(a * 3) * v,
        z * v + d * sin(a),
        0.24 + 0.56 * lab(v),
        0.084 + 0.57 * v,
        0.27 * rib * v,
      ];
    });
    function lab(v: number) {
      return Math.max(0, v - 0.45);
    }
    // The dark underside at each aperture and its raised annulus are real
    // geometry. Silhouettes and small cast shadows survive the side view.
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 7;
      const d = k === 0 ? 0 : w * 0.585;
      const hole = k === 0 ? w * 0.326 : w * 0.244;
      s.patch(9, 5, (u, v) => {
        const b = u * TAU;
        const radius = hole * (0.86 + 0.29 * cos(v * 3.94));
        const y = h + 0.12 + hole * 0.39 * sin(pi * v * 1.47) - 0.39 * v ** 3;
        return [
          x + d * sin(a) + radius * cos(b),
          y,
          z + d * cos(a) + radius * sin(b),
          0.37 * (1 - v),
          0.95 * (1 - v ** 0.71),
          0.31 * bend(v),
        ];
      });
    }
    s.patch(14, 2, (u, v) => [
      x + w * v * cos(TAU * u),
      h - 0.14 + 0.14 * v,
      z + w * v * sin(TAU * u),
      0.026,
      0.03,
      0.021,
    ]);
  }
}

function razors(s: Shell) {
  const rand = randomStream(568);
  for (let j = 0; j < 6 + 3 * s.stage; j++) {
    const w = (j % 3 === 0 ? 2.4 : 1.4) + rand() * 0.78,
      z = rand() * 6.41 - 3.3;
    const x = rand() * 4 - 2;
    const h = (j === 0 ? 14 : 3.63 + rand() * 8.33) + s.stage;
    const phase = rand() * TAU;
    s.patch(9, 8, (u, v) => {
      const d = u * 2 - 1,
        point = 1 - v ** 3.4;
      const ridge = 1 - Math.abs(d);
      const rim = u === 1 || v > 0.97 || u === 0;
      return [
        x + 4.82 * v ** 1.61 + 0.58 * sin(2 * v + phase) + 0.22 * ridge,
        v * h + (1 - v) * 0.27 + v * point * (d * 2.41 + sin(u * 12.6 + phase) * 0.43),
        z + w * d * point + 0.42 * sin(phase + v * 4),
        0.54 + v * 0.39,
        rim ? 0.94 : 0.11 * ridge,
        rim ? 0.55 : 0.021 + v * 0.32 + ridge * 0.09,
      ];
    });
  }
}

function eddy(s: Shell) {
  const rand = randomStream(831);
  for (let j = 0; j < 71 + s.stage * 23; j++) {
    const a = rand() * TAU,
      y = 3 + rand() * 39,
      r = 0.12 + y * 0.011 + rand() * 0.28;
    const start: Point = [sin(a) * r, y, cos(a) * r],
      size = 0.016 + rand() ** 1.27 * 0.06;
    s.patch(
      3,
      2,
      (u, v) => {
        const d = (v - 0.5) * (u + 0.24);
        return [
          start[0] + size * (2 * u - 1),
          y + size * 23 * d,
          start[2] + size * (d + 0.52 * bend(u)),
          0.63,
          v * 0.76,
          0.13 * u,
        ];
      },
      start,
    );
  }
  // A torn corkscrew, denser at the foot.
  for (let j = 0; j < 6 + s.stage; j++) {
    const phase = rand() * TAU,
      y0 = rand() * 21;
    s.patch(4, 21, (u, v) => {
      const a = phase + v * 6.81,
        y = y0 + v * 21,
        r = 0.131 + 0.013 * y + 0.029 * u;
      return [sin(a) * r, y + (u - 0.5) * 2.81 * bend(v), cos(a) * r, 0.41, 0.24, 0.34 * bend(v)];
    });
  }
}

function moths(s: Shell) {
  const rand = randomStream(11460);
  for (let i = 0; i < 27 + 10 * s.stage; i++) {
    const theta = rand() * TAU,
      r = rand() * 0.83;
    const center: Point = [r * cos(theta), 4 + rand() * 35, r * sin(theta)];
    const yaw = rand() * TAU;
    const w = i % 6 === 0 ? 0.166 : 0.047 + rand() * 0.061;
    function at(x: number, y: number, z: number): Point {
      return [
        center[0] + (x * cos(yaw) + z * sin(yaw)) * w,
        center[1] + y * w * 17,
        center[2] + (z * cos(yaw) - x * sin(yaw)) * w,
      ];
    }
    for (const side of [-1, 1])
      for (const k of [0, 1]) {
        s.patch(
          6,
          5,
          (u, v) => {
            const x = side * (0.081 + v * (k ? 0.74 : 1.13) * (1 - 0.41 * u ** 2));
            const z = 0.57 - u * 0.75 * (0.11 + 0.93 * v) + v * 0.26 - (k ? 0.63 : 0);
            const dot = Math.hypot(u - 0.41, v - 0.73);
            const y = (0.27 - 0.11 * k) * v + 0.065 * cos(3.14 * u);
            return [
              ...at(x, y, z),
              0.71 + 0.29 * v,
              v > 0.93 ? 0.21 : 0.066,
              dot < 0.186 ? 0.081 : 0.094 + 0.36 * v ** 3 + 0.16 * bend(u),
            ];
          },
          center,
        );
      }
    s.patch(
      6,
      4,
      (u, v) => [
        ...at(0.11 * sin(TAU * u) * bend(v), 0.12 * cos(TAU * u) * bend(v), v * 1.56 - 0.83),
        0.32,
        0.05,
        0.31 * bend(v),
      ],
      center,
    );
    for (const side of [-1, 1])
      s.patch(
        1,
        3,
        (u, v) => [...at(side * (v * 0.39 + u * 0.038), v * 0.39, 0.53 + 0.52 * v), 0.41, 0.39, 0.29],
        center,
      );
  }
}

function smoke(s: Shell) {
  const rand = randomStream(80351);
  for (let j = 0; j < 12 + s.stage * 5; j++) {
    const a = j * 2.399,
      d = 0.27 + rand() * 0.42,
      y = 2 + rand() * 39;
    const size = 0.08 + rand() * 0.076;
    const start: Point = [d * cos(a), y, d * sin(a)];
    s.patch(
      13,
      4,
      (u, v) => {
        const b = a + u * 3.23,
          r = (0.58 + 0.41 * v) * size;
        const rim = v === 1 || u === 0 || u === 1;
        return [
          start[0] + r * cos(b),
          y + r * 18 * sin(b),
          start[2] + 0.072 * bend(u) * v,
          0.22 + v * 0.67,
          rim ? 0.79 : 0.25,
          rim ? 0.4 : 0.14,
        ];
      },
      start,
    );
  }
}

export function kilnColony(s: Shell, id: Species['id']) {
  switch (id) {
    case 'Resin':
      wax(s);
      break;
    case 'Moss':
      sieve(s);
      break;
    case 'Slick':
      razors(s);
      break;
    case 'Brume':
      eddy(s);
      break;
    case 'Cinder':
      moths(s);
      break;
    case 'Veil':
      smoke(s);
      break;
    default:
      throw new Error('余烬脊未知群落 ' + id);
  }
  return s.geometry();
}

export function spall() {
  const out = new Clay();
  shale(out, randomStream(791), [0, 0.15, 0], 0.4, 0.73, 0.14, 0.39, paint(0xb9a48d, 1.14));
  const g = out.geometry();
  g.rotateZ(0.61);
  g.name = '崩落的釉片';
  return g;
}
