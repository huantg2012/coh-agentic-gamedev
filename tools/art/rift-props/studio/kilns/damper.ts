import type { SiteTool, V } from '../../../../../src/systems/crystal/sites/design';
import {
  bolt,
  brass,
  brick,
  cast,
  lathe,
  mortar,
  steel,
  turns,
  variation,
} from '../../../../../src/systems/crystal/sites/kilns/ironwork';
import { bright, carbon, coal, glaze, hard, oxide, patina, rolled, rubbed, signs, worn } from './foundry';

function plinth(s: SiteTool) {
  s.box([0, 0, 4], [21.8, 21.8, 7.8], mortar, 0.17);
  for (let row = 0; row < 4; row++) {
    const h = 1.78 + 1.62 * row;
    for (const side of signs) {
      for (let axis = 0; axis < 2; axis++) {
        // One pair of faces owns the corners in each course.
        const through = axis === row % 2;
        const n = through ? 5 : 4;
        const w = (through ? 23.18 : 19.83) / n;
        for (let i = 0; i < n; i++) {
          const u = (i - (n - 1) / 2) * w;
          const v = side * (10.72 + 0.06 * variation(i, row));
          const p = brick(i + axis + side * 12, row, 0.31 + 0.39 * Math.cos(u / 3 + h * 0.85));
          s.box(
            axis ? [u, v, h] : [v, u, h],
            axis ? [w - 0.042, 1.64, 1.58] : [1.64, w - 0.042, 1.58],
            p,
            0.105,
          );
        }
      }
    }
  }
  s.box([0, 0, 0.51], [24, 24, 1.02], rolled, 0.122);
  s.box([0, 0, 8.04], [23.74, 23.74, 1.27], worn, 0.163);
  s.box([0, 0, 8.69], [22.58, 22.58, 0.47], hard, 0.083);
  s.box([0, 0, 9.15], [21.58, 21.58, 0.58], rolled, 0.085);
  for (let side = 0; side < 4; side++) {
    const a = (turns * side) / 4;
    const at = (x: number, d: number, h: number): V => [
      x * Math.cos(a) - d * Math.sin(a),
      x * Math.sin(a) + d * Math.cos(a),
      h,
    ];
    for (const dir of signs) {
      const w = 7.48 * dir;
      s.box(at(w, 11.56, 4.16), side % 2 ? [0.4, 1.17, 8.21] : [1.17, 0.4, 8.21], rolled, 0.086);
      s.beam(at(dir * 11.32, 11.62, 0.57), at(w, 11.62, 7.8), 0.45, 0.97, hard, 0.061);
      s.beam(at(dir * 11.32, 11.82, 0.57), at(w, 11.82, 7.8), 0.21, 0.56, oxide, 0.045);
      for (const h of [0.61, 7.95]) {
        s.box(at(w, 11.66, h), side % 2 ? [0.68, 1.68, 1.13] : [1.68, 0.68, 1.13], rolled, 0.089);
        s.tube([at(w, 11.86, h), at(w, 12, h)], 0.292, bright, 6);
      }
      bolt(s, at(w, 11.12, 8.67), 'top', 0.33, steel);
      bolt(s, at(dir * 9.56, 9.58, 9.43), 'top', 0.42, brass);
    }
  }
}

