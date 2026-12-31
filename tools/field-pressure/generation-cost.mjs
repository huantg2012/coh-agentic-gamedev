// node tools/field-pressure/generation-cost.mjs /path/to/baseline [fixed | world:grade:seed ...] > results.csv
// Without RIFT_REVISION, use each source tree's live departure.
// RIFT_REVISION=14 or 15 selects the corresponding frozen first-person recipe.
// RIFT_REVISION=16 selects the R16 ledger's patrols (severe rule 2, otherwise 1).
// Direct timing uses each source tree's climate table. For the ledger's original
// weather as well, run node tools/field-pressure/replay-generation-ledger.mjs.
// Set RIFT_PROFILES to an absolute directory only for a separate CPU profile run.
// Optional RIFT_MIDPOINT supplies a third source tree for a separate intermediate version.
// A single coordinator alternates persistent, independent Node processes.
// The clock ends at the production worker's return. Hashing, GC and IPC are outside it.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { resolve } from 'node:path';
import { loadavg } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
// Keep typed array element types and exact bytes, including signed zeros/infinities.
// The V8 wire encoding alone is not stable across compiler warm-up.
function resultHash(result) {
  assert.equal(result.world.layout, result.layout, 'The wire protocol requires one shared layout');
  return digest(JSON.stringify(result, (_, value) => {
    if (value instanceof ArrayBuffer) return ['ArrayBuffer', digest(new Uint8Array(value))];
    if (value instanceof Map || value instanceof Set) return [value.constructor.name, [...value]];
    if (typeof value === 'function' || typeof value === 'symbol') throw Error('Uncloneable value in worker result');
    if (ArrayBuffer.isView(value)) return [value.constructor.name, digest(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))];
    if (value === undefined) return ['undefined'];
    if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return ['number', Object.is(value, -0) ? '-0' : String(value)];
    return value;
  }));
}

