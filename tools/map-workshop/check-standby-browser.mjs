/** Measure the real worker boundary, not the duration of the inventory screen.
 * Use one production bundle and a dev module tree, each on a loopback port.
 * The probe wraps the native Worker only in the isolated measurement tab. */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import { build, createServer, preview } from 'vite';
const tmp = await mkdtemp(resolve('.vite-standby-'));
const config = {
  configFile: false,
  root: tmp,
  cacheDir: join(tmp, 'cache'),
  publicDir: false,
  logLevel: 'error',
  resolve: { alias: { '@': resolve('src') } },
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null, fs: { allow: [resolve('.')] } },
  preview: { host: '127.0.0.1', port: 0, open: false },
  build: { target: 'es2020', outDir: join(tmp, 'out') },
};
const rounded = (n) => Math.round(n * 10) / 10;
const rows = [];
const quick = process.argv.includes('--quick');
const packingMs = process.argv.includes('--immediate') ? 0 : 1000;
const worlds = ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
async function measure(world, grade, seed, standby, page) {
  const value = await page.evaluate(
    async ({ world, grade, seed, standby, packingMs }) => {
      const { RiftGenerationClient, createR100ProductionRecipe, hydrateRiftGeneration } = window.api;
      const native = window.Worker;
      let requests = 0,
        workers = 0,
        closed = 0,
        started = 0;
      window.Worker = class extends native {
        constructor(...args) {
          super(...args);
          workers++;
          this.addEventListener('message', (e) => {
            if (e.data.started && !started) started = performance.now();
          });
        }
        postMessage(...args) {
          requests++;
          return super.postMessage(...args);
        }
        terminate() {
          closed++;
          return super.terminate();
        }
      };
      try {
        const client = new RiftGenerationClient();
        // Either confirm immediately or spend one second packing. No seed selection or
        // generation request may be sent before the player presses Depart.
        if (standby) client.prewarm();
        if (packingMs) await new Promise((resolve) => setTimeout(resolve, packingMs));
        if (requests || workers !== Number(standby)) throw Error('Unexpected generation before confirmation');
        const click = performance.now();
        const generation = createR100ProductionRecipe(world, seed, grade);
        if (
          generation.package.algorithmRevision !== 16 ||
          generation.watchRule !== (grade === 'severe' ? 2 : 1)
        )
          throw Error('Unexpected map revision or patrol deployment');
        const input = { kind: 'departure', generation };
        const requested = performance.now();
        let lastPhase;
        const wire = await client.generate(input, undefined, (step) => {
          lastPhase = step.phase;
        });
        const result = performance.now();
        const map = hydrateRiftGeneration(wire);
        const ready = performance.now();
        if (lastPhase !== 'identity') throw Error('Missing production generation progress');
        if (!map.world || started < requested || closed !== 1 || workers !== 1 || requests !== 1)
          throw Error('Worker did not complete one generation and exit');
        return {
          identity: wire.identity.signature,
          recipe: requested - click,
          worker: started - requested,
          compute: wire.generationMs,
          transfer: result - started - wire.generationMs,
          hydrate: ready - result,
          total: ready - click,
        };
      } finally {
        window.Worker = native;
      }
    },
    { world, grade, seed, standby, packingMs },
  );
  const { identity, ...durations } = value;
  return {
    world,
    grade,
    seed,
    identity,
    packingMs,
    standby,
    ...Object.fromEntries(Object.entries(durations).map(([k, v]) => [k, rounded(v)])),
  };
}
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-timer-throttling'],
});
try {
  await writeFile(
    join(tmp, 'index.html'),
    `<!doctype html><script type="module">
  import { RiftGenerationClient } from '@/generation/rift-generation-client';
  import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
  import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
  window.api = { RiftGenerationClient,createR100ProductionRecipe,hydrateRiftGeneration };
  </script>`,
  );
  for (const bundle of ['release', 'dev']) {
    if (bundle === 'release') await build(config);
    const server = bundle === 'dev' ? await createServer(config) : await preview(config);
    try {
      if (bundle === 'dev') await server.listen();
      const context = await browser.newContext();
      const page = await context.newPage();
      page.on('pageerror', (e) => console.error(e.message));
      await page.goto(server.resolvedUrls.local[0]);
      await page.waitForFunction(() => !!window.api);
      const first = await measure(worlds[0], 'low', 156, false, page);
      console.log(bundle, 'first worker (excluded)', first.worker);
      let i = 0;
      for (const grade of quick ? ['low'] : ['low', 'medium', 'severe']) {
        for (const world of worlds) {
          const seed = world === 'cinder-ridge' ? 92 : 156;
          const pair = [];
          for (const standby of i++ % 2 ? [true, false] : [false, true]) {
            const point = { bundle, ...(await measure(world, grade, seed, standby, page)) };
            rows.push(point);
            pair.push(point);
          }
          assert.equal(pair[0].identity, pair[1].identity);
          const [cold, warm] = pair.sort((a, b) => Number(a.standby) - Number(b.standby));
          console.log(
            bundle,
            world,
            grade,
            cold.identity,
            'start',
            cold.worker,
            warm.worker,
            'ready',
            cold.total,
            warm.total,
          );
        }
      }
      await context.close();
    } finally {
      await server.close();
    }
  }
  const lines = [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).join(','))];
  if (process.env.STANDBY_CSV) await writeFile(process.env.STANDBY_CSV, lines.join('\n') + '\n');
  for (const bundle of ['release', 'dev']) {
    for (const standby of [false, true]) {
      const group = rows.filter((r) => r.bundle === bundle && r.standby === standby);
      const median = (k) => group.map((r) => r[k]).sort((a, b) => a - b)[group.length >> 1];
      console.log(
        bundle,
        standby ? 'preload' : 'on demand',
        group.length,
        'median worker / total',
        median('worker'),
        median('total'),
      );
    }
  }
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
