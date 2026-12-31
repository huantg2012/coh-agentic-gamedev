/** Compare the original R15 release, a replay of its recipe on the current
 * generator, and an R16 departure. Every sample gets a new real worker.
 * node --import tsx tools/map-workshop/generation-browser-cost.mjs /path/to/r15 [--quick] > costs.csv */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { loadavg } from 'node:os';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { generationTiming } from '../../src/dev/map-workshop/generation-timing.ts';

const old = process.argv[2];
assert(old && resolve(old) !== resolve('.'), 'Provide the original checked-out source root');
const roster = (await readFile('docs/qa/rift-space-r16.csv', 'utf8'))
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((row) => {
    const [world, grade, seed] = row.split(',');
    return { world, grade, seed: Number(seed) };
  });
assert.equal(roster.length, 90);
const arms = ['baseline', 'replay', 'current'];
const phases = ['terrain', 'master', 'deployment', 'routes', 'surface', 'identity'];
const columns = [
  'world',
  'grade',
  'seed',
  'order',
  'arm',
  'revision',
  'effectiveSeed',
  'attempt',
  'signature',
  'identity',
  'recipeMs',
  'workerMs',
  'computeMs',
  'hydrateMs',
  'totalMs',
  'load1m',
  'validationMs',
  ...phases.map((k) => k + 'Ms'),
  'discardMs',
  'finalLandMs',
  'lastRollMs',
  'terrainCount',
];
const quick = process.argv.includes('--quick');
const tmp = await mkdtemp(resolve('.vite-worker-comparison-'));
const servers = [];
let browser;
async function release(source, label) {
  const root = await mkdtemp(join(tmp, label));
  await writeFile(
    join(root, 'index.html'),
    `<!doctype html><script type="module">
    import { RiftGenerationClient } from '@/generation/rift-generation-client';
    import { createR100ProductionRecipe, createR100DistrictRecipe } from '@/generation/world-study/r100-package';
    import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
    window.api = { RiftGenerationClient, createR100ProductionRecipe, createR100DistrictRecipe, hydrateRiftGeneration };
    </script>`,
  );
  const config = {
    configFile: false,
    root,
    cacheDir: join(root, 'cache'),
    publicDir: false,
    logLevel: 'error',
    resolve: { alias: { '@': resolve(source, 'src') } },
    preview: { host: '127.0.0.1', port: 0, open: false },
    build: { target: 'es2020', outDir: join(root, 'out') },
  };
  await build(config);
  const server = await preview(config);
  servers.push(server);
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => !!window.api);
  return page;
}

async function run(page, job, arm) {
  await page.bringToFront();
  const load1m = loadavg()[0].toFixed(2);
  const { steps, ...value } = await page.evaluate(
    async ({ job: { world, grade, seed }, arm }) => {
      const {
        RiftGenerationClient,
        createR100ProductionRecipe,
        createR100DistrictRecipe,
        hydrateRiftGeneration,
      } = window.api;
      const client = new RiftGenerationClient();
      const Native = window.Worker;
      const steps = [];
      let started,
        count = 0,
        terminated = 0;
      window.Worker = class extends Native {
        constructor(...args) {
          super(...args);
          count++;
          this.addEventListener('message', ({ data }) => {
            if (data.started && started === undefined) started = performance.now();
          });
        }
        terminate() {
          terminated++;
          super.terminate();
        }
      };
      try {
        const click = performance.now();
        const generation = (arm === 'replay' ? createR100DistrictRecipe : createR100ProductionRecipe)(
          world,
          seed,
          grade,
        );
        const request = performance.now();
        const wire = await client.generate(
          { kind: 'departure', generation },
          undefined,
          arm === 'current' ? (step) => steps.push(step) : undefined,
        );
        const received = performance.now();
        const { world: map } = hydrateRiftGeneration(wire);
        const ready = performance.now();
        if (!map || count !== 1 || terminated !== 1 || !(started >= request))
          throw Error('Unexpected worker lifecycle');
        return {
          steps,
          revision: generation.package.algorithmRevision,
          effectiveSeed: wire.identity.seed,
          attempt: map.metadata.attempt,
          signature: map.metadata.signature,
          identity: wire.identity.signature,
          recipeMs: request - click,
          workerMs: started - request,
          computeMs: wire.generationMs,
          hydrateMs: ready - received,
          totalMs: ready - click,
        };
      } finally {
        window.Worker = Native;
      }
    },
    { job, arm },
  );
  assert.equal(value.revision, arm === 'current' ? 16 : 15);
  if (arm === 'current') {
    const timing = generationTiming(steps, value.computeMs);
    assert.equal(timing?.attempts.length, value.attempt + 1);
    const land = steps.filter((s) => s.phase === 'terrain');
    const first = land[0].atMs;
    const selected = land.at(-1).atMs;
    value.validationMs = first;
    for (const phase of phases) value[phase + 'Ms'] = 0;
    for (const [i, s] of steps.entries())
      value[s.phase + 'Ms'] += (steps[i + 1]?.atMs ?? value.computeMs) - s.atMs;
    value.terrainCount = land.length;
    value.discardMs = selected - first;
    value.finalLandMs = value.computeMs - selected;
    value.lastRollMs = timing.attempts.at(-1);
  }
  return { ...job, arm, ...value, load1m };
}

try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-timer-throttling'],
  });
  console.error('Browser', browser.version());
  const base = await release(old, 'baseline');
  const current = await release('.', 'current');
  const play = (job, arm) => run(arm === 'baseline' ? base : current, job, arm);
  // Exclude the first request of each variant. No production model assets,
  // speculative generation, standby worker or extra trip enters the clock.
  for (const arm of arms) await play({ world: 'crystal-fibre', grade: 'low', seed: 156 }, arm);
  console.log(columns.join(','));
  for (const [i, job] of roster.entries()) {
    if (quick && i !== 0 && i !== 8) continue;
    // The CSV is ordered by seed, grade, world. Within each pair of
    // consecutive seeds the same world & grade get exactly reversed orders.
    const shift = ((i % 3) + (Math.floor(i / 3) % 3) + Math.floor(i / 18)) % 3;
    const order = arms.slice(shift).concat(arms.slice(0, shift));
    if (Math.floor(i / 9) % 2) order.reverse();
    const values = {};
    for (const arm of order) values[arm] = await play(job, arm);
    for (const key of ['signature', 'identity', 'attempt', 'effectiveSeed'])
      assert.equal(values.replay[key], values.baseline[key], key);
    for (const arm of order) {
      const row = { ...values[arm], order: order.join('>') };
      console.log(columns.map((k) => (k.endsWith('Ms') ? row[k]?.toFixed(2) : row[k])).join(','));
    }
  }
} finally {
  await browser?.close();
  await Promise.all(servers.map((server) => server.close()));
  await rm(tmp, { recursive: true, force: true });
}
