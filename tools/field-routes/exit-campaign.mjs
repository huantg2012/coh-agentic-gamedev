/** R16 patrol rule 3. Use fresh directories for each group and each repeat.
 * Replace fixed with independent, replication or egress to select a different cohort.
 * node --import tsx tools/field-routes/exit-campaign.mjs --jobs fixed [--attack] > jobs.json
 * JOBS=jobs.json CAPTURE_DIR=... node tools/field-routes/browser.mjs
 * DISTRICT_MAPS=... CAPTURE_DIR=... node --import tsx tools/field-routes/exit-campaign.mjs --capture fixed [--attack]
 * The capture command writes JSON lines to stdout only after the entire set passes. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { exitPlans } from './egress.mjs';
import { key, readPlateRows, verifyExitTrip } from './exit-record.mjs';
import { compactTrip } from './compact-trip.mjs';

const [mode, group, ...flags] = process.argv.slice(2);
assert(mode === '--jobs' || mode === '--capture', 'Expected --jobs or --capture');
assert(!flags.length || (flags.length === 1 && flags[0] === '--attack'), 'Only --attack is supported');
const attackOnly = flags.length === 1;
const plans = exitPlans(group, attackOnly);
const name = (p) => key(p) + '-' + p.route;
assert.equal(new Set(plans.map(key)).size, 30);
assert.equal(new Set(plans.map(name)).size, attackOnly ? 30 : 90);
if (mode === '--jobs') {
  console.log(JSON.stringify(plans));
  process.exit(0);
}

const { DISTRICT_MAPS, CAPTURE_DIR } = process.env;
assert(
  DISTRICT_MAPS && CAPTURE_DIR,
  'Set DISTRICT_MAPS to the rule 3 CSV and CAPTURE_DIR to the browser output',
);
const read = (file) => readFileSync(file, 'utf8').trim();
const maps = readPlateRows(DISTRICT_MAPS);
assert.deepEqual(
  [...maps.keys()].sort(),
  [...new Set(plans.map(key))].sort(),
  'Different cohort in DISTRICT_MAPS',
);

const rows = [];
const requests = new Map();
for (const plan of plans) {
  const id = name(plan);
  const map = maps.get(key(plan));
  if (!requests.has(map)) {
    // A repeat must not pick up existing attacks from a three-route campaign.
    if (attackOnly) {
      for (const route of ['avoid', 'return'])
        assert(
          !existsSync(join(CAPTURE_DIR, key(plan) + '-' + route + '.json')),
          'Use a fresh attack directory',
        );
    }
    const recipe = createR100ProductionRecipe(plan.world, plan.seed, plan.grade);
    assert.equal(recipe.package.algorithmRevision, 16, id);
    assert.equal(recipe.watchRule, 3, id);
    assert.deepEqual(recipe.weather, map.weather, id);
    assert.equal(recipe.districts.archetype, map.archetype, id);
    requests.set(map, checkpointChecksum(recipe));
  }
  const r = compactTrip(JSON.parse(read(join(CAPTURE_DIR, id + '.json'))), true);
  verifyExitTrip(r, plan, map, requests.get(map));
  rows.push(r);
}
console.log(rows.map((r) => JSON.stringify(r)).join('\n'));
