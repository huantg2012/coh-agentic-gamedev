import type { Vector2 as Point } from '@/types/game-types';
import type { TileGrid } from '@/systems/tile-grid';
import type { CorridorAabb, GeneratedRiftLayout } from '../types';
import type { MasterPollution } from './r100-pollution';
import { bodyHasSupport, bodyPathClear } from '@/systems/ai/physical-grid';
import { GAME_CONSTANTS } from '@/config/constants';
import { nativeBodySeats } from './native-grid';
import { surfaceLayerStep } from './rift-surface';

export type RouteParents = (
  grid: TileGrid, seats: Uint8Array, start: number, effort: Float32Array, targets?: readonly number[],
) => Int32Array;
export type SupplyRoad = ReturnType<typeof watchLane>;

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export function watchLane(points: Point[]) {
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

/** Base travel costs on the furnished ground, before guard exposure. */
export function watchGroundCosts(grid: TileGrid, margin: Float32Array | undefined, pollutionDistance: (point: Point) => number) {
  const { cols, rows, tileSize: t } = grid;
  const native = t === 8 && GAME_CONSTANTS.PLAYER.BODY_SIZE === 20;
  const seats = native ? nativeBodySeats(grid) : new Uint8Array(rows * cols);
  const effort = new Float32Array(seats.length);
  for (let i = 0; i < seats.length; i++) {
    if (native && !seats[i]) continue;
    const p = { x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t };
    if (!native) {
      if (!bodyHasSupport(grid, p, 10, 10)) continue;
      seats[i] = 1;
    }
    // At an 8px centre, both 20px and 24px squares use the same 3×3
    // tiles (touching an edge is legal). The four diagonal neighbours'
    // 3×3 supports exactly cover the 5×5 tiles needed by a 32px square.
    const wide = native
      ? seats[i - cols - 1] && seats[i - cols + 1] && seats[i + cols - 1] && seats[i + cols + 1]
      : bodyHasSupport(grid, p, 16, 16);
    const penalty = wide ? 0 : native || bodyHasSupport(grid, p, 12, 12) ? 1.6 : 2.5;
    const exposure = Math.max(0, 1 - pollutionDistance(p) / 40);
    effort[i] = 1 + exposure * exposure * 1.8 + (exposure === 1 ? 2 : 0) + Math.max(0, 48 - (margin?.[i] ?? 48)) / 8 + penalty;
  }
  return { seats, effort };
}

/** Estimate the dry routes through the finished district. Actual travel,
 * station admission and patrol motion all continue to use their own tests. */
export function supplyRoads(
  grid: TileGrid,
  layout: GeneratedRiftLayout,
  margin: Float32Array | undefined,
  pollutionDistance: (point: Point) => number,
  parents: RouteParents,
) {
  const { rows, cols, tileSize: t, surface } = grid;
  const point = (cell: number) => ({ x: ((cell % cols) + 0.5) * t, y: (Math.floor(cell / cols) + 0.5) * t });
  const cellOf = (p: Point) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
  const { seats, effort: ground } = watchGroundCosts(grid, margin, pollutionDistance);
  const effort = ground.slice();
  // Compare a direct approach with a cautious detour around a known
  // patrol. Both use terrain and patrol legs available before arrival.
  const detour = effort.slice();
  for (const enemy of layout.enemySpawns) {
    if (!enemy.watch || enemy.watch.group === 0) continue;
    const [a, b] = enemy.patrol.waypoints;
    if (!a || !b) continue;
    const reach = Math.ceil(184 / t);
    const dx = b.col - a.col, dy = b.row - a.row;
    for (let j = Math.max(0, Math.min(a.row, b.row) - reach); j <= Math.min(rows - 1, Math.max(a.row, b.row) + reach); j++) {
      for (let i = Math.max(0, Math.min(a.col, b.col) - reach); i <= Math.min(cols - 1, Math.max(a.col, b.col) + reach); i++) {
        const k = j * cols + i;
        if (!seats[k]) continue;
        const x = i - a.col, y = j - a.row;
        const u = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(x - dx * u, y - dy * u);
        if (d < reach) {
          const risk = (1 - d / reach) ** 2;
          effort[k] = effort[k]! + 0.46 * risk;
          detour[k] = detour[k]! + 2.5 * risk;
        }
      }
    }
  }

  const starter = layout.kindlingNodes.find((n) => n.tier === 'safe');
  const timber = layout.kindlingNodes.find((n) => n.tier === 'contested');
  const relic = layout.contaminantNodes.find((n) => n.tier === 'contested');
  if (!starter || !timber || !relic) return;
  const supply = cellOf(timber.position);
  const from = cellOf(starter.position);
  const target = cellOf(relic.position);
  const exit = cellOf(layout.extractionPoint.position);
  if (!seats[supply] || !seats[from] || !seats[target]) return;

  // One search covers both journeys to contested materials.
  const prev = parents(grid, seats, supply, effort, [from, target]);
  function trace(cell: number, destination: number, field: Int32Array, costAt = effort) {
    const line: Point[] = [], cost = [0];
    while (cell !== destination) {
      const next = field[cell]!;
      if (next < 0) return [];
      const p = point(cell);
      line.push(p);
      cost.push(cost[cost.length - 1]! + costAt[cell]! * dist(p, point(next)));
      cell = next;
    }
    line.push(point(destination));
    // Smooth grid corners with a full body sweep. Only take a shortcut
    // if crossing its terrain costs at most 5% extra.
    const route = [line[0]!];
    for (let i = 0; i < line.length - 1; ) {
      const a = line[i]!;
      let k = line.length - 1;
      for (; k > i + 1; k--) {
        const b = line[k]!, length = dist(a, b), steps = Math.ceil(length / t);
        let price = 0;
        for (let j = 1; j <= steps; j++) {
          const at = { x: a.x + (b.x - a.x) * j / steps, y: a.y + (b.y - a.y) * j / steps };
          price += costAt[cellOf(at)]! * length / steps;
        }
        if (price <= 1.05 * (cost[k]! - cost[i]!) &&
            bodyPathClear(grid, a, 10, 10, b.x - a.x, b.y - a.y) &&
            (!surface || surfaceLayerStep(surface, a, b, 0) === 0)) break;
      }
      route.push(line[k]!);
      i = k;
    }
    return route;
  }
  const outbound = trace(from, supply, prev);
  const onward = trace(target, supply, prev).reverse();
  const home = seats[exit] && dist(relic.position, layout.extractionPoint.position) > 350
    ? trace(target, exit, parents(grid, seats, exit, effort, [target]))
    : [];
  // Offer the bypass last. The first three roads still decide which
  // existing posts are far enough from frequent traffic to be reassigned.
  const bypass = trace(from, supply, parents(grid, seats, supply, detour, [from]), detour);
  // On a release, the dangerous side of a channel can extend beyond
  // the host's footprint. Only solve this route if a watch remains free.
  let last: { volumes: readonly CorridorAabb[]; road: SupplyRoad } | undefined;
  function afterRelease(volumes: readonly CorridorAabb[]) {
    if (last?.volumes === volumes) return last.road;
    const cost = effort.slice();
    for (const v of volumes) {
      const cx = (v.minCol + v.maxCol + 1) * 16, cy = (v.minRow + v.maxRow + 1) * 16;
      const radius = Math.max(v.maxRow - v.minRow + 1, v.maxCol - v.minCol + 1) * 16 + 64;
      for (let y = Math.max(0, Math.floor((cy - radius) / t)); y < Math.min(rows, (cy + radius) / t); y++) {
        for (let x = Math.max(0, Math.floor((cx - radius) / t)); x < Math.min(cols, (cx + radius) / t); x++) {
          const i = y * cols + x;
          const d = Math.hypot((x + 0.5) * t - cx, (y + 0.5) * t - cy);
          if (seats[i] && d < radius) cost[i] = cost[i]! + 8 * (1 - d / radius) ** 2;
        }
      }
    }
    const road = watchLane(trace(from, supply, parents(grid, seats, supply, cost, [from]), cost));
    last = { volumes, road };
    return road;
  }

  // Penalise following the same bank without making the dry crossing
  // forbidden. A single narrow inlet may have no second viable approach.
  const roads = [outbound, onward, home, bypass].map(watchLane);
  function oppositeBank(pollution: Pick<MasterPollution, 'paintCells' | 'volumes'>) {
    const cost = effort.slice();
    const add = (p: Point, radius: number, weight: number) => {
      for (let y = Math.max(0, Math.floor((p.y - radius) / t)); y < Math.min(rows, (p.y + radius) / t); y++) {
        for (let x = Math.max(0, Math.floor((p.x - radius) / t)); x < Math.min(cols, (p.x + radius) / t); x++) {
          const i = y * cols + x;
          if (!seats[i]) continue;
          const d = dist(point(i), p);
          if (d < radius) cost[i] = cost[i]! + weight * (1 - d / radius) ** 2;
        }
      }
    };
    for (const p of pollution.paintCells) add(p, 64, 3);
    for (const v of pollution.volumes) {
      const radius = Math.max(v.maxRow - v.minRow + 1, v.maxCol - v.minCol + 1) * 24;
      add({ x: (v.minCol + v.maxCol + 1) * 16, y: (v.minRow + v.maxRow + 1) * 16 }, radius, 12);
    }
    const direct = roads[0]!;
    for (let s = 48; s < direct.length - 48; s += 40) add(direct.at(s), 156, 1.5);
    return watchLane(trace(from, supply, parents(grid, seats, supply, cost, [from]), cost));
  }
  return { seats, ground, roads, afterRelease, oppositeBank };
}
