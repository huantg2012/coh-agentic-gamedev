import {
  type Tool,
  type V,
  type P,
  seq,
  pt,
  PI,
  tau,
  cos,
  sin,
  both,
  bronze,
  iron,
  tile,
  arc,
  band,
  join,
  bolt,
  debris,
  shift,
} from './bench';
const fired: P = ['brick', 0xb15234],
  old: P = ['brick', 0x8c462f],
  carbon: P = ['coal', 0x453838],
  chalk: P = ['ceramic', 0xdbb089],
  rust: P = ['iron', 0x87523a];
/** The primary bedding parts, folds back on itself and breaks along its
 * grain. Successive seams are visible from inside the hollow as well. */
export function outcrop(s: Tool, f: Tool) {
  const shale: P[] = [
    ['brick', 0xa55239],
    ['slate', 0x6d3a30],
    carbon,
    ['stone', 0x985039],
    ['slate', 0x524039],
  ];
  const leaf = (layer: number, w: number, offset: number, fold: boolean, split = false) => {
    const steps = fold ? 13 : 9;
    const sample = (i: number, j: number): V => {
      const t = i / steps,
        v = j / 4 - 1;
      const rip = sin(layer * 4.2 + j * 4.5 + i * 3.2);
      const a = t * 2.54 - 0.33 + 0.048 * rip;
      const k = layer * 0.92;
      const x = fold ? -9 - (10 - k * 0.61) * sin(a) + 13 * t ** 5 : -16 + t * 36;
      const z = fold
        ? 1.7 + (10 - k * 0.42) * (1 - cos(a)) + 0.91 * t
        : layer * 1.61 * (1 - 0.54 * t) + sin(t * PI) * 2.25 + 1.27;
      return [
        x + rip * 0.6 + 1.61 * sin(j * 6 + i * 0.37 + layer) + 0.9 * cos(j + layer),
        v * w * (1 - 0.17 * t) + offset + 0.56 * rip,
        z - 0.87 * v * v + 0.56 * sin(i * 0.79 + j + layer) + rip * 0.46,
      ];
    };
    const paper = (i: number, j: number, bottom = false) => {
      const v = sample(i, j);
      return shift(v, bottom ? -(0.86 + 0.41 * sin((i / steps) * PI) + 0.18 * sin(j)) : 0.07);
    };
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < 8; j++) {
        if (i === steps - 1 && (j * 5 + layer) % 7 === 1) continue;
        const a = paper(i, j),
          b = paper(i + 1, j),
          c = paper(i + 1, j + 1),
          d = paper(i, j + 1);
        const A = paper(i, j, true),
          B = paper(i + 1, j, true),
          C = paper(i + 1, j + 1, true),
          D = paper(i, j + 1, true);
        const p = shale[(j + layer * 3) % 5]!;
        s.quad(a, b, c, d, fold && layer === 0 ? (j % 3 ? chalk : old) : p);
        s.quad(D, C, B, A, carbon);
        if (!j || split) s.quad(a, A, B, b, old);
        if (j === 7 || split) s.quad(c, C, D, d, fired);
        if (!i) s.quad(a, d, D, A, carbon);
        if (i >= steps - 2) s.quad(b, B, C, c, fold ? fired : old);
      }
    if (fold || layer === 6)
      for (let j = 0; j <= 8; j++) {
        f.tube(
          seq(steps, (_, i) => paper(i, j)),
          Array.from({ length: steps + 1 }, (_, i) => 0.052 + 0.113 * Math.abs(sin(i * 3.41 + j))),
          j % 4 ? old : fired,
          4,
        );
      }
  };
  for (let j = 0; j < 7; j++) leaf(j, 14 - j * 0.48, 0, false, j % 3 === 0);
  for (let j = 0; j < 5; j++) leaf(j, 11.6 - j * 0.32, 2 * sin(j * 7.6), true);
  for (let i = 0; i < 68; i++) {
    const a = i * 2.411;
    debris(
      f,
      [cos(a) * 18, sin(a) * 12, -0.17 + sin(i) * 0.24],
      0.75 + (i % 6) * 0.54,
      i,
      i % 5 ? shale[i % 5]! : chalk,
    );
  }
  for (let i = 0; i < 17; i++) {
    const a = i * 1.72,
      q = 2 + (i % 3);
    f.tube(
      [
        [-13 + cos(a), 10 * sin(a), 4.4],
        [-14 + cos(a), 11 * sin(a), 8],
        [-16 + cos(a), 11 * sin(a), 9.1 + q],
      ],
      [0.48, 0.3, 0.01],
      i % 3 ? old : carbon,
      5,
    );
  }
}
/** Triangular stilt with a scalloped lip on each of the three cups. Each
 * arm fans into the bowl under the foot; the pool of glaze has thickness. */
