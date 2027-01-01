/** node tools/map-workshop/check-trial-browser.mjs [crystal-fibre cinder-ridge ruptured-film]
 * The Vite server, browser profile and downloads belong only to this invocation. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';

const direct = process.env.TRIAL_DIRECT === '1';
const eyes = !!process.env.TRIAL_EYES;
const intervals = !!process.env.TRIAL_INTERVALS;
const contactCases = { 'crystal-fibre': 2, 'cinder-ridge': 13, 'ruptured-film': 92 };
const contact = !!process.env.TRIAL_CONTACT;
const units = !!process.env.TRIAL_UNITS || contact;
const patrols = !!process.env.TRIAL_PATROLS;
const stations = !!process.env.TRIAL_STATIONS;
const touch = !!process.env.TRIAL_TOUCH;
const examples = {
  'crystal-fibre': ['medium', 77, 13, /空档 3\.1–5\.5 秒.*原空档 3\.0–5\.4 秒/s],
  'cinder-ridge': ['low', 92, 11],
  'ruptured-film': ['severe', 20261225, 18, /站位 \(292, 668\)，原为 \(292, 652\)/],
};
const seeds = new Map([
  ['crystal-fibre', 156],
  ['cinder-ridge', 92],
  ['ruptured-film', 156],
]);
const worlds = process.argv.length > 2 ? process.argv.slice(2) : [...seeds.keys()];
for (const id of worlds) assert(seeds.has(id));
const tmp = await mkdtemp(resolve('node_modules/.trial-'));
process.env.TMPDIR = tmp;
let server, context;
try {
  server = await createServer({
    cacheDir: join(tmp, 'vite'),
    logLevel: 'error',
    server: {
      host: '127.0.0.1',
      port: Number(process.env.TRIAL_PORT ?? 5284),
      strictPort: true,
      open: false,
      watch: null,
      hmr: false,
    },
    optimizeDeps: { entries: ['map-workshop.html', 'map-trial.html'] },
  });
  await server.listen();
  context = await chromium.launchPersistentContext(join(tmp, 'profile'), {
    channel: 'chrome',
    headless: true,
    viewport: { width: 1360, height: 840 },
    deviceScaleFactor: 1,
    hasTouch: touch,
    args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-dev-shm-usage'],
    acceptDownloads: true,
    downloadsPath: join(tmp, 'downloads'),
  });
  await context.addInitScript(() => {
    // Watch the native Storage methods in each document. The game's memory
    // stores never invoke them, including during module evaluation and exit.
    for (const key of ['getItem', 'setItem', 'removeItem', 'clear']) {
      const fn = Storage.prototype[key];
      Storage.prototype[key] = function (...args) {
        console.log('native-storage', location.pathname, key, args[0] ?? '');
        return Reflect.apply(fn, this, args);
      };
    }
  });
  for (const world of worlds) {
    const page = await context.newPage();
    const errors = [],
      storage = [];
    page.setDefaultTimeout(120000);
    page.on('pageerror', (e) => errors.push(e.stack));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text() + ' ' + m.location().url);
      if (m.text().startsWith('native-storage')) storage.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url()]);
    });
    try {
      const url = new URL('map-workshop.html', server.resolvedUrls.local[0]);
      const [grade, seed] = stations
        ? examples[world]
        : intervals
          ? [world === 'crystal-fibre' ? 'severe' : 'medium', contactCases[world]]
          : [direct || eyes || patrols || units ? 'severe' : 'low', patrols || units ? 156 : seeds.get(world)];
      url.search = new URLSearchParams({ world, seed: String(seed), grade });
      await page.goto(url.href, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#trial:enabled');
      assert(await page.locator('#last-walk').isHidden());
      assert((await page.locator('#receipt li').count()) > 0);
      assert.match(await page.textContent('#receipt'), /本次载入/);
      await capture('workshop');
      await page.locator('#compare').click();
      assert(await page.locator('#trial').isDisabled());
      await page.locator('#compare').click();
      async function capture(tag) {
        if (!process.env.TRIAL_SCREENSHOTS) return;
        const file = join(process.env.TRIAL_SCREENSHOTS, world + '-' + tag);
        await page.screenshot(
          process.env.TRIAL_JPEG
            ? { path: file + '.jpg', type: 'jpeg', quality: 88 }
            : { path: file + '.png' },
        );
      }
      // Compare the scene itself. A change to the selector or title alone
      // is not enough to prove that the camera followed the building.
      async function previewImage() {
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        return sharp(await page.locator('#preview canvas').screenshot()).resize(64, 48).removeAlpha().raw().toBuffer();
      }
      function difference(a, b) {
        return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
      }
      async function saveDraft() {
        const download = page.waitForEvent('download');
        await page.locator('#save').click();
        const path = await (await download).path();
        const file = JSON.parse(await readFile(path, 'utf8'));
        if (await page.isVisible('#downloaded')) await page.click('#downloaded');
        return { path, file };
      }
      if (contact) {
        const { checkContact } = await import('./check-contact-browser.mjs');
        await checkContact({ page, world, touch, capture, saveDraft, ready });
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        continue;
      }
      if (units) {
        const { checkUnit } = await import('./check-unit-browser.mjs');
        await checkUnit({ page, world, touch, capture, saveDraft, ready });
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        continue;
      }
      if (direct) {
        const { checkDirect } = await import('./check-direct-browser.mjs');
        await checkDirect({ page, world, touch, capture, previewImage, difference, saveDraft, ready });
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        console.log(world, touch ? '320 touch' : 'desktop', 'direct return passed, native storage calls', storage.length);
        continue;
      }
      if (eyes) {
        const { checkRouteEye } = await import('./check-route-eye.mjs');
        await checkRouteEye({ page, world, touch, capture, previewImage, difference, saveDraft });
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        continue;
      }
      if (intervals) {
        if (touch) await page.setViewportSize({ width: 320, height: 760 });
        await page.locator('[data-stage=survey]').click();
        await page.locator('[data-analysis=pace]').click();
        // On the corrected fog range the crystal sample has both kinds
        // of contact on the detour, one on the ground and one on the bridge.
        if (world === 'crystal-fibre') await page.selectOption('#destination', 'detour');
        const observed = new Set();
        for (const way of ['ground', 'over', 'under']) {
          await page.locator('[data-way=' + way + ']').click();
          const box = page.locator('#approaches');
          if (!(await box.evaluate((e) => e.open))) await box.locator('summary').click();
          assert.match(await box.innerText(), /范围重叠.*不足 0.75 秒/);
          for (const hint of ['间隔短', '范围重叠', '']) {
            if (observed.has(hint)) continue;
            const options = page.locator('[data-approach][data-interval="' + hint + '"]:not([data-tick=""])');
            for (let i = 0; i < (await options.count()); i++) {
              const choice = options.nth(i);
              await choice.click();
              const steps = page.locator('#guard-times [data-risk-tick]');
              if (!(await steps.count())) {
                assert(!hint);
                continue;
              }
              assert.equal(await steps.count(), hint === '范围重叠' ? 1 : 2);
              let previous = -1;
              for (const step of await steps.all()) {
                const tick = await step.getAttribute('data-risk-tick');
                assert(+tick > previous);
                previous = +tick;
                if (touch) await step.tap();
                else await step.click();
                assert.equal(await page.inputValue('#clock'), tick);
                assert.equal(await choice.getAttribute('aria-pressed'), 'true');
              }
              assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
              assert(await page.locator('#guard-times').evaluate(el => el.scrollWidth <= el.clientWidth));
              observed.add(hint);
              await capture('contact-' + (hint || 'long'));
              break;
            }
          }
        }
        assert(observed.has('范围重叠') && observed.has('间隔短'), world + ' missing either kind of interval');
        // The link describes the route and the type of incident.
        // Actual group and sample are derived from the loaded map.
        const [itinerary, way, contact] = {
          'crystal-fibre': ['detour', 'ground', 'overlap'],
          'cinder-ridge': ['main', 'under', 'brief'],
          'ruptured-film': ['main', 'under', 'overlap'],
        }[world];
        for (const [key, value] of Object.entries({ analysis: 'pace', itinerary, way, contact }))
          url.searchParams.set(key, value);
        await page.goto(url.href, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#destination');
        assert.equal(await page.inputValue('#destination'), itinerary);
        assert.equal(await page.getAttribute('[data-way][aria-pressed=true]', 'data-way'), way);
        assert.equal(await page.getAttribute('[data-approach][aria-pressed=true]', 'data-interval'),
          contact === 'brief' ? '间隔短' : '范围重叠');
        const here = await page.locator('#guard-times [data-risk-tick]').last().getAttribute('data-risk-tick');
        assert.equal(await page.inputValue('#clock'), here);
        assert(await page.locator('#guard-times').isVisible());
        assert(await page.locator('#undo').isDisabled());
        assert.equal(new URL(page.url()).searchParams.get('contact'), contact);
        assert(await page.locator('[data-approach][aria-pressed=true]').evaluate((button) => {
          const rect = button.getBoundingClientRect();
          const list = button.parentElement.getBoundingClientRect();
          return rect.top >= list.top - 1 && rect.bottom <= list.bottom + 1;
        }));
        await capture('linked-' + contact);
        if (world === 'crystal-fibre') {
          url.searchParams.set('way', 'under');
          await page.goto(url.href, { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('#destination');
          assert.match(await page.innerText('#notice'), /没有链接指定的接触记录/);
          assert.equal(await page.inputValue('#clock'), '0');
          assert.equal(await page.locator('[data-approach][aria-pressed=true]').count(), 0);
          assert.equal(new URL(page.url()).searchParams.has('contact'), false);
        }
        // An actual chase can refer to any group, including one that the
        // unalerted route never encounters. Resolve only against the archive.
        url.searchParams.delete('contact');
        url.searchParams.delete('way');
        const [heading, ...rows] = (await readFile('docs/qa/rift-space-r16.csv', 'utf8')).trim().split('\n');
        const index = heading.split(',').indexOf('identity');
        const row = rows.find(line => line.startsWith([world, grade, seed, ''].join(',')));
        url.searchParams.set('archive', 'fixed-' + row.split(',')[index]);
        url.searchParams.set('revision', '16');
        url.searchParams.set('patrol', '1');
        await page.goto(url.href, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#destination');
        const selected = page.locator('[data-approach][aria-pressed=true]');
        assert.equal(await selected.getAttribute('data-approach'), '0');
        assert.equal(await page.inputValue('#clock'), (await selected.getAttribute('data-tick')) || '0');
        assert.match(await page.innerText('#notice'), /已核对底图/);
        assert(await page.locator('#undo').isDisabled());
        await capture('linked-guard');
        if (world === 'crystal-fibre') {
          url.searchParams.set('patrol', '100000');
          await page.goto(url.href, { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('#destination');
          assert.equal(await selected.count(), 0);
          assert.equal(await page.inputValue('#clock'), '0');
          assert.match(await page.innerText('#notice'), /没有链接指定的守卫组/);
          assert(!new URL(page.url()).searchParams.has('patrol'));
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        console.log('PASS', world, grade, seed, 'contact gaps and watch selection', [...observed]);
        continue;
      }
      if (touch) {
        const original = (await saveDraft()).file;
        const map = page.locator('#map');
        const layout = async () => {
          await map.scrollIntoViewIfNeeded();
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          const { x, y, width, height } = await map.boundingBox();
          return { x: x + width / 2, y: y + height / 2 };
        };
        const touchInput = await context.newCDPSession(page);
        const pixels = () => map.evaluate((c) => c.toDataURL());
        assert(await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
        for (const [width, stage] of [[390, 'static'], [320, 'enemies']]) {
          await page.setViewportSize({ width, height: 844 });
          await page.tap('[data-stage=' + stage + ']');
          await page.waitForSelector('[data-tool=pan][aria-pressed=true]');
          await page.tap('[data-tool=add]');
          await page.tap('[data-tool=pan]');
          await page.tap('#fit');
          await layout();
          const height = await map.evaluate((c) => c.height);
          const normal = await pixels();
          await page.tap('#zoom-in');
          assert.equal(await page.innerText('#zoom-value'), '125%');
          await layout();
          const close = await pixels();
          assert(close !== normal);
          await page.tap('#zoom-out');
          assert.equal(await page.innerText('#zoom-value'), '100%');
          assert((await pixels()) === normal);
          const centre = await layout();
          await touchInput.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [centre] });
          await touchInput.send('Input.dispatchTouchEvent', { type: 'touchMove',
            touchPoints: [{ x: centre.x + 50, y: centre.y - 25 }] });
          await touchInput.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await layout();
          assert(await page.locator('#readout[data-point]').count());
          assert.equal(await map.evaluate((c) => c.height), height);
          assert((await pixels()) !== normal);
          await page.tap('#fit');
          await layout();
          assert.equal(await map.evaluate((c) => c.height), height);
          assert.equal(await page.locator('#readout[data-point]').count(), 0);
          assert((await pixels()) === normal);
          assert(await page.locator('#undo').isDisabled());
          assert.deepEqual((await saveDraft()).file, original);
          await layout();
          await capture('touch-' + stage);
        }
        await page.tap('[data-stage=static]');
        await page.tap('#look-facility');
        await page.waitForSelector('#preview canvas');
        await page.tap('#scenery');
        await page.waitForSelector('#scenery:enabled');
        assert.equal(await page.getAttribute('#scenery', 'aria-pressed'), 'true', await page.innerText('#notice'));
        await page.waitForSelector('#notice', {state: 'hidden'});
        await capture('touch-outlook');
        await page.tap('#scenery');
        for (const style of ['field', 'plan', 'cut']) {
          if (style === 'cut') await page.selectOption('#facility', { index: 1 });
          if (style !== 'field') await page.tap('[data-site-style=' + style + ']');
          assert(await page.locator('#preview canvas').evaluate((canvas) => {
            const rect = canvas.getBoundingClientRect();
            return rect.top >= -1 && rect.bottom <= innerHeight + 1;
          }));
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
          await capture('touch-preview-' + style);
        }
        const room = await page.inputValue('#facility');
        await page.tap('[data-site-weather^="inside-"]');
        assert.equal(await page.inputValue('#front-location'), 'inside-' + room);
        await page.waitForSelector('#trial-weather:enabled');
        assert.match(await page.textContent('#front-exposure'), /屋内遮蔽.*100%/);
        assert(await page.locator('#preview canvas').evaluate((canvas) => {
          const bounds = canvas.getBoundingClientRect();
          return bounds.top >= -1 && bounds.bottom <= innerHeight + 1;
        }));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await page.textContent('#trial'), '从草案出生点试玩');
        const local = await page.locator('#trial-weather').boundingBox();
        assert(local.y + local.height <= (await page.locator('#trial').boundingBox()).y);
        assert(local.y + local.height <= await page.evaluate(() => innerHeight + 1));
        await capture('touch-room-weather');
        await page.tap('[data-stage=survey]');
        await page.selectOption('#facility', 'bridge');
        await page.tap('[data-analysis=pace]');
        await page.tap('[data-way=under]');
        await page.tap('#jump-facility');
        await layout();
        assert.equal(await page.innerText('#zoom-value'), '240%');
        assert(await page.locator('#route-delta').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
        assert.deepEqual((await saveDraft()).file, original);
        await touchInput.detach();
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        console.log('PASS', world, 'touch pan, zoom, fit and unchanged draft');
        continue;
      }
      if (stations) {
        await page.locator('[data-stage=enemies]').click();
        const start = await saveDraft();
        const toggle = page.locator('#toggle-search-review');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        await toggle.click();
        const rows = page.locator('[data-search-row]');
        const [, , count, expected] = examples[world];
        assert.equal(await rows.count(), count);
        if (expected) {
          const count = world === 'ruptured-film' ? 2 : 1;
          assert.equal(await page.locator('[data-search-row][data-changed]').count(), count);
          if (world === 'ruptured-film') {
            assert.match(await rows.first().innerText(), /原站位会先触发撤离/);
            assert.match(await rows.first().innerText(), /站位 \(1212, 1492\)，原为 \(1196, 1484\)/);
            await rows.first().click();
            assert.match(await page.locator('#search-arrival').innerText(), /从出生点步行 .* 秒抵达/);
          }
          assert.match(await rows.nth(count - 1).innerText(), expected);
          assert.match(await rows.nth(count - 1).innerText(), /守卫能在原时段看到这里/);
        }
        const changed = rows.nth(world === 'ruptured-film' ? 1 : 0);
        await changed.click();
        assert.equal(await changed.getAttribute('aria-pressed'), 'true');
        const arrival = page.locator('#search-arrival');
        const information = await arrival.innerText();
        console.log(world, information.replace(/\s+/g, ' '));
        assert.match(information, /从出生点步行 .* 秒抵达/);
        assert.match(information, /抵达后首个空档 .* 秒|抵达后 60 秒内未找到完整空档/);
        assert(await page.locator('#undo').isDisabled());
        assert.deepEqual((await saveDraft()).file, start.file);
        await capture('station');
        for (const width of [1100, 760, 390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          assert(await arrival.evaluate((box) => box.scrollWidth <= box.clientWidth + 1));
          assert(
            await page
              .locator('#search-rows')
              .evaluate(
                (list) =>
                  list.scrollWidth <= list.clientWidth + 1 &&
                  [...list.children].every((b) => b.scrollWidth <= b.clientWidth + 1),
              ),
            world + ' station labels overflow at ' + width,
          );
        }
        await page.setViewportSize({ width: 1360, height: 840 });
        await page.click('#approach-station');
        const clock = page.locator('#clock');
        await clock.press('End');
        const duration = information.match(/约 (\d+\.\d+) 秒抵达/)[1];
        assert.equal(await page.innerText('#read-clock'), duration + ' / ' + duration + ' 秒');
        assert.match(await page.innerText('#hearing-now'), /已停步/);
        assert.equal(await page.locator('#destination').count(), 0);
        await clock.press('Home');
        if (await page.isEnabled('#next-risk')) {
          await page.click('#next-risk');
          assert.match(await page.innerText('#passage'), /能看见你 [1-9]/);
        }
        if (await page.isEnabled('#next-hearing')) {
          await page.click('#next-hearing');
          assert.match(await page.innerText('#hearing-now'), /范围内有/);
        }
        await capture('approach');
        const at = await clock.inputValue();
        await page.click('#model');
        assert.equal(await page.locator('#panel [data-tool], #choice, #scatter').count(), 0);
        assert.match(await page.innerText('#panel'), /继续预演/);
        await page.click('#edit');
        assert.equal(await clock.inputValue(), at);
        assert(await page.locator('#undo').isDisabled());
        await page.setViewportSize({ width: 320, height: 844 });
        assert(await page.locator('#panel').evaluate((p) => p.scrollWidth <= p.clientWidth + 1));
        await page.setViewportSize({ width: 1360, height: 840 });
        await page.click('#route-eye');
        await page.waitForSelector('#route-picture[data-status=ready]', {timeout:35000});
        assert.equal(await clock.inputValue(), at);
        assert.equal(await page.locator('#destination').count(), 0);
        await clock.press('End');
        assert.equal(await page.innerText('#read-clock'), duration + ' / ' + duration + ' 秒');
        assert.match(await page.innerText('#route-heading'), /沿用来向/);
        await previewImage();
        await capture('station-eye');
        if (world === 'ruptured-film') {
          // A route inspection is not a request to start the trial midway.
          await page.click('#trial-route');
          const guided = await ready(start.file.weather.sky);
          assert(guided.state.probe.elapsedMs < Number(duration) * 1000);
          await page.waitForFunction(() =>
            document.querySelector('#trial-guide output').textContent.includes('参照线'),
          );
          assert.match(await page.innerText('#trial-guide strong'), /争夺区.*薪柴 5/);
          assert.match(await page.innerText('#trial-guide span'), /翻找站位/);
          assert.match(await page.innerText('#trial-guide output'), /站位 · 水平直线/);
          assert.doesNotMatch(await page.innerText('#trial-guide span'), /撤离点/);
          if (guided.state.paused) await guided.frame.locator('#status').click();
          await page.keyboard.down('w');
          await guided.frame.waitForFunction((p) => {
            const { player, elapsedMs } = window.__mapTrial().probe;
            return elapsedMs > 800 && Math.hypot(p.x - player.x, p.y - player.y) > 20;
          }, guided.state.probe.player, { timeout: 8000 });
          await page.keyboard.up('w');
          await capture('approach-trial');
          await page.click('#trial-exit');
          await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
          assert(await page.locator('#last-walk').isVisible());
          assert(await page.locator('#trial-guide').isHidden());
          await page.waitForSelector('#route-picture[data-status=ready]');
          assert.equal(await page.innerText('#read-clock'), duration + ' / ' + duration + ' 秒');
        }
        await page.click('#back-station');
        assert.equal(await changed.getAttribute('aria-pressed'), 'true');
        assert.equal(await arrival.innerText(), information);
        assert(await page.locator('#undo').isDisabled());
        assert.deepEqual((await saveDraft()).file, start.file);
        await toggle.click();
        assert(await page.locator('#search-review').isHidden());
        if (world === 'ruptured-film') {
          await page.click('#last-walk');
          assert.match(await page.innerText('#planned-route'), /争夺区.*薪柴 5.*126\.1 米/s);
          assert.match(await page.innerText('#planned-route'), /白圈是翻找站位/);
          await page.locator('#walk-clock').press('End');
          assert.match(await page.innerText('#walk-reading'), /参照线/);
          assert.match(await page.innerText('#walk-reading'), /站位 · 水平直线/);
          await capture('approach-return');
          url.searchParams.set('analysis', 'stations');
          url.searchParams.set('station', 'r100-kindling-contested-5');
          await page.goto(url.href);
          await page.waitForSelector('#trial:enabled');
          assert.equal(await changed.getAttribute('aria-pressed'), 'true');
          assert.equal(await arrival.innerText(), information);
          assert(await page.locator('#undo').isDisabled());
          assert.deepEqual((await saveDraft()).file, start.file);
          assert.equal(new URL(page.url()).searchParams.get('station'), 'r100-kindling-contested-5');
          // Entering directly must use the species the first option shows.
          const [label, species] = (await page.innerText('#choice option:checked')).split(' · ');
          const kind = { 巡逻: 'patrol', 附地群落: 'paint', 漂浮群落: 'mist' }[label];
          assert(kind && species);
          await page.click('#scatter');
          // Cancel a download at the browser boundary. A click alone
          // cannot count as a successful write of this edited revision.
          await page.evaluate(() => {
            const original = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = function () {
              HTMLAnchorElement.prototype.click = original;
              if (!this.download) original.call(this);
            };
          });
          await page.click('#save');
          assert.match(await page.innerText('#stamp'), /下载待确认/);
          assert(await page.isVisible('#downloaded'));
          const protectedDraft = () => page.evaluate(() =>
            !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
          assert(await protectedDraft());
          let discarded;
          page.once('dialog', async (dialog) => {
            discarded = dialog.message();
            await dialog.dismiss();
          });
          await page.click('#generate');
          assert.match(discarded, /还未确认草案/);
          await page.click('#undo');
          assert(await page.isHidden('#downloaded'));
          assert(!(await protectedDraft()));
          await page.click('#redo');
          assert(await page.isVisible('#downloaded'));
          const edited = (await saveDraft()).file;
          assert(!(await protectedDraft()));
          assert.match(await page.innerText('#stamp'), /已保存/);
          const additions = edited.pins.slice(start.file.pins.length);
          assert(additions.length && additions.every((p) => p.kind === kind && p.name === species));
          await page.click('#undo');
          assert.deepEqual((await saveDraft()).file, start.file);
          assert(await page.locator('#undo').isDisabled());
        }
        if (world === 'crystal-fibre' || world === 'ruptured-film') {
          // The plan is still anchored to the same resource. Switching the
          // end of an approach must not put anything in the undo history.
          const crystal = world === 'crystal-fibre';
          const station = crystal ? 'r100-kindling-deep-1' : 'r100-contaminant-deep-1';
          url.search = new URLSearchParams({
            world, seed: '2', grade: 'medium', revision: '16', analysis: 'stations', station,
          });
          await page.goto(url.href);
          await page.waitForSelector('#trial:enabled');
          const original = await arrival.innerText();
          const first = (await saveDraft()).file;
          assert.match(original, crystal ? /抵达后 60 秒内未找到完整空档/ : /17\.8–20\.2 秒/);
          await page.click('#compare-seat');
          const box = page.locator('#seat-result');
          if (crystal) {
            assert.match(await box.innerText(), /一分钟内无空档.*附近站位 \(1460, 1260\).*48\.8 秒可开始/s);
            const alt = page.locator('[data-seat="nearby"]');
            assert.deepEqual(await box.locator('small').allTextContents(), [
              '沿途进入视野 3.6 秒 · 脚步可闻 4.2 秒',
              '沿途进入视野 4.0 秒 · 脚步可闻 4.6 秒',
            ]);
            assert.equal(await alt.getAttribute('aria-pressed'), 'true');
            const nearby = await arrival.innerText();
            assert.match(nearby, /附近站位.*21\.3 秒抵达.*48\.8–51\.2 秒.*等候处仍可能暴露/s);
            await capture('nearby');
            await page.setViewportSize({ width: 320, height: 844 });
            assert(await box.evaluate((p) => p.scrollWidth <= p.clientWidth + 1 &&
              [...p.children].every((c) => c.scrollWidth <= c.clientWidth + 1)));
            await page.click('[data-seat="original"]');
            assert.equal(await arrival.innerText(), original);
            await alt.click();
            assert.equal(await arrival.innerText(), nearby);
            await page.setViewportSize({ width: 1360, height: 840 });
            await page.click('#approach-station');
            await clock.press('End');
            assert.match(await page.innerText('#panel'), /附近站位/);
            assert.equal(await page.innerText('#read-clock'), '21.3 / 21.3 秒');
            await page.click('#back-station');
            assert.equal(await arrival.innerText(), nearby);
          } else {
            assert.match(await box.innerText(), /附近/);
            assert.equal(await page.locator('[data-seat]').count(), 0);
            assert.equal(await arrival.innerText(), original);
          }
          assert(await page.locator('#undo').isDisabled());
          assert.deepEqual((await saveDraft()).file, first);
          await page.click('#scatter');
          assert.equal(await box.count(), 0);
          await page.click('#undo');
          assert.equal(await box.count(), 0);
          if (crystal) {
            // Redo an edit while watching an alternate station. Its old route
            // and alternatives may no longer be valid for this inspection.
            await page.click('#compare-seat');
            assert.equal(await page.getAttribute('[data-seat=nearby]', 'aria-pressed'), 'true');
            await page.click('#approach-station');
            await page.click('#route-eye');
            await page.waitForSelector('#route-picture[data-status=loading],#route-picture[data-status=ready]');
            await page.click('#redo');
            assert(await page.isHidden('#preview'));
            assert(await arrival.isVisible());
            assert.equal(await page.locator('#clock,#trial-route,#route-picture,#seat-result').count(), 0);
            await page.click('#undo');
            assert.equal(await arrival.innerText(), original);
          }
          assert.deepEqual((await saveDraft()).file, first);
          assert(await page.locator('#undo').isDisabled());
        }
        if (world === 'cinder-ridge') {
          url.searchParams.set('revision', '15');
          await page.goto(url.href);
          await page.waitForSelector('#trial:enabled');
          await page.click('[data-stage=enemies]');
          assert.equal(await toggle.count(), 0);
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        console.log('PASS', world, grade, seed, 'station review');
        continue;
      }
      if (patrols) {
        await page.locator('[data-stage=enemies]').click();
        const start = await saveDraft();
        assert.equal(start.file.watchRule, 3);
        const toggle = page.locator('#toggle-changes');
        assert(await toggle.isVisible(), world + ' needs at least one complete relocated formation');
        await toggle.click();
        const group = await page.locator('[data-path=before]').first().getAttribute('data-watch-change');
        const select = (name) =>
          page.locator('[data-watch-change="' + group + '"][data-path="' + name + '"]');
        const active = async (name) => {
          assert.equal(await select(name).getAttribute('aria-pressed'), 'true');
          assert.equal(
            await select(name === 'before' ? 'after' : 'before').getAttribute('aria-pressed'),
            'false',
          );
          assert(await page.locator('#trial').isEnabled());
        };
        await active('after');
        await capture('watch-new');
        assert.match(await page.innerText('#watch-rule'), /两岸/);
        const probe = page.locator('[data-watch-probe="' + group + '"]');
        const summary = page.locator('#watch-probe-' + group);
        await probe.click();
        assert.equal(await probe.getAttribute('aria-expanded'), 'true');
        assert.equal(await summary.locator('li').count(), 6);
        assert.match(await summary.innerText(), /直达撤离[\s\S]*全程前方可见[\s\S]*最长空段/);
        assert.match(await summary.innerText(), /补给短线[\s\S]*原岗[\s\S]*新岗[\s\S]*深入支路/);
        const report = await summary.locator('li').allTextContents();
        assert(report.some(line => line.includes('感知')), world + ' lacks a measured route');
        await capture('watch-approach');
        assert.deepEqual((await saveDraft()).file, start.file);
        const exit = summary.locator('button[data-watch-route="exit"]');
        if (await exit.count()) {
          const tick = await exit.getAttribute('data-moment');
          await exit.click();
          assert.equal(await page.inputValue('#destination'), 'exit');
          assert.equal(await page.inputValue('#clock'), tick);
          assert.equal(await page.locator('[data-approach="' + group + '"]').getAttribute('aria-pressed'), 'true');
          await page.locator('[data-stage=enemies]').click();
          if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
          if (await probe.getAttribute('aria-expanded') === 'false') await probe.click();
        }
        const jump = summary.locator('button[data-watch-jump]:not([data-watch-route="exit"])').first();
        if (await jump.count()) {
          const tick = await jump.getAttribute('data-moment');
          await jump.click();
          assert.equal(await page.inputValue('#clock'), tick);
          assert.equal(await page.locator('[data-approach="' + group + '"]').getAttribute('aria-pressed'), 'true');
          await page.locator('[data-stage=enemies]').click();
          if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
        }
        await select('before').click();
        await active('before');
        await probe.click();
        assert.deepEqual(await summary.locator('li').allTextContents(), report);
        const prior = await saveDraft();
        assert.deepEqual({ ...prior.file, pins: start.file.pins }, start.file);
        const changed = prior.file.pins.filter((pin, i) => {
          const original = start.file.pins[i];
          assert.deepEqual([pin.kind, pin.name, pin.id], [original.kind, original.name, original.id]);
          return JSON.stringify(pin) !== JSON.stringify(original);
        });
        assert(changed.length && changed.every((p) => p.kind === 'patrol'));
        await capture('watch-old');
        await page.locator('#undo').click();
        await active('after');
        await page.locator('#redo').click();
        await active('before');
        await page.locator('#compare').click();
        assert(await toggle.isHidden());
        await page.locator('#compare').click();
        await active('before');
        await select('after').click();
        assert.deepEqual((await saveDraft()).file, start.file);
        await page.locator('#file').setInputFiles(prior.path);
        await page.waitForFunction(() =>
          document.querySelector('#notice')?.textContent.includes('已核对底图签名'),
        );
        assert.deepEqual((await saveDraft()).file, prior.file);
        await page.locator('[data-stage=enemies]').click();
        await toggle.click();
        await active('before');
        for (const width of [1100, 760, 390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          assert(
            await page
              .locator('#patrol-changes')
              .evaluate(
                (el) =>
                  el.scrollWidth <= el.clientWidth + 1 &&
                  [...el.querySelectorAll('button')].every((b) => b.scrollWidth <= b.clientWidth + 1),
              ),
            world + ' patrol controls overflow at ' + width,
          );
        }
        await page.setViewportSize({ width: 1360, height: 840 });
        await page.locator('#trial').click();
        const visit = await ready(prior.file.weather.sky);
        assert.equal(
          visit.state.probe.enemies.length,
          prior.file.pins.filter((p) => p.kind === 'patrol').length,
        );
        await page.locator('#trial-exit').click();
        await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
        assert.deepEqual((await saveDraft()).file, prior.file);
        assert.deepEqual(errors, []);
        assert.deepEqual(storage, []);
        console.log(
          world,
          grade,
          'restored patrol',
          group,
          changed.map((p) => p.id),
        );
        continue;
      }
      if (process.env.TRIAL_DESIGN) {
        await page.locator('[data-stage=survey]').click();
        assert.equal(await page.locator('.profiles polyline').count(), 2);
        assert.equal(await page.locator('#facility').inputValue(), 'bridge');
        for (const option of await page
          .locator('#facility option')
          .evaluateAll((rows) => rows.map((r) => r.value))) {
          await page.selectOption('#facility', option);
          const part = option === 'bridge' ? 'crossing' : option.startsWith('room-') ? 'shelter' : 'supply';
          for (const [id, stage] of [
            ['#site-model', null], ['#site-concept', 'concept'], ['#site-views', 'views'],
            ['#site-art', 'surface'], ['#site-review', 'review'],
          ]) {
            const target = new URL(await page.getAttribute(id, 'href'), page.url());
            assert.equal(target.pathname, '/model-showroom.html');
            assert.equal(target.searchParams.get('model'), 'rift-sites/' + world + '/' + part);
            assert.equal(target.searchParams.get('study'), stage ? 'workshop' : null);
            assert.equal(target.searchParams.get('stage'), stage);
            assert.equal(target.searchParams.has('revision'), false);
          }
        }
        await page.selectOption('#facility', 'bridge');
        assert.equal(await page.locator('[data-itinerary]').count(), 4);
        await capture('survey');
        await page.locator('[data-itinerary="0"]').click();
        assert.equal(await page.locator('[data-itinerary="0"]').getAttribute('aria-pressed'), 'true');
        await capture('route');
        await page.locator('[data-analysis=pace]').click();
        assert.equal(await page.locator('[data-way]').count(), 3);
        assert.equal(await page.locator('[data-way=over]').getAttribute('aria-pressed'), 'true');
        for (const [way, label] of [['over','桥面'], ['under','桥下']]) {
          await page.click('[data-way=' + way + ']');
          assert.match(await page.innerText('#route-delta'), /进入听距/);
          assert.equal(await page.locator('#patrol-delta b').count(), 3);
          const ahead = await page.locator('[data-approach].early').count();
          assert((await page.locator('#patrol-delta b').first().textContent()).endsWith('→ ' + ahead + ' 组'));
          assert.equal(await page.textContent('#jump-facility'), '定位' + label);
          await page.click('#fit');
          assert.equal(await page.innerText('#zoom-value'), '100%');
          await page.click('#jump-facility');
          assert.equal(await page.innerText('#zoom-value'), '240%');
          assert.equal(await page.inputValue('#clock'), await page.getAttribute('#jump-facility','data-tick'));
          assert((await page.innerText('#hearing-now')).startsWith(label));
          assert.equal(await page.textContent('#run-clock'), '播放');
          if (way === 'over') await capture('route-delta');
        }
        await page.click('[data-way=ground]');
        assert.equal(await page.locator('#route-delta').count(), 0);
        await page.locator('#destination').selectOption('detour');
        await page.locator('#run-clock').click();
        await page.waitForFunction(() => document.getElementById('clock')?.valueAsNumber >= 3);
        await page.locator('#run-clock').click();
        const paused = await page.locator('#clock').inputValue();
        await page.waitForTimeout(240);
        assert.equal(await page.locator('#clock').inputValue(), paused);
        if (await page.locator('#next-risk').isEnabled()) {
          await page.locator('#next-risk').click();
          assert.match(await page.locator('#passage').innerText(), /能看见你 [1-9]/);
        }
        assert.match(await page.locator('#hearing-now').innerText(), /脚步听距/);
        if (await page.locator('#next-hearing').isEnabled()) {
          await page.locator('#next-hearing').click();
          assert.match(await page.locator('#hearing-now').innerText(), /范围内有/);
        }
        if (await page.locator('#next-mask').isEnabled()) {
          await page.locator('#next-mask').click();
          assert.match(await page.locator('#hearing-now').innerText(), /天气遮住脚步/);
        }
        await capture('guard-sound');
        await page.locator('#approaches summary').click();
        const early = page.locator('[data-approach].early');
        const firstGroup = (await early.count())
          ? early.first()
          : page.locator('[data-approach]:not([data-tick=""])').first();
        const moment = await firstGroup.getAttribute('data-tick');
        await firstGroup.click();
        assert.equal(await page.inputValue('#clock'), moment);
        assert.equal(await firstGroup.getAttribute('aria-pressed'), 'true');
        assert.match(await page.innerText('#guard-times'), /脚步传到/);
        assert.equal(await page.locator('#guard-times .guard-moment b').count(), 3);
        const moments = page.locator('#guard-times [data-observe-at]');
        assert(await moments.count());
        for (const mark of await moments.all()) {
          await mark.click();
          assert.equal(await page.inputValue('#clock'), await mark.getAttribute('data-observe-at'));
          assert.equal(await firstGroup.getAttribute('aria-pressed'), 'true');
          assert.equal(await page.innerText('#zoom-value'), '240%');
        }
        if (await early.count())
          assert.match(await page.innerText('#guard-times .guard-margin'), /先看清|已看清/);
        await page.locator('#guard-times').scrollIntoViewIfNeeded();
        await capture('first-sight');
        await firstGroup.click();
        assert.equal(await firstGroup.getAttribute('aria-pressed'), 'false');
        await page.locator('#approaches summary').click();
        await page.locator('[data-way=under]').click();
        assert.equal(await page.locator('#clock').inputValue(), '0');
        await page.locator('[data-way=over]').click();
        await page.locator('#clock').evaluate((slider) => {
          for (let i = 1; i <= +slider.max; i++) {
            slider.value = String(i);
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            if (document.getElementById('passage')?.textContent?.includes('桥面')) return;
          }
          throw Error('上桥试算没有桥面');
        });
        assert.match(await page.locator('#passage').innerText(), /桥面/);
        await capture('pace');
        await page.locator('#clock').press('End');
        const clocks = (await page.locator('#read-clock').innerText()).match(/[\d.]+/g);
        assert.equal(clocks[0], clocks[1]);
        await page.locator('#facility').selectOption({ index: 1 });
        assert.equal(await page.locator('[data-way=through]').count(), 1);
        await page.locator('[data-way=through]').click();
        assert.equal(await page.textContent('#jump-facility'), '定位屋内');
        await page.click('#jump-facility');
        assert.match(await page.innerText('#hearing-now'), /屋内 · 脚步听距 100%/);
        await page.locator('#facility').selectOption('bridge');
        await page.locator('[data-analysis=watch]').click();
        assert.equal(await page.locator('.swatches span').count(), 3);
        assert.equal(await page.locator('#post option').count(), 5);
        await capture('watch');
        await page.locator('[data-analysis=ray]').click();
        await page.locator('#probe-bridge').click();
        const sight = await page.locator('#panel .result').innerText();
        assert(sight.includes('视线被挡') && sight.includes('0.0 米') && sight.includes('阻'), sight);
        await capture('probe');
        await page.locator('[data-analysis=routes]').click();
        await page.locator('#look-facility').click();
        await page.locator('#preview canvas').waitFor();
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await capture('bridge-model');
        const bridgeBefore = await previewImage();
        await page.click('#scenery');
        await page.waitForSelector('#scenery:enabled');
        assert.equal(await page.getAttribute('#scenery', 'aria-pressed'), 'true', await page.innerText('#notice'));
        await page.waitForSelector('#notice', { state: 'hidden' });
        assert(difference(bridgeBefore, await previewImage()) > 2);
        await capture('bridge-outlook');
        await page.locator('#facility').selectOption({ index: 1 });
        assert.equal(await page.locator('[data-itinerary]').count(), 2);
        await page.locator('#look-facility').click();
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const visible = () => page.locator('#facility').evaluate((field) => {
          const bounds = field.closest('aside').getBoundingClientRect();
          return field.getBoundingClientRect().top >= bounds.top - 1 &&
            document.querySelector('#trial-near').getBoundingClientRect().bottom <= bounds.bottom + 1;
        });
        assert(await visible(), 'Facility selector and preview controls need to stay visible together');
        assert.equal(await page.getAttribute('#scenery', 'aria-pressed'), 'true');
        await capture('room-outlook');
        await page.click('#scenery');
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        await capture('room-model');
        const style = (kind) => page.locator('[data-site-style=' + kind + ']');
        const checkStyle = async (kind) => {
          assert.equal(await style(kind).getAttribute('aria-pressed'), 'true');
          assert.equal(await page.locator('#legend').isHidden(), kind === 'field');
          await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        };
        await checkStyle('field');
        await style('plan').click();
        await checkStyle('plan');
        assert(await visible());
        assert(await page.locator('#scenery').isHidden());
        await capture('room-plan');
        const beforeCut = (await saveDraft()).file;
        const undoWasDisabled = await page.isDisabled('#undo');
        await style('cut').click();
        await checkStyle('cut');
        assert(await visible());
        assert.match(await page.textContent('#readout'), /屋内剖视.*避雨/);
        await capture('room-cutaway');
        const roomId = await page.inputValue('#facility');
        const checkSpot = async (id, pattern, playable) => {
          await page.click('[data-site-weather="' + id + '"]');
          assert.equal(await page.getAttribute('[data-stage=weather]', 'aria-current'), 'step');
          assert.equal(await page.inputValue('#front-location'), id);
          assert.equal(await page.evaluate(() => document.activeElement.id), 'front-location');
          await page.waitForSelector('#front-exposure:visible');
          assert.match(await page.textContent('#front-exposure'), pattern);
          assert.equal(await page.textContent('#trial'), '从草案出生点试玩');
          assert.equal(await page.isVisible('#trial.primary'), !playable);
          assert.equal(await page.isVisible('#trial-weather.primary'), playable);
          if (playable) await page.waitForSelector('#trial-weather:enabled');
          else assert.equal(await page.isVisible('#front-start'), false);
          await page.click('[data-stage=survey]');
          await page.click('[data-analysis=routes]');
          await page.click('#look-facility');
          await checkStyle('field');
        };
        await checkSpot('inside-' + roomId, /屋内遮蔽.*100%/, true);
        if (await page.locator('[data-site-weather^="roof-"]').count())
          await checkSpot('roof-' + roomId, /屋顶/, false);
        assert.equal(await page.inputValue('#facility'), roomId);
        assert.equal(await page.isDisabled('#undo'), undoWasDisabled);
        assert.deepEqual((await saveDraft()).file, beforeCut);
        await style('cut').click();
        await page.selectOption('#facility', 'bridge');
        await checkStyle('plan');
        assert.equal(await style('cut').count(), 0);
        await checkSpot('over', /露天/, true);
        await checkSpot('under', /桥下遮蔽.*100%/, true);
        await style('plan').click();
        await page.selectOption('#facility', { index: 1 });
        await checkStyle('plan');
        await style('cut').click();
        await checkStyle('cut');
        await page.click('#compare');
        assert.equal(await style('cut').count(), 0);
        assert.doesNotMatch(await page.textContent('#readout'), /剖视/);
        await page.click('#compare');
        await checkStyle('plan');
        await style('field').click();
        await checkStyle('field');
        await page.click('#fit');
        assert.equal(await style('field').count(),0);
        assert(await page.locator('#legend').isVisible());
        await page.locator('#plan').click();
        await page.locator('[data-stage=static]').click();
        if (world === 'crystal-fibre') {
          await page.selectOption('#facility', roomId);
          await page.click('[data-tool=facility]');
          await page.click('#fit');
          const box = await page.locator('#map').boundingBox();
          await page.mouse.click(box.x + box.width * 0.65, box.y + box.height * 0.35);
          assert((await saveDraft()).file.edits.some((p) => p.id === roomId));
          await page.click('#look-facility');
          await style('cut').click();
          await checkStyle('cut');
          await page.click('#undo');
          await checkStyle('cut');
          const tracked = await previewImage();
          await page.click('#look-facility');
          await style('cut').click();
          await checkStyle('cut');
          const expected = await previewImage();
          assert(difference(tracked, expected) < 5, 'Undo left the cutaway camera on the old site');
          assert.deepEqual((await saveDraft()).file, beforeCut);
          await page.click('#plan');
        }
        const stock = await page.locator('#facility option[value^="cover-"]').first().getAttribute('value');
        await page.selectOption('#facility', stock);
        const bearing = async () => (await page.locator('.facilities small').first().innerText()).match(/参考端 ([→↓←↑])/)[1];
        const initial = '→↓←↑'.indexOf(await bearing());
        await page.locator('#look-facility').click();
        await checkStyle('field');
        assert.equal(await style('cut').count(), 0);
        assert.equal(await page.locator('[data-site-weather]').count(), 0);
        await capture('stock-model');
        await page.locator('#locate-facility').click();
        for (let n = 1; n <= 4; n++) {
          await page.locator('[data-facility=turn]').click();
          if (n === 2) await capture('supply-turn');
          assert.equal(await bearing(), '→↓←↑'[(initial + n) % 4]);
        }
        await page.locator('[data-facility=reset]').click();
        assert.equal(await bearing(), '→↓←↑'[initial]);
        await page.locator('#facility').selectOption('bridge');
        await page.locator('[data-facility=turn]').click();
        await page.locator('[data-facility=toggle]').click();
        assert((await page.locator('#trial-near').count()) === 0);
        await page.locator('#undo').click();
        assert((await page.locator('#trial-near').count()) === 1);
        await page.locator('#redo').click();
        await page.locator('[data-stage=terrain]').click();
        await page.locator('#fit').click();
        await page.locator('[data-tool=lock]').click();
        const clicked = await page.locator('#map').boundingBox();
        await page.mouse.click(clicked.x + clicked.width / 2, clicked.y + clicked.height / 2);
        await page.locator('#regenerate-relief').click();
        await page.locator('[data-layer=slope]').check();
        await capture('terrain');
        const from = await saveDraft();
        assert.equal(from.file.format, 'coh-map-draft-v2');
        assert.equal(from.file.revision, 16);
        assert(from.file.baseWeather?.cycle && from.file.weather?.cycle);
        assert(from.file.locks.includes('1'));
        assert.equal(from.file.edits.length, 1);
        assert(from.file.edits[0].hidden && from.file.edits[0].turns === 1);
        await page.locator('#file').setInputFiles(from.path);
        await page.waitForFunction(() =>
          document.querySelector('#notice')?.textContent.includes('已核对底图签名'),
        );
        const to = await saveDraft();
        assert.deepEqual(to.file, from.file);
        await page.locator('[data-stage=static]').click();
        await page.locator('[data-facility=reset]').click();
        assert.equal((await saveDraft()).file.edits.length, 0);
        // Removing every optional destination must keep the hidden parts
        // selectable for restoration after a baseline-only rehearsal.
        const parts = await page
          .locator('#facility option')
          .evaluateAll((opts) =>
            opts.map((o) => o.value).filter((id) => id === 'bridge' || id.startsWith('room-')),
          );
        assert(parts.includes('bridge') && parts.length >= 2);
        await page.selectOption('#facility', roomId);
        await page.click('[data-facility=toggle]');
        await page.click('#undo');
        await page.click('[data-stage=survey]');
        await page.click('[data-analysis=pace]');
        await page.selectOption('#facility', roomId);
        await page.click('#redo');
        assert.equal(await page.inputValue('#facility'), 'bridge');
        assert.equal(await page.locator('[data-way]').count(), 3);
        await page.click('[data-way=under]');
        assert.equal(await page.textContent('#jump-facility'), '定位桥下');
        await page.click('#undo');
        await page.click('[data-stage=static]');
        for (const id of parts) {
          await page.locator('#facility').selectOption(id);
          await page.locator('[data-facility=toggle]').click();
        }
        await page.locator('[data-stage=survey]').click();
        await page.locator('[data-analysis=pace]').click();
        assert.equal(await page.locator('[data-way]').count(), 1);
        await page.locator('[data-analysis=routes]').click();
        assert.equal(await page.locator('#facility').count(), 1, 'Lost access to hidden facilities');
        await page.locator('[data-stage=static]').click();
        for (const id of parts) {
          await page.locator('#facility').selectOption(id);
          assert.equal(await page.locator('[data-facility=toggle]').innerText(), '放回设施');
          await page.locator('[data-facility=reset]').click();
        }
        assert.equal((await saveDraft()).file.edits.length, 0);
        console.log(world, 'probe, dual profiles, facility, lock, undo, import and restore', sight);
      }
      await page.locator('[data-stage=weather]').click();
      const previous = await page.locator('#sky').inputValue();
      const sky = previous === 'rain' ? 'snow' : 'rain';
      await page.locator('#sky').selectOption(sky);
      await page.locator('#trial').click();

      async function ready(expectedSky = sky) {
        await page.waitForSelector('#trial-window iframe');
        const frame = await (await page.locator('#trial-window iframe').elementHandle()).contentFrame();
        await frame.waitForFunction(
          () => {
            const status = document.querySelector('#status');
            return status?.textContent.startsWith('无法开始') || window.__mapTrial?.().running;
          },
          undefined,
          { polling: 300 },
        );
        const state = await frame.evaluate(() => {
          const data = window.__mapTrial?.();
          return data?.running ? data : { error: document.querySelector('#status').textContent };
        });
        assert(state.running && state.probe, state.error);
        assert.equal(state.weather.sky, expectedSky);
        assert.equal(state.probe.pollutionGrade, grade);
        assert(state.probe.enemies.length);
        assert(
          await frame.evaluate(
            () => !(localStorage instanceof Storage) && !(sessionStorage instanceof Storage),
          ),
        );
        return { frame, state };
      }

      const { frame, state } = await ready();
      console.log(world, 'loaded', state.probe.player, state.paused);
      assert(await page.locator('#trial-guide').isHidden());
      assert(await page.locator('#toggle-guide').isHidden());
      if (state.paused) await frame.locator('#status').click();
      const pos = state.probe.player;
      await capture('trial');
      const box = await frame.locator('#game-container canvas').first().boundingBox();
      assert(box?.width && box?.height);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(box.x + box.width * 0.64, box.y + box.height / 2, { steps: 5 });
      await page.mouse.up({ button: 'right' });
      await page.keyboard.down('w');
      await frame.waitForFunction(
        (start) => {
          const p = window.__mapTrial().probe.player;
          return Math.hypot(p.x - start.x, p.y - start.y) > 1;
        },
        pos,
        { polling: 150, timeout: 30000 },
      );
      await page.keyboard.up('w');
      console.log(world, 'moved', await frame.evaluate(() => window.__mapTrial().probe.player));
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('Escape');
        await frame.waitForFunction(() => window.__mapTrial().paused, undefined, { timeout: 15000 });
        await page.keyboard.press('Escape');
        await frame.waitForFunction(() => !window.__mapTrial().paused, undefined, { timeout: 15000 });
      }

      if (world === worlds[0]) {
        await page.locator('#trial-reset').click();
        const again = await ready();
        assert(frame.isDetached());
        assert.deepEqual(again.state.probe.player, pos);
        await again.frame.waitForFunction(() => window.__mapTrial().probe.elapsedMs > 300);
      }
      await page.locator('#trial-exit').click();
      await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
      assert.equal(await page.locator('#sky').inputValue(), sky);
      assert(await page.locator('#last-walk').isVisible());
      await page.locator('#undo').click();
      assert.equal(await page.locator('#sky').inputValue(), previous);
      assert(await page.locator('#last-walk').isHidden());
      await page.locator('#redo').click();
      assert(await page.locator('#last-walk').isVisible());
      const download = page.waitForEvent('download');
      await page.locator('#save').click();
      const exported = JSON.parse(await readFile(await (await download).path(), 'utf8'));
      assert.match(await page.innerText('#stamp'), /下载待确认/);
      await page.click('#downloaded');
      assert.match(await page.innerText('#stamp'), /已保存/);
      assert.equal(exported.weather.sky, sky);
      assert.equal(exported.world, world);
      if (process.env.TRIAL_DESIGN) {
        await page.locator('[data-stage=survey]').click();
        await page.locator('#trial-near').click();
        const atBridge = await ready();
        const here = atBridge.state.probe.player;
        assert.deepEqual(atBridge.state.layoutSpawn, state.layoutSpawn);
        assert.deepEqual(state.layoutSpawn, pos);
        assert(Math.hypot(here.x - pos.x, here.y - pos.y) > 10);
        await capture('near');
        await page.locator('#trial-exit').click();
        await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
        assert.deepEqual((await saveDraft()).file, exported);
        console.log(world, 'local trial, original spawn preserved', here);
        await page.locator('[data-analysis=watch]').click();
        let first;
        for (const layer of [1, 0]) {
          await page.locator('[data-observe="' + layer + '"]').click();
          const { state: current, frame: currentFrame } = await ready();
          assert.equal(current.probe.playerLayer, layer);
          assert.deepEqual(current.layoutSpawn, pos);
          if (first) assert.deepEqual(current.probe.player, first);
          else first = current.probe.player;
          await capture(layer ? 'watch-deck' : 'watch-under');
          await page.keyboard.down('w');
          await currentFrame.waitForFunction(
            (t) => window.__mapTrial().probe.elapsedMs > t,
            current.probe.elapsedMs + 1200,
            { polling: 150 },
          );
          await page.keyboard.up('w');
          if (layer === 1 && world === worlds[0]) {
            // Restart twice and exit before either new iframe can supply a sample.
            await page.evaluate(() => {
              document.querySelector('#trial-reset').click();
              document.querySelector('#trial-reset').click();
              document.querySelector('#trial-exit').click();
            });
          } else {
            await page.locator('#trial-exit').click();
          }
          await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
          await page.locator('#last-walk').click();
          const dial = page.locator('#walk-clock');
          assert(Number(await dial.getAttribute('max')) > 0);
          await dial.press('Home');
          assert.match(await page.locator('#walk-reading').innerText(), layer ? /^桥面/ : /^桥下/);
          assert.match(
            await page.locator('#walk-reading').innerText(),
            layer ? /露天 · 脚步听距 \d+%/ : /有遮蔽 · 脚步听距 100%/,
          );
          await page.locator('#walk-next').click();
          assert(Number(await dial.inputValue()) > 0);
          await dial.press('End');
          await page.locator('#walk-centre').click();
          await capture(layer ? 'walk-deck' : 'walk-under');
          await page.locator('[data-analysis=watch]').click();
        }
        assert.deepEqual((await saveDraft()).file, exported);
        console.log(world, 'trial on both levels at', first);
        await page.locator('[data-analysis=pace]').click();
        await page.selectOption('#destination', 'detour');
        await page.locator('[data-way=over]').click();
        await page.locator('#trial-route').click();
        const guided = await ready();
        assert.deepEqual(guided.state.probe.player, pos);
        assert(Number.isFinite(guided.state.probe.playerFacing));
        await page.waitForFunction(() =>
          document.querySelector('#trial-guide output').textContent.includes('参照线'),
        );
        assert.match(await page.innerText('#trial-guide strong'), /深入支路.*上桥/);
        assert.match(await page.innerText('#trial-guide span'), /撤离点/);
        await page.locator('#toggle-guide').click();
        assert(await page.locator('#trial-guide').isHidden());
        await page.locator('#toggle-guide').click();
        assert(await page.locator('#trial-guide').isVisible());
        assert(
          !(await guided.frame.evaluate(() => window.__mapTrial().paused)),
          'Toggling a guide must keep game focus',
        );
        await page.keyboard.down('w');
        await guided.frame.waitForFunction(
          (start) => {
            const p = window.__mapTrial().probe.player;
            return Math.hypot(p.x - start.x, p.y - start.y) > 18;
          },
          pos,
          { timeout: 8000 },
        );
        await guided.frame.waitForFunction(() => window.__mapTrial().probe.elapsedMs > 2150);
        await page.keyboard.up('w');
        await capture('guide');
        await page.locator('#trial-exit').click();
        await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
        assert(await page.locator('#trial-guide').isHidden());
        await page.locator('#last-walk').click();
        assert.match(await page.innerText('#planned-route'), /深入支路.*上桥/);
        assert.match(await page.innerText('#walk-reading'), /参照线/);
        await page.locator('#walk-clock').press('Home');
        assert.match(await page.innerText('#walk-reading'), /距同层参照线 0.0 米/);
        await page.locator('#walk-clock').press('End');
        await capture('walk-vs-plan');
        assert.deepEqual((await saveDraft()).file, exported);
        console.log(world, 'overlay from original spawn, toggled during movement, reviewed on same draft');
        if (world === 'crystal-fibre') {
          const buffer = execFileSync(process.execPath, [
            '--import',
            'tsx',
            'tools/map-workshop/check-early-draft.ts',
            '--fixture',
          ]);
          await page
            .locator('#file')
            .setInputFiles({ name: 'early.json', mimeType: 'application/json', buffer });
          await page.waitForFunction(() =>
            document.getElementById('stamp')?.textContent.includes('早期预览'),
          );
          const restored = (await saveDraft()).file;
          assert.equal(restored.signature, 'a9d9aa24');
          assert.equal(restored.siteRule, 1);
          assert(await page.locator('#atlas').isHidden());
          assert(await page.locator('#last-walk').isHidden());
          assert(restored.edits.some((v) => v.id === 'bridge' && v.hidden));
          await page.click('[data-stage=static]');
          await page.selectOption('#facility', { index: 1 });
          await page.click('#model');
          await page.waitForSelector('#preview canvas');
          await page.click('#fit');
          const overview = await previewImage();
          await page.click('#look-facility');
          const close = await previewImage();
          assert(difference(close, overview) > 8, 'Legacy map did not frame the selected building');
          await capture('legacy-close');
          await page.click('#plan');
          await page.locator('#compare').click();
          assert.match(await page.locator('#stamp').innerText(), /早期预览.*只读/);
          assert.equal(await page.locator('a[href*="r100-gym"]').count(), 0);
          await page.locator('#compare').click();
          await page.locator('#trial').click();
          await ready('snow');
          await page.locator('#trial-exit').click();
          await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
          assert.deepEqual((await saveDraft()).file, restored);
          console.log(world, 'early revision-15 draft exact restoration and trial passed');
        }
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(storage, []);
      console.log(world, {
        sky,
        spawn: pos,
        patrol: state.probe.enemies.length,
        nativeStorage: storage.length,
      });
    } catch (e) {
      console.error(world, errors, storage);
      for (const frame of page.frames())
        console.error(
          frame.url(),
          await frame
            .locator('#notice,#status,#waiting')
            .allTextContents()
            .catch(() => []),
        );
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await context?.close();
  await server?.close();
  await rm(tmp, { recursive: true, force: true });
}
