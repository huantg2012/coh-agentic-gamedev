/** Exercise the portable book from file:// with requests monitored. A survey
 * preview has no trips. Published books also check all four live samples. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const preview = process.argv[2];
const path = 'docs/qa/artifacts/rift-environment/exit.html';
const file = resolve(preview || path);
const html = await readFile(file, 'utf8');
const { rows, labels, routes } = JSON.parse(
  gunzipSync(Buffer.from(html.match(/id="evidence">([a-zA-Z0-9+/=]+)</)[1], 'base64')),
);
assert.equal(rows.length, 138);
const basin = rows.find((r) => r.world === 'ruptured-film' && r.seed === 156);
assert.deepEqual(basin.moved, [4, 5]);
assert.equal(rows.filter((r) => r.trips).length, preview ? 0 : 120);
const temp = await mkdtemp(resolve('node_modules/.exit-reader-'));
const errors = [];
let browser, server;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  page.on('pageerror', (e) => errors.push(e.message));
  const log = (req) => {
    if (req.url().startsWith('http')) errors.push(req.url());
  };
  page.on('request', log);
  const url = pathToFileURL(file);
  await page.goto(url.href);
  const ready = () => page.waitForSelector('#cases button[aria-current=true]');
  await ready();
  const cases = () => page.locator('#cases button').evaluateAll((nodes) => nodes.map((n) => n.dataset.hash));
  const active = () => page.getAttribute('#cases [aria-current=true]', 'data-hash');
  const destination = async () => new URL(await page.getAttribute('#open', 'href'));
  const widths = async () => {
    for (const width of [320, 390, 700, 768, 961, 1120, 1360]) {
      await page.setViewportSize({ width, height: 860 });
      const fits = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= window.innerWidth &&
          document.querySelector('#map').getBoundingClientRect().width > 220,
      );
      assert(fits, '图集宽度 ' + width);
    }
  };
  const capture = async (name) => {
    if (process.env.EXIT_SHOTS)
      await page.screenshot({ type: 'jpeg', quality: 91, path: join(process.env.EXIT_SHOTS, name + '.jpg') });
  };
  assert.equal(await active(), basin.hash);
  assert.match(await page.innerText('#metrics'), /5 人[\s\S]*5\.8 秒/);
  await widths();
  const compare = page.locator('#mode button').last();
  await compare.click();
  assert.match(await page.innerText('#metrics'), /2 人[\s\S]*11\.0 秒/);
  await page.locator('#mode button').nth(1).click();
  assert.match(await page.innerText('#metrics'), /3 人[\s\S]*10\.8 秒/);
  await compare.click();
  assert.match(await page.innerText('#metrics'), /6 人[\s\S]*4\.5 秒/);
  await page.locator('#mode button').first().click();
  await page.locator('#events button').filter({ hasText: '最长空段结束' }).click();
  const frame = basin.now[0].first + basin.now[0].ticks;
  assert.equal(await page.inputValue('#time'), String(frame * 100));
  await page.click('#back');
  await page.click('#next');
  await page.fill('#port', '3188');
  await page.press('#port', 'Tab');
  const jump = await destination();
  assert.equal(jump.port, '3188');
  assert.equal(jump.searchParams.get('archive'), 'exitfixed-' + basin.hash);
  assert.equal(jump.searchParams.get('frame'), String(frame));
  await page.reload();
  await ready();
  assert.equal(await page.inputValue('#time'), String(frame * 100));
  await capture('exit-road');
  await page.click('#zoom');
  assert.equal(await page.getAttribute('#zoom', 'aria-pressed'), 'true');
  await page.selectOption('#group', '');
  assert.deepEqual(
    await cases(),
    rows.map((r) => r.hash),
  );
  await page.selectOption('#focus', 'moved');
  assert.deepEqual(await cases(), [basin.hash]);
  await page.selectOption('#focus', '');
  await page.selectOption('#world', 'cinder-ridge');
  assert.deepEqual(
    await cases(),
    rows.filter((r) => r.world === 'cinder-ridge').map((r) => r.hash),
  );
  await page.fill('#seed', '9999999999999');
  assert(await page.locator('#open').isHidden());
  await page.fill('#seed', '');
  await page.selectOption('#world', '');
  for (const key in labels) {
    await page.selectOption('#group', key);
    const group = rows.filter((r) => r.group === key);
    await page.locator('#cases button').first().click();
    assert.deepEqual(
      await cases(),
      group.map((r) => r.hash),
    );
    assert.equal((await destination()).searchParams.get('archive'), 'exit' + key + '-' + group[0].hash);
    if (!group[0].trips) assert(await page.locator('[data-tour="1"]').isDisabled());
    else {
      for (const [index, route] of routes.entries()) {
        await page.click('[data-tour="' + (index + 1) + '"]');
        const record = group[0].trips[index];
        assert.equal(await page.getAttribute('#time', 'max'), String(record.duration));
        assert(!(await destination()).searchParams.has('frame'));
        await page.locator('#events button').last().click();
        assert.equal(await page.inputValue('#time'), String(record.duration));
        assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('route'), route);
      }
      await page.click('[data-tour="0"]');
    }
  }
  await page.click('#reset');
  assert.equal(await active(), basin.hash);
  if (!preview) {
    await page.selectOption('#group', '');
    for (const [q, f] of [
      ['brief', (t) => t.enough && !t.ready],
      ['lost', (t) => !t.home],
      ['laden', (t) => t.carried],
      ['observe', (t) => !t.enough],
    ]) {
      await page.selectOption('#focus', q);
      assert.deepEqual(
        await cases(),
        rows.filter((r) => r.trips && f(r.trips[0])).map((r) => r.hash),
      );
    }
    await page.click('#reset');
    await page.click('[data-tour="1"]');
    const pursuit = page.locator('#events button').filter({ hasText: '首次追击' }).first();
    await pursuit.click();
    const position = await pursuit.getAttribute('data-ms');
    await page.reload();
    await ready();
    assert.equal(await page.inputValue('#time'), position);
    assert.match(await page.innerText('#place'), /首次追击/);
    await capture('exit-attack');
    await widths();
  }
  const missing = new URL(url);
  missing.hash = 'world=crystal-fibre&grade=severe&seed=3333333333';
  await page.goto(missing.href);
  await page.reload();
  await ready();
  assert.match(await page.innerText('#notice'), /未收录/);
  assert.deepEqual(errors, []);
  page.off('request', log);
  server = await createServer({
    cacheDir: join(temp, 'vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
    optimizeDeps: { entries: ['map-workshop.html'] },
  });
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  const local = new URL(jump.pathname + jump.search, origin);
  await page.goto(local.href);
  await page.waitForSelector('#destination', { timeout: 90000 });
  assert.equal(await page.inputValue('#destination'), 'exit');
  assert.equal(await page.inputValue('#clock'), String(frame));
  assert.match(await page.innerText('#stamp'), /验收底图/);
  const linked = new URL(await page.getAttribute('#atlas', 'href'), local);
  assert.equal(linked.pathname, '/' + path);
  if (!preview) {
    await page.goto(linked.href);
    await ready();
    assert.equal(await active(), basin.hash);
    assert(await page.locator('#port').isHidden());
    const old = new URL(await page.getAttribute('#previous', 'href'), linked);
    await page.goto(old.href);
    await page.waitForSelector('#cases button');
    assert.match(await page.innerText('#title'), /破膜盆地.*156/);
    const current = new URL(await page.getAttribute('#crossing', 'href'), old);
    await page.goto(current.href);
    await ready();
    assert.equal(await active(), basin.hash);
  }
  local.searchParams.set('frame', '99999');
  await page.goto(local.href);
  await page.waitForSelector('#destination', { timeout: 90000 });
  assert.equal(await page.inputValue('#clock'), '0');
  assert(!new URL(page.url()).searchParams.has('frame'));
  assert.deepEqual(errors, []);
  console.log(
    '直达图集通过离线、定位、筛选、窄屏和工坊逐帧复核。实战记录',
    rows.filter((r) => r.trips).length * 3,
    '趟。',
  );
} finally {
  await browser?.close();
  await server?.close();
  await rm(temp, { recursive: true, force: true });
}
