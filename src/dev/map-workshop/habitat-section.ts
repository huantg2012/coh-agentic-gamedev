import * as T from 'three';
import { keeperEyeHeight } from '@/config/rift-distance';
import { habitatPlan, habitatPoint, type HabitatPose } from '@/generation/world-study/rift-habitats';
import { groundHeight, type RiftSurface } from '@/generation/world-study/rift-surface';

const solid = 0xe6ceb0;
const routes = [0x74f5d2, 0xffaf5f];

/** A horizontal cut is necessary here. Lifting the stack leaves the arch
 * over the loading rails, and lifting the roots leaves an overhanging spar.
 * Cut just the selected workshop mesh. The real surface stays assembled. */
export function habitatSection(s: RiftSurface, pose: HabitatPose, parts: T.Mesh[]) {
  const h = groundHeight(s, pose.x, pose.y) + keeperEyeHeight;
  const plane = new T.Plane(new T.Vector3(0, -1, 0), h);
  for (const part of parts) {
    if (part.userData.habitat !== pose.site) continue;
    for (const mat of Array.isArray(part.material) ? part.material : [part.material]) {
      mat.clippingPlanes = [plane];
      mat.clipShadows = true;
    }
  }
  // The fill shows the actual eye-level obstruction, including the stepped
  // edges of a curved course. Low banks and broken planks keep their finish.
  const cap: T.Vector3[] = [],
    paths: T.Vector3[][] = [[], []];
  for (const b of s.structures) {
    if (b.habitat?.site !== pose.site || b.bottom > 0 || b.height < keeperEyeHeight) continue;
    const p = (i: number, j: number) =>
      new T.Vector3(b.x + (i * b.sizeX) / 2, h + 0.03, b.y + (j * b.sizeY) / 2);
    const a = p(-1, -1),
      c = p(1, 1);
    cap.push(a, p(-1, 1), c, c, p(1, -1), a);
  }
  const routesForSite = habitatPlan(pose.site).paths;
  const forward = routesForSite[0].points.map((uv) => habitatPoint(pose, uv));
  for (const [i, walk] of routesForSite.entries()) {
    const lines = paths[i]!;
    const xy = walk.points.map((uv) => habitatPoint(pose, uv));
    let steps = 0;
    for (let j = 1; j < xy.length; j++) {
      const a = xy[j - 1]!,
        b = xy[j]!;
      // A shared entry (and the kiln exit) is a single piece of pavement.
      if (
        i &&
        forward.some(
          (q, k) => q.x === a.x && q.y === a.y && forward[k + 1]?.x === b.x && forward[k + 1]?.y === b.y,
        )
      )
        continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const x = (b.x - a.x) / len,
        y = (b.y - a.y) / len;
      const p = (t: number, d: number) => {
        const u = a.x + t * x - d * y,
          v = a.y + t * y + d * x;
        return new T.Vector3(u, groundHeight(s, u, v) + 1.95 + i * 0.11, v);
      };
      for (let k = 0; k < len; ) {
        const end = Math.min(len, k + 2);
        if (i === 0 || steps % 5 < 3) {
          const u = p(k, -0.71),
            v = p(end, 0.71);
          lines.push(u, p(k, 0.71), v, u, v, p(end, -0.71));
        }
        k = end;
        steps++;
      }
      if (len > 26) {
        const t = len * 0.64;
        lines.push(p(t - 3, -3.33), p(t + 4, 0), p(t - 3, 3.33));
      }
    }
  }
  return [cap, ...paths].map(
    (points, i) =>
      new T.Mesh(
        new T.BufferGeometry().setFromPoints(points),
        new T.MeshBasicMaterial({
          color: i === 0 ? solid : routes[i - 1],
          side: T.DoubleSide,
          toneMapped: false,
        }),
      ),
  );
}
