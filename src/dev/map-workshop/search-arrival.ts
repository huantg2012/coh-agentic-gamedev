import { GAME_CONSTANTS } from '@/config/constants';
import { keeperEyeHeight, searchTargetHeight } from '@/config/rift-distance';
import { broadRoute } from '@/generation/world-study/field-patrols';
import { supportsWatchSweep } from '@/generation/world-study/field-watch-clearance';
import {
  advancePatrolTrack,
  createPatrolTrack,
  nextR100StationGap,
  patrolSees,
  patrolStepMs,
  patrolWindowMs,
} from '@/generation/world-study/r100-patrol-windows';
import { surfaceLayerStep, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { draftPatrols } from './draft-patrols';
import { cell, center, colonyArea, distance, type Field, type Pin } from './model';
import type { SearchReview } from './search-review';
import type { Inspection } from './terrain';

export type SearchArrival =
  | { reason: string }
  | { length: number; arrivalMs: number; startMs?: number; points: readonly Vector2[] };

// The inspection and its path results expire together after an edit or undo.
const results = new WeakMap<Inspection, Map<SearchReview, SearchArrival>>();
const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;

/** LootSearchSystem checks fuel before contaminants, replaces a tie with
 * the later node and prefers extraction at equal distance. All nodes here
 * are still uncollected. There are no dropped items on the direct approach. */
function targetAt(pins: Pin[], seat: Vector2) {
  let closest: Pin | undefined;
  let best = GAME_CONSTANTS.LOOT.SEARCH_RADIUS ** 2;
  for (const kind of ['fuel', 'loot'] as const)
    for (const pin of pins) {
      if (pin.kind !== kind) continue;
      const d = (pin.x - seat.x) ** 2 + (pin.y - seat.y) ** 2;
      if (d <= best) {
        best = d;
        closest = pin;
      }
    }
  const exit = pins.find((p) => p.kind === 'exit');
  if (exit && distance(exit, seat) <= Math.min(Math.sqrt(best), GAME_CONSTANTS.EXTRACTION.TRIGGER_RADIUS))
    return exit;
  return closest;
}

function estimate(f: Field, c: Inspection, row: SearchReview): SearchArrival {
  const s = c.surface;
  const spawn = f.pins.find((p) => p.kind === 'spawn');
  const node = f.pins.find((p) => p.id === row.id && p.kind === row.kind);
  if (!s || !spawn || !row.after) return { reason: '缺少地表、出生点或站位记录。' };
  if (!node) return { reason: '草案中已移除这处物资。' };
  const seat = row.after.seat;
  if (!c.accessible(seat, 0) || !validSurfaceLayer(s, seat, 0))
    return { reason: '草案中已无法抵达这个地面站位。' };
  if (distance(seat, node) > GAME_CONSTANTS.LOOT.SEARCH_RADIUS)
    return { reason: '物资已移出这个站位的翻找范围。' };
  const target = targetAt(f.pins, seat);
  if (target !== node)
    return { reason: target?.kind === 'exit' ? '此处会优先触发撤离。' : '此处会先翻找另一份物资。' };
  if (!surfaceRay(s, seat, node, 0, 0, keeperEyeHeight, searchTargetHeight))
    return { reason: '从这个站位看不到草案中的物资。' };
  if (c.invalid.size || c.floating || c.issues.length)
    return { reason: '请先修复草案里标出的问题，再估算空档。' };
  const sight = new TileGrid(c.tiles, s);
  if (!bodyHasSupport(sight, seat, half, half) || !f.collision.supports(seat, half, half))
    return { reason: '这个站位没有足够的落脚空间。' };
  // The reachability tree may use the upper deck. Rebuild a ground-only
  // route to the exact interaction point and verify each full-body sweep.
  const points = broadRoute(sight, spawn, cell(f, seat), (i) => center(f, i), undefined, half);
  const unavailable = { reason: '未找到从出生点走到这个站位的地面路线。' };
  if (!points.length || !f.collision.supports(spawn, half, half)) return unavailable;
  points.push(seat);
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    if (!dx && !dy) continue;
    if (
      surfaceLayerStep(s, a, b, 0) !== 0 ||
      bodyDisplacementFraction(sight, a, half, half, dx, dy) < 1 ||
      f.collision.displacementFraction(a, half, half, dx, dy) < 1
    )
      return unavailable;
    length += Math.hypot(dx, dy);
  }
  const arrivalMs = (length * 1000) / GAME_CONSTANTS.PLAYER.SPEED;
  let guards;
  try {
    guards = draftPatrols(f);
  } catch {
    return { reason: '无法还原草案中的巡逻规则。' };
  }
  const startMs = nextR100StationGap({ sight }, guards, seat, arrivalMs);
  return { length, arrivalMs, startMs, points };
}

export function searchArrival(f: Field, c: Inspection, row: SearchReview): SearchArrival {
  const cache = results.get(c) ?? new Map<SearchReview, SearchArrival>();
  results.set(c, cache);
  const cached = cache.get(row);
  if (cached) return cached;
  const result = estimate(f, c, row);
  cache.set(row, result);
  return result;
}

const alternatives = new WeakMap<Inspection, Map<SearchReview, SearchArrival>>();

