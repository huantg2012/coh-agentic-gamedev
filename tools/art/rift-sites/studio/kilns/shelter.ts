import type { P, Room, SiteTool, V } from '../design';
import {
  black,
  bolt,
  brick,
  cast,
  glint,
  lathe,
  mortar,
  rect,
  rust,
  scale,
  steel,
  turns,
  variation,
  wheel,
} from './ironwork';
import { hood } from './hood';

const timber: P = ['wood', 0x5e4031];
const heart: P = ['wood', 0x3c2c26];
const granite: P = ['stone', 0x756055];
const line: P = ['rope', 0x917052];

function bedding(s: SiteTool, u: number, v: number, w: number, d: number, h: number) {
  cast(
    s,
    [
      rect(u, v, 0, w, d, 0.43),
      rect(u, v, h - 0.41, w - 0.43, d - 0.51, 0.46),
      rect(u, v, h, w - 0.94, d - 1.05, 0.39),
    ],
    granite,
  );
  const n = Math.ceil(w / 8.51);
  for (let i = 0; i < n; i++) {
    const x = u + ((i + 0.5 - n * 0.5) * w) / n;
    const k = w / n - 0.107;
    const tint = variation(i, u) > 0.52 ? 0x867265 : 0x715b50;
    cast(
      s,
      [
        rect(x, v, 0, k, d, 0.17),
        rect(x, v, h - 0.43, k - 0.05, d - 0.21, 0.24),
        rect(x, v, h + 0.04 * variation(i, 9), k - 0.49, d - 0.71, 0.23),
      ],
      ['stone', tint],
    );
  }
}

type BrickSection = (y: number) => [width: number, inner: number, outer: number];

/** A bonded row. Deep and shallow faces are cut to the taper of the same pier.
 * The lime bloom drifts across multiple rows instead of alternating mechanically. */
function course(
  s: SiteTool,
  u: number,
  outside: number,
  side: number,
  fn: BrickSection,
  row: number,
  y: number,
  high: number,
  pitch: number,
) {
  const [width] = fn(y);
  const n = Math.max(2, Math.round(width / pitch));
  const stagger = (row % 2) * 0.48;
  const count = n + (row % 2);
  const edge = (i: number) =>
    i === 0 ? -0.5 : i === count ? 0.5 : (i - stagger + (variation(row + 6, i + u) - 0.5) * 0.14) / n - 0.5;
  for (let i = 0; i < count; i++) {
    const left = edge(i),
      right = edge(i + 1),
      t = (left + right) / 2;
    const x = u + width * t;
    const irregular = variation(x, row);
    const rise = high - 0.103 - 0.081 * variation(i, u + row);
    const block = (h: number, cut: number) => {
      const [w, a, b] = fn(h);
      const depth = b - a - 0.21 * irregular;
      return rect(
        u + w * t,
        side * (outside - 16 + (a + b) / 2),
        h,
        w * (right - left) - 0.105 - cut,
        depth - cut,
        0.154 + 0.139 * variation(x, row + 6),
      );
    };
    const salt = 0.37 + 0.33 * Math.sin(0.109 * x + row * 0.72 + 5 * side) * Math.cos(0.091 * x - 0.34 * row);
    cast(
      s,
      [block(y, 0), block(y + rise - 0.21, 0), block(y + rise, 0.34 + 0.16 * irregular)],
      brick(x + 17 * side, row, salt),
    );
  }
}

function knee(s: SiteTool, u: number, v: number, h: number, dir: number) {
  // Timber corbel with a curved intrados, cut into the upright just below the iron shoe.
  const shape = (t: number): V[] => {
    const x = u + dir * (0.84 + 9.44 * (1 - Math.cos(t)));
    const y = h - 12.77 + 10.01 * Math.sin(t);
    const r = 2.93 + 0.9 * Math.pow(Math.cos(2 * t), 2);
    const dx = dir * Math.cos(t) * r;
    const dy = Math.sin(t) * r * 0.57;
    return [
      [x, v - 1.14, y],
      [x, v + 1.14, y],
      [x - dx, v + 1.14, y + dy],
      [x - dx, v - 1.14, y + dy],
    ];
  };
  const stations = Array.from({ length: 10 }, (_, i) => shape((Math.PI * i) / 18));
  cast(s, stations, timber);
  s.beam([u, v, h - 7.22], [u + dir * 5.31, v, h - 2.04], 2.67, 1.47, heart, 0.18);
}

