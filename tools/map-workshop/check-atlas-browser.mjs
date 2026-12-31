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
const originalSample = (r) => !['independent', 'replication'].includes(r.cohort);
const original = evidence.filter(originalSample);
const replication = evidence.filter((r) => r.cohort === 'replication');
const independent = evidence.filter((r) => r.cohort === 'independent');
const fixed = original.filter((r) => r.compare);
const severe = fixed.filter((r) => r.grade === 'severe');
assert.equal(original.length, 144);
assert.equal(independent.length, environment ? 30 : 0);
assert.equal(replication.length, environment ? 30 : 0);
assert.equal(severe.length, 30);
for (const r of [...fixed, ...independent, ...replication]) {
  assert.equal(r.compare.length, 3);
  for (const [i, t] of r.compare.entries()) {
    const preview = environment && r.cohort === 'fixed' && r.grade === 'severe' && i === 0;
    assert.equal('prior' in t, r.cohort === 'fixed' || (i === 0 && !r.rerolled));
    assert.equal('weatherOnly' in t, preview);
    assert.equal('changedTeams' in t, preview);
    if (preview) assert(Number.isInteger(t.changedTeams) && t.changedTeams >= 0);
  }
}
let groupLink, deckLink;
const returnLinks = [],
  risks = [];
const basin = fixed.find((r) => r.world === 'ruptured-film' && r.grade === 'severe' && r.seed === 156);
assert.equal(fixed.length, 90);
const temp = await mkdtemp(resolve('node_modules/.atlas-'));
const errors = [];
let server, browser, waitURL;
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
    assert.deepEqual(
      await ids(),
      expected.map((r) => r.id),
      key,
    );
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
    assert.deepEqual(
      values.map((s) => Number(s.replace(/\D/g, ''))),
      counters,
    );
    if (!environment) assert.deepEqual(counters, [144, 864, 270, 263, 26, 4, 10]);
    const observed = rows.filter((r) => r.compare);
    const n = observed.filter((r) => r.compare[0].enough).length;
    assert((await page.innerText('#decisions')).includes('强攻观察达标 ' + n + '/' + observed.length));
    const separate = observed.length && !originalSample(observed[0]);
    const attacks = observed.map((r) => r.compare[0]).filter((t) => (separate ? t.prior : t.weatherOnly));
    assert.equal(await page.isVisible('#contrast'), attacks.length > 0);
    if (attacks.length) {
      const values = await page.locator('#contrast span').allTextContents();
      const ratio = (f) => attacks.filter((t) => f(t).enough).length + '/' + attacks.length;
      assert.deepEqual(values, [
        '修订 15　' + ratio((t) => t.prior),
        ...(separate ? [] : ['16 预览（只换天气）　' + ratio((t) => t.weatherOnly)]),
        '16 正式　' + ratio((t) => t),
        ...(separate ? [] : ['合计换岗 ' + attacks.reduce((n, t) => n + t.changedTeams, 0) + ' 组']),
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
      assert.deepEqual(
        cells('观察机会'),
        trips.map((q) => q.choices + ' 次'),
      );
      assert.deepEqual(
        cells('损失生命'),
        trips.map((q) => String(q.loss)),
      );
      if (environment) {
        assert.deepEqual(
          cells('追击前已看清'),
          trips.map((q) => (q.pursuits[0] ? q.pursuits[1] + ' / ' + q.pursuits[0] + ' 组' : '无追击')),
        );
        assert.equal(t.marks.filter((m) => m[4] === null).length, t.pursuits[0] - t.pursuits[1]);
        assert.equal(t.marks.filter((m) => m[4] > 0 && m[4] < 750).length, t.pursuits[2]);
        assert.deepEqual(cells('看清后不足 0.75 秒'), trips.map((q) => q.pursuits[2] + ' 组'));
      }
      if (t.weatherOnly) {
        assert.equal(await page.innerText('#prior'), '修订 15');
        assert((await page.innerText('#weatherNote')).includes('换岗 ' + t.changedTeams + ' 组'));
        assert.deepEqual(
          cells('观察达标'),
          trips.map((q) => (q.enough ? '是' : '否')),
        );
      }
    }
  }
  assert.deepEqual(
    await ids(),
    original.map((r) => r.id),
  );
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
    for (const [index, rows] of [
      [1, independent],
      [2, replication],
    ]) {
      const sample = rows.at(-1);
      const cohort = sample.cohort;
      await page.locator('#pools button').nth(index).click();
      assert.equal(await page.innerText('#stamp'), '30 张图　/　180 条路线估算　/　90 趟实战');
      assert.equal(await page.innerText('#count'), '30 / 30');
      assert.deepEqual(
        await ids(),
        rows.map((r) => r.id),
      );
      assert.equal(await page.inputValue('#cohort'), cohort);
      assert.equal(await page.inputValue('#grade'), 'severe');
      assert.match(await page.innerText('#scopeNote'), /29 张同图的进攻/);
      await checkSummary(rows);
      for (const [id, offered] of [
        ['gained', true],
        ['regressed', false],
      ]) {
        const paired = rows.filter(
          ({ compare: [t] }) => t.prior && t.enough === offered && t.prior.enough !== offered,
        );
        await matchCount(id, paired);
      }
      await matchCount(
        'failed',
        rows.filter((r) => r.compare.some((t) => !t.home)),
      );
      await matchCount(
        'lack',
        rows.filter((r) => !r.compare[0].enough),
      );
      await page.selectOption('#focus', '');
      await page.selectOption('#world', sample.world);
      await checkSummary(rows.filter((r) => r.world === sample.world));
      await page.fill('#seed', String(sample.seed));
      assert.deepEqual(await ids(), [sample.id]);
      await checkModes(sample);
      const url = new URL(await page.getAttribute('#open', 'href'));
      assert.equal(url.searchParams.get('archive'), cohort + '-' + sample.id);
      returnLinks.push({ url, sample, rows });
      await page.click('[type=reset]');
      await page.waitForFunction(() => document.querySelectorAll('#cases button').length === 30);
      await checkSummary(rows);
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
      await checkSummary(rows);
      await page.locator('#pools button').first().click();
      await checkSummary(original);
      const changed = rows.filter((row) => row.rerolled);
      assert.equal(changed.length, 1);
      const { world, grade, seed } = changed[0];
      assert.equal(seed, index === 1 ? 2435346600 : 616303327);
      await page.goto(pathToFileURL(resolve(path)).href + '#' + new URLSearchParams({ world, grade, seed }));
      await page.waitForFunction(() =>
        document.querySelector('#sub')?.textContent.includes('重试后地形已变化'),
      );
      assert.match(
        await page.innerText('#sub'),
        index === 1 ? /首组复测.*重试 5 次/ : /第二组留样.*重试 12 次/,
      );
      await checkModes(changed[0]);
      await page.locator('#pools button').first().click();
    }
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
  if (
    await matchCount(
      'retry',
      original.filter((r) => r.retry >= 4),
      43,
    )
  )
    assert.match(await page.innerText('#sub'), /重试 ([4-9]|\d{2,}) 次/);
  await matchCount(
    'failed',
    fixed.filter((r) => r.compare.some((t) => !t.home)),
    7,
  );
  const missing = await matchCount(
    'noDecision',
    fixed.filter((r) => !r.compare[0].decision),
    1,
  );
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
    const unread = fixed.filter((r) => {
      const [total, read] = r.compare[0].pursuits;
      return read < total;
    });
    assert(await matchCount('unread', unread));
    const moment = page.locator('#moment option:checked');
    assert.match(await moment.textContent(), /组首次追击 · 此前无完整观察/);
    const marked = page.url();
    groupLink = new URL(await page.getAttribute('#sourcePoint a', 'href'));
    const archive = groupLink.searchParams.get('archive');
    const selected = unread.find((r) => 'fixed-' + r.id === archive).compare[0];
    assert.equal(groupLink.searchParams.get('patrol'), String(selected.marks.find((m) => m[4] === null)[3] + 1));
    assert(!groupLink.searchParams.has('way'));
    assert(!groupLink.searchParams.has('contact'));
    assert.equal(new URLSearchParams(new URL(marked).hash.slice(1)).get('focus'), 'unread');
    await page.reload();
    await page.locator('#cases button').first().waitFor();
    assert.equal(page.url(), marked);
    assert.equal(await page.getAttribute('#sourcePoint a', 'href'), groupLink.href);
    assert.match(await moment.textContent(), /组首次追击 · 此前无完整观察/);
    await page.locator('#modes button').nth(1).click();
    assert(!new URLSearchParams(new URL(page.url()).hash.slice(1)).has('focus'));
    assert.equal(await page.locator('#sourcePoint a').count(), 0);
    const late = fixed.filter((r) => r.compare[0].pursuits[2] > 0);
    assert(await matchCount('late', late));
    const soon = new URL(await page.getAttribute('#sourcePoint a', 'href'));
    const attack = late.find(r => 'fixed-' + r.id === soon.searchParams.get('archive')).compare[0];
    const event = attack.marks.find(m => m[4] > 0 && m[4] < 750);
    assert.equal(soon.searchParams.get('patrol'), String(event[3] + 1));
    assert((await moment.textContent()).includes('观察完成后 ' + event[4] + ' 毫秒'));
    const exact = page.url();
    await page.reload();
    await page.locator('#cases button').first().waitFor();
    assert.equal(page.url(), exact);
    assert.equal(await page.inputValue('#focus'), 'late');
    assert.equal(await page.getAttribute('#sourcePoint a', 'href'), soon.href);
    await matchCount(
      'corrected',
      original.filter((r) => r.gaps[1]),
    );
    if (
      await matchCount(
        'wait',
        original.filter((r) => r.arrival.delayed || r.arrival.noGap),
      )
    ) {
      assert.match(await page.innerText('#gapFacts'), /从出生点步行抵达后/);
      const link = new URL(await page.getAttribute('#stations', 'href'));
      const m = original.find((r) => link.searchParams.get('archive') === r.cohort + '-' + r.id);
      assert.equal(link.searchParams.get('station'), m.arrival.station);
      waitURL = link;
      assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('focus'), 'wait');
      await page.reload();
      await page.locator('#cases button').first().waitFor();
      assert.equal(await page.inputValue('#focus'), 'wait');
      assert.equal(await page.getAttribute('#stations', 'href'), waitURL.href);
      assert.match(await page.innerText('#gapFacts'), /前往这处站位需/);
    }
    for (const [key, stat] of [
      ['overlap', 'overlaps'],
      ['brief', 'brief'],
    ]) {
      const hits = original.filter((r) => r.samples.flat().some((s) => s[stat] > 0));
      assert(await matchCount(key, hits));
      const anchor = page.locator('#riskRows a[data-contact="' + key + '"]').first();
      const href = new URL(await anchor.getAttribute('href'));
      const query = href.searchParams;
      assert.equal(query.get('contact'), key);
      const row = hits.find((r) => query.get('archive') === r.cohort + '-' + r.id);
      assert(row);
      const way = ['ground', 'over', 'under'].indexOf(query.get('way'));
      assert(way >= 0);
      const value = row.samples[query.get('itinerary') === 'detour' ? 1 : 0][way][stat];
      assert(value > 0);
      assert.equal(await anchor.innerText(), value + ' ↗');
      await page.reload();
      await page.locator('#cases button').first().waitFor();
      assert.equal(await page.inputValue('#focus'), key);
      assert.equal(await anchor.getAttribute('href'), href.href);
      risks.push(href);
    }
    const masked = original.filter((r) => r.samples.flat().some((s) => s.masked > 0));
    if (await matchCount('masked', masked)) assert.match(await page.innerText('#sound'), /天气掩声/);
    await matchCount(
      'sheltered',
      fixed.filter((r) => r.compare.some((t) => t.shelteredMs > 0)),
    );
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
  await matchCount(
    'vantage',
    original.filter((r) => r.space.gain > 0),
    29,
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
  assert.equal(await page.locator('#searchChecks').isVisible(), environment);
  if (environment) {
    assert.match(await page.innerText('#gapFacts'), /复核 \d+ 处翻找站位/);
    const stations = new URL(await page.getAttribute('#stations', 'href'));
    assert.equal(stations.searchParams.get('analysis'), 'stations');
    assert.equal(stations.searchParams.get('archive'), 'fixed-' + basin.id);
    assert.equal(stations.origin, launcher.origin);
    for (const way of ['over', 'under']) {
      const route = new URL(await page.getAttribute('#times a[data-way=' + way + ']', 'href'));
      const destination = new URL(launcher);
      destination.searchParams.set('way', way);
      assert.equal(route.href, destination.href);
      if (way === 'over') deckLink = route;
    }
  }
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
  const cost = page.locator('#cost-scope');
  const note = page.locator('#receipt .phase-times [role="status"]');
  assert.equal(await cost.locator('option').count(), 11);
  await cost.selectOption({ label: '此前放弃的地形' });
  assert.match(await note.innerText(), /前 4 张地形/);
  assert.equal(await parts.filter({ hasText: '地图签名' }).count(), 0);
  await cost.selectOption({ label: '最终地形' });
  assert.match(await parts.first().innerText(), /地形与视线/);
  assert.match(await parts.last().innerText(), /地图签名/);
  await cost.selectOption({ index: 3 });
  assert.match(await note.innerText(), /通往掩体的可行走路线过长/);
  assert.equal(await parts.count(), 1);
  await cost.selectOption({ index: 10 });
  assert.match(await note.innerText(), /采用本方案/);
  await cost.selectOption({ index: 0 });
  assert.match(await note.innerText(), /100\.0%/);
  assert.equal(await parts.count(), 7);
  if (process.env.ATLAS_CAPTURE) {
    await page.locator('.phase-times').evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: process.env.ATLAS_CAPTURE });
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
    const fault = new URL(linked);
    fault.hash = 'world=ruptured-film&grade=severe&seed=13';
    await page.goto(fault.href);
    await page.waitForFunction(() => document.querySelector('#title').textContent.includes('#13'));
    assert.match(await page.innerText('#gapFacts'), /复核发现 2 处问题/);
    await page.goto(await page.getAttribute('#stations', 'href'));
    await page.waitForSelector('#search-arrival', { timeout: 65000 });
    assert.match(await page.innerText('#stamp'), /验收底图/);
    assert.equal(await page.locator('[data-search-row][data-changed]').count(), 2);
    assert.match(await page.innerText('#search-rows'), /第 11 组的折返点/);
    assert.equal(await page.locator('[data-search-row][aria-pressed=true]').count(), 1);
    if (waitURL) {
      const at = new URL(waitURL.pathname + waitURL.search, origin);
      await page.goto(at.href);
      await page.waitForSelector('#search-arrival', { timeout: 65000 });
      const current = page.locator('[data-search-row][aria-pressed=true]');
      assert.equal(new URL(page.url()).searchParams.get('station'), at.searchParams.get('station'));
      const table = await readFile('docs/qa/rift-space-r16-arrivals.csv', 'utf8');
      const row = table
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((s) => s.split(','))
        .find(
          (r) =>
            at.searchParams.get('archive').endsWith('-' + r[3]) && r[4] === at.searchParams.get('station'),
        );
      assert(row);
      assert((await current.innerText()).includes('站位 (' + row[8] + ', ' + row[9] + ')'));
      assert.match(await page.innerText('#search-arrival'), /距空档约 |60 秒内未找到完整空档/);
      assert(
        await current.evaluate((item) => {
          const viewport = item.parentElement.getBoundingClientRect();
          const rect = item.getBoundingClientRect();
          return rect.bottom <= viewport.bottom + 1 && rect.top >= viewport.top - 1;
        }),
      );
      assert(await page.locator('#undo').isDisabled());
      at.searchParams.set('station', 'removed-station');
      await page.goto(at.href);
      await page.waitForSelector('#search-rows', { timeout: 65000 });
      assert.match(await page.innerText('#notice'), /没有链接指定的翻找站位/);
      assert.equal(await page.locator('[data-search-row][aria-pressed=true]').count(), 0);
      assert.equal(new URL(page.url()).searchParams.has('station'), false);
    }
    const ridge = new URL(linked);
    ridge.hash = 'world=cinder-ridge&grade=severe&seed=417';
    await page.goto(ridge.href);
    await page.waitForFunction(() => document.querySelector('#title').textContent.includes('#417'));
    await page.getByRole('button', { name: '深入支路' }).click();
    await page.goto(await page.getAttribute('#times a[data-way=over]', 'href'));
    await page.waitForSelector('#patrol-delta', { timeout: 65000 });
    const readDelta = () => page.locator('#route-delta span b').evaluateAll((items) => items.map((e) => e.textContent));
    assert.deepEqual(await readDelta(), ['+6.8 米', '−8.7 秒', '−6.6 秒', '4 → 3 组', '0 → 0 组', '0 → 0 组']);
    await page.click('#jump-facility');
    assert.match(await page.innerText('#hearing-now'), /^桥面/);
    assert.equal(await page.innerText('#zoom-value'), '240%');
    if (process.env.ROUTE_CAPTURE) {
      await page.locator('#route-delta').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: process.env.ROUTE_CAPTURE, type: 'jpeg', quality: 90 });
    }
    await page.click('[data-way=under]');
    assert.equal((await readDelta())[3], '4 → 4 组');
    await page.click('#jump-facility');
    assert.match(await page.innerText('#hearing-now'), /^桥下 · 脚步听距 76%.*天气 100%/);
    assert(await page.locator('#undo').isDisabled());
    const deckURL = new URL(deckLink.pathname + deckLink.search, origin);
    await page.goto(deckURL.href);
    await page.waitForSelector('#destination', { timeout: 65000 });
    assert.equal(await page.inputValue('#destination'), 'detour');
    assert.equal(await page.getAttribute('[data-way=over]', 'aria-pressed'), 'true');
    assert.equal(new URL(page.url()).searchParams.get('way'), 'over');
    assert.equal(await page.inputValue('#clock'), '0');
    assert.equal(await page.locator('[data-approach][aria-pressed=true]').count(), 0);
    await page.click('#jump-facility');
    assert.match(await page.innerText('#hearing-now'), /^桥面/);
    assert(await page.locator('#undo').isDisabled());
    deckURL.searchParams.set('way', 'closed');
    await page.goto(deckURL.href);
    await page.waitForSelector('#destination', { timeout: 65000 });
    assert.match(await page.innerText('#notice'), /没有可用的桥梁改道/);
    assert.equal(new URL(page.url()).searchParams.has('way'), false);
    assert.equal(await page.getAttribute('[data-way=ground]', 'aria-pressed'), 'true');
    const watchURL = new URL(groupLink.pathname + groupLink.search, origin);
    await page.goto(watchURL.href);
    await page.waitForSelector('#destination', { timeout: 65000 });
    const guard = page.locator('[data-approach][aria-pressed=true]');
    assert.equal(
      Number(await guard.getAttribute('data-approach')) + 1,
      Number(watchURL.searchParams.get('patrol')),
    );
    assert.equal(await page.inputValue('#clock'), (await guard.getAttribute('data-tick')) || '0');
    assert.match(await page.innerText('#notice'), /未警戒巡逻/);
    assert(await page.locator('#undo').isDisabled());
    assert.equal(risks.length, 2);
    for (const link of risks) {
      const risk = new URL(link.pathname + link.search, origin);
      await page.goto(risk.href);
      await page.waitForSelector('#destination', { timeout: 65000 });
      assert.equal(await page.inputValue('#destination'), risk.searchParams.get('itinerary'));
      assert.equal(
        await page.getAttribute('[data-way][aria-pressed=true]', 'data-way'),
        risk.searchParams.get('way'),
      );
      assert.equal(
        await page.getAttribute('[data-approach][aria-pressed=true]', 'data-interval'),
        risk.searchParams.get('contact') === 'overlap' ? '范围重叠' : '间隔短',
      );
      assert.equal(
        await page.inputValue('#clock'),
        await page.locator('#guard-times [data-risk-tick]').last().getAttribute('data-risk-tick'),
      );
      assert(await page.locator('#undo').isDisabled());
    }
    assert.equal(returnLinks.length, 2);
    for (const { url, sample, rows } of returnLinks) {
      const independentLocal = new URL(url.pathname + url.search, origin);
      await page.goto(independentLocal.href);
      await page.waitForSelector('#destination', { timeout: 65000 });
      assert.match(await page.innerText('#stamp'), /验收底图/);
      assert((await page.textContent('#receipt')).includes(sample.id));
      const back = new URL(await page.getAttribute('#atlas', 'href'), independentLocal);
      assert.equal(back.pathname, '/' + path);
      await page.goto(back.href);
      await page.locator('#cases button').first().waitFor();
      assert((await page.innerText('#sub')).includes(sample.id));
      await checkSummary(rows);
      const reopen = new URL(await page.getAttribute('#open', 'href'));
      assert.equal(reopen.searchParams.get('archive'), sample.cohort + '-' + sample.id);
    }
  }
  assert.deepEqual(errors, []);
  console.log('图集离线读取、筛选、轨迹、窄屏与工坊往返通过，三条路线的时长、单向观察和暴露一致。');
} finally {
  await browser?.close();
  await server?.close();
  await rm(temp, { recursive: true, force: true });
}
