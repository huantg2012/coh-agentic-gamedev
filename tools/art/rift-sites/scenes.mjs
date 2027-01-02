/** Capture installed models with the public editor controls on an isolated port.
 * SITE_SHOTS=/tmp/field node tools/art/rift-sites/scenes.mjs [grove|kilns|soundings] */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const shots = process.env.SITE_SHOTS;
const props = process.env.SITE_PART === 'props';
assert(shots, '请通过 SITE_SHOTS 选择要保存的目录');
await mkdir(shots, { recursive: true });
// Pin the two rolls ONLY in this photo session, so a reader can return
// to this exact sky. Normal departures and editor generations redraw.
const regions = [
  ['grove', 'crystal-fibre', 156, 20],
  ['kilns', 'cinder-ridge', 92, 28],
  ['soundings', 'ruptured-film', 156, 20],
];
const tmp = await mkdtemp(resolve('node_modules/.site-shots-'));
let server, browser;
try {
  server = await createServer({
    cacheDir: join(tmp, 'vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
    optimizeDeps: { entries: ['map-workshop.html'] },
  });
  await server.listen();
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  for (const [region, world, seed, weatherSeed] of regions) {
    if (process.argv[2] && process.argv[2] !== region) continue;
    const page = await browser.newPage({
      viewport: { width: 1710, height: 995 },
      deviceScaleFactor: 1.5,
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(90000);
    const errors = [];
    const bad = (what) => {
      errors.push(String(what));
      console.error(String(what).slice(0, 800));
    };
    page.on('pageerror', bad);
    page.on('console', (msg) => {
      if (msg.type() === 'error' || /INVALID_OPERATION|WebGL:|材质/.test(msg.text())) bad(msg.text());
    });
    const url = new URL('map-workshop.html', server.resolvedUrls.local[0]);
    url.search = new URLSearchParams({
      world,
      seed: String(seed),
      grade: 'low',
      weatherSeed: String(weatherSeed),
    });
    const loaded = page.waitForResponse((r) => r.url().includes('site-pbr.bin') && r.ok());
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#trial:enabled');
    await page.click('[data-stage=static]');
    const menu = page.locator('#facility');
    const ids = await menu.locator('option').evaluateAll((opts) => opts.map((o) => o.value));
    assert.equal(new URL(page.url()).searchParams.get('weatherSeed'), String(weatherSeed));
    console.log(region, seed, weatherSeed, ids);
    const note = async (part, caption) => {
      if (props)
        await writeFile(
          join(shots, region + '-' + part + '-note.txt'),
          '地图工坊实景，低污染，地图种子 ' + seed + '，天气种子 ' + weatherSeed + '。' + caption + '\n',
        );
    };
    async function prop(part) {
      const control = page.locator('[data-prop="' + part + '"]');
      await control.click();
      try {
        await page.waitForFunction(
          () => /X .*Y /.test(document.querySelector('#readout')?.textContent),
          undefined,
          { timeout: 20000 },
        );
      } catch (error) {
        console.log(
          await page.evaluate(() =>
            ['readout', 'notice', 'trial', 'scenery'].map((k) =>
              document.getElementById(k)?.outerHTML.slice(0, 235),
            ),
          ),
        );
        await page.screenshot({ path: join(shots, region + '-failure.jpg') });
        throw error;
      }
      await loaded;
      await page.waitForSelector('#notice', { state: 'hidden' });
      const canvas = page.locator('#preview canvas');
      const name = region + '-' + part;
      const next = Number(process.env['SHOT_' + region + '_' + part] || 1);
      for (let i = 1; i <= next; i++) {
        if (i > 1) await control.click();
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
        await canvas.screenshot({ path: join(shots, name + '-field.jpg'), type: 'jpeg', quality: 95 });
        console.log(name, await page.textContent('#readout'));
      }
      const position = (await page.textContent('#readout')).match(/X [-\d]+\s+Y [-\d]+/);
      assert(position);
      await note(part, (part === 'looseCover' ? '临时草案中的手放掩体。' : '') + position[0] + '。');
      assert.deepEqual(errors, []);
    }
    if (props)
      for (const part of ['outcrop', 'cradle', 'apron']) {
        if (!process.env.PROP_ONLY || part === process.env.PROP_ONLY) await prop(part);
      }
    for (const [part, start] of [
      ['shelter', 'room-'],
      ['supply', 'cover-'],
      ['crossing', 'bridge'],
    ]) {
      if (
        props
          ? part === 'shelter' || process.env.PROP_ONLY
          : process.env.SITE_PART && process.env.SITE_PART !== part
      )
        continue;
      const id = ids.find((i) => i.startsWith(start));
      assert(id, '地图没有' + part);
      await menu.selectOption(id);
      const subject = 'rift-sites/' + world + '/' + part;
      for (const [link, end] of [
        ['model', subject],
        ['concept', 'stage=concept'],
        ['views', 'stage=views'],
        ['art', 'stage=surface'],
        ['review', 'stage=review'],
      ]) {
        const href = await page.getAttribute('#site-' + link, 'href');
        assert(href.includes(subject) && href.endsWith(end), href);
      }
      await page.click('#look-facility');
      const canvas = page.locator('#preview canvas');
      await canvas.waitFor();
      await loaded;
      if ((await page.getAttribute('#scenery', 'aria-pressed')) !== 'true') await page.click('#scenery');
      await page.waitForSelector('#scenery:enabled');
      await page.waitForSelector('#notice', { state: 'hidden' });
      assert.equal(await page.getAttribute('#scenery', 'aria-pressed'), 'true');
      async function save(style) {
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        );
        await canvas.screenshot({
          path: join(shots, region + '-' + part + '-' + style + '.jpg'),
          type: 'jpeg',
          quality: 95,
        });
        assert.deepEqual(errors, []);
        console.log(subject, id, style);
      }
      await save('field');
      await note(part, '设施 ' + id + '。');
      if (part === 'shelter') {
        await page.click('[data-site-style=cut]');
        await save('cut');
        await page.click('[data-site-style=field]');
      }
    }
    if (!props && process.env.SITE_PART && process.env.SITE_PART !== 'shelter') {
      await page.close();
      continue;
    }
    const room = ids.find((i) => i.startsWith('room-'));
    await page.click('[data-stage=weather]');
    for (const [seat, key] of [
      ['inside-' + room, 'shelter-interior'],
      ['station-1-' + room, 'shelter-junction'],
      ['station-2-' + room, 'shelter-outlet'],
      ['over', 'crossing-top'],
      ['under', 'crossing-under'],
    ]) {
      if (props && (!key.startsWith('crossing-') || process.env.PROP_ONLY)) continue;
      if (process.env.SITE_PART === 'shelter' && !key.startsWith('shelter-')) continue;
      await page.selectOption('#front-location', seat);
      await page.waitForSelector('#front-exposure:visible');
      if ((await page.getAttribute('#scenery', 'aria-pressed')) !== 'true') await page.click('#scenery');
      await page.waitForSelector('#scenery:enabled');
      await page.waitForSelector('#notice', { state: 'hidden' });
      assert.equal(await page.getAttribute('#scenery', 'aria-pressed'), 'true');
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      );
      await page
        .locator('#preview canvas')
        .screenshot({ path: join(shots, region + '-' + key + '.jpg'), type: 'jpeg', quality: 95 });
      console.log(region, seat, await page.textContent('#front-exposure'));
      assert.deepEqual(errors, []);
    }
    if (props && (!process.env.PROP_ONLY || process.env.PROP_ONLY === 'looseCover')) {
      await page.click('[data-stage=static]');
      await page.click('#plan');
      await page.click('#fit');
      await page.selectOption('#choice', '0');
      await page.click('[data-tool=add]');
      const map = page.locator('#map');
      const box = await map.boundingBox();
      for (const [u, v] of [
        [0.4, 0.45],
        [0.57, 0.46],
        [0.32, 0.43],
        [0.73, 0.44],
        [0.62, 0.54],
        [0.38, 0.55],
        [0.5, 0.5],
      ]) {
        await map.click({ position: { x: box.width * u, y: box.height * v } });
        if (!(await page.isEnabled('[data-prop=looseCover]'))) continue;
        if (!(await page.locator('#checks .warning').count())) break;
        await page.click('#undo');
      }
      assert(await page.isEnabled('[data-prop=looseCover]'), '需要另选一处可用的手放点');
      await prop('looseCover');
    }
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(tmp, { recursive: true, force: true });
}
