import { rise, type P, type SiteTool, type V } from '../design';
import {
  black,
  bolt,
  brass,
  brick,
  cast,
  fireclay,
  glint,
  join,
  lathe,
  mortar,
  pennant,
  rect,
  rust,
  scale,
  steel,
  turns,
  variation,
  wheel,
} from './ironwork';
import { walkway } from './deck';

const casting: P = ['iron', 0x644334];
const patina: P = ['iron', 0x643933];
const height = (x: number) => Math.max(0, rise(x) - 2.39 * Math.min(1, rise(x) / 5));

function approach(s: SiteTool, side: number) {
  const boundary = (x: number, h: number): V[] => [
    [side * x, -26.91, 0],
    [side * x, 26.91, 0],
    [side * x, 26.91, h],
    [side * x, -26.91, h],
  ];
  cast(s, [boundary(48.27, height(48.27)), boundary(132, height(132)), boundary(144, 0)], mortar);
  // Cut the upper course against the incline. Each end of a block is cut at its own height.
  const step = 3.69;
  for (let row = 0; row < 12; row++) {
    const y = row * step;
    const stop = 144 - ((y + 2.45) * 96) / 46;
    const n = Math.max(1, Math.ceil((stop - 48) / 7.32));
    const limit = (i: number) =>
      i === 0
        ? 48.79
        : i === n
          ? stop
          : 48.79 + ((stop - 48.79) * (i + (row % 2) * 0.38 + 0.114 * (variation(i, row) - 0.5))) / n;
    for (const face of [-1, 1])
      for (let i = 0; i < n; i++) {
        const a = limit(i) + 0.048,
          b = limit(i + 1) - 0.049;
        const depth = 27.37 + 0.27 * variation(i + side, row);
        const sideCut = (x: number): V[] => {
          const low = Math.min(y, height(x) - 0.04),
            top = Math.min(height(x), y + step - 0.123);
          const c = Math.min(0.22, (top - low) * 0.34);
          return [
            [side * x, face * 26.31, low],
            [side * x, face * (depth - c), low],
            [side * x, face * depth, low + c],
            [side * x, face * depth, top - c],
            [side * x, face * (depth - c), top],
            [side * x, face * 26.31, top],
          ];
        };
        const salt =
          0.45 + 0.38 * Math.cos((a * 0.166 + 0.43 * row) * face) * Math.sin(a * 0.11 - row * 0.37);
        cast(s, [sideCut(a), sideCut(b)], brick(side * i + row, face * row, salt));
      }
    // End grain faces onto the road below. Leave a shallow joint as the springer meets the deck.
    const count = 7 + (row % 2);
    const margin = (i: number) => Math.max(-27.35, Math.min(27.35, ((i - 3.5 - 0.5 * (row % 2)) * 54.7) / 7));
    for (let i = 0; i < count; i++) {
      const a = margin(i),
        b = margin(i + 1);
      const h = Math.min(40.95, y + step - 0.107);
      if (y >= h) continue;
      const x0 = 48 + variation(row, i) * 0.12;
      const face = (z: number): V[] => [
        [side * x0, z, y + 0.16],
        [side * x0, z, h - 0.17],
        [side * (x0 + 0.23), z, h],
        [side * 49.03, z, h],
        [side * 49.03, z, y],
        [side * (x0 + 0.27), z, y],
      ];
      cast(s, [face(a + 0.047), face(b - 0.042)], brick(row, i * side, 0.39 + 0.18 * Math.cos(a)));
    }
  }
  // The bearings extend down to the masonry termination without hanging under the clear span.
  s.box([side * 49.36, 0, 41.94], [2.72, 54.57, 2.19], black, 0.13);
}

