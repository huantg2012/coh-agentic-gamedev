import type { P, SiteTool, V } from '../design';
import {
  black,
  bolt,
  brick,
  cast,
  cotton,
  glint,
  join,
  mortar,
  rect,
  rust,
  scale,
  steel,
  turns,
  variation,
  wheel,
} from './ironwork';

const uprights = [-20, -10, 0, 10, 20];
const ironLip: P = ['iron', 0x715449];
const ash: P = ['stone', 0x9f8d78];

function frameEnd(s: SiteTool, u: number, side: number) {
  const foot = (h: number, w: number, d: number, x: number, z: number) =>
    rect(u + Math.sign(u) * x, side * z, h, w, d, 0.22);
  cast(
    s,
    [
      foot(0, 5.6, 3.58, 0.67, 6.18),
      foot(0.58, 5.6, 3.58, 0.67, 6.18),
      foot(0.79, 5.27, 3.48, 0.67, 6.18),
      foot(0.89, 4.19, 3.09, 0.57, 6.09),
      foot(1.47, 3.55, 2.86, 0.34, 6.02),
      foot(3.35, 2.6, 2.56, 0.19, 5.93),
      foot(3.99, 2.41, 2.55, 0.12, 5.95),
    ],
    scale,
  );
  cast(s, [foot(3.59, 2.87, 2.75, 0.15, 5.94), foot(3.91, 2.78, 2.71, 0.11, 5.93)], steel);
  const flared = (h: number, w: number, x: number, z: number) =>
    rect(u + Math.sign(u) * x, side * z, h, w, 0.19, 0.065);
  cast(
    s,
    [
      flared(0.78, 2.94, 0.59, 7.64),
      flared(1.3, 2.11, 0.41, 7.55),
      flared(3.14, 1.68, 0.19, 7.2),
      flared(3.69, 1.93, 0.15, 7.22),
    ],
    ironLip,
  );
  bolt(s, [u + Math.sign(u) * 0.48, side * 7.61, 1.38], side > 0 ? 'front' : 'back', 0.36);
  // Curved fillet at the transition from the sole to the belly beam.
  const end = Math.sign(u);
  const root = (x: number, h: number, outer: number): V[] => [
    [u - end * x, side * 4.97, h],
    [u - end * x, side * outer, h],
    [u - end * x, side * outer, 3.55],
    [u - end * x, side * 4.97, 3.55],
  ];
  cast(
    s,
    [
      root(0.84, 0.8, 7.16),
      root(1.4, 1.68, 7.04),
      root(1.97, 2.48, 6.99),
      root(2.8, 2.92, 6.98),
      root(3.95, 3.07, 6.95),
    ],
    scale,
    false,
  );
}

// Only the player-facing side has arched openings. The other side carries the load on diagonals.
function gallery(s: SiteTool, side: number) {
  const face = side > 0 ? 'front' : 'back';
  for (const u of uprights) {
    const outer = Math.abs(u) === 20;
    if (outer) frameEnd(s, u, side);
    const post = (h: number, w: number, z: number) => rect(u, side * z, h, w, outer ? 2.24 : 1.03, 0.115);
    cast(
      s,
      [
        post(3.34, 2.13, outer ? 5.88 : 6.47),
        post(4.63, 1.91, outer ? 5.89 : 6.53),
        post(5.12, outer ? 1.7 : 1.26, outer ? 5.96 : 6.59),
        post(11.85, outer ? 1.72 : 1.26, outer ? 6.13 : 6.76),
        post(13.21, 2.12, outer ? 6.16 : 6.82),
        post(14.72, 3.37, outer ? 6.16 : 6.88),
      ],
      scale,
    );
    for (const h of [4.08, 13.46]) {
      s.box([u, side * (h < 5 ? 6.99 : 7.31), h], [1.94, 0.33, 1.17], ironLip, 0.11);
      bolt(s, [u, side * (h < 5 ? 7.154 : 7.474), h], face, 0.4);
    }
    if (u === 20) continue;
    if (side < 0) {
      const p0: V = [u + 8.98, -6.66, 4.89],
        p1: V = [u + 1.02, -6.99, 13.71];
      s.beam(p0, p1, 0.75, 1.1, scale, 0.12);
      s.beam([p0[0], -7.03, p0[2]], [p1[0], -7.36, p1[2]], 0.17, 0.36, steel, 0.06);
      for (const [x, z, y] of [p0, p1]) bolt(s, [x, z - 0.406, y], face, 0.32);
      continue;
    }
    // Each haunch fills the space up to the straight upper rail. The raised edge returns into the jambs.
    let prev: V[] | undefined;
    const rib: V[] = [[u + 0.63, 7.045, 4.62]];
    for (let j = 0; j <= 16; j++) {
      const a = (Math.PI * j) / 16;
      const x = u + 5 - 4.4 * Math.cos(a);
      const y = 9.39 + 4.33 * Math.sin(a);
      const profile: V[] = [
        [x, 6.19, y],
        [x, 7.024 + (y - 9.39) * 0.054, y],
        [x, 7.25 + (y - 9.39) * 0.035, y + 0.21],
        [x, 7.4, 14.33],
        [x, 6.19, 14.33],
      ];
      if (prev) join(s, prev, profile, scale);
      prev = profile;
      rib.push([x, 7.2 + (y - 9.39) * 0.04, y + 0.1]);
    }
    rib.push([u + 9.37, 7.045, 4.62]);
    s.tube(rib, 0.132, ironLip, 5);
  }
}

