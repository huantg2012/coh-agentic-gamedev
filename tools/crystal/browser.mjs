import assert from 'node:assert/strict';

// Use an isolated profile. Playwright and Chrome may be supplied outside this repo.
export async function withRift(grade, run, { walkToGate = false, beforeDeparture } = {}) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(
      new URL('/?rift=crystal-fibre&seed=156', process.env.DEV_URL ?? 'http://127.0.0.1:3177').href,
    );
    await page.locator('.joint-action:enabled').first().waitFor();
    await page.keyboard.press('Enter', { delay: 85 });
    // The scene exists while the entrance animation still owns the controls.
    await page.waitForFunction(() => {
      const chamber = window.__game?.scene.getScene('PurificationScene');
      return chamber?.scene.isActive() && !chamber.menuEntry && document.body.innerText.includes('坐下');
    });
    await beforeDeparture?.(page);
    if (walkToGate) {
      await page.keyboard.down('a');
      try {
        await page.waitForFunction(() => document.body.innerText.includes('踏入裂隙'), null, { timeout: 7000 });
      } finally {
        await page.keyboard.up('a');
      }
      await page.keyboard.press('e', { delay: 85 });
    } else {
      await page.evaluate(() => window.__game.scene.getScene('PurificationScene').enterRift());
    }
    await page.locator(`[data-departure-grade="${grade}"]`).first().click();
    await page.getByRole('button', { name: '整理行装' }).click();
    await page.getByRole('button', { name: /踏入裂隙/ }).click();
    await page.waitForFunction(
      () => {
        const s = window.__game.scene.getScene('RiftScene');
        return (
          s?.devRuntime && s.scene.isActive() && !s.stagedEntry?.isActive() && !s.nativeEntryFence?.isActive()
        );
      },
      null,
      { timeout: 90000 },
    );
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
