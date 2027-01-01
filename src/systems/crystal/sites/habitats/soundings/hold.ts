import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  bone,
  brass,
  cable,
  clinker,
  copper,
  heartwood,
  hemp,
  iron,
  line,
  oak,
  offset,
  patina,
  pitch,
  seize,
  strap,
  tar,
  tau,
  tow,
  web,
} from '@/systems/crystal/sites/soundings/shipyard';
import {
  H,
  U,
  VAxis,
  circle,
  exposed,
  green,
  loft,
  mix,
  mould,
  pin,
  profile,
  rust,
  seq,
  sounder,
  spent,
  spline,
} from './yard';

/** The ends of the bulkheads are blind. Each carries its own tie rod,
 * lap joints and timber stop, without introducing a false inner door.
 * q measures the distance from the free end towards its hull socket. */
type Wall = (q: number, h: number, d?: number) => V;
function partition(c: number, dir: number) {
  const at: Wall = (q, h, d = 0) => [c + d, dir * (q - 8), h];
  const height = (q: number) =>
    dir === 1
      ? 37.1 + 11.2 * Math.pow(Math.max(0, q) / 64, 0.42) + 0.84 * Math.cos(0.144 * q)
      : 39.7 + 12 * Math.pow(Math.max(0, q) / 64, 0.54) + 0.99 * Math.sin(0.16 * q);
  return { at, height };
}

function shutter(s: SiteTool, at: Wall, side: number, q: number, h: number) {
  const p = (x: number, y: number, d: number) => at(q + x, h + y, d * side);
  const n: V = [side, 0, 0];
  const circleAt = (r: number, d: number): V[] => circle(28, (a) => p(r * Math.cos(a), r * Math.sin(a), d));
  web(s, circleAt(9.1, 4.54), circleAt(8.87, 5.56), strap);
  web(s, circleAt(8.87, 5.56), circleAt(7.47, 5.56), patina);
  const centre = p(0, 0, 5.94);
  const inset = circleAt(7.56, 5.41);
  for (let i = 0; i < inset.length; i++) s.tri(inset[i]!, inset[(i + 1) % inset.length]!, centre, iron);
  s.ring(p(0, 0, 5.54), 'u', 7.54, 0.26, copper, 24, 5);
  for (let i = 0; i < 10; i++) {
    const a = (tau * (i + 0.32)) / 10;
    pin(s, p(8.3 * Math.cos(a), 8.3 * Math.sin(a), 5.6), n, 0.4, brass);
  }
  s.tube([p(0, 0, 5.7), p(0, 0, 6.35), p(0, 0, 7.73)], [2.14, 1.41, 1.21], copper, 9);
  s.ring(p(0, 0, 7.12), 'u', 5.67, 0.61, sounder, 24, 7);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.22) * tau) / 6;
    const v = (r: number, d: number) => p(r * Math.cos(a), r * Math.sin(a), d);
    s.tube([v(1.1, 6.98), v(3.69, 6.76), v(5.59, 7.09), v(5.98, 7.16)], [0.69, 0.32, 0.47, 0.31], brass, 7);
  }
  for (const dh of [-4, 4]) {
    const x = 8.72;
    s.box(p(x, dh, 5.32), [1.49, 4.23, 1.84], copper, 0.21);
    s.tube([p(x + 0.5, dh - 1.62, 6.06), p(x + 0.5, dh + 1.62, 6.06)], 0.68, iron, 8);
    pin(s, p(x + 1.48, dh, 6.14), n, 0.38);
  }
  s.box(p(-8, 0, 5.95), [1.26, 6.6, 1.85], rust, 0.23);
  pin(s, p(-10, 0, 6.76), n, 0.63, brass);
}

/** A lead line graduated on a board, with the actual sinker still
 * hanging below the last measuring band. */