function firedBlock(
  s: SiteTool,
  u: number,
  h: number,
  side: number,
  w: number,
  z: (y: number) => number,
  p: P,
  seed: number,
) {
  const a = variation(seed, u),
    b = variation(u, seed);
  const cut = a > 0.73 ? 0.46 : 0.117;
  const cleft = b > 0.81 && w > 2.36;
  const x = (y: number) => u + w * 0.12 * (Math.sin(6.68 * y) + 0.46 * Math.cos(y * 3.39));
  const tile = (dir: number, crack: boolean) => {
    const section = (y: number, chip: number) => {
      const l = crack && dir > 0 ? x(y) + 0.064 : u - w / 2;
      const r = crack && dir < 0 ? x(y) - 0.064 : u + w / 2;
      const dz = 0.67 + 0.26 * b + 0.038 * dir;
      return rect(
        (l + r) * 0.5,
        z(h + y) + side * (0.21 * (a - 0.5) - chip * 0.13),
        h + y,
        r - l - chip * 0.73,
        2 * dz - chip,
        Math.min((r - l - chip * 0.73) * 0.34, 0.06 + 0.21 * a),
      );
    };
    const top = 1.778 - 0.061 * a;
    const low = section(0, cut * 0.52),
      high = section(top, cut);
    high[(side > 0 ? 4 : 0) + (seed % 2)]![2] -= 0.12 * a;
    if (crack) cast(s, [low, section(0.73, 0), section(1.11, 0), high], p);
    else if (a > 0.73) cast(s, [low, section(1.37, 0), high], p);
    else cast(s, [low, high], p);
  };
  tile(-1, cleft);
  if (cleft) tile(1, true);
}

