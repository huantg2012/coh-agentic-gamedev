/** Local dev server, real workshop and live HMR. All write paths are
 * underneath a throwaway checkout, never the running project or a save. */
import './check-climate-lock.mjs';
import { strict as assert } from 'node:assert';
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { executeRiftGeneration } from '../../src/generation/rift-generation-execute.ts';
import { createR100ProductionRecipe } from '../../src/generation/world-study/r100-package.ts';
import { sampleClimate } from '../../src/generation/world-study/rift-climate.ts';
import { weatherPublish } from './weather-publish.ts';
import { climateRows, climateSource, tablePath, sourcePath } from '../field-pressure/climate-table.ts';

const root = await mkdtemp(resolve('.vite-climate-'));
const table = () => readFile(join(root, tablePath), 'utf8');
const source = () => readFile(join(root, sourcePath), 'utf8');
const initial = await readFile(tablePath, 'utf8');
let server, browser;
try {
  await mkdir(join(root, 'data'));
  await copyFile(tablePath, join(root, tablePath));
  await copyFile('map-workshop.html', join(root, 'map-workshop.html'));
  await writeFile(join(root, 'departure.html'), '<!DOCTYPE html><title>Departure</title>');
  await cp('src', join(root, 'src'), { recursive: true });
  // The real reader selects a locally frozen record by identity. Reproduce
  // one in this throwaway project so the live table can change underneath it.
  const original = createR100ProductionRecipe('crystal-fibre', 156, 'low');
  const frozen = executeRiftGeneration({ kind: 'departure', generation: original }).identity;
  const identity = frozen.signature;
  const { cycle, ...weather } = original.weather;
  const row = { world: 'crystal-fibre', grade: 'low', seed: 156, identity, ...weather, ...cycle };
  await mkdir(join(root, 'docs/qa'), { recursive: true });
  await writeFile(
    join(root, 'docs/qa/rift-space-r16.csv'),
    Object.keys(row).join(',') + '\n' + Object.values(row).join(',') + '\n',
  );
  server = await createServer({
    configFile: false,
    root,
    plugins: [weatherPublish()],
    publicDir: false,
    cacheDir: join(root, 'cache'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, fs: { allow: [root, resolve('node_modules')] } },
    resolve: { alias: { '@': join(root, 'src') } },
    optimizeDeps: { entries: ['map-workshop.html'] },
  });
  await server.listen();
  const url = server.resolvedUrls.local[0],
    endpoint = url + '__map-workshop/weather';
  const send = (data, headers = {}) =>
    fetch(endpoint, {
      method: 'POST',
      headers: {
        Origin: new URL(url).origin,
        'Content-Type': 'application/json',
        'X-COH-Workshop': 'weather',
        ...headers,
      },
      body: JSON.stringify(data),
    });
  const [before, another] = climateRows(initial);
  assert.equal((await fetch(endpoint)).status, 403);
  assert.equal((await send({ before, after: another })).status, 400);
  assert.equal((await send({ before, after: before }, { 'X-COH-Workshop': '' })).status, 403);
  assert.equal((await send({ before, after: { ...before, mask: 26 } })).status, 400);
  assert.equal(await table(), initial);

  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1380, height: 890 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(95000);
  await p.goto(url + 'map-workshop.html?world=crystal-fibre&seed=156&grade=low');
  await p.waitForSelector('#trial:enabled');
  const save = async () => {
    const downloading = p.waitForEvent('download');
    await p.click('#save');
    const file = await (await downloading).path();
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (await p.isVisible('#downloaded')) await p.click('#downloaded');
    return { file, data };
  };
  // Keep the same imported module instance that was present at departure.
  await p.evaluate(async () => {
    const m = await import('/src/generation/world-study/r100-package.ts');
    window.testWeather = (seed, grade) => m.createR100ProductionRecipe('crystal-fibre', seed, grade).weather;
  });
  const first = await save();
  assert.equal(first.data.revision, 16);
  await p.click('[data-stage=weather]');
  await p.waitForSelector('#front-clock:enabled');
  // The two endpoints have the same weather, but distinct paused positions.
  await p.click('[data-front="start"]');
  const at = async (seconds) => {
    await p.waitForFunction((s) => document.getElementById('front-time')?.textContent === s &&
      document.getElementById('front-toggle')?.textContent === '播放', seconds.toFixed(1) + ' 秒');
    assert.equal(await p.inputValue('#front-clock'), String(seconds));
  };
  await at(0);
  const opening = await p.textContent('#front-label');
  await p.press('#front-clock', 'End');
  await at(before.period);
  assert.equal(await p.textContent('#front-label'), opening);
  await p.click('#front-toggle');
  await p.waitForFunction(() => {
    const slider = document.getElementById('front-clock');
    return slider.valueAsNumber > 0 && slider.valueAsNumber < Number(slider.max) / 2;
  });
  await p.press('#front-clock', 'Home');
  await at(0);
  assert.equal(await p.inputValue('#phase'), String(first.data.weather.cycle.phase));
  assert(await p.locator('#undo').isDisabled());
  assert(await p.locator('#publish-weather').isDisabled());
  const period = before.period === 54 ? 47 : 54;
  await p.fill('#period', String(period));
  await p.fill('#phase', String((first.data.weather.cycle.phase + 32) % 100));
  await p.fill('#wind', String(-first.data.weather.wind || 7));
  assert.match(await p.textContent('#weather-changes'), /开场进度/);
  const edited = await save();
  assert.deepEqual(edited.data.baseWeather, first.data.weather);
  const write = async (accept, restore) => {
    const response = accept ? p.waitForResponse((r) => r.url() === endpoint) : undefined;
    let prompt = '';
    p.once('dialog', async (d) => {
      prompt = d.message();
      if (accept) await d.accept();
      else await d.dismiss();
    });
    await p.click('#publish-weather');
    assert(prompt.includes('所有新行程'));
    if (restore) {
      assert(prompt.includes('当前表格与本页天气不同'));
      assert(prompt.includes(restore));
    }
    return response;
  };
  await write(false);
  assert.equal(await table(), initial);
  // This second document has no editor and never sees the write response.
  // Hold a real, idle worker across HMR, then use that instance to depart.
  const other = await ctx.newPage();
  other.on('pageerror', (e) => errors.push(e.message));
  await other.goto(url + 'departure.html');
  const worker = other.waitForEvent('worker');
  await other.evaluate(async () => {
    const { createR100ProductionRecipe } = await import('/src/generation/world-study/r100-package.ts');
    const { RiftGenerationClient } = await import('/src/generation/rift-generation-client.ts');
    const { hydrateRiftGeneration } = await import('/src/generation/rift-generation-protocol.ts');
    const client = new RiftGenerationClient();
    const recipe = () => createR100ProductionRecipe('crystal-fibre', 156, 'low');
    window.period = () => recipe().weather.cycle.period;
    window.generate = async (identity) => {
      const wire = await client.generate(
        identity ? { kind: 'recovery', identity } : { kind: 'departure', generation: recipe() },
      );
      const { world } = hydrateRiftGeneration(wire);
      return { signature: wire.identity.signature, weather: world.native.surface.weather };
    };
    client.prewarm();
  });
  const idle = await worker;
  assert.equal(await other.evaluate(() => window.period()), before.period);
  assert.equal(
    await idle.evaluate(async () => {
      const { currentClimate } = await import('/src/generation/world-study/rift-weather.ts');
      return currentClimate('crystal-fibre', 'low').period;
    }),
    before.period,
  );
  // Delay just this tab's hot module until the save response is visible.
  // An immediate generation must not need to wait for the file watcher.
  let release;
  const moduleReady = new Promise((resolve) => {
    release = resolve;
  });
  await p.route(/\/src\/generated\/rift-weather\.ts\?/, async (r) => {
    await moduleReady;
    await r.continue();
  });
  const saved = await write(true);
  assert.equal(saved.status(), 200);
  await p.waitForFunction(() => document.getElementById('weather-changes')?.textContent.includes('已写入'));
  try {
    assert.equal(await p.evaluate(() => window.testWeather(156, 'low').cycle.period), period);
  } finally {
    release();
  }
  const actual = climateRows(await table());
  assert.equal(actual[0].period, period);
  assert.deepEqual(actual.slice(1), climateRows(initial).slice(1));
  assert.equal(await source(), climateSource(actual));
  assert.equal((await send({ before, after: before })).status, 409);
  await p.waitForFunction((n) => window.testWeather(156, 'low').cycle.period === n, period, {
    timeout: 10000,
  });
  // A publish changes the world and grade, preserving seed-specific phase and wind polarity.
  const check = await p.evaluate(async () => {
    const m = await import('/src/generation/world-study/r100-package.ts');
    return [156, 0, 314159, 4294967295].map((seed) => [
      window.testWeather(seed, 'low'),
      window.testWeather(seed, 'medium'),
      m.createR100DistrictRecipe('crystal-fibre', seed, 'low').weather,
    ]);
  });
  await other.waitForFunction((n) => window.period() === n, period, { timeout: 15000 });
  assert.deepEqual(other.workers(), [idle]);
  const created = [];
  other.on('worker', (w) => created.push(w));
  const departure = await other.evaluate(() => window.generate());
  assert.equal(created.length, 0, 'Standby worker was replaced');
  assert.notEqual(departure.signature, identity);
  assert.deepEqual(departure.weather, sampleClimate(actual[0], 156));
  const recovery = await other.evaluate((identity) => window.generate(identity), frozen);
  assert.equal(created.length, 1);
  assert.deepEqual(recovery, { signature: identity, weather: original.weather });
  assert.equal(await other.evaluate(() => window.period()), period);
  await other.close();
  const medium = actual.find((v) => v.worldId === 'crystal-fibre' && v.grade === 'medium');
  for (const [i, seed] of [156, 0, 314159, 4294967295].entries()) {
    assert.deepEqual(check[i][0], sampleClimate(actual[0], seed));
    assert.deepEqual(check[i][1], sampleClimate(medium, seed));
    assert(!check[i][2]);
  }
  // Hot replacement must leave the editor's undo history and draft in place.
  assert.equal(await p.inputValue('#period'), String(period));
  assert(await p.locator('#undo').isEnabled());
  await p.reload();
  await p.waitForSelector('#trial:enabled');
  const updated = await save();
  assert.deepEqual(updated.data.weather, edited.data.weather);
  assert.notEqual(updated.data.signature, first.data.signature);
  // A second writer restores the original row while this tab has no edits.
  // Its open panel must update in place without touching the map or sliders.
  await p.click('[data-stage=weather]');
  await p.waitForSelector('#front-clock');
  assert(await p.locator('#publish-weather').isDisabled());
  const slider = await p.locator('#period').elementHandle();
  const delta = before.period + ' → ' + period;
  assert.equal((await send({ before: actual[0], after: before })).status, 200);
  await p.waitForFunction((s) => document.getElementById('weather-changes')?.textContent.includes(s), delta, {
    timeout: 15000,
  });
  assert(await slider.evaluate((el) => el.isConnected));
  assert.equal(await p.inputValue('#period'), String(period));
  assert(await p.locator('#undo').isDisabled());
  assert(await p.locator('#publish-weather').isEnabled());
  assert.equal(await table(), initial);
  await write(false, delta);
  assert.equal(await table(), initial);
  assert.equal((await write(true, delta)).status(), 200);
  await p.waitForFunction(() => document.getElementById('weather-changes')?.textContent.includes('已写入'));
  assert.deepEqual(climateRows(await table()), actual);
  assert.equal(await source(), climateSource(actual));
  assert.deepEqual((await save()).data, updated.data);
  // An edited older draft still needs the original stale-write check.
  await p.locator('#file').setInputFiles(edited.file);
  await p.waitForFunction(() => document.getElementById('stamp')?.textContent.includes('独立草案'));
  const restored = await save();
  assert.deepEqual(restored.data, edited.data);
  await p.click('[data-stage=weather]');
  await p.waitForSelector('#front-clock');
  await p.fill('#period', '76');
  assert.equal((await write(true)).status(), 409);
  await p.waitForSelector('.publish-weather .error');
  assert.match(await p.textContent('.publish-weather .error'), /上次冲突时的表格/);
  assert((await p.textContent('#weather-changes')).includes(period + ' → 76'));
  assert.equal(await p.inputValue('#period'), '76');
  // Undo the last draft edit. Someone else has already applied exactly
  // that row, so this tab must not report a successful write.
  await p.click('#undo');
  assert.equal(await p.inputValue('#period'), String(period));
  assert(await p.locator('#publish-weather').isDisabled());
  assert.match(await p.textContent('#weather-changes'), /与最新表格一致，本次未写入/);
  assert.equal(await p.locator('.publish-weather .error').count(), 0);
  assert.equal(await source(), climateSource(actual));
  const archived = new URL('map-workshop.html?world=crystal-fibre&grade=low&seed=156&revision=16', url);
  archived.searchParams.set('archive', 'fixed-' + identity);
  await p.goto(archived.href);
  await p.waitForSelector('#trial:enabled');
  assert.match(await p.innerText('#stamp'), /验收底图/);
  assert.deepEqual((await save()).data, first.data);
  await p.click('[data-stage=weather]');
  await p.waitForSelector('#publish-weather:enabled');
  assert((await p.textContent('#weather-changes')).includes(period + ' → ' + before.period));
  await p.click('#generate');
  await p.waitForFunction(() => document.getElementById('stamp')?.textContent.includes('正式生成'));
  assert.deepEqual((await save()).data, updated.data);
  assert(!new URL(p.url()).searchParams.has('archive'));
  archived.searchParams.set('seed', '157');
  await p.goto(archived.href);
  await p.waitForSelector('#notice:visible');
  assert.match(await p.innerText('#notice'), /图集与本地验收表不一致/);
  assert.equal((await send({ before: actual[0], after: before })).status, 200);
  assert.equal(await table(), initial);
  assert.equal(await source(), climateSource(climateRows(initial)));
  assert.deepEqual(errors, []);
  console.log(
    '已在项目副本验证写入、取消、过期拒写、跨种子规则、跨页热更新、未编辑页确认还原、待命线程接管、旧局恢复、原底图重导、图集重放及还原。',
  );
} finally {
  await browser?.close();
  await server?.close();
  await rm(root, { recursive: true, force: true });
}
