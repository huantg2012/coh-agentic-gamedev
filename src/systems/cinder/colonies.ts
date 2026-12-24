import type { Shell } from '../crystal/colony-shell';
import type { Species } from '@/generation/world-study/crystal-fauna';
import { randomStream } from '../crystal/forest';
import { Clay, type Point, sin, cos, TAU, paint } from './craft';
import { shale } from './shale';

const pi = Math.PI;
const bend = (x: number) => Math.sin(x * pi);

// Molten wax wells up through the edge of the charred scales. Each scale
// opens like a curled sheet, exposing the amber dome underneath.
function wax(s: Shell) {
  const k = s.stage;
  const beads = 4 + k * 2;
  for (let i = 0; i < beads; i++) {
    const main = !i,
      a = i * 2.39;
    const r = main ? 0 : 2.86 + 0.94 * cos(9 * i);
    const h = main ? 7.08 + k : 3.61 + 1.43 * sin(9 * i) + 0.59 * k;
    const radius = main ? 3.43 : 1.64 + 0.39 * sin(i * 3.4);
    s.patch(main ? 14 : 7, main ? 9 : 5, main ? [8, 4] : [4, 3], (u, v) => {
      const theta = u * TAU,
        q = Math.PI * (v - 0.5);
      const d = radius * cos(q) * (1 + 0.057 * sin(theta * 3 + 2 * v)) * (1.21 - v * 0.17);
      return [
        r * cos(a) + d * cos(theta) + 1.48 * v,
        main ? 5.54 + 0.41 * k + sin(q) * 3.6 : 1.84 + h * (1 + sin(q)) * 0.51,
        r * sin(a) + d * sin(theta),
        0.76 + 0.2 * v,
        0.02,
        0.48 + 0.16 * v,
      ];
    });
  }
  for (let j = 0; j < 10 + k * 2; j++) {
    if (s.remote && j > 3 && j % 2) continue;
    const a = j * 2.396,
      top = j < 4 ? 8.1 + 0.46 * k : 4.9 + 1.94 * cos(j * 7.4);
    const span = j < 4 ? 1.48 : 1.79;
    s.patch(6, 5, j < 4 ? [2, 2] : [1, 2], (u, v) => {
      const turn = a + span * (u - 0.5) * (1 - v * 0.36) + 0.22 * v;
      const r =
        2.34 +
        4.35 * (1 - v) ** 1.36 +
        0.51 * sin(9 * u + 3 * j) +
        0.77 * sin(v * 3.14) +
        0.52 * sin(7 * v + a * 3) +
        0.49 * v * sin(19 * v + a);
      const split = v ** 5 * (0.54 * sin(37 * u + j) + 1.1 * cos(5 * u + j));
      const y = top * (v - 0.14 * v * v) + 0.56 * sin(6 * u + v * 3) + split + 0.59 * sin(a * 4 + v * 4);
      return [r * cos(turn), y, r * sin(turn), 0.03, 0.061 * v, 0.034 * v];
    });
  }
}

