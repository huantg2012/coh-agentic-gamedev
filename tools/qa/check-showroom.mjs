import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 688 } });
const issues = [];
page.on('pageerror', (e) => issues.push(e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.text().includes('INVALID_OPERATION')) issues.push(msg.text());
});
try {
  const url = new URL('model-showroom.html', process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/');
  await page.goto(url.href + '?model=' + encodeURIComponent('负晶行者'));
  await page.waitForSelector('[data-model="Bearer"][aria-pressed=true]');
  const ids = await page.locator('[data-model]').evaluateAll((nodes) => nodes.map((n) => n.dataset.model));
  const rows = (await readFile('data/crystal-fauna.csv', 'utf8')).trim().split(/\r?\n/).slice(1);
  for (const row of rows) {
    const id = row.split(',')[0];
    for (const key of [id, 'fauna/' + id + '/low', 'fauna/' + id + '/severe']) assert(ids.includes(key), key);
  }
  for (const key of [
    'keeper',
    'station',
    'forest/absence',
    'hands/lantern',
    'hands/bar',
    'drowned-city',
    'crystal/remnants.glb',
    'crystal/arms.glb',
    'crystal/arms.glb/ArmL',
    'crystal/arms.glb/ArmR',
    'crystal/lantern.glb',
    'crystal/bearer.glb',
    'crystal/choir.glb',
  ])
    assert(ids.includes(key), key);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(await page.locator('#status').textContent(), '');
  await page.locator('input[type=search]').fill('猎犬');
  assert.equal(await page.locator('[data-model]:visible').count(), 3);
  await page.locator('input[type=search]').fill('裂隙 猎犬 重污染');
  assert.equal(await page.locator('[data-model]:visible').count(), 1);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#title').textContent(), '裂颌猎犬 · 重污染');
  await page.locator('input[type=search]').fill('');
  await page.locator('#floor').click();
  await page.locator('#compare').click();
  assert(await page.locator('#split').isVisible());
  await page.locator('#compare').click();
  await page.locator('#parts button').nth(1).click();
  await page.locator('#all').click();
  const download = page.waitForEvent('download');
  await page.locator('#snap').click();
  assert.match((await download).suggestedFilename(), /猎犬 · 重污染-光照\.png$/);
  await page.addStyleTag({
    content: '#stage {width:360px;height:340px} #results {visibility:hidden;height:0}',
  });
  const checks = await page.evaluate(async () => {
    const canvas = document.querySelector('#stage canvas');
    const gl = canvas.getContext('webgl2');
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const missing = [],
      samples = [];
    const cards = [...document.querySelectorAll('[data-model]')];
    let tested = 0;
    for (const mode of document.querySelectorAll('#modes button')) {
      mode.click();
      for (const card of cards) {
        const id = card.dataset.model;
        if (
          !['光照', '纹理', '白模'].includes(mode.textContent) &&
          !['keeper', 'Brume', 'Hound', 'forest/absence', 'station/core', 'Resin', 'forest/crystal'].includes(
            id,
          )
        )
          continue;
        card.click();
        await frame();
        const pixels = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let count = 0;
        for (let k = 3; k < pixels.length; k += 4) if (pixels[k] > 5) count++;
        if (count < 24) missing.push([id, mode.textContent, count]);
        if (id === 'keeper') samples.push(count);
        tested++;
      }
    }
    return { missing, tested, samples };
  });
  console.log(ids.length, 'entries', checks, 'errors', issues.slice(0, 6));
  assert.deepEqual(issues, []);
  assert.deepEqual(checks.missing, []);
  assert(new Set(checks.samples).size > 1);
} finally {
  await browser.close();
}
