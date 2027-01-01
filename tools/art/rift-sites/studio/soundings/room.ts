import type { P, Room, SiteTool, V } from '../design';
import {
  barnacle,
  bone,
  brass,
  clinker,
  copper,
  ferrule,
  heartwood,
  iron,
  limpet,
  line,
  oak,
  offset,
  oyster,
  patina,
  pitch,
  rib,
  rivet,
  salts,
  strap,
  tar,
  tide,
  wale,
  web,
} from './shipyard';
import { roof } from './roof';
import { crust, tooth } from './calcification';

const strakes: P[] = [clinker, ['wood', 0x414642], wale, ['wood', 0x494f49], clinker, ['wood', 0x46504c]];

/** Weatherboards are thicker along their lower edges. Each scarf is
 * offset from the one below and follows the warp of the continuous joint. */
function hull(s: SiteTool, l: number, v: number, side: number, height: number, rows: number) {
  const count = Math.max(2, Math.ceil(l / 22));
  const seam = (u: number, i: number) =>
    (i * height) / rows +
    (i === 0 || i === rows ? 0 : 0.18 * Math.sin(u * 0.128 + i * 0.97) + 0.074 * Math.cos(u * 0.76 + i));
  for (let i = 0; i < rows; i++) {
    const joint = (j: number) =>
      -l + (2 * l * (j === 0 || j === count ? j : j + 0.26 * Math.sin(4.1 * i + 2.91 * j))) / count;
    for (let j = 0; j < count; j++) {
      const lo = joint(j),
        hi = joint(j + 1);
      const section = (x: number): V[] => {
        const u = lo + (hi - lo) * x;
        const a = seam(u, i),
          b = seam(u, i + 1);
        const protrude = 0.078 * Math.sin(u * 0.63 + i) + 0.12 * Math.cos(u * 0.17 + i);
        const point = (y: number, h: number): V => [u, v + side * (y + protrude), h];
        return [
          point(-0.59, a),
          point(0.26, a + 0.13),
          point(0.38, a + 0.37),
          point(0.03, b - 0.23),
          point(-0.23, b - 0.11),
          point(-0.53, b),
        ];
      };
      const p = strakes[(i + 2 * j) % strakes.length]!;
      const n = Math.ceil((hi - lo) / 6.7);
      let prev = section(0);
      for (let k = 1; k <= n; k++) {
        const next = section(k / n);
        for (let t = 1; t < prev.length; t++)
          s.quad(
            prev[t - 1]!,
            prev[t]!,
            next[t]!,
            next[t - 1]!,
            t === 1 || t === 5 ? pitch : t === 2 ? oak : p,
          );
        if (k === 1 || k === n) {
          const end = k === 1 ? prev : next;
          s.quad(end[0]!, end[1]!, end[4]!, end[5]!, tar);
          s.quad(end[1]!, end[2]!, end[3]!, end[4]!, tar);
        }
        prev = next;
      }
      if (j > 0) {
        const h = seam(lo, i);
        s.beam(
          [lo - 0.21, v + 0.33 * side, h + 0.19],
          [lo + 0.17, v + 0.04 * side, h + height / rows - 0.26],
          0.25,
          0.29,
          pitch,
        );
      }
    }
  }
}