function soundings(s: SiteTool, at: Wall) {
  const p = (v: number, z: number, d = 6.31) => at(v, z, -d);
  const n: V = [-1, 0, 0];
  s.box(p(28, 24, 5.14), [1.15, 6.16, 29.8], green, 0.34);
  for (const v of [25.31, 30.64]) s.beam(p(v, 10, 5.79), p(v, 38, 5.79), 0.78, 0.72, copper, 0.16);
  for (let i = 0; i < 13; i++) {
    const h = 12 + 1.98 * i;
    const span = i % 4 === 0 ? 4.51 : i % 2 === 0 ? 3.14 : 1.65;
    s.box(p(25.8 + span / 2, h, 5.96), [0.42, span, 0.32], i % 4 === 0 ? brass : bone, 0.085);
  }
  const axle = p(36, 38.84, 6.43);
  s.tube([p(36, 38.84, 4.47), p(36, 38.84, 7.08)], 1.2, strap, 8);
  s.ring(axle, 'u', 2.68, 0.57, heartwood, 16, 6);
  for (const angle of [0, 1.14, 2.31]) {
    const d: V = [0, Math.cos(angle), Math.sin(angle)];
    s.tube([offset(axle, d, -2.46), offset(axle, d, 2.46)], 0.35, copper, 5);
  }
  pin(s, p(36, 38.84, 7.32), n, 0.65);
  s.tube(
    [
      p(33.34, 11),
      p(33.28, 34),
      p(33.62, 39.45),
      p(34.4, 40.85),
      p(36.21, 41.36),
      p(38, 40.63),
      p(38.3, 39.34),
      p(38.3, 24),
      p(37, 15),
      p(36, 10),
    ],
    0.32,
    hemp,
    6,
  );
  s.tube([p(33.31, 12), p(33.31, 9.5), p(33.31, 7.31), p(33.31, 6.77)], [0.4, 1.32, 1.48, 0.6], patina, 9);
  s.ring(p(33.3, 8.32), 'h', 1.44, 0.21, brass, 11, 4);
  s.tube([p(36, 11), p(36, 8), p(36, 5.54)], [0.36, 0.64, 0.08], tow, 6);
}

function belay(s: SiteTool, at: Wall) {
  const p = (q: number, h: number, x = 6.47) => at(q, h, x);
  // One long oblong coil with its bitter end passed through the bight.
  s.beam(p(18, 29, 5.86), p(31, 29.6, 5.86), 1.41, 2.24, oak, 0.24);
  for (const q of [20, 29]) {
    s.tube([p(q, 26.8, 6.12), p(q, 31.28, 6.7), p(q, 31.68, 6.7)], [0.55, 0.87, 0.68], brass, 8);
    pin(s, p(q, 29.2, 7), U, 0.67);
  }
  const rope = line(90, (t) => {
    const a = t * tau * 4.5;
    const r = 3.48 + 0.56 * Math.sin(a) + t * 0.87;
    return p(
      24.43 + r * Math.cos(a),
      21.71 + (9.36 + 0.78 * t) * Math.sin(a),
      5.74 + t * 1.67 + 0.11 * Math.sin(2 * a),
    );
  });
  s.tube(rope, 0.51, hemp, 6);
  s.tube(
    spline(
      [rope[0]!, p(28.56, 26), p(29, 29.47), p(27, 30.13), p(23, 24, 7.24), p(20, 16, 7.25), p(18, 9, 6.65)],
      3,
    ),
    0.47,
    tow,
    6,
  );
  s.tube([p(20.3, 25.66, 7.36), p(25, 25.14, 7.28), p(28.63, 26.84, 7.31)], 0.43, tow, 6);
  s.ring(p(12, 16, 6.65), 'u', 2.43, 0.5, patina, 16, 6);
  s.tube([p(12, 18.41, 4.52), p(12, 18.41, 7.31)], 0.61, rust, 7);
}

