import { BODY_PROFILE_DATA } from '@/generated/contamination-body-data';
import { ENEMY_DATA } from '@/generated/enemy-data';
import type { GeneratedRiftLayout } from '@/generation/types';
import type { CrystalSpace } from '@/generation/world-study/crystal-space';
import type { PollutionGradeDefinition } from '@/generation/world-study/pollution-grade';
import type { EnemySpawnData } from '@/types/map-types';
import type { Vector2, TileCoord } from '@/types/game-types';
import { computeStartingChaos } from '@/managers/game-state';
import { getAssimilationModulators } from '@/systems/assimilation-system';
import { discernible } from '@/systems/crystal/field-focus';
import {
  createLightEaterSample,
  LIGHT_EATER_CLEAR_RADIUS,
  resolveLightEaterExtent,
  sampleLightEater,
} from '@/systems/vision-light-eater';
import { TileGrid } from '@/systems/tile-grid';
import { bodyHasSupport, bodyDisplacementFraction } from '@/systems/ai/physical-grid';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { GAME_CONSTANTS } from '@/config/constants';
import { metresText } from '@/config/rift-distance';

const dist = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Vector2, b: Vector2, f: number) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
const seat = (p: TileCoord) => ({ x: p.col * 8 + 4, y: p.row * 8 + 4 });

/** A repeatable route probe. Same body, unalerted patrol speeds and sight
 * grid. Deliberately excludes pursuit, damage and deliberate detours. */
function track(spawn: EnemySpawnData) {
  const points = spawn.patrol.waypoints.map(seat);
  const pause = spawn.patrol.pauseMs ?? GAME_CONSTANTS.AI.WAYPOINT_PAUSE_MS;
  const speed =
    (spawn.patrolRules?.patrolSpeed ?? ENEMY_DATA[spawn.type].patrolSpeed) *
    (BODY_PROFILE_DATA[spawn.form!.substrate]?.moveScale ?? 1);
  const start = seat(spawn.spawn);
  const legs: { a: Vector2; b: Vector2; start: number; travel: number; end: number }[] = [];
  let prev = start,
    duration = 0;
  for (const b of [...points.slice(1), ...points.slice(0, -1).reverse()]) {
    const travel = (1000 * dist(prev, b)) / speed;
    legs.push({ a: prev, b, start: duration, travel, end: duration + travel + pause });
    duration += travel + pause;
    prev = b;
  }
  return (ms: number) => {
    const time = ms % duration;
    const leg = legs.find((l) => l.end >= time);
    return leg ? lerp(leg.a, leg.b, Math.min(1, (time - leg.start) / Math.max(0.01, leg.travel))) : start;
  };
}

function crossing(layout: GeneratedRiftLayout, space: CrystalSpace, grid: TileGrid) {
  // Independent of the placement solver. Follow the same buffered,
  // body-supported route as the keyboard-and-mouse walking regression.
  const { cols, rows, tileSize } = grid;
  const index = (p: Vector2) => Math.floor(p.y / tileSize) * cols + Math.floor(p.x / tileSize);
  const centre = (cell: number) => seat({ col: cell % cols, row: Math.floor(cell / cols) });
  const start = layout.spawnPoint,
    end = layout.extractionPoint.position;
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
        if (parent[b] !== -1 || space.margin[b]! < inset || !bodyHasSupport(grid, centre(b), radius, radius))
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
      for (let k = 1; k < count; k++) if (space.margin[index(lerp(a, b, k / count))]! < inset) return false;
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
  throw Error('未能找到可连续通行的撤离路线');
}

