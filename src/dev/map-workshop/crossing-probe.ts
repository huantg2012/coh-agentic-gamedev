import { GAME_CONSTANTS } from '@/config/constants';
import { BODY_PROFILE_DATA } from '@/generated/contamination-body-data';
import { ENEMY_DATA } from '@/generated/enemy-data';
import type { EnemySpawnData } from '@/types/map-types';
import type { Vector2, TileCoord } from '@/types/game-types';
import { getAssimilationModulators } from '@/systems/assimilation-system';
import { discernible } from '@/systems/crystal/field-focus';
import {
  createLightEaterSample,
  LIGHT_EATER_CLEAR_RADIUS,
  resolveLightEaterExtent,
  sampleLightEater,
} from '@/systems/vision-light-eater';
import type { TileGrid } from '@/systems/tile-grid';
import { bodyHasSupport, bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';

const dist = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Vector2, b: Vector2, f: number) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
const seat = (p: TileCoord) => ({ x: p.col * 8 + 4, y: p.row * 8 + 4 });

const tickMs = 100, openingMs = 2000, referenceRadiusPx = 205;

export class CrossingBlockedError extends Error {
  constructor() {
    super('未能找到可连续通行的撤离路线');
    this.name = 'CrossingBlockedError';
  }
}

export interface CrossingInput {
  grid: TileGrid;
  margin: Float32Array;
  start: Vector2;
  exit: Vector2;
  guards: readonly EnemySpawnData[];
  pollution: number;
  sightScale: number;
}

export interface CrossingSample {
  elapsed: number;
  walked: number;
  waiting: boolean;
  position: Vector2;
  yaw: number;
  actors: readonly Vector2[];
  /** Incoming direction on pauses, for presentation only. */
  facings: readonly number[];
  /** Guard indices inside the historical 205-unit placement cone. */
  reference: readonly number[];
  /** Indices the keeper can distinguish in the same cone at this grade. */
  identified: readonly number[];
}

// The original acceptance walk uses continuous out-and-back legs. Keep
// fractional arrival times, including on return trips and after a pause.
function track(spawn: EnemySpawnData) {
  const points = spawn.patrol.waypoints.map(seat);
  const pause = spawn.patrol.pauseMs ?? GAME_CONSTANTS.AI.WAYPOINT_PAUSE_MS;
  const speed =
    (spawn.patrolRules?.patrolSpeed ?? ENEMY_DATA[spawn.type].patrolSpeed) *
    (BODY_PROFILE_DATA[spawn.form!.substrate]?.moveScale ?? 1);
  const start = seat(spawn.spawn);
  const legs: { a: Vector2; b: Vector2; start: number; travel: number; end: number; facing: number }[] = [];
  let prev = start,
    duration = 0;
  for (const b of [...points.slice(1), ...points.slice(0, -1).reverse()]) {
    const travel = (1000 * dist(prev, b)) / speed;
    const facing = Math.atan2(b.y - prev.y, b.x - prev.x);
    legs.push({ a: prev, b, start: duration, travel, end: duration + travel + pause, facing });
    duration += travel + pause;
    prev = b;
  }
  return (ms: number) => {
    const time = duration ? ms % duration : 0;
    const leg = legs.find((l) => l.end >= time);
    if (!leg) return { position: start, facing: (spawn.facing * Math.PI) / 180 };
    const progress = Math.min(1, (time - leg.start) / Math.max(0.01, leg.travel));
    return { position: lerp(leg.a, leg.b, progress), facing: leg.facing };
  };
}

function crossing(grid: TileGrid, margin: Float32Array, start: Vector2, end: Vector2) {
  // Independent of the placement solver. Follow the same buffered,
  // body-supported route as the keyboard-and-mouse walking regression.
  const { cols, rows, tileSize } = grid;
  const index = (p: Vector2) => Math.floor(p.y / tileSize) * cols + Math.floor(p.x / tileSize);
  const centre = (cell: number) => seat({ col: cell % cols, row: Math.floor(cell / cols) });
  const inside = (p: Vector2) =>
    p.x >= 0 && p.y >= 0 && p.x < cols * tileSize && p.y < rows * tileSize;
  if (!inside(start) || !inside(end)) throw new CrossingBlockedError();
  const first = index(start),
    last = index(end);
  for (const radius of [22, 17, 13, 10]) {
    const inset = radius === 10 ? 0 : 42;
    const parent = new Int32Array(rows * cols).fill(-1);
    const queue = [first];
    parent[first] = first;
    for (let i = 0; i < queue.length && parent[last] === -1; i++) {
      const a = queue[i]!;
      for (const b of [a + 1, a - 1, a + cols, a - cols]) {
        if (parent[b] !== -1 || margin[b]! < inset || !bodyHasSupport(grid, centre(b), radius, radius))
          continue;
        parent[b] = a;
        queue.push(b);
      }
    }
    if (parent[last] === -1) continue;
    const path = [end];
    for (let j = parent[last]!; j !== first; j = parent[j]!) path.unshift(centre(j));
    path.unshift(start);
    function safe(a: Vector2, b: Vector2) {
      if (bodyDisplacementFraction(grid, a, radius, radius, b.x - a.x, b.y - a.y) < 1 - 1e-6) return false;
      const count = Math.ceil(dist(a, b) / tileSize);
      for (let k = 1; k < count; k++) if (margin[index(lerp(a, b, k / count))]! < inset) return false;
      return true;
    }
    const route = [start];
    for (let i = 0; i < path.length - 1; ) {
      let j = path.length - 1;
      while (j > i && !safe(path[i]!, path[j]!)) j--;
      if (i === j) break;
      route.push(path[j]!);
      i = j;
    }
    if (route[route.length - 1] === end) return route;
  }
  throw new CrossingBlockedError();
}

