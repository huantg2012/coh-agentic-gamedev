import type { P, SiteTool, V } from '../../../../../src/systems/crystal/sites/design';
import { join, turns, variation } from '../../../../../src/systems/crystal/sites/kilns/ironwork';

export const signs = [-1, 1] as const;
export const rolled: P = ['iron', 0x493c35];
export const patina: P = ['bronze', 0x695745];
export const worn: P = ['iron', 0x965438];
export const rubbed: P = ['bronze', 0xc08c4e];
export const oxide: P = ['iron', 0x713524];
export const hard: P = ['iron', 0x353334];
export const bright: P = ['iron', 0xa48e76];
export const carbon: P = ['coal', 0x211e22];

export function glaze(i: number, j: number): P {
  const clays = [0xe3c59a, 0xdac09e, 0xe7ceb0, 0xc39069, 0xceb088, 0xe2be94];
  return ['ceramic', clays[Math.floor(clays.length * variation(i, j))]!];
}

// Crushed coal splits along facets. Bind the top and bottom planes to the
// requested radius so individual pieces fit around a chipped lip.
export function coal(s: SiteTool, [x, y, z]: V, r: number, seed: number) {
  const n = 5 + (seed % 3);
  const t = variation(seed, 1) * turns;
  const band = (row: number, k: number, h: number, delta: number): V[] =>
    Array.from({ length: n }, (_, i) => {
      const a = t + ((i + variation(i, seed) * 0.27 + delta) * turns) / n;
      const size = r * k * (0.68 + 0.32 * variation(row * 17 + seed, i));
      return [
        x + Math.cos(a) * size,
        y + Math.sin(a) * size * 0.92,
        z + r * (h + 0.16 * variation(seed + row, i)),
      ];
    });
  const bottom = band(1, 0.68, -0.77, -0.1),
    centre = band(2, 1.08, -0.07, 0),
    top = band(3, 0.76, 0.41, 0.17);
  join(s, bottom, centre, carbon);
  join(s, centre, top, ['coal', seed % 2 ? 0x312d2d : 0x28262a]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s.tri(bottom[i]!, bottom[j]!, [x, y, z - 0.81 * r], carbon);
    s.tri(
      top[i]!,
      top[j]!,
      [x + 0.14 * r, y - 0.1 * r, z + 0.82 * r],
      ['coal', variation(i, seed) > 0.85 ? 0x514641 : 0x3a3538],
    );
  }
}
