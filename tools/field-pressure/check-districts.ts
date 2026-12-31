// node --import tsx tools/field-pressure/check-districts.ts [--json|--csv]
//   [--seeds=2,6] [--world=cinder-ridge] [--grade=medium] [--legacy|--candidate]
//   --exit --grade=severe adds the before/after comparison and motion checks.
// stdout is data only. Failures go to stderr and set a nonzero exit status.
import assert from 'node:assert/strict';
import { GAME_CONSTANTS } from '@/config/constants';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { keeperEyeHeight, riftMetres, riftUnitsPerMetre, searchTargetHeight } from '@/config/rift-distance';
import { createR100AutomaticRecipe, createR100DistrictRecipe, createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { distanceFromRoad } from '@/generation/world-study/rift-districts';
import { preservesR100PatrolWindows, type R100PatrolWindow } from '@/generation/world-study/r100-patrol-windows';
import { deckPoint, floorHeight, surfaceLayerStep, surfaceRay, type RiftSurface } from '@/generation/world-study/rift-surface';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import { TileGrid } from '@/systems/tile-grid';
import type { Vector2 } from '@/types/game-types';
import { measureCrossing } from './traverse';
import { compareExit } from './compare-exit';

const worlds = ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
const grades = ['low','medium','severe'] as const;
const args = process.argv.slice(2);
const option = (key: string) => args.find(a => a.startsWith('--' + key + '='))?.split('=')[1];
const selected = (key: string, id: string) => option(key) === undefined || option(key) === id;
const seeds = (option('seeds') ?? '2,6,13,27,49,77,92,156,417,20261225').split(',').map(Number);
const legacy = args.includes('--legacy'), candidate = args.includes('--candidate');
assert(args.every(a => /^--(seeds=[0-9]+(,[0-9]+)*|grade=[a-z]+|world=[a-z-]+|csv|json|legacy|candidate|exit)$/.test(a)));
const crossing = args.includes('--exit');
if (crossing) assert(!candidate && !legacy && option('grade') === 'severe');
assert(!(candidate && legacy) && !(args.includes('--json') && args.includes('--csv')));
assert(worlds.some(w => selected('world', w)) && grades.some(g => selected('grade', g)));
assert(seeds.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff));

const gap = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
const metres = (units: number) => Number(riftMetres(units).toFixed(2));
type ProductionMap = ReturnType<typeof createR100ProductionMap>;

/** Flood the final, furnished ground as a full body. Cardinal steps between
 * supported cell centres cannot cut corners. Decks are optional shortcuts. */
function groundAccess(grid: TileGrid, spawn: Vector2, surface: RiftSurface) {
  const { cols, rows, tileSize: unit } = grid;
  const cell = (p: Vector2) => Math.floor(p.y / unit) * cols + Math.floor(p.x / unit);
  const seats = new Int8Array(cols * rows);
  const start = cell(spawn), queue = [start];
  assert(bodyHasSupport(grid, spawn, 10, 10));
  seats[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!, x = (at % cols + .5) * unit, y = (Math.floor(at / cols) + .5) * unit;
    for (const next of [at - 1, at + 1, at - cols, at + cols]) {
      if (seats[next] !== 0) continue;
      const p = { x: (next % cols + .5) * unit, y: (Math.floor(next / cols) + .5) * unit };
      if (!bodyHasSupport(grid, p, 10, 10)) seats[next] = -1;
      else if (surfaceLayerStep(surface, { x, y }, p, 0) === 0) {
        seats[next] = 1;
        queue.push(next);
      }
    }
  }
  return {
    reachable: (p: Vector2) => seats[cell(p)] === 1,
    // Includes the final perimeter and furnishings, unlike the historical core.
    groundArea: Math.round(queue.length * riftMetres(unit) ** 2),
  };
}

