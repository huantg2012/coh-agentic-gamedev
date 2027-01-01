import type { P, SiteTool, V } from '../design';
import { add, noise, tau, rosette } from './fibres';

export const bronze: P = ['bronze', 0x9c5934],
  rust: P = ['bronze', 0x73442b],
  worn: P = ['bronze', 0xc58551];
export const patina: P = ['bronze', 0x37655b],
  black: P = ['iron', 0x1a2227],
  iron: P = ['iron', 0x4e5151];
export const ivory: P = ['ceramic', 0xe9d4ad],
  oxide: P = ['ceramic', 0xad4126],
  tar: P = ['wood', 0x282020];
export const timber: P = ['wood', 0x604231],
  oak: P = ['wood', 0x795b42];
export const concrete: P = ['stone', 0x857668],
  earth: P = ['stone', 0x554e41];

/** Socket opening normal to V with an actual recessed barrel. */
export function socket(s: SiteTool, at: V, r: number, side: number, cap: P = black, bolts = 8) {
  const ahead: V = [0, side, 0];
  const p = (k: number) => add(at, ahead, r * k);
  s.tube([p(-0.12), p(0.09)], r * 1.08, rust, 20);
  s.tube([p(0.09), p(0.26)], r * 0.84, patina, 18, false);
  s.tube([p(0.08), p(0.1)], 0.846 * r, cap, 18);
  s.ring(p(0.29), 'v', r * 0.81, r * 0.115, bronze, 20, 6);
  s.ring(p(0.29), 'v', r * 0.72, r * 0.037, worn, 20, 4);
  for (let i = 0; i < bolts; i++) {
    const a = (tau * i) / bolts + 0.14;
    const offset: V = [Math.sin(a) * r * 0.966, 0, Math.cos(a) * r * 0.966];
    s.tube([add(p(0.07), offset), add(p(0.159), offset)], 0.074 * r, i % 2 ? worn : iron, 6);
  }
}

export function floodScale(s: SiteTool, at: V, len: number, width: number, step: number) {
  const [x, y, z] = at;
  s.box([x, y - 0.53, z + len / 2], [width + 0.74, 1.28, len + 0.51], black, 0.16);
  const count = Math.round(len / step);
  for (let i = 0; i < 3; i++) {
    const h = len / 3;
    s.box([x, y + 0.13, z + h * (i + 0.5)], [width, 0.54, h - 0.08], ivory, 0.09);
    s.box([x + width * 0.306, y + 0.42, z + h * (i + 0.5)], [width * 0.23, 0.095, h - 0.12], oxide, 0.031);
    for (let j = 0; j < 5; j++) {
      const t = noise(j * 10.33 + i * 4.82);
      const a = z + h * (i + 0.09 + 0.8 * noise(i * 99 + j * 2.12));
      s.tri(
        [x + width * 0.427, y + 0.48, a],
        [x + width * (0.37 - 0.18 * t), y + 0.48, a + 0.35],
        [x + width * 0.43, y + 0.48, a + 0.83 * t],
        ivory,
      );
    }
  }
  for (let i = 0; i < count; i++) {
    const length = width * (i % 4 === 0 ? 0.58 : i % 2 ? 0.256 : 0.41);
    const k = z + ((i + 0.5) * len) / count;
    s.box(
      [x - width * 0.49 + length * 0.5, y + 0.425, k],
      [length, 0.19, i % 4 ? 0.35 : 0.62],
      i % 8 === 0 ? oxide : black,
    );
    if (i % 4 === 0) {
      s.tube(
        [
          [x + width * 0.298, y + 0.46, k],
          [x + width * 0.298, y + 0.57, k],
        ],
        0.28,
        iron,
        6,
      );
      s.box([x + width * 0.065, y + 0.444, k + 0.5], [0.23, 0.086, 0.88], black);
    }
  }
  for (const sign of [-1, 1])
    s.box([x + sign * (width * 0.5 + 0.19), y + 0.2, z + len / 2], [0.37, 0.95, len + 0.27], rust, 0.062);
}

/** A swan-necked return. The bloom and worn edge break the hard bands
 * where wet roots touch the old brass socket. */
export function overflow(s: SiteTool, x: number, y: number, z: number, side: number, r: number) {
  const mount: V = [x, y, z],
    elbow: V[] = [];
  socket(s, mount, r * 1.46, side);
  for (let j = 0; j <= 6; j++) {
    const a = (j * Math.PI) / 12;
    elbow.push([x, y + side * r * (0.5 + 1.26 * Math.sin(a)), z - r * 1.26 * (1 - Math.cos(a))]);
  }
  const v = y + side * r * 1.76;
  elbow.push([x, v, 0.06]);
  s.tube(elbow, r, bronze, 14);
  s.ring([x, y + side * r * 0.68, z], 'v', r, 0.105 * r, worn, 16, 5);
  for (const h of [z - r * 1.5, r * 0.52]) {
    s.tube(
      [
        [x, v, h - r * 0.13],
        [x, v, h + r * 0.13],
      ],
      1.095 * r,
      rust,
      14,
    );
    s.ring([x, v, h + r * 0.13], 'h', 1.04 * r, 0.079 * r, worn, 16, 4);
    s.box([x + r * 1.11, v, h], [r * 0.44, r * 0.35, r * 0.49], bronze, 0.07);
    s.tube(
      [
        [x + r * 1.17, v - r * 0.25, h],
        [x + r * 1.17, v + r * 0.25, h],
      ],
      r * 0.103,
      iron,
      6,
    );
  }
  rosette(s, [x - r * 0.82, v, r * 0.72], r * 0.47, 23, side);
}

export function instrument(s: SiteTool, at: V, r: number) {
  const [x, y, z] = at;
  const radial = (a: number, k: number, d: number): V => [
    x + r * k * Math.sin(a),
    y + r * d,
    z + r * k * Math.cos(a),
  ];
  s.tube(
    [
      [x, y - r * 0.33, z],
      [x, y, z],
    ],
    r,
    patina,
    24,
  );
  s.ring(at, 'v', r * 0.934, r * 0.1, bronze, 24, 6);
  s.tube(
    [
      [x, y, z],
      [x, y + r * 0.05, z],
    ],
    r * 0.856,
    ivory,
    24,
  );
  for (let i = 0; i < 21; i++) {
    const a = ((i - 10) * Math.PI) / 14;
    s.beam(
      radial(a, i % 5 ? 0.66 : 0.54, 0.067),
      radial(a, 0.803, 0.067),
      r * 0.032,
      r * 0.033,
      i > 16 ? oxide : black,
    );
  }
  s.beam(radial(-1.07, -0.25, 0.098), radial(-1.07, 0.71, 0.098), 0.108, 0.108, black);
  s.tube([at, [x, y + r * 0.17, z]], 0.127 * r, bronze, 10);
  s.ring([x, y + r * 0.078, z], 'v', r * 0.856, r * 0.034, worn, 22, 4);
  s.beam(radial(0.39, 0.86, 0.064), radial(1.66, 0.21, 0.064), 0.047, 0.045, rust);
  s.beam(radial(1.66, 0.21, 0.064), radial(2.38, 0.845, 0.064), 0.034, 0.033, iron);
}
