import type { SiteTool, P, V } from '../design';

export const heart: P = ['bark', 0x462f26],
  split: P = ['bark', 0x36231e],
  wet: P = ['bark', 0x614637],
  vein: P = ['bark', 0x826250];
export const bone: P = ['shell', 0xbeaf84],
  sap: P = ['jade', 0x548775],
  midnight: P = ['jade', 0x132f32];
export const moss: P = ['moss', 0x657039],
  rootFelt: P = ['moss', 0x413e1e];
export const bark = [heart, wet, split, vein] as const;

export const add = (a: V, b: V, t = 1): V => [a[0] + t * b[0], a[1] + t * b[1], a[2] + t * b[2]];
export const diff = (a: V, b: V) => add(a, b, -1);
export const mix = (a: V, b: V, t: number) => add(a, diff(b, a), t);
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - b[1] * a[2],
  a[2] * b[0] - b[2] * a[0],
  a[0] * b[1] - b[0] * a[1],
];
export const dir = (a: V): V => {
  const d = Math.hypot(...a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};
export const tau = 2 * Math.PI;
export const noise = (i: number) => {
  const n = Math.sin(i * 8.92 + 3.4) * 3191.41;
  return n - Math.floor(n);
};

/** Interpolate the knots of the wood spine. The outer strands turn around
 * a transported normal, so they continue round the elbow at the eaves. */
export function spline(path: V[], steps: number) {
  const at = (i: number) => path[Math.max(0, Math.min(path.length - 1, i))]!;
  const out: V[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        a = at(i - 1),
        b = at(i),
        c = at(i + 1),
        d = at(i + 2);
      const q = mix(b, c, t * t * (3 - 2 * t));
      out.push(add(add(q, diff(c, a), 0.5 * t * (1 - t) ** 2), diff(b, d), 0.5 * t * t * (1 - t)));
    }
  }
  out.push(at(path.length - 1));
  return out;
}

export function vine(
  s: SiteTool,
  path: V[],
  start: number,
  end: number,
  twist: number,
  seed: number,
  strands = 3,
  paint: P = heart,
  steps = 3,
) {
  const knots = spline(path, steps),
    len = knots.length - 1;
  const radii = knots.map(
    (_, i) => (start + ((end - start) * i) / len) * (0.98 + 0.055 * Math.sin(i * 1.64 + seed)),
  );
  s.tube(knots, radii, paint, start > 1 ? 9 : 6);
  const roots = Array.from({ length: strands }, () => [] as V[]);
  let front: V = [0, 1, 0];
  for (let i = 0; i <= len; i++) {
    const tangent = dir(diff(knots[Math.min(len, i + 1)]!, knots[Math.max(0, i - 1)]!));
    let across = cross(tangent, front);
    if (Math.hypot(...across) < 0.1) across = cross(tangent, [0, 0, 1]);
    across = dir(across);
    front = dir(cross(across, tangent));
    for (let j = 0; j < strands; j++) {
      const angle = seed + tau * (j / strands + (twist * i) / len) + 0.17 * Math.sin(j + i * 0.92);
      const radius = radii[i]! * (0.83 + 0.065 * Math.sin(i * 1.08 + seed + j * 6.4));
      roots[j]!.push(add(add(knots[i]!, front, radius * Math.cos(angle)), across, radius * Math.sin(angle)));
    }
  }
  for (let i = 0; i < roots.length; i++) {
    const k = i % 2 ? 0.27 : 0.39;
    s.tube(
      roots[i]!,
      radii.map((v, j) => v * k * (0.87 + 0.22 * Math.sin(i + j * 0.8))),
      bark[(i + 1) % 4]!,
      5,
    );
  }
}

/** Moss roses alternate with small laminated shelf fungi. The underside
 * spreads from one peg. Chipped lips catch the grazing light in silhouette. */
