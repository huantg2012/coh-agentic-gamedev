/** Open the portable report as a file, with no development server or player storage. */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const draft = process.argv.includes('--draft');
const file = draft
  ? pathToFileURL(join(process.env.CAPTURE_DIR, 'draft.html'))
  : new URL('../../docs/qa/artifacts/keeper-field/index.html', import.meta.url);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message, e.stack?.slice(0, 360));
  });
  page.on('request', (req) => {
    if (/^https?:/i.test(req.url())) errors.push('External request: ' + req.url());
  });
  const shot = async (n) => {
    if (process.env.CAPTURE_DIR)
      await page.screenshot({ path: join(process.env.CAPTURE_DIR, 'reader-' + n + '.png') });
  };
  const view = async (name) => {
    await page.waitForSelector('#root[data-page="' + name + '"] h2', { timeout: 12000 });
    const [w, doc, content] = await page.evaluate(() => [
      innerWidth,
      document.documentElement.scrollWidth,
      document.querySelector('main').innerText,
    ]);
    assert(doc <= w + 1, '水平溢出 ' + name + ': ' + doc + ' > ' + w);
    assert(!/\b(undefined|NaN|Infinity)\b|\[object Object\]/.test(content), '页面有缺省字段 ' + name);
    console.log(name, w, doc, content.slice(0, 17));
  };
  const go = async (name) => {
    await page.locator('nav a[data-page="' + name + '"]').click();
    await view(name);
  };
  await page.goto(file.href);
  await view('groups');
  assert.equal(await page.locator('table').first().locator('tbody tr').count(), 9);
  await shot('groups');
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  const receipt = await download;
  assert(receipt.suggestedFilename().endsWith('.csv'));
  const stream = await receipt.createReadStream();
  let body = '';
  stream.setEncoding('utf8');
  for await (const chunk of stream) body += chunk;
  const count = body.split('\n').length - 1;
  console.log('CSV', count);
  const bytes = readFileSync(file, 'utf8').match(
    /<script id="records" type="application\/octet-stream">([\w+/=]+)<\/script>/,
  )[1];
  const data = JSON.parse(gunzipSync(Buffer.from(bytes, 'base64')));
  assert.equal(count, data.records.length);
  const csv = body
    .trimStart()
    .split('\r\n')
    .map((line) => line.match(/"(?:[^"]|"")*"/g));
  assert(
    csv.every((fields) => fields.length === csv[0].length),
    '导出的列数不同',
  );
  assert(csv[0].includes('"只中核心"') && csv[0].includes('"地面失血"'));
  await page.locator('#help').click();
  await page.keyboard.press('Escape');
  await page.locator('table').first().locator('tbody tr').nth(7).getByRole('link').click();
  await page.waitForSelector('table tbody tr:nth-child(8).active');
  await go('trips');
  await page.locator('#scrub').waitFor();
  await shot('trips');
  await page.locator('#outcome').selectOption('loss');
  if (!draft) assert((await page.locator('#list button').count()) > 0);
  await page.locator('#clear').click();
  await page.locator('#list button').first().click();
  await page.locator('#timeline button').first().click();
  await page.locator('#scrub').focus();
  await page.keyboard.press('End');
  await page.locator('#raw').evaluate((e) => JSON.parse(e.textContent).hash);
  await go('arms');
  await shot('arms');
  if (!draft) assert.equal(await page.locator('.frame').count(), 2);
  if (!draft) {
    for (const id of ['flail', 'long_spear', 'whaling_harpoon', 'sabre', 'sickle', 'crowbar']) {
      await page.locator('#arm').selectOption(id);
      await page.waitForFunction((t) => location.hash.includes('id=' + t), id);
      assert.equal(await page.locator('.frame').count(), 2);
    }
    await page.locator('#world').selectOption('ruptured-film');
    await page.waitForFunction(() => location.hash.includes('world=ruptured-film'));
    assert.equal(await page.locator('.frame').count(), 2);
  }
  if (!draft || (await page.locator('.frame').count())) {
    await page.getByRole('link', { name: /观察/ }).first().click();
    await view('trips');
  }
  await go('sets');
  for (const type of ['tools', 'build', 'recap', 'outfit']) {
    await page.locator('#type').selectOption(type);
    await page.waitForFunction((t) => location.hash.includes('type=' + t), type);
    await view('sets');
    if (!draft)
      assert.equal(
        await page.locator('table').first().locator('tbody tr').count(),
        { tools: 3, build: 4, recap: 1, outfit: 5 }[type],
      );
    if (type === 'build') {
      await page.locator('#build').selectOption('risk');
      await page.waitForFunction(() => location.hash.includes('build=risk'));
      await view('sets');
      if (!draft) assert.equal(await page.locator('table').last().locator('tbody tr').count(), 1);
    }
  }
  await go('shots');
  if (!draft) {
    await page.locator('.gallery button').first().click();
    await page.waitForFunction(() => document.querySelector('#photo img').naturalWidth > 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.gallery').count(), 2);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  for (const name of ['groups', 'arms', 'sets', 'trips', 'shots']) {
    await go(name);
    await shot('phone-' + name);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