function support(s: SiteTool, side: number, face: number, inner: boolean) {
  const x = inner ? 54.67 : 98.41;
  const v = 29.01 * face;
  const normal = face === 1 ? 'front' : 'back';
  const plate = (h: number, w: number, d: number) => rect(side * x, v, h, w, d, 0.43);
  cast(
    s,
    [
      plate(0, 9.84, 5.89),
      plate(1.26, 9.84, 5.89),
      plate(1.54, 9.45, 5.46),
      plate(4.15, 7.31, 4.28),
      plate(4.32, 8.1, 4.98),
      plate(4.92, 8.1, 4.98),
      plate(5.12, 7.62, 4.64),
    ],
    scale,
  );
  for (const dx of [-3.19, 3.19]) {
    bolt(s, [side * (x + dx), face * 30.5, 5.09], 'top', 0.49);
    bolt(s, [side * (x + dx), face * 31.25, 2.61], normal, 0.48);
  }
  const node = x + (inner ? 1.12 : 0.68),
    y = inner ? 18.36 : 10.03;
  const pin = (x: number, y: number, r: number, high: boolean) => {
    const at = (z: number): V => [side * x, face * z, y];
    if (high) s.box(at(29.06), [4.33, 3.01, 3.19], casting, 0.3);
    s.tube([at(27.47), at(30.27), at(30.64)], [r * 1.17, r * 1.17, r], scale, 12);
    s.tube([at(30.53), at(31.13), at(31.41)], [r * 0.79, r * 0.73, r * 0.56], rust, 12);
    s.tube([at(31.22), at(31.91)], r * 0.39, steel, 6);
  };
  const foot = (x: number, h: number, w: number, d: number) => rect(x * side, v, h, w, d, 0.24);
  cast(s, [foot(x, 5.02, 6.93, 3.12), foot(x, 6.89, 5.02, 2.93), foot(node, y, 2.8, 2.41)], casting);
  for (const dir of [-1, 1]) {
    const upper = inner ? (dir === -1 ? 50.31 : 65.67) : dir === -1 ? 91.74 : 106.84;
    const h = rise(upper) - 3.23;
    const bottom: V = [node * side, v, y],
      top: V = [upper * side, v, h];
    s.beam(bottom, top, 2.14, 2.68, scale, 0.17);
    s.beam(
      [side * (x + dir * 2.56), face * 30.4, 5.09],
      [side * (node + dir), face * 30.17, y],
      0.31,
      0.58,
      steel,
      0.07,
    );
    for (const edge of [-1, 1]) {
      const a = Math.atan2(upper - node, h - y),
        dx = 1.18 * Math.cos(a) * edge,
        dy = -1.18 * Math.sin(a) * edge;
      s.beam(
        [side * (node + dx), face * 30.05, y + dy],
        [side * (upper + dx), face * 30.05, h + dy],
        0.46,
        0.49,
        casting,
        0.071,
      );
    }
    pin(upper, h, 1.79, true);
  }
  pin(node, y, 2.04, false);
}

function winding(s: SiteTool) {
  const centre: V = [-77, 29.35, 11.11];
  // The bottom of the unused wheel is embedded in the falling ash.
  s.tube(
    [
      [-77, 26.51, 11.11],
      [-77, 27.83, 11.11],
    ],
    14.42,
    black,
    40,
  );
  s.tube(
    [
      [-77, 27.61, 11.11],
      [-77, 28.61, 11.11],
    ],
    [5.33, 4.24],
    casting,
    20,
  );
  lathe(
    s,
    centre,
    'front',
    [
      [13.78, -2.6],
      [16.04, -2.6],
      [16.04, -1.41],
      [15.91, -0.9],
      [14.58, -0.9],
      [13.78, -1.17],
    ],
    patina,
    40,
  );
  for (let j = 0; j < 28; j++) {
    const a = (j * turns) / 28;
    bolt(s, [-77 + 15.24 * Math.cos(a), 28.43, 11.11 + 15.24 * Math.sin(a)], 'front', 0.43, glint);
  }
  wheel(s, centre, 'front', 14.48, 8, brass, 0, Math.PI / 8);
  s.box([-77, -27.83, 11.11], [15.84, 1.44, 15.91], casting, 0.47);
  for (const dx of [-5.76, 5.76])
    for (const dy of [-5.74, 5.74]) {
      const pos: V = [-77 + dx, -28.56, 11.11 + dy];
      s.tube([pos, [pos[0], -29.07, pos[2]]], 0.98, scale, 10);
      bolt(s, [pos[0], -29.03, pos[2]], 'back', 0.71);
    }
  s.tube(
    [
      [-77, -28.11, 11.11],
      [-77, -29.88, 11.11],
      [-77, -30.33, 11.11],
    ],
    [5.22, 5.17, 4.69],
    scale,
    20,
  );
  s.ring([-77, -30.36, 11.11], 'v', 4.06, 0.29, brass, 18, 5);
  s.tube(
    [
      [-77, -30.1, 11.11],
      [-77, -31.43, 11.11],
    ],
    [2.52, 2.11],
    steel,
    12,
  );
  s.tube(
    [
      [-77, -31.39, 11.11],
      [-77, -31.94, 11.11],
    ],
    1.21,
    patina,
    6,
  );
}