function ladder(s: SiteTool, at: Wall) {
  const p = (q: number, h: number, x = 6.43) => at(q, h, x);
  for (const q of [16, 30]) {
    s.beam(p(q, 4, 5.3), p(q, 39, 5.3), 1.35, 2.32, oak, 0.26);
    for (const h of [7, 23, 37]) pin(s, p(q, h, 6), U, 0.51, brass);
  }
  for (const [j, h] of [9.3, 16.7, 24, 31, 38.3].entries()) {
    const a = p(16, h, 5.31),
      b = p(30, h - 0.3, 5.31);
    const lead = [a, p(16.17, h, 6.91), p(17, h, 7.18), p(29, h - 0.3, 7.18), p(29.79, h - 0.3, 6.91), b];
    if (j === 2) {
      s.tube([a, lead[1]!, p(20, h - 1.1, 7.06)], [0.61, 0.65, 0.16], rust, 7);
      s.tube([p(25, h + 0.4, 6.91), lead[4]!, b], [0.26, 0.67, 0.57], iron, 7);
    } else {
      s.tube(lead, 0.64, strap, 7);
      s.tube([p(17.4, h, 7.19), p(28.54, h - 0.3, 7.19)], 0.77, spent, 8);
    }
  }
}

function bulkhead(s: SiteTool, c: number, dir: number) {
  const { at, height } = partition(c, dir);
  const panel = (q: number): V[] => {
    const lo = 0.04,
      hi = height(q) - 0.56,
      w = 4.72 + 0.16 * Math.sin(q * 0.5);
    return [
      at(q, lo, -w + 0.34),
      at(q, lo, w - 0.34),
      at(q, lo + 0.51, w),
      at(q, hi - 0.6, w),
      at(q, hi, w - 0.42),
      at(q, hi, -w + 0.42),
      at(q, hi - 0.63, -w),
      at(q, lo + 0.53, -w),
    ];
  };
  for (let i = 0; i < 9; i++) {
    const a = Math.max(2.1, (64 * i) / 9),
      b = Math.min(62.08, (64 * (i + 1)) / 9);
    loft(s, [panel(a), panel((a + b) * 0.5), panel(b)], [green, spent, clinker, heartwood, oak][i % 5]!);
    if (i)
      for (const side of [-1, 1]) {
        const d = panel(a)[2]![0] - c;
        s.tube(
          [at(a, 0.36, d * side), at(a + 0.19, 15, d * side), at(a, height(a) - 0.72, d * side)],
          0.26,
          tar,
          5,
        );
      }
  }

  const left = seq(10, (t) => 1 + 62 * t).map((q) => at(q, height(q)));
  mould(s, left, U, 12.37, 2.39, heartwood, 0.43);
  const ends = [2.76, 46.8, 60.96];
  for (const side of [-1, 1]) {
    const n: V = [side, 0, 0];
    const cap = left.map((p) => offset(p, n, 6.02));
    s.tube(cap, 0.44, copper, 7);
    for (const q of ends) {
      const leg = [
        at(q, 0.18, 5.36 * side),
        at(q - 0.34, 21.5, 5.39 * side),
        at(q + 0.25, height(q) - 0.45, 5.31 * side),
      ];
      mould(s, leg, U, 1.84, 3.64, oak, 0.32);
      for (const h of [4, 17, 29]) pin(s, at(q, h, 6.36 * side), n, 0.63, brass);
    }
    for (const h of [7.39, 34.42]) {
      const band = [at(1.1, h - 0.33, 6.24 * side), at(24, h, 6.37 * side), at(62, h + 0.6, 6.26 * side)];
      mould(s, band, U, 1.11, 2.78, rust, 0.28);
      for (const q of [2.9, 12, 27, 44, 60]) pin(s, at(q, h + 0.011 * q, 6.92 * side), n, 0.61);
    }
    // Canted ladder knees and a ledge continuing into the wall.
    const z = height(46) - 2;
    const elbow: V[] = [
      at(35, z - 1.8, 5.61 * side),
      at(39, z - 2.63, 5.94 * side),
      at(44, z - 6, 5.62 * side),
      at(46, z - 11.34, 5.81 * side),
      at(46, z - 16, 5.96 * side),
    ];
    mould(s, elbow, U, 1.49, 2.64, heartwood, 0.31);
    pin(s, at(44, z - 6, 6.67 * side), n, 0.76);
    pin(s, at(39, z - 2.63, 6.56 * side), n, 0.63);
  }
  // The thick, iron-wrapped land at the free tip is what the player
  // actually passes at eye height. Cap its grain and socket a handhold.
  const n: V = [0, -dir, 0];
  const z = height(1);
  for (const x of [-5.66, -2.04, 1.92, 5.56])
    s.box(at(1.94, z / 2, x), [3.54, 2.24, z - 0.24], Math.abs(x) > 4 ? oak : clinker, 0.28);
  for (const h of [6.86, 23.45, 34.96]) {
    const edge: V[] = [
      at(5.44, h, -7.14),
      at(1.5, h, -7.17),
      at(0.64, h, -6.06),
      at(0.62, h, 6.06),
      at(1.5, h, 7.17),
      at(5.44, h, 7.14),
    ];
    s.tube(edge, 0.59, copper, 7);
    s.box(at(0.94, h), [12.2, 1.12, 2.36], rust, 0.23);
    for (const x of [-5.61, 0, 5.61]) pin(s, at(0.43, h, x), n, 0.68, brass);
  }
  const top: V[] = [at(1, 24, 0), at(0.68, 27, -1), at(0.59, 29, 0), at(0.61, 31, 1), at(1, 33, 0)];
  s.tube(top, 0.52, patina, 7);
  for (const h of [12, 18.83, 30.35]) {
    s.box(at(0.87, h, -3.62), [1.01, 0.86, 1.74], strap, 0.13);
    pin(s, at(0.46, h, -3.62), n, 0.42);
  }
  const socket = height(63);
  for (const x of [-5.44, -1.8, 1.83, 5.51]) {
    s.box(at(62.55, socket * 0.5, x), [3.5, 2.26, socket - 0.44], Math.abs(x) > 4 ? heartwood : green, 0.28);
  }
  const back: V = [0, dir, 0];
  for (const h of [7.04, 24.66, 39.1]) {
    const wrap: V[] = [
      at(59.3, h + 0.6, -7.17),
      at(62, h + 0.28, -7.06),
      at(63.2, h, -6.24),
      at(63.23, h, 6.23),
      at(62, h + 0.28, 7.06),
      at(59.31, h + 0.6, 7.17),
    ];
    s.tube(wrap, 0.68, rust, 7);
    for (const x of [-5.46, -1.84, 5.46]) pin(s, at(63.61, h, x), back, 0.66);
  }
  // An arced iron closing band follows the crown onto both end posts.
  // The lift handle and two locking dogs remain legible in the cutaway.
  const rail: V[] = [
    at(1.04, z - 5.4, -6.32),
    at(1, z - 1, -5.38),
    at(1, z + 0.48, -1.2),
    at(1, z + 0.21, 3.81),
    at(1, z - 1.7, 6.3),
    at(1, z - 6.32, 6.3),
  ];
  s.tube(rail, 0.86, heartwood, 7);
  for (const x of [-5.73, 5.71]) {
    const h = x < 0 ? 14.32 : 17.43;
    s.tube(
      [at(1.6, h - 2.37, x), at(0.69, h - 1.49, x + 0.5), at(0.53, h + 2.55, x - 0.62)],
      [0.71, 0.53, 0.34],
      patina,
      6,
    );
    pin(s, at(0.63, h + 0.18, x), n, 0.6);
  }
  for (const side of [-1, 1]) {
    const outer: V = [side, 0, 0];
    const band: V[] = [
      at(3.21, 21, 6.54 * side),
      at(4.48, 27, 6.67 * side),
      at(7.29, 32, 6.48 * side),
      at(12, 36.6, 6.53 * side),
      at(18.6, 40.3, 6.49 * side),
      at(27, 42.89, 6.51 * side),
      at(42, 45, 6.63 * side),
    ];
    mould(s, band, U, 1.21, 2.4, heartwood, 0.28);
    s.tube(
      band.map((p) => offset(p, outer, 0.62)),
      0.24,
      brass,
      5,
    );
    for (const i of [1, 3, 5]) pin(s, offset(band[i]!, outer, 0.71), outer, 0.47);
    const brace: V[] = [
      at(44, 6.1, 6.28 * side),
      at(49, 11.61, 6.33 * side),
      at(52.3, 20.54, 6.29 * side),
      at(58.3, 26.14, 6.44 * side),
      at(60.2, 31, 6.35 * side),
    ];
    mould(s, brace, U, 1.56, 3.23, oak, 0.28);
    for (const i of [1, 3]) pin(s, offset(brace[i]!, outer, 0.82), outer, 0.66);
  }
  // Different edge fittings identify the short stern route and the bow.
  if (dir === 1) {
    shutter(s, at, -1, 24, 21.21);
    belay(s, at);
  } else {
    soundings(s, at);
    ladder(s, at);
  }
}

