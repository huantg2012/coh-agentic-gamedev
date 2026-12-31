/** Reserved after the first independent series, before any further changes
 * to deployment. This is a new group, not a replacement for a bad result. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { seeds, worlds } from './jobs.mjs';
import { independentSeeds } from './independent.mjs';

export const replicationSeeds = Array.from(
  { length: 10 },
  (_, i) => (Math.imul(i + 1, 2246822519) + 20270101) >>> 0,
);
assert.equal(new Set([...seeds, ...independentSeeds, ...replicationSeeds]).size, 30);
export function replicationPlans() {
  return replicationSeeds.flatMap((seed) =>
    worlds.flatMap((world) =>
      ['attack', 'avoid', 'return'].map((route) => ({ world, seed, grade: 'severe', route, fixed: true })),
    ),
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(replicationSeeds.join(','));