function bell(s: SiteTool, index: number, face: number) {
  const x = 65.55 + 6.62 * index,
    h = rise(x) - 5.44;
  const tall = 13.42 - 1.14 * index;
  const width = 6.1 - 0.17 * index;
  // A shallow concave hood fixed to a dark throat. Curl and thickness are visible on the return.
  s.box([x + 0.71, face * 27.47, h - tall * 0.51], [width - 0.32, 0.97, tall - 0.44], black, 0.19);
  const leaf = (t: number, k: number): V => {
    const lobe = Math.cos(k * Math.PI * 0.5);
    const bow = Math.sin(1.45 * t);
    const shift = -1.81 + 3.57 * bow;
    return [
      x + shift + width * k * (0.49 + 0.014 * t),
      face * (27.76 + bow * (0.62 + 2.59 * lobe) + 0.43 * t * t),
      h - 1.06 * k - 0.2 * k * k - tall * Math.pow(t, 1.34) + 1.35 * t * lobe,
    ];
  };
  const strip = (k: number): V[] => {
    const outer: V[] = [],
      inner: V[] = [];
    for (let i = 0; i <= 7; i++) {
      const p = leaf(i / 7, k);
      outer.push(p);
      inner.unshift([p[0] - 0.17, p[1] - face * 0.4, p[2] - 0.24]);
    }
    return [...outer, ...inner];
  };
  const color: P = index === 2 ? ['ceramic', 0xb99679] : fireclay;
  let prev = strip(-1);
  for (let i = 1; i <= 8; i++) {
    const next = strip(-1 + 0.25 * i);
    join(s, prev, next, color);
    prev = next;
  }
  for (const t of [0, 1]) {
    s.tube(
      Array.from({ length: 9 }, (_, i) => leaf(t, i / 4 - 1)),
      t ? 0.19 : 0.36,
      t ? color : rust,
      6,
    );
  }
  for (const k of [-1, 1]) {
    s.tube(
      Array.from({ length: 8 }, (_, i) => leaf(i / 7, k)),
      0.27,
      casting,
      6,
    );
    bolt(s, leaf(0.21, k), face === 1 ? 'front' : 'back', 0.44, steel);
  }
  if (face < 0) {
    for (let i = 0; i < 3; i++) {
      const y = h - tall + 0.13 + i * 1.28;
      s.beam([x - 1.54, -28.92, y], [x + 4.02, -28.92, y - 1.49], 0.43, 0.78, steel, 0.09);
    }
  }
}
function insulator(s: SiteTool, x: number, v: number) {
  const h = rise(x);
  const at = (y: number): V => [x, v, h + y];
  s.tube([at(0), at(3), at(11.54), at(15.63)], [1.78, 1.49, 0.91, 0.41], casting, 10);
  for (const y of [2.84, 8.91, 11.31]) {
    s.tube([at(y - 0.32), at(y), at(y + 0.34)], [1.68, 1.96, 1.58], scale, 10);
  }
  for (let i = 0; i < 3; i++) {
    const y = 11.93 + i * 1.16;
    const r = 2.07 - 0.34 * i;
    s.tube(
      [at(y - 0.36), at(y - 0.23), at(y + 0.14), at(y + 0.67)],
      [r * 0.81, r, r * 0.96, r * 0.45],
      fireclay,
      12,
    );
  }
  s.ring(at(15.97), 'v', 0.79, 0.22, brass, 12, 5);
  if (x < 0) pennant(s, [x + 0.45, v, h + 16.09], 12.86, 2.84, 2.16);
  else pennant(s, [x + 0.45, v, h + 16.02], 5.13, 2.15, 0.65);
}

function balusters(s: SiteTool, face: number) {
  const v = 27.31 * face;
  const posts = [-141, -120, -96, -72, -48, -24, 0, 24, 48, 72, 96, 120, 141];
  for (const y of [6.07, 12.09]) {
    s.tube(
      posts.map((x) => [x, v, rise(x) + y]),
      0.372,
      scale,
      8,
    );
  }
  for (const x of posts) {
    const at = (h: number): V => [x, v, rise(x) + h];
    const lamp = Math.abs(x) === 48 && face > 0;
    s.box(at(0.72), [3.22, 3.14, 1.31], casting, 0.16);
    if (lamp) {
      insulator(s, x, v);
      continue;
    }
    s.tube([at(0.43), at(1.66), at(2.81), at(11.73), at(12.41)], [1.16, 1.08, 0.51, 0.44, 0.53], scale, 8);
    for (const y of [6.07, 12.09]) {
      s.oval(at(y), [0.79, 0.79, 0.87], casting, 8, 4);
      bolt(s, [x, v + face * 0.73, rise(x) + y], face === 1 ? 'front' : 'back', 0.33, glint);
    }
  }
}

export function bridge(frame: SiteTool, deck: SiteTool) {
  walkway(deck);
  for (const side of [-1, 1]) {
    approach(frame, side);
    balusters(frame, side);
    for (const face of [-1, 1]) {
      support(frame, side, face, true);
      support(frame, side, face, false);
    }
    for (let j = 0; j < 4; j++) bell(frame, j, side);
  }
  winding(frame);
}
