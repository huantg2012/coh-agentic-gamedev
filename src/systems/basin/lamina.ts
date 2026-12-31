import { rockVerticalScale } from '@/generation/world-study/rift-surface';
import type { MasterWorld } from '@/generation/world-study/r100-master-world';
import { Clay, paint, type Point, mix, sin, cos } from '../cinder/craft';
import { randomStream } from '../crystal/forest';
import { ringlet } from './calcium';
import { limpet, cup } from './beach';

// Some of the native membrane meshes have a raised free edge. Find that
// silhouette on the source triangles, not on a fitted ellipse. Cover it in
// oyster laminae below the sight line without changing the collision mesh.
export function lamina(mesh: MasterWorld['meshes'][number]) {
  const { positions: p, indices: ii, spec: m } = mesh;
  const index = new Map<string, number>(),
    seam = new Map<number, [number, number]>();
  const points: Point[] = [],
    ids: number[] = [];
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]!,
      z = p[i + 1]!,
      y = p[i + 2]! * rockVerticalScale;
    const key = x + ',' + z;
    if (!index.has(key)) {
      index.set(key, points.length);
      points.push([x, Math.max(0, y), z]);
    } else {
      const v = points[index.get(key)!]!;
      v[1] = Math.max(v[1], y);
    }
    ids.push(index.get(key)!);
  }
  for (let i = 0; i < ii.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const u = ids[ii[i + k]!]!,
        v = ids[ii[i + ((k + 1) % 3)]!]!;
      const key = Math.max(u, v) * points.length + Math.min(u, v);
      if (seam.has(key)) seam.delete(key);
      else seam.set(key, [u, v]);
    }
  const g = new Clay(),
    rand = randomStream(m.seed ^ 0x5321);
  const edge = (p: Point, t: number): Point => {
    const dx = p[0] - m.x,
      dz = p[2] - m.y;
    const len = Math.max(1, Math.hypot(dx, dz)),
      angle = Math.atan2(dz, dx);
    const f = 1 - t;
    const k = t * (1 - t);
    const s = 6.7 + 2.92 * cos(angle * 11) + 1.71 * sin(43 * angle);
    const d = s * f + Math.max(0, 8 - 2 * p[1]) * k;
    return [p[0] + (dx * d) / len, p[1] * t - f * 0.76, p[2] + (dz * d) / len];
  };
  const palette = [
    0x513134, 0x825145, 0x663b3c, 0xb7795f, 0xd4b490, 0x963f4a, 0x51343d, 0xc9a793, 0xfbdaa4, 0xb1876e,
    0x743e3f,
  ];
  for (const [a, b] of seam.values()) {
    const l = points[a]!,
      r = points[b]!;
    const n = Math.max(2, Math.ceil(Math.hypot(l[0] - r[0], l[2] - r[2]) / 2));
    let prev: number[] = [];
    for (let k = 0; k <= n; k++) {
      const v = mix(l, r, k / n);
      const row = palette.map((tone, j) => {
        const t = j / 10,
          c = edge(v, t);
        const phase = v[0] * 0.47 + v[2] * 0.26;
        const amount = Math.sin(t * Math.PI);
        c[1] += amount * (0.43 * sin(phase) + 0.52 * cos(phase * 0.26 + j * 0.44) + 0.24 * sin(phase * 4));
        const force = amount * (0.66 * cos(phase * 1.46) + (j === 4 || j === 8 ? 1.8 : 0.1));
        c[0] += (force * (c[0] - m.x)) / m.length;
        c[2] += (force * (c[2] - m.y)) / m.width;
        return g.point(c, paint(tone, 0.68 + 0.26 * cos(phase) + rand() * 0.36), phase * 0.012, t);
      });
      if (k) for (let j = 1; j < row.length; j++) g.face(prev[j - 1]!, row[j - 1]!, row[j]!, prev[j]!);
      prev = row;
    }
    if (rand() < 0.62) {
      const v = mix(l, r, 0.33);
      const q = edge(v, 0.49);
      const yaw = Math.atan2(v[0] - m.x, v[2] - m.y);
      const radius = 0.66 + rand() ** 1.4 * 2;
      q[1] -= 0.29;
      cup(g, q, radius * 1.36, radius * 3.26, radius * 0.88, yaw, rand() * 4, 14);
      const u = edge(v, 0.21);
      limpet(g, u, 1.4, 1.36, yaw, 13);
    }
  }
  // Shelf oysters follow the actual sutures where the native sheet
  // turns over. Keep the walkable edge and the player's horizon clear.
  const stripe = Math.sin(m.rotation),
    tilt = Math.cos(m.rotation);
  const summit = points.reduce((p, q) => (p[1] > q[1] ? p : q));
  if (summit[1] > 38) {
    const [X, H, Z] = summit;
    for (let i = 0; i < 23; i++) {
      const a = i * 2.399,
        r = 11 + rand() * 15;
      const l = 2 + rand() * 3;
      const h = Math.max(32.93, H - 8) + 0.41 * i;
      cup(
        g,
        [X - l * Math.sin(a), h, Z - l * Math.cos(a)],
        r * 0.68,
        r * 1.4,
        5.4 + rand() * 12,
        a,
        rand() * 4,
        18,
        true,
      );
      if (i % 2 === 1) {
        const v: Point = [X + Math.sin(a) * r * 0.48, h + 3.6, Z + Math.cos(a) * r * 0.48];
        ringlet(g, rand, v, 2.56, 3.7, 0xd1b18c, [0.37 * Math.sin(a), 1, 0.37 * Math.cos(a)], 8);
      }
    }
  }
  for (const p of points) {
    if (p[1] < 2.09 || p[1] > 22 || rand() > 0.28) continue;
    const dx = p[0] - m.x,
      dz = p[2] - m.y;
    const far = Math.hypot(dx / (m.length * 0.29), dz / (m.width * 0.27));
    const a = Math.atan2(dx, dz) + rand() * 0.79 - 0.34;
    const lift = Math.min(1.46 + rand() ** 2 * 4.62, (26 - p[1]) * 0.55);
    const f = far > 0.79 ? 1.37 : 0.86;
    cup(g, [p[0], p[1] - 0.71, p[2]], lift * 1.61 * f, lift * 1.94 * f, lift, a, rand() * 4.7, 13, true);
  }
  for (const p of points) {
    if (p[1] < 0.71 || rand() > 0.28) continue;
    const v = (p[2] - m.y) * tilt - (p[0] - m.x) * stripe;
    const t = (p[2] - m.y) * stripe + (p[0] - m.x) * tilt;
    const f = cos(0.1 * t + 0.03 * v + sin(0.16 * v));
    if (f < -0.34) continue;
    const r = 0.64 + rand() * 1.56;
    const q: Point = [p[0], p[1] - 0.79, p[2]];
    const side = v > 0 ? 1 : -1;
    if (f > 0.38) {
      const h = Math.min(r * (1.4 + rand()), Math.max(0.16, 27 - p[1]));
      cup(
        g,
        q,
        r * 2.23,
        r * (2.1 + rand() * 1.81),
        h,
        (side > 0 ? 0 : Math.PI) - m.rotation + rand() * 0.82,
        rand() * 6,
        15,
      );
    }
    if (rand() < 0.42) ringlet(g, rand, q, r, 1.43 * r, 0xd1af95, [0, 1, side * 0.31], 7);
  }
  return g.geometry();
}
