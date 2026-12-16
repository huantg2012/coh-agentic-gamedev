import * as T from 'three';
import { Clay, type Point, type Ink, sin, cos, mix, paint, TAU } from '../cinder/craft';
import { randomStream } from '../crystal/forest';

type Dice = () => number;
export function ringlet(
  g: Clay,
  random: Dice,
  p: Point,
  r: number,
  height: number,
  colour: Ink,
  normal: Point = [0, 1, 0],
  n = 7,
) {
  const up = new T.Vector3(...normal).normalize();
  const side = up
    .clone()
    .cross(Math.abs(up.x) > 0.91 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0))
    .normalize();
  const out = up.clone().cross(side);
  const phase = random() * TAU;
  const verts = Array.from({ length: n }, (_, i) => {
    const a = phase + (TAU * i) / n;
    const dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a));
    const at = (s: number, h: number) =>
      new T.Vector3(...p)
        .addScaledVector(dir, s * r)
        .addScaledVector(up, height * h)
        .toArray() as Point;
    const top = 0.85 + 0.22 * random();
    return [
      g.point(at(0.92 + random() * 0.24, -0.21), paint(colour, 0.26)),
      g.point(at(0.49 + random() * 0.17, top), paint(colour, 0.93 + 0.6 * random())),
      g.point(at(0.32, top), paint(colour, 1.34)),
      g.point(at(0.25, top * 0.41), 0x281c23),
    ];
  });
  const center = g.point(new T.Vector3(...p).addScaledVector(up, height * 0.39).toArray() as Point, 0x180f1a);
  for (let i = 0; i < n; i++) {
    const a = verts[i]!,
      b = verts[(i + 1) % n]!;
    for (let j = 0; j < 3; j++) g.face(a[j]!, b[j]!, b[j + 1]!, a[j + 1]!);
    g.face(a[3]!, b[3]!, center);
  }
}

export function rope(g: Clay, a: Point, b: Point, sag: number, r: number, ink: Ink, n = 9) {
  let p = a;
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    const q = mix(a, b, f);
    q[1] -= 4 * f * (1 - f) * sag;
    g.rod(p, q, r, ink, 3, r, false);
    p = q;
  }
}

export function wrack(g: Clay, random: Dice, p: Point, l: number, r: number, ink: Ink = 0x5f4a3e, n = 8) {
  let [x, y, z] = p,
    w = r;
  const phi = TAU * random(),
    t = 1.2 + random();
  const s = cos(phi),
    c = sin(phi);
  let a: Point = [x - w * s, y, z - w * c],
    b: Point = [x + w * s, y, z + w * c];
  for (let i = 1; i <= n; i++) {
    const q = i / n,
      d = l * 0.041;
    x += d * (0.54 + 0.88 * sin(i * t + phi));
    y = p[1] - q * l;
    z += d * 0.44 * cos(phi - i);
    w = r * (0.18 + 1.13 * random()) * (1 - 0.93 * q);
    const A: Point = [x - w * cos(phi + i), y, z - w * sin(phi + i)],
      B: Point = [x + w * cos(phi + i), y, z + w * sin(phi + i)];
    g.quad(a, b, B, A, paint(ink, 0.73 + random() * 0.44), paint(ink, 1.18));
    a = A;
    b = B;
  }
}

