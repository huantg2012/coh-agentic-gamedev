/** Held out through the first station and weather release. Once evaluated,
 * these requests became a development set. Keep the first result separately
 * and include all three journeys, even when the first search fails. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { seeds, worlds } from './jobs.mjs';

export const independentSeeds = Array.from(
  { length: 10 },
  (_, i) => (Math.imul(i + 1, 2654435761) + 20261231) >>> 0,
);
assert.equal(new Set([...seeds, ...independentSeeds]).size, 20);

export function independentPlans() {
  return independentSeeds.flatMap((seed) =>
    worlds.flatMap((world) =>
      ['attack', 'avoid', 'return'].map((route) => ({ world, seed, grade: 'severe', route, fixed: true })),
    ),
  );
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  console.log(independentSeeds.join(','));
