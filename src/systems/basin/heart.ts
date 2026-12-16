import * as T from 'three';
import { Clay, sin, cos, TAU, paint, type Point } from '../cinder/craft';
import { drop } from './salvage';
import { randomStream } from '../crystal/forest';

// An exposed heart is the player's strike point. Leaves on the two
// shells curl away from the pearl to leave it visible at grazing angles.
export function mantle() {
  const g = new Clay();
  const random = randomStream(612);
  for (let k = 0; k < 11; k++) {
    const a = (k * TAU) / 11,
      long = k % 3 === 1;
    const h = (long ? 9.6 : 5.8) + random() * 1.83;
    const tilt = 1.91 + random() * 2.1;
    const p = (u: number, v: number): Point => {
      const edge = u * 2 - 1;
      const f = v * (1 - 0.27 * edge * edge * v);
      const reach = 0.93 + 1.76 * sin(f * 2) + tilt * f * f + 0.12 * sin(u * 24) - 0.62 * edge * edge;
      const angle = a + f * 0.26;
      const w = edge * (0.37 + sin(f * 2.31) * 1.09);
      return [
        reach * cos(angle) - w * sin(angle),
        f * h - 6.83 + 0.37 * cos(u * 19) * f,
        reach * sin(angle) + w * cos(angle),
      ];
    };
    let prev: number[] = [];
    for (let i = 0; i <= 7; i++) {
      const row: number[] = [];
      for (let j = 0; j <= 7; j++) {
        const f = i / 7,
          u = j / 7;
        const colour = paint(0x602636).lerp(paint(long ? 0xe86839 : 0xb34c3f), Math.min(1, 0.21 + f ** 1.45));
        colour.lerp(paint(0xffc296), j === 0 || j === 7 || i === 7 ? 0.62 : 0.062);
        row.push(g.point(p(u, f), paint(colour, 0.77 + 0.26 * cos(u * 20) + 0.17 * random()), u, f));
        if (i && j) g.face(prev[j - 1]!, row[j - 1]!, row[j]!, prev[j]!);
      }
      prev = row;
    }
    for (let j = 0; j < 4; j++) {
      const base = p(0.48 + 0.18 * random(), 0.42 + j * 0.153);
      drop(g, base, 0.28 + random() * 0.36, 0xd39573, 6, 0.86);
    }
  }
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.37,
    metalness: 0.23,
  });
  return new T.InstancedMesh(g.geometry(), m, 128);
}
