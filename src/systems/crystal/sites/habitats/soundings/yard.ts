import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import { blend, brass, copper, line, offset, tau, web } from '@/systems/crystal/sites/soundings/shipyard';

export const sea: P = ['wood', 0x426661];
export const green: P = ['wood', 0x4b615e];
export const spent: P = ['wood', 0x604233];
export const exposed: P = ['wood', 0xa57a53];
export const rust: P = ['iron', 0x72503a];
export const calcite: P = ['shell', 0xc7ae8b];
export const sounder: P = ['bronze', 0x5f9383];
export const skin: P = ['membrane', 0x924250];
export const brine: P = ['membrane', 0xb85563];
export const U: V = [1, 0, 0],
  VAxis: V = [0, 1, 0],
  H: V = [0, 0, 1];
export const clip = (q: number) => Math.max(0, Math.min(1, q));
export const mix = (a: number, b: number, f: number) => a * (1 - f) + b * f;
export const sine = (t: number) => Math.sin(Math.PI * t);
export const sub = (a: V, b: V) => offset(a, b, -1);
export const cross = ([x, y, z]: V, [i, j, k]: V): V => [y * k - z * j, z * i - x * k, x * j - y * i];
export const unit = (v: V): V => {
  const k = Math.hypot(...v) || 1;
  return [v[0] / k, v[1] / k, v[2] / k];
};
export const seq = (count: number, at: (t: number, i: number) => number) =>
  Array.from({ length: count + 1 }, (_, i) => at(i / count, i));
export const circle = (count: number, at: (a: number, i: number) => V) =>
  Array.from({ length: count }, (_, i) => at((i * tau) / count, i));

/** Cardinal spline through marked stations. Retain the extremities;
 * they coincide with the mortises on the adjoining frames. */
export function spline(nodes: V[], n: number): V[] {
  const out: V[] = [nodes[0]!];
  for (let i = 1; i < nodes.length; i++) {
    const b = nodes[i - 1]!,
      c = nodes[i]!,
      a = nodes[i - 2] ?? b,
      d = nodes[i + 1] ?? c;
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        t2 = t * t;
      const p = blend(b, c, t2 * (3 - 2 * t));
      out.push(offset(offset(p, sub(c, a), 0.5 * t * (1 - t) ** 2), sub(d, b), -0.5 * t2 * (1 - t)));
    }
  }
  return out;
}

export function pin(s: SiteTool, p: V, n: V, r = 0.64, mat: P = copper) {
  s.tube([offset(p, n, -r * 0.28), offset(p, n, r * 0.32), offset(p, n, r * 0.54)], [r, r, 0.71 * r], mat, 6);
}

export function cap(s: SiteTool, loop: V[], mat: P, flip = false) {
  for (let i = 2; i < loop.length; i++)
    s.tri(loop[0]!, loop[flip ? i : i - 1]!, loop[flip ? i - 1 : i]!, mat);
}

export function loft(s: SiteTool, loops: V[][], mat: P, ends = true) {
  for (let i = 1; i < loops.length; i++) web(s, loops[i - 1]!, loops[i]!, mat);
  if (ends) {
    cap(s, loops[0]!, mat, true);
    cap(s, loops[loops.length - 1]!, mat);
  }
}

/** Broad flats, narrow arrises. Dimensions follow the frame of the
 * support rather than the orientation of a world-aligned box. */
export function profile(p: V, n: V, k: V, w: number, h: number, edge: number): V[] {
  const a = w * 0.5,
    b = h * 0.5,
    r = Math.min(edge, a * 0.75, b * 0.75);
  return [
    [-a + r, -b],
    [a - r, -b],
    [a, -b + r],
    [a, b - r],
    [a - r, b],
    [-a + r, b],
    [-a, b - r],
    [-a, -b + r],
  ].map(([x, y]) => offset(offset(p, n, x!), k, y!));
}

export function mould(s: SiteTool, rail: V[], out: V, depth: number, breadth: number, p: P, edge = 0.24) {
  const sections = rail.map((pt, i) => {
    const d = unit(sub(rail[i + 1] ?? pt, rail[i - 1] ?? pt));
    const k = unit(cross(d, out));
    return profile(pt, unit(cross(k, d)), k, depth, breadth, edge);
  });
  loft(s, sections, p);
}

