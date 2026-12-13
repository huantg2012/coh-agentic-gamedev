// Run after npm run build. Uses an isolated browser profile and the bundled main menu.
import assert from 'node:assert/strict';
import { preview } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const server = await preview({ preview: { host: '127.0.0.1', port: 4194, open: false } });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const press = (key, delay = 85) => page.keyboard.press(key, { delay });
  const visible = (text, timeout = 12000) =>
    page.waitForFunction((part) => document.body.innerText.includes(part), text, { timeout });
  await page.goto(server.resolvedUrls.local[0]);
  // Network idle can precede decoding the title art and enabling the controls.
  await page.locator('.joint-action:enabled').first().waitFor();
  await press('Enter');
  await visible('坐下', 30000);
  await page.waitForTimeout(1700);
  await page.keyboard.down('a');
  try {
    await visible('踏入裂隙', 5000);
  } finally {
    await page.keyboard.up('a');
  }
  await press('e');
  await page.locator('[data-departure-grade="low"]').first().click();
  await page.getByRole('button', { name: '整理行装' }).click();
  // Default to an unmodified random departure. Seed 3 also covers defeat and return.
  const defeat = process.argv.includes('--defeat');
  if (defeat)
    await page.evaluate(() => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (array) => {
        if (!(array instanceof Uint32Array) || array.length !== 1) return random(array);
        delete crypto.getRandomValues;
        array[0] = 3;
        return array;
      };
    });
  await page.getByRole('button', { name: /踏入裂隙/ }).click();
  await visible('晶化林床', 85000);
  const canvas = page.locator('[data-crystal] canvas');
  await canvas.waitFor({ timeout: 85000 });
  await page.waitForTimeout(1800);
  assert(await canvas.evaluate((c) => !!c.getContext('webgl2') && !c.getContext('webgl2').isContextLost()));
  if (process.env.CRYSTAL_SCREENSHOT) await page.screenshot({ path: process.env.CRYSTAL_SCREENSHOT });
  await page.mouse.click(576, 384);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 4500 });
  await page.mouse.move(596, 393);
  await press('Tab');
  await visible('本趟拾获', 3500);
  await page.waitForFunction(() => !document.pointerLockElement);
  await press('Escape');
  if (defeat) {
    // With no input the nearby rewriter will approach and attack.
    await visible('阵亡', 90000);
    await page.waitForTimeout(1400);
    if (process.env.CRYSTAL_DEFEAT_SCREENSHOT)
      await page.screenshot({ path: process.env.CRYSTAL_DEFEAT_SCREENSHOT });
    await press('r');
    await canvas.waitFor({ state: 'detached' });
    await visible('归来之后');
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS: menu, chamber, crystal WebGL, pointer lock, inventory',
    defeat ? 'seed 3, defeat and return' : 'random seed',
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
