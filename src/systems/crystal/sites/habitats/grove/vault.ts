import { rootCanal } from '@/generation/world-study/rift-habitats';
import type { SiteTool, V, P } from '@/systems/crystal/sites/design';
import {
  vine,
  rosette,
  noise,
  add,
  heart,
  wet,
  bone,
  vein,
  split,
  rootFelt,
} from '@/systems/crystal/sites/grove/fibres';
import { flake } from './channel';

const ash: P = ['bark', 0xa89979],
  sapwood: P = ['bark', 0x877a5e],
  drift: P = ['bark', 0x655443];
const shale: P[] = [
  ['slate', 0x454b50],
  ['slate', 0x303640],
  ['slate', 0x393d41],
  ['slate', 0x575d60],
  ['slate', 0x4c5359],
];
const pi = Math.PI;

/** The keystone rises towards the middle of the bend. At the open end
 * the live rib curls onto a low bank instead of finding a second wall. */
function shell(t: number, a: number, extra = 0): V {
  const u = -112 + 80 * t;
  const wobble = 1.5 * Math.sin(4.8 * a + 7 * t) + 0.81 * Math.sin(15 * t - 7 * a);
  const r = 43 + extra + 0.48 * wobble;
  const h = 26 + (42 + extra + wobble + 4.8 * Math.sin(pi * t)) * Math.sin(a);
  return [u, rootCanal(u) + r * Math.cos(a), h];
}

function rib(s: SiteTool, i: number) {
  const t = (i + 0.36) / 10.7,
    k = 27.1 + 3.5 * i;
  const root: V[] = [];
  const heavy = i === 0 || i === 10 || i === 4,
    thick = heavy ? 5.46 : 3.75 + noise(k) * 0.78;
  const a = shell(t, 0);
  // Knees swell into either shoulder. The toes turn downstream along
  // the embankment, leaving the inside of the conduit completely clear.
  root.push(add(a, [-1, 4, -15]), add(a, [0, 1, -7]));
  for (let j = 0; j <= 12; j++) {
    const w = (pi * j) / 12;
    const p = shell(t, w, heavy ? 0.45 : -0.44);
    p[0] += Math.sin(w) * ((noise(k) - 0.5) * 8 + 1.91 * Math.sin(4 * w + 3 * t));
    root.push(p);
  }
  const b = shell(t, pi);
  root.push(add(b, [0, -2, -9]));
  vine(s, root, thick, thick * 0.91, 0.37 + Math.sin(k) * 0.37, k, heavy ? 5 : 2, i % 2 ? drift : heart, 2);
  for (let j = 0; j < (heavy ? 6 : 2); j++) {
    const c = k + 7 * j;
    const from = 1 + Math.floor(noise(1.1 * c) * 3);
    const line = root.slice(from, root.length - Math.floor(noise(c) * 3)).map(([x, y, z], l): V => {
      const a = ((l + from - 2) * pi) / 12;
      const r = thick * (0.91 + 0.13 * Math.sin(c + l));
      return [
        x + r * 0.64 * (noise(c) - 0.5) + Math.sin(l * 0.61 + c) * 0.76,
        y - r * Math.cos(a),
        z - r * Math.sin(a),
      ];
    });
    s.tube(
      line,
      line.map((_, l) => (0.36 + 0.42 * noise(c + 8)) * (0.63 + 0.48 * noise(l + c))),
      j % 3 ? wet : ash,
      5,
    );
  }
  for (let j = 0; j < (heavy ? 7 : 2); j++) {
    const seed = k + 4.75 * j;
    const a = pi * (0.26 + 0.49 * noise(seed * 7));
    const base = shell(t, a, -thick * 0.75);
    const len = Math.min(base[2] - 42, 3.8 + noise(seed + 8) * 11);
    if (i % 2 === 0 && j % 2 === 1) rosette(s, base, 1.48 + noise(seed + 1) * 1.42, seed, 1, len);
    else {
      const p = add(base, [0.35, 0.48, -len * 0.57]);
      s.tube(
        [base, add(base, [-0.42, -0.23, -len * 0.29]), p, add(base, [0.56, 0.1, -len])],
        [0.78, 0.38, 0.22, 0.022],
        j % 2 ? bone : vein,
        5,
      );
    }
  }
}