function stub(s: SiteTool) {
  // The mast laps the top of the first watertight bulkhead. Individual
  // splines leave a hollow splintered socket, including its darker core.
  const base: V = [-32, 48, 0];
  const at = (r: number, a: number, h: number): V => [
    -32 + 0.43 * Math.cos(0.092 * h) + Math.cos(a) * r,
    48 + Math.sin(a) * r,
    h,
  ];
  const heights = [77.1, 79.21, 76.33, 81, 78.1, 82, 78.7, 80.43, 76, 79.3, 80.6, 78];
  const layers = [
    [38, 5.88],
    [46, 5.77],
    [54, 5.35],
    [65, 4.69],
    [73.2, 4.73],
  ] as const;
  const sections = layers.map(([z, r]) =>
    circle(12, (a, i) => at(r + 0.18 * Math.cos(5 * a + i * 0.3), a, z)),
  );
  loft(s, sections, spent);
  const crown = sections[sections.length - 1]!;
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      b = (tau * (i + 1)) / 12;
    const z = heights[i]!;
    const p = crown[i]!,
      q = crown[(i + 1) % 12]!;
    const root = [p, q, at(2.46, b, 72.11), at(2.46, a, 72.11)];
    const tip = [
      at(4.53, a + 0.06, z - 0.39),
      at(4.4, b - 0.08, z - 1.31),
      at(3.19, b - 0.18, z - 0.71),
      at(3.12, a + 0.11, z),
    ];
    loft(s, [root, tip], i % 3 === 1 ? exposed : heartwood);
    const rail = layers.map(([z, r]) => at(r * 0.98, a, z));
    s.tube([...rail, tip[0]!], [0.47, 0.49, 0.37, 0.34, 0.3, 0.07], i % 2 ? oak : exposed, 5);
  }
  for (const h of [44.32, 55.67]) {
    const r = h < 50 ? 5.72 : 5.11;
    const rim = (z: number, d: number) => circle(16, (a) => at(r + d, a, z + 0.62 * Math.sin(a + 0.84)));
    loft(
      s,
      [rim(h - 1.71, 0.02), rim(h - 1.59, 0.58), rim(h + 1.61, 0.58), rim(h + 1.76, 0.02)],
      rust,
      false,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      pin(s, at(r + 0.61, a, h + 0.61 * Math.sin(a + 0.84)), [Math.cos(a), Math.sin(a), 0], 0.65);
    }
  }
  seize(s, offset(base, H, 71.59), 4.96, 0.72, 3);
  const bind = line(18, (t) => at(5.09, 1.23 * Math.PI + 2.1 * Math.PI * t, 68 + 4.73 * t));
  cable(s, bind, 0.61, H, 7);
  const strop = line(23, (t) => at(5.65, 0.16 + tau * t, 50 + 3.1 * Math.sin(t * tau + 0.5)));
  cable(s, strop, 0.73, H, 7);
  // Limbers at the opposite gunwale. They stay with the body when
  // the sail is lifted, along with all the bolts they take load from.
  const post: V[] = [
    [45, 62, 42],
    [47, 62, 54],
    [47.8, 62.2, 61],
    [49.31, 61.37, 65.7],
  ];
  mould(s, post, U, 4.61, 5.23, oak, 0.45);
  const arm: V[] = [
    [34.2, 61.7, 60.94],
    [41, 62.1, 62],
    [48, 62.41, 63.21],
    [55.06, 61.94, 64.13],
  ];
  mould(s, arm, VAxis, 3.85, 3.73, heartwood, 0.3);
  s.beam([46.4, 62.2, 52], [38.71, 61.87, 61.22], 2.85, 2.43, spent, 0.24);
  s.box([47.1, 64.36, 62.59], [5.27, 1.27, 5.25], rust, 0.28);
  pin(s, [47, 65.04, 62.73], VAxis, 0.97);
  for (const f of [0.43, 0.51, 0.59]) {
    const x = mix(48.3, 55.06, f);
    s.ring([x, 62.08, 63.7], 'u', 2.44, 0.42, hemp, 12, 5);
  }
  s.tube(
    [
      [43, 62.4, 63],
      [49.1, 62.8, 65.32],
      [53.1, 62.08, 67.62],
    ],
    [1.78, 1.21, 0.19],
    exposed,
    7,
  );
  const back: V[] = [
    [48, -62, 45],
    [48, -62.22, 50.91],
    [49.2, -62.1, 59.28],
  ];
  mould(s, back, U, 5.2, 4.29, oak, 0.27);
  seize(s, [49.1, -62.19, 57.5], 2.48, 0.51, 2);
  mould(
    s,
    [
      [-34, -62, 44],
      [-33, -61.9, 56.57],
    ],
    U,
    4.2,
    5.41,
    heartwood,
    0.33,
  );
  seize(s, [-33, -61.9, 54.84], 2.48, 0.48, 2);
}

