import type { Vector2 as Point } from '@/types/game-types';
import type { TileGrid } from '@/systems/tile-grid';
import type { KindlingTier } from '@/types/map-types';
import type { GeneratedRiftLayout } from '../types';
import type { PatrolRules } from './field-pressure';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { bodyHasSupport, bodyDisplacementFraction } from '@/systems/ai/physical-grid';

interface Site {
  kind: 'kindling' | 'contaminant';
  tier: KindlingTier;
  seat: { cell: number };
}

interface PatrolLane {
  p: Point;
  yaw: number;
  solo: boolean;
  anchorCost: (q: Point) => number;
  legCost: (a: Point, b: Point) => number;
}
export type PatrolLanes = ReadonlyMap<number, PatrolLane>;

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

function path(points: Point[]) {
  const ends = [0];
  for (let i = 1; i < points.length; i++) ends.push(ends[i - 1]! + dist(points[i - 1]!, points[i]!));
  const length = ends[ends.length - 1]!;
  function at(s: number) {
    if (s <= 0) return points[0]!;
    for (let i = 1; i < points.length; i++) {
      if (ends[i]! < s) continue;
      const a = points[i - 1]!, b = points[i]!;
      const t = (s - ends[i - 1]!) / Math.max(1, ends[i]! - ends[i - 1]!);
      return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    }
    return points[points.length - 1]!;
  }
  return { length, at };
}

/** Prefer existing patrols at open bends on the way to supplies. The
 * ordinary planner still checks every squad member and search window. */
export function findPatrolLanes(
  grid: TileGrid,
  rules: PatrolRules,
  layout: GeneratedRiftLayout,
  sites: readonly Site[],
  seats: Uint8Array,
  margin: Float32Array | undefined,
  pollutionDistance: (point: Point) => number,
  parents: (start: number, effort: Float32Array) => Int32Array,
): PatrolLanes | undefined {
  const start = sites.find((s) => s.kind === 'kindling' && s.tier === 'safe')?.seat;
  const wood = sites.find((s) => s.kind === 'kindling' && s.tier === 'contested')?.seat;
  const relic = sites.find((s) => s.kind === 'contaminant' && s.tier === 'contested')?.seat;
  if (!start || !wood || !relic) return;
  const { spawnPoint: origin, extractionPoint: { position: exit } } = layout;
  const point = (cell: number) => ({
    x: ((cell % grid.cols) + 0.5) * grid.tileSize,
    y: (Math.floor(cell / grid.cols) + 0.5) * grid.tileSize,
  });
  // Compare walking costs along both sides of a hollow. Avoid the poisoned
  // bank or the exposed lip when there is a broader safe approach.
  const effort = Float32Array.from(seats, (ok, i) => {
    if (!ok) return 1;
    const p = point(i), exposure = Math.max(0, 1 - pollutionDistance(p) / 52);
    return 1 + exposure * exposure * 6 + Math.max(0, 48 - (margin?.[i] ?? 48)) / 8 +
      (bodyHasSupport(grid, p, 16, 16) ? 0 : 2);
  });

  // One search from the contested cache covers both the outward road and
  // the spur to the relic. It never changes the cost of placing loot.
  const cache = point(wood.cell);
  const prev = parents(wood.cell, effort);
  const toWood = (cell: number) => {
    const line: Point[] = [], cost = [0];
    while (cell !== wood.cell) {
      const next = prev[cell]!;
      if (next < 0) throw new Error('No supported route through district supply');
      const p = point(cell);
      line.push(p);
      cost.push(cost[cost.length - 1]! + effort[cell]! * dist(p, point(next)));
      cell = next;
    }
    line.push(cache);
    // Smooth grid corners with a full body sweep. Only take a shortcut
    // if crossing its terrain costs at most 5% extra.
    const route = [line[0]!];
    for (let i = 0; i < line.length - 1; ) {
      const a = line[i]!;
      let k = line.length - 1;
      for (; k > i + 1; k--) {
        const b = line[k]!, length = dist(a, b), steps = Math.ceil(length / grid.tileSize);
        let price = 0;
        for (let j = 1; j <= steps; j++) {
          const x = Math.floor((a.x + (b.x - a.x) * j / steps) / grid.tileSize);
          const y = Math.floor((a.y + (b.y - a.y) * j / steps) / grid.tileSize);
          price += effort[y * grid.cols + x]! * length / steps;
        }
        if (price <= 1.05 * (cost[k]! - cost[i]!) &&
            bodyDisplacementFraction(grid, a, 10, 10, b.x - a.x, b.y - a.y) === 1) break;
      }
      route.push(line[k]!);
      i = k;
    }
    return route;
  };

  const road = path([origin, ...toWood(start.cell)]);
  const branch = path(toWood(relic.cell).reverse());
  const prize = point(relic.cell);
  function lane(section: ReturnType<typeof path>, s: number, solo: boolean): PatrolLane {
    const p = section.at(s), approach = section.at(s - rules.sight), far = section.at(s + 60);
    const yaw = Math.atan2(far.y - approach.y, far.x - approach.x);
    const ux = Math.cos(yaw), uy = Math.sin(yaw);
    const forward = (q: Point) => ux * (q.x - p.x) + uy * (q.y - p.y);
    const side = (q: Point) => ux * (q.y - p.y) - uy * (q.x - p.x);
    // Cross the path at a shallow junction. Both ends need an open
    // approach and a place to retreat, independent of arrival time.
    const anchorCost = (q: Point) =>
      Math.abs(Math.abs(side(q)) - 48) + Math.abs(forward(q)) * 1.6 +
      (hasLineOfSight(grid, approach, q, 174) ? 0 : 160);
    function legCost(a: Point, b: Point) {
      return Math.abs(side(b) + side(a)) + Math.abs(forward(b)) +
        (hasLineOfSight(grid, approach, b, 174) ? 0 : 100);
    }
    return { p, yaw, solo, anchorCost, legCost };
  }

  const result = new Map<number, PatrolLane>();
  const minimum = Math.max(rules.spacing, rules.callPx + grid.tileSize * 6);
  function choose(group: number, section: ReturnType<typeof path>, s: number, solo: boolean) {
    let best = Infinity, chosen: PatrolLane | undefined;
    for (let offset = -112; offset <= 112; offset += 16) {
      const next = lane(section, s + offset, solo);
      const p = next.p;
      if (dist(p, origin) < 370 || dist(p, exit) < 180 || dist(p, cache) < minimum) continue;
      if (dist(p, prize) < minimum) continue;
      if ([...result.values()].some((t) => dist(t.p, p) < minimum)) continue;
      const from = section.at(s + offset - rules.sight);
      if (!hasLineOfSight(grid, from, p, rules.sight + 1)) continue;
      const side = (sign: number) => bodyDisplacementFraction(
        grid, p, 10, 10, -Math.sin(next.yaw) * sign * 90, Math.cos(next.yaw) * sign * 90,
      );
      const cost = Math.abs(offset) + (2 - side(1) - side(-1)) * 80;
      if (cost < best) {
        best = cost;
        chosen = next;
      }
    }
    if (chosen) result.set(group, chosen);
  }

  // Keep the shortcut squad (4) on the direct route. Singles can cross
  // the outward road, and only a long spur gets another pair.
  const spacing = rules.roadStep;
  choose(3, road, Math.max(410, Math.min(road.length * 0.43, spacing * 1.45)), true);
  if (road.length > 830) choose(6, road, road.length - spacing, true);
  if (branch.length > 880) choose(5, branch, branch.length * 0.5, false);
  return result;
}
