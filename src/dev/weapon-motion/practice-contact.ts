import { Box3, CylinderGeometry, LatheGeometry, Matrix4, Mesh, Object3D, Plane, Vector3 } from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import { contacts, type AttackPlan } from '@/systems/arsenal/projection';

type Part = '头部' | '躯干' | '肩部';
export type PracticeHit = { part: Part; point: Vector3; t: number };

// The authored starting stance is the outer edge in this room. Measure
// against the fixed foot of the post; the head recoiling, the eye following
// the blow and the point travelling after contact cannot extend this edge.
export function fieldContact(plan: Pick<AttackPlan, 'mode' | 'reach' | 'width' | 'targets'>,
  reach: number, body: Object3D, contact: ReturnType<typeof practiceContact>) {
  const { x, y, z } = body.position;
  const r = Math.hypot(x, z);
  if (!r || r > reach + 1e-8) return;
  const yaw = Math.atan2(x, z) - body.rotation.y;
  const angle = Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 180 / Math.PI;
  const distance = Math.min(1, r / reach) * plan.reach;
  if (!contacts(plan, [{ id: 'pad', angle, distance }]).length) return;
  // The field resolves lateral coverage. In the room, also require the
  // aimed elevation to cross real leather, never the post or floor.
  const extent = r + .35;
  const end = new Vector3(-x * .35 / r, y + extent * Math.tan(body.rotation.x), -z * .35 / r);
  return contact(body.position, end, .006);
}

// Sweep each material point along its own path. Find the first crossing
// in time, irrespective of which end of the edge happens to be listed first.
export function sweepEdge(path: Vector3[][], body: Object3D, contact: ReturnType<typeof practiceContact>) {
  const world = (p: Vector3, dest: Vector3) =>
    dest.copy(p).divideScalar(handScale).applyQuaternion(body.quaternion).add(body.position);
  const a = new Vector3(), b = new Vector3();
  for (let i = 1; i < path.length; i++) {
    let first: PracticeHit | undefined;
    const from = path[i - 1]!, to = path[i]!;
    for (let j = 0; j < to.length; j++) {
      const hit = contact(world(from[j]!, a), world(to[j]!, b), .006);
      if (hit && (!first || hit.t < first.t)) first = hit;
    }
    if (first) return first;
  }
}

// Split the turned leather at concave changes in its profile. Each resulting
// solid (and each cylinder) can be tested by clipping against its face planes.
// Bake the different shoulder/chest scales into the planes, not the shot.
function solids(mesh: Mesh) {
  const { geometry } = mesh;
  const cuts: number[] = [];
  if (geometry instanceof LatheGeometry) {
    const { points } = geometry.parameters;
    for (let i = 1; i < points.length - 1; ++i) {
      const a = points[i - 1]!, b = points[i]!, c = points[i + 1]!;
      if ((b.x - a.x) * (c.y - b.y) < (c.x - b.x) * (b.y - a.y)) cuts.push(b.y);
    }
  }
  const pieces = Array.from({ length: cuts.length + 1 }, () => [] as Plane[]);
  cuts.forEach((height, i) => {
    pieces[i]!.push(new Plane(new Vector3(0, 1, 0), -height));
    pieces[i + 1]!.push(new Plane(new Vector3(0, -1, 0), height));
  });
  const { index } = geometry, position = geometry.getAttribute('position');
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const vertex = (v: Vector3, i: number) => v.fromBufferAttribute(position, index ? index.getX(i) : i);
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    vertex(a, i);
    vertex(b, i + 1);
    vertex(c, i + 2);
    const plane = new Plane().setFromCoplanarPoints(a, b, c);
    if (!plane.normal.lengthSq()) continue;
    const y = (a.y + b.y + c.y) / 3;
    let j = 0;
    while (j < cuts.length && y > cuts[j]!) ++j;
    pieces[j]!.push(plane);
  }
  mesh.updateMatrix();
  for (const piece of pieces) for (const plane of piece) plane.applyMatrix4(mesh.matrix);
  return pieces;
}

// Inflate the leather by the weapon radius. Keeping the interval bounded by
// [0, 1] excludes hits on a continuation of the segment behind or beyond it.
function enter(planes: Plane[], a: Vector3, b: Vector3, radius: number) {
  let lo = 0, hi = 1;
  for (const plane of planes) {
    const start = plane.distanceToPoint(a) - radius, end = plane.distanceToPoint(b) - radius;
    if (start > 0 && end > 0) return Infinity;
    if (start > 0) lo = Math.max(lo, start / (start - end));
    else if (end > 0) hi = Math.min(hi, start / (start - end));
    if (lo > hi) return Infinity;
  }
  return lo;
}

/** Bind once to strikePad().root. Endpoints and radius are in world metres.
 * The point is the centre of the swept tip on first contact. */
export function practiceContact(root: Object3D) {
  const bodies: { joint: Object3D; pieces: { part: Part; planes: Plane[]; bounds: Box3 }[] }[] = [];
  // The two articulated groups carry the main padded forms, neck and buckle.
  // Ignore small trim, flecks and the rigid stand attached directly to root.
  root.traverse(joint => {
    if (joint === root || !joint.children.some(o => o instanceof Mesh && o.geometry instanceof LatheGeometry)) return;
    const pieces = [];
    for (const mesh of joint.children) {
      if (!(mesh instanceof Mesh) ||
        !(mesh.geometry instanceof LatheGeometry || mesh.geometry instanceof CylinderGeometry)) continue;
      const part: Part = joint.parent !== root ? '头部' : mesh.position.x ? '肩部' : '躯干';
      const parts = solids(mesh);
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix);
      for (const planes of parts) pieces.push({ part, planes, bounds });
    }
    bodies.push({ joint, pieces });
  });
  const inverse = new Matrix4(), a = new Vector3(), b = new Vector3();
  const span = new Box3();
  return (from: Vector3, to: Vector3, radius = .025): PracticeHit | undefined => {
    let t = Infinity, part: Part | undefined;
    for (const { joint, pieces } of bodies) {
      joint.updateWorldMatrix(true, false);
      inverse.copy(joint.matrixWorld).invert();
      a.copy(from).applyMatrix4(inverse);
      b.copy(to).applyMatrix4(inverse);
      const margin = Math.max(0, radius) * inverse.getMaxScaleOnAxis();
      // Most blade and tine samples are well clear of the other surfaces.
      // Leave extra room for the inflated planes at the edges of the pad.
      span.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(2 * margin);
      for (const piece of pieces) {
        if (!piece.bounds.intersectsBox(span)) continue;
        const entry = enter(piece.planes, a, b, margin);
        if (entry < t) {
          t = entry;
          part = piece.part;
        }
      }
    }
    if (part) return { part, t, point: from.clone().lerp(to, t) };
  };
}
