/** TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-trial.ts */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createContaminantSourceRegions } from '@/generation/contaminant-source-regions';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
import { alternateArrival, searchArrival, type SearchArrival } from '@/dev/map-workshop/search-arrival';
import { canCompareSeat, type SearchReview } from '@/dev/map-workshop/search-review';
import { nextR100StationGap } from '@/generation/world-study/r100-patrol-windows';
import { GAME_CONSTANTS } from '@/config/constants';
import { rehearseApproach } from '@/dev/map-workshop/rehearsal';
import { beforeContact, previewPatrols } from '@/dev/map-workshop/patrol-preview';
import { archivedWeather, archivedWatchRule } from '@/dev/map-workshop/archive';
import {
  createR100DistrictRecipe,
  createR100EnvironmentRecipe,
  createR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import { compileNativeVolumeRaster } from '@/generation/world-study/native-volume-raster';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { createRiftHostManifest } from '@/systems/rift-host-manifest';
import { selectMasterSourceCells } from '@/systems/r100-world/source-cells';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';
import { workshopCohort } from './cohort';
import { readDraft, serialize, sourceOf } from '@/dev/map-workshop/draft';
import { applyPatrolLine, changesPanel } from '@/dev/map-workshop/patrol-changes';
import { adjustWatch, patrolUnits } from '@/dev/map-workshop/watch-editor';
import { draftPatrols } from '@/dev/map-workshop/draft-patrols';
import { weatherEntry, weatherLook, weatherSpots } from '@/dev/map-workshop/weather-spots';
import { phaseTime } from '@/dev/map-workshop/weather-panel';
import { footstepScale, weatherAt } from '@/generation/world-study/rift-weather';
import { keeperEyeHeight } from '@/config/rift-distance';
import { floorHeight } from '@/generation/world-study/rift-surface';
import { habitatPlan, habitatPoint } from '@/generation/world-study/rift-habitats';
import {
  cell,
  center,
  fromProduction,
  isEnemy,
  labels,
  type Field,
  type Pin,
  type Source,
} from '@/dev/map-workshop/model';
import { editFacility, facilities } from '@/dev/map-workshop/facilities';
import { approachPoint } from '@/dev/map-workshop/survey';
import { inspect, regenerateRelief, type Inspection } from '@/dev/map-workshop/terrain';
import { compileTrial } from '@/dev/map-workshop/trial-map';
import { compareSites } from './compare-sites';

const paired = process.argv.includes('--sites');
const stations = process.env.STATION_CSV;
const alternatives = process.env.SEAT_CSV;
if (alternatives) assert(stations && stations !== alternatives);
const rowsForSeats = [
  'world,grade,seed,identity,station,x,y,extra_units,arrival_ms,next_ms,exposed_ms,heard_ms,masked_ms',
];
const rowsForStations = [
  'world,grade,seed,identity,station,initial_x,initial_y,initial_start_ms,x,y,start_ms,turn_group,walk_units,arrival_ms,next_ms,exposed_ms,heard_ms,masked_ms,forward_groups,ahead_groups',
];
const historical = process.argv.includes('--r15');
const cohort = workshopCohort(historical);
const rowsForSites: string[] = [];
if (paired) assert(process.argv.includes('--cohort'), 'Use --cohort --sites');
if (stations)
  assert(process.argv.includes('--cohort') && !historical, 'Station export requires the revision 16 cohort');

function compareApproach(
  f: Field,
  c: Inspection,
  entry: SearchReview,
  original: Exclude<SearchArrival, { reason: string }>,
  identity: string,
) {
  const first = [f.world, f.grade, f.seed, identity, entry.id];
  const route = alternateArrival(f, c, entry);
  assert.equal(alternateArrival(f, c, entry), route);
  assert.equal(searchArrival(f, c, entry), original);
  if ('reason' in route) {
    assert(route.reason.includes('附近'), route.reason);
    // A failed search stays in the denominator. It has no alternative
    // coordinate, route, or weather measurements.
    rowsForSeats.push([...first, ...Array(8).fill('')].join(','));
    return;
  }
  const { points, startMs, arrivalMs, length } = route;
  const p = points.at(-1)!;
  const q = original.points.at(-1)!;
  assert.deepEqual(points.slice(0, -1), original.points);
  assert(c.accessible(p, 0));
  const extra = Math.hypot(p.x - q.x, p.y - q.y);
  assert(extra > 0 && extra <= 2 * GAME_CONSTANTS.LOOT.SEARCH_RADIUS);
  assert(Math.abs(length - original.length - extra) < 1e-6);
  assert(startMs !== undefined && startMs >= arrivalMs && startMs + 2400 <= original.arrivalMs + 60000);
  assert(original.startMs === undefined || startMs < original.startMs);
  const sight = new TileGrid(c.tiles, c.surface);
  assert.equal(nextR100StationGap({ sight }, draftPatrols(f), p, arrivalMs), startMs);
  const preview = rehearseApproach(f, c, points);
  assert(preview);
  const { samples, duration, exposedMs, heardMs, maskedMs } = preview.baseline;
  const end = samples.at(-1)!;
  assert(Math.abs(duration - arrivalMs) < 1e-6);
  assert(Math.hypot(end.x - p.x, end.y - p.y) < 1e-6);
  assert(samples.every((s) => !s.stop && s.layer === 0));
  const ms = (n: number) => n.toFixed(3);
  rowsForSeats.push([...first, p.x, p.y, ms(extra), ms(arrivalMs), startMs, ms(exposedMs), ms(heardMs),
    ms(maskedMs)].join(','));
}

function admit({ map }: ReturnType<typeof compileTrial>) {
  const { layout, native } = map;
  const master = hydrateR100MasterWorld(native, layout);
  selectMasterSourceCells(master);
  createContaminantSourceRegions({
    grid: new TileGrid(layout.tileMap),
    spawn: layout.spawnPoint,
    nodes: [...layout.kindlingNodes, ...layout.contaminantNodes],
    seed: layout.seed,
  });
  return createRiftHostManifest(layout, native.hostTileMap, undefined, true);
}

const locationsOnly = process.argv.includes('--weather-starts');
const starts = { over: 0, under: 0, room: 0, roof: 0 };

function checkAnchor({ map }: ReturnType<typeof compileTrial>, expected: Vector2) {
  assert.deepEqual(map.layout.spawnPoint, expected);
  assert.deepEqual(map.sample.spawn, expected);
  assert.deepEqual(map.native.sample.spawn, expected);
  assert.equal(map.native.definition.spawn_x, expected.x);
  assert.equal(map.native.definition.spawn_y, expected.y);
}

if (locationsOnly) assert(!historical && !paired && !stations && !alternatives, 'Use --weather-starts separately');
function check(source: Source, edits: boolean, signature?: string, col?: (name: string) => string) {
  const generation = historical
    ? createR100DistrictRecipe(source.world, source.seed, source.grade)
    : col
      ? createR100EnvironmentRecipe(source.world, source.seed, source.grade, archivedWeather(col), archivedWatchRule(col, source.grade))
      : createR100ProductionRecipe(source.world, source.seed, source.grade);
  const wire = structuredClone(executeRiftGeneration({ kind: 'departure', generation }));
  const { world, layout } = hydrateRiftGeneration(wire);
  assert(world?.native?.surface);
  if (signature) assert.equal(wire.identity.signature, signature);
  const base = fromProduction(source, generation, world, wire.generationMs);
  const check = inspect(base);
  assert.deepEqual(Array.from(check.invalid), []);
  assert.deepEqual(check.issues, []);
  if (locationsOnly || (!historical && !col)) {
    assert(base.weather.cycle);
    const original = JSON.stringify(serialize(base));
    const inspectable = weatherSpots(base, check);
    if (col) assert.equal(inspectable.length, 2 + 2 * Number(col('rooms')));
    for (const spot of inspectable) {
      const entry = weatherEntry(base, spot, phaseTime(base.weather, '50'));
      const eye = { x: spot.x, z: spot.y };
      if (spot.layer === undefined) {
        assert(!entry && spot.id.startsWith('roof-'));
        assert.equal(weatherLook(spot, eye, { x: spot.x + 1, z: spot.y }), undefined);
        starts.roof++;
        continue;
      }
      assert(entry);
      const turn = (dx: number, dz: number) => weatherLook(spot, eye, { x: eye.x + dx, z: eye.z + dz });
      const facing = (look: ReturnType<typeof weatherLook>) => weatherEntry(base, spot, 0, look)!.start.facing;
      const tilt = weatherLook(spot, { ...eye, y: 1 }, { x: eye.x + 0.5, y: 1.5, z: eye.z + 0.5 })!;
      assert(Math.abs(tilt.yaw - Math.PI / 4) < 1e-6);
      assert(Math.abs(tilt.pitch! - Math.atan2(1, Math.SQRT2)) < 1e-6);
      const tilted = weatherEntry(base, spot, 0, tilt)!.start;
      assert.deepEqual(tilted.look, { yaw: tilt.yaw, pitch: tilt.pitch });
      assert(!weatherEntry(base, spot, 0, { ...tilt, id: 'previous' })!.start.look);
      for (const [yaw, pitch] of [[NaN, 0], [0, Infinity], [4, 0], [0, 2]] as const)
        assert.throws(() => compileTrial(wire, original, { ...tilted, look: { yaw, pitch } }), /起始视角无效/);
      const initial = entry.start.facing;
      assert.equal(facing(turn(spot.dx, spot.dy)), initial);
      assert.equal(facing(turn(-spot.dx, -spot.dy)), { up: 'down', down: 'up', left: 'right', right: 'left' }[initial]);
      assert.equal(facing(turn(-0.1, 1e-6)), 'left');
      assert.equal(facing(turn(-0.1, -1e-6)), 'left');
      assert.equal(facing(turn(0, -0.1)), 'up');
      assert.equal(facing(turn(0, 0.1)), 'down');
      assert.equal(facing(turn(0, 0)), initial);
      assert.equal(facing({ id: 'previous', yaw: turn(-spot.dx, -spot.dy)!.yaw }), initial);
      assert.equal(weatherLook(undefined, eye, { x: eye.x + 1, z: eye.z }), undefined);
      assert.equal(entry.start.layer, spot.layer);
      assert.equal(entry.weather.cycle?.phase, 50);
      const input = { ...serialize(base), weather: entry.weather };
      const trial = compileTrial(wire, JSON.stringify(input), entry.start);
      const { map } = trial;
      checkAnchor(trial, layout.spawnPoint);
      assert.deepEqual(trial.entry, { x: spot.x, y: spot.y, layer: spot.layer, facing: entry.start.facing });
      assert.deepEqual(map.native.surface.weather, entry.weather);
      const range = footstepScale(map.native.surface, spot.x, spot.y, entry.start.layer, 0);
      assert.equal(range, spot.shelter ? 1 : weatherAt(entry.weather, 0).footstep);
      starts[entry.start.layer ? 'over' : spot.id === 'under' ? 'under' : 'room']++;
    }
    assert.equal(JSON.stringify(serialize(base)), original);
    if (locationsOnly) return;
  }
  if (!historical) {
    const entries = base.record.searchReview;
    assert(entries && entries.length === world.metadata.searchWindows?.length);
    if (col) assert.equal(entries.length, +col('stations'));
    assert.equal(new Set(entries.map((e) => e.id)).size, entries.length);
    for (const entry of entries) {
      const { before, after } = entry;
      assert(before && after && after.durationMs >= 2400);
      if (!stations && !edits && !entry.correction) continue;
      const result = searchArrival(base, check, entry);
      if ('reason' in result) throw Error(entry.id + ' ' + result.reason);
      const { length, arrivalMs, startMs } = result;
      assert(Number.isFinite(length) && length > 0 && arrivalMs > 0);
      if (startMs !== undefined) {
        assert(startMs >= arrivalMs && startMs + 2400 <= arrivalMs + 60000 && startMs % 100 === 0);
      }
      const approach = rehearseApproach(base, check, result.points);
      assert(approach, entry.id);
      const journey = approach.baseline;
      const patrols = previewPatrols(journey, approach);
      const end = journey.samples.at(-1)!;
      assert(Math.abs(journey.duration - arrivalMs) < 1e-6 && Math.abs(end.walked - length) < 1e-6);
      assert(Math.hypot(end.x - after.seat.x, end.y - after.seat.y) < 1e-6);
      assert(journey.samples.every((p) => p.layer === 0 && !p.stop));
      if (alternatives && canCompareSeat(result)) compareApproach(base, check, entry, result, wire.identity.signature);
      if (stations)
        rowsForStations.push(
          [
            source.world,
            source.grade,
            source.seed,
            wire.identity.signature,
            entry.id,
            before.seat.x,
            before.seat.y,
            before.startMs,
            after.seat.x,
            after.seat.y,
            after.startMs,
            entry.turnGroup ?? '',
            length.toFixed(3),
            arrivalMs.toFixed(3),
            startMs ?? '',
            journey.exposedMs.toFixed(3),
            journey.heardMs.toFixed(3),
            journey.maskedMs.toFixed(3),
            patrols.filter((r) => r.ready !== undefined).length,
            patrols.filter(beforeContact).length,
          ].join(','),
        );
    }
  }
  const spots = weatherSpots(base, check);
  if (generation.weather?.cycle) {
    const rooms = facilities(base).filter((p) => p.type === 'building');
    const byId = new Map(spots.map((p) => [p.id, p]));
    assert.equal(byId.size, spots.length);
    assert.equal(byId.get('over')!.layer, 1);
    assert.equal(byId.get('under')!.shelter, 'bridge');
    let expected = 2, sheltered = 0;
    for (const room of rooms) {
      const roof = byId.get('roof-' + room.id);
      assert(roof && roof.layer === undefined);
      const pose = room.habitat;
      const stations = pose ? habitatPlan(pose.site).stations : undefined;
      expected += 1 + (stations?.length ?? 1);
      for (let i = 0; i < (stations?.length ?? 1); i++) {
        const spot = byId.get((i === 0 ? 'inside-' : 'station-' + i + '-') + room.id);
        assert(spot && spot.layer === 0);
        if (pose && stations) assert.deepEqual({ x: spot.x, y: spot.y }, habitatPoint(pose, stations[i]!.at));
        // The kiln gallery is covered throughout. The two extra views at
        // the sluice and the wreck face the open channels and broken hull.
        const covered = i === 0 || pose?.site === 'ridge';
        assert.equal(spot.shelter, covered ? 'roof' : undefined);
        if (covered) sheltered++;
      }
    }
    assert.equal(spots.length, expected);
    assert.equal(spots.filter((p) => p.shelter === 'roof').length, sheltered);
    for (const p of spots) {
      if (p.layer === undefined) {
        assert(p.id.startsWith('roof-') && p.dz < 0 && !p.shelter);
        continue;
      }
      assert(check.accessible(p, p.layer));
      assert.equal(p.altitude, floorHeight(check.surface, p.x, p.y, p.layer) + keeperEyeHeight);
      assert.equal(
        footstepScale(check.surface, p.x, p.y, p.layer, 23100),
        p.shelter ? 1 : weatherAt(base.weather, 23100).footstep,
      );
    }
  } else assert.equal(spots.length, 0);
  assert(check.route.length && check.upper && check.districts?.main && check.districts.detour);
  assert.deepEqual(regenerateRelief(base, check).heights, base.heights);
  const untouched = JSON.stringify(serialize(base));
  const trial = compileTrial(wire, untouched);
  assert.equal(trial.entry, undefined);
  assert.equal(trial.map.native.raster, world.native.raster);
  checkAnchor(trial, layout.spawnPoint);
  assert.equal(trial.recipe, wire.identity.generation);
  assert.deepEqual(trial.map.layout.tileMap, layout.tileMap);
  assert.deepEqual(trial.map.layout.enemySpawns, layout.enemySpawns);
  if (!col && !historical) {
    const unit = patrolUnits(base).find((u) => u.members.length > 1 && u.complete);
    assert(unit);
    const turn = adjustWatch(base, unit, 'reverse', check);
    assert.equal(turn.error, undefined);
    const file = JSON.stringify(serialize(turn.field));
    const formation = draftPatrols(readDraft(file).restore(base));
    assert.deepEqual(compileTrial(wire, file).map.layout.enemySpawns, formation);
    for (const post of layout.enemySpawns) {
      const guard = formation.find((e) => e.id === post.id)!;
      if (post.watch?.group !== unit.group) {
        assert.deepEqual(guard, post);
        continue;
      }
      assert.deepEqual(guard.watch, post.watch);
      assert.deepEqual(guard.spawn, post.patrol.waypoints[1]);
      assert.deepEqual(guard.patrol.waypoints, [post.patrol.waypoints[1], post.spawn]);
    }
  }
  // Draft pins store the route but not the duty or facing. Verify the
  // original formation after a JSON round trip, including in the real trial.
  const ledger = world.metadata.replacedPatrols ?? [];
  const groups = new Set(ledger.map((p) => p.watch!.group));
  const changes = changesPanel(base, false);
  assert.equal(changes.includes('id="toggle-changes"'), !!groups.size);
  assert.equal(changes.includes('id="watch-rule"'), !!base.record.watchRule && base.grade === 'severe');
  assert.equal((changesPanel(base,true).match(/data-watch-probe=/g) ?? []).length, groups.size);
  if (groups.size) {
    let updated = base;
    for (const group of groups) {
      const prior = updated;
      updated = applyPatrolLine(prior, group, 'before');
      assert.notEqual(updated, prior);
      assert.deepEqual(applyPatrolLine(updated, group, 'after').pins, prior.pins);
    }
    const file = JSON.stringify(serialize(updated));
    const restored = readDraft(file).restore(base);
    const expected = layout.enemySpawns.map((p) => ledger.find((old) => old.id === p.id) ?? p);
    assert.deepEqual(draftPatrols(restored), expected);
    const old = compileTrial(wire, file);
    assert.deepEqual(old.map.layout.enemySpawns, expected);
    assert.deepEqual(old.map.native.surface.weather, base.weather);
    assert.deepEqual(old.map.layout.kindlingNodes, layout.kindlingNodes);
    assert.deepEqual(old.map.layout.contaminantNodes, layout.contaminantNodes);
    for (const group of groups) updated = applyPatrolLine(updated, group, 'after');
    assert.equal(JSON.stringify(serialize(updated)), untouched);
  }
  assert.deepEqual(trial.map.layout.contaminationPins, layout.contaminationPins);
  assert.deepEqual(trial.map.layout.contaminationDraw.forms, layout.contaminationDraw.forms);
  assert.deepEqual(trial.map.layout.kindlingNodes, layout.kindlingNodes);
  assert.deepEqual(trial.map.layout.contaminantNodes, layout.contaminantNodes);
  // The JSON draft normalizes -0 to 0.
  assert(trial.map.native.surface.heights.every((height, i) => height === world.native!.surface!.heights[i]));
  assert.deepEqual({ ...trial.map.native.crystalPopulation }, world.native.crystalPopulation);
  assert.deepEqual(admit(trial), createRiftHostManifest(layout, world.native.hostTileMap, undefined, true));
  if (paired) {
    const variants = compareSites(
      base,
      check,
      layout,
      world.native.crystalSpace!.margin,
      world.native.diagnostics.expedition,
    );
    if (!rowsForSites.length)
      rowsForSites.push(['world', 'grade', 'seed', 'rule', ...Object.keys(variants[0]!)].join(','));
    for (const [i, r] of variants.entries())
      rowsForSites.push([source.world, source.grade, source.seed, i + 1, ...Object.values(r)].join(','));
  }
  (paired ? console.error : console.log)('底图通过第一人称准入检查', source.world, source.grade, source.seed);
  if (!edits) return;

  const d = serialize(base);
  assert.throws(() => compileTrial(wire, JSON.stringify({ ...d, signature: 'unrelated' })), /不一致/);
  assert.throws(() => compileTrial(wire, JSON.stringify({ ...d, seed: source.seed + 1 })), /底图/);
  const { route, walk } = check;
  const bridge = facilities(base).find((p) => p.deck)!;
  const approach = approachPoint(base, check, bridge);
  assert(approach);
  const nearby = compileTrial(wire, untouched, { ...approach, layer: 0, facing: 'left' });
  checkAnchor(nearby, layout.spawnPoint);
  assert.deepEqual(nearby.map.native.searchSites, trial.map.native.searchSites);
  const upper = { x: bridge.x, y: bridge.y, layer: 1, facing: 'right' } as const;
  checkAnchor(compileTrial(wire, untouched, upper), layout.spawnPoint);
  const removed = editFacility(base, bridge.id, 'toggle');
  const noBridge = compileTrial(wire, JSON.stringify(serialize(removed)));
  assert.throws(() => compileTrial(wire, JSON.stringify(serialize(removed)), upper), /临时试玩起点/);
  assert.throws(() => compileTrial(wire, untouched, { ...upper, x: 0, y: 0, layer: 0 }), /临时试玩起点/);
  assert.equal(noBridge.map.native.surface.decks.length, 0);
  assert(!weatherSpots(removed, inspect(removed)).some((p) => p.id === 'over' || p.id === 'under'));
  assert.equal(trial.map.native.surface.decks.length, 1);
  const missing = editFacility(base, bridge.id, { x: 0, y: 0 });
  assert.throws(() => compileTrial(wire, JSON.stringify(serialize(missing))), /超出地图边界.*X 0/);
  const hidden = serialize(base);
  hidden.pins = hidden.pins.map((p) =>
    p.kind === 'spawn'
      ? {
          ...p,
          x: bridge.x + (bridge.deck!.axis === 'x' ? 80 : 0),
          y: bridge.y + (bridge.deck!.axis === 'y' ? 80 : 0),
        }
      : p,
  );
  assert.throws(() => compileTrial(wire, JSON.stringify(hidden)), /通道|无法到达|开口|落脚/);
  assert(route.length > 30);
  const position = (n: number) => center(base, route[n]!);
  const spawn = position(route.length - 3),
    exit = position(3);
  const cover = position(16);
  const heat = cell(base, spawn);
  const extra: Pin = { id: 'draft-extra', kind: 'loot', name: labels.loot, ...position(8) };
  const fuel = d.pins.find((p) => p.kind === 'fuel')!;
  const patrol = d.pins.find((p) => p.kind === 'patrol')!;
  // Two ends could be more than one unit apart yet fall in the same
  // tile in the actual trial. Also catch either end alone drifting.
  const delta = (base.unit - 1) / 2;
  for (const change of [
    { x: patrol.x + 0.5 },
    { end: { ...patrol.end!, y: patrol.end!.y - 0.5 } },
    {
      x: patrol.x - delta, y: patrol.y - delta,
      end: { x: patrol.x + delta, y: patrol.y + delta },
    },
  ]) {
    const shifted = { ...d, pins: d.pins.map((p) => (p === patrol ? { ...p, ...change } : p)) };
    const file = JSON.stringify(shifted);
    assert.throws(() => readDraft(file).restore(base), /起点和终点须在地格中心/);
    assert.throws(() => compileTrial(wire, file), /起点和终点须在地格中心/);
  }
  const paint = d.pins.filter((p) => p.kind === 'paint');
  const second = {
    ...paint[0]!,
    id: 'draft-paint',
    name: base.choices.find((c) => c.kind === 'paint' && c.name !== paint[0]!.name)!.name,
  };
  const replace = (p: Pin, xy: Vector2) => ({ ...p, x: xy.x, y: xy.y });
  d.pins = d.pins
    .filter((p) => p.kind !== 'paint' && p.kind !== 'mist' && p.kind !== 'patrol')
    .map((p) =>
      p.kind === 'spawn'
        ? replace(p, spawn)
        : p.kind === 'exit'
          ? replace(p, exit)
          : p === fuel
            ? replace(p, position(9))
            : p,
    );
  d.pins.push(second, extra, { id: 'draft-cover', name: labels.cover, kind: 'cover', ...cover });
  d.pins.push({ ...replace(patrol, patrol.end!), id: 'draft-enemy', end: { x: patrol.x, y: patrol.y } });
  d.heights[heat] = d.heights[heat]! + 1;
  d.weather = { ...d.weather, sky: 'rain', fog: 61, light: 43, wind: -33, intensity: 76 };

  // Cut a new opening clear of every pin. Move a real mesh and ensure
  // projection, triangle collision data and environmental anchors are rebuilt.
  const hole = walk.findIndex(
    (v, i) => v === 1 && !d.pins.some((p) => cell(base, p) === i || (p.end && cell(base, p.end) === i)),
  );
  assert(hole > 0);
  d.land = d.land.slice(0, hole) + '0' + d.land.slice(hole + 1);
  d.heights[hole] = 0;
  const rock = d.rocks.find((r) => base.land[cell(base, r) + 1] && cell(base, r) + 1 !== hole)!;
  rock.x += base.unit;
  const edited = compileTrial(wire, JSON.stringify(d));
  const { layout: changed, native } = edited.map;
  admit(edited);
  assert.deepEqual(changed.spawnPoint, spawn);
  checkAnchor(compileTrial(wire, JSON.stringify(d), upper), spawn);
  assert.deepEqual(changed.extractionPoint.position, exit);
  assert.deepEqual(changed.kindlingNodes.find((n) => n.id === fuel.id)?.position, position(9));
  assert.deepEqual(native.searchSites.find((s) => s.nodeId === extra.id)?.position, position(8));
  assert.equal(changed.tileMap.tiles[Math.floor(hole / base.cols)]![hole % base.cols], TileType.VOID);
  assert.equal(native.surface.heights[heat], d.heights[heat]);
  assert.deepEqual(native.surface.weather, d.weather);
  assert(native.surface.structures.some((s) => s.kind === 'cover' && s.x === cover.x && s.y === cover.y));
  assert.equal(native.meshes.find((m) => m.spec.id === rock.id)!.spec.x, rock.x);
  assert.notEqual(native.raster, world.native.raster);
  // Reproject the final meshes (including the adjusted joints) as a reference.
  assert.deepEqual(native.raster, compileNativeVolumeRaster(native.meshes, world.native.raster.config, true));
  assert.equal(changed.enemySpawns.length, 1);
  assert.equal(changed.enemySpawns[0]!.id, 'draft-enemy');
  assert.deepEqual(
    changed.enemySpawns[0]!.patrol.waypoints,
    [...layout.enemySpawns[0]!.patrol.waypoints].reverse(),
  );
  assert.equal(native.crystalPopulation.ENM_BING_01!.name, second.name);
  assert.equal(changed.contaminationPins.corridorAabbs.length, 0);
  assert.equal(native.crystalPopulation.ENM_DING_01, undefined);

  const empty = compileTrial(wire, JSON.stringify({ ...d, pins: d.pins.filter((p) => !isEnemy(p.kind)) }));
  assert.equal(empty.map.layout.enemySpawns.length, 0);
  assert.equal(empty.map.layout.contaminationDraw.forms.length, 0);
  assert.equal(admit(empty).targets.length, 0);
  assert.equal(JSON.stringify(serialize(base)), untouched);
  assert.equal(
    JSON.stringify(serialize(fromProduction(source, generation, world, wire.generationMs))),
    untouched,
  );
  assert.equal(wire.layout.walkableMask, null);
  console.log('地形、岩体、掩体、物资、敌群、空场与天气均保留草案修改，原图不变。');
}

if (process.argv.includes('--cohort')) {
  let failed = 0,
    count = 0;
  for (const file of cohort.files) {
    const rows = readFileSync('docs/qa/' + file + '.csv', 'utf8')
      .trim()
      .split(/\r?\n/);
    const columns = rows.shift()!.split(',');
    for (const row of rows) {
      const values = row.split(',');
      const col = (key: string) => values[columns.indexOf(key)]!;
      const source = sourceOf(col('world'), col('grade'), Number(col('seed')));
      count++;
      try {
        check(source, false, col('identity'), col);
        if (locationsOnly && count % 20 === 0) console.error(count, starts);
      } catch (error) {
        failed++;
        console.error('未通过', source, error);
      }
    }
  }
  assert.equal(count, cohort.count);
  assert.equal(failed, 0);
  if (locationsOnly) {
    assert.equal(starts.over, count);
    assert.equal(starts.under, count);
    assert.equal(starts.room, starts.roof);
    console.log('逐处编译定点试玩并排除屋顶', starts);
  }
  if (paired) console.log(rowsForSites.join('\n'));
  if (stations) writeFileSync(stations, rowsForStations.join('\n') + '\n');
  if (alternatives) writeFileSync(alternatives, rowsForSeats.join('\n') + '\n');
} else {
  check({ world: 'crystal-fibre', grade: 'low', seed: 156 }, true);
  check({ world: 'cinder-ridge', grade: 'medium', seed: 92 }, false);
  check({ world: 'ruptured-film', grade: 'severe', seed: 156 }, false);
}
