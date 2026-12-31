import { MathUtils, Vector3 } from 'three';
import { groundHeight } from '@/generation/world-study/rift-surface';
import type { Facility } from './facilities';
import type { Field } from './model';

/** A full-height phone canvas has a narrower horizontal field of view.
 * Fit the loaded footprint at its actual depth. Use the slope ends and
 * the raised span separately so a long ramp doesn't become a tall box. */
export function facilityCamera(field: Field, p: Facility, aspect: number, fov: number) {
  const horizontal = p.spanX >= p.spanY;
  const back = new Vector3(horizontal ? -0.65 : 0.63, 0.67, horizontal ? 0.65 : 1.1).normalize();
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), back).normalize();
  const up = new Vector3().crossVectors(back, right);
  const tangent = Math.tan(MathUtils.degToRad(fov / 2));
  const height = p.deck?.rise ?? Math.max(...p.blocks.map((b) => b.bottom + b.height));
  const target = new Vector3(p.x, groundHeight(field, p.x, p.y) + height / 2, p.y);
  const v = new Vector3();
  let distance = p.type === 'supply' ? 82 : 230;
  function section(x: number, z: number, top: number) {
    const y = groundHeight(field, x, z);
    for (const level of [y, y + top]) {
      v.set(x, level, z).sub(target);
      const radius = Math.max(Math.abs(v.dot(right)) / aspect, Math.abs(v.dot(up)));
      distance = Math.max(distance, v.dot(back) + (1.12 * radius) / tangent);
    }
  }
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      if (p.deck) {
        const { axis, halfLength, halfWidth, span, rise } = p.deck;
        const ramp = (u: number, high: number) =>
          section(p.x + a * (axis === 'x' ? u : halfWidth), p.y + b * (axis === 'y' ? u : halfWidth), high);
        ramp(halfLength, 22);
        ramp(span, rise + 22);
      } else section(p.x + (a * p.spanX) / 2, p.y + (b * p.spanY) / 2, height);
    }
  return { target, position: back.multiplyScalar(distance).add(target) };
}