function timberFrame(s: SiteTool, u: number, edge: number, side: number, h: number) {
  const v = side * (edge - 13.57);
  for (const dir of [-1, 1]) {
    const x = u + dir * 8.92;
    s.box([x, v, (h + 3.47) / 2], [4.27, 4.38, h - 3.47], timber, 0.32);
    for (const y of [8.1, 32.63, h - 4.01]) {
      s.box([x, v, y], [4.88, 4.77, 2.67], scale, 0.19);
      for (const e of [-1, 1]) {
        s.tube(
          [
            [x + e * 2.23, v, y],
            [x + e * 2.92, v, y],
          ],
          [0.56, 0.41],
          steel,
          6,
        );
      }
    }
    knee(s, x, v, h, -dir);
  }
  s.box([u, v, h - 1.79], [23.72, 4.65, 3.58], heart, 0.23);
  const front = side === 1 ? 'back' : 'front';
  s.box([u, v - side * 2.11, h - 1.8], [3.87, 0.52, 3.31], scale, 0.12);
  bolt(s, [u, v - side * 2.26, h - 1.76], front, 0.24);
  // A short chain remains within the wall thickness, out of the through passage.
  s.box([u, v, h - 4.02], [1.11, 1.54, 2.14], scale, 0.09);
  for (let i = 0; i < 3; i++) {
    s.ring([u, v, h - 5.41 - 1.42 * i], i % 2 === 1 ? 'u' : 'v', 1.03, 0.221, steel, 10, 5);
  }
}

function returnBrace(s: SiteTool, u: number, edge: number, end: number, side: number, h: number) {
  const pos = (x: number, z: number, y: number): V => [u + end * x, side * (edge - 16 + z), h + y];
  // Outer knee over the end passage. The arch springs from a cast shoe on the interior upright.
  const trim = (t: number) => {
    const y = -13.21 + 9.47 * Math.sin(t);
    const z = 4.28 + 9.77 * (1 - Math.cos(t));
    const back = z - (1.76 + 0.79 * Math.cos(t)) * Math.cos(t),
      top = y + 1.74 * Math.sin(t);
    return [pos(9.52, z, y), pos(11.64, z, y), pos(11.64, back, top), pos(9.52, back, top)];
  };
  cast(
    s,
    Array.from({ length: 11 }, (_, i) => trim((Math.PI * i) / 20)),
    timber,
  );
  s.box(pos(10.49, 7.98, -1.8), [2.73, 15.43, 3.6], timber, 0.18);
  s.box(pos(10.47, 2.86, -9.67), [2.61, 3.47, 13.31], heart, 0.21);
  s.beam(pos(11.41, 2.13, -11.61), pos(11.41, 12.73, -1.28), 0.71, 1.12, scale, 0.11);
  for (const [z, y] of [
    [2.64, -12.11],
    [7.33, -5.99],
    [12.35, -1.53],
  ] as const) {
    s.box(pos(11.39, z, y), [0.74, 2.88, 2.43], ironRim, 0.09);
    s.tube([pos(11.58, z, y), pos(11.99, z, y)], [0.61, 0.47], steel, 6);
  }
  s.box(pos(8.36, 14.12, -3.04), [4.17, 1.04, 5.79], scale, 0.16);
  for (const x of [7.21, 9.53])
    for (const y of [-1.47, -4.48]) {
      bolt(s, pos(x, 14.63, y), side > 0 ? 'front' : 'back', 0.61, steel);
    }
}

