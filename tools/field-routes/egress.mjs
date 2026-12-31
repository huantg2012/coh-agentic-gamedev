/** Reserve a new set of severe requests before changing direct-road
 * coverage. Never inspect their maps while choosing postings. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { seeds, worlds } from './jobs.mjs';
import { independentSeeds } from './independent.mjs';
import { replicationSeeds } from './replication.mjs';

export const egressSeeds = Array.from(
  { length: 10 },
  (_, i) => (Math.imul(i + 1, 3266489917) + 20270102) >>> 0,
);
assert.equal(new Set([...seeds, ...independentSeeds, ...replicationSeeds, ...egressSeeds]).size, 40);

const groups = { fixed: seeds, independent: independentSeeds, replication: replicationSeeds, egress: egressSeeds };

/** Keep the same fixed input and trip order for each cohort, even when only
 * the attacks are repeated. No list of played maps is consulted here. */
export function exitPlans(group, attackOnly = false) {
  assert(Object.hasOwn(groups, group), 'Expected fixed, independent, replication or egress');
  const routes = attackOnly ? ['attack'] : ['attack', 'avoid', 'return'];
  return groups[group].flatMap((seed) =>
    worlds.flatMap((world) => routes.map((route) => ({ world, seed, grade: 'severe', route, fixed: true }))),
  );
}

export function egressPlans() {
  return exitPlans('egress');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(egressSeeds.join(','));
