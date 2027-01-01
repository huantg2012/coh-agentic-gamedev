import type * as T from 'three';
import { habitatPlan, habitatPoint, type HabitatPose, type UV } from '@/generation/world-study/rift-habitats';
import type { RiftBlock, RiftSurface } from '@/generation/world-study/rift-surface';

interface Segment {
  x: number;
  y: number;
  dx: number;
  dy: number;
  tx: number;
  ty: number;
  start: number;
  length: number;
  distance(u: number, v: number): number;
}

function routeSegments(pose: HabitatPose, path: readonly UV[]) {
  const points = path.map((p) => habitatPoint(pose, p));
  const segments: Segment[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const tx = dx / length,
      ty = dy / length;
    segments.push({
      start: total,
      length,
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      dx,
      dy,
      tx,
      ty,
      distance(u: number, v: number) {
        const past = Math.max(0, Math.abs(u * tx + v * ty) - length / 2);
        return Math.hypot(past, v * tx - u * ty);
      },
    });
    total += length;
  }
  return { segments, total };
}

// A habitat can have several roofs or none. Its traversable branches start
// outside the doors and keep their local bends when the workshop moves it.
export function habitats(s: RiftSurface) {
  const groups = new Map<string, RiftBlock[]>();
  for (const part of s.structures) {
    if (!part.habitat) continue;
    const group = groups.get(part.place);
    if (group) group.push(part);
    else groups.set(part.place, [part]);
  }
  return Array.from(groups.values(), (parts: RiftBlock[]) => {
    const pose = parts[0]!.habitat!;
    const plan = habitatPlan(pose.site);
    const paths = plan.paths.map((path) => routeSegments(pose, path.points));
    const shortest = Math.min(...paths.map((path) => path.total));
    return { pose, parts, paths, shortest };
  });
}

// The origin need not be the centre. Include the offset before tilting the
// model to the slope or rotating an asymmetric cluster.
export function dressingRadius(g: T.BufferGeometry) {
  if (!g.boundingSphere) g.computeBoundingSphere();
  const sphere = g.boundingSphere!;
  return sphere.center.length() + sphere.radius;
}

/** Nearest edge of a wall, covered floor or walking lane. The caller checks
 * the whole clump, including displaced leaves and loose chips. This stays
 * local to the landscape build, so a moved workshop draft cannot go stale. */
export function habitatClearance(s?: RiftSurface) {
  const sites = s && habitats(s);
  if (!sites?.length) return;
  const laneHalfWidth = 11;
  const areas = sites.map(({ parts, paths }) => {
    const segments = paths.flatMap((path) => path.segments);
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    const expand = (x: number, y: number, rx: number, ry: number) => {
      left = Math.min(left, x - rx);
      right = Math.max(right, x + rx);
      top = Math.min(top, y - ry);
      bottom = Math.max(bottom, y + ry);
    };
    for (const p of parts) expand(p.x, p.y, p.sizeX / 2, p.sizeY / 2);
    for (const q of segments)
      expand(q.x, q.y, Math.abs(q.dx) / 2 + laneHalfWidth, Math.abs(q.dy) / 2 + laneHalfWidth);
    return { parts, segments, left, right, top, bottom };
  });
  return (x: number, z: number) => {
    // The largest ground cluster reaches less than 40 world units.
    let gap = 48;
    for (const site of areas) {
      if (x < site.left - gap || x > site.right + gap || z < site.top - gap || z > site.bottom + gap) continue;
      for (const p of site.parts) {
        const dx = Math.max(0, Math.abs(x - p.x) - p.sizeX / 2);
        const dz = Math.max(0, Math.abs(z - p.y) - p.sizeY / 2);
        gap = Math.min(gap, Math.hypot(dx, dz));
        if (!gap) return 0;
      }
      for (const q of site.segments) {
        gap = Math.min(gap, q.distance(x - q.x, z - q.y) - laneHalfWidth);
        if (gap <= 0) return 0;
      }
    }
    return gap;
  };
}