function lining(s: SiteTool) {
  s.box([0, 0, 3.87], [41.78, 12.4, 1.58], black, 0.29);
  for (const side of [-1, 1]) {
    const z = (h: number) => side * (5.48 + 0.033 * h);
    const long = (h: number) => rect(0, z(h), h, 40.6, 0.56);
    cast(s, [long(4.12), long(15.29)], mortar);
    for (let j = 0; j < 6; j++) {
      const h = 4.46 + j * 1.842;
      const n = 12 + (j % 2);
      const edge = (i: number) =>
        i === 0
          ? -20.39
          : i === n
            ? 20.39
            : -20.39 + ((i - (j % 2) * 0.5) * 40.78) / 12 + 0.32 * variation(i, j) - 0.16;
      for (let i = 0; i < n; i++) {
        const u = (edge(i) + edge(i + 1)) / 2;
        const w = edge(i + 1) - edge(i) - 0.044;
        const salt = 0.44 + 0.35 * Math.cos(j * 1.58 + 0.44 * u * side) * Math.sin(u * 0.35);
        firedBlock(s, u, h, side, w, z, brick(i + 35 * side, j, salt), i * 7 + j);
      }
      const count = 4 + (j % 2);
      for (let i = 0; i < count; i++) {
        const p = brick(i * side, j + 7, 0.4 + 0.21 * Math.cos(j));
        const end = (i: number) => Math.max(-5.66, Math.min(5.66, (i - 2 - (j % 2) * 0.5) * 2.83));
        s.box(
          [side * 19.98, (end(i) + end(i + 1)) * 0.5, h + 0.886],
          [1.47 + 0.29 * variation(j, i), end(i + 1) - end(i) - 0.049, 1.76],
          p,
          0.095,
        );
      }
    }
    s.box([side * 20.04, 0, 9.71], [1.23, 11.41, 10.82], black, 0.12);
    s.box([0, side * 6.29, 3.82], [42.5, 1.39, 1.63], scale, 0.14);
    s.box([0, side * 6.98, 3.15], [41.02, 0.27, 0.29], ironLip, 0.079);
  }
  const rim = (h: number, w: number, d: number, c: number) => rect(0, 0, h, w, d, c);
  const sections = [
    rim(14.06, 43.28, 14.86, 0.9),
    rim(14.19, 43.66, 15.24, 1.01),
    rim(15.39, 43.8, 15.47, 1.22),
    rim(15.56, 43.59, 15.29, 1.18),
    rim(15.56, 39.26, 12.26, 0.91),
    rim(15.39, 39.15, 12.08, 0.86),
    rim(14.06, 39, 12, 0.82),
  ];
  cast(s, [...sections, sections[0]!], ironLip, false);
  for (const side of [-1, 1]) {
    for (let x = -20; x <= 20; x += 2.5) {
      bolt(s, [x, side * 7.65, 14.88], side > 0 ? 'front' : 'back', 0.29);
    }
    for (const z of [-5, -2.5, 0, 2.5, 5]) {
      if (side < 0) bolt(s, [-21.83, z, 14.84], 'left', 0.32);
      else
        s.tube(
          [
            [21.7, z, 14.84],
            [22.02, z, 14.84],
          ],
          [0.32, 0.21],
          steel,
          6,
        );
    }
    for (const u of [-15, -5, 5, 15]) {
      bolt(s, [u, side * 6.98, 3.94], side > 0 ? 'front' : 'back', 0.29);
      // Ash has set in short runs on the lip underneath each bank of bricks.
      for (let i = 0; i < 5; i++) {
        const x = u + (variation(i, u) - 0.5) * 7.75;
        if (variation(i + 2, u) < 0.22) continue;
        const len = 0.43 + variation(u, i) * 1.37;
        const at = (y: number, w: number): V[] => [
          [x - w, side * 6.91, y],
          [x + w, side * 6.91, y],
          [x, side * 7.13, y - 0.09],
        ];
        cast(s, [at(4.55, 0.34), at(4.24, 0.124), at(4.46 - len, 0.043)], ash, false);
        if (i % 3 === 0) {
          const point: V = [x + 0.24, side * 7.17, 4.85 + 0.7 * variation(2 * i, u)];
          s.tri([x - 0.27, side * 7.08, 4.48], [x + 0.12, side * 7.09, 4.46], point, ash);
          s.tri([x + 0.12, side * 7.09, 4.46], [x + 0.21, side * 6.82, 4.72], point, ash);
          s.tri(
            [x + 0.25, side * 7.11, point[2] + 0.14],
            [x + 0.41, side * 7.18, point[2] + 0.24],
            [x + 0.5, side * 7.13, point[2] + 0.5],
            ash,
          );
        }
      }
    }
  }
}