function measureRoutes(map: ProductionMap, surface: RiftSurface) {
  const plan = surface.districts;
  const { layout, native } = map;
  const grid = new TileGrid(layout.tileMap, surface), collision = nativeBodyCollision(native!, layout);
  const terrain = new TileGrid(layout.tileMap);
  const {reachable, groundArea} = groundAccess(grid, layout.spawnPoint, surface);
  for (const centre of [
    ...layout.contaminationPins.paintFloors.map(p=>({x:(p.floorCol+.5)*32,y:(p.floorRow+.5)*32})),
    ...layout.contaminationPins.corridorAabbs.map(p=>({x:(p.coreCol+.5)*32,y:(p.coreRow+.5)*32})),
  ]) {
    assert(reachable(centre) && collision.supports(centre,10,10),'不可接近群落核心 '+JSON.stringify(centre));
  }
  // A ramp is impassable only to the ground grid. On its centreline,
  // verify the actual layer transitions as well as the native body sweep.
  function sweep(a: Vector2, b: Vector2, upper = false) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const at = ' ' + JSON.stringify({ a, b });
    assert.equal(bodyDisplacementFraction(upper ? terrain : grid, a, 10, 10, dx, dy), 1, 'Grid sweep' + at);
    assert.equal(collision.displacementFraction(a, 10, 10, dx, dy), 1, 'Native sweep' + at);
  }
  function crossing(centre: Vector2, end: (sign: number) => Vector2, layer: 0 | 1) {
    for (const sign of [-1, 1]) {
      const a = end(sign), b = end(-sign);
      assert(reachable(a), 'Unreachable entrance ' + JSON.stringify(a));
      sweep(a, b, layer === 1);
      assert.equal(surfaceLayerStep(surface, a, centre, 0), layer, 'Entrance ' + JSON.stringify(a));
      assert.equal(surfaceLayerStep(surface, centre, b, layer), 0, 'Exit ' + JSON.stringify(b));
    }
  }
  for (const d of surface.decks) {
    crossing(d, sign => deckPoint(d, sign * (d.halfLength + 16)), 1);
    crossing(d, sign => deckPoint(d, 0, sign * (d.halfWidth + 16)), 0);
  }
  const rooms = surface.structures.filter(p => p.kind === 'roof');
  for (const room of rooms) {
    // The full 20-unit body must clear both eaves and stand on dry ground.
    crossing(room, sign => room.sizeX > room.sizeY
      ? { x: room.x + sign * (room.sizeX / 2 + 12), y: room.y }
      : { x: room.x, y: room.y + sign * (room.sizeY / 2 + 12) }, 0);
  }
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  const centre = ({ col, row }: { col: number; row: number }) =>
    ({ x: (col + .5) * grid.tileSize, y: (row + .5) * grid.tileSize });
  for (const enemy of layout.enemySpawns) {
    const points = [centre(enemy.spawn), ...enemy.patrol.waypoints.map(centre)];
    if (enemy.patrol.mode === 'loop') points.push(points[1]!);
    for (const [i, a] of points.entries()) {
      assert(reachable(a) && collision.supports(a, 10, 10), 'Patrol post ' + enemy.id);
      const b = points[i + 1];
      if (!b || !gap(a, b)) continue;
      sweep(a, b);
      sweep(b, a);
      assert.equal(surfaceLayerStep(surface, a, b, 0), 0, 'Patrol ' + enemy.id);
      assert.equal(surfaceLayerStep(surface, b, a, 0), 0, 'Patrol return ' + enemy.id);
    }
  }
  // Recheck the admitted physical station after construction. This is not
  // a simulation of the player's arrival, sight, alertness or fight timing.
  const { patrolWindows: earlier } = native!.diagnostics.expedition as { patrolWindows: readonly R100PatrolWindow[] };
  const patrolWindows = map.metadata.searchWindows ?? earlier;
  if (!candidate) {
    assert(map.metadata.searchWindows && patrolWindows.length === earlier.length);
    const changed = patrolWindows.some((w, i) => gap(w.seat, earlier[i]!.seat) > 0);
    assert.equal(!!map.metadata.searchCoverage, changed);
    for (const post of layout.enemySpawns)
      assert(preservesR100PatrolWindows({ sight: grid }, post, patrolWindows), 'No finished gap at ' + post.id);
  }
  const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
  for (const node of nodes) {
    const p = node.position;
    assert(reachable(p) && collision.supports(p, 10, 10), 'Search site ' + node.id);
    if (node.tier === 'safe') continue;
    const window = patrolWindows.find(w => w.id === node.id);
    assert(window && window.durationMs >= 2400, 'Missing patrol window ' + node.id);
    const seat = window.seat;
    assert(reachable(seat) && collision.supports(seat, 10, 10), 'Search seat ' + node.id);
    const nearest = nodes.reduce((best, rival) =>
      gap(seat, rival.position) <= gap(seat, best.position) ? rival : best);
    assert.equal(nearest.id, node.id, 'Another pile has priority at ' + node.id);
    const exit = layout.extractionPoint;
    assert(gap(seat, exit.position) > Math.min(exit.triggerRadius, gap(seat, p)), 'Exit has priority at ' + node.id);
    assert(gap(seat, p) <= radius && surfaceRay(surface, seat, p, 0, 0, keeperEyeHeight, searchTargetHeight), 'Search ray ' + node.id);
  }
  const place = (role: string) => plan.places.find(p => p.role === role)!;
  assert.equal(plan.places.length, 5);
  assert.equal(gap(place('arrival'), layout.spawnPoint), 0);
  assert.equal(gap(place('exit'), layout.extractionPoint.position), 0);
  for (const key of ['cache', 'depth', 'landmark']) {
    const site = place(key), node = nodes.find(n => n.id === site.nodeId);
    assert(node && gap(site, node.position) === 0 && node.tier !== 'safe', key);
    if (key === 'depth') assert.equal(node.tier, 'deep');
    if (key === 'cache') assert.equal(node.tier, 'contested');
  }
  const contains=(room:typeof rooms[number], p:Vector2,pad=0)=>
    Math.abs(p.x-room.x)+pad<=room.sizeX/2 && Math.abs(p.y-room.y)+pad<=room.sizeY/2;
  const indoors=nodes.filter(n=>n.tier!=='safe' && rooms.some(r=>contains(r,n.position,10)));
  const anchored=indoors.filter(n=>plan.places.some(p=>p.nodeId===n.id));
  const main = plan.links.filter(l => l.route === 'main').flatMap(l => l.points);
  function walk(route: 'main' | 'detour') {
    let point: Vector2 = layout.spawnPoint, layer = 0, length = 0, shared = 0, separation = 0;
    const heights = [floorHeight(surface, point.x, point.y)];
    let inside=false, under=false;
    const stops = new Set<string>();
    for (const link of plan.links.filter(l => l.route === route)) {
      assert(link.points.length >= 2 && gap(point, place(link.from)) === 0 && gap(point, link.points[0]!) === 0);
      for (const to of link.points.slice(1)) {
        const dx = to.x - point.x, dy = to.y - point.y, span = gap(point, to);
        sweep(point, to);
        // Length-weight samples at most one grid step apart. Shared means
        // a detour centre comes within one keeper width of the main line.
        const steps = Math.ceil(span / grid.tileSize);
        let from = point;
        for (let i = 1; i <= steps; i++) {
          const next = { x: point.x + dx * i / steps, y: point.y + dy * i / steps };
          layer = surfaceLayerStep(surface, from, next, layer);
          assert(layer >= 0, 'Layer sweep ' + route + ' ' + JSON.stringify({ from, next }));
          heights.push(floorHeight(surface, next.x, next.y, layer));
          if(rooms.some(r=>contains(r,next)))inside=true;
          if(!layer && surface.decks.some(d=>Math.abs(d.x-next.x)<(d.axis==='x'?d.span:d.halfWidth) &&
              Math.abs(d.y-next.y)<(d.axis==='x'?d.halfWidth:d.span)))under=true;
          const distance = distanceFromRoad(next, main);
          if (distance <= 20) shared += span / steps;
          separation = Math.max(separation, distance);
          from = next;
        }
        length += span;
        point = to;
      }
      stops.add(link.to);
      assert.equal(gap(point, place(link.to)), 0);
      assert.equal(layer, 0, 'Place must be reached at ground level');
    }
    assert.equal(gap(point, layout.extractionPoint.position), 0);
    assert(route === 'main' ? stops.has('cache') : stops.has('landmark') && stops.has('depth'));
    const relief = Math.max(...heights) - Math.min(...heights);
    return { length, separation, shared, relief,inside,under };
  }
  const short = walk('main'), deep = walk('detour');
  return {
    archetype: plan.archetype, main_m: metres(short.length), branch_m: metres(deep.length),
    shared_m: metres(deep.shared), shared_pct: Number((100 * deep.shared / deep.length).toFixed(1)),
    separation_m: metres(deep.separation), depth_from_main_m: metres(distanceFromRoad(place('depth'), main)),
    main_relief_m: metres(short.relief), branch_relief_m: metres(deep.relief),
    decks: surface.decks.length, structures: surface.structures.length,
    rooms: rooms.length, sheltered:indoors.length, sheltered_stops:anchored.length,
    main_indoors:short.inside, branch_indoors:deep.inside, main_under:short.under, branch_under:deep.under,
    supply_cover: surface.structures.filter(p => p.kind === 'supply').length,
    patrols: layout.enemySpawns.length, nodes: nodes.length, stations: patrolWindows.length,
    reachable_ground_m2: groundArea,
    cache: place('cache').nodeId, landmark: place('landmark').nodeId, depth: place('depth').nodeId,
  };
}

