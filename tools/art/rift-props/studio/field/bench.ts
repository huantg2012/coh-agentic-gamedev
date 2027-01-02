import type { SiteTool as Tool, V, P } from '@/systems/crystal/sites/design';
export type { Tool, V, P };
export const { sin, cos, PI } = Math;
export const tau = 2 * PI;
export const bronze: P = ['bronze', 0xc29156],
  oxide: P = ['bronze', 0x467875],
  iron: P = ['iron', 0x564941],
  pale: P = ['ceramic', 0xe0c898];
export const pt = (a: number, r: number, h: number, u = 0, v = 0): V => [u + cos(a) * r, v + sin(a) * r, h];
export const seq = (n: number, f: (t: number, i: number) => V) =>
  Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
export const arc = (start: number, end: number, r: number, h: number, n = 12, u = 0, v = 0) =>
  seq(n, (t) => pt(start + (end - start) * t, r, h, u, v));
export const shift = ([x, y, h]: V, z: number): V => [x, y, h + z];
export const both = [-1, 1] as const;
/** Winding travels up a closed sweep, counterclockwise viewed from the tip. */
export function join(s: Tool, a: V[], b: V[], mat: P | ((i: number) => P), closed = true) {
  for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
    const j = (i + 1) % a.length;
    s.quad(a[i]!, a[j]!, b[j]!, b[i]!, typeof mat === 'function' ? mat(i) : mat);
  }
}
export function cap(s: Tool, ring: V[], p: P, flip = false) {
  const r = flip ? [...ring].reverse() : ring;
  for (let i = 2; i < r.length; i++) s.tri(r[0]!, r[i - 1]!, r[i]!, p);
}
export function band(s: Tool, rings: V[][], p: P, edge?: P) {
  cap(s, rings[0]!, p, true);
  for (let j = 1; j < rings.length; j++)
    join(s, rings[j - 1]!, rings[j]!, edge && j === rings.length - 1 ? edge : p);
  cap(s, rings[rings.length - 1]!, p);
}
/** A dressed radial block, six-to-eight corners with a battered upper rim. */
export function tile(
  s: Tool,
  a: number,
  b: number,
  r: number,
  R: number,
  z: number,
  h: number,
  p: P,
  c = 0.07,
  u = 0,
  v = 0,
  n = 2,
) {
  const step = (e: number, y: number) => [
    ...arc(a + e / R, b - e / R, R - e, y, n, u, v),
    ...arc(b - e / r, a + e / r, r + e, y, n, u, v),
  ];
  band(s, [step(0, z), step(0, h - c), step(c, h)], p);
}
export function bolt(s: Tool, v: V, r = 0.23, p: P = bronze) {
  s.tube([shift(v, -r * 0.6), shift(v, r * 0.45), shift(v, r * 0.61)], [r, r, r * 0.7], p, 6);
}
export function debris(s: Tool, p: V, r: number, seed: number, m: P) {
  const ring = seq(5, (_, j) =>
    pt(
      (j * tau) / 6 + seed,
      r * (0.87 + 0.26 * sin(j * 3.3 + seed)),
      p[2] + r * 0.08 * sin(j * 2 + seed),
      p[0],
      p[1],
    ),
  );
  const edge = ring.map(
    ([x, y, z], i): V => [
      0.75 * x + 0.25 * p[0],
      0.74 * y + 0.26 * p[1],
      z + r * (0.22 + 0.13 * sin(i + seed)),
    ],
  );
  band(s, [ring.map((v) => shift(v, -r * 0.24)), ring, edge], m);
}