// A dry seat must also stay outside releasing volumes and the 21-cell
// crystalFloors footprint. Conservatively avoid its edge even if a partial
// host tile might suppress that particular patch in the trial.
function inColony(f: Field, seat: Vector2) {
  const tile = (v: number) => Math.floor(v / f.hostUnit);
  return f.pins.some((p) => {
    if (p.kind === 'paint')
      return (tile(p.x) - tile(seat.x)) ** 2 + (tile(p.y) - tile(seat.y)) ** 2 <= 5;
    if (p.kind !== 'mist') return false;
    const { x, y, w, h } = colonyArea(f, p);
    return seat.x >= x && seat.x < x + w && seat.y >= y && seat.y < y + h;
  });
}

/** Draft comparison only. Walk the exact original approach, then take
 * one reversible step on the same floor. No new search node, deployment
 * receipt, patrol phase or route search is created for an alternative. */
function compareSeats(f: Field, c: Inspection, row: SearchReview): SearchArrival {
  const node = f.pins.find((p) => p.id === row.id && p.kind === row.kind);
  if (!node) return { reason: '草案中已移除这处物资。' };
  if (node.x !== row.position.x || node.y !== row.position.y)
    return { reason: '物资已移位，请先还原草案中的物资再比较站位。' };
  const original = searchArrival(f, c, row);
  if ('reason' in original) return { reason: '原站位无法估算。' + original.reason };
  if (original.startMs !== undefined && original.startMs - original.arrivalMs < patrolWindowMs)
    return { reason: '原站位等待不足 ' + patrolWindowMs / 1000 + ' 秒，无需另找站位。' };

  const surface = c.surface!;
  const sight = new TileGrid(c.tiles, surface);
  const ground = new TileGrid(c.tiles);
  const origin = original.points[original.points.length - 1]!;
  const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
  const seats: { seat: Vector2; length: number; arrivalMs: number; after: number; checked: number }[] = [];
  for (let dy = -radius; dy <= radius; dy += f.unit)
    for (let dx = -radius; dx <= radius; dx += f.unit) {
      if (dx * dx + dy * dy > radius * radius) continue;
      const seat = { x: node.x + dx, y: node.y + dy };
      const extra = distance(origin, seat);
      if (
        !extra ||
        !c.accessible(seat, 0) ||
        !validSurfaceLayer(surface, seat, 0) ||
        !bodyHasSupport(sight, seat, half, half) ||
        targetAt(f.pins, seat) !== node ||
        inColony(f, seat) ||
        !surfaceRay(surface, seat, node, 0, 0, keeperEyeHeight, searchTargetHeight) ||
        !supportsWatchSweep(ground, sight, f.collision, { a: origin, b: seat })
      )
        continue;
      const length = original.length + extra;
      const arrivalMs = (length * 1000) / GAME_CONSTANTS.PLAYER.SPEED;
      seats.push({ seat, length, arrivalMs, after: arrivalMs, checked: 0 });
    }
  if (!seats.length) return { reason: '附近没有能往返通行、避开群落并翻找这份物资的站位。' };
  seats.sort((a, b) => a.length - b.length);

  // Run all patrols once. A ring holds the 24 poses needed to check a
  // complete interval. Earlier starts win, then the shortest extra step.
  const world = { sight };
  const tracks = draftPatrols(f).map(createPatrolTrack);
  const width = Math.ceil(patrolWindowMs / patrolStepMs);
  const frames: (typeof tracks)[] = Array.from({ length: width }, () => []);
  for (let tick = 1; tick * patrolStepMs <= original.arrivalMs + 60000; tick++) {
    const elapsed = tick * patrolStepMs;
    const startMs = elapsed - width * patrolStepMs;
    if (original.startMs !== undefined && startMs >= original.startMs) break;
    const frame = frames[tick % width]!;
    for (const [i, track] of tracks.entries()) {
      if (track.points.length > 1 && track.spawn.patrol.mode !== 'static') advancePatrolTrack(track, true);
      frame[i] = { ...track, position: { ...track.position } };
    }
    for (const candidate of seats) {
      if (startMs < candidate.after) continue;
      // Check (start, end] backwards. A sighting at time t rules out
      // every overlapping start before t. The rest of this interval is
      // already clear, so the next check only needs the new samples.
      const { seat, length, arrivalMs } = candidate;
      const from = Math.max(startMs, candidate.checked);
      let sample = tick;
      while (
        sample * patrolStepMs > from &&
        !frames[sample % width]!.some((track) => patrolSees(world, track, seat))
      )
        sample--;
      if (sample * patrolStepMs <= from)
        return { points: [...original.points, seat], length, arrivalMs, startMs };
      candidate.after = sample * patrolStepMs;
      candidate.checked = elapsed;
    }
  }
  return { reason: '附近没有找到能更早开始完整翻找的站位。' };
}

export function alternateArrival(f: Field, c: Inspection, row: SearchReview): SearchArrival {
  const cache = alternatives.get(c) ?? new Map<SearchReview, SearchArrival>();
  alternatives.set(c, cache);
  const cached = cache.get(row);
  if (cached) return cached;
  const result = compareSeats(f, c, row);
  cache.set(row, result);
  return result;
}
