import type { SiteTool, V } from '../../../../../src/systems/crystal/sites/design';
import {
  bolt,
  brass,
  cast,
  join,
  lathe,
  rect,
  steel,
  variation,
} from '../../../../../src/systems/crystal/sites/kilns/ironwork';
import { bright, carbon, coal, glaze, hard, oxide, patina, rolled, rubbed, signs, worn } from './foundry';

function skid(s: SiteTool) {
  for (const x of [-21, 21]) s.box([x, 0, 0.37], [4.7, 15.7, 0.74], hard, 0.13);
  for (const d of signs) {
    s.box([0, 7.22 * d, 1.02], [48, 1.56, 1.24], rolled, 0.114);
    s.box([0, 7.3 * d, 1.55], [47.65, 1.15, 0.4], worn, 0.065);
    s.box([0, 6.32 * d, 2.26], [46.42, 1.72, 1.18], oxide, 0.094);
    s.box([0, 6.32 * d, 2.76], [46.48, 1.84, 0.33], rolled, 0.077);
    for (let x = -21; x <= 21; x += 3) {
      // Countersunk rivets on the runners, proud heads up on the plates.
      s.tube(
        [
          [x, d * 7.9, 1.03],
          [x, d * 8, 1.03],
        ],
        0.197,
        bright,
        6,
      );
      bolt(s, [x, d * 6.16, 2.91], 'top', 0.193, steel);
    }
  }
  for (const x of [-20.15, 0, 20.15]) {
    s.box([x, 0, 1.28], [3.35, 14.93, 1.58], rolled, 0.12);
    s.box([x, 0, 2.16], [3.75, 15.62, 1.33], worn, 0.112);
    s.box([x, 0, 2.79], [3.91, 15.66, 0.34], hard, 0.076);
    for (const d of signs) {
      const foot = (w: number, y: number, z: number) => rect(x, y * d, z, w, 2.11, 0.21);
      cast(
        s,
        [foot(3.39, 6.06, 2.81), foot(2.35, 4.56, 3.97), foot(1.84, 1.71, 7.26), foot(1.51, 0.56, 8.75)],
        rolled,
      );
      s.beam([x, d * 6.83, 2.66], [x, d * 1.28, 8.44], 0.97, 0.53, worn, 0.12);
      for (const k of signs) {
        bolt(s, [x + k * 1.22, d * 7.79, 2.19], d > 0 ? 'front' : 'back', 0.248, bright);
      }
    }
    s.box([x, 0, 4.56], [1.69, 2.43, 3.83], hard, 0.14);
    const centre: V = [x, 0, 8.5];
    lathe(
      s,
      centre,
      'left',
      [
        [0.75, -1.51],
        [1.36, -1.51],
        [1.61, -1.31],
        [1.63, 1.31],
        [1.38, 1.51],
        [0.75, 1.51],
      ],
      patina,
      16,
    );
    for (const d of signs)
      lathe(
        s,
        centre,
        'left',
        [
          [1.48, d * 0.85],
          [1.72, d * 0.97],
          [1.72, d * 1.29],
          [1.4, d * 1.54],
        ],
        brass,
        16,
      );
    s.box([x, 0, 10.09], [1.31, 1.12, 0.66], rolled, 0.145);
    s.ring([x, 0, 10.93], 'v', 0.74, 0.21, rubbed, 15, 6);
  }
  s.tube(
    [
      [-22.36, 0, 8.5],
      [23.65, 0, 8.5],
    ],
    0.84,
    bright,
    12,
  );
  s.tube(
    [
      [-23.17, 0, 8.5],
      [-22.85, 0, 8.5],
      [-21.55, 0, 8.5],
    ],
    [0.88, 1.19, 1.19],
    rolled,
    8,
  );
  bolt(s, [-23.17, 0, 8.5], 'left', 0.55, rubbed);
}

