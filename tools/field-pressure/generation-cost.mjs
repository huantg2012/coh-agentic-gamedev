// node tools/field-pressure/generation-cost.mjs /path/to/baseline [fixed | world:grade:seed ...] > results.csv
// Optional RIFT_REVISION=14 or 15 for a frozen first-person recipe. The default is the live departure.
// Set RIFT_PROFILES to an absolute directory only for a separate CPU profile run.
// A single coordinator alternates two persistent, independent Node processes.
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
if (process.send) {
  const load = name => import(pathToFileURL(resolve('src/generation/' + name + '.ts')).href);
  const { createR100ProductionRecipe, createR100AutomaticRecipe, createR100DistrictRecipe } = await load('world-study/r100-package');
  const { executeRiftGeneration } = await load('rift-generation-execute');
  process.on('message', async ([world, grade, seed]) => {
    try {
      global.gc();
      const generation = process.env.RIFT_REVISION === '14' ? createR100AutomaticRecipe(world, seed, grade, true, true)
        : process.env.RIFT_REVISION === '15' ? createR100DistrictRecipe(world, seed, grade)
        : createR100ProductionRecipe(world, seed, grade);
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
  if (process.env.RIFT_REVISION) assert(['14', '15'].includes(process.env.RIFT_REVISION));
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
  assert.notEqual(resolve(baseline), process.cwd(), 'Use separate baseline and current sources');
  const old = start(resolve(baseline), 'base'), current = start(process.cwd(), 'current');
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
  try {
    console.log('world,grade,seed,revision,effectiveSeed,retries,identity,wireSha256,first,baseMs,baseCpuMs,currentMs,currentCpuMs,load1m');
    for (const job of [['crystal-fibre', 'low', 156], ['cinder-ridge', 'medium', 92]]) {
      assert.deepEqual((await measure(old, job)).map, (await measure(current, job)).map);
    }
    for (const [i, key] of cases.entries()) {
      const [world, grade, requested] = key.split(':');
      const job = [world, grade, Number(requested)];
      const rows = [];
      for (const child of i % 2 ? [current, old] : [old, current]) rows.push(await measure(child, job));
      const [a, b] = i % 2 ? rows.reverse() : rows;
      assert.deepEqual(a.map, b.map, 'Changed generation result: ' + key + '\n' + JSON.stringify([a.map, b.map]));
      console.log([...job, ...a.map, i % 2 ? 'current' : 'base', ...a.time, ...b.time, loadavg()[0].toFixed(2)].join(','));
    }
  } finally {
    if (old.connected) old.disconnect();
    if (current.connected) current.disconnect();
  }
}