function observations() {
  const unique = new Set<number>();
  let firstMs: number | null = null, gapMs = 0, emptyMs = 0;
  return {
    count(indices: readonly number[], elapsed: number) {
      for (const index of indices) unique.add(index);
      if (indices.length) firstMs ??= elapsed;
      emptyMs = indices.length ? 0 : emptyMs + tickMs;
      gapMs = Math.max(gapMs, emptyMs);
    },
    result: () => ({ firstMs, seen: unique.size, gapMs }),
  };
}

/** Independent ground evacuation test. Each observation covers the next
 * 100 ms. The optional endpoint is for placing the camera and route guide
 * only, outside both sets of observations and the historical callback. */
export function probeCrossing(
  { grid, margin, start, exit, guards, pollution, sightScale }: CrossingInput,
  record?: (sample: CrossingSample) => void,
  recordEnd?: (sample: CrossingSample) => void,
) {
  const tracks = guards.map(track);
  const radius = LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(pollution, 0).radiusScale;
  const light = {
    pollution, assimilation: 0, elapsedMs: 0, lampX: 0, lampY: 0, bodyX: 0, bodyY: 0,
    warmRadius: radius, perceptionRadius: radius, rangeScale: sightScale,
  };
  const radiusPx = resolveLightEaterExtent(light);
  const sample = createLightEaterSample();
  const placement = observations(), opening = observations();
  let elapsed = 0, initialCount = 0;

  function read(position: Vector2, yaw: number, walked: number): CrossingSample {
    light.lampX = light.bodyX = position.x;
    light.lampY = light.bodyY = position.y;
    light.elapsedMs = elapsed;
    const actors: Vector2[] = [], facings: number[] = [];
    const reference: number[] = [], identified: number[] = [];
    for (const [i, at] of tracks.entries()) {
      const { position: e, facing } = at(elapsed);
      actors.push(e);
      facings.push(facing);
      const delta = Math.atan2(e.y - position.y, e.x - position.x) - yaw;
      if (Math.cos(delta) <= 0.714) continue;
      if (hasLineOfSight(grid, position, e, referenceRadiusPx)) reference.push(i);
      if (hasLineOfSight(grid, position, e, radiusPx) &&
          discernible(sampleLightEater(sample, e.x, e.y, light).transmission)) identified.push(i);
    }
    return { elapsed, walked, waiting: elapsed < openingMs, position, yaw, actors, facings, reference, identified };
  }

  function inspect(position: Vector2, yaw: number, walked: number) {
    const row = read(position, yaw, walked);
    if (elapsed === 0) initialCount = row.identified.length;
    placement.count(row.reference, elapsed);
    opening.count(row.identified, elapsed);
    record?.(row);
    elapsed += tickMs;
  }

  // Stay facing +X for two seconds. Each segment then takes an integral
  // number of ticks, keeping all turns and the exact non-centred endpoints.
  while (elapsed < openingMs) inspect(start, 0, 0);
  const path = crossing(grid, margin, start, exit);
  let walked = 0, yaw = 0;
  for (let k = 1; k < path.length; k++) {
    const p = path[k - 1]!, q = path[k]!;
    const length = dist(p, q), n = Math.ceil(length / 8);
    yaw = Math.atan2(q.y - p.y, q.x - p.x);
    for (let j = 0; j < n; j++) inspect(lerp(p, q, j / n), yaw, walked + length * (j / n));
    walked += length;
  }
  recordEnd?.(read(exit, yaw, walked));
  const { firstMs, seen, gapMs } = placement.result();
  return {
    referenceRadiusPx,
    openingSight: { pollution, radiusPx, initialCount, ...opening.result() },
    firstMs: firstMs ?? -1,
    seen,
    gapMs,
    walkMs: elapsed - openingMs,
  };
}