function pier(s: SiteTool, r: Room, end: number, side: number) {
  const u = end * (r.length / 2 - 12),
    edge = r.depth / 2;
  const face = side > 0 ? 'front' : 'back';
  const h = r.height,
    drum = side === 1 && end === 1;
  const z = (depth: number) => side * (edge - 16 + depth);
  const profile = (y: number): [number, number, number] => [
    22.91 - 0.068 * y,
    3.17 + 0.008 * y,
    15.01 - 0.019 * y,
  ];
  bedding(s, u, z(8), 24, 16, 5.34);
  timberFrame(s, u, edge, side, h);
  returnBrace(s, u, edge, end, side, h);
  const divisions = 16,
    pitch = (h - 5.31) / divisions;
  for (let j = 0; j < divisions; j++) {
    const y = 5.31 + pitch * j;
    const recessed = drum && j >= 1 && j <= 11;
    const shell: BrickSection = (y) => {
      const [w, a, b] = profile(y);
      return [w, a, recessed ? 5.03 : b];
    };
    const core = (y: number) => {
      const [w, a, b] = shell(y);
      return rect(u, z((a + b) / 2), y, w - 0.36, b - a - 0.54, 0.52);
    };
    cast(s, [core(y), core(y + pitch)], mortar);
    course(s, u, edge, side, shell, j, y, pitch, 6.39);
    if (recessed) {
      for (const dir of [-1, 1]) {
        const x = u + dir * 9.91;
        s.box([x, z(9.21), y + pitch * 0.47], [1.24, 4.97, pitch * 0.96], brick(dir + u, j, 0.27), 0.14);
      }
    }
  }
  for (const y of [7.51, 22.51, 55.54, h - 1.74]) {
    const [w, , b] = profile(y);
    const front = drum && y === 22.51 ? 9.91 : b;
    const span = w + 0.79;
    const band = (y: number, cut: number) =>
      rect(u, z((front + 2.89) / 2), y, span - cut, front - 1.61 - cut, 0.58);
    cast(s, [band(y - 1.43, 0.34), band(y - 1.23, 0), band(y + 1.15, 0), band(y + 1.43, 0.34)], scale);
    const lip = z(front + 0.63);
    for (const t of [-0.414, -0.211, 0, 0.211, 0.414]) {
      bolt(s, [u + span * t, lip, y], face, 0.73, t === 0 ? glint : steel);
    }
    for (const dir of [-1, 1])
      for (const k of [4.04, front - 2]) {
        s.tube(
          [
            [u + dir * (span / 2 - 0.23), z(k), y],
            [u + dir * (span / 2 + 0.37), z(k), y],
          ],
          [0.74, 0.51],
          steel,
          6,
        );
      }
  }
  if (drum) winch(s, u, edge - 16);
}

function winch(s: SiteTool, u: number, v: number) {
  const h = 34;
  const at = (x: number, z: number, y: number): V => [u + x, v + z, y];
  s.box(at(0, 5.13, 29.27), [18.88, 0.94, 36.4], black, 0.23);
  for (const side of [-1, 1]) {
    s.box(at(side * 9.47, 10.08, 28.81), [1.53, 3.61, 38.76], scale, 0.23);
    s.beam(at(side * 9.47, 10.49, 13.81), at(0, 10.49, 29.41), 1.16, 2.29, rust, 0.16);
    for (const y of [12.3, 27.33, 42.23, 46.71]) {
      s.box(at(side * 9.47, 11.59, y), [2.1, 1.18, 2.18], scale, 0.19);
      bolt(s, at(side * 9.47, 12.17, y), 'front', 0.66);
    }
  }
  for (const y of [24.11, 44.18]) s.box(at(0, 9.51, y), [19.76, 2.03, 1.74], rust, 0.25);
  s.tube([at(0, 5.24, h), at(0, 13.37, h)], 5.74, heart, 24);
  s.tube([at(0, 5.43, h), at(0, 6.05, h)], 7.63, rust, 28);
  s.ring(at(0, 6.01, h), 'v', 7.35, 0.28, steel, 24, 5);
  lathe(
    s,
    at(0, 13.2, h),
    'front',
    [
      [4.14, -0.43],
      [5.71, -0.43],
      [6.23, 0.22],
      [5.99, 0.44],
      [4.14, 0.31],
    ],
    rust,
    28,
  );
  const rope: V[] = [];
  for (let i = 0; i <= 160; i++) {
    const a = (turns * i) / 20;
    const radius = 6.23 + 0.09 * Math.sin(2.11 * a) + (0.36 * i) / 160;
    rope.push(at(radius * Math.cos(a), 6.41 + (6.31 * i) / 160, h + radius * Math.sin(a)));
  }
  rope.push(at(6.51, 12.67, h + 5.52), at(5.87, 11.54, h + 10.62), at(5.74, 8.17, h + 12.41));
  s.tube(rope, 0.427, line, 6);
  // The loose tail crosses the near edge of the spool before returning into the upper guide.
  const tail: V[] = [];
  for (let j = 0; j <= 17; j++) {
    const a = -Math.PI * 0.86 + j * 0.218;
    tail.push(at(6.14 * Math.cos(a), 13.36 + j * 0.023, h + 6.14 * Math.sin(a)));
  }
  tail.push(at(3.85, 13.73, h + 6), at(5.37, 12.61, h + 8.4), at(5.75, 11.64, h + 10.81));
  s.tube(tail, 0.32, line, 6);
  s.ring(at(5.75, 11.63, h + 10.12), 'h', 0.91, 0.24, steel, 12, 5);
  wheel(s, at(0, 14.34, h), 'front', 9.97, 8, ironRim, 0, Math.PI / 8);
  s.tube([at(4.94, 8.07, 16.08), at(4.94, 14.69, 16.08)], 1.38, black, 12);
  wheel(s, at(4.94, 14.52, 16.08), 'front', 4.97, 6, steel, 20, Math.PI / 6);
  const pivot = at(4.94, 14.86, 16.08);
  lathe(
    s,
    pivot,
    'front',
    [
      [6.61, -1.73],
      [8.21, -1.73],
      [8.21, -0.21],
      [7.95, 0],
      [6.61, 0],
    ],
    scale,
    12,
    2.02,
    3.27,
  );
  for (let i = 0; i < 5; i++) {
    const a = 2.09 + i * 0.27;
    bolt(s, at(4.94 + 7.48 * Math.cos(a), 14.84, 16.08 + 7.48 * Math.sin(a)), 'front', 0.41);
  }
  s.beam(at(-3.54, 15.34, 25.61), at(4.94, 15.34, 16.08), 0.71, 1.17, ironRim, 0.14);
  s.tube([at(-3.54, 14.83, 25.61), at(-3.54, 15.88, 25.61)], 0.91, steel, 10);
}

