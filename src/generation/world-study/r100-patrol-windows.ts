/** Admission of observable patrol gaps, not a second live AI or a combat solver.
 * Uses the production patrol speed/arrival/pause/turn contract. The 2.4s margin
 * exceeds the 1.2s search action; live physics/approach/alerted pursuit are tested
 * separately. No player state or enemy state is changed by this calculation. */
import { TileGrid } from '@/systems/tile-grid';
import { GAME_CONSTANTS } from '@/config/constants';
import { ENEMY_DATA } from '@/generated/enemy-data';
import { BODY_PROFILE_DATA } from '@/generated/contamination-body-data';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import { resolveNextWaypoint } from '@/systems/ai/behaviors';
import { degToRad, shortestArc, stepAngleToward } from '@/utils/math';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { EnemySpawnData } from '@/types/map-types';
import type { Vector2 } from '@/types/game-types';
import type { MasterWorld } from './r100-master-world';

const STEP_MS = 100, OBSERVATION_MS = 60000, WINDOW_MS = 2400;
export interface R100PatrolWindow {
  readonly id: string;
  readonly seat: Readonly<Vector2>;
  readonly startMs: number;
  readonly durationMs: number;
}
interface Track { position: Vector2; facing: number; index: number; direction: 1 | -1; pause: number;
  readonly points: readonly Vector2[]; readonly spawn: EnemySpawnData; readonly speed: number }
function advance(track: Track, stableReversal: boolean): void {
  if (track.pause > 0) {
    track.pause -= STEP_MS;
    if (track.pause <= 0) {
      const next = resolveNextWaypoint(track.spawn.patrol.mode, track.points.length, track.index, track.direction);
      track.index = next.index; track.direction = next.direction;
    }
    return;
  }
  const point = track.points[track.index]!, dx = point.x - track.position.x, dy = point.y - track.position.y, distance = Math.hypot(dx, dy);
  if (distance <= GAME_CONSTANTS.AI.ARRIVE_EPSILON) { track.pause = track.spawn.patrol.pauseMs ?? GAME_CONSTANTS.AI.WAYPOINT_PAUSE_MS; return; }
  const target = Math.atan2(dy, dx), delta = target - track.facing;
  const step = degToRad(GAME_CONSTANTS.AI.TURN_RATE) * STEP_MS / 1000;
  // At a U-turn both arcs are valid. atan2 can put the difference one ULP
  // either side of pi on different engines. Pick the sign before wrapping,
  // or a single frame can reject a whole map for lack of a search window.
  track.facing = stableReversal && Math.abs(Math.abs(delta) - Math.PI) < 1e-12
    ? shortestArc(track.facing + Math.sign(delta) * step)
    : stepAngleToward(track.facing, target, step);
  const move = Math.min(distance, track.speed * STEP_MS / 1000);
  track.position.x += dx / distance * move; track.position.y += dy / distance * move;
}
// The workshop previews unalerted patrols at the same cadence as the
// admission test. The caller owns each mutable track, never the live scene.
export { STEP_MS as patrolStepMs, advance as advancePatrolTrack, sees as patrolSees, WINDOW_MS as patrolWindowMs };
export function createPatrolTrack(spawn: EnemySpawnData): Track {
  return { spawn, position: { x: (spawn.spawn.col + .5) * 8, y: (spawn.spawn.row + .5) * 8 },
    facing: degToRad(spawn.facing), index: 1, direction: 1, pause: 0,
    points: spawn.patrol.waypoints.map(cell => ({ x: (cell.col + .5) * 8, y: (cell.row + .5) * 8 })),
    speed: (spawn.patrolRules?.patrolSpeed ?? ENEMY_DATA[spawn.type].patrolSpeed) * (BODY_PROFILE_DATA[spawn.form!.substrate]?.moveScale ?? 1) };
}

function sees(world: Pick<MasterWorld, 'sight'>, track: Track, point: Readonly<Vector2>): boolean {
  const data = ENEMY_DATA[track.spawn.type], dx = point.x - track.position.x, dy = point.y - track.position.y, distance = Math.hypot(dx, dy);
  // Allow a body's positional/turning error; never admit a point at a mathematical cone edge.
  if (distance < GAME_CONSTANTS.AI.STANDOFF_DISTANCE + 8) return true;
  if (distance > (track.spawn.patrolRules?.sight ?? data.sightRange) + 8 || !hasLineOfSight(world.sight, track.position, point, (track.spawn.patrolRules?.sight ?? data.sightRange) + 8)) return false;
  const angle = Math.abs(shortestArc(Math.atan2(dy, dx) - track.facing));
  return angle <= degToRad(data.sightHalfAngleCore + 12)
    || (distance <= data.sightRangePeriph + 8 && angle <= degToRad(data.sightHalfAnglePeriph + 12));
}