export function rosette(s: SiteTool, at: V, r: number, seed: number, side = 1, hang = 0) {
  const [x, y, z] = at;
  const count = 4 + Math.floor(noise(seed) * 3);
  s.oval(at, [r * 0.93, r * 0.53, r * 0.54], rootFelt, 7, 4);
  for (let i = 0; i < count; i++) {
    const f = noise(seed + i * 2.43),
      a = i * 2.4;
    const centre: V = [
      x + r * Math.cos(a) * 0.73,
      y + side * r * (0.07 + 0.22 * f),
      z + r * Math.sin(a) * 0.41,
    ];
    const size = r * (0.26 + 0.35 * f),
      pale = i === 0 || noise(i + seed * 4.31) > 0.73;
    const rim: P = pale ? ['shell', 0xbcb083] : ['moss', 0x8b9048];
    const paint: P = pale ? ['moss', 0x9c8951] : moss;
    let prev: V | undefined, front: V | undefined;
    for (let j = 0; j <= 6; j++) {
      const b = (Math.PI * j) / 6;
      const l = size * (0.92 + 0.13 * noise(seed * 3.35 + i * 31 + j));
      const p: V = [
        centre[0] + l * Math.cos(b),
        centre[1] + side * l * Math.sin(b),
        centre[2] + size * (0.24 * Math.sin(b) + 0.27 * Math.cos(a + b) + 0.11 * Math.sin(j * 4)),
      ];
      const q: V = [p[0], p[1], p[2] - size * 0.15];
      if (prev && front) {
        s.tri(centre, prev, p, paint);
        s.quad(prev, front, q, p, rim);
        s.tri(centre, front, q, rootFelt);
      }
      prev = p;
      front = q;
    }
    if (hang && i % 2 === 0) {
      const bend = r * (f - 0.5),
        drop = hang * (0.46 + 0.54 * noise(seed + 3 * i));
      const strand: V[] = [
        centre,
        add(centre, [bend, side * 0.25 * r, -drop * 0.27]),
        add(centre, [0, side * 0.4 * r, -drop * 0.55]),
        add(centre, [bend * 0.4, side * 0.37 * r, -drop]),
      ];
      s.tube(strand, [0.19 * r, 0.14 * r, 0.083 * r, 0.01], i % 4 ? bone : moss, 4);
    }
  }
}

/** A splinter has a dark root, a fractured shoulder and a narrow bright
 * seam along one side. Different crystals grow along the local fibres. */
const mineral: P[] = [
  ['jade', 0x225046],
  ['jade', 0x112e31],
  ['jade', 0x305b54],
  ['jade', 0x184a40],
  ['jade', 0x285048],
  ['jade', 0x133632],
];
export function blade(
  s: SiteTool,
  a: V,
  b: V,
  width: number,
  depth: number,
  seed: number,
  normal: V = [0, 1, 0],
) {
  const k = dir(diff(b, a)),
    x = dir(cross(k, normal)),
    y = dir(cross(x, k));
  const centre = add(mix(a, b, 0.52 + noise(seed) * 0.14), x, 0.18 * width);
  const shoulder: V[] = [],
    heel: V[] = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const u = (tau * i) / n + seed * 0.65,
      v = u + 0.29;
    const ca = width * Math.cos(u),
      cb = depth * Math.sin(u);
    shoulder.push(add(add(add(centre, x, ca), y, cb), k, (noise(i + seed * 7) - 0.5) * width * 1.31));
    heel.push(add(add(a, x, width * 0.81 * Math.cos(v)), y, depth * 0.83 * Math.sin(v)));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      p = shoulder[i]!,
      q = shoulder[j]!,
      r = heel[i]!,
      t = heel[j]!;
    s.quad(r, t, q, p, mineral[(i + 3) % 6]!);
    s.tri(a, t, r, midnight);
    const f = mix(p, q, 0.084);
    s.tri(p, f, b, i % 3 === 1 ? ['glass', 0x87bdaa] : sap);
    s.tri(f, q, b, mineral[i]!);
    if (i % 2 === 1) {
      const mid = 0.38 + 0.21 * noise(seed * i);
      s.tri(mix(f, b, mid), add(mix(f, q, 0.14), y, 0.023), mix(q, b, mid + 0.12), mineral[(i + 4) % 6]!);
    }
  }
}