/** The fallen rock layers peel away from the back of the arch. They
 * are laid in staggered, tapering courses over the cambium. */
function scales(s: SiteTool) {
  const cols = 8,
    rows = 13;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = 80.97 + i * 4.91 + j * 17.43;
      const t = (i - (j % 2) * 0.37) / cols,
        angle = (0.106 + (0.787 * j) / rows) * pi;
      const p = (d: number, c: number, z: number) => {
        const u = Math.max(0, Math.min(1, t + d / cols));
        const out = shell(u, angle + (pi * 0.787 * c) / rows, z + noise(k) * 1.61);
        out[0] += 1.32 * Math.sin(angle * 3 + u * 7 + noise(k));
        return out;
      };
      const torn = 1.25 + noise(k + 17) * 0.41;
      flake(
        s,
        p(-0.06, 1.19, 5.1),
        p(torn, 1.03, 8.9),
        p(torn - 0.33, -0.15, 7.4),
        p(-0.2, -0.12, 4.84),
        k,
        shale[Math.floor(5 * noise(k))]!,
        1.93,
      );
      if (j === 5 && i % 2 === 1) {
        const root = p(0.52, 0.1, 6);
        const b = add(root, [18 + noise(k) * 10, -4, 5 + noise(k + 4) * 6]);
        flake(s, root, b, add(b, [-9, 6, -3]), add(root, [1, 8, -1]), k + 6, shale[2]!, 1.18);
      }
      if (noise(k) > 0.84) {
        const root = p(0.44, 0.17, 6.94);
        s.oval(root, [3.6, 2.47, 1.68], rootFelt, 7, 4);
        rosette(s, add(root, [0, 0.74, 1.36]), 1.74, k);
      }
    }
  }
}

export function vault(s: SiteTool) {
  const n = 18,
    rows = 23;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < rows; j++) {
      const t = i / n,
        a = (j * pi) / rows,
        b = ((j + 1) * pi) / rows;
      const seed = i + 72.4 * j;
      // One continuous skin inside, one bedding plane under the scales.
      for (const r of [-1.9, 4.5]) {
        const x = shell(t, a, r),
          y = shell(t + 1 / n, a, r),
          z = shell(t + 1 / n, b, r),
          w = shell(t, b, r);
        if (r < 0) s.quad(x, y, z, w, noise(seed) < 0.6 ? split : heart);
        else s.quad(x, w, z, y, noise(seed) > 0.85 ? vein : drift);
      }
    }
  }
  for (let i = 0; i <= 10; i++) rib(s, i);
  // Twisted growth continuous along the axis of the tunnel. The largest
  // twists gather at the lip above the low stonework.
  for (let i = 0; i < 25; i++) {
    const heavy = i < 4 || i > 20;
    const a = (pi * (i + 0.27)) / 25,
      points: V[] = [];
    for (let j = 0; j <= 11; j++)
      points.push(shell(j / 11, a + Math.sin((4 * j) / 11 + i) * 0.06, heavy ? 4.9 : -2.1));
    const strand = i % 4 === 1 ? ash : i % 4 === 2 ? sapwood : i % 4 === 3 ? drift : wet;
    if (heavy) vine(s, points, 3.8, 1.63, 0.53, 8.12 * i, 2, strand, 1);
    else
      s.tube(
        points,
        points.map((_, i) => 0.66 + 0.8 * noise(i + a)),
        strand,
        6,
      );
  }
  scales(s);
  for (const sign of [-1, 1]) {
    const arc: V[] = [];
    for (let j = 0; j <= 12; j++) {
      const a = (pi * j) / 12;
      arc.push(add(shell(sign === 1 ? 0.993 : 0.01, a, 0), [Math.sin(a) * sign, 0, 0]));
    }
    vine(s, arc, 2.73, 3.27, -0.23, 48.7, 4, ash, 2);
    const pale = arc.map((v, i) => add(v, [2.51 * sign, Math.sin(2.1 * i), Math.cos(i)]));
    s.tube(pale, 0.56, bone, 5);
  }
}