function cowl(s: SiteTool) {
  const base: V = [0, 0, 0];
  lathe(
    s,
    base,
    'top',
    [
      [0.5, 9.22],
      [10.22, 9.22],
      [10.25, 9.72],
      [10.04, 9.86],
      [9.75, 9.87],
      [7.63, 15.33],
      [7.52, 15.86],
      [0.5, 15.86],
    ],
    rolled,
    36,
  );
  lathe(
    s,
    base,
    'top',
    [
      [9.51, 9.92],
      [9.84, 9.94],
      [9.67, 10.26],
      [9.18, 10.29],
    ],
    worn,
    36,
  );
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * turns) / 12;
    const at = (r: number, w: number, z: number): V => [
      Math.sin(a) * r + Math.cos(a) * w,
      Math.cos(a) * r - Math.sin(a) * w,
      z,
    ];
    const rib = (r: number, z: number, w: number) => [
      at(r - 0.74, -w, z),
      at(r + 0.1, -w, z),
      at(r + 0.22, -w * 0.56, z),
      at(r + 0.22, w * 0.56, z),
      at(r + 0.1, w, z),
      at(r - 0.74, w, z),
    ];
    cast(
      s,
      [rib(10.34, 9.76, 0.45), rib(9.57, 11.05, 0.24), rib(8.1, 14.76, 0.21), rib(8.09, 15.61, 0.46)],
      hard,
    );
    s.tube([at(10.38, 0, 10.09), at(9.82, 0, 11.04), at(8.26, 0, 14.96)], 0.07, worn, 5);
    bolt(s, at(10.24, 1.44, 9.43), 'top', 0.28, steel);
  }
  lathe(
    s,
    base,
    'top',
    [
      [7.42, 15.17],
      [8.59, 15.2],
      [8.74, 15.48],
      [8.7, 15.9],
      [8.53, 16],
      [7.38, 15.9],
    ],
    oxide,
    36,
  );
  lathe(
    s,
    base,
    'top',
    [
      [8.5, 15.65],
      [8.76, 15.65],
      [8.76, 15.78],
      [8.54, 15.78],
    ],
    bright,
    36,
  );
  for (const d of signs) {
    s.box([d * 9.78, 0, 9.97], [1.96, 2.18, 1.45], hard, 0.17);
    s.box([d * 9.78, 0, 10.53], [1.83, 1.39, 0.69], patina, 0.152);
    s.ring([d * 9.78, 0, 12.09], 'v', 1.39, 0.32, brass, 18, 7);
    s.ring([d * 9.78, 0.25, 12.09], 'v', 1.44, 0.07, rubbed, 18, 4);
    s.box([d * 4, -9.4, 9.89], [0.99, 1.48, 2.46], rolled, 0.185);
    bolt(s, [d * 4, -10.11, 10.47], 'back', 0.33, bright);
  }
  s.box([0, 10.7, 9.22], [2.3, 1.72, 3.45], hard, 0.136);
  s.tube(
    [
      [0, 10, 9.57],
      [0, 11.66, 9.57],
      [0, 11.74, 9.57],
    ],
    [1.01, 1.01, 0.83],
    brass,
    12,
  );
  s.beam([0, 11.54, 9.57], [3.9, 11.54, 12.11], 0.59, 0.85, oxide, 0.093);
  s.beam([1.54, 11.56, 10.55], [4.1, 11.56, 12.25], 0.78, 0.99, ['iron', 0xb33821], 0.16);
  bolt(s, [0, 11.81, 9.57], 'front', 0.23, bright);
}

// The lips are individually laid voussoirs. The cut is shared by neighbouring
// pieces, with a small mortar joint. A few lips have broken upper corners.
function seals(s: SiteTool) {
  for (const [row, r, h, depth, n] of [
    [0, 8.49, 15.97, 1.43, 24],
    [1, 7.46, 17.57, 1.42, 22],
    [2, 6.22, 19.15, 1.44, 19],
  ] as const) {
    lathe(
      s,
      [0, 0, 0],
      'top',
      [
        [4, h - 0.2],
        [r - 0.26, h - 0.2],
        [r - 0.15, h + 0.02],
        [r - 0.22, h + depth + 0.03],
        [r - 0.31, h + depth + 0.19],
        [4, h + depth + 0.19],
      ],
      row === 2 ? carbon : patina,
      n * 2,
    );
    const theta = (i: number) => ((i + 0.24 * variation(i % n, row) + 0.35 * row) * turns) / n;
    for (let i = 0; i < n; i++) {
      const start = theta(i) + 0.003,
        end = theta(i + 1) - 0.003;
      const chip = variation(row, i) > 0.8 ? 0.32 : 0;
      const outer = r + 0.15 * variation(i, 3 + row);
      const t = h + depth + 0.095 * variation(7 + row, i);
      const at = (a: number, y: number, z: number): V => [y * Math.sin(a), y * Math.cos(a), z];
      const cut = (a: number, c: number) => [
        at(a, r - 1.88, h),
        at(a, outer - 0.18, h),
        at(a, outer, h + 0.18),
        at(a, outer, t - 0.18 - c),
        at(a, outer - 0.19 - c, t),
        at(a, r - 1.69, t),
        at(a, r - 1.88, t - 0.17),
      ];
      cast(s, [cut(start, chip), cut(0.5 * (start + end), 0), cut(end, 0)], glaze(i, 3 + row));
      if (i % 4 === row) {
        const a = (start + end) * 0.5;
        s.tube(
          [
            at(a - 0.027, outer - 0.03, t - 0.17),
            at(a, outer + 0.018, t - 0.48),
            at(a - 0.021, outer + 0.023, t - 0.74),
            at(a + 0.024, outer - 0.012, h + 0.17),
          ],
          [0.024, 0.051, 0.023, 0.03],
          oxide,
          4,
        );
      }
    }
  }
  s.oval([0, 0, 20.25], [4.57, 4.57, 1.69], carbon, 16, 6);
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4,
      r = Math.sqrt(i) * 0.78;
    coal(s, [r * Math.sin(a), r * Math.cos(a), 21.6 - 0.098 * r * r], 1.21 + 0.36 * variation(i, 8), i);
  }
  coal(s, [-0.83, 0.54, 21.77], 1.5, 29);
}

export function cover(frame: SiteTool, load: SiteTool) {
  plinth(frame);
  cowl(load);
  seals(load);
}
