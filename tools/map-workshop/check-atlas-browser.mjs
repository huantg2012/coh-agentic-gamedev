/** Verify both direct offline use and the two-way link to the development workshop. */
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const environment = process.argv.includes('--environment');
const path = 'docs/qa/artifacts/' + (environment ? 'rift-environment' : 'rift-space') + '/index.html';
const data = (await readFile(path, 'utf8')).match(/id="evidence">([a-zA-Z0-9+/=]+)</)[1];
const evidence = JSON.parse(gunzipSync(Buffer.from(data, 'base64')));
const fixed = evidence.filter((row) => row.compare);
const basin = fixed.find((r) => r.world === 'ruptured-film' && r.grade === 'severe' && r.seed === 156);
assert.equal(fixed.length, 90);
const temp = await mkdtemp(resolve('node_modules/.atlas-'));
const errors = [];
let server, browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  const remote = (req) => {
    if (req.url().startsWith('http')) errors.push(req.url());
  };
  page.on('request', remote);
  await page.goto(pathToFileURL(resolve(path)).href);
  await page.locator('#cases button').first().waitFor();
  assert.equal(await page.locator('#stamp').innerText(), '144 张图　/　864 条路线估算　/　270 趟实战');
  const title = () => page.locator('#title').textContent();
  assert.match(await title(), /破膜盆地.*重污染.*156/);
  for (const [key, n] of [
    ['fixed', 90],
    ['extra', 27],
    ['holdout', 27],
  ]) {
    await page.selectOption('#cohort', key);
    assert.equal(await page.locator('#cases button').count(), n);
    assert.equal(await page.isVisible('#live'), key === 'fixed');
    assert.equal(await page.isVisible('#decisions'), key === 'fixed');
  }
  await page.selectOption('#focus', 'failed');
  assert(await page.isVisible('#empty'));
  assert.equal(await page.locator('#cases button').count(), 0);
  await page.click('[type=reset]');
  await page.waitForFunction(() => document.querySelectorAll('#cases button').length === 144);
  await page.selectOption('#focus', 'slow');
  assert((await page.locator('#cases button').count()) > 0);
  assert.match(await page.innerText('#preparation'), /生成线程用时/);
  await page.selectOption('#focus', 'retry');
  assert.match(await page.innerText('#sub'), /重试 ([4-9]|\d{2,}) 次/);
  await page.selectOption('#focus', 'noDecision');
  const missing = await page.locator('#cases button').count();
  assert.equal(missing, fixed.filter((r) => !r.compare[0].decision).length);
  if (!environment) assert(missing > 0);
  if (missing) assert((await page.innerText('#decisions')).includes('首战后可决定去留 0/' + missing));
  for (const [key, value] of [
    ['gained', true],
    ['regressed', false],
  ]) {
    await page.selectOption('#focus', key);
    const expected = fixed.filter(
      (r) => r.compare[0].enough === value && r.compare[0].prior.enough !== value,
    );
    assert.deepEqual(
      await page.locator('#cases button').evaluateAll((rows) => rows.map((r) => r.dataset.id)),
      expected.map((r) => r.id),
    );
  }
  if (environment) {
    await page.selectOption('#focus', 'masked');
    assert.equal(
      await page.locator('#cases button').count(),
      evidence.filter((r) => r.samples.flat().some((s) => s.masked > 0)).length,
    );
    assert.match(await page.innerText('#sound'), /天气掩声/);
    await page.selectOption('#focus', 'sheltered');
    assert.equal(
      await page.locator('#cases button').count(),
      fixed.filter((r) => r.compare.some((s) => s.shelteredMs > 0)).length,
    );
    assert.match(await page.innerText('#front'), /脚步听距/);
    assert.match(await page.innerText('#climate'), /每轮/);
  }
  await page.selectOption('#focus', 'split');
  assert((await page.locator('#cases button').count()) > 0);
  assert.equal(await page.locator('#runs tr').nth(1).locator('td').last().textContent(), '是');
  await page.selectOption('#focus', 'early');
  assert((await page.locator('#cases button').count()) > 0);
  assert.match(await page.innerText('#time'), /^提前回撤/);
  await page.selectOption('#focus', 'vantage');
  assert.equal(
    await page.locator('#cases button').count(),
    environment ? evidence.filter((r) => r.space.gain > 0).length : 29,
  );
  await page.selectOption('#focus', '');
  await page.selectOption('#world', 'ruptured-film');
  await page.selectOption('#grade', 'severe');
  await page.fill('#seed', '156');
  assert.equal(await page.locator('#cases button').count(), 1);
  for (const name of ['绕行', '提前回撤', '强攻']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.locator('#cursor').press('Home');
    assert((await page.locator('#time').innerText()).startsWith(name + '　0.0'));
    await page.locator('#cursor').press('End');
  }
  const marks = page.locator('#moment');
  const hit = await marks.locator('option').filter({ hasText: '受伤' }).first().getAttribute('value');
  assert(Number(hit) > 0);
  await marks.selectOption(hit);
  assert.match(await page.innerText('#sourcePoint'), /白圈/);
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('mark'), hit);
  await page.getByRole('button', { name: '补给短线' }).click();
  await page.reload();
  await page.locator('#cases button').first().waitFor();
  assert.equal(await marks.inputValue(), hit);
  assert.equal(await page.locator('#paths button').first().getAttribute('aria-pressed'), 'true');
  await page.locator('#earlier').click();
  assert.equal(Number(await marks.inputValue()), Number(hit) - 1);
  await page.locator('#later').click();
  assert.equal(await marks.inputValue(), hit);
  await page.locator('#cursor').press('Home');
  assert.equal(await marks.inputValue(), '');
  await page.locator('#later').click();
  assert.equal(await marks.inputValue(), '1');
  assert(await page.locator('#earlier').isDisabled());
  await page.getByRole('button', { name: '绕行', exact: true }).click();
  await page.reload();
  await page.locator('#cases button').first().waitFor();
  assert.match(await page.innerText('#time'), /^绕行/);
  assert.equal(await marks.inputValue(), '');
  for (const width of [390, 1024, 1360]) {
    await page.setViewportSize({ width, height: 840 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator('#map').isVisible());
  }
  await page.getByRole('button', { name: '深入支路' }).click();
  const expected = await page
    .locator('#times tr')
    .evaluateAll((rows) => rows.map((tr) => [...tr.cells].slice(2).map((c) => c.textContent)));
  const launcher = new URL(await page.locator('#open').getAttribute('href'));
  assert.equal(launcher.origin, 'http://127.0.0.1:3177');
  await page.selectOption('#port', '3188');
  assert.equal(new URL(await page.locator('#open').getAttribute('href')).port, '3188');
  await page.selectOption('#port', '3000');
  const url = new URL(await page.locator('#open').getAttribute('href'));
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.searchParams.get('revision'), environment ? '16' : '15');
  assert.equal(url.searchParams.get('archive'), environment ? 'fixed-' + basin.id : null);
  assert.equal(url.port, '3000');
  assert.deepEqual(errors, []);
  const unlisted = pathToFileURL(resolve(path));
  unlisted.hash = 'world=cinder-ridge&grade=low&seed=123123123';
  await page.goto(unlisted.href);
  await page.reload();
  await page.locator('#cases button').first().waitFor();
  assert.match(await page.locator('#stamp').innerText(), /未收录/);
  assert.match(await title(), /余烬脊.*低污染.*156/);
  page.off('request', remote);
  server = await createServer({
    cacheDir: join(temp, 'vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
    optimizeDeps: { entries: ['map-workshop.html'] },
  });
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  const local = new URL(url.pathname + url.search, origin);
  await page.goto(local.href);
  await page.waitForSelector('#destination', { timeout: 65000 });
  assert.equal(await page.inputValue('#destination'), 'detour');
  if (environment) assert.match(await page.innerText('#stamp'), /验收底图/);
  assert.deepEqual(
    await page
      .locator('[data-way]')
      .evaluateAll((rows) => rows.map((tr) => [...tr.querySelectorAll('span')].map((c) => c.textContent))),
    expected,
  );
  await page.click('#record > summary');
  const steps = page.locator('#receipt li');
  const parts = page.locator('#receipt .phase-times > div');
  assert.equal(await parts.count(), 7);
  assert.match(await parts.first().innerText(), /配方检查/);
  assert.match(await parts.last().innerText(), /地图签名/);
  assert.match(await page.innerText('#receipt'), new RegExp(basin.id));
  const weight = await parts.evaluateAll((rows) =>
    rows.reduce((n, r) => n + parseFloat(r.style.getPropertyValue('--share')), 0),
  );
  assert(Math.abs(weight - 100) < 0.05);
  assert.match(await steps.first().locator('strong').innerText(), /秒/);
  if (process.env.ATLAS_CAPTURE) {
    await page.locator('.phase-times').evaluate(node => node.scrollIntoView({block:'center'}));
    await page.screenshot({path:process.env.ATLAS_CAPTURE});
  }
  assert.equal(await steps.count(), 8);
  assert.equal(await steps.filter({ hasText: '同图重排' }).count(), 3);
  assert.match(await steps.last().innerText(), /采用本方案/);
  await steps.first().locator('summary').click();
  assert.match(await steps.first().innerText(), /body-route-to-cover-exceeds-limit/);
  const snapshot = await page.textContent('#receipt');
  await page.click('#generate');
  await page.click('#cancel');
  await page.locator('#waiting').waitFor({ state: 'hidden' });
  assert.equal(await page.textContent('#receipt'), snapshot);
  assert.equal(await page.inputValue('#destination'), 'detour');
  if (environment) assert.match(await page.innerText('#stamp'), /验收底图/);
  assert(await page.locator('#trial').isEnabled());
  // The archive link appears once the world loads. Check the layout with it visible.
  for (const width of [320, 390, 768, 1024, 1100, 1360]) {
    await page.setViewportSize({ width, height: 840 });
    assert(await page.locator('#atlas').isVisible());
    const { fits, stepRows, headerRows } = await page.evaluate(() => {
      const tops = (selector) =>
        new Set(
          [...document.querySelectorAll(selector)].map((el) => Math.round(el.getBoundingClientRect().top)),
        );
      return {
        fits: document.documentElement.scrollWidth <= innerWidth,
        stepRows: tops('nav button').size,
        headerRows: tops('#generate, #open').size,
      };
    });
    assert(fits, '工坊超出窗口宽度 ' + width);
    assert.equal(stepRows, width <= 480 ? 2 : 1);
    if (width >= 1024) assert.equal(headerRows, 1, '导入和生成在同一行 ' + width);
  }
  const linked = new URL(await page.locator('#atlas').getAttribute('href'), local);
  assert.equal(linked.pathname, '/' + path);
  await page.goto(linked.href);
  await page.locator('#cases button').first().waitFor();
  assert.match(await title(), /破膜盆地.*重污染.*156/);
  assert(await page.locator('#port').isHidden());
  assert.deepEqual(errors, []);
  console.log('图集离线读取、筛选、轨迹、窄屏与工坊往返通过，三条路线的时长、单向观察和暴露一致。');
} finally {
  await browser?.close();
  await server?.close();
  await rm(temp, { recursive: true, force: true });
}