function strapKnee(s: SiteTool, u: number, v: number, side: number, inside: boolean) {
  const finish = inside ? 22 : 32;
  const mid = inside ? 28.6 : 24;
  // Chisel points at either end, with the cover plate folded over the
  // crown of the knee. The bolt heads stand proud of a bronze washer.
  const face = (z: number) => side * (0.43 + 0.56 * (1 - Math.abs((z - mid) / (finish * 0.5))));
  const post = line(8, (t) => [
    u + 0.22 * Math.sin(t * 4.82),
    v - side * 0.83 + 0.48 * side * Math.sin(t * Math.PI),
    0.14 + 49.72 * t,
  ]);
  s.tube(post, [2.02, 1.96, 1.89, 1.86, 2.06, 2.17, 2.24, 2.28, 2.35], oak, 9);
  const section = (z: number, w: number): V[] => [
    [u - w, v + face(z) + 0.86 * side, z],
    [u - 0.79 * w, v + face(z) + 1.37 * side, z],
    [u + 0.79 * w, v + face(z) + 1.37 * side, z],
    [u + w, v + face(z) + 0.86 * side, z],
    [u + w, v + face(z) + 0.48 * side, z],
    [u - w, v + face(z) + 0.48 * side, z],
  ];
  const lo = mid - finish / 2,
    hi = mid + finish / 2;
  const shapes = [
    section(lo, 0.18),
    section(lo + 2.41, 1.83),
    section(mid, 1.93),
    section(hi - 2.41, 1.83),
    section(hi, 0.18),
  ];
  for (let i = 1; i < shapes.length; i++) web(s, shapes[i - 1]!, shapes[i]!, strap);
  const n = inside ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const z = lo + 4 + ((finish - 8) * i) / (n - 1);
    const nut: V = [u, v + face(z) + 1.39 * side, z];
    rivet(s, nut, 1.06, iron);
    rivet(s, offset(nut, [0, 0.41 * side, 0]), 0.72, copper);
  }
}

/** The post seen from either open end. The strakes turn back around
 * the post and fit between a pair of moulded, slightly sprung knees. */
function portalPost(s: SiteTool, l: number, d: number, side: number, front: number) {
  const v = front * (d - 8);
  s.box([side * (l - 3.1), v, 25], [2.41, 10.88, 50], tar, 0.24);
  for (let j = 0; j < 3; j++) {
    s.box([side * (l - 2.12), v + (j - 1) * 3.37, 25], [1.02, 3.34, 50], j === 1 ? clinker : oak, 0.14);
  }
  for (const edge of [-1, 1]) {
    const path = line(8, (t) => [
      side * (l - 1.79 - 0.17 * Math.sin(7 * t)),
      v + edge * (5.08 - 0.62 * Math.sin(t * Math.PI) + 0.23 * Math.cos(t * 8.31)),
      0.23 + 49.51 * t,
    ]);
    rib(
      s,
      path,
      path.map((_, i) => 1.14 + 0.14 * Math.cos(i * 1.43) + 0.11 * Math.cos(i * 0.51)),
      [side, 0, 0],
    );
  }
  // A scarf plate spans the four through-bolts and tapers into the
  // timber. Its lower end is folded under the first head.
  const plate = (z: number, half: number): V[] => [
    [side * (l - 1.84), v - half, z],
    [side * (l - 1.22), v - half, z],
    [side * (l - 0.97), v - 0.78 * half, z],
    [side * (l - 0.97), v + 0.78 * half, z],
    [side * (l - 1.22), v + half, z],
    [side * (l - 1.84), v + half, z],
  ];
  const sections = [
    plate(4.78, 0.24),
    plate(7.51, 2.04),
    plate(8.61, 2.26),
    plate(23.41, 1.77),
    plate(37.35, 2.17),
    plate(39.25, 1.94),
    plate(42.47, 0.21),
  ];
  for (let k = 1; k < sections.length; k++) web(s, sections[k - 1]!, sections[k]!, strap);
  const capital: V = [side * (l - 1.79), v + 0.44 * front, 46.88];
  crust(s, capital, [0, 4.72, 0.34 * front], [0, 0, 2.14], [side * 1.34, 0, 0]);
  barnacle(s, offset(capital, [0.76 * side, 1.69 * front, 0.74]), 0.93, [side, front, 0.61]);
  for (const h of [9.2, 18.43, 27.46, 36.67]) {
    s.oval([side * (l - 1.46), v, h], [0.61, 0.93, 0.93], strap, 7, 4);
    s.oval([side * (l - 0.86), v, h], [0.36, 0.61, 0.61], copper, 7, 3);
  }
  for (const j of [0, 1, 3, 4]) {
    const t = 0.58 * Math.sin(3.2 * l + j * 4.6);
    const p: V = [side * (l - 1.82), v - 4.37 + j * 2.17, 1.29 + 0.4 * t];
    limpet(s, p, 1.54 + t, [side, 0.21 * front, 1.4]);
    barnacle(s, offset(p, [0, 0.23, 1.71 + 0.8 * t]), 0.78, [side, front, 0.39]);
  }
  for (const h of [13.12, 32.78, 44.03]) {
    const p: V = [side * (l - 1.03), v - 4.31 * front, h];
    barnacle(s, p, 1.02, [side, 0.61 * front, 0.98]);
    barnacle(s, offset(p, [0, 0.87 * front, 0.86]), 0.66, [side, 0.31 * front, 0.7]);
  }
}

