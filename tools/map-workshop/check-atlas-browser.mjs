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
const original = evidence.filter((r) => r.cohort !== 'independent');
const independent = evidence.filter((r) => r.cohort === 'independent');
const fixed = original.filter((r) => r.compare);
const severe = fixed.filter((r) => r.grade === 'severe');
assert.equal(original.length, 144);
assert.equal(independent.length, environment ? 30 : 0);
assert.equal(severe.length, 30);
for (const r of [...fixed, ...independent]) {
  assert.equal(r.compare.length, 3);
  for (const [i, t] of r.compare.entries()) {
    const preview = environment && r.cohort === 'fixed' && r.grade === 'severe' && i === 0;
    assert.equal('prior' in t, r.cohort === 'fixed');
    assert.equal('weatherOnly' in t, preview);
    assert.equal('changedTeams' in t, preview);
    if (preview) assert(Number.isInteger(t.changedTeams) && t.changedTeams >= 0);
  }
}
const sample = independent.at(-1);
const basin = fixed.find((r) => r.world === 'ruptured-film' && r.grade === 'severe' && r.seed === 156);
assert.equal(fixed.length, 90);
const temp = await mkdtemp(resolve('node_modules/.atlas-'));
const errors = [];
let server, browser, independentURL;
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
  const ids = () => page.locator('#cases button').evaluateAll((buttons) => buttons.map((b) => b.dataset.id));
  const matchCount = async (key, expected, legacyCount) => {
    await page.selectOption('#focus', key);
    assert.deepEqual(await ids(), expected.map((r) => r.id), key);
    if (!environment) assert.equal(expected.length, legacyCount, key);
    return expected.length;
  };
  async function checkSummary(rows) {
    const trips = rows.flatMap((r) => r.compare ?? []);
    const counters = [
      rows.length,
      rows.length * 6,
      trips.length,
      ...[(t) => t.home, (t) => t.indoorsMs > 0, (t) => t.topMs > 0, (t) => t.belowMs > 0].map(
        (f) => trips.filter(f).length,
      ),
    ];
    const values = await page.locator('#summary > *').allTextContents();
    assert.deepEqual(values.map((s) => Number(s.replace(/\D/g, ''))), counters);
    if (!environment) assert.deepEqual(counters, [144, 864, 270, 263, 26, 4, 10]);
    const observed = rows.filter((r) => r.compare);
    const n = observed.filter((r) => r.compare[0].enough).length;
    assert((await page.innerText('#decisions')).includes('强攻观察达标 ' + n + '/' + observed.length));
    const attacks = observed.map((r) => r.compare[0]).filter((t) => t.weatherOnly);
    assert.equal(await page.isVisible('#contrast'), attacks.length > 0);
    if (attacks.length) {
      const values = await page.locator('#contrast span').allTextContents();
      const ratio = (f) => attacks.filter((t) => f(t).enough).length + '/' + attacks.length;
      assert.deepEqual(values, [
        '修订 15　' + ratio((t) => t.prior),
        '16 预览（只换天气）　' + ratio((t) => t.weatherOnly),
        '16 正式　' + ratio((t) => t),
        '合计换岗 ' + attacks.reduce((n, t) => n + t.changedTeams, 0) + ' 组',
      ]);
    }
  }
  async function checkModes(r) {
    for (const i of [1, 2, 0]) {
      await page.locator('#modes button').nth(i).click();
      const t = r.compare[i];
      const trips = [t.prior, t.weatherOnly, t].filter(Boolean);
      assert.equal(await page.isVisible('#prior'), !!t.prior);
      assert.equal(await page.isVisible('#preview'), !!t.weatherOnly);
      assert.equal(await page.isVisible('#weatherNote'), !!t.weatherOnly);
      const values = await page
        .locator('#runs tr')
        .evaluateAll((rows) => rows.map((tr) => [...tr.cells].map((c) => c.textContent)));
      assert(values.every((cells) => cells.length === trips.length + 1));
      const cells = (label) => values.find((line) => line[0] === label).slice(1);
      assert.deepEqual(cells('观察机会'), trips.map((q) => q.choices + ' 次'));
      assert.deepEqual(cells('损失生命'), trips.map((q) => String(q.loss)));
      if (t.weatherOnly) {
        assert.equal(await page.innerText('#prior'), '修订 15');
        assert((await page.innerText('#weatherNote')).includes('换岗 ' + t.changedTeams + ' 组'));
        assert.deepEqual(cells('观察达标'), trips.map((q) => (q.enough ? '是' : '否')));
      }
    }
  }
  assert.deepEqual(await ids(), original.map((r) => r.id));
  await checkSummary(original);
  await checkModes(basin);
  assert.equal(await page.isVisible('#scope'), environment);
  assert.match(await title(), /破膜盆地.*重污染.*156/);
  if (environment) {
    await page.selectOption('#cohort', 'fixed');
    await page.selectOption('#grade', 'low');
    await checkModes(fixed.find((r) => r.grade === 'low'));
    assert(await page.isHidden('#contrast'));
    await page.selectOption('#grade', 'severe');
    await checkSummary(severe);
    await page.selectOption('#focus', 'regressed');
    await page.locator('#pools button').last().click();
    assert.equal(await page.innerText('#stamp'), '30 张图　/　180 条路线估算　/　90 趟实战');
    assert.equal(await page.innerText('#count'), '30 / 30');
    assert.deepEqual(await ids(), independent.map((r) => r.id));
    assert.equal(await page.inputValue('#cohort'), 'independent');
    assert.equal(await page.inputValue('#grade'), 'severe');
    for (const id of ['gained', 'regressed'])
      assert(await page.locator('#focus option[value=' + id + ']').isDisabled());
    await checkSummary(independent);
    await matchCount('failed', independent.filter((r) => r.compare.some((t) => !t.home)));
    await matchCount('lack', independent.filter((r) => !r.compare[0].enough));
    await page.selectOption('#focus', '');
    await page.selectOption('#world', sample.world);
    await checkSummary(independent.filter((r) => r.world === sample.world));
    await page.fill('#seed', String(sample.seed));
    assert.deepEqual(await ids(), [sample.id]);
    await checkModes(sample);
    independentURL = new URL(await page.getAttribute('#open', 'href'));
    assert.equal(independentURL.searchParams.get('archive'), 'independent-' + sample.id);
    await page.click('[type=reset]');
    await page.waitForFunction(() => document.querySelectorAll('#cases button').length === 30);
    await checkSummary(independent);
    await page.locator('#pools button').first().click();
    await checkSummary(original);
    const hash = new URLSearchParams({ world: sample.world, grade: 'severe', seed: String(sample.seed) });
    await page.goto(pathToFileURL(resolve(path)).href + '#' + hash + '&route=return');
    await page.waitForFunction((id) => document.querySelector('#sub')?.textContent.includes(id), sample.id);
    assert.match(await page.innerText('#time'), /^提前回撤/);
    await page.reload();
    await page.locator('#cases button').first().waitFor();
    assert((await page.innerText('#sub')).includes(sample.id));
    assert.match(await page.innerText('#time'), /^提前回撤/);
    await checkSummary(independent);
    await page.locator('#pools button').first().click();
    await checkSummary(original);
  }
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
  const slow = fixed.filter((r) => r.compare.some((t) => t.time[0] > 5000));
  if (await matchCount('slow', slow, 25)) assert.match(await page.innerText('#preparation'), /生成线程用时/);
  if (await matchCount('retry', original.filter((r) => r.retry >= 4), 43))
    assert.match(await page.innerText('#sub'), /重试 ([4-9]|\d{2,}) 次/);
  await matchCount('failed', fixed.filter((r) => r.compare.some((t) => !t.home)), 7);
  const missing = await matchCount('noDecision', fixed.filter((r) => !r.compare[0].decision), 1);
  if (missing) assert((await page.innerText('#decisions')).includes('首战后可决定去留 0/' + missing));
  for (const [key, value] of [
    ['gained', true],
    ['regressed', false],
  ]) {
    const expected = fixed.filter(
      (r) => r.compare[0].enough === value && r.compare[0].prior.enough !== value,
    );
    await matchCount(key, expected, value ? 4 : 5);
  }
  if (environment) {
    const masked = original.filter((r) => r.samples.flat().some((s) => s.masked > 0));
    if (await matchCount('masked', masked)) assert.match(await page.innerText('#sound'), /天气掩声/);
    await matchCount('sheltered', fixed.filter((r) => r.compare.some((t) => t.shelteredMs > 0)));
    await page.selectOption('#focus', '');
    await page.selectOption('#cohort', 'fixed');
    assert.match(await page.innerText('#front'), /脚步听距/);
    assert.match(await page.innerText('#climate'), /每轮/);
    await page.selectOption('#cohort', '');
  }
  const split = fixed.filter((r) => r.compare[0].both !== r.compare[1].both);
  if (await matchCount('split', split, 16))
    assert.equal(await page.locator('#runs tr').nth(1).locator('td').last().textContent(), '是');
  const early = fixed.filter((r) => r.paired && r.compare[2].home && !r.compare[0].home);
  if (await matchCount('early', early, 6)) assert.match(await page.innerText('#time'), /^提前回撤/);
  await matchCount('vantage', original.filter((r) => r.space.gain > 0), 29);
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
  // A successful, injury-free run is valid. Use any recorded position on
  // r16, or a time-only event if that is all this trip contains.
  const events = basin.compare[0].marks;
  const position = events.findIndex(
    ([, label, point], i) => i > 0 && (environment ? point : label.includes('受伤')),
  );
  if (!environment) assert.equal(position, 3);
  const selected = position >= 0 ? position : Math.min(1, events.length - 1);
  const key = selected >= 0 ? String(selected + 1) : '';
  if (key) {
    await marks.selectOption(key);
    assert.match(await page.innerText('#sourcePoint'), events[selected][2] ? /白圈/ : /时间/);
    assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('mark'), key);
  }
  await page.getByRole('button', { name: '补给短线' }).click();
  await page.reload();
  await page.locator('#cases button').first().waitFor();
  assert.equal(await marks.inputValue(), key);
  assert.equal(await page.locator('#paths button').first().getAttribute('aria-pressed'), 'true');
  if (selected > 0) {
    await page.locator('#earlier').click();
    assert.equal(Number(await marks.inputValue()), selected);
    await page.locator('#later').click();
    assert.equal(await marks.inputValue(), key);
  }
  await page.locator('#cursor').press('End');
  await page.locator('#cursor').press('Home');
  assert.equal(await marks.inputValue(), '');
  const next = events.findIndex(([ms]) => ms > 0);
  if (next >= 0) {
    await page.locator('#later').click();
    assert.equal(await marks.inputValue(), String(next + 1));
    assert.equal(await page.locator('#earlier').isDisabled(), next === 0);
  }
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
  await page.waitForFunction(() => document.querySelector('#stamp')?.textContent.includes('未收录'));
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
  if (environment) {
    const independentLocal = new URL(independentURL.pathname + independentURL.search, origin);
    await page.goto(independentLocal.href);
    await page.waitForSelector('#destination', { timeout: 65000 });
    assert.match(await page.innerText('#stamp'), /验收底图/);
    assert((await page.textContent('#receipt')).includes(sample.id));
    const back = new URL(await page.getAttribute('#atlas', 'href'), independentLocal);
    assert.equal(back.pathname, '/' + path);
    await page.goto(back.href);
    await page.locator('#cases button').first().waitFor();
    assert((await page.innerText('#sub')).includes(sample.id));
    await checkSummary(independent);
    const reopen = new URL(await page.getAttribute('#open', 'href'));
    assert.equal(reopen.searchParams.get('archive'), 'independent-' + sample.id);
  }
  assert.deepEqual(errors, []);
  console.log('图集离线读取、筛选、轨迹、窄屏与工坊往返通过，三条路线的时长、单向观察和暴露一致。');
} finally {
  await browser?.close();
  await server?.close();
  await rm(temp, { recursive: true, force: true });
}
