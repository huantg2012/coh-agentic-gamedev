/** node --import tsx tools/map-workshop/check-alternate-arrival.ts
 * Three real maps, no browser, writes or game storage. */
import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '@/config/constants';
import { keeperEyeHeight, searchTargetHeight } from '@/config/rift-distance';
import { draftPatrols } from '@/dev/map-workshop/draft-patrols';
import { cell, distance, fromProduction, type Field, type Pin } from '@/dev/map-workshop/model';
import { rehearseApproach } from '@/dev/map-workshop/rehearsal';
import { alternateArrival, searchArrival, type SearchArrival } from '@/dev/map-workshop/search-arrival';
import type { SearchReview } from '@/dev/map-workshop/search-review';
import { inspect, type Inspection } from '@/dev/map-workshop/terrain';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { nextR100StationGap, patrolStepMs, patrolWindowMs } from '@/generation/world-study/r100-patrol-windows';
import { surfaceLayerStep, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { crystalFloors } from '@/systems/rift-host-manifest';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';

type Journey = Extract<SearchArrival, { points: unknown }>;
const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;

// Independent reference. Run the original forward scan with the entire
// roster for every legal spot, with no shared poses, skips or early winner.
function exhaustive(f: Field, c: Inspection, row: SearchReview, base: Journey, host: TileGrid) {
  const surface = c.surface!;
  const sight = new TileGrid(c.tiles, surface);
  const guards = draftPatrols(f);
  const origin = base.points.at(-1)!;
  const exit = f.pins.find((p) => p.kind === 'exit')!;
  const nodes = [...f.pins.filter((p) => p.kind === 'fuel'), ...f.pins.filter((p) => p.kind === 'loot')];
  const paint = f.pins.filter((p) => p.kind === 'paint').flatMap((p) =>
    crystalFloors(Math.floor(p.x / f.hostUnit), Math.floor(p.y / f.hostUnit), host),
  );
  function clear(a: Vector2, b: Vector2) {
    const dx = b.x - a.x, dy = b.y - a.y;
    return surfaceLayerStep(surface, a, b, 0) === 0 &&
      bodyDisplacementFraction(sight, a, half, half, dx, dy) === 1 &&
      f.collision.displacementFraction(a, half, half, dx, dy) === 1;
  }
  const choices: { seat: Vector2; length: number; startMs: number }[] = [];
  for (let y = row.position.y - radius; y <= row.position.y + radius; y += f.unit)
    for (let x = row.position.x - radius; x <= row.position.x + radius; x += f.unit) {
      const seat = { x, y };
      const extra = distance(seat, origin);
      const d = (p: Vector2) => (x - p.x) ** 2 + (y - p.y) ** 2;
      if (!extra || d(row.position) > radius ** 2 || !c.accessible(seat, 0)) continue;
      if (nodes.reduce((a, b) => d(a) < d(b) ? a : b).id !== row.id) continue;
      if (distance(exit, seat) <= Math.min(Math.sqrt(d(row.position)), GAME_CONSTANTS.EXTRACTION.TRIGGER_RADIUS)) continue;
      if (!validSurfaceLayer(surface, seat, 0) || !bodyHasSupport(sight, seat, half, half) ||
          !f.collision.supports(seat, half, half) || !clear(origin, seat) || !clear(seat, origin)) continue;
      if (!surfaceRay(surface, seat, row.position, 0, 0, keeperEyeHeight, searchTargetHeight)) continue;
      if (paint.some((p) => p.col === Math.floor(x / f.hostUnit) && p.row === Math.floor(y / f.hostUnit))) continue;
      if (f.pins.some((p) => p.kind === 'mist' && Math.abs(x - p.x) < f.volumeCols * f.hostUnit / 2 &&
          Math.abs(y - p.y) < f.volumeRows * f.hostUnit / 2)) continue;
      const length = base.length + extra;
      const arrivalMs = (length * 1000) / GAME_CONSTANTS.PLAYER.SPEED;
      const startMs = nextR100StationGap({ sight }, guards, seat, arrivalMs);
      if (startMs === undefined || startMs + patrolWindowMs > base.arrivalMs + 60000) continue;
      if (base.startMs === undefined || startMs < base.startMs) choices.push({ seat, length, startMs });
    }
  return choices.sort((a, b) => a.startMs - b.startMs || a.length - b.length)[0];
}

function rejection(result: SearchArrival, pattern: RegExp) {
  assert('reason' in result);
  assert.match(result.reason, pattern);
}

function editCases(f: Field, c: Inspection, row: SearchReview, seat: Vector2) {
  const origin = row.after!.seat;
  const copy = (pins: Pin[]) => ({ ...f, pins });
  rejection(alternateArrival(copy(f.pins.filter((p) => p.id !== row.id)), { ...c }, row), /移除/);
  const shifted = f.pins.map((p) => p.id === row.id ? { ...p, x: p.x + 1 } : p);
  rejection(alternateArrival(copy(shifted), { ...c }, row), /移位/);
  rejection(alternateArrival(f, { ...c, accessible: () => false }, row), /原站位/);

  // Restrict this fixture to just the two seats. A later pickup ties
  // the existing one at the alternative but not at the original.
  const onlyPair = () => ({ ...c, accessible: (p: Vector2) => !distance(p, origin) || !distance(p, seat) });
  assert('points' in alternateArrival(f, onlyPair(), row));
  const rival: Pin = { id: 'other', kind: 'loot', name: '污染物',
    x: 2 * seat.x - row.position.x, y: 2 * seat.y - row.position.y };
  rejection(alternateArrival(copy([...f.pins, rival]), onlyPair(), row), /附近/);
  const exit = f.pins.map((p) => p.kind === 'exit' ? { ...p, ...seat } : p);
  rejection(alternateArrival(copy(exit), onlyPair(), row), /附近/);
  const paint: Pin = { ...seat, kind: 'paint', name: '附地群落', id: 'paint' };
  rejection(alternateArrival(copy([...f.pins, paint]), onlyPair(), row), /附近/);

  // Legal endpoints do not permit a wall or ramp between them.
  const mid = cell(f, { x: (seat.x + origin.x) / 2, y: (seat.y + origin.y) / 2 });
  for (const key of ['blocked', 'ramps'] as const) {
    const surface = { ...c.surface!, [key]: c.surface![key].slice() };
    surface[key][mid] = 1;
    rejection(alternateArrival(f, { ...onlyPair(), surface }, row), /附近/);
  }
  const unseen = { ...c.surface!, cover: c.surface!.cover.slice() };
  unseen.cover[cell(f, seat)] = 1000;
  rejection(alternateArrival(f, { ...onlyPair(), surface: unseen }, row), /附近/);
  const collision: Field['collision'] = Object.create(f.collision);
  collision.displacementFraction = (p, ...args) =>
    !distance(p, seat) ? 0 : f.collision.displacementFraction(p, ...args);
  rejection(alternateArrival({ ...f, collision }, onlyPair(), row), /附近/);
}

for (const [world, seed] of [['crystal-fibre', 2], ['ruptured-film', 2], ['cinder-ridge', 6]] as const) {
  const grade = 'medium';
  const recipe = createR100ProductionRecipe(world, seed, grade);
  const map = createR100ProductionMap(recipe);
  const host = new TileGrid(map.native!.hostTileMap);
  const field = fromProduction({ world, seed, grade }, recipe, map, 0);
  const c = inspect(field);
  const rows = field.record.searchReview!;
  const snapshot = JSON.stringify([field.pins, rows, map.metadata.searchWindows, field.record.patrols]);
  let tested = 0, found = 0;
  for (const row of rows) {
    const base = searchArrival(field, c, row);
    assert('points' in base);
    const before = structuredClone(base);
    const start = performance.now();
    const result = alternateArrival(field, c, row);
    const cost = performance.now() - start;
    assert.equal(alternateArrival(field, c, row), result);
    assert.equal(searchArrival(field, c, row), base);
    assert.deepEqual(base, before);
    if (base.startMs !== undefined && base.startMs - base.arrivalMs < patrolWindowMs) {
      rejection(result, /无需/);
      continue;
    }
    tested++;
    const best = exhaustive(field, c, row, base, host);
    console.log(world, seed, row.id, base.startMs, best?.startMs, cost.toFixed(1) + 'ms');
    if (!best) {
      rejection(result, /附近/);
      continue;
    }
    found++;
    assert('points' in result && result.startMs !== undefined);
    assert.deepEqual(result.points.slice(0, -1), base.points);
    assert.deepEqual(result.points.at(-1), best.seat);
    assert.equal(result.startMs, best.startMs);
    assert.equal(result.startMs % patrolStepMs, 0);
    assert.equal(result.length, best.length);
    assert.equal(result.arrivalMs, (best.length * 1000) / GAME_CONSTANTS.PLAYER.SPEED);
    assert(result.startMs >= result.arrivalMs && result.startMs + patrolWindowMs <= base.arrivalMs + 60000);
    const walk = rehearseApproach(field, c, result.points)!.baseline;
    assert(Math.abs(walk.duration - result.arrivalMs) < 1e-6);
    assert(distance(walk.samples.at(-1)!, best.seat) < 1e-6);
    assert(walk.samples.every((p) => p.layer === 0));
    if (world === 'ruptured-film' && row.id === 'r100-kindling-contested-1')
      editCases(field, c, row, best.seat);
  }
  assert(tested > 0 && tested < rows.length);
  assert(found > 0);
  assert.equal(JSON.stringify([field.pins, rows, map.metadata.searchWindows, field.record.patrols]), snapshot);
}