function rear(s: SiteTool, { length, depth, height }: Room) {
  const l = length / 2,
    d = depth / 2;
  s.box([0, -d + 8, height / 2], [length - 4.48, 7.84, height], pitch, 0.14);
  hull(s, l - 2.09, -d + 3.62, -1, height, 10);
  hull(s, l - 2.09, -d + 12.42, 1, height, 10);
  for (const side of [-1, 1]) {
    const inside = side > 0;
    const v = -d + (inside ? 12.61 : 3.36);
    for (const u of inside ? [-0.52 * l, 0, 0.52 * l] : [-l + 6.46, -l * 0.318, l * 0.318, l - 6.46]) {
      strapKnee(s, u, v, side, inside);
    }
    const tideMark = (t: number): V => [
      t * (l - 1.41),
      v + 0.21 * side,
      30.37 + 0.47 * Math.sin(11.32 * t + side),
    ];
    for (let j = 0; j < 7; j++) {
      salts(s, tideMark(-1 + (j * 2) / 7), tideMark(-1 + ((j + 1) * 2) / 7), inside ? 1.37 : 1.72, side);
      const p = tideMark(-0.92 + j * 0.29);
      barnacle(s, offset(p, [0, 0.36 * side, 0.32]), 0.76, [0.41, side, 0.35]);
    }
  }
  for (const end of [-1, 1]) {
    const x = end * (l - 2.49);
    const edge: V[] = [
      [x, -d + 2.48, 0],
      [x, -d + 2.48, 3.29],
      [x - 0.41 * end, -d + 2.91, 14.61],
      [x, -d + 3.09, 29.16],
      [x + 0.21 * end, -d + 2.61, 42.18],
      [x, -d + 2.71, 49.59],
    ];
    rib(s, edge, [2.08, 1.96, 1.56, 1.42, 1.63, 2.01], [0, -1, 0]);
    portalPost(s, l, d, end, -1);
  }
  // On the port side a long, broken shelf throws salt icicles. The
  // opposite patch sits higher, built up from overlapping oyster cups.
  const wet = -d + 2.67;
  for (const [i, q] of [-0.721, -0.61, -0.529, -0.456].entries()) {
    const p: V = [q * l, wet, 30.14 + 0.58 * Math.sin(4.78 * i)];
    crust(s, p, [l * (0.102 - 0.009 * i), 0, 0.48 * Math.sin(i)], [0.24, 0, 1.37 + 0.27 * i], [0, -1.57, 0]);
    barnacle(s, offset(p, [0.38, -0.93, 0.82]), 1.16, [0.19, -1, 0.84]);
    barnacle(s, offset(p, [-1.07, -1.06, 0.12]), 0.84, [-0.33, -1, 0.54]);
    tooth(s, offset(p, [0.78, -0.71, -0.69]), 0.63, [2.74, 5.36, 3.17, 1.52][i]!, 0.48 * Math.sin(2 * i));
  }
  const ledge: V = [0.49 * l, wet, 30.42];
  crust(s, ledge, [7.11, 0, 0.82], [0, 0, 1.87], [0, -1.27, 0]);
  oyster(s, offset(ledge, [-3.49, -0.51, -0.66]), 5.21, 2.87, -0.61, Math.PI, 0.51);
  oyster(s, offset(ledge, [0.92, -0.41, 0.54]), 6.06, 2.23, -0.89, Math.PI, 0.48);
  oyster(s, offset(ledge, [4.36, -0.19, -0.71]), 4.86, 2.49, -0.68, Math.PI, 0.61);
  for (let i = 0; i < 8; i++) {
    const p = offset(ledge, [i * 1.84 - 4.36, -0.57, 0.91 * Math.sin(i * 1.8) - 1.03]);
    barnacle(s, p, 0.85 + 0.36 * Math.cos(i * 3.41), [0.41, -1, 0.57]);
  }
  for (const q of [-0.81, -0.69, -0.33, -0.08, 0.29, 0.41, 0.85]) {
    const p: V = [q * l, -d + 3.11, 1.63];
    const size = 1.53 + 0.41 * Math.cos(48 * q);
    limpet(s, p, size, [0.21, -1, 0.93]);
    barnacle(s, offset(p, [size, -0.18, -0.44]), 0.89, [-0.4, -1, 0.81]);
    barnacle(s, offset(p, [-size, -0.08, 0.47]), 0.79, [0.2, -1, 0.51]);
  }
  oyster(s, [-0.59 * l, -d + 3.39, 1.72], 6.73, 3.01, 0.89, Math.PI, 0.68);
  oyster(s, [0.71 * l, -d + 3.11, 1.83], 4.38, 2.56, -0.71, Math.PI, 0.69);
}

