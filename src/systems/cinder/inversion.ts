import * as T from 'three';
import { Sculpture, patina, type P } from '../rift-sky/sculpture';
import type { Vector2 } from '@/types/game-types';

/** A near hoist frames the same first crossing in all three grades.
 * Pin both cable endpoints. The middle section is pulled up by the draft
 * before the whole line inverts. All members clear the walking surface. */
export function inversion(
  scene: T.Scene,
  spawn: Vector2,
  grade: number,
  skip: T.BufferGeometry,
  iron: T.Material,
  kiln: { wall: T.BufferGeometry; frame: T.BufferGeometry; coals: T.BufferGeometry },
  brick: T.Material,
  clay: T.Material,
  flame: T.Material,
) {
  const metal = 0x352526,
    ore = 0x9e4928;
  const { surface, pulse } = patina(0xffb17d, grade > 0 ? 0x57271d : 0x66564e, 0.00176);
  const sky = new Sculpture(368);
  const line = new T.Group();
  scene.add(line);
  line.position.set(spawn.x + 225, 0, spawn.y);
  const high = grade === 1;
  const sway: { mesh: T.Mesh; angle: number; phase: number }[] = [];
  const at = (u: number, rail = 0): P => {
    const span = Math.sin(u * Math.PI);
    const lift = high ? 37 * span : grade ? 37 * Math.sin(u * 3 * Math.PI + 0.12) * span : -27 * span;
    return [36 * (u - 0.5) + rail * 6, 108 + lift + rail * 5, (u - 0.5) * 770];
  };
  for (let i = 0; i < 100; i++)
    for (let k = 0; k < 2; k++)
      sky.rod(at(i / 100, k), at((i + 1) / 100, k), k ? 0.28 : 0.53, metal, 0, undefined, 4);
  for (let i = 0; i < 10; i++) {
    const u = 0.074 + i * 0.096;
    const cart = new T.Mesh(skip, iron);
    cart.position.set(...at(u));
    cart.name = '倒灰窑场 · 轨道吊斗';
    cart.scale.setScalar(1.42 + (i % 3) * 0.15);
    cart.rotation.order = 'YXZ';
    cart.rotation.y = Math.PI / 2;
    const angle = high ? Math.PI : grade ? Math.cos(u * 3 * Math.PI + 0.36) * 1.19 : 0;
    line.add(cart);
    sway.push({ mesh: cart, angle, phase: i * 1.62 });
  }
  for (const u of [0, 1]) {
    const [x, y, z] = at(u);
    // A second rig suspends each end far above the observation band.
    for (const sign of [-1, 1]) {
      sky.rod([x + 3, y + 1, z], [x + sign * 73, 330, z + sign * 41], 1.14, metal);
      sky.rod([x + 3, y, z], [x + sign * 18, y + 14, z], 1.71, ore);
    }
    sky.hoop([x, y, z], 9, 9, 1.6, metal, 0, 'zy', 18);
  }
  if (grade > 0) {
    for (let j = 0; j < (high ? 204 : 86); j++) {
      const sign = j % 2 ? 1 : -1,
        a = sky.rand() * 6.28,
        k = sky.rand(),
        size = sky.rand() * 3 + 0.62;
      const z = sign * (132 + 67 * Math.cos(a) + k * 53);
      const x = 78 + Math.sin(a) * 62;
      sky.brick(
        [x, 48 + k * 117, z],
        [size * 2.5, size, size * 1.35],
        a,
        j % 6 ? metal : ore,
        j % 9 === 0 ? 0.73 : 0,
        a + k * 3,
      );
    }
  }
  sky.mesh(line, surface, '倒灰窑场 · 索道');
  const floats: { root: T.Group; y: number; phase: number }[] = [];
  if (high) {
    const lip = new Sculpture(104);
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        const x = j === 0 ? 284 : 477,
          z = sign * (j ? 126 : 179);
        const size = j ? 1.19 : 1.32,
          y = (j ? 113 : 77) + size * 123 + (sign === 1 ? 9 : 0);
        const suspended = new T.Group();
        suspended.position.set(spawn.x + x, y, spawn.y + z);
        suspended.rotation.set(0, sign * 0.61, Math.PI + sign * 0.073, 'YXZ');
        suspended.scale.setScalar(size);
        suspended.name = '倒灰窑场 · 倒悬砖窑';
        scene.add(suspended);
        suspended.add(
          new T.Mesh(kiln.wall, brick),
          new T.Mesh(kiln.frame, clay),
          new T.Mesh(kiln.coals, flame),
        );
        if (sign === -1 && !j) {
          lip.hoop([0, 123.3, 0], 19, 19, 1.23, 0xff5d15, 1.74, 'xz', 32);
          lip.hoop([0, 121, 0], 16, 16, 1.84, 0xffb04e, 1.47, 'xz', 32);
          for (let i = 0; i < 21; i++) {
            const a = i * 2.39996;
            lip.rod(
              [Math.cos(a) * 18, 120, Math.sin(a) * 18],
              [Math.cos(a) * 19, 126 + lip.rand() * 9, Math.sin(a) * 19],
              0.62,
              0xe74a0c,
              0.28,
              0.09,
              5,
            );
          }
        }
        lip.mesh(suspended, surface, '窑口余火');
        floats.push({ root: suspended, y, phase: j * 2.4 + sign });
      }
    }
  }
  return (t: number) => {
    pulse.value = 0.14 + 0.08 * Math.sin(t * 5.3);
    for (const { mesh, phase, angle } of sway)
      mesh.rotation.z = angle + Math.sin(t * (0.76 + grade) + phase) * (0.085 + grade * 0.24);
    for (const { root, y, phase } of floats) {
      root.position.y = y + Math.sin(t * 0.39 + phase) * 5.8;
      root.rotation.x = 0.061 * Math.cos(t * 0.25 + phase);
    }
  };
}
