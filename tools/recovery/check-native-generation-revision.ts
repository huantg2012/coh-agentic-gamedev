/** Historical recipes are actual previous browser departures, not newly minted current data. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createR100ProductionMap } from '../../src/generation/world-study/r100-production-map';
import { createR100ProductionMap as frozenMap } from '../../src/generation/legacy-r100-v2/executor.js';
import { createR100AutomaticRecipe, createR100DistrictRecipe, createR100ProductionRecipe, selectR100ProductionRecipe, validR100ProductionRecipe } from '../../src/generation/world-study/r100-package';
import { generatedRiftIdentity } from '../../src/generation/rift-generation-identity';
import { checkpointChecksum } from '../../src/types/rift-checkpoint';
const records = ['part-a', 'part-b'].flatMap(part => JSON.parse(readFileSync(`docs/qa/artifacts/r100-i06/final-runtime/formal-entry/${part}/report.json`, 'utf8')).cases);
assert.equal(records.length, 60);
// Reopen all recorded worlds, including destinations now closed. A new
// trip must use the live pool: only three worlds still admit departures.
const firstPerson = new Set(['crystal-fibre', 'cinder-ridge', 'ruptured-film']);
for (const record of records) {
  const old = record.identity.generation;
  assert.equal(old.package.algorithmRevision, 2); assert(validR100ProductionRecipe(old));
  const restored = createR100ProductionMap(old), direct = frozenMap(old);
  assert.equal(checkpointChecksum(restored), checkpointChecksum(direct), 'entire structured-clone payload stays exact');
  assert.equal(generatedRiftIdentity(restored.layout, old, restored).signature, record.identity.signature, 'actual prior browser identity stays exact');
  const current = firstPerson.has(record.world)
    ? createR100ProductionRecipe(record.world, old.requestedSeed, record.grade)
    : selectR100ProductionRecipe(old.requestedSeed, record.grade);
  assert(firstPerson.has(current.appearance.worldId));
  if (firstPerson.has(record.world)) assert.equal(current.appearance.worldId, record.world);
  const id = current.appearance.worldId;
  const previous = createR100AutomaticRecipe(id, old.requestedSeed, record.grade, true, true);
  assert.equal(previous.package.algorithmRevision, 14);
  assert.equal(previous.districts, undefined);
  assert.equal(previous.relief, undefined);
  assert(validR100ProductionRecipe(JSON.parse(JSON.stringify(previous))));
  const district = createR100DistrictRecipe(id, old.requestedSeed, record.grade);
  assert.equal(district.package.algorithmRevision,15);
  assert(validR100ProductionRecipe(JSON.parse(JSON.stringify(district))));
  assert(!('weather' in district));
  assert(!validR100ProductionRecipe({...district,weather:current.weather}));
  assert.notEqual(district.package.dependencyHash,current.package.dependencyHash);
  assert.equal(current.package.algorithmRevision,16);
  assert(current.weather?.cycle);
  assert.equal(current.districts?.worldId, id);
  assert.equal(current.relief?.worldId, id);
  assert.equal(current.relief?.siteRule, 3);
  assert(validR100ProductionRecipe(JSON.parse(JSON.stringify(current))));
  assert.notEqual(previous.package.dependencyHash, current.package.dependencyHash);
  for (const field of ['districts', 'relief', 'weather'] as const) {
    const missing = structuredClone(current);
    Reflect.deleteProperty(missing, field);
    assert(!validR100ProductionRecipe(missing), 'Cannot omit the frozen ' + field);
    assert(!validR100ProductionRecipe({ ...previous, [field]: current[field] }), 'Old recipes cannot acquire ' + field);
  }
  assert(!validR100ProductionRecipe({ ...current, relief: { ...current.relief, rise: current.relief!.rise + 1 } }));
  assert(!validR100ProductionRecipe({ ...current, districts: { ...current.districts, name: 'Changed' } }));
  assert.equal(current.contentDefinition.version, 2);
  assert.equal(current.contentDefinition.hunt?.version, 2);
  assert.equal(current.contentDefinition.hunt?.encounters?.grade, record.grade);
  assert.equal(!!current.contentDefinition.hunt?.titan, record.grade === 'severe');
  assert(validR100ProductionRecipe(current));
  const forgedRevision = structuredClone(old); forgedRevision.package.algorithmRevision = 3;
  assert(!validR100ProductionRecipe(forgedRevision), 'old receipt cannot be relabelled');
  const forgedRules = structuredClone(old); forgedRules.contentDefinition.kindling_deep_value += 1;
  assert(!validR100ProductionRecipe(forgedRules), 'old frozen content remains integrity checked');
  const future = structuredClone(current); (future.package as { algorithmRevision: number }).algorithmRevision = current.package.algorithmRevision + 1;
  assert(!validR100ProductionRecipe(future), 'unknown executor cannot be accepted');
}
console.log('PASS 60 actual revision-2 browser identities and exact world payloads; revision-14/15 replay inputs and revision-16 graded departures; mutated/future rejection.');