export function cradle(s: Tool, f: Tool) {
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14;
    tile(
      s,
      a + 0.005,
      a + tau / 14 - 0.005,
      6,
      8.34,
      -0.76,
      1.57 + 0.13 * cos(i * 2.8),
      i % 3 ? old : fired,
      0.117,
    );
    if (i % 5 === 0) tile(f, a, a + 0.24, 5.82, 8.49, 1.44, 1.94, iron, 0.13);
  }
  for (let k = 0; k < 3; k++) {
    const a = PI / 2 + (k * tau) / 3,
      foot = pt(a, 12.28, 0);
    const at = (r: number, w: number, z: number) => pt(a + PI / 2, w, z, cos(a) * r, sin(a) * r);
    band(
      s,
      [
        [-0.61, 3.2],
        [0.91, 2.59],
        [1.35, 2.31],
      ].map(([z, w]) => [at(7, -w!, z!), at(12, -w! * 0.78, z!), at(12, w! * 0.78, z!), at(7, w!, z!)]),
      fired,
    );
    const ring = (r: number, h: number, w: number) =>
      seq(21, (_, i) => {
        const b = (i * tau) / 22,
          rough = sin(i * 3.31 + 2.33 * k);
        return pt(
          b,
          r + w * (rough * 0.33 + 0.22 * sin(b * 3)),
          h + w * (0.42 * rough + 0.15 * sin(i * 0.86)),
          foot[0],
          foot[1],
        );
      });
    const rows = [
      ring(2.59, -0.62, 0),
      ring(2.91, 0.48, 0.28),
      ring(3.61, 2.45, 0.56),
      ring(4.8, 3.63, 1),
      ring(4.32, 3.67, 1),
      ring(3.17, 2.56, 0.67),
      ring(1.24, 1.11, 0.13),
    ];
    for (let i = 1; i < rows.length; i++)
      join(s, rows[i - 1]!, rows[i]!, (j) =>
        i < 3
          ? j % 3
            ? fired
            : old
          : i === 3
            ? j % 5
              ? old
              : iron
            : i === 4 && j % 4 === 0
              ? ['ceramic', 0x798472]
              : chalk,
      );
    s.oval(shift(foot, 1.03), [1.57, 1.57, 0.25], ['ceramic', 0xb18861], 13, 4);
    for (let i = 0; i < 22; i++) {
      const p = rows[4]![i]!,
        q = rows[1]![i]!;
      f.tube([p, rows[3]![i]!, rows[2]![i]!, q], [0.11, 0.137, 0.086, 0.038], i % 3 ? old : chalk, 5);
      if (i % 4 === k) f.tube([p, rows[5]![i]!, rows[6]![(i + 1) % 22]!], [0.11, 0.073, 0.018], carbon, 4);
    }
    for (let i = 0; i < 17; i++)
      debris(
        f,
        pt(i * 2.39, 3.3 + (i % 4) * 0.55, -0.02, foot[0], foot[1]),
        0.54 + (i % 4) * 0.29,
        i,
        i % 4 ? old : chalk,
      );
  }
}
export function apron(s: Tool, f: Tool) {
  for (let i = 0; i < 6; i++) {
    const a = PI / 2 + (i * PI) / 3;
    // A metal seat supports three cambered bars over a dark, recessed throat.
    tile(s, a - 0.517, a + 0.517, 13.47, 15.3, -1.57, 1.61, i % 2 ? rust : iron, 0.1, 0, 0, 7);
    tile(s, a - 0.19, a + 0.19, 14.88, 24.73, -1.5, 0.18, carbon, 0.08, 0, 0, 4);
    for (const d of both) {
      const b = a + d * 0.184;
      s.beam(pt(b, 14.53, 0.52), pt(b, 24.93, 0.52), 0.89, 2.62, iron, 0.15);
      for (const r of [15.87, 23.9]) bolt(f, pt(b, r, 1.82), 0.24, rust);
    }
    for (const r of [16.72, 19.5, 22.21, 24.48]) {
      const sweep = arc(a - 0.18, a + 0.18, r, 1.34, 6);
      f.tube(sweep, 0.43, iron, 8);
      f.tube(
        sweep.map((p) => shift(p, 0.36)),
        0.098,
        rust,
        5,
      );
    }
    tile(f, a - 0.12, a + 0.12, 13.28, 15.56, 1.27, 1.94, rust);
    bolt(f, pt(a, 14.38, 1.93), 0.24, bronze);
    for (let j = 0; j < 5; j++) {
      const count = 5 + (j % 2);
      for (let k = 0; k < count; k++) {
        const start = a + 0.211 + (k * (PI / 3 - 0.422)) / count;
        const c = (0.97 * (PI / 3 - 0.422)) / count;
        const p = j === 2 || (i + j * 3 + k * 7) % 17 === 0 ? chalk : (j + i + 2 * k) % 3 ? fired : old;
        const r = 15.32 + j * 1.93;
        tile(s, start, start + c, r, r + 1.89, -1.51, 1.42 + 0.16 * sin(i * 8 + j * 4 + k * 6.9), p, 0.111);
      }
    }
  }
}
