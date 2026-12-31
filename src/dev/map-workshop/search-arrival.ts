import { GAME_CONSTANTS } from '@/config/constants';
import { keeperEyeHeight } from '@/config/rift-distance';
import { broadRoute } from '@/generation/world-study/field-patrols';
import { nextR100StationGap } from '@/generation/world-study/r100-patrol-windows';
import { surfaceLayerStep, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { draftPatrols } from './draft-patrols';
import { cell, center, distance, type Field, type Pin } from './model';
import type { SearchReview } from './search-review';
import type { Inspection } from './terrain';

export type SearchArrival =
  | { reason: string }
  | { length: number; arrivalMs: number; startMs?: number };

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
  // RiftScene uses a 12-unit target for searchable piles, distinct from
  // the ground marker of a loose dropped item.
  if (!surfaceRay(s, seat, node, 0, 0, keeperEyeHeight, 12))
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
  return { length, arrivalMs, startMs };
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
