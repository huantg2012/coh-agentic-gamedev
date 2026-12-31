/** Current revision-16 campaign. Each trip enters through the normal gate using
 * the existing QA input pilot and a clean storage context. Only the dev URL
 * pins the requested seed and world. No reroll on death or loss. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { checkpointChecksum } from '../../src/types/rift-checkpoint.ts';
import { arenas, jobs } from './jobs.mjs';
import { independentPlans } from './independent.mjs';
import { replicationPlans } from './replication.mjs';
import { severeSeries } from './severe-series.mjs';

const { CAPTURE_DIR: out } = process.env;
assert(out, 'Set CAPTURE_DIR to a fresh directory for this campaign');
const flags = process.argv.slice(2);
const independent = severeSeries(flags);
assert(flags.length === 1 && !independent?.archived && (independent || ['--smoke', '--all'].includes(flags[0])),
  'Specify --smoke, --all, --independent or --replication');
const smoke = flags[0] === '--smoke';
const attacks = jobs('attack');
const first = attacks.filter(j => j.seed === arenas[j.world]);
const remaining = attacks.filter(j => j.seed !== arenas[j.world]);
// Put all nine smoke tests first. A full campaign in the same directory
// reuses those trips. All remaining cases run in matched triples.
const plans = independent?.replication ? replicationPlans() : independent ? independentPlans() : smoke ? first : [
  ...first, ...first.flatMap(j => ['avoid', 'return'].map(route => ({ ...j, route }))),
  ...remaining.flatMap(j => ['attack', 'avoid', 'return'].map(route => ({ ...j, route }))),
];
assert.equal(plans.length, independent ? 90 : smoke ? 9 : 270);
// An empty directory or a resume of this exact manifest is safe. A mixed
// directory makes it easy to associate the wrong log with a valid saved trip.
const manifest = independent ? independent.prefix + '.json' : smoke ? 'r16-smoke.json' : 'r16-jobs.json';
for (const name of ['r16-jobs.json','r16-smoke.json','r16-independent.json','r16-replication.json']) {
  if (existsSync(join(out, name)) && (independent || name.includes('independent') || name.includes('replication')))
    assert.equal(name, manifest, 'Use a separate directory per campaign');
}
if (existsSync(join(out, manifest))) assert.deepEqual(JSON.parse(readFileSync(join(out, manifest), 'utf8')), plans);
const identities = new Map();
for (const job of plans) {
  const { world, seed, grade, route } = job;
  const key = [world, grade, seed].join('-');
  if (!identities.has(key)) {
    const recipe = createR100ProductionRecipe(world, seed, grade);
    assert.equal(recipe.package.algorithmRevision, 16, 'Official departure does not use revision 16');
    identities.set(key, checkpointChecksum(recipe));
  }
  const path = join(out, key + '-' + route + '.json');
  if (existsSync(path)) {
    const row = JSON.parse(readFileSync(path, 'utf8'));
    assert.deepEqual(row.options, job, path);
    assert.equal(row.space?.recipe, identities.get(key), 'Changed campaign inputs at ' + path);
  }
}
mkdirSync(out, { recursive: true });
process.env.JOBS = join(out, manifest);
writeFileSync(process.env.JOBS, JSON.stringify(plans));
await import('./browser.mjs');
