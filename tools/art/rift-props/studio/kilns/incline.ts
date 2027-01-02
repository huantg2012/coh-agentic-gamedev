import { rise, type SiteTool, type V } from '../../../../../src/systems/crystal/sites/design';
import { walkway } from '../../../../../src/systems/crystal/sites/kilns/deck';
import {
  black,
  bolt,
  brass,
  brick,
  cast,
  join,
  lathe,
  mortar,
  pennant,
  rect,
  steel,
  turns,
  variation,
  wheel,
} from '../../../../../src/systems/crystal/sites/kilns/ironwork';
import { bright, coal, glaze, hard, oxide, patina, rolled, rubbed, signs, worn } from './foundry';

// The throat of the underpass is at ±48. The corner irons close the cheeks at
// ±32, including the last sliver of the joint where oblique rays graze it.
function jamb(s: SiteTool, end: number, side: number) {
  const face = side === 1 ? 'front' : 'back';
  const point = (x: number, v: number, h: number): V => [end * x, side * v, h];
  const toe = (h: number, w: number, d: number) => rect(end * (48 + w / 2), side * (32 - d / 2), h, w, d);
  cast(
    s,
    [
      toe(0, 6.72, 7.12),
      toe(1.36, 6.72, 7.12),
      toe(3.38, 5.24, 6.32),
      toe(39.6, 5.24, 6.32),
      toe(41, 4.38, 6.81),
    ],
    rolled,
  );
  // Square return and raised inner flange; both continue to the bottom of the girder.
  s.box(point(48.73, 28.46, 21.42), [1.46, 7.08, 39.24], oxide);
  s.box(point(52.96, 28.78, 21.45), [1.13, 5.77, 39.32], hard, 0.109);
  for (const h of [3.51, 13.16, 25.74, 38.29]) {
    s.box(point(51.2, 29.2, h), [6.12, 5.58, 0.74], patina, 0.073);
    for (const z of [26.36, 30.93]) {
      s.tube([point(48.04, z, h + 1.08), point(48.21, z, h + 1.08)], 0.43, bright, 6);
    }
  }
  for (const h of [2.6, 39.48]) {
    s.box(point(53.26, 29.71, h), [4.15, 3.27, 4.06], worn, 0.17);
    for (const k of signs)
      for (const n of signs) bolt(s, point(53.31 + k * 1.3, 31.33, h + n * 1.29), face, 0.42, steel);
  }
}