// A trumpet has only one lip and one concave cap. The microscopic pores
// come from the material in cap coordinates, never a mesh per pore.
function sieve(s: Shell) {
  const k = s.stage;
  for (let j = 0; j < 3 + k; j++) {
    const main = !j,
      angle = j * 2.395;
    const h = main ? 11.7 + k * 0.88 : 4.23 + 1.96 * sin(2.23 * j) + k * 0.5;
    const w = main ? 3.98 : 1.37 + 0.35 * sin(2 * j);
    const cx = main ? 0 : cos(angle) * 4,
      cz = main ? 0 : sin(angle) * 4;
    const tilt = main ? -0.18 : 0.27 * sin(j * 5);
    function profile(u: number, v: number, cap: boolean): [number, number, number, number, number, number] {
      const a = u * TAU,
        stem = cap ? 1 : v;
      const pleat = cos(9 * a + 0.23 * stem) + 0.52 * sin(5 * a);
      const bell = 0.324 + 0.309 * (1 - stem) ** 4 + 0.64 * stem ** 5;
      const radius = w * (bell + 0.061 * pleat) * (cap ? 1 - 0.99 * v : 1);
      const x = radius * cos(a),
        z = radius * sin(a);
      const y = h * stem + x * tilt + 0.096 * w * sin(5 * a + 0.77) * stem ** 3 - (cap ? 0.27 * v * w : 0);
      const rim = cap ? 1 - v : smooth(0.83, 0.99, v);
      return [
        x + cx + cos(angle) * stem * stem * 1.43,
        y,
        z + cz + sin(angle) * stem,
        0.31 + 0.24 * stem,
        0.27 + 0.55 * rim,
        cap ? -1 : 0.03,
      ];
    }
    s.patch(main ? 20 : 10, 6, main ? [10, 4] : [5, 2], (u, v) => profile(u, v, false));
    s.patch(main ? 20 : 10, 3, [main ? 10 : 5, 1], (u, v) => profile(u, v, true));
  }
}
const smooth = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// The belly is concave and the white fracture runs along the *outer*
// curve. The tips turn through almost a right angle, clear of the live tile.
function razors(s: Shell) {
  for (let j = 0; j < 5 + 2 * s.stage; j++) {
    const f = j === 0 ? 1 : 0.39 + 0.36 * (0.5 + 0.5 * cos(j * 2.71));
    const h = 13.56 * f;
    const side = j % 2 ? 1 : -1;
    const x = j ? side * (1.35 + 0.44 * j) : -0.42;
    const z = j ? cos(j * 1.7) * 3.62 : 0;
    s.patch(6, j ? 8 : 12, j ? [2, 5] : [4, 7], (u, v) => {
      const q = 1.71 * v,
        blade = (u - 0.5) * 2;
      const width = (1.7 + 1.14 * bend(v)) * (1 - v ** 2.26) * f;
      const notch = (0.099 * sin(v * 72 + j) + 0.21 * cos(v * 23 + 3 * j)) * blade * blade;
      const sweep = 5.54 * (1 - cos(q)) - 2.56 * sin(v * pi);
      const rim = 1 - smooth(0, 0.23, 1 - Math.abs(blade));
      return [
        x + f * (sweep - 1.24) + blade * width * (0.81 - 0.42 * v) + notch,
        h * sin(q) * 0.96 + blade * width * sin(q) * 0.69,
        z + width * (0.71 * blade + 0.44 * bend(u)) + 0.75 * v * sin(j),
        0.75 - 0.43 * rim,
        0.06 + 0.94 * rim,
        0.13 * rim + 0.053 * v,
      ];
    });
  }
}

// Several counter-wound filaments wrap the same moving centreline. Debris
// is a sparse set of dark angular grains, not a second opaque cone.
function eddy(s: Shell) {
  const rand = randomStream(512);
  for (let j = 0; j < 5 + s.stage * 2; j++) {
    const offset = j * 2.4,
      reach = 0.77 + 0.17 * cos(j * 8);
    s.patch(5, 30, [2, 13], (u, v) => {
      const a = offset + v * 7.84 + 0.79 * sin(v * 6);
      const r = (0.07 + 0.56 * v ** 1.37 + 0.044 * sin(a * 2.62)) * (reach + 0.39 * u);
      return [
        0.14 * sin(v * 5.31) + cos(a) * r,
        1.19 + 37 * v + 6.78 * u * sin(2.8 * v),
        0.1 * cos(v * 4) + r * sin(a),
        0.82,
        u,
        0.29 + 0.33 * sin(pi * v),
      ];
    });
  }
  for (let i = 0; i < 20 + 12 * s.stage; i++) {
    const a = rand() * TAU,
      t = rand(),
      r = 0.15 + 0.45 * t + 0.28 * rand();
    const x = r * cos(a),
      y = t * 39,
      z = r * sin(a),
      w = 0.019 + 0.048 * rand() ** 3;
    if (s.remote && i % 2) continue;
    s.patch(4, 2, [3, 2], (u, v) => {
      const d = w * (0.08 + 0.92 * bend(v));
      return [x + d * cos(TAU * u), y + v * w * 31, z + d * sin(TAU * u), 0, 0.07, -1];
    });
  }
}