export function hold(s: SiteTool) {
  bulkhead(s, -32, 1);
  bulkhead(s, 48, -1);
  stub(s);
}

/** A flush recessed grating. Neither the straps nor the captive iron
 * rings rise past H1.2, including when crossing a threshold. */
function grating(s: SiteTool) {
  s.box([6, 0, 0.21], [36.3, 22.13, 0.42], tar);
  for (const x of [-10.91, 22.91]) {
    s.box([x, 0, 0.61], [2.13, 22, 0.93], rust, 0.15);
    for (const y of [-8.1, 0, 8.1]) pin(s, [x, y, 0.98], H, 0.37, brass);
  }
  for (const y of [-10, 10]) s.box([6, y, 0.61], [32, 1.89, 0.92], heartwood, 0.14);
  for (let i = 0; i < 12; i++) {
    const x = -9.42 + i * 2.76;
    s.box([x, 0, 0.7], [1.28, 18, 0.74], i % 3 ? oak : spent, 0.12);
  }
  for (const y of [-7.21, -3.64, 0.21, 3.74, 7.31]) s.box([6, y, 0.67], [32, 1.03, 0.84], strap, 0.14);
  for (const x of [-7.46, 19.46]) {
    s.ring([x, 0.11, 0.91], 'h', 1.72, 0.27, brass, 15, 6);
    s.box([x - 1.72, 0.11, 0.88], [1.41, 1.8, 0.54], iron, 0.08);
  }
}