const ironRim: P = ['iron', 0x735248];
function vent(s: SiteTool, edge: number, h: number, w: number) {
  const v = -edge;
  // A real hollow reveal. Outer and inner flanges return into the masonry.
  s.box([0, v + 2.11, h], [w - 1.12, 0.44, 14.42], black, 0.21);
  for (const dir of [-1, 1]) {
    s.box([dir * (w / 2 - 0.87), v + 1.92, h], [1.71, 2.54, 15.01], scale, 0.21);
    s.box([0, v + 1.92, h + dir * 6.73], [w - 1.94, 2.54, 1.58], scale, 0.21);
    for (const y of [-5.91, 0, 5.91]) bolt(s, [dir * (w / 2 - 0.83), v + 0.65, h + y], 'back', 0.49);
    for (let i = -1; i <= 1; i++) bolt(s, [i * w * 0.23, v + 0.65, h + dir * 6.71], 'back', 0.44);
  }
  for (let i = 0; i < 5; i++) {
    const y = h - 4.71 + i * 2.37;
    const section = (x: number): V[] => [
      [x, v + 3.02, y + 0.86],
      [x, v + 0.55, y - 0.61],
      [x, v + 0.46, y - 1.07],
      [x, v + 0.92, y - 0.91],
      [x, v + 3.11, y + 0.5],
    ];
    cast(s, [section(-w / 2 + 1.26), section(w / 2 - 1.26)], ironRim);
    s.tube(
      [
        [-w / 2 + 1.43, v + 0.53, y - 0.8],
        [w / 2 - 1.43, v + 0.53, y - 0.8],
      ],
      0.16,
      steel,
      6,
    );
  }
}

function tools(s: SiteTool, edge: number, width: number) {
  const v = -edge + 13.65;
  const pillars = Math.max(3, Math.round(width / 22) + 1);
  const x = (i: number) => (i / (pillars - 1) - 0.5) * (width - 4.08);
  for (let i = 0; i < pillars; i++) {
    s.box([x(i), v, 34.12], [3.58, 3.96, 59.55], heart, 0.21);
    for (const y of [8.12, 50.12]) {
      s.box([x(i), v, y], [4.06, 4.18, 2.47], scale, 0.18);
      bolt(s, [x(i), v + 2.07, y], 'front', 0.37);
    }
  }
  s.box([0, v, 58.81], [width, 4.12, 3.5], timber, 0.21);
  s.tube(
    [
      [-width / 2, v, 54.32],
      [width / 2, v, 54.32],
    ],
    0.59,
    scale,
    8,
  );
  const count = Math.max(3, Math.round(width / 11));
  for (let i = 0; i < count; i++) {
    const u = ((i + 0.5 - count / 2) * width) / count;
    s.box([u, v, 54.39], [0.97, 1.53, 2.72], steel, 0.11);
    s.ring([u, v, 52.46], 'v', 1.24, 0.22, scale, 12, 5);
    if (i % 2 === 0) {
      s.tube(
        [
          [u, v, 51.32],
          [u, v, 48.87],
          [u + 0.77, v, 48.11],
          [u + 1.64, v, 48.53],
          [u + 1.91, v, 49.69],
        ],
        0.29,
        steel,
        6,
      );
    } else {
      s.ring([u, v, 50.64], 'u', 1.11, 0.22, scale, 10, 5);
      s.ring([u, v, 48.99], 'v', 1.11, 0.22, steel, 10, 5);
    }
  }
  for (let i = 0; i < pillars - 1; i++) {
    const centre = (x(i) + x(i + 1)) / 2,
      span = x(i + 1) - x(i) - 3.57;
    const y = i === 0 ? 25.91 : 22.76;
    s.box([centre, v - 0.68, y], [span, 5.63, 1.04], timber, 0.14);
    for (const dir of [-1, 1]) {
      const u = centre + dir * span * 0.38;
      s.beam([u, v - 2.26, y - 6.12], [u, v + 1.32, y - 0.31], 1.2, 1.37, heart, 0.19);
      s.box([u, v - 1.01, y - 1.41], [1.81, 1.34, 3.64], scale, 0.14);
    }
    if (i === 0) {
      const trough = (h: number, w: number, z: number) => rect(centre, v - 0.38, y + h, w * span, z, 0.48);
      cast(
        s,
        [
          trough(0.36, 0.5, 2.79),
          trough(4.27, 0.54, 3.05),
          trough(8.19, 0.98, 4.94),
          trough(8.19, 0.86, 4.04),
          trough(4.77, 0.42, 2.27),
        ],
        ironRim,
        false,
      );
      s.box([centre, v - 0.38, y + 4.88], [span * 0.51, 2.49, 0.46], black);
      s.box([centre, v + 2.07, y + 8.06], [span, 0.52, 0.76], steel, 0.13);
    } else {
      s.box([centre, v - 0.33, y + 3.22], [span * 0.84, 4.41, 5.49], timber, 0.31);
      s.box([centre, v - 0.33, y + 6.11], [span * 0.91, 4.77, 0.87], ironRim, 0.14);
      for (const dir of [-1, 1]) {
        const u = centre + dir * span * 0.31;
        s.box([u, v - 0.34, y + 3.25], [0.91, 4.79, 5.69], scale, 0.13);
        bolt(s, [u, v + 2.04, y + 4.74], 'front', 0.39);
      }
    }
  }
}

