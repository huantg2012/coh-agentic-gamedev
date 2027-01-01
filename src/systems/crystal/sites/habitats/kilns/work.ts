import type { SiteTool, V } from '@/systems/crystal/sites/design';
import {
  black,
  brass,
  brick,
  cast,
  cos,
  glint,
  kilnStone,
  lathe,
  pad,
  rust,
  scale,
  shift,
  sin,
  steel,
  stud,
  tangent,
  wire,
} from './forge';

const mount = tangent(101, -43, 29);

function cheeks(s: SiteTool) {
  // Two splayed masonry shoulders extend out of the wheel recess. They
  // carry the iron sole plate without reducing the interior ring radius.
  const p = tangent(0, -43, 0);
  for (const sign of [-1, 1]) {
    const side = (y: number, a: number, r: number) => {
      const x = sign * (14.96 - y * 0.117);
      const z = 101.52 - y * 0.118;
      return [p(x - a, y, 89.4 + r), p(x + a, y, 89.4 + r), p(x + a, y, z - r), p(x - a, y, z - r)];
    };
    cast(s, [side(0, 5.74, 0.24), side(24, 4.98, 0.18)], kilnStone);
    for (let i = 0; i < 6; i++) {
      const r = 5.98 - i * 0.141;
      cast(
        s,
        [
          side(i * 4 + 0.04, r - 0.2, 0.12),
          side(i * 4 + 0.25, r, 0),
          side(i * 4 + 3.77, r, 0),
          side(i * 4 + 3.96, r - 0.17, 0.13),
        ],
        brick(i * 62 + sign, i === 2 ? 'lime' : 'outer'),
      );
    }
    const shoe = shift(p, sign * 12.23, 24.66, 98.4);
    pad(s, shoe, 10.89, 1.7, -7.96, 0.37 + 8.1, scale, 0.23);
    const seat = (z: number) => [
      shoe(-4, 0.46, z),
      shoe(-2.42, 4.61, z),
      shoe(-1.39, 5.92, z),
      shoe(1.39, 5.92, z),
      shoe(2.42, 4.61, z),
      shoe(4, 0.46, z),
    ];
    cast(s, [seat(-4.21), seat(-1.28), seat(-0.61)], rust);
    s.tube([shoe(0, 4.4, -4.48), shoe(0, 4.4, 0.14)], 1.51, black, 10);
    stud(s, shoe, 0, 4.4, 0.11, 0.88, brass);
    for (const d of [-4.51, 4.51]) stud(s, shoe, d, 0, 0.46, 0.43, steel);
    s.beam(shoe(4.44 * sign, 1, -1.22), shoe(0, 4.4, -1.22), 0.74, 0.98, steel, 0.15);
  }
  s.beam(p(-14, 28.91, 94.3), p(14, 28.91, 94.3), 4.28, 2.63, black, 0.48);
  s.beam(p(-14, 28.91, 96.59), p(14, 28.91, 96.59), 0.83, 1.15, scale, 0.22);
  // Return sheave and keeper below the drum, connected to the winding rope.
  const lower = shift(p, 0, 10, 96.55);
  pad(s, lower, 9.8, 6.08, -6.57, 4.23, black, 0.57);
  lathe(
    s,
    lower,
    [
      [0.64, -3.2],
      [3.53, -3.2],
      [3.53, -2.31],
      [2.88, -1.97],
      [2.88, -1.24],
      [3.53, -0.92],
      [3.52, -0.19],
      [0.64, -0.19],
    ],
    scale,
    20,
  );
  stud(s, lower, 0, 0, -0.32, 1.06, brass);
  for (const d of [-1, 1])
    s.tube([lower(3.02 * d, 0, -1.56), p(d * 3.28, 22, 94.78), p(d * 3.38, 29, 95)], 0.322, wire, 7);
}
function drum(s: SiteTool) {
  const p = mount;
  s.tube([p(0, 0, -14.3), p(0, 0, 1.05)], 1.56, black, 14);
  lathe(
    s,
    p,
    [
      [1.31, -12.1],
      [4.43, -12.1],
      [4.39, -10.94],
      [3.25, -10.51],
      [3.25, -2.52],
      [4.28, -2.18],
      [4.28, -1.42],
      [1.32, -1.42],
    ],
    scale,
    24,
  );
  const coil: V[] = [];
  for (let i = 0; i <= 168; i++) {
    const a = (360 * i) / 16,
      d = -10.29 + i * 0.044;
    coil.push(p(3.47 * cos(a), 3.47 * sin(a), d));
  }
  s.tube(coil, 0.343, wire, 6);
  lathe(
    s,
    p,
    [
      [1.45, -1.64],
      [3.13, -1.62],
      [3.41, -1.22],
      [3.43, 0.29],
      [2.84, 0.7],
      [1.38, 0.7],
    ],
    rust,
    24,
  );
  lathe(
    s,
    p,
    [
      [1.1, 0.41],
      [2.27, 0.41],
      [2.29, 1.18],
      [1.8, 1.43],
      [1.03, 1.43],
    ],
    scale,
    14,
  );
  s.tube([p(0, 0, 1.06), p(0, 0, 2.5)], 1.2, brass, 8);
  for (let j = 0; j < 6; j++) stud(s, p, 2.69 * sin(j * 60), 2.69 * cos(j * 60), 0.56, 0.33, steel);
}
function spokes(s: SiteTool) {
  const p = mount;
  lathe(
    s,
    p,
    [
      [13.24, -0.62],
      [13.58, -1.02],
      [14.76, -1.02],
      [15.05, -0.71],
      [15.04, 0.67],
      [14.75, 1.02],
      [13.56, 1.02],
      [13.24, 0.68],
    ],
    scale,
    56,
  );
  lathe(
    s,
    p,
    [
      [14.61, 0.92],
      [14.94, 0.92],
      [14.91, 1.06],
      [14.62, 1.06],
    ],
    rust,
    48,
  );
  for (let i = 0; i < 16; i++) {
    const a = i * 22.5;
    stud(s, p, 14.09 * sin(a), 14.09 * cos(a), 1.02, 0.33, i % 2 ? brass : steel);
  }
  for (let j = 0; j < 8; j++) {
    const ribs: V[][] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9,
        a = j * 45 + 31 * t + 9 * sin(t * 180),
        r = 2.71 + 10.86 * t;
      const w = 0.78 + 0.38 * cos(t * 360) - 0.12 * t;
      const v = (x: number, z: number) => p(r * sin(a) + x * cos(a), r * cos(a) - x * sin(a), z);
      ribs.push([v(-w, -0.5), v(w, -0.5), v(w, 0.27), v(w - 0.15, 0.53), v(0.15 - w, 0.53), v(-w, 0.27)]);
    }
    cast(s, ribs, j % 3 ? scale : rust);
  }
}
export function wheel(s: SiteTool) {
  cheeks(s);
  drum(s);
  spokes(s);
  // Axle key is visible in front of the rope flanges.
  stud(s, mount, 0, 0, 2.41, 0.76, glint);
}