/** Perpendicular thickness stays constant when a clinker bends around
 * the stem. Positive d runs outward on all four ship faces. */
export interface Skin {
  at: (x: number, h: number, d?: number) => V;
  normal: V;
  axis: V;
}
export function exterior(side: number, end = false): Skin {
  const normal: V = end ? [side, 0, 0] : [0, side, 0];
  const axis: V = end ? VAxis : U;
  const at = (x: number, h: number, d = 0): V => {
    const q = clip(h / 58);
    const lift = 3.15 * Math.sin(q * 1.82);
    const bend = end
      ? side > 0
        ? 4.14 * (Math.abs(x) / 72) ** 1.72
        : 1.94 * (Math.abs(x) / 72) ** 1.62
      : 1.24 * (Math.abs(x + 26) / 141) ** 1.8;
    const radius = (end ? (side > 0 ? 113.54 : 112.78) : 63.82) + lift - bend + d;
    return end ? [side * radius, x, h] : [x, side * radius, h];
  };
  return { at, normal, axis };
}

export function strap(
  s: SiteTool,
  k: Skin,
  points: [number, number][],
  d: number,
  breadth: number,
  depth: number,
  mat: P,
  stud = 0,
) {
  const rail = points.map(([x, y]) => k.at(x, y, d));
  mould(s, rail, k.normal, depth, breadth, mat, 0.19);
  if (stud) for (const p of rail) pin(s, offset(p, k.normal, 0.48 * depth), k.normal, stud, brass);
}

/** Profiled planks have a tarred tongue at each seam. Both the inside
 * and outside are visible in cutaway, so each plank is a closed loft. */
export function board(
  s: SiteTool,
  k: Skin,
  xs: number[],
  floor: (x: number) => number,
  ceiling: (x: number) => number,
  mat: P,
  outer = 0,
  inner = -4.36,
  arris = 0.27,
) {
  const slices = xs.map((x) => {
    const a = floor(x),
      b = ceiling(x);
    const r = Math.min(arris, (b - a) * 0.4);
    const at = (z: number, d: number) => k.at(x, z, d);
    // Only the exposed pair of arrises is bevelled. The bedded flats
    // overlap inside the sealed core and cannot be seen from either side.
    return outer < 0
      ? [at(a, inner + r), at(a, outer), at(b, outer), at(b, inner + r), at(b - r, inner), at(a + r, inner)]
      : [
          at(a, inner),
          at(a, outer - r),
          at(a + r, outer),
          at(b - r, outer + 0.11),
          at(b, outer - r),
          at(b, inner),
        ];
  });
  loft(s, slices, mat);
}

export function streak(
  s: SiteTool,
  k: Skin,
  origin: [number, number],
  span: number,
  rise: number,
  d: number,
  w: number,
  p: P,
) {
  const [x, z] = origin;
  const cols = line(4, (t) => k.at(x + t * span, z + t * rise + 0.17 * Math.sin(t * 8), d));
  s.tube(cols, [0.04, w * 0.78, w, w * 0.66, 0.025], p, 4);
}

export function truss(s: SiteTool, spine: V[], radii: number[], mat: P, edge: P, view: V, count = 11) {
  const rings: V[][] = [];
  const lips: V[][] = [[], [], []];
  for (const [i, p] of spine.entries()) {
    const r = radii[i]!;
    const d = unit(sub(spine[i + 1] ?? p, spine[i - 1] ?? p));
    const x = unit(cross(d, view));
    const y = unit(cross(x, d));
    const at = (a: number, z: number): V =>
      offset(offset(p, x, r * z * Math.cos(a)), y, r * z * 0.87 * Math.sin(a));
    const section = circle(count, (a, j) =>
      at(a, 1 + 0.056 * Math.cos(j * 3.2 + i * 0.27) + 0.025 * Math.sin(j + i)),
    );
    rings.push(section);
    for (const [j, lip] of lips.entries())
      lip.push(at(0.85 + j * 0.73 + 0.069 * Math.cos(i * 0.77 + j), 0.975));
  }
  loft(s, rings, mat);
  for (const [j, lip] of lips.entries())
    s.tube(
      lip,
      radii.map((r, i) => r * (0.086 + 0.027 * Math.cos(i * 0.85 + j))),
      j === 1 ? edge : exposed,
      5,
    );
}
