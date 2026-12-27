// Capture only the real shoulder camera. Playwright creates a fresh profile.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const base = process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/';
const out = process.env.KEEPER_SHOTS;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: !process.env.CHROME_PATH && !process.env.PLAYWRIGHT_MODULE ? 'chrome' : undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
page.setDefaultTimeout(60000);
const errors = [];
let testFallback = false;
let warned = false;
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (m) => {
  if (testFallback && m.type() === 'warning' && m.text().includes('守灯人 V3 未载入')) {
    warned = true;
    return;
  }
  if (m.type() === 'error' || /守灯人 V3 未载入|绑定失败|INVALID_OPERATION/.test(m.text())) {
    console.error(m.text());
    errors.push(m.text());
  }
});
const btn = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
async function shot(name, wait = 1000) {
  await page.waitForTimeout(wait);
  if (out) await page.screenshot({ path: out + '/' + name + '.png' });
  const version = testFallback ? 'fallback' : 'v3';
  const bytes = await page.locator('canvas[data-world=haven][data-keeper=' + version + ']').evaluate((c) => {
    if (c.getContext('webgl2').isContextLost()) throw Error('Lost game context');
    return c.toDataURL().length;
  });
  assert.ok(bytes > 30000, name);
  console.log(name, bytes, (await page.locator('body').innerText()).slice(-64));
}
try {
  if (out) await mkdir(out, { recursive: true });
  await page.goto(new URL('./', base).href);
  await page.locator('.joint-action:enabled').first().waitFor();
  await btn('画面设置').click();
  await btn(/^720p/).click();
  await page.keyboard.press('Escape', { delay: 100 });
  await btn('新游戏').click();
  const rest = page.getByText('坐下', { exact: false }).first();
  await rest.waitFor();
  await page.waitForSelector('canvas[data-world=haven][data-keeper=v3]');
  await shot('haven', 1950);
  await page.keyboard.press('e', { delay: 150 });
  await page.getByText('起身', { exact: false }).first().waitFor();
  await shot('rest', 1450);
  await page.keyboard.press('e', { delay: 150 });
  await rest.waitFor();
  await page.waitForTimeout(700);
  await page.mouse.move(640, 330);
  await page.mouse.wheel(0, 1200);
  await shot('wide', 1300);
  await page.mouse.move(1040, 330);
  await page.mouse.down();
  await page.mouse.move(491, 403, { steps: 20 });
  await page.mouse.up();
  await shot('front', 1200);
  await page.keyboard.down('w');
  try {
    await shot('step', 390);
  } finally {
    await page.keyboard.up('w');
  }
  // Reload through the menu and resume a saved pump-house visit.
  await page.reload();
  await btn('继续游戏').click();
  await page.waitForSelector('canvas[data-world=haven][data-keeper=v3]');
  await shot('resume');
  assert.deepEqual(errors, []);
  testFallback = true;
  await page.route('**/haven/keeper-v3.glb', (route) =>
    route.fulfill({ contentType: 'model/gltf-binary', body: 'malformed asset' }),
  );
  await page.reload();
  await btn('继续游戏').click();
  await page.waitForSelector('canvas[data-world=haven][data-keeper=fallback]');
  await shot('fallback');
  assert.ok(warned);
  assert.deepEqual(errors, []);
  console.log('PASS default keeper, rest, walk, reload, continue and fallback');
} finally {
  await browser.close();
}
