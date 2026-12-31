/** Local dev server, real workshop and live HMR. All write paths are
 * underneath a throwaway checkout, never the running project or a save. */
import { strict as assert } from 'node:assert';
import { copyFile, cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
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
  await cp('src', join(root, 'src'), { recursive: true });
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
  await p.goto(url + 'map-workshop.html?world=crystal-fibre&seed=156&grade=low&revision=16');
  await p.waitForSelector('#trial:enabled');
  const save = async () => {
    const downloading = p.waitForEvent('download');
    await p.click('#save');
    const file = await (await downloading).path();
    return { file, data: JSON.parse(await readFile(file, 'utf8')) };
  };
  const first = await save();
  assert.equal(first.data.revision, 16);
  await p.click('[data-stage=weather]');
  await p.waitForSelector('#front-clock');
  assert(await p.locator('#publish-weather').isDisabled());
  const period = before.period === 54 ? 47 : 54;
  await p.fill('#period', String(period));
  await p.fill('#phase', String((first.data.weather.cycle.phase + 32) % 100));
  await p.fill('#wind', String(-first.data.weather.wind || 7));
  assert.match(await p.textContent('#weather-changes'), /开场进度/);
  const edited = await save();
  assert.deepEqual(edited.data.baseWeather, first.data.weather);
  const write = async (accept) => {
    const response = accept ? p.waitForResponse((r) => r.url() === endpoint) : undefined;
    p.once('dialog', async (d) => {
      assert(d.message().includes('所有新行程'));
      if (accept) await d.accept();
      else await d.dismiss();
    });
    await p.click('#publish-weather');
    return response;
  };
  await write(false);
  assert.equal(await table(), initial);
  const saved = await write(true);
  assert.equal(saved.status(), 200);
  await p.waitForFunction(() => document.getElementById('weather-changes')?.textContent.includes('已写入'));
  const actual = climateRows(await table());
  assert.equal(actual[0].period, period);
  assert.deepEqual(actual.slice(1), climateRows(initial).slice(1));
  assert.equal(await source(), climateSource(actual));
  assert.equal((await send({ before, after: before })).status, 409);
  await p.waitForFunction(async (n) => {
    const m = await import('/src/generation/world-study/r100-package.ts');
    return m.createR100EnvironmentRecipe('crystal-fibre', 156, 'low').weather?.cycle?.period === n;
  }, period);
  // Hot replacement must leave the editor's undo history and draft in place.
  assert.equal(await p.inputValue('#period'), String(period));
  assert(await p.locator('#undo').isEnabled());
  await p.reload();
  await p.waitForSelector('#trial:enabled');
  const updated = await save();
  assert.deepEqual(updated.data.weather, edited.data.weather);
  assert.notEqual(updated.data.signature, first.data.signature);
  await p.locator('#file').setInputFiles(edited.file);
  await p.waitForFunction(() => document.getElementById('stamp')?.textContent.includes('独立草案'));
  const restored = await save();
  assert.deepEqual(restored.data, edited.data);
  await p.click('[data-stage=weather]');
  await p.waitForSelector('#front-clock');
  await p.fill('#period', '76');
  assert.equal((await write(true)).status(), 409);
  await p.waitForSelector('.publish-weather .error');
  assert((await p.textContent('#weather-changes')).includes(period + ' → 76'));
  assert.equal(await p.inputValue('#period'), '76');
  assert.equal(await source(), climateSource(actual));
  assert.equal((await send({ before: actual[0], after: before })).status, 200);
  assert.equal(await table(), initial);
  assert.equal(await source(), climateSource(climateRows(initial)));
  assert.deepEqual(errors, []);
  console.log('已在项目副本验证写入、取消、过期拒写、跨种子规则、热更新、原底图重导和还原。');
} finally {
  await browser?.close();
  await server?.close();
  await rm(root, { recursive: true, force: true });
}