function light(s: SiteTool, u: number, d: number) {
  // A dark, convex cabin light set well back from the turned metal lip.
  // Its inner collar is visible even with the roof cut away.
  const h = 31;
  s.tube(
    [
      [u, d - 4.51, h],
      [u, d - 2.45, h],
    ],
    7.67,
    strap,
    32,
  );
  ferrule(s, [u, d - 2.53, h], 7.46, 5.66, 1.31, 1, 8);
  s.ring([u, d - 1.39, h], 'v', 7.21, 0.21, brass, 32, 6);
  s.ring([u, d - 1.49, h], 'v', 5.22, 0.28, patina, 28, 6);
  s.oval([u, d - 2.36, h], [5.44, 1.59, 5.44], ['glass', 0x23524d], 24, 9);
  s.tube(
    [
      [u, d - 11.45, h],
      [u, d - 13.71, h],
    ],
    6.86,
    iron,
    24,
  );
  ferrule(s, [u, d - 13.68, h], 6.59, 4.87, 1.02, -1, 6);
  s.oval([u, d - 13.73, h], [4.89, 1.14, 4.89], tide, 20, 9);
}

function oysterBed(s: SiteTool, u: number, d: number) {
  s.tube(
    [
      [u - 8.26, d - 3.54, 2.69],
      [u - 7.38, d - 3.71, 7.2],
      [u - 7.16, d - 3.83, 12.39],
      [u - 4.28, d - 3.74, 16.47],
      [u - 2.74, d - 3.42, 20.76],
      [u - 3.54, d - 3.63, 24.81],
      [u + 0.73, d - 3.48, 29.01],
    ],
    [1.41, 1.02, 1.47, 0.97, 0.81, 1.08, 0.46],
    bone,
    9,
  );
  const cluster: [number, number, number, number, number][] = [
    [-8.94, 4.63, 9.13, 4.01, 1.07],
    [-4.91, 4.18, 9.58, 3.39, 1.25],
    [-7.43, 11.52, 7.03, 3.16, 0.89],
    [-5.06, 15.28, 8.41, 3.39, 0.93],
    [-2.27, 19.61, 7.55, 3.86, 1.11],
    [-4.26, 24.03, 8.05, 3.41, 0.87],
    [0.21, 28.19, 6.43, 2.75, 0.94],
  ];
  for (const [x, z, r, w, a] of cluster) {
    oyster(s, [u + x, d - 3.18, z], r, w, a, 0.09, 0.48);
    barnacle(s, [u + x + 0.16, d - 3.23, z + 0.34], 0.92, [0.14, 1, 0.64]);
    barnacle(s, [u + x + 1.47, d - 3.12, z + 0.81], 0.64, [0.61, 1, 0.56]);
  }
}

