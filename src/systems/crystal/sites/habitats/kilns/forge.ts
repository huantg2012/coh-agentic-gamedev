import type { P, SiteTool, V } from '@/systems/crystal/sites/design';

/** Angles are degrees, measured from the charging gate (+V) towards the breach (+U). */
export const sin = (a: number) => Math.sin((a * Math.PI) / 180);
export const cos = (a: number) => Math.cos((a * Math.PI) / 180);
export const asin = (s: number) => (Math.asin(s) * 180) / Math.PI;
export const delta = (a: number) => (((a % 360) + 540) % 360) - 180;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function vary(i: number, j = 0) {
  const k = Math.sin(i * 47.712 + j * 171.443) * 36419.7;
  return k - Math.floor(k);
}
export function at(r: number, a: number, h: number): V {
  return [r * sin(a), r * cos(a), h];
}
export type Plane = (x: number, y: number, out: number) => V;
export function tangent(r: number, a: number, h: number): Plane {
  const s = sin(a),
    c = cos(a);
  return (x, y, d) => [(r + d) * s + x * c, (r + d) * c - x * s, h + y];
}
export function shift(p: Plane, x: number, y: number, z: number): Plane {
  return (u, v, h) => p(x + u, y + v, z + h);
}
export const scale: P = ['iron', 0x54443c],
  rust: P = ['iron', 0x864b37],
  steel: P = ['iron', 0x817069],
  black: P = ['iron', 0x302c2c];
export const brass: P = ['bronze', 0x9d5e37],
  glint: P = ['bronze', 0xb48566],
  mortar: P = ['stone', 0x513930];
export const fireclay: P = ['ceramic', 0xd4b392],
  cotton: P = ['cloth', 0xa13424],
  soot: P = ['coal', 0x392820];
export const lining: P = ['brick', 0x613125],
  slag: P = ['coal', 0x53332a],
  kilnStone: P = ['stone', 0x7c5a4c];
export const wire: P = ['rope', 0x926248];
const red = [0x8c4030, 0x9d4b35, 0x75362b, 0xa45944, 0x793f32, 0x60302a, 0x984d3c];
const bone = [0xdcaf8a, 0xc58b6d, 0xd0a588, 0xb08268];
const dark = [0x5e3025, 0x6c3a2c, 0x482923, 0x542e26, 0x75372c];
const fired = [0x713222, 0x91412b, 0x753220, 0x532a21, 0x642d1c];
export function brick(k: number, zone: 'outer' | 'lime' | 'smoked' | 'fire' = 'outer'): P {
  const tones = zone === 'outer' ? red : zone === 'lime' ? bone : zone === 'smoked' ? dark : fired;
  return ['brick', tones[Math.floor(vary(k, 21) * tones.length)]!];
}
export function joint(s: SiteTool, a: V[], b: V[], p: P, loop = true) {
  for (let i = 0; i < a.length - (loop ? 0 : 1); i++) {
    const j = (i + 1) % a.length;
    s.quad(a[i]!, a[j]!, b[j]!, b[i]!, p);
  }
}
export function end(s: SiteTool, ring: V[], p: P) {
  for (let i = 2; i < ring.length; i++) s.tri(ring[0]!, ring[i - 1]!, ring[i]!, p);
}
export function cast(s: SiteTool, rings: V[][], p: P, caps = true) {
  for (let i = 1; i < rings.length; i++) joint(s, rings[i - 1]!, rings[i]!, p);
  if (caps) {
    end(s, [...rings[0]!].reverse(), p);
    end(s, rings[rings.length - 1]!, p);
  }
}
export function sweep(
  s: SiteTool,
  steps: number,
  section: (t: number) => V[],
  p: P,
  caps = false,
  loop = true,
) {
  let previous = section(0);
  if (caps) end(s, [...previous].reverse(), p);
  for (let i = 1; i <= steps; i++) {
    const next = section(i / steps);
    joint(s, previous, next, p, loop);
    previous = next;
  }
  if (caps) end(s, previous, p);
}
export type Profile = readonly (readonly [number, number])[];
export function sample(points: Profile, h: number) {
  if (h <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i++) {
    const [y, a] = points[i - 1]!,
      [Y, b] = points[i]!;
    if (h <= Y) return mix(a, b, (h - y) / (Y - y));
  }
  return points[points.length - 1]![1];
}
export function lathe(s: SiteTool, p: Plane, section: Profile, mat: P, n = 24) {
  sweep(s, n, (t) => section.map(([r, d]) => p(r * sin(360 * t), r * cos(360 * t), d)), mat);
}
export function stud(s: SiteTool, p: Plane, x: number, y: number, h: number, r = 0.52, mat: P = steel) {
  const base: V[] = [],
    cap: V[] = [];
  for (let i = 0; i < 6; i++) {
    const u = r * sin(60 * i),
      v = r * cos(60 * i);
    base.push(p(x + u, y + v, h - 0.08));
    cap.push(p(x + u * 0.78, y + v * 0.78, h + r * 0.49));
  }
  cast(s, [base, cap], mat, false);
  end(s, cap, mat);
}
export function pad(s: SiteTool, p: Plane, w: number, h: number, z: number, d: number, mat: P, cut = 0.24) {
  const x = w * 0.5,
    y = h * 0.5,
    k = Math.min(x * 0.75, y * 0.75, cut),
    m = k * 0.44;
  const edge = (off: number, t: number) => [
    p(-x + k, -y + t, off),
    p(x - k, -y + t, off),
    p(x - t, -y + k, off),
    p(x - t, y - k, off),
    p(x - k, y - t, off),
    p(-x + k, y - t, off),
    p(-x + t, y - k, off),
    p(-x + t, -y + k, off),
  ];
  cast(s, [edge(z, 0), edge(z + d - Math.min(m, 0.49 * d), 0), edge(z + d, m)], mat);
}

/** Fired face and deep recessed joints. The setting bed, drawn separately,
 * is continuous behind the bevels. Distances across and up are normalised.
 * The occasional spalled corner is a cut in the brick, never a flat decal. */
export function facing(s: SiteTool, p: Plane, w: number, h: number, d: number, mat: P, k: number) {
  const x = Math.min(0.15, 0.078 / w),
    y = Math.min(0.15, 0.073 / h);
  const bx = Math.min(0.14, (0.095 + 0.11 * vary(k, 4)) / w),
    by = Math.min(0.14, (0.11 + 0.09 * vary(k, 7)) / h);
  const loss = vary(k, 8) > 0.78 ? Math.min(0.28, 0.7 / w) : 0;
  const cut = (a: number, b: number, t: number) => {
    const v = [p(a, b, t), p(1 - a, b, t), p(1 - a, 1 - b, t)];
    if (loss) v.push(p(a + loss, 1 - b, t), p(a, 1 - b - 0.21, t));
    else v.push(p(a, 1 - b, t));
    return v;
  };
  const root = cut(x, y, -0.15),
    rim = cut(x, y, d * 0.61),
    face = cut(x + bx, y + by, d);
  joint(s, root, rim, mat);
  joint(s, rim, face, mat);
  end(s, face, mat);
}
