import { Clay, cos, sin, paint, type Point, type Ink, TAU } from '../cinder/craft';
import { ringlet, rope, wrack } from './calcium';
import { limpet } from './beach';

type Dice = () => number;
export function drop(g: Clay, c: Point, r: number, ink: Ink, n = 10, y = 1) {
  const rings = Math.ceil(n * 0.69);
  let prev: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const theta = (Math.PI * j) / rings;
    const row: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (TAU * i) / n;
      const p: Point = [
        c[0] + r * cos(a) * sin(theta),
        c[1] + r * y * cos(theta),
        c[2] + r * sin(a) * sin(theta),
      ];
      const shine = 1 + 0.4 * cos(theta) + 0.14 * cos(a * 3 - 0.13) * sin(theta);
      row.push(g.point(p, paint(ink, shine), i / n, j / rings));
      if (i && j) g.face(prev[i - 1]!, prev[i]!, row[i]!, row[i - 1]!);
    }
    prev = row;
  }
}

export function oyster(rand: Dice, up: boolean, ancient: boolean) {
  const g = new Clay(),
    drape = new Clay(),
    accents = new Clay();
  const phase = rand() * TAU;
  const w = ancient ? 15 : 12,
    d = ancient ? 10.7 : 12.3,
    h = ancient ? 4.9 : 4.1;
  const N = 104,
    M = 12;
  const at = (u: number, t: number, s: number): Point => {
    const a = TAU * u;
    const ripple =
      0.022 * cos(19 * a + phase) +
      0.034 * cos(7 * a + 0.13) +
      0.023 * sin(11 * a) +
      0.009 * sin(32 * a + phase);
    const fold = 0.065 * sin(4 * a + phase) + 0.047 * cos(3 * a + 0.58);
    const v = t * (0.97 + fold + ripple) * (1 - 0.071 * s);
    const x = w * v * sin(a) * (1 + 0.13 * cos(a)) + t * 0.31 * sin(13 * t + phase);
    const z = d * (1.04 + v * cos(a));
    const ridge = ripple * (0.49 + 0.51 * t) * 4.37 + fold * t * 2.61;
    const depth =
      h * (1.04 * Math.pow(Math.max(0, 1 - v * v * 0.89), 1.68) + s * (0.56 - 0.11 * t) + ridge * t) +
      0.023 * z;
    return [x, (up ? 1 : -1) * depth, z];
  };
  const surfaces: number[][][] = [];
  for (let outer = 0; outer <= 1; outer++) {
    const rings: number[][] = [];
    for (let j = 0; j <= M; j++) {
      const row: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N,
          t = j / M,
          v = at(u, t, outer),
          a = u * TAU;
        const ivory = paint(outer ? 0x766057 : 0xd5959e);
        const c = paint(outer ? 0x463836 : 0x9c455c);
        const light = 0.88 + 0.31 * cos(19 * a + phase) + 0.12 * sin(4.51 * j + 0.46 * phase) + 0.08 * rand();
        c.lerp(ivory, 0.37 + 0.51 * t).multiplyScalar(light);
        if (j >= M - 1) c.lerp(paint(0xebdcc2), j === M ? 0.77 : 0.38);
        if (!outer) c.lerp(paint(0x95b8bb), 0.32 * Math.max(0, sin(7 * a + 0.64 * j)));
        row.push(g.point(v, c, u, t));
        if (j && i) {
          const before = rings[j - 1]!;
          if (up === !!outer) g.face(before[i - 1]!, row[i - 1]!, row[i]!, before[i]!);
          else g.face(before[i]!, row[i]!, row[i - 1]!, before[i - 1]!);
        }
      }
      rings.push(row);
    }
    surfaces.push(rings);
  }
  for (let i = 1; i <= N; i++) {
    const a = surfaces[0]![M]!,
      b = surfaces[1]![M]!;
    g.face(a[i - 1]!, a[i]!, b[i]!, b[i - 1]!);
  }
  // Delaminating calcite along the outer edge. The tabs do not line up
  // between successive rings, even on the back of the hinge.
  for (let layer = 0; layer < 4; layer++) {
    const t0 = 0.975 - 0.101 * layer;
    let a: Point | undefined, b: Point | undefined;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const t = t0 + 0.034 * sin(u * TAU * 5 + phase + layer);
      const top = at(u, t - 0.12, 0.96);
      const edge = at(u, t + rand() * 0.041, 1.11);
      edge[1] += (0.22 + rand() * 0.67) * (up ? 1 : -1);
      if (i && a && b) g.quad(a, b, edge, top, 0x54362c, paint(0xe3c7a1, 0.68 + rand() * 0.56));
      a = top;
      b = edge;
    }
  }
  if (up) {
    for (let i = 0; i < 37; i++) {
      const u = 0.19 + 0.62 * rand(),
        t = rand() * 0.62 + 0.24;
      const p = at(u, t, 1);
      const v = rand() * 0.72 + 0.31;
      if (i % 4 === 0) limpet(accents, p, v * 1.86, v * 1.14, u * TAU);
      else ringlet(accents, rand, p, v, v * 1.3, 0xbeab8f, [sin(u * TAU) * t, 0.67, cos(u * TAU) * t]);
    }
    for (let j = 0; j < 37; j++) {
      const u = j / 37;
      const p = at(u, 1, 0.54);
      wrack(drape, rand, p, 0.39 + rand() ** 1.42 * 4.46, 0.059 + rand() * 0.18, 0x947354, 6);
      if (j % 4 === 0) rope(drape, p, at((j + 4) / 37, 0.97, 0.3), 1.82, 0.077, 0x814e42);
    }
  }
  return { g, drape, accents, at };
}

export function flotsam(rand: Dice) {
  const g = new Clay(),
    timber = new Clay();
  for (let i = 0; i < 37; i++) {
    const a = (TAU * i) / 37,
      r = 8 + rand() * 5;
    const p: Point = [r * sin(a), 0.26, r * cos(a) - 1.6];
    const scale = 0.74 + rand() * 1.43;
    drop(g, [p[0], -0.21, p[2]], scale * 1.62, 0x80594f, 7, 0.47);
    if (i % 4) limpet(g, p, scale * 1.21, scale, a);
    else ringlet(g, rand, p, scale, scale * 1.62, 0xcbaf89, [sin(a) * 0.43, 1, cos(a) * 0.43], 8);
  }
  for (let j = 0; j < 3; j++) {
    timber.slab(
      1.6,
      1.31 + j * 1.53,
      -8.69,
      21 - j * 1.24,
      1.31,
      0.97,
      j === 2 ? 0x614336 : 0x35282a,
      (j + 1) * 0.057,
    );
  }
  for (let s of [-1, 1]) {
    const x = s * 10.6;
    timber.rod([x, 0.18, -8.36], [x * 1.16, 8.35, -4.4], 0.59, 0x5c4031, 7, 0.37);
    for (let k = 0; k < 7; k++) {
      const y = 8.47 - k * 0.86;
      rope(timber, [x * 1.21, y, -4.31], [x * 1.32, 0.32, 5.7 + k * 0.74], 1.53, 0.076, 0xa58b62, 8);
      rope(
        timber,
        [x * 1.04, 0.71, -7.61 + k * 0.68],
        [x * 1.23, y, 0.32 + k * 0.55],
        1.13,
        0.091,
        0x937851,
        6,
      );
    }
  }
  return { g, timber };
}