// Half gear and the wedged pawl on the locked hopper.
function ratchet(s: SiteTool) {
  const centre: V = [22.53, 0, 8.5];
  lathe(
    s,
    centre,
    'left',
    [
      [4.67, -0.69],
      [5.45, -0.69],
      [5.67, -0.54],
      [5.67, 0.54],
      [5.5, 0.69],
      [4.58, 0.69],
      [4.5, -0.56],
    ],
    brass,
    24,
    0,
    Math.PI,
  );
  const point = (a: number, r: number, w: number, d: number): V => [
    22.53 + d,
    r * Math.cos(a) - w * Math.sin(a),
    8.5 + r * Math.sin(a) + w * Math.cos(a),
  ];
  for (let i = 0; i < 13; i++) {
    const theta = (i * Math.PI) / 12;
    const cut = (r: number, w: number, o: number, t: number) => [
      point(theta, r, o - w, -t),
      point(theta, r, o + w, -t),
      point(theta, r, o + w, t),
      point(theta, r, o - w, t),
    ];
    cast(
      s,
      [cut(5.42, 0.47, 0, 0.67), cut(5.94, 0.33, 0.08, 0.64), cut(6.06, 0.21, 0.12, 0.47)],
      i < 2 ? bright : rubbed,
    );
    if (i % 2 === 0)
      cast(
        s,
        [
          cut(0.89, 0.58, 0, 0.55),
          cut(1.85, 0.32, 0, 0.4),
          cut(4.24, 0.29, 0, 0.46),
          cut(4.86, 0.55, 0, 0.62),
        ],
        worn,
      );
  }
  s.tube(
    [
      [21.52, 0, 8.5],
      [23.21, 0, 8.5],
      [23.47, 0, 8.5],
      [23.69, 0, 8.5],
      [24, 0, 8.5],
    ],
    [1.53, 1.53, 1.31, 0.94, 0.88],
    brass,
    14,
  );
  s.tube(
    [
      [23.78, 0, 8.5],
      [24, 0, 8.5],
    ],
    0.51,
    hard,
    6,
  );
  s.beam([22.59, 5.6, 2.56], [22.59, 5.96, 8.37], 1.22, 0.95, rolled, 0.099);
  s.beam([22.59, 6.35, 7.68], [22.59, 5.77, 9.23], 1.43, 0.68, bright, 0.077);
  s.tube(
    [
      [21.66, 6.18, 7.83],
      [23.59, 6.18, 7.83],
    ],
    0.49,
    brass,
    8,
  );
}