function moths(s: Shell) {
  const rand = randomStream(1948);
  for (let i = 0; i < 14 + 8 * s.stage; i++) {
    const leader = i < 3;
    const a = i * 2.4 + rand() * 0.37;
    const r = leader ? 0.28 + 0.23 * i : 0.11 + 0.66 * rand();
    const q: Point = [r * cos(a), leader ? 25 - i * 5.64 : 4 + rand() * 23, r * sin(a)];
    const w = leader ? 0.419 - i * 0.075 : 0.048 + 0.084 * rand() ** 1.68;
    const face = leader ? a * 0.48 - 0.57 : a + rand() - 0.5;
    if (s.distant && !leader && i % 3) continue;
    function at(x: number, y: number, z: number): Point {
      return [
        q[0] + w * (x * cos(face) - z * sin(face)),
        q[1] + w * y * 19,
        q[2] + w * (x * sin(face) + z * cos(face)),
      ];
    }
    for (const side of [-1, 1]) {
      for (let wing = 0; wing < (leader ? 2 : 1); wing++) {
        s.patch(
          leader ? 5 : s.distant ? 2 : 3,
          leader ? 4 : s.distant ? 1 : 2,
          leader ? [3, 1] : [2, 1],
          (u, v) => {
            const notch = v ** 4 * (0.13 * sin(18 * u + i) + 0.06 * cos(32 * u + i));
            const length = (wing ? 0.68 : 1) * (0.64 + 0.32 * bend(u) + 0.18 * u - notch);
            const x = side * (0.041 + length * v);
            const y = (u - 0.41) * (0.25 + 0.46 * v) + 0.33 * v * v - 0.28 * wing;
            const z = 0.19 - 0.31 * wing - 0.57 * (1 - u) + 0.22 * v;
            const edge = v > 0.91 || u < 0.04 || u > 0.94;
            return [...at(x, y, z), 0.71, edge ? 0.59 : 0.09, edge ? 0.81 : 0.17];
          },
          q,
        );
      }
    }
    s.patch(
      leader ? 6 : 3,
      leader ? 5 : 2,
      leader ? [4, 3] : [3, 2],
      (u, v) => {
        const d = (leader ? 0.128 : 0.178) * bend(v) ** 0.64;
        return [...at(d * cos(u * TAU), v - 0.46, d * sin(u * TAU)), 0.23, 0.07, -1];
      },
      q,
    );
    if (leader)
      for (const side of [-1, 1])
        s.patch(
          1,
          4,
          [1, 2],
          (u, v) => [...at(side * (v * v * 0.38 + 0.024 * u), 0.38 + 0.41 * v, v * 0.23), 0.47, 0.51, 0.17],
          q,
        );
  }
}

function smoke(s: Shell) {
  const rand = randomStream(915);
  // Chipped blue-black glazing catches the light through the moving soot.
  // Give the largest fragments a bevel, not every distant chip.
  for (let i = 0; i < 7 + s.stage * 3; i++) {
    const a = i * 2.39;
    const r = 0.19 + 0.47 * rand();
    const centre: Point = [cos(a) * r, 6 + rand() * 31, sin(a) * r];
    const width = i < 3 ? 0.249 - 0.041 * i : 0.067 + 0.087 * rand();
    if (s.distant && i >= 4 && i % 2) continue;
    s.patch(
      i < 3 ? 4 : 3,
      i < 3 ? 10 : 6,
      i < 3 ? [3, 5] : [2, 3],
      (u, v) => {
        const angle = a + 2.71 * v;
        const side = 2 * u - 1,
          outer = sin(v * pi) ** 0.67;
        const arch = width * (0.88 + 0.27 * side * outer + 0.057 * sin(v * 18 + a));
        const rim = Math.abs(side) > 0.96;
        return [
          centre[0] + arch * cos(angle),
          centre[1] + arch * 23 * sin(angle),
          centre[2] + (0.42 * bend(u) + 0.63 * cos(angle) + 0.15 * v) * width,
          0.39,
          rim ? 0.86 : 0.25,
          rim ? 0.29 : 0.055,
        ];
      },
      centre,
    );
  }
  for (let j = 0; j < 6 + s.stage; j++) {
    if (s.distant && j % 2) continue;
    s.patch(3, 16, [2, 9], (u, v) => {
      const angle = 2.4 * j + v * 6.82;
      const w = 0.056 + 0.212 * u + 0.047 * sin(j + v * 11);
      return [
        0.39 * sin(v * 6.2) + w * cos(angle),
        2 + 41 * v,
        0.29 * cos(v * 6.2) + w * sin(angle),
        0.25,
        u,
        -1,
      ];
    });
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
