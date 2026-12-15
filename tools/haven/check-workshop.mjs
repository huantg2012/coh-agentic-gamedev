import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = new URL('model-showroom.html', process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
const out = process.env.HAVEN_SHOTS;
if (out) await mkdir(out, { recursive: true });
const shot = async (id) => {
  if (out) await page.screenshot({ path: out + '/' + id + '.jpg', quality: 94 });
};
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
const frames = () =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
try {
  await page.goto(base + '?study=workshop&model=station&stage=review');
  await page.waitForSelector('#explore:visible');
  assert.match(await page.textContent('#progress'), /10 \/ 10/);
  const steps = await page
    .locator('#sequence button')
    .evaluateAll((nodes) => nodes.map((n) => n.dataset.stage));
  assert.deepEqual(steps, [
    'concept',
    'layout',
    'blockout',
    'routes',
    'architecture',
    'districts',
    'exterior',
    'surface',
    'animation',
    'review',
  ]);
  const versions = await page.locator('#revision option').evaluateAll((nodes) => nodes.map((n) => n.value));
  for (const revision of ['station-review-previous', 'station-review-01', 'station-review-02'])
    assert(versions.includes(revision), revision);
  assert.equal(await page.inputValue('#revision'), 'station-review-02');
  assert.equal(await page.textContent('#verdict'), '待评审');
  assert.match(await page.textContent('#revision option:checked'), /^V2/);
  await page.selectOption('#revision', 'station-review-01');
  assert.equal(await page.textContent('#verdict'), '需修改');
  assert.match(await page.textContent('#revision option:checked'), /^V1/);
  await page.waitForFunction(() => document.querySelector('#art').src.includes('station-review-01'));
  await page.locator('#art').evaluate((img) => img.decode());
  await shot('original');
  await page.selectOption('#revision', 'station-review-previous');
  await page.waitForFunction(() => document.querySelector('#art').src.includes('station-review-previous'));
  let count = 0;
  for (const key of steps) {
    await page.click('[data-stage="' + key + '"]');
    const versions = page.locator('#revision option');
    const history = await versions.evaluateAll((opts) => opts.map((o) => o.value));
    for (const v of ['01', '02']) assert(history.includes('station-' + key + '-' + v), key + ' ' + v);
    const latest = key === 'exterior' ? '03' : '02';
    assert.equal(await page.inputValue('#revision'), 'station-' + key + '-' + latest);
    const files = page.locator('#assets button');
    assert(await files.count(), key);
    for (let i = 0; i < (await files.count()); i++) {
      const button = files.nth(i);
      await button.click();
      if ((await button.innerText()).includes('3D')) {
        await page.waitForSelector('#reset:enabled');
        await frames();
        assert(
          (await page
            .locator('#stage canvas:visible')
            .first()
            .evaluate((c) => c.toDataURL().length)) > 20000,
        );
        await shot('blockout');
      } else {
        await page.locator('#art').evaluate((img) => img.decode());
        assert(await page.locator('#art').evaluate((img) => img.naturalWidth >= 960));
      }
      count++;
    }
    assert.equal(await page.textContent('#notice'), '');
  }
  await page.click('[data-stage="review"]');
  await page.locator('#art').evaluate((img) => img.decode());
  await shot('archive');
  await page.click('#explore');
  const canvas = page.locator('canvas[data-keeper=v3]');
  await canvas.waitFor();
  await shot('overview');
  const digest = () =>
    canvas.evaluate((c) => {
      const src = c.toDataURL();
      let h = 0;
      for (let i = 16; i < src.length; i += 101) h = (h * 31 + src.charCodeAt(i)) | 0;
      return h;
    });
  const frame = await digest();
  await page.waitForTimeout(850);
  assert.notEqual(frame, await digest(), 'level dynamics did not move');
  await page.click('#pause');
  await frames();
  const paused = await digest();
  await page.waitForTimeout(320);
  assert.equal(paused, await digest(), 'pause did not hold');
  await page.click('#pause');
  const layer = '[aria-label=分层]';
  for (const mode of ['air', 'shell', 'mass', 'full']) {
    await page.selectOption(layer, mode);
    await page.selectOption('[aria-label=机位]', mode === 'air' ? 'sea' : 'plan');
    await frames();
    assert((await canvas.evaluate((c) => c.toDataURL().length)) > 50000);
    if (mode === 'mass' || mode === 'full') {
      await page.click('#walk');
      // Real drag from spawn toward the lower landing, then take the sloping centerline.
      const drag = async (dx) => {
        await page.mouse.move(580, 420);
        await page.mouse.down();
        await page.mouse.move(580 + dx, 420, { steps: 6 });
        await page.mouse.up();
      };
      await drag(135);
      await page.keyboard.down('w');
      try {
        await page.waitForSelector('canvas[data-route=west-ramp]', { timeout: 9000 });
        await drag(36);
        await page.waitForSelector('canvas[data-route=upper]', { timeout: 9000 });
      } finally {
        await page.keyboard.up('w');
      }
      await shot(mode);
    }
  }
  await page.click('header a');
  await page.waitForSelector('#explore:visible');
  assert.equal(new URL(page.url()).searchParams.get('stage'), 'review');
  assert.deepEqual(errors, []);
  console.log(
    'PASS',
    count,
    'files, 10 stages, previous version, pause, layers, V3 climbs in both the massing study and the complete level, return link',
  );
} finally {
  console.log(errors.slice(0, 2));
  await browser.close();
}