// Optional CPU sampling, in a separate run from the comparison used for timing.
const profileDir = process.env.RIFT_PROFILES;
const revision = process.env.RIFT_REVISION;
if (revision) assert(['14', '15', '16'].includes(revision), 'Expected RIFT_REVISION=14, 15 or 16');
if (process.send) {
  const load = name => import(pathToFileURL(resolve('src/generation/' + name + '.ts')).href);
  const recipes = await load('world-study/r100-package');
  const { executeRiftGeneration } = await load('rift-generation-execute');
  // Old timing checkouts need neither the R16 factory nor the workshop.
  const archive = revision === '16' && process.argv[2] === 'replay'
    ? await import('../../src/dev/map-workshop/archive.ts') : undefined;
  function recipeFor(world, grade, seed, record) {
    if (!revision) return recipes.createR100ProductionRecipe(world, seed, grade);
    if (revision === '14') return recipes.createR100AutomaticRecipe(world, seed, grade, true, true);
    if (revision === '15') return recipes.createR100DistrictRecipe(world, seed, grade);
    const rule = grade === 'severe' ? 2 : 1;
    assert.equal(typeof recipes.createR100EnvironmentRecipe, 'function', 'Missing R16 environment factory');
    const frozen = archive?.findArchivedMap(record.csv, { world, grade, seed }, record.identity);
    if (frozen) assert.equal(frozen.watchRule, rule, record.identity);
    const recipe = recipes.createR100EnvironmentRecipe(world, seed, grade, frozen?.weather, rule);
    assert.equal(recipe.package.algorithmRevision, 16);
    assert.equal(recipe.watchRule, rule);
    return recipe;
  }
  process.on('message', async ([world, grade, seed, record]) => {
    try {
      global.gc();
      const generation = recipeFor(world, grade, seed, record);
      const session = profileDir && new Session();
      if (session) {
        session.connect();
        await session.post('Profiler.enable');
        await session.post('Profiler.setSamplingInterval', { interval: 500 });
        await session.post('Profiler.start');
      }
      const started = process.cpuUsage();
      const { generationMs, ...wire } = executeRiftGeneration({kind:'departure', generation});
      const { user, system } = process.cpuUsage(started);
      if (session) {
        const { profile } = await session.post('Profiler.stop');
        session.disconnect();
        const name = [world, grade, seed, process.argv[2]].join('-');
        writeFileSync(resolve(profileDir, name + '.cpuprofile'), JSON.stringify(profile));
      }
      process.send({
        map: [generation.package.algorithmRevision, wire.identity.seed, wire.world.metadata.rejected.length, wire.identity.signature, resultHash(wire)],
        time: [generationMs.toFixed(2), ((user + system) / 1000).toFixed(2)],
      });
    } catch (error) {
      process.send({ error: String(error.stack) });
    }
  });
} else {
  const [baseline, ...selection] = process.argv.slice(2);
  assert(baseline, 'Supply the baseline directory with its own src, tsconfig.json, package.json and node_modules');
  if (profileDir) assert(profileDir === resolve(profileDir), 'Use an existing absolute directory for RIFT_PROFILES');
  const examples = ['crystal-fibre:low:156', 'cinder-ridge:medium:92', 'ruptured-film:medium:417',
    'cinder-ridge:severe:2', 'ruptured-film:severe:77', 'ruptured-film:severe:156'];
  const cases = selection[0] === 'fixed'
    ? readFileSync('docs/qa/rift-space-r15-prepare.csv', 'utf8').trim().split(/\r?\n/).slice(1)
        .map(row => row.split(',')).filter(row => row[3] === 'attack').map(row => row.slice(0, 3).join(':'))
    : selection.length ? selection : examples;
  if (selection[0] === 'fixed') assert.equal(cases.length, 90);
  const start = (cwd, tag) => fork(fileURLToPath(import.meta.url), [tag], {
    cwd, execArgv: ['--expose-gc', '--import', 'tsx'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const middle = process.env.RIFT_MIDPOINT;
  const sources = { base: resolve(baseline), ...(middle ? { middle: resolve(middle) } : {}), current: process.cwd() };
  const tags = Object.keys(sources);
  assert.equal(new Set(Object.values(sources)).size, tags.length, 'Use distinct source directories');
  const children = Object.fromEntries(tags.map(tag => [tag, start(sources[tag], tag)]));
  // Rotate which version runs in the middle across the three worlds.
  // Reverse each triplet on the next seed. Across the fixed set each of
  // the six possible orders occurs 15 times, all pairwise orders are 5:5
  // in every group, and never more than one process measures at a time.
  function order(i) {
    if (!middle) return i % 2 ? [...tags].reverse() : tags;
    const seedIndex = Math.floor(i / 3), offset = (i % 3 + Math.floor(seedIndex / 2)) % 3;
    const rotated = tags.slice(offset).concat(tags.slice(0, offset));
    return seedIndex % 2 ? rotated.reverse() : rotated;
  }
  async function measure(child, job) {
    const data = await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('No response from ' + child.spawnargs.join(' ')));
      child.once('exit', fail);
      child.once('message', data => {
        child.off('exit', fail);
        resolve(data);
      });
      child.send(job);
    });
    if (data.error) throw new Error(data.error);
    return data;
  }
  async function compare(job, sequence) {
    const rows = {};
    for (const tag of sequence) {
      const result = await measure(children[tag], job);
      if (tag !== sequence[0]) {
        const reference = rows[sequence[0]].map;
        assert.deepEqual(result.map, reference,
          'Changed generation result: ' + job.join(':') + ' ' + tag + ' vs ' + sequence[0] + '\n' + JSON.stringify([reference, result.map]));
      }
      rows[tag] = result;
    }
    return rows;
  }
  try {
    console.log(['world,grade,seed,revision,effectiveSeed,retries,identity,wireSha256', middle ? 'order' : 'first',
      ...tags.flatMap(tag => [tag + 'Ms', tag + 'CpuMs']), 'load1m'].join(','));
    await compare(['crystal-fibre', 'low', 156], tags);
    await compare(['cinder-ridge', 'medium', 92], middle ? [...tags].reverse() : tags);
    for (const [i, key] of cases.entries()) {
      const [world, grade, requested] = key.split(':');
      const job = [world, grade, Number(requested)], sequence = order(i);
      const rows = await compare(job, sequence);
      console.log([...job, ...rows.base.map, middle ? sequence.join('>') : sequence[0],
        ...tags.flatMap(tag => rows[tag].time), loadavg()[0].toFixed(2)].join(','));
    }
  } finally {
    for (const child of Object.values(children)) if (child.connected) child.disconnect();
  }
}