function infill(s: SiteTool, r: Room, side: number) {
  const w = r.length - 48,
    depth = r.depth / 2,
    front = side > 0;
  const end = front ? r.sill : r.height;
  const v = side * (depth - 8);
  const z = front ? v : v - 1.25;
  const start = 4.29,
    level = end - (front ? 2.68 : 0.02);
  bedding(s, 0, v, w, 16, start);
  s.box(
    [0, z, (level + start) * 0.5],
    [front ? w - 0.12 : w + 5.62, front ? 13.82 : 8.13, level - start],
    mortar,
  );
  const n = front ? 4 : 16;
  const pitch = (level - start) / n;
  for (let j = 0; j < n; j++) {
    const y = start + j * pitch;
    const profile: BrickSection = () => (front ? [w, 0.51, 15.49] : [w, 4.93, 13.61]);
    course(s, 0, depth, side, profile, j, y, pitch, 7.76);
  }
  if (!front) {
    for (const dir of [-1, 1]) {
      const u = dir * (w / 2 + 1.15);
      s.box([u, -depth + 2.34, (end + start) * 0.5], [3.15, 2.98, end - start], heart, 0.14);
      s.box([u, -depth + 1.12, (end + start) * 0.5], [0.77, 1.18, end - start], scale, 0.12);
      for (let i = 0; i < 5; i++) bolt(s, [u, -depth + 0.55, 7.51 + i * 12.06], 'back', 0.41);
    }
    vent(s, depth, 38, Math.min(w - 1.31, 30));
    tools(s, depth, w);
    return;
  }
  const count = Math.ceil(w / 6.61);
  for (let i = 0; i < count; i++) {
    const u = ((i + 0.5 - count / 2) * w) / count;
    const finish = i % 5 === 0 ? 0x967660 : i % 3 === 1 ? 0xc79b78 : 0xb48569;
    const top = end - 0.16 * variation(i, 7);
    const width = w / count - 0.087;
    cast(
      s,
      [
        rect(u, v, level - 0.12, width - 0.47, 15.46, 0.13),
        rect(u, v, level + 0.49, width, 16, 0.14),
        rect(u, v, top - 0.24, width, 16, 0.18),
        rect(u, v, top, width - 0.37, 15.52, 0.27),
      ],
      ['brick', finish],
    );
  }
}

export function room(s: SiteTool, r: Room) {
  switch (r.part) {
    case 'left':
      return pier(s, r, -1, 1);
    case 'right':
      return pier(s, r, 1, 1);
    case 'roof':
      return hood(s, r);
    case 'cover':
      return infill(s, r, 1);
    case 'wall':
      pier(s, r, -1, -1);
      pier(s, r, 1, -1);
      infill(s, r, -1);
  }
}
