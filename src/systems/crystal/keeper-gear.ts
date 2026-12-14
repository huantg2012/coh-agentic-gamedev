import * as T from 'three';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { Fittings, aged, brass, crimson, iron, leather, oxide, thread, welt } from './fittings';

/** Convert the near-view prop to the keeper's metre-scale hand socket. */
export function fitKeeperGrip(handle: T.Group) {
  handle.scale.set(0.237, 0.341, 0.237);
  handle.position.x = 0.08 * handle.scale.x;
  return handle;
}

export function carriedBar(parent: T.Group, skin: T.Material) {
  const crown: [number, number, number] = [-0.228, 1.402, 0];
  const contact = new T.Object3D();
  contact.name = 'GripContact';
  contact.position.set(...crown);
  parent.add(contact);
  const p = new Fittings();
  p.line(
    [
      [-0.08, -0.51, 0],
      [-0.08, 0, 0],
      [-0.08, 0.9, 0],
      [-0.08, 1.22, 0],
      [-0.124, 1.35, 0],
      crown,
      [-0.345, 1.361, 0],
      [-0.421, 1.253, 0],
    ],
    [0.037, 0.049, 0.05, 0.05, 0.051, 0.051, 0.048, 0.052, 0.061],
    0x9b402b,
    0.43,
    73,
    10,
  );
  p.line(
    [
      [-0.08, 1.105, 0],
      [-0.08, 1.224, 0],
      [-0.129, 1.355, 0],
      [-0.231, 1.401, 0],
      [-0.343, 1.363, 0],
      [-0.424, 1.244, 0],
    ],
    [0.049, 0.055, 0.056, 0.055, 0.063],
    iron,
    0.56,
    36,
    10,
  );
  for (const sign of [-1, 1]) {
    p.line(
      [
        [-0.38, 1.315, 0.023 * sign],
        [-0.426, 1.242, 0.027 * sign],
        [-0.451, 1.172, 0.031 * sign],
        [-0.462, 1.113, 0.031 * sign],
      ],
      [0.042, 0.041, 0.027, 0.006],
      0x677575,
      0.64,
      10,
      7,
    );
  }
  p.turned(
    [
      [0, -0.529],
      [0.04, -0.52],
      [0.066, -0.43],
      [0.065, 0.25],
      [0.05, 0.31],
    ],
    welt,
    0,
    [-0.08, 0, 0],
    [0, 0, 0],
    12,
  );
  for (let i = 0; i < 11; i++) {
    p.turned(
      [
        [0.06, -0.033],
        [0.069, -0.03],
        [0.068, 0.023],
        [0.061, 0.03],
      ],
      i % 3 === 2 ? leather : 0x52352b,
      0.03,
      [-0.08, -0.389 + i * 0.06, 0],
      [0.02, 0, 0.171],
      12,
    );
  }
  p.turned(
    [
      [0.06, -0.039],
      [0.068, -0.037],
      [0.068, -0.023],
      [0.061, -0.019],
      [0.061, 0.031],
      [0.068, 0.041],
      [0.068, 0.063],
      [0.048, 0.064],
    ],
    brass,
    0.61,
    [-0.08, 0.256, 0],
  );
  p.turned(
    [
      [0.051, -0.015],
      [0.055, -0.012],
      [0.055, 0.021],
      [0.049, 0.024],
    ],
    aged,
    0.46,
    [-0.08, 1.122, 0],
    [0.1, 0, 0.18],
    10,
  );
  p.line(
    [
      [-0.12, 0.27, 0.046],
      [-0.136, 0.347, 0.043],
      [-0.113, 0.36, 0.063],
      [-0.044, 0.367, 0.049],
      [-0.029, 0.328, -0.034],
      [-0.127, 0.322, -0.046],
      [-0.146, 0.295, 0.014],
    ],
    0.011,
    welt,
  );
  p.mount(parent, skin);
  const binding = new Fittings();
  binding.turned(
    [
      [0.045, -0.063],
      [0.059, -0.056],
      [0.056, 0.03],
      [0.049, 0.036],
    ],
    0xffffff,
    0,
    [-0.08, 0.38, 0],
    [0.013, 0, 0.056],
    11,
  );
  binding.line(
    [
      [-0.114, 0.379, 0.047],
      [-0.146, 0.361, 0.023],
      [-0.164, 0.316, 0.025],
      [-0.193, 0.27, 0.044],
    ],
    [0.023, 0.02, 0.014, 0.004],
    0xb4a692,
  );
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83 });
  binding.mount(parent, cloth);
  let current: string | null = null;
  return (id: string | null) => {
    if (id === current) return;
    current = id;
    const def = id && WEAPON_DATA[id];
    const variant = def ? def.variant : 'standard';
    cloth.color.setHex(variant === 'light' ? thread : variant === 'resistant' ? oxide : crimson);
    if (def) cloth.color.multiplyScalar(0.87 + 0.14 * def.qualityRank);
  };
}
