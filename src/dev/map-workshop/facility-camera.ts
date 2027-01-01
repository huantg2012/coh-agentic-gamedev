import { MathUtils, Mesh, Raycaster, Vector3, type Object3D } from 'three';
import { groundHeight } from '@/generation/world-study/rift-surface';
import { habitatPlan, habitatPoint } from '@/generation/world-study/rift-habitats';
import { roofCrown } from '@/generation/world-study/rift-canopy';
import type { Facility } from './facilities';
import type { Field } from './model';

/** A full-height phone canvas has a narrower horizontal field of view.
 * Fit the loaded footprint at its actual depth. Use the slope ends and
 * the raised span separately so a long ramp doesn't become a tall box. */
function frame(
  field: Field,
  p: Facility,
  aspect: number,
  fov: number,
  yaw: number,
  tilt: number,
  slice?: number,
) {
  const back = new Vector3(Math.sin(yaw), Math.tan(tilt), Math.cos(yaw)).normalize();
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), back).normalize();
  const up = new Vector3().crossVectors(back, right);
  const tangent = Math.tan(MathUtils.degToRad(fov / 2));
  const roof = p.blocks.find((b) => b.kind === 'roof');
  const height =
    slice ??
    p.deck?.rise ??
    (roof
      ? roofCrown(field.surface!.districts.archetype, roof)
      : Math.max(...p.blocks.map((b) => b.bottom + b.height)));
  const target = new Vector3(p.x, groundHeight(field, p.x, p.y) + height * (roof ? 0.43 : 0.5), p.y);
  const v = new Vector3();
  let distance = p.type === 'supply' ? 54 : 160;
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
  // Both paths start outside the foundation. Leave the whole apron and
  // both exits in frame, even when the toolbar covers the lower corners.
  if (slice && p.habitat) {
    for (const walk of habitatPlan(p.habitat.site).paths) {
      for (const uv of walk.points) {
        const q = habitatPoint(p.habitat, uv);
        section(q.x, q.y, 3);
      }
    }
    distance *= 1.065;
  }
  return { target, position: back.multiplyScalar(distance).add(target) };
}

/** Check the centre and both ends against the actual nearby scenery once,
 * when framing the site. A landmark may hang over an otherwise clear path.
 * Never move, hide or recolour a tree to improve the inspection. */
export function facilityCamera(
  field: Field,
  p: Facility,
  aspect: number,
  fov: number,
  scenery?: Object3D,
  cut = false,
) {
  const sill = !p.habitat && p.blocks.find((b) => b.kind === 'cover');
  const front = sill ? Math.atan2(sill.x - p.x, sill.y - p.y) : (-p.heading * Math.PI) / 2;
  if (cut && p.habitat) return frame(field, p, aspect, fov, front, 1.31, 34);
  const yaw = p.habitat
    ? { grove: 0.61, ridge: 0.48, inlet: -0.42 }[p.habitat.site]
    : sill
      ? 0.62
      : p.deck
        ? 0.39
        : -0.49;
  const tilt = p.habitat ? { grove: 0.51, ridge: 0.24, inlet: 0.4 }[p.habitat.site] : p.deck ? 0.34 : 0.37;
  let best = frame(field, p, aspect, fov, front + yaw, tilt);
  if (!scenery) return best;

  const objects: Mesh[] = [];
  scenery.updateMatrixWorld();
  scenery.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    if (!o.castShadow && (!o.receiveShadow || o.name.startsWith('continuous-'))) return;
    objects.push(o);
  });
  if (!objects.length) return best;
  const ray = new Raycaster();
  const point = new Vector3();
  const dx = Math.cos(front) * Math.max(p.spanX, p.spanY);
  const dz = -Math.sin(front) * Math.max(p.spanX, p.spanY);
  let least = Infinity;
  for (const [angle, elevation] of [
    [yaw, tilt],
    ...(p.habitat
      ? ([
          [yaw, 0.5],
          [yaw * 0.71, 0.39],
          [yaw * 1.18, 0.53],
        ] as const)
      : []),
    [-yaw, tilt],
    [yaw, 0.63],
    [-yaw, 0.63],
    [Math.PI + yaw, 0.55],
    [Math.PI - yaw, 0.65],
    [0.2, 0.84],
  ] as const) {
    const pose = frame(field, p, aspect, fov, front + angle, elevation);
    let blocked = 0;
    for (const u of [0, -0.39, 0.39, -0.2, 0.2, -0.46, 0.46]) {
      point.copy(pose.target);
      point.x += dx * u;
      point.z += dz * u;
      if (!p.deck && Math.abs(u) > 0.3) {
        const edge = Math.min(p.spanX, p.spanY) * 0.34;
        point.x += Math.sin(front) * edge;
        point.z += Math.cos(front) * edge;
        point.y = groundHeight(field, point.x, point.z) + (sill ? 15 : 6);
      }
      ray.far = point.distanceTo(pose.position) - 1;
      ray.set(pose.position, point.sub(pose.position).normalize());
      if (ray.intersectObjects(objects, false).length) blocked += u === 0 ? 3 : 1;
      if (blocked >= least) break;
    }
    if (blocked === 0) return pose;
    if (blocked < least) {
      least = blocked;
      best = pose;
    }
  }
  return best;
}
