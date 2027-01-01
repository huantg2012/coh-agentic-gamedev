import type { SiteTool } from '@/systems/crystal/sites/design';
import {
  at,
  black,
  brass,
  delta,
  glint,
  lathe,
  pad,
  rust,
  scale,
  shift,
  steel,
  stud,
  sweep,
  tangent,
  type Plane,
} from './forge';
import { outside } from './wall';

function drawbolt(s: SiteTool, p: Plane, k: number) {
  // Two opposed threaded shanks, square captive lugs, a central hex sleeve.
  const bolt: Plane = (x, y, d) => p(d, y, x + 1.41);
  s.tube([bolt(0, 0, -10.04 * k), bolt(0, 0, 10.04 * k)], 0.64 * k, black, 9);
  lathe(
    s,
    bolt,
    [
      [0, -2.39 * k],
      [1.51 * k, -2.39 * k],
      [1.74 * k, -2.01 * k],
      [1.74 * k, 2.01 * k],
      [1.51 * k, 2.39 * k],
      [0, 2.39 * k],
    ],
    scale,
    6,
  );
  for (const sign of [-1, 1]) {
    const x = sign * 7.47 * k;
    const q = shift(p, x, 0, 0);
    pad(s, q, 2.69 * k, 7.55 * k, -1.52, 2.56, rust, 0.43);
    pad(s, q, 2.81 * k, 3.83 * k, 0.81, 1.61, scale, 0.39);
    for (const side of [-1, 1]) stud(s, q, 0, side * 2.69 * k, 1.03, 0.56 * k, steel);
    lathe(
      s,
      bolt,
      [
        [0.61 * k, sign * 4.71 * k],
        [1.24 * k, sign * 4.71 * k],
        [1.24 * k, sign * 5.88 * k],
        [0.61 * k, sign * 5.88 * k],
      ],
      rust,
      6,
    );
    for (let i = 0; i < 4; i++) {
      const h = sign * k * (2.71 + i * 0.53);
      lathe(
        s,
        bolt,
        [
          [0.58 * k, h - 0.19 * k],
          [0.85 * k, h],
          [0.58 * k, h + 0.19 * k],
        ],
        steel,
        9,
      );
    }
  }
}
function hoop(s: SiteTool, h: number, r: number, k: number, plates: number[], screws: number[]) {
  const band = 1.88 * k;
  const radius = (y: number) => r + outside(h + y) - outside(h);
  const segments = Math.ceil(r * 1.31);
  const shoulder = h === 64 ? 15 : 0;
  sweep(
    s,
    segments,
    (t) => {
      const a = shoulder + (360 - 2 * shoulder) * t;
      return [
        at(outside(h - band) - 0.39, a, h - band),
        at(radius(-band) - 0.22, a, h - band),
        at(radius(-band + 0.22), a, h - band + 0.22),
        at(radius(band - 0.22), a, h + band - 0.22),
        at(radius(band) - 0.22, a, h + band),
        at(outside(h + band) - 0.45, a, h + band),
      ];
    },
    scale,
    shoulder > 0,
  );
  const mount = (a: number): Plane => {
    const at = tangent(r, a, h);
    return (x, y, d) => at(x, y, d + radius(y) - r);
  };
  for (const angle of plates) {
    const p = mount(angle);
    pad(s, p, 6.64 * k, 10.12 * k, -2.66, 2.67, black, 0.65 * k);
    pad(s, p, 6.05 * k, 9.47 * k, -0.22, 1.05, scale, 0.53 * k);
    for (const x of [-1.82, 1.82])
      for (const y of [-2.96, 2.96]) stud(s, p, x * k, y * k, 0.84, 0.52 * k, steel);
    stud(s, p, 0, 0, 0.83, 1.12 * k, brass);
    s.beam(
      p(-0.56 * k, -0.23 * k, 0.82 + 0.53 * k),
      p(0.56 * k, 0.23 * k, 0.82 + 0.53 * k),
      0.19,
      0.16,
      black,
    );
  }
  for (const angle of screws) drawbolt(s, mount(angle), k);
  const n = Math.round((2 * Math.PI * r) / 7.2);
  for (let i = 0; i < n; i++) {
    const a = (i * 360) / n;
    if (
      Math.abs(delta(a)) < shoulder ||
      plates.some((b) => (Math.abs(delta(a - b)) * r * Math.PI) / 180 < 4 * k) ||
      screws.some((b) => (Math.abs(delta(a - b)) * r * Math.PI) / 180 < 10 * k)
    )
      continue;
    stud(s, mount(a), 0, 0, -0.01, 0.55 * k, i % 5 ? steel : glint);
  }
}
export function bands(fittings: SiteTool, roof: SiteTool) {
  hoop(fittings, 64, 89.8, 1, [16, 55, 84, 112, 164, 196, 243, 277, 311, 344], [35, 137, 219, 295]);
  hoop(roof, 94, 61.35, 0.92, [0, 27, 71, 107, 154, 180, 206, 251, 293, 335], [48, 132, 228, 312]);
  hoop(roof, 119, 36.1, 0.74, [0, 36, 72, 108, 144, 180, 216, 252, 288, 324], [54, 162, 270]);
}