export function valve(seed: number, near: boolean, hook = 0.97) {
  const r = randomStream(seed);
  const shell = new Clay();
  const phase = r() * TAU,
    sweep = 39 + r() * 11,
    flutes = 7 + Math.floor(r() * 5),
    lean = 21 * (r() - 0.5);
  const profile = (u: number, t: number, b: number): Point => {
    const rib = (u + 0.036 * sin(t * 5 + phase) + 0.05 * t * t) * Math.PI * flutes;
    const reeding = 0.63 * cos(rib) + 0.28 * cos(2 * rib + 0.2) + 0.12 * sin(4 * rib + phase);
    const fringe = 2.6 * reeding + 3.8 * sin(u * 11 + phase) + 2 * cos(39 * u) + 0.53 * sin(73 * u);
    const v = t * (1 - 0.228 * u * u + 0.035 * sin(u * 4.1 + phase));
    const foot = (1 - t) ** 3;
    const width =
      (sweep * (0.92 * foot + Math.pow(t, 0.76)) + 4.1 * sin(phase + t * 10) * t) * (1 - 0.36 * t ** 6);
    const body = 1 + 3 * reeding * t + cos(23 * t + u * 6) * 0.41;
    const fold =
      b * (1.1 + foot * (16 + 5 * reeding) + (4 + 5 * Math.min(1, 8 * v)) * (1 - v * v)) * (1 - 0.58 * u * u);
    const bend = 1.86 * v;
    const reach =
      hook * (87 * Math.pow(v, 3.26) - 27 * sin(v * Math.PI)) +
      (15 * u * u * Math.min(1, 8 * v) + body + fold) * cos(bend * 0.86);
    const y =
      (-4 + 2 * sin(u * 21 + phase)) * foot +
      106 * sin(bend) -
      16 * Math.pow(v, 8) +
      fringe * t * t * t +
      sin(u * 3 + phase) * t * 4.6 -
      (body + fold) * sin(bend) * Math.pow(v, 1.8);
    return [width * u + lean * v * v + 3.3 * sin(t * 5.82 + phase) * t, y, reach];
  };
  // The convex back grows into the fluted inner face. The two return
  // edges and the broken lip have thickness even from directly beneath.
  const N = near ? 64 : 24,
    M = near ? 24 : 12;
  const layers: number[][][] = [];
  for (let j = 0; j < 2; j++) {
    const rows: number[][] = [];
    for (let h = 0; h <= M; h++) {
      const row: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = (2 * i) / N - 1,
          t = (h / M) ** 1.19;
        const v = profile(u, t, 2 * j - 1);
        const tone = 0.77 + 0.17 * sin(42 * u + phase) + 0.09 * cos(117 * u) + 0.26 * r();
        const edge = Math.pow(Math.abs(u), 3);
        const lip = t ** 8;
        const pink = paint(0x8a424b).lerp(paint(0xd39b87), 0.17 + 0.35 * edge);
        const ivory = paint(0x786358).lerp(paint(0xe2d5bd), 0.26 + 0.63 * t);
        const c = j ? pink.lerp(paint(0xf7e7cf), Math.min(0.98, lip + 0.68 * edge + 0.06 * t)) : ivory;
        c.multiplyScalar(
          (0.31 + 0.69 * Math.min(1, t * 2.1)) *
            tone *
            (1 - 0.31 * Math.max(0, cos(u * flutes * Math.PI + 0.5))),
        );
        row.push(shell.point(v, c, i / N, t));
        if (i && h) {
          const prev = rows[h - 1]!;
          if (j) shell.face(prev[i - 1]!, prev[i]!, row[i]!, row[i - 1]!);
          else shell.face(prev[i]!, prev[i - 1]!, row[i - 1]!, row[i]!);
        }
      }
      rows.push(row);
    }
    layers.push(rows);
  }
  for (let h = 1; h <= M; h++)
    for (const side of [0, N])
      shell.face(
        layers[0]![h - 1]![side]!,
        layers[0]![h]![side]!,
        layers[1]![h]![side]!,
        layers[1]![h - 1]![side]!,
      );
  const lip0 = layers[0]![M]!,
    lip1 = layers[1]![M]!;
  for (let i = 1; i <= N; i++) shell.face(lip0[i - 1]!, lip0[i]!, lip1[i]!, lip1[i - 1]!);
  // Successive rims peel off at different growth lines.
  for (let j = 0; j < (near ? 7 : 3); j++) {
    const t0 = 1 - j * 0.075,
      side = j % 3 === 0 ? 1 : -1;
    let a: Point | undefined, b: Point | undefined;
    for (let i = 0; i <= N; i++) {
      const u = (2 * i) / N - 1,
        t = t0 + 0.052 * sin(4 * u + phase + j) + 0.018 * cos(31 * u + j);
      const v = profile(u, t - 0.081, side * 0.93);
      const p = profile(u, t0 === 1 ? 1 : t, side * (1.24 + 0.13 * r()));
      p[1] += (side < 0 ? 1 : -1) * (1.3 + 3.5 * r());
      p[2] += (t0 === 1 ? 5 : 2) * r();
      if (a && b) shell.quad(a, b, p, v, 0x735448, paint(0xe4ceab, 0.75 + 0.41 * r()));
      a = v;
      b = p;
    }
  }
  for (let i = 0; i < (near ? 12 : 2); i++) {
    const u = (i % 3 ? 1 : -1) * (0.54 + r() * 0.4),
      t = 0.39 + 0.603 * r();
    const p = profile(u, t, i % 3 ? 1 : -1);
    for (let k = 0; k < (near ? 6 : 2); k++) {
      const f = 1.1 + r() * 2.1;
      ringlet(
        shell,
        r,
        [p[0] + (r() - 0.5) * 8, p[1] + (r() - 0.5) * 7, p[2] + (r() - 0.5) * 4],
        f,
        1.24 * f,
        k % 2 ? 0xc5b697 : 0xab9381,
        [u, -0.12 + r() * 0.91, i % 3 ? 0.72 : -0.72],
        near ? 7 : 4,
      );
    }
  }
  for (let i = 0; i < (near ? 74 : 18); i++) {
    const p = profile(2 * r() - 1, 1 - r() * 0.05, 0.9);
    const n = near ? 9 : 4;
    const l = (5 + 42 * Math.pow(r(), 2)) * (1 - (0.4 * Math.abs(p[0])) / sweep);
    wrack(shell, r, p, l, 0.33 + r() ** 3 * 1.12, i % 4 ? 0x6f5945 : 0xbaa481, n);
    if (near && i % 3 === 0) {
      const q = profile(Math.min(1, p[0] / sweep + 0.21), 0.989, 0.89);
      rope(shell, p, q, 0.37 * l, 0.13, 0xa68b70, 6);
    }
  }
  return shell.geometry();
}