// Retain the original cone, 205px trace and top-level statistics for
// comparisons to before.json. The second probe uses the same positions
// and times, with fresh-save physiology held constant on the whole walk.
// No local penalties, equipment, pursuit or combat are simulated.
const referenceRadiusPx = 205;
export function measureCrossing(
  layout: GeneratedRiftLayout,
  space: CrystalSpace,
  grade: Pick<PollutionGradeDefinition, 'fieldSightPercent'>,
  record?: (p: Vector2, yaw: number, actors: readonly Vector2[], visible: readonly number[]) => void,
) {
  const surface = layout.walkableMask instanceof TileGrid ? layout.walkableMask.surface : undefined;
  const grid = new TileGrid(layout.tileMap, surface),
    start = layout.spawnPoint;
  const enemies = layout.enemySpawns.map(track),
    watch = new Set<number>();
  const visible = (p: Vector2, a: number, e: Vector2, radius = referenceRadiusPx) => {
    const delta = Math.atan2(e.y - p.y, e.x - p.x) - a;
    return Math.cos(delta) > 0.714 && hasLineOfSight(grid, p, e, radius);
  };
  const { MODULE_INITIAL_HP, MODULE_BASE_MAX_HP } = GAME_CONSTANTS.PURIFICATION;
  const pollution = computeStartingChaos(MODULE_INITIAL_HP, MODULE_BASE_MAX_HP);
  const radius = LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(pollution, 0).radiusScale;
  const light = {
    pollution, assimilation: 0, elapsedMs: 0, lampX: 0, lampY: 0, bodyX: 0, bodyY: 0,
    warmRadius: radius, perceptionRadius: radius, rangeScale: (grade.fieldSightPercent ?? 100) / 100,
  };
  const radiusPx = resolveLightEaterExtent(light);
  const sample = createLightEaterSample();
  const identified = new Set<number>();
  let initialCount = 0, firstSeen: number | null = null, emptyMs = 0, longestMs = 0;
  const first = enemies[0]!(0),
    after = enemies[0]!(1400);
  const nearest = Math.min(...enemies.map((at) => dist(start, at(0))));
  let idle = 0,
    gap = 0,
    firstMs = -1,
    ms = 0;
  const inspect = (p: Vector2, a: number) => {
    light.lampX = light.bodyX = p.x;
    light.lampY = light.bodyY = p.y;
    light.elapsedMs = ms;
    let count = 0;
    const inside: number[] = [];
    const actors = enemies.map((at) => at(ms));
    for (const [i, e] of actors.entries()) {
      if (visible(p, a, e)) {
        watch.add(i);
        if (firstMs < 0) firstMs = ms;
        inside.push(i);
      }
      if (visible(p, a, e, radiusPx) && discernible(sampleLightEater(sample, e.x, e.y, light).transmission)) {
        identified.add(i);
        firstSeen ??= ms;
        count++;
      }
    }
    if (ms === 0) initialCount = count;
    emptyMs = count ? 0 : emptyMs + 100;
    longestMs = Math.max(longestMs, emptyMs);
    record?.(p, a, actors, inside);
    idle = inside.length ? 0 : idle + 100;
    gap = Math.max(gap, idle);
    ms += 100;
  };
  // Face the first crossing for two seconds, then head for extraction.
  for (let i = 0; i < 20; i++) inspect(start, 0);
  const path = crossing(layout, space, grid);
  for (let k = 1; k < path.length; k++) {
    const p = path[k - 1]!,
      q = path[k]!,
      n = Math.ceil(dist(p, q) / 8);
    for (let j = 0; j < n; j++) inspect(lerp(p, q, j / n), Math.atan2(q.y - p.y, q.x - p.x));
  }
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  return {
    // Existing machine-readable fields keep their original precision and units.
    nearest: Math.round(nearest),
    nearestDistance: metresText(nearest),
    referenceRadiusPx,
    referenceDistance: metresText(referenceRadiusPx),
    openingSight: {
      pollution, radiusPx, distance: metresText(radiusPx),
      initialCount, firstMs: firstSeen, seen: identified.size, gapMs: longestMs,
    },
    firstMs,
    front: visible(start, 0, first),
    centred: visible(start, 0, after) && Math.abs(after.y - start.y) < 0.38 * (after.x - start.x),
    seen: watch.size,
    gapMs: gap,
    walkMs: ms - 2000,
    nodes: nodes.length,
    guarded: nodes.filter((n) => enemies.some((at) => hasLineOfSight(grid, n.position, at(0), 200))).length,
  };
}
