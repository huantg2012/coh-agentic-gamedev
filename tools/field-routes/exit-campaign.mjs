/** R16 patrol rule 3. Use fresh directories for each group and each repeat.
 * Replace fixed with independent, replication or egress to select a different cohort.
 * node --import tsx tools/field-routes/exit-campaign.mjs --jobs fixed [--attack] > jobs.json
 * JOBS=jobs.json CAPTURE_DIR=... node tools/field-routes/browser.mjs
 * DISTRICT_MAPS=... CAPTURE_DIR=... node --import tsx tools/field-routes/exit-campaign.mjs --capture fixed [--attack]
 * The capture command writes JSON lines to stdout only after the entire set passes. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { riftMetres } from '../../src/config/rift-distance.ts';
import { forecastSight } from '../../src/systems/rift-sight.ts';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { exitPlans } from './egress.mjs';
import { checkExposure, frozenWeather } from './environment-record.mjs';
import { compactTrip } from './compact-trip.mjs';
import { checkTrip } from './check-trip.mjs';
import { tripKey } from './metrics.mjs';

const [mode, group, ...flags] = process.argv.slice(2);
assert(mode === '--jobs' || mode === '--capture', 'Expected --jobs or --capture');
assert(!flags.length || (flags.length === 1 && flags[0] === '--attack'), 'Only --attack is supported');
const attackOnly = flags.length === 1;
const plans = exitPlans(group, attackOnly);
const key = (p) => [p.world, p.grade, p.seed].join('-');
const name = (p) => key(p) + '-' + p.route;
assert.equal(new Set(plans.map(key)).size, 30);
assert.equal(new Set(plans.map(name)).size, attackOnly ? 30 : 90);
if (mode === '--jobs') {
  console.log(JSON.stringify(plans));
  process.exit(0);
}

const { DISTRICT_MAPS, CAPTURE_DIR } = process.env;
assert(DISTRICT_MAPS && CAPTURE_DIR, 'Set DISTRICT_MAPS to the rule 3 CSV and CAPTURE_DIR to the browser output');
const read = (file) => readFileSync(file, 'utf8').trim();
const [header, ...lines] = read(DISTRICT_MAPS).split(/\r?\n/);
const columns = header.split(',');
const maps = new Map();
for (const line of lines) {
  const values = line.split(',');
  assert.equal(values.length, columns.length, DISTRICT_MAPS);
  const row = Object.fromEntries(columns.map((k, i) => [k, values[i]]));
  if (row.grade !== 'severe') continue;
  const id = key(row);
  assert(!maps.has(id), 'Duplicate map ' + id);
  assert.equal(row.watch_rule, '3', id);
  assert.match(row.identity, /^[a-f0-9]{8}$/, id);
  assert(row.effective_seed && row.cache && +row.decks > 0 && +row.rooms > 0, id);
  maps.set(id, { ...row, weather: frozenWeather(row) });
}
assert.deepEqual([...maps.keys()].sort(), [...new Set(plans.map(key))].sort(), 'Different cohort in DISTRICT_MAPS');

const rows = [];
const sight = riftMetres(forecastSight('severe', 15, 0));
const requests = new Map();
for (const plan of plans) {
  const id = name(plan);
  const map = maps.get(key(plan));
  if (!requests.has(map)) {
    // A repeat must not pick up existing attacks from a three-route campaign.
    if (attackOnly) {
      for (const route of ['avoid', 'return'])
        assert(!existsSync(join(CAPTURE_DIR, key(plan) + '-' + route + '.json')), 'Use a fresh attack directory');
    }
    const recipe = createR100ProductionRecipe(plan.world, plan.seed, plan.grade);
    assert.equal(recipe.package.algorithmRevision, 16, id);
    assert.equal(recipe.watchRule, 3, id);
    assert.deepEqual(recipe.weather, map.weather, id);
    assert.equal(recipe.districts.archetype, map.archetype, id);
    requests.set(map, checkpointChecksum(recipe));
  }
  const r = compactTrip(JSON.parse(read(join(CAPTURE_DIR, id + '.json'))), true);
  assert.deepEqual(r.options, plan, id);
  assert.equal(tripKey(r), id);
  assert.equal(r.requested, plan.seed, id);
  assert(r.wall.length === 2 && r.wall.every((ms) => Number.isFinite(ms) && ms >= 0), id);
  assert.equal(r.gradeRules, 2, id);
  assert.equal(r.space.revision, 16, id);
  assert.equal(r.space.climate.watchRule, 3, id);
  assert.equal(r.space.recipe, requests.get(map), id);
  assert.equal(r.hash, map.identity, id);
  assert.equal(r.actual, +map.effective_seed, id);
  assert.equal(r.goal, map.cache, id);
  assert.deepEqual(r.start.at, [+map.spawn_x, +map.spawn_y], id);
  assert(Math.abs(r.start.forwardMetres - sight) < .04, id);
  assert.equal(r.space.archetype, map.archetype, id);
  assert.equal(r.space.rooms, +map.rooms, id);
  assert.equal(r.space.decks, +map.decks, id);
  const { minHeight, maxHeight, metres, topMs, belowMs, indoorsMs } = r.space;
  assert([minHeight, maxHeight, metres].every(Number.isFinite) && minHeight <= maxHeight && metres >= 0, id);
  assert([topMs, belowMs, indoorsMs].every((t) => Number.isInteger(t) && t >= 0 && t <= r.end.ms), id);
  assert(topMs + belowMs <= r.end.ms, id);
  const unfinished = ['timeout', 'missed-exit', 'stranded'].includes(r.reason);
  assert(unfinished || (r.saved && r.returned && ['extract', 'player_died'].includes(r.reason)), id);
  checkTrip(r, id, unfinished);
  checkExposure(r, map.weather);
  rows.push(r);
}
console.log(rows.map((r) => JSON.stringify(r)).join('\n'));
