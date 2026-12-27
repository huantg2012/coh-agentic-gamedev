import * as T from 'three';
import { part, source, type ModelBank } from './models';
import { handScale } from './gear-hand';

export class HandLamp {
  readonly root = new T.Group();
  private readonly handleAngle: number;
  readonly cage: T.Object3D;
  private readonly wick: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly light = new T.PointLight(0xff9a37, 0.78, 1.42, 2);
  constructor(models: ModelBank) {
    this.root.name = 'lantern';
    const lamp = part(source(models, 'lantern').root, 'Lantern').clone(true);
    this.root.add(lamp);
    lamp.scale.setScalar(handScale);
    const { hold_x_mm: x, hold_y_mm: y, hold_angle: angle } = lamp.userData;
    if (![x, y, angle].every(Number.isFinite)) throw new Error('手提灯缺少握点');
    this.handleAngle = angle;
    lamp.position.set(-x, -y, 0).multiplyScalar(handScale * 0.001);
    this.cage = part(lamp, 'Cage');
    this.wick = part(lamp, 'Wick') as typeof this.wick;
    const glass = part(lamp, 'Glass') as typeof this.wick;
    this.wick.material = this.wick.material.clone();
    glass.material = glass.material.clone();
    glass.material.transparent = true;
    glass.material.depthWrite = false;
    glass.material.side = T.FrontSide;
    glass.material.emissiveIntensity = 1.35;
    glass.renderOrder = 4;
    this.light.position.copy(this.wick.position);
    this.light.position.y += 0.038;
    this.cage.add(this.light);
  }

  illuminate(amount: number) {
    this.light.distance = 1.42 + 1.39 * amount;
    this.light.intensity *= 1 + .87 * amount;
  }

  move(
    grip: T.Object3D,
    t: number,
    step: number,
    walk: number,
    retreat: number,
    tuck: number,
    reach: number,
    flinch: number,
    catchUp: number,
    death: number,
    swing = 0,
  ) {
    // The hand closes on the uphill part of the bow. Rotation around its
    // tangent lets the fingers take the weight without tilting the oil well.
    this.root.position.copy(grip.position);
    this.root.quaternion.copy(grip.quaternion);
    grip.rotateZ(this.handleAngle);
    grip.rotateX(
      -0.249 +
        0.043 * walk * Math.cos(step - 0.7) -
        0.015 * flinch +
        0.108 * reach -
        0.138 * retreat +
        0.252 * tuck,
    );
    this.cage.rotation.x =
      -0.699 +
      0.178 * walk * Math.cos(step - 1.68) +
      0.077 * retreat +
      0.239 * tuck +
      swing +
      0.208 * flinch -
      0.244 * catchUp +
      0.42 * Math.sin(death * Math.PI) -
      0.061 * reach +
      0.031 * Math.sin(2 * t - 0.5);
    const pulse = Math.sin(7 * t) + 0.43 * Math.sin(17 * t);
    this.wick.scale.set(1 - 0.041 * pulse, 1 + 0.076 * pulse, 1 + 0.038 * pulse);
    this.wick.rotation.z =
      0.061 * pulse - 0.11 * walk * Math.sin(step - 0.48) - 0.093 * flinch - 0.42 * swing;
    const light = 1 - T.MathUtils.smoothstep(death, 0.31, 0.74);
    this.wick.material.emissiveIntensity = (3.75 + 0.21 * pulse) * light;
    this.light.distance = 1.42;
    this.light.intensity = (0.79 + 0.059 * pulse) * light;
  }
}

/** Narrow ribbons of cold light from the forest canopy. A low-resolution
 * radiance field keeps the buckles and chipped enamel readable in the near pass.
 */
export function canopyReflection() {
  const w = 192,
    h = 96;
  const pixels = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = (x + 0.5) / w,
        v = (y + 0.5) / h;
      const sky = T.MathUtils.smoothstep(v, 0.42, 0.78);
      const slit =
        3.1 *
        Math.exp(-(((v - 0.72 + 0.108 * Math.sin(2 * Math.PI * u)) / 0.095) ** 2)) *
        (0.26 + 0.74 * Math.max(0, Math.sin(6 * Math.PI * u)));
      const glint = 0.66 * Math.exp(-(((u - 0.63) / 0.078) ** 2 + ((v - 0.36) / 0.12) ** 2));
      pixels[i] = T.DataUtils.toHalfFloat(0.076 + 0.29 * sky + slit * 0.43 + glint);
      pixels[i + 1] = T.DataUtils.toHalfFloat(0.092 + 0.38 * sky + slit * 0.81 + 0.53 * glint);
      pixels[i + 2] = T.DataUtils.toHalfFloat(0.092 + 0.43 * sky + slit + 0.192 * glint);
      pixels[i + 3] = T.DataUtils.toHalfFloat(1);
    }
  const tex = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
