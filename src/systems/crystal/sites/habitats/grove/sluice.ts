import type { P, SiteTool, V } from '@/systems/crystal/sites/design';
import {
  bronze,
  black,
  iron,
  rust,
  worn,
  patina,
  socket,
  floodScale,
} from '@/systems/crystal/sites/grove/waterworks';
import { add, mix, rosette, noise, spline, tau, vine, bone, wet } from '@/systems/crystal/sites/grove/fibres';

function flange(s: SiteTool, at: V, r: number) {
  const [x, y, z] = at;
  s.tube(
    [
      [x, y, z - 0.48],
      [x, y, z + 0.48],
    ],
    r * 1.28,
    rust,
    18,
  );
  s.ring([x, y, z + 0.4], 'h', r * 1.24, 0.225, worn, 20, 5);
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8,
      p: V = [x + r * 1.1 * Math.sin(a), y + r * 1.1 * Math.cos(a), z + 0.37];
    s.tube([p, add(p, [0, 0, 0.42])], 0.26, i % 2 ? iron : patina, 6);
  }
}

function strainer(s: SiteTool) {
  // Bolted swan-neck outlet, with the iron basket still catching debris.
  const x = -6.59,
    v = 12.17,
    h = 32.7;
  s.box([x, 9.12, h], [9.44, 5.87, 14.87], ['stone', 0x756f60], 0.67);
  socket(s, [x, v, h], 4.21, 1);
  const elbows: V[] = [[x, v + 0.3, h]];
  for (let j = 0; j <= 10; j++) {
    const a = (j * Math.PI) / 20;
    elbows.push([x, v + 1.58 + 3.27 * Math.sin(a), h - 3.27 * (1 - Math.cos(a))]);
  }
  const y = v + 4.85;
  elbows.push([x, y, 24.53]);
  s.tube(elbows, 2.67, bronze, 21);
  s.ring([x, v + 1.65, h], 'v', 2.76, 0.37, patina, 18, 5);
  const colours: P[] = [patina, iron, rust, worn, patina];
  for (let i = 0; i < 16; i++) {
    const k = (tau * i) / 16,
      f = 0.61 + noise(i * 23.12) * 0.3;
    const pt = (t: number, a: number, r: number): V => [
      x + r * Math.sin(a),
      v + 1.58 + (3.27 + r * Math.cos(a)) * Math.sin(t),
      h - 3.27 + (3.27 + r * Math.cos(a)) * Math.cos(t),
    ];
    const a = noise(i * 8.67) * 1.11;
    s.tri(
      pt(a, k, 2.72),
      pt(a + 0.79 * f, k + 0.21, 2.72),
      pt(a + 0.76 * f, k - 0.06, 2.69),
      colours[i % 5]!,
    );
  }
  flange(s, [x, y, 25.13], 2.71);
  s.tube(
    [
      [x, y, 24.72],
      [x, y, 21.38],
    ],
    [2.6, 1.82],
    black,
    12,
  );
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const through = (t: number): V => [
      x + 3.05 * Math.sin(a) * Math.cos(t),
      y + 3.05 * Math.cos(a) * Math.cos(t),
      24.6 - 5.33 * Math.sin(t),
    ];
    const strand = Array.from({ length: 7 }, (_, j) => through((j * Math.PI) / 12));
    if (i === 2) strand.length = 4;
    s.tube(strand, 0.28, i % 3 ? bronze : patina, 6);
  }
  s.ring([x, y, 22.58], 'h', 2.78, 0.255, rust, 16, 5);
  s.ring([x, y, 19.82], 'h', 1.53, 0.31, worn, 14, 5);
  // Scraps of baleen and weed caught beneath the grate.
  for (let j = 0; j < 9; j++) {
    const p: V = [x + noise(4 + j) * 3.5 - 1.75, y + noise(1 + j) * 3, 22.23];
    const t = 5 * noise(8.78 * j);
    s.tube(
      [p, add(p, [0.41, 0.32, -2]), add(p, [0.75, -0.54, -2 - t])],
      [0.26, 0.17, 0.04],
      j % 3 ? wet : bone,
      4,
    );
  }
}

function back(s: SiteTool) {
  const v = -81.46;
  const c: V = [-19, v, 30.1];
  socket(s, c, 11.68, -1, black, 11);
  for (let j = -3; j <= 3; j++) {
    const d = j * 2.44,
      w = Math.sqrt(8.97 ** 2 - d * d);
    s.beam(
      add(c, [-w, -1.88, d - 0.29]),
      add(c, [w, -1.88, d - 0.29]),
      1.89,
      0.54,
      j % 2 ? bronze : patina,
      0.08,
    );
    s.beam(add(c, [-w, -2.46, d + 0.12]), add(c, [w, -2.46, d + 0.12]), 0.52, 0.32, worn, 0.04);
  }
  for (const sign of [-1, 1]) s.box(add(c, [sign * 3.11, -1.28, 0]), [0.65, 0.67, 16.71], iron, 0.1);
  socket(s, [7.7, v, 43], 4.94, -1);
  const elbow: V[] = [
    [7.7, v - 1.1, 43],
    [7.7, v - 4, 42.67],
    [7.7, v - 5.46, 40.31],
    [7.7, v - 5.46, 23.7],
    [6.3, v - 5.46, 20.2],
    [3.17, v - 5.46, 18.9],
    [-9.71, v - 5.46, 18.9],
    [-13.1, v - 5.46, 17.4],
    [-14.38, v - 5.46, 14.8],
    [-14.38, v - 5.46, 8],
    [-14.38, v - 3.54, 4],
    [-14.38, v + 1, 4],
  ];
  s.tube(spline(elbow, 4), 3.22, bronze, 15);
  flange(s, [7.7, v - 5.46, 27], 3.2);
  flange(s, [-14.38, v - 5.46, 11.87], 3.2);
  for (let i = 0; i < 3; i++) {
    const p: V = i === 2 ? [-14.4, v - 5.46, 9.8] : [7.7, v - 5.46, 31 + 7 * i];
    s.box(add(p, [0, 4.6, 0]), [9.24, 4.84, 1.69], iron, 0.26);
    s.ring(p, 'h', 3.28, 0.51, i === 0 ? worn : rust, 17, 5);
    for (let side of [-1, 1])
      s.tube([add(p, [side * 4.1, 1.8, 0]), add(p, [side * 4.1, 2.9, 0])], 0.46, patina, 6);
  }
}

function clamps(s: SiteTool) {
  for (let i = 0; i < 5; i++) {
    const k = 46.7 + i * 11.43;
    const v = -79 + 11.68 * i;
    const p: V = [24.4, v, 21 + 6.3 * noise(k)];
    const q = add(p, [0, -1, 13.9]);
    s.beam(p, q, 2.34, 1.09, patina, 0.29);
    for (let j = 0; j < 2; j++) {
      const t = mix(p, q, 0.09 + 0.82 * j);
      s.ring(t, 'u', 1.34, 0.31, bronze, 11, 5);
      s.tube([add(t, [-0.26, 0, 0]), add(t, [1.32, 0, 0])], 0.75, iron, 6);
    }
    if (i % 2 === 0) {
      const a = add(p, [0, 2, -4]);
      rosette(s, a, 1.53, k, 1, 7.17);
      vine(s, [a, add(p, [1, 0.74, 1]), add(q, [0.36, 0, 2]), add(q, [-3, -4, 13])], 0.28, 1.24, 0.48, k, 2);
    }
  }
}

export function sluice(s: SiteTool) {
  floodScale(s, [3.04, 18.98, 0.4], 48, 8, 2);
  strainer(s);
  back(s);
  clamps(s);
}
