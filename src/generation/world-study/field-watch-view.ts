import type { TileGrid } from '@/systems/tile-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { SupplyRoad } from './field-watch-lanes';
import type { Leg } from './field-watch-clearance';

export function approach(road: SupplyRoad, complete = false) {
  const samples = [];
  for (let s = complete ? 0 : 112; complete ? s < road.length : s <= road.length - 128; s += 16) {
    const p = road.at(s),
      q = road.at(s + (complete ? 30 : 32));
    samples.push({ p, dx: q.x - p.x, dy: q.y - p.y, length: Math.hypot(q.x - p.x, q.y - p.y), s });
  }
  return samples;
}

// A route can brush a patrol from behind, or on the other side of a
// wall. Count consecutive forward views at the start, middle and turn.
// These are placement estimates. Only a real traveller can earn a sighting.
export function viewFrom(grid: TileGrid, path: ReturnType<typeof approach>, { a, b }: Leg) {
  let count = 0,
    score = 0,
    distance = Infinity,
    far = 0,
    at = 0;
  for (const point of [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b]) {
    let best = 0,
      run = 0,
      nearest = Infinity,
      along = 0;
    for (const { p, dx, dy, length, s } of path) {
      const x = point.x - p.x,
        y = point.y - p.y;
      if (x * x + y * y > 144 * 144 || !hasLineOfSight(grid, point, p, 144)) {
        run = 0;
        continue;
      }
      const d = Math.hypot(x, y);
      if (d < nearest) {
        nearest = d;
        along = s;
      }
      if (x * dx + y * dy > 0.57 * length * d) best = Math.max(best, ++run);
      else run = 0;
    }
    if (best >= 2 && nearest <= 103) {
      if (!count) at = along;
      count++;
    }
    score += Math.min(4, best);
    distance = Math.min(distance, nearest);
    far = Math.max(far, nearest);
  }
  return { count, score, distance, far, at };
}
