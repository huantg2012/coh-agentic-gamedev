/** Shared by capture and archival verification. A replay uses the recorded
 * weather and patrol rule, even after the live departure table changes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { riftMetres } from '../../src/config/rift-distance.ts';
import { forecastSight } from '../../src/systems/rift-sight.ts';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { checkExposure, checkSevereOpening, frozenWeather } from './environment-record.mjs';
import { checkTrip } from './check-trip.mjs';
import { tripKey } from './metrics.mjs';
import { createR100EnvironmentRecipe } from '../../src/generation/world-study/r100-package.ts';

export const key = (p) => [p.world, p.grade, p.seed].join('-');
export function readPlateRows(file, rule = 3) {
  const [header, ...lines] = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const columns = header.split(',');
  const maps = new Map();
  for (const line of lines) {
    const values = line.split(',');
    assert.equal(values.length, columns.length, file);
    const row = Object.fromEntries(columns.map((k, i) => [k, values[i]]));
    assert.equal(row.grade, 'severe', file);
    const id = key(row);
    assert(!maps.has(id), 'Duplicate map ' + id);
    assert.equal(+row.watch_rule, rule, id);
    assert.match(row.identity, /^[a-f0-9]{8}$/, id);
    assert(row.effective_seed && row.cache && +row.decks > 0 && +row.rooms > 0, id);
    maps.set(id, { ...row, weather: frozenWeather(row) });
  }
  return maps;
}

export function recordedRequest(map) {
  const recipe = createR100EnvironmentRecipe(map.world, +map.seed, map.grade, map.weather, +map.watch_rule);
  assert.equal(recipe.districts.archetype, map.archetype);
  assert.equal(recipe.package.algorithmRevision, 16);
  return checkpointChecksum(recipe);
}

const sight = riftMetres(forecastSight('severe', 15, 0));
export function verifyExitTrip(r, plan, map, request = recordedRequest(map)) {
  const id = key(plan) + '-' + plan.route;
  assert.deepEqual(r.options, plan, id);
  assert.equal(tripKey(r), id);
  assert.equal(r.requested, plan.seed, id);
  assert(r.wall.length === 2 && r.wall.every((ms) => Number.isFinite(ms) && ms >= 0), id);
  assert.equal(r.gradeRules, 2, id);
  assert.equal(r.space.revision, 16, id);
  assert.equal(r.space.climate.watchRule, +map.watch_rule, id);
  assert.equal(r.space.recipe, request, id);
  assert.equal(r.hash, map.identity, id);
  assert.equal(r.actual, +map.effective_seed, id);
  assert.equal(r.goal, map.cache, id);
  assert.deepEqual(r.start.at, [+map.spawn_x, +map.spawn_y], id);
  assert(Math.abs(r.start.forwardMetres - sight) < 0.04, id);
  assert.equal(r.space.archetype, map.archetype, id);
  assert.equal(r.space.rooms, +map.rooms, id);
  assert.equal(r.space.decks, +map.decks, id);
  const { minHeight, maxHeight, metres, topMs, belowMs, indoorsMs } = r.space;
  assert([minHeight, maxHeight, metres].every(Number.isFinite) && minHeight <= maxHeight && metres >= 0, id);
  assert(
    [topMs, belowMs, indoorsMs].every((t) => Number.isInteger(t) && t >= 0 && t <= r.end.ms),
    id,
  );
  assert(topMs + belowMs <= r.end.ms, id);
  const unfinished = ['timeout', 'missed-exit', 'stranded'].includes(r.reason);
  assert(unfinished || (r.saved && r.returned && ['extract', 'player_died'].includes(r.reason)), id);
  checkTrip(r, id, unfinished);
  checkSevereOpening(r, id);
  checkExposure(r, map.weather);
  assert.deepEqual(
    r.events.filter(([, event]) => event === '取到').map(([, , value]) => value),
    r.collected,
    id,
  );
}
