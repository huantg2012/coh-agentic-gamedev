// Real menu and settings in an isolated profile. No player save or preference is touched.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
const out = process.env.DISPLAY_SHOTS;
if (out) await mkdir(out, { recursive: true });
const errors = [];
page.on('pageerror', (e) => {
  console.error(e);
  errors.push(e.message);
});
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text());
    console.error(m.text().slice(0, 1500));
  }
});
const shot = async (name) => {
  if (out) await page.screenshot({ path: out + '/' + name + '.png' });
};
const key = (key) => page.keyboard.press(key, { delay: 85 });
const btn = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const wait = (ms) => page.waitForTimeout(ms);
const title = () => page.locator('.joint-action:enabled').first().waitFor({ timeout: 60000 });
const haven = 'canvas[data-world="haven"]',
  crystal = '[data-crystal] canvas';
async function size(selector, height) {
  await page.waitForFunction(
    ({ selector, height }) => {
      const c = document.querySelector(selector);
      return c && c.height === height && c.width === height * 1.5;
    },
    { selector, height },
    { timeout: 10000 },
  );
  const result = await page.locator(selector).evaluate((c) => {
    const a = c.getBoundingClientRect(),
      b = document.querySelector('#game-container canvas').getBoundingClientRect();
    return {
      width: c.width,
      height: c.height,
      aligned: ['left', 'top', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) < 2),
      lost: c.getContext('webgl2').isContextLost(),
    };
  });
  console.log(selector, result);
  assert(result.aligned && !result.lost);
  assert.deepEqual(errors, []);
}
async function pauseSettings() {
  await key('Escape');
  await btn('画面设置').click();
  await page.locator('.pause-menu-panel[data-mode=settings]').waitFor();
}
async function resume() {
  await wait(250);
  await key('Escape');
  await page.locator('.pause-menu-panel[data-mode=root]').waitFor();
  await key('Escape');
  await page.locator('.pause-menu-panel').waitFor({ state: 'detached' });
  await wait(480);
}
try {
  await page.goto(process.env.DEV_URL ?? 'http://127.0.0.1:3177/');
  await title();
  await wait(670);
  await shot('title');
  await key('ArrowDown');
  await key('Enter');
  await page.locator('[data-menu-mode=settings]').waitFor();
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /720p/);
  await shot('display');
  await key('ArrowDown');
  await key('Enter');
  assert.match(await page.locator('.joint-warning').innerText(), /480p/);
  await page.reload();
  await title();
  await btn('画面设置').click();
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /480p/);
  await btn(/^720p/).click();
  await key('Escape');
  await btn('新游戏').click();
  await page.getByText('坐下', { exact: false }).first().waitFor({ timeout: 60000 });
  await wait(2050);
  await shot('haven');
  await size(haven, 720);
  await page.setViewportSize({ width: 1280, height: 720 });
  await wait(450);
  await size(haven, 720);
  await page.setViewportSize({ width: 1152, height: 768 });
  await wait(450);
  await pauseSettings();
  await shot('pause');
  for (const h of [240, 360, 480]) {
    await btn(new RegExp('^' + h + 'p')).click();
    await size(haven, h);
  }
  await resume();
  await shot('haven-480');
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(() => document.body.innerText.includes('踏入裂隙'), null, { timeout: 8500 });
  } finally {
    await page.keyboard.up('a');
  }
  await key('e');
  await page.locator('[data-departure-grade="low"]').first().click();
  await btn('整理行装').click();
  await btn(/踏入裂隙/).click();
  await page.locator(crystal).waitFor({ timeout: 90000 });
  await page.waitForFunction(() => document.body.innerText.includes('晶化林床'), null, { timeout: 90000 });
  await wait(1900);
  await shot('rift-480');
  await size(crystal, 480);
  assert.equal(await page.locator(haven).count(), 0);
  await pauseSettings();
  for (const h of [360, 240, 720]) {
    await btn(new RegExp('^' + h + 'p')).click();
    await size(crystal, h);
  }
  await shot('rift-pause');
  await resume();
  await shot('rift');
  await page.reload();
  await title();
  await wait(660);
  await shot('continue');
  await btn('画面设置').click();
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /720p/);
  await btn('返回').click();
  await btn('继续游戏').click();
  await page.locator(crystal).waitFor({ timeout: 90000 });
  await wait(1900);
  await size(crystal, 720);
  await page.addInitScript(() => {
    const key = 'coh-display-height';
    localStorage.setItem(key, 'invalid');
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Preference cannot be saved', 'QuotaExceededError');
      original.call(this, name, value);
    };
  });
  await page.reload();
  await title();
  await btn('画面设置').click();
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /720p/);
  await btn(/^360p/).click();
  assert.match(await page.locator('.joint-warning').innerText(), /360p.*仅本次/);
  assert.deepEqual(errors, []);
  console.log('PASS title, persistence, both scenes and pause settings, resume from save');
} finally {
  await shot('last');
  await browser.close();
}