function hopper(s: SiteTool, tipped: boolean) {
  const x = tipped ? -10 : 10;
  const q = tipped ? 0.484 : 0,
    c = Math.sqrt(1 - q * q);
  const lip = tipped ? 14.16 : 18;
  const foot = tipped ? 5.58 : 3.48;
  const eccentric = tipped ? -1.13 : 0;
  const at = (u: number, v: number, h: number): V => [
    x + u,
    (v + eccentric) * c + (h - 8.5) * q,
    8.5 + (h - 8.5) * c - (v + eccentric) * q,
  ];
  const contour = (w: number, d: number, h: number, cut = 0.48) =>
    rect(0, 0, h, w, d, cut).map(([u, v, z]) => at(u, v, z));
  const base = contour(11.7, 6.58, foot),
    belt = contour(17.01, 11.4, lip - 1.4),
    neck = contour(17.28, 11.66, lip - 0.17);
  cast(s, [base, contour(11.98, 6.77, foot + 0.65)], rolled);
  join(s, base, belt, hard);
  join(s, belt, neck, rolled);
  const inside = contour(15.81, 10.36, lip - 0.01);
  join(s, inside, neck, worn);
  join(s, inside, contour(10.78, 5.47, foot + 0.65), tipped ? worn : rolled);
  cast(s, [contour(12.35, 7.22, foot - 0.13), contour(12.65, 7.27, foot + 0.52)], oxide);
  join(s, contour(17.47, 11.87, lip - 1.66), contour(17.67, 12.05, lip - 1.21), worn);
  for (const side of signs) {
    // Broad flutes widen into fillets where they meet the ceramic collar.
    for (let orientation = 0; orientation < 2; orientation++) {
      const map = (u: number, v: number, z: number) =>
        orientation ? at(v * side, u, z) : at(u, v * side, z);
      const count = orientation ? 4 : 6;

      for (let k = 0; k <= count; k++) {
        const t = (2 * k) / count - 1;
        const section = (z: number, w: number) => {
          const p = (z - foot) / (lip - 1.4 - foot);
          const y = orientation ? 5.85 + 2.655 * p : 3.29 + 2.41 * p;
          const u = t * (orientation ? 2.81 + 2.3 * p : 5.37 + 2.46 * p);
          return [
            map(u - w, y - 0.32, z),
            map(u + w, y - 0.32, z),
            map(u + w, y + 0.12, z),
            map(u + w * 0.57, y + 0.32, z),
            map(u - w * 0.57, y + 0.32, z),
            map(u - w, y + 0.12, z),
          ];
        };
        cast(
          s,
          [
            section(foot + 0.35, 0.34),
            section(foot + 1.13, 0.17),
            section(lip - 2.37, 0.16),
            section(lip - 1.46, 0.45),
          ],
          rolled,
        );
      }
      const outer = orientation ? 8.91 : 6.19;
      const l = orientation ? 5.02 : 8.91;
      for (let i = 0; i < count; i++) {
        const u0 = (2 * l * i) / count - l + 0.028,
          u1 = (2 * l * (i + 1)) / count - l - 0.028;
        const z = lip - 0.09 * variation(i + side, orientation);
        const cut = (x: number, b: number) => [
          map(x, outer - 1.18, z - 1.2),
          map(x, outer, z - 1.2),
          map(x, outer, z - 0.18 - b),
          map(x, outer - 0.18 - b, z),
          map(x, outer - 1.06, z),
          map(x, outer - 1.18, z - 0.2),
        ];
        cast(s, [cut(u0, 0.33 * (i % 2)), cut(u0 + 0.48, 0), cut(u1, 0)], glaze(i, orientation + x + side));
        if (i % 2 === 0) {
          const u = u1 - 0.52;
          s.tube(
            [
              map(u, outer - 0.2, z),
              map(u - 0.16, outer + 0.01, z - 0.26),
              map(u + 0.12, outer + 0.01, z - 0.51),
              map(u - 0.07, outer + 0.009, z - 0.97),
            ],
            [0.018, 0.055, 0.036, 0.011],
            oxide,
            4,
          );
        }
      }
    }
  }
  const level = tipped ? lip - 4 : lip - 0.92;
  cast(
    s,
    [contour(11.12, 6.22, foot + 0.59), contour(tipped ? 13.94 : 15.44, tipped ? 8.36 : 10.11, level)],
    carbon,
  );
  for (let i = 0; i < 41; i++) {
    const u = ((i % 8) - 3.5) * 1.58 + 0.47 * variation(i, 82);
    const v = (Math.floor(i / 8) - 2) * (tipped ? 1.29 : 1.71) - 0.28 * variation(i, 4);
    const h = level + (tipped ? 0.94 : 1.56) - u * u * 0.039 - v * v * 0.048 + 0.71 * variation(i, 39);
    coal(s, at(u, v, h), 1.04 + 0.88 * variation(x, i), i);
  }
  if (!tipped) {
    coal(s, [11.23, 1.02, 21.385], 0.75, 51);
    coal(s, [9.2, -0.95, 20.74], 0.41, 52);
    coal(s, [13.58, 0.24, 20.97], 0.4, 53);
  }
}

export function supply(frame: SiteTool, load: SiteTool) {
  skid(frame);
  ratchet(frame);
  hopper(load, true);
  hopper(load, false);
}
