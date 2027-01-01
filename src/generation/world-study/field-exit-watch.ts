import type { Vector2 as Point } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import type { TileGrid } from '@/systems/tile-grid';
import type { GeneratedRiftLayout } from '../types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { broadRoute } from './field-patrols';
import { watchLane, type SupplyRoad } from './field-watch-lanes';
import type { Leg } from './field-watch-clearance';

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const pitch = 16;
const phases = ({ a, b }: Leg) => [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b];

function samples(lane: SupplyRoad) {
  const points: Point[] = [];
  for (let s = pitch; s < lane.length; s += pitch) points.push(lane.at(s));
  return points;
}

// Count successive positions facing the guard on a furnished walk.
// The score uses road geometry alone, independent of arrival and chase times.
function sight(grid: TileGrid, lane: readonly Point[], q: Point, radius: number) {
  let near = Infinity,
    count = 0,
    longest = 0;
  for (let i = 1; i < lane.length; i++) {
    const p = lane[i - 1]!,
      f = lane[i]!;
    const d = distance(p, q);
    if (d <= radius && hasLineOfSight(grid, p, q, radius)) {
      near = Math.min(near, d);
      const dot = (f.x - p.x) * (q.x - p.x) + (f.y - p.y) * (q.y - p.y);
      if (dot > 0.58 * d * distance(p, f)) {
        longest = Math.max(longest, ++count);
        continue;
      }
    }
    count = 0;
  }
  return { near, longest };
}

/** A cache detour can draw both teams away from the exit. At a landmark,
 * one team can also leave a stretch of the road empty while its partner
 * stays at the far end. Rebuild the route against the finished walls. */
export function vacatedExit(
  grid: TileGrid,
  layout: Pick<GeneratedRiftLayout, 'spawnPoint' | 'extractionPoint' | 'enemySpawns'>,
  margin: Float32Array | undefined,
  proposed: ReadonlyMap<string, EnemySpawnData>,
  radius: number,
) {
  const moving = layout.enemySpawns.filter((a) => a.watch?.duty === 'crossing' && proposed.has(a.id));
  const groups = (actors: EnemySpawnData[]) => new Set(actors.map((a) => a.watch!.group)).size;
  const solo = moving.length === 1 && moving[0]!.watch!.formation === 'single' &&
    grid.surface?.structures.some((block) => block.habitat) ? moving[0] : undefined;
  if (!solo && groups(moving) < 2) return;
  const { cols, tileSize: t } = grid;
  const exit = layout.extractionPoint.position;
  const target = Math.floor(exit.y / t) * cols + Math.floor(exit.x / t);
  const point = (i: number) => ({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
  for (const half of [22, 17, 13, 10]) {
    const road = broadRoute(grid, layout.spawnPoint, target, point, margin, half, half === 10 ? 0 : 42);
    if (road.length < 2) continue;
    const lane = samples(watchLane(road));
    const faces = (post: EnemySpawnData) => {
      const [from, to] = post.patrol.waypoints;
      if (!from || !to) return false;
      const leg = { a: point(from.row * cols + from.col), b: point(to.row * cols + to.col) };
      return phases(leg).filter((p) => sight(grid, lane, p, radius).longest > 0).length >= 2;
    };
    if (solo) {
      if (!faces(solo) || faces(proposed.get(solo.id)!)) return;
      return { lane, single: solo, independent: true };
    }
    const visible = moving.filter(faces);
    if (groups(visible) < 2) return;
    if (
      layout.enemySpawns.some((actor) => {
        const current = proposed.get(actor.id) ?? actor;
        return current.watch?.duty === 'crossing' && faces(current);
      })
    )
      return;
    return { lane, single: visible.find((p) => p.watch!.formation === 'single'), independent: false };
  }
}

function* offsets() {
  // A short beat along the shoulder, in either direction. It may lean
  // one lattice step towards the other road, never cross it.
  for (const sign of [-1, 1])
    for (const tilt of [-1, 0, 1]) {
      yield { x: sign * 3 * pitch, y: tilt * pitch };
      yield { x: tilt * pitch, y: sign * 3 * pitch };
    }
}

function score(views: ReturnType<typeof sight>[], radius: number) {
  return views.reduce(
    (sum, v) =>
      sum + (v.longest ? Math.min(4, v.longest) * pitch + Math.max(0, radius - pitch - v.near) * 0.4 : 0),
    0,
  );
}

/** Keep the paired watch in place. Find a short solo beat visible from
 * the exit and one of the dry approaches, with space to pass on the inside.
 * No candidate means leaving the original crossing teams together. */
export function sharedShoulder(
  grid: TileGrid,
  direct: Point[],
  approaches: SupplyRoad[],
  target: Point,
  radius: number,
  admissible: (leg: Leg) => boolean,
) {
  const roads = approaches.map(samples);
  const span = Math.ceil(radius / pitch);
  let best: { leg: Leg; score: number } | undefined;
  for (let dx = -span; dx <= span; dx++)
    for (let dy = -span; dy <= span; dy++) {
      const a = { x: target.x + dx * pitch, y: target.y + dy * pitch };
      const shift = distance(a, target);
      if (shift > radius || !sight(grid, direct, a, radius).longest) continue;
      for (const delta of offsets()) {
        const leg = { a, b: { x: a.x + delta.x, y: a.y + delta.y } };
        if (!admissible(leg)) continue;
        const foot = phases(leg);
        const main = foot.map((q) => sight(grid, direct, q, radius));
        if (main.filter((v) => v.longest).length < 2) continue;
        const sides = roads.map((lane) => foot.map((q) => sight(grid, lane, q, radius)));
        if (sides.some((row) => row.some((v) => v.near < 4 * pitch))) continue;
        const secondary = Math.max(
          ...sides.filter((row) => row.filter((v) => v.longest).length >= 2).map((row) => score(row, radius)),
        );
        if (!(secondary > 0)) continue;
        const value = secondary + score(main, radius) / 4 - shift / 10;
        if (!best || value > best.score) best = { leg, score: value };
      }
    }
  return best?.leg;
}
