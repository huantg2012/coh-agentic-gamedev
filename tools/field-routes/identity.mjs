/** Cross-engine admission is checked separately from the playable entry.
 * Compare the same JSON recipe on the CLI and in a clean, empty browser tab. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { baseline } from './jobs.mjs';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { createR100ProductionMap } from '../../src/generation/world-study/r100-production-map.ts';
import { generatedRiftIdentity } from '../../src/generation/rift-generation-identity.ts';

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  await page.route('**/field-identity', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>行程生成核对</title>' }),
  );
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/field-identity');
  const signals = await page.evaluate(async () =>
    (await import('/tools/field-routes/signals.mjs')).readSignals(),
  );
  assert.deepEqual(signals, {
    risks: [true, false, false, true, false, false, false, false, false, false, true, false, false, true],
    search: [false, true],
    warn: true,
    sources: [24, 0],
    unchanged: true,
    intercepted: [
      [0, true, false],
      [0, false, true],
      [1, false, false],
      [0, false, true],
      [0, false, true],
      [0, false, true],
      [1, false, false],
    ],
    shared: [1, 'second', true, true, false, false, false, false, true],
  });
  console.log('命中声圈、可能击倒、核心占位、视野外、静音、追击与无副作用检查通过');
  let errors = 0;
  // On these two patrols an ambiguous U-turn used to select a different
  // search position or reject a complete landmass in one JS runtime.
  const reversal = (x) => x.grade === 'severe' &&
    ((x.id === 'ruptured-film' && x.seed === 6) || (x.id === 'cinder-ridge' && x.seed === 92));
  for (const { id, grade, seed } of baseline.filter((x) => process.argv.includes('--all') || x.seed === 156 || reversal(x))) {
    const r = createR100ProductionRecipe(id, seed, grade);
    const world = createR100ProductionMap(r);
    const remote = await page.evaluate(async (recipe) => {
      const { createR100ProductionMap } = await import('/src/generation/world-study/r100-production-map.ts');
      const { generatedRiftIdentity } = await import('/src/generation/rift-generation-identity.ts');
      const world = createR100ProductionMap(recipe);
      return {
        hash: generatedRiftIdentity(world.layout, recipe, world).signature,
        meta: world.metadata.signature,
        geo: world.native.diagnostics.geometryFingerprint,
        spawns: world.layout.enemySpawns,
        layout: world.layout.seed,
      };
    }, r);
    const local = generatedRiftIdentity(world.layout, r, world).signature;
    if (remote.hash !== local) {
      const delta = world.layout.enemySpawns.flatMap((s, i) => {
        const e = remote.spawns[i];
        return e?.facing === s.facing ? [] : [[i, s.facing, e?.facing]];
      });
      const patched = world.layout.enemySpawns.map((s, i) => ({ ...s, facing: remote.spawns[i]?.facing }));
      const layout = { ...world.layout, enemySpawns: patched };
      const parity = generatedRiftIdentity(layout, r, { ...world, layout }).signature === remote.hash;
      console.log(
        id,
        grade,
        seed,
        remote.layout,
        local,
        remote.hash,
        world.metadata.signature === remote.meta,
        world.native.diagnostics.geometryFingerprint === remote.geo,
        'facingOnly',
        parity,
        delta.length,
        delta[0],
      );
      errors++;
    } else console.log(id, grade, seed, local);
  }
  assert.equal(errors, 0, '本地与浏览器生成签名不一致');
} finally {
  await browser?.close();
  await server.close();
}