function gate(s: SiteTool) {
  const pin: V = [-23.28, -0.57, 4.49];
  s.tube([[-20, pin[1], pin[2]], pin], 0.78, black, 12);
  wheel(s, pin, 'left', 3.94, 6, rust, 26, Math.PI / 6);
  s.tube(
    [
      [-21.85, -5.37, 13.69],
      [-21.85, 5.35, 13.69],
    ],
    0.414,
    steel,
    14,
  );
  for (const side of [-1, 1]) {
    s.tube(
      [
        [-21.85, side * 2.36, 13.69],
        [-21.85, side * 3.03, 13.69],
      ],
      0.57,
      ironLip,
      12,
    );
    s.tube(
      [
        [-21.85, side * 3.56, 13.69],
        [-21.85, side * 4.22, 13.69],
      ],
      0.65,
      scale,
      12,
    );
    s.beam([-21.85, side * 3.85, 13.46], [-21.61, side * 3.85, 15.67], 0.69, 0.58, scale, 0.07);
    s.box([-21.13, side * 3.85, 15.56], [1.42, 0.69, 0.22], scale, 0.054);
    bolt(s, [-21.85, side * 4.2, 13.69], side > 0 ? 'front' : 'back', 0.32, glint);
  }
  // The iron flap is rolled around the shaft and curls away from the ratchet at its worn edge.
  let prev: V[] | undefined;
  for (let i = 0; i <= 12; i++) {
    const v = i * 0.5 - 3;
    const edge = 8.97 + 0.22 * variation(i, 4);
    const section: V[] = [
      [-21.91, v, 13.61],
      [-22.07, v, 11.83],
      [-22.58, v, 10.26],
      [-23.07, v, edge],
      [-23.29, v, edge + 0.06],
      [-22.79, v, 10.31],
      [-22.26, v, 11.87],
      [-22.17, v, 13.65],
    ];
    if (prev) join(s, prev, section, rust);
    if (i === 0 || i === 12) s.tube(section.slice(4), 0.146, ironLip, 6);
    prev = section;
  }
  s.box([-21.14, 4.31, 10.29], [1.52, 2.27, 2.42], scale, 0.24);
  s.tube(
    [
      [-21.49, 4.31, 10.29],
      [-23.22, 4.31, 10.29],
    ],
    0.64,
    black,
    12,
  );
  s.beam([-23.23, 4.31, 10.29], [-23.23, 1.81, 7.53], 0.59, 0.97, ironLip, 0.14);
  s.tube(
    [
      [-23.13, 4.39, 10.47],
      [-23.13, 3.95, 10.72],
      [-23.13, 1.37, 9.73],
    ],
    [0.33, 0.29, 0.13],
    steel,
    6,
  );
  for (const [v, h] of [
    [4.31, 10.29],
    [1.81, 7.53],
  ] as const) {
    s.tube(
      [
        [-22.97, v, h],
        [-23.6, v, h],
      ],
      0.5,
      rust,
      10,
    );
    bolt(s, [-23.56, v, h], 'left', 0.34, glint);
  }
}

function ribbon(s: SiteTool) {
  let prev: V[] | undefined;
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const x = 0.67 + t * 8.89;
    const y = 7.67 + t * (1.12 + 5.52 * t);
    const v = 7.36 + t * 0.34 + Math.sin(t * turns * 2) * 0.13;
    const fray = variation(i, 7) * 0.82;
    const section: V[] = [
      [x, v, y + 0.42],
      [x + 0.09, v + 0.13, y + 0.12],
      [x, v, y - fray],
    ];
    if (prev) {
      join(s, prev, section, cotton, false);
      if (i % 3 === 0) s.tri(prev[2]!, section[2]!, [x - 0.64, v, y - 1.35 - fray], cotton);
    }
    prev = section;
  }
  for (const [x, y] of [
    [0.67, 7.67],
    [9.56, 14.33],
  ] as const) {
    s.tube(
      [
        [x, 6.6, y],
        [x, 7.76, y],
      ],
      0.38,
      rust,
      10,
    );
    bolt(s, [x, 7.73, y], 'front', 0.32, glint);
  }
}
const coke = [0x332b29, 0x252323, 0x392e2a, 0x444043, 0x201e1f];
function shard(
  s: SiteTool,
  i: number,
  x: number,
  z: number,
  floor: number,
  top: number,
  lean: number,
  twist: number,
  width: number,
  white = false,
) {
  const p: P = white ? ['stone', 0xcfb28f] : ['coal', coke[i % coke.length]!];
  const a = i * 2.4;
  const section = (t: number, w: number) => {
    const pts: V[] = [];
    for (let k = 0; k < 5; k++) {
      const r = width * w * (0.76 + 0.4 * variation(i, k));
      const b = (k / 5) * turns + a;
      const run = t + 0.09 * variation(k, i);
      pts.push([
        x + Math.cos(b) * r + lean * run,
        z + Math.sin(b) * r * 0.69 + twist * run,
        floor + (top - floor) * run,
      ]);
    }
    return pts;
  };
  const leaf = top - floor > 4;
  const root = section(-0.05, 1),
    split = section(leaf ? 0.57 : 0.68, leaf ? 0.76 : 1);
  join(s, root, split, p);
  // Dense coke breaks across the grain. Only the lifted ash and a few splinters still point.
  if (white || (leaf && i % 4 === 1)) {
    const tip: V = [x + lean, z + twist, top];
    for (let k = 0; k < 5; k++) s.tri(split[k]!, split[(k + 1) % 5]!, tip, p);
    return;
  }
  const broken = section(0.914, leaf ? 0.4 + 0.23 * variation(i, 8) : 0.74);
  for (let k = 0; k < 5; k++) {
    const pt = broken[k]!;
    pt[2] = top - (leaf ? 1.38 : 0.52) * variation(k, i + 25);
    pt[0] += (variation(i, k) - 0.5) * width * 0.54;
  }
  join(s, split, broken, p);
  const seam: V = [x + lean * 0.91, z + twist * 0.91, top - (leaf ? 0.61 : 0.22)];
  for (let k = 0; k < 5; k++)
    s.tri(broken[k]!, broken[(k + 1) % 5]!, seam, k === 1 || k === 4 ? ['coal', 0x554843] : p);
  if (leaf) {
    const [a, b, c] = broken;
    const ledge: V = [a![0] + 0.57, a![1] + 0.26, a![2] - 0.34];
    s.tri(a!, b!, ledge, p);
    s.tri(b!, c!, ledge, ['coal', 0x4b4542]);
    s.tri(c!, split[1]!, ledge, p);
    s.tri(split[1]!, a!, ledge, p);
  }
}

