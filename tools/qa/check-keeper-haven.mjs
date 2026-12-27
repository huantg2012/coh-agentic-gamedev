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
// Pause rendering only. Every input below still comes from the real keyboard.
async function checkInterruptedControls() {
  const key = page.keyboard;
  const state = () => page.evaluate(() => {
    const s = window.__game.scene.getScene('PurificationScene');
    return { yaw: s.chamber.yaw, active: s.scene.isActive(), stage: s.locomotion.rest.stage };
  });
  const consolePanel = page.locator('#debug-console[open]');
  const initial = await state();
  await key.down('ArrowRight');
  await page.waitForFunction(y => window.__game.scene.getScene('PurificationScene').chamber.yaw !== y, initial.yaw);
  await key.press('F2');
  await consolePanel.waitFor();
  await key.up('ArrowRight');
  await key.down('e');
  await key.press('F2');
  await consolePanel.waitFor({ state: 'hidden' });
  const released = await state();
  await key.down('e'); // repeat from a key held in the console
  await page.waitForTimeout(320);
  await key.up('e');
  assert.equal(released.active, true);
  assert.deepEqual(await state(), released, '关闭控制台后不应继续转动镜头或触发长椅');

  await page.evaluate(() => window.__game.loop.sleep());
  const step = () => page.evaluate(() => {
    const g = window.__game;
    g.headlessStep(g.loop.now + 33, 33);
  });
  try {
    await key.press('Tab');
    await step();
    assert(await page.locator('#status-backdrop').isVisible());
    await key.press('e');
    await key.press('Escape');
    await step();
    assert.equal(await page.locator('#status-backdrop').count(), 0);
    assert.equal((await state()).stage, 'free', '报告里的 E 不能回放到场景');
    await key.press('Escape');
    await step();
    assert(await page.locator('.pause-menu-panel').isVisible());
    await key.press('e'); // while paused
    await key.press('Enter'); // resume before Phaser processes another frame
    const resumed = await state();
    await key.down('ArrowRight'); // a new press after resuming, before the next frame
    await step();
    await key.up('ArrowRight');
    const moved = await state();
    assert.notEqual(moved.yaw, resumed.yaw, '恢复后的首次方向键没有转动镜头');
    assert.equal(moved.stage, 'free', '暂停时的交互不能回放到场景');
    assert.equal(await page.locator('.pause-menu-panel').count(), 0);
    assert((await state()).active, '关闭暂停菜单后场景仍停住');
  } finally {
    await page.evaluate(() => window.__game.loop.wake());
  }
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
  // Release before the next frame. A low frame rate used to swallow
  // the interaction and its cancellation despite the visible prompt.
  async function tapBetweenFrames(key) {
    // Release builds do not expose the clock. Still use a short real key
    // press there, reserving the deterministic single-frame case for DEV.
    const stopped = await page.evaluate(() => {
      const loop = window.__game?.loop;
      if (!loop?.running) return false;
      loop.sleep();
      return true;
    });
    try {
      await page.keyboard.press(key);
    } finally {
      if (stopped) await page.evaluate(() => window.__game.loop.wake());
    }
  }
  await tapBetweenFrames('e');
  await page.getByText('取消休息', { exact: false }).first().waitFor();
  await tapBetweenFrames('Escape');
  await rest.waitFor();
  await page.keyboard.press('e', { delay: 150 });
  await page.getByText('起身', { exact: false }).first().waitFor();
  await shot('rest', 1450);
  await tapBetweenFrames('e');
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
  const position = () => page.evaluate(() =>
    window.__game?.scene.getScene('PurificationScene')?.probeJourneyState()?.worldPlayer);
  const before = await position();
  await page.keyboard.down('w');
  try {
    await shot('step', 390);
  } finally {
    await page.keyboard.up('w');
  }
  if (before) {
    const after = await position();
    assert(Math.hypot(after.x - before.x, after.z - before.z) > 0.05, '行走输入未产生位移');
  }
  // Reload through the menu and resume a saved pump-house visit.
  await page.reload();
  await btn('继续游戏').click();
  await page.waitForSelector('canvas[data-world=haven][data-keeper=v3]');
  await shot('resume');
  if (before) {
    await rest.waitFor();
    await checkInterruptedControls();
  }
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
