import { Box3, Mesh, Vector3, type Object3D, type Quaternion } from 'three';
import type { poseKeeper } from '@/systems/arsenal/display';
import { poseAt } from '@/systems/arsenal/choreography';
import type { AttackPlan } from '@/systems/arsenal/projection';

const low = -0.086,
  high = 1.96;
const pins = (b: Box3) => {
  const out: Vector3[] = [];
  for (const x of [b.min.x, b.max.x])
    for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new Vector3(x, y, z));
  return out;
};

/** Fit the whole attack, never chase the hand with the camera. Use each
 * movable component's own box, including the barb and each link. Sample
 * both directions and both outcomes once when the actor is dressed. */
export function sweep(actor: ReturnType<typeof poseKeeper>, plan: AttackPlan) {
  // The selected edition supplies the geometry. Its mounted root, grip and
  // animation keep the base weapon ID for all four grades.
  const prop = actor.model.getObjectByName(plan.base);
  if (!prop) return;
  const parts: { node: Object3D; points: Vector3[] }[] = [];
  prop.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    // The GLB deliberately shares one position buffer between material
    // primitives. Only referenced vertices belong to this moving component.
    // Using the buffer bounds would stretch the whole gun with its tether.
    const g = node.geometry,
      position = g.getAttribute('position'),
      index = g.index;
    const v = new Vector3(),
      bounds = new Box3();
    for (let i = 0, n = index?.count ?? position.count; i < n; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i);
      bounds.expandByPoint(v);
    }
    if (!bounds.isEmpty()) parts.push({ node, points: pins(bounds) });
  });
  const bins = Array.from({ length: 12 * 16 }, () => new Box3());
  const point = new Vector3();
  function sample(t: number, connected: boolean, sequence: number) {
    actor.sample(t, poseAt(plan, t, connected, sequence));
    prop!.updateWorldMatrix(true, true);
    for (const { node, points } of parts)
      for (const p of points) {
        point.copy(p).applyMatrix4(node.matrixWorld);
        const azimuth = ((Math.atan2(point.z, point.x) + Math.PI) * 8) / Math.PI;
        const level = Math.max(0, Math.min(11, Math.floor(point.y * 4.5)));
        bins[16 * level + Math.min(15, Math.floor(azimuth))]!.expandByPoint(point);
      }
  }
  for (const seq of plan.mode === 'fan' ? [1, 2] : [1]) {
    for (let i = 0; i <= 14; i++) sample((plan.contact * i) / 14, true, seq);
    for (const landed of [true, false])
      for (let i = 1; i <= 18; i++) sample(plan.contact + ((plan.interval - plan.contact) * i) / 18, landed, seq);
  }
  const points = bins.flatMap((b) => (b.isEmpty() ? [] : pins(b)));
  points.push(...pins(new Box3(new Vector3(-0.49, low, -0.37), new Vector3(0.57, high, 0.416))));
  return (at: Vector3, rotation: Quaternion, tilt: number, aspect: number, rail: boolean) => {
    const c = Math.cos(tilt),
      s = Math.sin(tilt);
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;
    for (const p of points) {
      point.copy(p).applyQuaternion(rotation);
      const y = point.y * c - point.z * s;
      left = Math.min(point.x, left);
      right = Math.max(point.x, right);
      bottom = Math.min(y, bottom);
      top = Math.max(y, top);
    }
    const height = Math.max((top - bottom) / 0.885, (right - left) / aspect / (rail ? 0.782 : 0.88));
    const y = (top + bottom) / 2;
    at.set((left + right) / 2 - (rail ? 0.041 * height * aspect : 0), y * c, -y * s);
    return height * Math.min(1, aspect);
  };
}