function abutment(s: SiteTool, end: number) {
  // Firebrick on a packed core. The broad returns are laid across the
  // underpass whilst the longitudinal cheeks are cut against the ramp.
  const cut = (u: number): V[] => {
    const h = Math.max(0, rise(u) - Math.min(rise(u) * 0.46, 2.18));
    return [
      [end * u, -25.51, 0],
      [end * u, 25.51, 0],
      [end * u, 25.51, h],
      [end * u, -25.51, h],
    ];
  };
  cast(s, [cut(48.51), cut(134), cut(144)], mortar);
  for (let row = 0; row < 12; row++) {
    const h = row * 3.75;
    if (row < 11) {
      const n = 7 + (row % 2);
      for (let i = 0; i < n; i++) {
        const v = 52.34 * ((i + 0.5) / n - 0.5);
        const face = (z: number, d: number) => rect(end * 48.68, v, z, 1.36 - d, 52.34 / n - 0.09 - d, 0.11);
        cast(
          s,
          [face(h, 0.32), face(h + 0.21, 0), face(h + 3.44, 0), face(h + 3.65, 0.31)],
          brick(end * i, row, 0.22 + 0.33 * Math.cos(v * 0.22)),
        );
      }
    }
    const finish = 144 - ((h + 2.34) * 96) / 46;
    for (const side of signs) {
      let start = 48.97;
      for (let i = 0; start < finish - 0.39; i++) {
        const b = Math.min(finish, start + (i === 0 && row % 2 ? 3.75 : 7.34) + 0.4 * variation(i, row));
        const v = 26.41 + 0.23 * variation(i, row + 4);
        const face = (u: number): V[] => {
          const top = Math.min(h + 3.62, rise(u) - 2.16);
          const inset = Math.min(0.25, (top - h) * 0.31);
          return [
            [end * u, side * 25, h],
            [end * u, side * (v - inset), h],
            [end * u, side * v, h + inset],
            [end * u, side * v, top - inset],
            [end * u, side * (v - inset), top],
            [end * u, side * 25, top],
          ];
        };
        cast(
          s,
          [face(start), face(b)],
          brick(i + side * row, end * row, 0.41 + 0.32 * Math.sin((start + h * 2) * 0.24)),
        );
        start = b + 0.094;
      }
    }
  }
  s.box([end * 49.7, 0, 41.89], [3.4, 54.72, 1.97], hard, 0.14);
  for (const side of signs) {
    jamb(s, end, side);
    const face = side === 1 ? 'front' : 'back';
    const at = (x: number, h: number, v = 27.42): V => [x * end, v * side, h];
    for (const [a, h, b, k] of [
      [51.43, 39, 64.3, 1.08],
      [51.49, 2.56, 58.19, 12.87],
      [93, 21.36, 117, 1.08],
    ] as const) {
      s.beam(at(a, h), at(b, k), 2.18, 2.13, rolled, 0.16);
      s.beam(at(a, h, 28.52), at(b, k, 28.52), 0.49, 1.33, worn, 0.13);
      for (let i = 0; i < 5; i++) {
        const t = 0.1 + i * 0.2;
        bolt(s, at(a + t * (b - a), h + t * (k - h), 28.74), face, 0.41, steel);
      }
    }
    for (const x of [63.54, 115.5]) {
      s.box(at(x, 0.82, 27.63), [7.51, 5.17, 1.64], rolled, 0.144);
      for (const d of signs) bolt(s, at(x + d * 2.53, 1.63, 29.04), 'top', 0.47, rubbed);
    }
  }
}

// A drum behind the bronze face wheel. The cable passes under a guide and
// changes direction at the small pulley set into the east end of the niche.
function windlass(s: SiteTool) {
  const centre: V = [-73, 29.53, 14.55];
  s.box([-73, 26.74, 14.48], [28.89, 1.56, 27.71], black, 0.71);
  s.box([-60.54, 26.95, 13.47], [10.08, 1.17, 21.16], hard, 0.43);
  for (const d of signs) {
    s.box([-73 + d * 13.79, 27.71, 14.22], [1.49, 1.87, 27.72], oxide, 0.26);
  }
  s.box([-71, 28.75, 1.57], [33.76, 5.8, 3.14], rolled, 0.24);
  for (let i = 0; i < 6; i++) bolt(s, [-85.62 + i * 5.81, 31.58, 1.38], 'front', 0.59, bright);
  s.tube(
    [
      [-61.47, 27.31, 4.11],
      [-61.47, 27.31, 23.8],
    ],
    2.04,
    steel,
    12,
  );
  for (const h of [4.06, 22.56]) {
    s.tube(
      [
        [-61.47, 27.31, h],
        [-61.47, 27.31, h + 0.91],
      ],
      2.73,
      rolled,
      14,
    );
  }
  // Model the wrapped wire as a continuous helix, with no overlapping disks.
  const wire: V[] = [];
  for (let i = 0; i <= 228; i++) {
    const a = (turns * i) / 12;
    wire.push([-61.47 + 2.1 * Math.cos(a), 27.31 + 2.1 * Math.sin(a), 5.32 + i * 0.073]);
  }
  s.tube(wire, 0.394, ['rope', 0x766051], 5);
  const rim: V = [-73, 27.73, 14.55];
  lathe(
    s,
    rim,
    'front',
    [
      [8.72, -0.76],
      [10.86, -0.58],
      [10.84, 0.13],
      [8.71, 0.14],
    ],
    patina,
    32,
  );
  wheel(s, centre, 'front', 13.4, 8, brass);
  lathe(
    s,
    centre,
    'front',
    [
      [11.37, 0.05],
      [11.58, 0.11],
      [11.78, 0.046],
      [11.76, -0.16],
    ],
    rubbed,
    32,
  );
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * turns) / 8;
    bolt(s, [-73 + Math.cos(a) * 12.1, 29.54, 14.55 + Math.sin(a) * 12.1], 'front', 0.346, bright);
  }
  // On the far face the spindle sits behind a removable fluted inspection door.
  s.box([-73, -27.36, 14.17], [26.42, 2.26, 21.65], hard, 0.42);
  for (let i = 0; i < 7; i++) {
    const h = 5.62 + i * 2.84;
    s.box([-73, -28.74, h], [24.01, 1.2, 1.42], rolled, 0.17);
    s.box([-73, -29.19, h + 0.66], [23.94, 0.47, 0.28], worn, 0.076);
    for (const x of [-83.62, -62.38]) bolt(s, [x, -29.28, h], 'back', 0.37, steel);
  }
  for (const x of [-85.33, -60.67]) {
    s.box([x, -28.75, 14.13], [1.24, 1.87, 22.76], oxide, 0.19);
    for (const h of [6.49, 19.83])
      s.tube(
        [
          [x, -29.79, h - 1.03],
          [x, -29.79, h + 1.07],
        ],
        0.66,
        brass,
        8,
      );
  }
}