function plank(s: SiteTool, x: number, y: number, w: number, span: number, z: number, mat: P) {
  const cut = (u: number, d: number) => {
    const rate = 0.16 * Math.sin(u * 0.012 + y * 1.67);
    return profile([u, y, d / 2], VAxis, H, w, d, 0.175).map(([a, b, c]): V => [a + (b - y) * rate, b, c]);
  };
  loft(s, [cut(x, z * 0.94), cut(x + 0.29, z), cut(x + span - 0.29, z), cut(x + span, z * 0.94)], mat);
  if (span > 18)
    for (const u of [x + 1.14, x + span - 1.14]) {
      s.tube(
        [
          [u, y + 0.21, z - 0.11],
          [u, y + 0.21, z + 0.035],
        ],
        0.245,
        iron,
        6,
      );
    }
}

/** There is no step at any opening. The boards are cropped back at
 * the thresholds, with caulking and a broken end exposed to the mud. */
export function sole(s: SiteTool) {
  const palette = [tar, spent, oak, spent, clinker, oak] as const;
  const bounds = [
    -59.55, -53.3, -48, -42.7, -37, -31.33, -25.51, -19.81, -14, -11, -5.6, 0, 5.31, 11, 16.4, 22, 28, 33.5,
    39.45, 45.22, 50.59, 56.13, 59.42,
  ];
  for (let j = 1; j < bounds.length; j++) {
    const low = bounds[j - 1]!,
      high = bounds[j]!,
      y = (low + high) * 0.5;
    const start = low >= -48 && high <= -11 ? -117 + 2.34 * Math.sin(j * 3.8) : -108.7;
    const runs: [number, number][] =
      low >= -11 && high <= 11
        ? [
            [start, -12],
            [24, 109.26],
          ]
        : [[start, 109.26]];
    for (const [a, b] of runs) {
      for (let x = a, i = 0; x < b - 0.1; i++) {
        const z = 0.86 + 0.073 * Math.cos(j * 2.32 + i * 6.73),
          len = mix(37, 61, 0.5 + 0.5 * Math.sin(j * 1.33 + 4.77 * i));
        const end = x + len >= b - 17 ? b : x + len;
        plank(
          s,
          x,
          y,
          high - low - 0.072,
          end - x - 0.099,
          z,
          palette[(i + j * 3 + Math.floor(j / 2)) % palette.length]!,
        );
        x = end;
      }
    }
  }
  grating(s);
  for (const sign of [-1, 1]) {
    const left = sign < 0 ? 56 : -104,
      right = sign < 0 ? 104 : -24;
    for (let i = 0; i < 3; i++) {
      const y = sign * (61.34 + i * 4.02),
        a = left + Math.max(0, 1.47 * i + 0.79 * Math.cos(i));
      const end = right - (i === 2 ? 8.76 : 2.46 * i);
      const x = i === 1 ? mix(a, end, 0.37) : mix(a, end, 0.59);
      plank(s, a, y, 3.88, x - a - 0.13, 0.76 - 0.16 * i, spent);
      plank(s, x, y, 3.89, end - x, 0.8 - 0.19 * i, i ? oak : tar);
    }
    for (const f of [0.17, 0.72]) {
      const u = mix(left, right, f);
      s.box([u, sign * 64.62, 0.73], [1.05, 9.68, 0.39], strap, 0.09);
      pin(s, [u, sign * 62, 0.88], H, 0.48);
      pin(s, [u, sign * 68, 0.88], H, 0.44);
    }
  }
  // Low broken tongues of timber at the last threshold. A broken edge
  // is a relief in the board, not a step in the collision floor.
  for (const sign of [-1, 1]) {
    const start = sign > 0 ? -99.7 : 61;
    for (let i = 0; i < 6; i++) {
      const x = start + i * (sign > 0 ? 9.77 : 5.37);
      const base: V = [x, sign * 69.41, 0.28];
      const tip: V = [x + 3.74 * Math.sin(i), sign * (71.56 + 0.36 * Math.cos(3.61 * i)), 0.19];
      s.tri(offset(base, U, -2.31), offset(base, U, 1.73), tip, heartwood);
      s.tri(offset(base, U, -2.31), offset(tip, H, 0.19), offset(base, H, 0.27), spent);
    }
  }
  for (const [x, y, w] of [
    [-94, -19, 31],
    [-71, 15, 23],
    [-53, -52, 16],
    [-21, 21, 26],
    [28, 38, 31],
    [49, 27, 15],
    [78, -39, 17],
    [69, -11, 22],
    [8, 52, 17],
  ] as const) {
    const p = line(4, (t) => [x + w * t, y + 0.41 * Math.sin(t * 7.8 + x), 0.891]);
    s.tube(p, [0.027, 0.147, 0.14, 0.16, 0.04], pitch, 4);
    s.tube(
      [p[1]!, offset(p[2]!, [0.33, 0.67, 0.045]), offset(p[3]!, [-1.31, 1.14, 0])],
      [0.094, 0.12, 0.03],
      heartwood,
      4,
    );
  }
  // Caulked longitudinal gutter and two short transverse butt straps.
  for (const v of [-48, 45.22]) s.box([0, v, 0.89], [208, 0.91, 0.43], pitch, 0.07);
  for (const x of [-74, 78]) {
    s.box([x, 0, 0.83], [1.32, 106, 0.55], iron, 0.09);
    for (const v of [-42, -31, -18, 0, 14, 32, 46]) pin(s, [x, v, 1], H, 0.34, copper);
  }
}