export function findR100PatrolWindows(world: MasterWorld, enemies: readonly EnemySpawnData[],
  nodes: readonly { readonly id: string; readonly position: Readonly<Vector2> }[],
  canReach?: (position: Readonly<Vector2>, target: Readonly<Vector2>) => boolean, stableReversal = false,
  finished?: Pick<MasterWorld, 'sight'>): readonly R100PatrolWindow[] {
  if (enemies.some(enemy => enemy.patrol.mode === 'static' || enemy.patrol.waypoints.length < 2)) return [];
  const tracks = enemies.map(spawn => ({
    track: createPatrolTrack(spawn),
    reach: Math.max(GAME_CONSTANTS.AI.STANDOFF_DISTANCE, spawn.patrolRules?.sight ?? ENEMY_DATA[spawn.type].sightRange) + 8,
  }));
  const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS, grid = new TileGrid(world.layout.tileMap);
  const paint = new Set(world.pollution.paintCells.map(p => `${Math.floor(p.x / 32)},${Math.floor(p.y / 32)}`));
  const pending = nodes.map(node => {
    const seats: { position: Vector2; elapsed: number }[] = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let dy = -radius; dy <= radius; dy += 8) for (let dx = -radius; dx <= radius; dx += 8) {
      const position = { x: node.position.x + dx, y: node.position.y + dy };
      if (Math.hypot(dx, dy) > radius || !bodyHasSupport(grid, position, 10, 10)
        || (canReach !== undefined && !canReach(position, node.position))
        || !hasLineOfSight(world.sight, position, node.position, radius + .001)) continue;
      const col = Math.floor(position.x / 32), row = Math.floor(position.y / 32);
      // Preserve an actual dry station even when the volume is releasing. This
      // does not remove pollution from the approach or grant a safe travel path.
      if (paint.has(`${col},${row}`) || world.pollution.volumes.some(box => col >= box.minCol && col <= box.maxCol && row >= box.minRow && row <= box.maxRow)) continue;
      seats.push({ position, elapsed: 0 });
      minX = Math.min(minX, position.x); maxX = Math.max(maxX, position.x);
      minY = Math.min(minY, position.y); maxY = Math.max(maxY, position.y);
    }
    return { node, seats, minX, minY, maxX, maxY, done: false };
  });
  const windows: R100PatrolWindow[] = [], nearby: Track[] = [];
  for (let elapsed = STEP_MS; elapsed <= OBSERVATION_MS && windows.length < nodes.length; elapsed += STEP_MS) {
    for (const { track } of tracks) advance(track, stableReversal);
    for (const item of pending) {
      if (item.done || !item.seats.length) continue;
      // A patrol outside this frame's sight and standoff range on either
      // axis cannot see any admitted seat. Preserve order and run the exact
      // cone, occlusion and contact tests even at the range boundary.
      nearby.length = 0;
      for (const { track, reach } of tracks) {
        const { x, y } = track.position;
        if (x - item.maxX > reach || item.minX - x > reach || y - item.maxY > reach || item.minY - y > reach) continue;
        nearby.push(track);
      }
      for (const seat of item.seats) {
        // When rechecking after construction a single continuous interval
        // must survive both ray tests. Two disjoint gaps are not usable.
        seat.elapsed = nearby.some(track => sees(world, track, seat.position)
          || (finished && sees(finished, track, seat.position))) ? 0 : seat.elapsed + STEP_MS;
        if (seat.elapsed < WINDOW_MS) continue;
        windows.push({ id: item.node.id, seat: seat.position, startMs: elapsed - seat.elapsed, durationMs: seat.elapsed });
        item.done = true; break;
      }
    }
  }
  return windows;
}

/** A later change to a patrol must leave the original station and time
 * usable. These are the sampled instants of the admitted window, including
 * the final step. This check is for the stable reversal model only. */
export function preservesR100PatrolWindows(
  world: Pick<MasterWorld, 'sight'>, spawn: EnemySpawnData, windows: readonly R100PatrolWindow[],
): boolean {
  if (!windows.length) return true;
  const track = createPatrolTrack(spawn);
  const until = Math.max(...windows.map((w) => w.startMs + w.durationMs));
  for (let elapsed = STEP_MS; elapsed <= until; elapsed += STEP_MS) {
    advance(track, true);
    for (const w of windows) {
      if (elapsed > w.startMs && elapsed <= w.startMs + w.durationMs && sees(world, track, w.seat)) return false;
    }
  }
  return true;
}

/** Editor query. Start the patrol clock at entry and examine full 100ms
 * intervals only after arrival, never the earlier deployment window. */
export function nextR100StationGap(
  world: Pick<MasterWorld, 'sight'>, enemies: readonly EnemySpawnData[], seat: Readonly<Vector2>,
  arrivalMs: number, lookAheadMs = OBSERVATION_MS,
): number | undefined {
  const until = arrivalMs + lookAheadMs;
  if (!Number.isSafeInteger(Math.ceil(until)) || arrivalMs < 0 || lookAheadMs < WINDOW_MS) return;
  const tracks = enemies.map(createPatrolTrack);
  let clearMs = 0;
  for (let elapsed = STEP_MS; elapsed <= until; elapsed += STEP_MS) {
    for (const track of tracks) {
      if (track.points.length > 1 && track.spawn.patrol.mode !== 'static') advance(track, true);
    }
    if (elapsed - STEP_MS < arrivalMs) continue;
    clearMs = tracks.some(track => sees(world, track, seat)) ? 0 : clearMs + STEP_MS;
    if (clearMs >= WINDOW_MS) return elapsed - clearMs;
  }
  return undefined;
}