// Hollow heat deflectors. The face pitches away from the wall towards the
// foot of each leaf. Shortened outer corners interrupt the reflected stripe.
function vane(s: SiteTool, i: number) {
  const x = 61 + 8 * i;
  const h = rise(x);
  const blade = (t: number, w: number, z: number): V => {
    const curl = Math.sin(Math.PI * t);
    const top = h - 2.52 + 2.44 * w;
    const low = 10.16 - 0.88 * w;
    const nick = i === 2 && t > 0.9 && w > 0.57 ? 1.47 : 0;
    return [
      x + 3.06 * (1 - t) + w * (3.2 + 0.65 * (1 - t)) - 2.4 * curl,
      28.26 + (1 - t) * 1.94 + 1.12 * curl + 0.58 * w * w + z,
      low + (top - low) * t - nick,
    ];
  };
  const segment = (t: number, w: number) => [blade(t, w, -0.58), blade(t, w, 0)];
  const steps = [-1, -0.78, -0.3, 0.25, 0.61, 1];
  for (let k = 1; k <= 7; k++) {
    for (let j = 1; j < steps.length; j++) {
      const a = steps[j - 1]!,
        b = steps[j]!;
      const p = k === 1 || k === 7 ? glaze(i, k) : glaze(i + 19, 2);
      const band = (w: number) => [...segment((k - 1) / 7, w), ...segment(k / 7, w).reverse()];
      cast(s, [band(a), band(b)], p, false);
    }
    for (const edge of signs) join(s, segment((k - 1) / 7, edge), segment(k / 7, edge), worn, false);
  }
  for (const d of signs) {
    const t = d === 1 ? 1 : 0;
    for (let j = 1; j < steps.length; j++)
      join(s, segment(t, steps[j - 1]!), segment(t, steps[j]!), d === 1 ? glaze(i, 6) : worn, false);
    const rib = Array.from({ length: 8 }, (_, k) => blade(k / 7, d, -0.52));
    s.tube(rib, 0.32, rolled, 6);
    s.tube([blade(0.14, d * 0.71, -0.43), blade(0.14, d * 0.71, 0.16)], 0.31, patina, 7);
  }
  const split: V[] = [
    [1, 0.25],
    [0.881, 0.07],
    [0.857, 0.22],
    [0.73, 0.1],
    [0.64, 0.44],
  ].map(([t, w]) => blade(t!, w!, 0));
  s.tube(split, [0.09, 0.11, 0.075, 0.05, 0.01], oxide, 4);
}