function measure(world: string, grade: typeof grades[number], seed: number) {
  const recipe = legacy ? createR100AutomaticRecipe(world, seed, grade, true, true)
    : candidate ? createR100DistrictRecipe(world, seed, grade) : createR100ProductionRecipe(world, seed, grade);
  const map = createR100ProductionMap(recipe);
  const { layout, native, metadata } = map;
  assert(native && native.algorithmRevision === (legacy ? 14 : candidate ? 15 : 16));
  const { holes, solids, walkAreaPx2 } = (native.diagnostics.nativeSpatial as {
    gates: { geometry: { metrics: { holes: number; solids: number; walkAreaPx2: number } } }
  }).gates.geometry.metrics;
  const a = layout.spawnPoint, b = layout.extractionPoint.position;
  const first = layout.kindlingNodes.find(n => n.tier === 'safe')!.position;
  const shortest = metadata.extractionRoutePx!;
  // Preserve all fourteen historical columns and their units, order and precision.
  const baseline = {
    world, grade, seed, attempt: metadata.attempt, spawn_x: a.x, spawn_y: a.y,
    first_dx: first.x - a.x, first_dy: first.y - a.y,
    exit_angle_deg_rounded: Math.round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI),
    core_m2: Math.round(walkAreaPx2 / riftUnitsPerMetre ** 2), route_m: metres(shortest),
    detour: Number((shortest / gap(a, b)).toFixed(2)), holes, groups: solids,
  };
  if (legacy) return baseline;
  assert(native.surface?.districts, 'Production map has no district plan');
  assert(native.crystalSpace);
  // Same static probe as field-pressure. This is not a browser observation.
  // Record the outcome for every seed, including late or missing sightings.
  const probe = measureCrossing(layout, native.crystalSpace, recipe.gradeDefinition);
  const weather = native.surface.weather;
  assert.deepEqual(weather,recipe.weather);
  if(!candidate) assert(weather?.cycle);
  assert.equal(probe.referenceRadiusPx, 205);
  return { ...baseline, ...measureRoutes(map, native.surface), straight_m: metres(gap(a, b)),
    geometry_seed: native.geometrySeed, effective_seed: metadata.effectiveSeed, signature: metadata.signature,
    identity: generatedRiftIdentity(layout, recipe, map).signature,
    sentry_front_205: probe.front, sentry_centred_1400ms: probe.centred,
    fog_initial_count: probe.openingSight.initialCount, fog_first_ms: probe.openingSight.firstMs,
    fog_seen: probe.openingSight.seen, fog_gap_ms: probe.openingSight.gapMs,
    ...(weather?.cycle ? {sky:weather.sky,light:weather.light,fog:weather.fog,intensity:weather.intensity,wind:weather.wind,
      period:weather.cycle.period,phase:weather.cycle.phase,swing:weather.cycle.swing,mask:weather.cycle.mask,watch_rule:recipe.watchRule} : {}),
    ...(crossing ? compareExit(world, recipe, map) : {}) };
}

const results: Record<string, unknown>[] = [];
for (const seed of seeds) for (const grade of grades) for (const world of worlds) {
  if (!selected('world', world) || !selected('grade', grade)) continue;
  try {
    const row = measure(world, grade, seed);
    if ('decks' in row && (!row.decks || !row.rooms)) {
      console.error(world, grade, seed, 'Facility coverage', {
        decks: row.decks, rooms: row.rooms, geometrySeed: row.geometry_seed, signature: row.signature,
      });
      process.exitCode = 1;
    }
    if (!args.includes('--json')) {
      if (!results.length) console.log(Object.keys(row).join(','));
      console.log(Object.entries(row).map(([key, value]) =>
        key === 'route_m' || key === 'detour' ? Number(value).toFixed(2) : String(value)).join(','));
    }
    results.push(row);
  } catch (error) {
    console.error(world, grade, seed, error instanceof Error ? error.message : error);
    if (error instanceof Error && 'diagnostics' in error) {
      const trace = error.diagnostics as { rejected?: { seed: number; reason: string }[] };
      for (const row of trace.rejected ?? []) console.error('  ', row.seed, row.reason);
    }
    process.exitCode = 1;
  }
}
if (args.includes('--json')) console.log(JSON.stringify(results, null, 2));
