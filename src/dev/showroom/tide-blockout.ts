import * as T from 'three';
import { LAST_LIGHT_OBSTACLES } from '@/systems/last-light-layout';
import { course, contours, ground } from '@/systems/haven/tide-masonry';
import { box, group, hoop, drum, beam, weld, type XYZ } from '@/systems/haven/forge';

export function blockout() {
  const block = new T.Group();
  block.name = '潮钟泵堂 · 步行灰模';
  const clay = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.83, side: T.DoubleSide });
  const wall = clay(0x929aa1),
    walk = clay(0xd7d2c4),
    dark = clay(0x5d6c71),
    device = clay(0xb79779);
  ground(block, walk, true);
  for (const route of ['main', 'upper', 'west-ramp'] as const) {
    const path = contours[route];
    path.forEach((a, i) => {
      if ((route === 'main' && i === 6) || (route === 'upper' && i === 8)) return;
      const b = path[(i + 1) % path.length]!;
      if (a[1] !== b[1]) {
        const prism = new T.BufferGeometry();
        prism.setAttribute(
          'position',
          new T.Float32BufferAttribute([...a, ...b, ...(b[1] ? [b[0], 0, b[2]] : [a[0], 0, a[2]])], 3),
        );
        prism.computeVertexNormals();
        block.add(new T.Mesh(prism, wall));
        return;
      }
      if (route === 'west-ramp') return;
      const { p, len } = course(block, a, b);
      box(p, wall, 0, -(a[1] + 2.2) / 2, 0.065, len, a[1] + 2.2, 0.13);
    });
  }
  for (const o of LAST_LIGHT_OBSTACLES) {
    const [x1, z1, x2, z2] = o.bounds as [number, number, number, number];
    const p = group(block, ...(o.position as XYZ), o.yaw);
    if (o.kind === 'circle' || o.id === 'core') drum(p, device, 0, o.height / 2, 0, x2, o.height);
    else box(p, device, (x1 + x2) / 2, o.height / 2, (z1 + z2) / 2, x2 - x1, o.height, z2 - z1);
  }
  drum(block, dark, 3.14, 0, 0.98, 2.28, 0.022, undefined, 48);
  box(block, wall, 11.45, 1.55, -7.76, 6.56, 7.35, 2.71);
  box(block, dark, 11.45, 5.48, -7.25, 7.05, 0.19, 4.04).rotation.x = 0.23;
  drum(block, dark, 13.5, 6.61, -8.12, 0.49, 3.81, 0.32).rotation.z = -0.12;
  box(block, wall, 1.85, -0.015, -10.2, 9.25, 4.38, 2);
  hoop(block, dark, 1.85, 5.25, -10.2, 3.38, 0.18);
  for (let j = 0; j < 7; j++) {
    const radius = group(block, 1.85, 5.25, -10.2);
    radius.rotation.z = (j * Math.PI * 2) / 7;
    box(radius, dark, 1.74, 0, 0, 3.41, 0.31, 0.81);
  }
  box(block, dark, 1.85, 5.25, -8.78, 8.49, 0.44, 0.41);
  box(block, dark, 1.86, 3.47, -8.46, 0.68, 2.76, 0.75);
  for (const [x, z, h] of [
    [-11, -8.8, 4.59],
    [-2.35, -10.2, 5.25],
    [6.05, -10.2, 9.42],
    [15, -9.36, 8.54],
    [15, -5.21, 7.3],
    [15, -2.18, 6.4],
    [16.14, 0.92, 4.32],
  ] as const)
    box(block, wall, x, h / 2 - 1, z, x > 13 ? 0.41 : 1.02, h + 2, x > 13 ? 0.52 : 1.47);
  beam(block, dark, [6.05, 6.09, -10.2], [15, 8.54, -9.36], 0.63, 0.31);
  beam(block, dark, [15, 8.54, -9.36], [15, 6.4, -2.18], 0.35, 0.46);
  beam(block, dark, [15, 7.3, -5.21], [8.27, 7.97, -5.21], 0.68, 0.29);
  beam(block, dark, [6.05, 9.41, -10.2], [0.39, 9.41, -10.2], 0.44, 0.94);
  // Ruptured western span leaves the eclipse clear at shoulder height.
  for (const side of [-1, 1]) {
    const at = (a: number): XYZ => [
      -6.675 + 4.325 * side * Math.cos(a),
      4.59 + 5.22 * Math.sin(a),
      -9.5 - 0.7 * side * Math.cos(a),
    ];
    const n = side < 0 ? 6 : 8;
    for (let j = 0; j < n; j++) beam(block, wall, at(j * 0.1), at((j + 1) * 0.1), 0.38, 1.3);
  }
  return weld(block);
}
