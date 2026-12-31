/** Sealed before testing the return-guard experiment. This group is only for
 * final confirmation, including maps with no change. Never use it to tune. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { seeds, worlds } from './jobs.mjs';
import { independentSeeds } from './independent.mjs';
import { replicationSeeds } from './replication.mjs';
import { egressSeeds } from './egress.mjs';

export const forageSeeds = Array.from(
  { length: 10 },
  (_, i) => (Math.imul(i + 1, 668265263) + 20270103) >>> 0,
);
assert.equal(new Set([...seeds, ...independentSeeds, ...replicationSeeds, ...egressSeeds, ...forageSeeds]).size, 50);

export function foragePlans() {
  return forageSeeds.flatMap((seed) =>
    worlds.flatMap((world) =>
      ['attack', 'avoid', 'return'].map((route) => ({ world, seed, grade: 'severe', route, fixed: true })),
    ),
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(forageSeeds.join(','));
