import { drapeGeometry } from './terrain-drape';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import * as T from 'three';
import type { Vector2 } from '@/types/game-types';
import type { Hollow } from '@/generation/world-study/crystal-space';
import { Sculpture, patina, type P, type Section } from '../rift-sky/sculpture';

/** Colliding trees are authored in the terrain. These are the high trailing
 * limbs over the lane, all the way out to the far side of the canopy. A
 * rigid crystal takes over first the twigs and then the loaded branch. */
export function crystalCanopy(scene: T.Scene, origin: Vector2, holes: Hollow[], seed: number, stage: number, terrain?: RiftSurface) {
  const g = new Sculpture(seed ^ 0x31c5),
    foliage = new Sculpture(seed ^ 0x631a);
  const high = stage === 1;
  const bark = 0x403537,
    briar = 0x514336;
  const glass = high ? 0x8a73c1 : 0x37857f,
    light = high ? 0xcebcff : 0x87ebd4;
  const { surface } = patina(high ? 0xc6b6ff : 0x8ad8c8, high ? 0x3a385b : 0x224243, 0.00315);
  const beam = (a: P, b: P, r: number, j: number) => {
    const p = new T.Vector3(...a),
      u = new T.Vector3(...b).sub(p);
    const n = new T.Vector3(-u.z, 0.25 * u.x, u.x).normalize();
    const w = n.clone().cross(u).normalize();
    const ring: P[] = [],
      cap: P[] = [];
    for (let k = 0; k < 6; k++) {
      const angle = (k * Math.PI) / 3 + 0.3;
      const v = w
        .clone()
        .multiplyScalar(r * Math.sin(angle))
        .addScaledVector(n, r * 0.68 * Math.cos(angle));
      ring.push(p.clone().add(v).toArray());
      cap.push(
        p
          .clone()
          .addScaledVector(u, 0.64 + 0.09 * Math.sin(angle + j))
          .addScaledVector(v, 0.79)
          .toArray(),
      );
    }
    for (let k = 0; k < 6; k++) {
      const m = (k + 1) % 6;
      const c = k === 2 ? light : k % 2 ? glass : high ? 0x3c315d : 0x193739;
      g.quad(ring[k]!, ring[m]!, cap[m]!, cap[k]!, c, k === 2 ? 0.31 : 0.06);
      g.triangle(cap[k]!, cap[m]!, b, k % 3 === 0 ? light : c, 0.22);
      if (k === 0 || k === 3)
        g.sweep(
          [
            [...ring[k]!, 0.15],
            [...cap[k]!, 0.21],
            [...b, 0.01],
          ],
          light,
          4,
          0.94,
        );
    }
  };
  function bough(x: number, z: number, s: number, scale: number, hero: boolean) {
    const rise = hero ? (stage === 0 ? -12 : 0) : 24;
    const angle = stage === 0 ? 0 : stage * 0.25;
    const path: Section[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const w = scale * (12 * (1 - t) + 0.49);
      const arc = Math.sin(t * Math.PI);
      const y =
        rise +
        87 +
        Math.cos(t * 5.7) * 13 +
        arc * 13 +
        (hero && high ? T.MathUtils.smoothstep(t, 0.26, 0.87) * 69 : 0);
      const X = x + 42 * t + 14 * Math.sin(t * 4) + stage * 46 * t;
      const Z = z - s * (119 * t + stage * t * 43);
      path.push([X, y, Z, w, w * 0.87]);
      if (i % 2 === 0) continue;
      const ax = X - 5,
        az = Z + s * 4;
      const dz = -s * (17 + 18 * g.rand()),
        dx = -31 + 64 * g.rand();
      g.sweep(
        [
          [ax, y, az, w * 0.39],
          [ax + dx * 0.47, y - 3, az + dz * 0.47, w * 0.21],
          [ax + dx, y - 13, az + dz, 0],
        ],
        briar,
        6,
      );
      for (let k = 0; k < 9; k++) {
        const u = g.rand(),
          l = 7 + g.rand() * (stage === 0 ? 31 : 22);
        const p: P = [ax + dx * u, y - u * 8, az + dz * u];
        const end: P = [p[0] + l * angle + 4, p[1] - l, p[2] - s * l * 0.23];
        if (g.rand() < 0.036 + stage * 0.9 && (high || s === -1 || k % 3 === 0)) {
          beam(p, end, 1 + g.rand() * 3, k);
        } else {
          g.sweep(
            [
              [...p, 0.29],
              [p[0] + 2, p[1] - l * 0.41, p[2] + 1, 0.21],
              [...end, 0.02],
            ],
            briar,
            4,
          );
          for (let j = 0; j < 7; j++) {
            const h = (l * j) / 7,
              q = (j % 2 ? 1 : -1) * (1.5 + g.rand() * 3) * (stage === 0 ? 1.34 : 1);
            const A: P = [p[0] + h * 0.13, p[1] - h, p[2] - s * h * 0.16],
              B: P = [A[0] - 0.8, A[1] - 1, A[2] + q * 0.87],
              C: P = [A[0] + 0.7, A[1] - 5, A[2] + q];
            foliage.triangle(A, B, C, j % 3 ? 0x5d774b : 0x97ad73, stage === 0 ? 0.41 : 0.18);
            foliage.triangle(A, [A[0] + 0.41, A[1] - 1, A[2] + q * 0.6], C, 0x304639, 0.15);
          }
        }
      }
    }
    g.sweep(path, bark, 9, 0, 0.21);
    for (let k = 0; k < 4; k++) {
      const l: Section[] = path.map(([a, b, c, r], i) => [
        a - r * 0.76,
        b + r * 0.72 * Math.sin(k * 1.19 + i * 0.71),
        c,
        r * 0.19,
      ]);
      g.sweep(l, k % 2 ? 0x604740 : 0x33272b, 5);
    }
    if (stage > 0) {
      for (let i = 0; i < (high ? 10 : 4); i++) {
        const a = path[(i * 3 + 1) % 13]!;
        const dx = g.rand() * 47,
          dy = -12 + g.rand() * 56 + (hero && high ? 26 : 0),
          dz = -s * (34 + 54 * g.rand());
        const start: P = [a[0] - 5, a[1] + i * 0.13, a[2]];
        beam(start, [start[0] + dx, start[1] + dy, start[2] + dz], 4 + scale * g.rand() * 8, i);
      }
    }
  }
  for (const s of [-1, 1]) bough((stage === 0 ? 176 : 143) + s * 9, s * 168, s, 1, true);
  if (high) {
    for (const s of [-1, 1]) {
      beam([94, 92, s * 124], [272, 147, -s * 91], 10, s);
      beam([128, 46, s * 162], [203, 92, s * 83], 10, s);
      for (let i = 0; i < 58; i++) {
        const x = 95 + g.rand() * 236,
          y = 44 + g.rand() * 92,
          z = s * (73 + g.rand() * 136);
        beam([x, y, z], [x + 5, y + 5 + g.rand() * 19, z + 3], 0.43 + g.rand() * 1.24, i);
      }
    }
  }
  for (const h of holes) {
    const x = h.x - origin.x,
      z = h.z - origin.y;
    if (Math.hypot(x, z) < 335) continue;
    bough(x, z, z > 0 ? 1 : -1, 0.69, false);
  }
  const named = g.mesh(scene, surface, '林床 · 凝结树冠');
  const leaves = foliage.mesh(scene, surface, '林床 · 垂叶');
  drapeGeometry(named.geometry, terrain, origin.x, origin.y);
  drapeGeometry(leaves.geometry, terrain, origin.x, origin.y);
  named.position.set(origin.x, 0, origin.y);
  leaves.position.copy(named.position);
  return (t: number) => {
    leaves.position.z = origin.y + (0.47 - 0.453 * stage) * Math.sin(t * 1.74);
  };
}
