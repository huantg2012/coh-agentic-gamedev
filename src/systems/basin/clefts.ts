import * as T from 'three';
import type { Hollow } from '@/generation/world-study/crystal-space';
import { randomStream } from '../crystal/forest';
import { Clay, type Point, paint, mix, sin, cos } from '../cinder/craft';
import { ringlet, wrack, rope } from './calcium';
import { berth } from './nacre';
import { lattice } from './silk';
import { sounding } from './sound';

type Edge = Hollow['edges'][number];
// Region tracing emits edges in flood order. Lay the stepped seawall
// before smoothing either rim, including any disconnected inner loops.
function trace(edges: Edge[]) {
  const pool = new Set(edges),
    paths: Edge[][] = [];
  for (const edge of pool) {
    const path: Edge[] = [];
    let e: Edge | undefined = edge;
    while (e && pool.has(e)) {
      path.push(e);
      pool.delete(e);
      const end: Edge = e;
      e = edges.find((a) => pool.has(a) && a[0] === end[2] && a[1] === end[3]);
    }
    paths.push(path);
  }
  return paths;
}

function cleft(h: Hollow, seed: number, nearest: boolean, bank: number) {
  const rand = randomStream(seed),
    phase = h.phase;
  const water = new Clay(),
    lip = new Clay(),
    lace = new Clay(),
    drop = new Clay();
  for (const path of trace(h.edges)) {
    const n = path.length;
    const at = (i: number) => path[((i % n) + n) % n]!;
    const total = n * Math.hypot(path[0]![2] - path[0]![0], path[0]![3] - path[0]![1]);
    const extent = (axis: 0 | 1) =>
      Math.max(...path.map((q) => q[axis])) - Math.min(...path.map((q) => q[axis]));
    const w = extent(0),
      d = extent(1);
    const coords = (i: number) => {
      let x = 0,
        z = 0;
      for (let j = -4; j <= 4; j++) {
        const p = at(i + j);
        x += ((5 - Math.abs(j)) * p[0]) / 25;
        z += ((5 - Math.abs(j)) * p[1]) / 25;
      }
      return [x, z] as const;
    };
    const rise = nearest ? (bank > 0 ? 27 : 13) : 34 + rand() ** 0.61 * 67;
    const peak = nearest ? bank * 0.92 : phase + Math.PI * 0.71;
    const arches = nearest ? 2 : phase > 3.91 ? 3 : phase < 1.84 ? 1 : 2;
    const sections = path.map(([x, z], i) => {
      const [X, Z] = coords(i),
        a = Math.atan2((Z - h.z) / d, (X - h.x) / w);
      const r = Math.max(0.01, Math.hypot(X - h.x, Z - h.z));
      const nx = (X - h.x) / r,
        nz = (Z - h.z) / r;
      const rib = sin(a * 37 + phase) + 0.67 * cos(a * 23);
      const mouth = Math.max(
        0,
        1.06 -
          1.66 *
            Math.pow(
              Math.abs(sin(a * arches + (nearest ? 0.18 * bank : 0.73 * phase) + 0.11 * sin(5 * a + phase))),
              4,
            ),
      );
      const slope = Math.min(1, Math.sqrt(mouth));
      const roof =
        4 +
        slope *
          (27 + 3 * sin(i * 0.42 + phase) + rib * 0.53 + (nearest ? 4 : 19) * (0.5 + 0.5 * sin(a + phase)));
      const foot = 1.98 + (0.51 + 0.37 * sin(9 * a + phase)) * (3 + 12 * (1 - slope));
      const shell = 0.94 - 0.13 * slope + 0.09 * sin(17 * a + phase) + 0.16 * rand();
      const spike = rise * Math.pow(0.51 + 0.49 * cos(a - peak), 5);
      const atHeight = (y: number, out: number, smooth = 1): Point => {
        const strength = Math.min(1, Math.abs(y - 30.5) / 17);
        const f = Math.max(0, (strength - 0.1) / 0.9) ** 0.59;
        const blend = smooth * f;
        return [x + (X - x) * blend + nx * out * f, y, z + (Z - z) * blend + nz * out * f];
      };
      const local = (s: number, y: number, b: number) => {
        const q = atHeight(y, s, b);
        q[0] += nx * 0.19;
        q[2] += nz * 0.19;
        return q;
      };
      const wrap = (out: number, extra: number, s = 1): Point => local(out * shell, roof + extra, s);
      const back = 39 + spike + 5 * cos(a * 3 + phase) + rib;
      const inner = (f: number, y: number, lean: number): Point => [
        h.x + (X - h.x) * f + lean * cos(peak),
        y,
        h.z + (Z - h.z) * f + lean * sin(peak),
      ];
      const top = Math.max(back, roof + 9);
      const uSmooth = (y: number) => Math.max(0, Math.min(1, (y - 34) * 0.091));
      const sk = roof + 1.8 + 1.6 * rib;
      const points: Point[] = [
        wrap(-3.1, -0.8, 0),
        wrap(0.35, 0.1, 0.04),
        wrap(2.48, 0.4, 0.36),
        wrap(5.31, 1.62 + rib * 0.44, 0.86),
        wrap(9.3, 1.97 + rib * 1.13),
        wrap(5.8, 2.6 + rib * 0.81),
        wrap(11.1, 4.63 + rib * 1.22),
        wrap(9, 5.6 + rib),
      ];
      // The backs of the arches run up in asymmetric growth plates.
      // No single height describes the crest or the opening below it.
      for (let k = 1; k <= 9; k++) {
        const t = k / 9;
        const y = sk + 4 + (top - sk - 4) * Math.sin(t * 1.49);
        const open = uSmooth(y);
        points.push(local(shell * (10 - 27 * t * open + rib * 1.06 + (k % 3 === 1 ? 4.8 : 0)), y, open));
      }
      points.push(
        inner(0.49, top - 0.5, spike * 0.17),
        inner(0.38, top - 2, spike * 0.21),
        inner(0.17, 46 + spike * 0.42, 0),
        [h.x, 43, h.z],
      );
      const toe = (y: number, b: number, s: number) => atHeight(y, b * shell, s);
      const apron: Point[] = [
        toe(-0.64, -0.8, 0),
        toe(-1.23, 18, 1),
        toe(0.11, 14, 1),
        toe(0.77, 12 + rib * 2, 1),
        toe(1.33, 10 + rib * 0.5, 1),
        toe(1.23, 7, 0.88),
        toe(foot * 0.58, 5, 0.64),
        toe(foot * 0.85, 4, 0.57),
        toe(foot, 2.64, 0.21),
        toe(foot * 0.88, 1, 0.05),
        toe(foot * 0.67, -0.4, 0),
      ];
      const layers = [-1, 0, 4, 13, 22, 29, 32, Math.max(32.1, roof + 0.66)];
      const skin = layers.map((y) =>
        atHeight(y, y > 0 && y < 29 ? -5.3 * sin((Math.PI * y) / 29) : 0, y > 0 && y < 29 ? 0.86 : 0),
      );
      return { nx, nz, roof, points, apron, skin, slope };
    });
    const section = (i: number) => sections[(n + (i % n)) % n]!;
    const upper = [
      0x281824, 0x572339, 0x91414d, 0xc98273, 0xe2b093, 0x8f5748, 0xdbbe9f, 0xb89886, 0xe7d6c4, 0xb7a698,
      0xd0bca8, 0xa9856c, 0xab8e7d, 0xbb9c80, 0xdad1bf, 0x98715b, 0xb28a7c, 0xb8a192, 0x886e62, 0x896a64,
      0x552832,
    ];
    const lower = [
      0x1f1421, 0x331821, 0x5f3035, 0x96444b, 0x86615f, 0x704049, 0xbc8772, 0xe3b5a0, 0xe1b597, 0x8c4c43,
      0x462334,
    ];
    for (const band of ['points', 'apron'] as const) {
      let prev: number[] = [];
      const palette = band === 'points' ? upper : lower;
      const res = nearest ? 4 : 2;
      for (let i = 0; i <= n * res; i++) {
        const u = i / res,
          l = Math.floor(u),
          t = u - l;
        const before = section(l - 1),
          s = section(l),
          after = section(l + 1),
          end = section(l + 2),
          a = s[band];
        const rib = 0.73 * sin(u * 6.1 + phase) + 0.42 * cos(3.18 * u) + 0.41 * cos(17.11 * u);
        const row = a.map((p, k) => {
          const q = mix(p, after[band][k]!, t);
          const w = before[band][k]!,
            r = end[band][k]!,
            v = after[band][k]!;
          const pry = (band === 'points' ? k > 1 && k < 17 : k > 1 && k < 10) ? 1 : 0;
          if (pry)
            for (const j of [0, 1, 2] as const) {
              const L = p[j],
                R = v[j];
              q[j] += t * (1 - t) * (0.5 * (2 * L - R - w[j]) * (1 - t) + 0.5 * (2 * R - L - r[j]) * t);
            }
          const light = k === 6 || k === 4 || k === 12 ? 1.55 : 1.02;
          const length = band === 'points' ? 1.06 : 0.25;
          q[1] += (0.36 + rib + 0.74 * (rand() - 0.5)) * length * pry;
          q[0] += s.nx * rib * pry * 0.63;
          q[2] += s.nz * rib * pry * 0.63;
          return lip.point(q, paint(palette[k]!, light * (0.84 + 0.29 * rib + 0.21 * rand())), u / n, k / 17);
        });
        if (i) for (let j = 1; j < a.length; j++) lip.face(prev[j - 1]!, row[j - 1]!, row[j]!, prev[j]!);
        prev = row;
      }
    }
    let prev: number[] = [];
    for (let i = 0; i <= n; i++) {
      const s = section(i);
      const row = s.skin.map((p) => water.point(p, 0xffffff, (total * i) / n, p[1] / Math.max(s.roof, 11)));
      if (i) for (let j = 1; j < row.length; j++) water.face(prev[j - 1]!, row[j - 1]!, row[j]!, prev[j]!);
      prev = row;
    }
    for (let i = 0; i < n; i++) {
      const u = section(i);
      const { nx, nz, points, apron } = u;
      const underwater = u.skin[3]!;
      if (u.slope < 0.48 || rand() < 0.21) {
        for (let k = 0; k < 7; k++) {
          const ring = k % 3 ? points : apron,
            index = k % 3 ? 5 + k : 3 + (k % 5);
          const next = k % 3 ? section(i + 1).points : section(i + 1).apron;
          const f = rand(),
            g = rand();
          const root = mix(mix(ring[index]!, next[index]!, f), mix(ring[index + 1]!, next[index + 1]!, f), g);
          const d = 0.56 + rand() ** 1.2 * 1.75;
          ringlet(
            lip,
            rand,
            [root[0] - 0.33 * nx, root[1] - 0.28, root[2] - 0.33 * nz],
            d,
            d * 1.35,
            0xcdbaa2,
            [nx, 0.74, nz],
            6,
          );
        }
      }
      if (u.slope < 0.59) continue;
      for (let k = 0; k < (i % 4 === 1 ? 6 : 2); k++) {
        const v = rand();
        const a = mix(points[3]!, section(i + 1).points[3]!, v);
        const l = 1.6 + rand() ** 2 * 18;
        a[1] += 0.34;
        wrack(drop, rand, a, l, 0.16 + rand() * 0.51, k % 2 ? 0x79624b : 0xc39f84, 8);
        if (k % 3 === 2) {
          const p = mix(underwater, section(i + 1).skin[3]!, v);
          p[1] = 2.73;
          rope(drop, a, p, 1.1, 0.1, 0x2b2123, 4);
        }
      }
      if (i % 3 === 1)
        rope(drop, points[3]!, section(i + 3).points[3]!, rand() * 6 + 0.16, 0.14, 0x7e6551, 6);
      if ((i % 4 === 2 || (u.slope > 0.92 && i % 4 === 1)) && section(i + 5).slope > 0.05) {
        const a = points[6]!,
          b = section(i + 4).points[5]!,
          c = section(i + 5).apron[7]!;
        lattice(lace, rand, a, b, c, 3.2);
        rope(drop, a, c, 6.1, 0.18, 0xaa5c5b, 8);
      }
    }
  }
  return { water: water.geometry(), lip: lip.geometry(), lace: lace.geometry(), drop: drop.geometry() };
}

export function fissures(
  scene: T.Scene,
  time: T.Uniform<number>,
  holes: Hollow[],
  seed: number,
  spawn: { x: number; y: number },
  shell: T.Material,
  dark: T.Material,
  strands: T.Material,
) {
  const liquid = sounding(time);
  const pieces: T.Object3D[] = [];
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i]!;
    const g = cleft(
      h,
      seed ^ Math.imul(7513, i + 1),
      Math.hypot(h.x - spawn.x, h.z - spawn.y) < 248,
      h.z > spawn.y ? 1 : -1,
    );
    const root = new T.Group();
    root.name = 'basin/cleft';
    root.matrixAutoUpdate = false;
    scene.add(root);
    berth(root, g.water, liquid, 'pool', [0, 0, 0], 1, 0, false);
    berth(root, g.lip, shell, 'lip');
    berth(root, g.lace, strands, 'web', [0, 0, 0], 1, 0, false);
    berth(root, g.drop, dark, 'wrack', [0, 0, 0], 1, 0, false);
    pieces.push(root);
  }
  return pieces;
}