function exhaust(s: SiteTool) {
  for (const side of signs) {
    const face = side > 0 ? 'front' : 'back';
    s.box([75.52, side * 26.51, 12.38], [35.77, 1.83, 14.57], black, 0.28);
    for (let i = 0; i < 6; i++) {
      const h = 6.72 + i * 2.31;
      s.box([75.52, side * 27.8, h], [35.41, 1.31, 1.16], rolled, 0.16);
      s.box([75.52, side * 28.34, h + 0.42], [35, 0.42, 0.39], worn, 0.074);
    }
    s.box([75.38, side * 28.08, 5.55], [36.19, 2.91, 1.76], oxide, 0.18);
    for (let i = 0; i < 5; i++) {
      const x = 58.2 + i * 8.6;
      s.beam([x, side * 28.63, 5.53], [x - 0.72, side * 27.16, rise(x) - 4.21], 1.57, 1.32, hard, 0.21);
      bolt(s, [x, side * 29.47, 5.53], face, 0.43, bright);
      if (i === 4) continue;
      const u = 61 + i * 8;
      if (side > 0) {
        s.beam([u, 26.8, 9.42], [u + 3.29, 29.55, 11.48], 1.22, 1.59, rolled, 0.13);
        vane(s, i);
        if (i === 0 || i === 2) {
          coal(s, [u + 0.51, 26.72, rise(u) + 8.8], 0.78, i + 3);
          coal(s, [u + 2.35, 26.53, rise(u) + 10.3], 0.44, i);
        }
      } else {
        s.beam([u + 3.58, -28.54, 7.26], [u + 2, -27.08, rise(u) - 5.22], 1.63, 1.96, oxide, 0.11);
        for (let j = 0; j < 3; j++)
          bolt(s, [u + 3.48 - j * 0.31, -29.35 + j * 0.35, 8.6 + j * 3.6], face, 0.36, steel);
      }
    }
  }
}

function guard(s: SiteTool, side: number) {
  const face = side === 1 ? 'front' : 'back';
  const at = (u: number, v: number, d: number): V => [u, side * v, rise(u) + d];
  for (const end of signs) {
    const nose = 48 * end;
    s.beam(at(nose, 26.63, 5.22), at(end * 136, 26.63, 5.22), 1.59, 1.39, rolled, 0.18);
    s.beam(at(nose, 26.63, 5.91), at(end * 136, 26.63, 5.91), 1.31, 0.23, steel, 0.061);
    for (let i = 0; i < 10; i++) {
      const u = end * (48 + 8.8 * i),
        next = u + end * 8.8;
      const h = i % 2 ? 5.21 : 0;
      s.beam(at(u, 26.63, h), at(next, 26.63, 5.21 - h), 1.17, 0.93, worn, 0.09);
      s.box(at(u, 27.45, h), [2.01, 0.73, 1.61], oxide, 0.13);
      bolt(s, at(u, 27.79, h), face, 0.39, bright);
    }
    for (const u of [nose, end * 136]) {
      s.box(at(u, 26.66, 2.38), [1.72, 2.04, 6.42], hard, 0.13);
      s.box(at(u, 26.66, 0.23), [3.16, 2.51, 2.02], rolled, 0.2);
      bolt(s, at(u, 27.9, 0.31), face, 0.45, rubbed);
    }
    s.box(at(end * 30, 26.64, 0.51), [35.69, 2.64, 1.89], rolled, 0.155);
    for (const u of [15, 27, 39]) bolt(s, at(end * u, 26.64, 1.44), 'top', 0.46, bright);
  }
  const u = side === 1 ? 69 : -90;
  s.tube([at(u, 26.64, -1), at(u, 26.64, 3.19), at(u, 26.64, 18.59)], [0.9, 0.74, 0.45], hard, 9);
  for (const h of [1.24, 5.43, 12.96, 17.52])
    s.tube([at(u, 26.64, h), at(u, 26.64, h + 0.63)], h < 6 ? 1.08 : 0.69, brass, 9);
  s.oval(at(u, 26.64, 18.43), [0.74, 0.74, 0.81], rubbed, 10, 6);
  const length = side === 1 ? 19 : 22;
  // Both pennants follow the prevailing updraft. The east tail falls along
  // the slope, staying inside the same low sight envelope as the west tail.
  pennant(s, at(u, 26.63, 15.46), length, 4.61, side === 1 ? -10.96 : -0.51, side * 0.8);
}

export function bridge(frame: SiteTool, deck: SiteTool) {
  walkway(deck);
  for (const end of signs) {
    abutment(frame, end);
    guard(deck, end);
  }
  windlass(frame);
  exhaust(frame);
}
