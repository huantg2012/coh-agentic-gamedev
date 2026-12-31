/** The baseline dependency digest and layout identity were recorded *before*
 * tuning. Reconstruct the old frozen recipe with those values, then go through
 * the real JSON admission and generation path, including deployment retries. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createR100AutomaticRecipe, validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';

import { POLLUTION_GRADE_DEFINITIONS } from '@/generated/rift-pollution-grade-data';

const load = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf-8'));
const policy = load('previous-policy.json');
const cases = load('before.json');
let total = 0;
for (const { id, seed, grade, actual, hash, dependency } of cases) {
  const r = JSON.parse(JSON.stringify(createR100AutomaticRecipe(id, seed, grade, true, true)));
  const hunt = r.contentDefinition.hunt;
  hunt.version = 1;
  hunt.patrol = policy[grade].patrol;
  delete hunt.encounters;
  // Reconstruct the complete pre-field definition, including its original
  // hazard counts. These journeys had no grade-dependent visibility.
  r.gradeDefinition = { ...POLLUTION_GRADE_DEFINITIONS.find(row => row.id === grade), ...policy[grade].curve };
  r.package.dependencyHash = dependency;
  const label = [id, grade, seed].join('/');
  assert(validR100ProductionRecipe(r), label);
  const result = createR100ProductionMap(r);
  assert.equal(result.layout.seed, actual, label);
  assert.equal(generatedRiftIdentity(result.layout, r, result).signature, hash, label);
  assert(!result.layout.enemySpawns.some((s) => s.watch), label);
  if (++total % 10 === 0) console.log('旧局', total, '/', cases.length);
}
assert.equal(total, 90);