function jamb(s: SiteTool, { length, depth, height }: Room, side: number) {
  const l = length / 2,
    d = depth / 2,
    u = side * (l - 12);
  s.box([u - side * 0.99, d - 8, height / 2], [21.63, 8.29, height], tar, 0.25);
  // The upright timber behind the broken rail is built of split planks.
  for (let i = 0; i < 7; i++) {
    const x = u - 0.39 * side - 9.42 + 3.14 * i;
    const peak = side < 0 ? 42.86 + i * 0.97 : 47.29 + 0.71 * Math.sin(i * 1.61);
    const v = d - 3.97 + 0.11 * Math.sin(2 * i);
    s.box([x, v, peak / 2], [3.12, 1.03, peak], i % 3 === 0 ? oak : clinker, 0.13);
    s.box([x, d - 12.44, 25], [3.12, 1.02, 50], i % 2 ? tar : oak, 0.13);
    const broken: V[] = [
      [x - 1.62, v + 0.51, peak - 0.42],
      [x - 0.32, v + 0.49, peak + 0.52],
      [x + 0.03, v + 0.32, peak - 0.47],
      [x + 0.61, v + 0.52, peak + 0.39],
      [x + 1.58, v + 0.51, peak + 0.12],
    ];
    const aft = broken.map((p) => offset(p, [0, -1.68, 0.28]));
    web(s, broken, aft, heartwood, false);
    const toe = broken.map(([a, b]): V => [a, b - 0.06, peak - 1.02]);
    web(s, broken, toe, oak, false);
  }
  for (const sign of [-1, 1]) {
    const x = u + sign * 9.88;
    const path: V[] = [
      [x, d - 2.76, 0],
      [x, d - 2.76, 3.51],
      [x - 0.52 * sign, d - 3.14, 13.58],
      [x - 0.23 * sign, d - 3.04, 27.09],
      [x + 0.08 * sign, d - 2.76, 39.21],
      [x, d - 3.28, 45.27],
      [x - 0.29 * sign, d - 3.67, 49.33],
    ];
    rib(s, path, [2.06, 1.83, 1.46, 1.29, 1.47, 1.66, 1.81], [0, 1, 0]);
    s.box([u + sign * (sign === side ? 8.5 : 10.54), d - 10.05, 25], [2.92, 9.84, 50], oak, 0.21);
    s.box([u + sign * (sign === side ? 7.61 : 9.45), d - 13.97, 25], [3.76, 3.67, 50], tar, 0.25);
    for (const z of [3.37, 12.3, 30.11, 42.04]) {
      barnacle(s, [x, d - 1.48, z], 1.02, [0.12 * sign, 1, 0.6]);
      barnacle(s, [x - 0.64 * sign, d - 1.86, z + 0.97], 0.68, [-sign, 1, 0.61]);
    }
  }
  portalPost(s, l, d, side, 1);
  if (side < 0) {
    light(s, u, d);
    oyster(s, [u - 6.81, d - 3.22, 2.91], 9.12, 3.91, 0.93, 0.14, 0.48);
    oyster(s, [u - 7.59, d - 3.14, 12.9], 5.74, 2.62, 0.84, 0.24, 0.61);
    salts(s, [u - 9.83, d - 3.28, 42.41], [u + 9.29, d - 3.29, 48.11], 1.84, 1);
  } else {
    oysterBed(s, u, d);
    salts(s, [u - 8.83, d - 3.28, 46.81], [u + 9.42, d - 3.29, 47.92], 2.08, 1);
  }
  const splinter = line(11, (t) => [
    u - 10.24 + t * 20.48,
    d - 2.74 + 0.22 * Math.sin(9 * t),
    (side < 0 ? 42.58 + 5.91 * t : 47.81) + 0.36 * Math.sin(12 * t),
  ]);
  s.tube(
    splinter,
    splinter.map((_, i) => 0.76 + 0.33 * Math.sin(3.61 * i)),
    bone,
    8,
  );
  for (const j of [0, 2, 7, 9]) {
    const p = splinter[j]!;
    barnacle(s, offset(p, [0, 0.56, 0.24]), 0.96, [0.16, 1, 0.87]);
    s.tube(
      [p, offset(p, [0.56, 0.64, -0.54]), offset(p, [0.69, 0.86, -1.36 - j * 0.19])],
      [0.58, 0.36, 0.07],
      bone,
      5,
    );
  }
  for (const [i, dx] of [-8.32, -6.39, -2.37, 1.74, 3.41, 5.48, 8.11].entries()) {
    const x = u + side * dx;
    const r = 1.38 + 0.79 * Math.sin(i * 1.75 + 3 * side);
    limpet(s, [x, d - 2.61, 0.81 * r], r, [0.24, 1, 1.46]);
    barnacle(s, [x + 0.51, d - 2.94, 1.82 * r + 0.42 * Math.cos(i)], 0.68 + 0.21 * r, [0.46, 1, 0.71]);
  }
}

