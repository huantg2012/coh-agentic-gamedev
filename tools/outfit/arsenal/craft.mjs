/** Small tailoring tools used only by the workshop. Dimensions in metres. */
import { Color } from 'three';
import { cos, sin, pi, tau, lerp, rand, arc } from '../sculpt.mjs';
export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(n, a));
export const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
export const bell = (x) => Math.exp(-x * x);
export const mix = (p, q, t) => p.map((x, i) => lerp(x, q[i], t));
export const add = (p, ...v) => p.map((x, i) => x + (v[i] || 0));
export const mul = (p, s) => p.map((x) => x * s);
export const mm = (p) => mul(p, 0.001);
export const grain = (x, y, z) =>
  0.5 + 0.2 * sin(18 * x + 62 * y - 23 * z) + 0.19 * cos(107 * x + 92 * y + 61 * z) + 0.09 * sin(376 * x - 223 * y + 465 * z);
// Stains follow the object instead of material seams. Very small worn marks catch light at transitions.
export function dye(base, worn, wear = 0.38) {
  const a = new Color(base),
    b = new Color(worn),
    s = new Color();
  return (x, y, z) => {
    const fog = grain(x, y, z),
      grit = rand(Math.floor(x * 617) + 739 * Math.floor(y * 529) + 31 * Math.floor(z * 853));
    const v = clamp((fog + 0.43 * grit - 0.68) * 1.8);
    return s
      .copy(a)
      .multiplyScalar(0.68 + 0.51 * fog + 0.35 * grit)
      .lerp(b, v * v * wear)
      .getHex();
  };
}
// Rounded profiles with arbitrary nonuniform keys, monotone within each segment.
export function profile(rows, t) {
  let j = 0;
  while (j < rows.length - 2 && rows[j + 1][0] < t) j++;
  const a = rows[j],
    b = rows[j + 1],
    a0 = rows[j - 1] ?? a,
    b1 = rows[j + 2] ?? b;
  const d = b[0] - a[0],
    u = clamp((t - a[0]) / d);
  return a.slice(1).map((v, k) => {
    const i = k + 1,
      p = b[i] - v;
    const grad = (g) => (p * g > 0 ? Math.sign(g) * Math.min(Math.abs(g), Math.abs(p) * 1.9) : 0);
    return (
      v +
      (3 - 2 * u) * u * u * p +
      u * (1 - u) * ((1 - u) * grad((d * (b[i] - a0[i])) / (b[0] - a0[0])) - u * grad((d * (b1[i] - a[i])) / (b1[0] - a[0])))
    );
  });
}
export const brass = 0xba813e,
  honey = 0xf5bf6e,
  gold = 0xdb9f50,
  gun = 0x3f4241,
  iron = 0x655c51,
  ironEdge = 0xb2a896;
export const leather = 0x532719,
  tar = 0x1f1815,
  brown = 0x814423,
  black = 0x130f0c,
  soot = 0x26201c;
export const flax = 0xb29a70,
  salt = 0xe0c69a,
  thread = 0xc69a5b,
  wax = 0x613218,
  pearl = 0xffe9bb;
export const oxide = 0x39776a,
  teal = 0x0c3637,
  amber = 0xd18932,
  red = 0x882b17,
  ink = 0x15212b;
export const verdigris = dye(0x906433, 0x42a38a, 0.48),
  steel = dye(0x49413b, 0xb9926a, 0.52);
export const wornHide = dye(0x63341e, 0xaf6f3b, 0.37),
  oldCord = dye(0x957045, 0xc7af7a, 0.46);
// A tapered cord following a prescribed curve.
export function strand(o, curve, width, c, m = 'linen', n = 24, l = 6) {
  return o.line(arc(n, curve), width, c, m, n, l);
}
export function edge(o, fn, w = 0.0018, c = leather, m = 'hide', n = 40) {
  strand(o, fn, w, c, m, n);
}
export function stitch(o, fn, count, c = flax, w = 0.00065) {
  o.seam(fn, count, w, c);
}
export function rivet(o, p, r = 0.005, c = brass, a = [0, 0, 0]) {
  o.scope(p, a, 1, () => {
    o.disc([0, 0, 0], r * 1.29, 0.002, tar, 'hide', [pi / 2, 0, 0], 10);
    o.disc([0, 0, 0.001], r, 0.0028, c, 'gild', [pi / 2, 0, 0], 12, r * 0.9);
    o.oval([0, 0, 0.0021], [r * 0.86, r * 0.86, r * 0.46], c, 'metal', [0, 0, 0], 8);
  });
}
export function cord(o, path, w, c = thread, turns = 15) {
  // Two laid strands travel along the local normal.
  for (const offset of [0, pi])
    strand(
      o,
      (t) => {
        const [x, y, z] = path(t),
          a = offset + turns * t * tau;
        return [x + w * 0.43 * sin(a), y + w * 0.38 * cos(a), z];
      },
      w * 0.64,
      c,
      'linen',
      Math.ceil(turns * 4),
      5,
    );
}
