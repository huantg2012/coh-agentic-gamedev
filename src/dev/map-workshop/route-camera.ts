import { keeperEyeHeight } from '@/config/rift-distance';
import { floorHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { clampCrystalPitch } from '@/systems/crystal/controls';
import type { Playback } from './rehearsal-view';
import type { WeatherSpot } from './weather-spots';

/** Freeze at the exact route sample. The final step can be shorter than
 * 100 ms. During a search the last step into the stop sets the heading. */
export function routeCamera(
  { path, book, index, watchGroup }: Playback,
  surface: RiftSurface,
  follow: boolean,
) {
  const row = path.samples[index]!;
  if (row.layer !== 0 && row.layer !== 1) throw new Error('沿线观察点不在可通行的楼层。');
  const { x, y, elapsed, layer } = row;
  const altitude = floorHeight(surface, x, y, layer) + keeperEyeHeight;
  // Look down the current segment until the keeper reaches the bend.
  // The following 100 ms sample can already be past the kiln core or a bulkhead.
  const ahead = path.samples[index + 1];
  const next = ahead?.bends?.[0] ?? ahead;
  const moving = !row.stop && next && (x !== next.x || y !== next.y);
  let yaw = moving ? Math.atan2(next.y - y, next.x - x) : 0;
  if (!moving) {
    for (let i = index - 1; i >= 0; i--) {
      const bends = path.samples[i + 1]!.bends;
      const prev = bends?.[bends.length - 1] ?? path.samples[i]!;
      if (prev.x !== x || prev.y !== y) {
        yaw = Math.atan2(y - prev.y, x - prev.x);
        break;
      }
    }
  }
  if (book.direct) yaw = book.direct.frames[index]!.yaw;
  const coords = row.xyAngle;
  const centers = [];
  for (const [j, guard] of book.guards.entries()) {
    if (!(row.flags[j]! & 1)) continue;
    const gx = coords[3 * j]!,
      gy = coords[3 * j + 1]!;
    const height = floorHeight(surface, gx, gy, 0) + keeperEyeHeight * 0.55;
    centers.push({
      id: guard.id,
      group: guard.watch?.group,
      x: gx,
      y: gy,
      height,
      distance: Math.hypot(gx - x, gy - y),
    });
  }
  const candidates = watchGroup === undefined ? centers : centers.filter((c) => c.group === watchGroup);
  const target = candidates.reduce<(typeof centers)[number] | undefined>(
    (best, c) => (!best || c.distance < best.distance ? c : best),
    undefined,
  );
  let pitch = -0.13;
  // Do not aim at a hidden enemy, even if its footsteps carry. Turning
  // manually or following a guard never changes the forward-readability test.
  if (follow && target) {
    if (target.distance > 0.0001) yaw = Math.atan2(target.y - y, target.x - x);
    pitch = clampCrystalPitch(Math.atan2(target.height - altitude, target.distance));
  }
  const spot: WeatherSpot = {
    id: 'route',
    name: '沿线视角',
    x,
    y,
    altitude,
    layer,
    shelter: row.shelter,
    dx: Math.cos(yaw),
    dy: Math.sin(yaw),
    dz: Math.tan(pitch),
  };
  return { spot, elapsed, centers, target, stopped: !moving };
}