function sill(s: SiteTool, { length, depth, sill: h }: Room) {
  const c = length / 2 - 24,
    d = depth / 2;
  s.box([0, d - 8, (h - 3.5) / 2], [2 * c, 8.93, h - 3.5], pitch, 0.13);
  for (const sign of [-1, 1]) {
    const v = d - 8 + 4.97 * sign;
    hull(s, c - 0.16, v, sign, h - 3.78, 3);
    s.box([0, d - 8 + 5.67 * sign, h - 2.09], [2 * c, 2.92, 4.18], wale, 0.32);
    for (const t of [-0.87, -0.4, 0, 0.41, 0.88]) {
      const p: V = [t * c, d - 8 + 7.04 * sign, h - 1.92];
      rivet(s, p, 1.07, strap);
      rivet(s, offset(p, [0, 0.38 * sign, 0]), 0.69, brass);
    }
  }
  s.box([0, d - 8, h - 1.87], [2 * c, 9.42, 3.74], oak, 0.26);
  for (const t of [-0.75, -0.58, 0.31]) {
    const x = c * t;
    salts(s, [x - 2.53, d - 1.16, h - 1.47], [x + 4.64, d - 1.16, h - 1.17], 1.65, 1);
    barnacle(s, [x + 1.31, d - 1.02, h - 1.09], 0.74, [0.11, 1, 0.82]);
    s.tube(
      [
        [x, d - 1.17, h - 1.43],
        [x + 0.19, d - 0.91, h - 3.12],
        [x - 0.09, d - 0.87, h - 6.77],
      ],
      [0.4, 0.26, 0.038],
      bone,
      5,
    );
  }
  for (const t of [-0.84, -0.61, -0.48, 0.04, 0.53, 0.67, 0.84]) {
    const x = t * c;
    const r = 1.92 + 0.89 * Math.sin(5 * t + 5.31);
    limpet(s, [x, d - 2.84, 0.81 * r], r, [0.23, 1, 1]);
    barnacle(s, [x - 1.46, d - 2.63, 0.92], 0.65 + 0.17 * r, [-0.3, 1, 1.24]);
    barnacle(s, [x + 1.21, d - 2.39, 0.75 + 0.21 * r], 1.04, [0.28, 1, 1.13]);
  }
  oyster(s, [-0.47 * c, d - 2.54, 2.38], 5.47, 2.54, 0.94, 0.23, 0.68);
  oyster(s, [0.47 * c, d - 2.52, 1.74], 4.73, 2.32, 0.69, 0.09, 0.64);
}

export function room(s: SiteTool, r: Room) {
  switch (r.part) {
    case 'roof':
      return roof(s, r);
    case 'wall':
      return rear(s, r);
    case 'left':
      return jamb(s, r, -1);
    case 'right':
      return jamb(s, r, 1);
    case 'cover':
      return sill(s, r);
  }
}