function clinker(s: SiteTool) {
  // Broken coal bed. The far bank piles up beneath the buoyant, vitrified leaves.
  const rock = (i: number, j: number): V => [
    -19.68 + i * 2.46,
    -5.39 + j * 1.78,
    11.35 + 0.086 * i + 1.52 * variation(i, j),
  ];
  const border = [
    ...Array.from({ length: 16 }, (_, i) => rock(i, 0)),
    ...Array.from({ length: 6 }, (_, i) => rock(16, i)),
    ...Array.from({ length: 16 }, (_, i) => rock(16 - i, 6)),
    ...Array.from({ length: 6 }, (_, i) => rock(0, 6 - i)),
  ];
  const floor: V[] = border.map(([x, z]) => [x * 0.979, z * 0.98, 4.54]);
  const char: P = ['coal', 0x211f20];
  join(s, floor, border, char);
  s.quad(floor[0]!, floor[16]!, floor[22]!, floor[38]!, char);
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 6; j++) {
      const p: P = ['coal', coke[(i + j * 3) % coke.length]!];
      s.quad(rock(i, j), rock(i + 1, j), rock(i + 1, j + 1), rock(i, j + 1), p);
      const [x, z, h] = rock(i, j);
      const r = 0.86 + variation(j, i) * 0.7;
      shard(
        s,
        6 * i + j,
        x + 1.14,
        z + 0.89,
        h - 1.31,
        h + 0.5 + r,
        (variation(i, j) - 0.5) * 1.02,
        0.44 * variation(j, i) - 0.25,
        r,
      );
    }
  }
  for (let i = 0; i < 34; i++) {
    const x = 1.84 + 12.01 * variation(17, i);
    const v = (variation(i, 13) - 0.5) * 7.72;
    const h = 15.93 + variation(i, 52) * 3.15 + x * 0.12;
    const lean = x < 4.4 ? -1.99 : 1.52 + variation(11, i) * 3.19;
    shard(s, i, x, v, 12.27, h, lean, 1.57 * variation(i, 5) - 0.39, 1.08 + variation(i, 9) * 0.64);
  }
  shard(s, 22, 4.26, -0.96, 12, 21.12, 3.59, 0.68, 1.68);
  shard(s, 9, 10.81, 1.49, 12.37, 21.35, 4.51, 0.25, 1.81);
  shard(s, 6, 14.36, -2.75, 12.83, 20.67, 3.86, 1.48, 1.48);
  // White flakes lift from the hot seams, following the grain of the charcoal below.
  shard(s, 10, 6.15, -0.05, 18.47, 21.96, 2.21, 0.83, 0.88, true);
  shard(s, 30, 13.31, 1.73, 18.44, 21.54, 2.2, 0.29, 0.97, true);
  shard(s, 27, 9.64, 3.77, 15.08, 19.48, 3.24, 0.45, 0.75, true);
  shard(s, 14, 2.19, -1.72, 15.86, 17.89, -0.8, 0.74, 0.41, true);
}

export function supply(frame: SiteTool, load: SiteTool) {
  lining(frame);
  gallery(frame, 1);
  gallery(frame, -1);
  gate(frame);
  ribbon(frame);
  clinker(load);
}
