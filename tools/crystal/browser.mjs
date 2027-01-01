import assert from 'node:assert/strict';

// Use an isolated profile. Playwright and Chrome may be supplied outside this repo.
export async function launchRiftBrowser() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  return chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
  });
}

export async function withRift(
  grade,
  run,
  { walkToGate = false, beforeDeparture, inspectGrade, inspectFit, duringDeparture, world = 'crystal-fibre', seed = 156, weatherSeed = seed, natural = false, browser: shared } = {},
) {
  const browser = shared ?? await launchRiftBrowser();
  // Only the OS process may be shared. Each trip owns a clean storage context.
  const context = await browser.newContext({ viewport: { width: 1152, height: 768 } });
  try {
    const page = await context.newPage();
    const errors = [];
    if (process.env.RIFT_TRACE) {
      page.on('pageerror', (e) => console.warn(e.message, e.stack?.slice(0, 600)));
      page.on('console', (m) => {
        if (m.type() === 'warning' || m.type() === 'error') console.warn(m.text().slice(0, 900));
      });
    }
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    if (process.env.RIFT_TRACE) {
      const start = Date.now();
      page.on('worker', (worker) =>
        console.log('worker', Date.now() - start, worker.url().split('/').at(-1)),
      );
      page.on('requestfinished', (r) => {
        if (/\/(cinder|basin)\//.test(r.url()) && r.url().endsWith('.glb'))
          console.log('asset', r.url().split('/').at(-1), Math.round(r.timing().responseEnd));
      });
    }
    // Fixed comparisons hold both draws still. Natural trips and an explicit
    // weatherSeed: null exercise the same weather draw as the player.
    const url = new URL(natural ? '/' : `/?rift=${world}&seed=${seed}`, process.env.DEV_URL ?? 'http://127.0.0.1:3177');
    if (!natural && weatherSeed !== null) url.searchParams.set('weatherSeed', String(weatherSeed));
    await page.goto(
      url.href,
      { timeout: 90000 },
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
        await page.waitForFunction(() => document.body.innerText.includes('踏入裂隙'), null, {
          timeout: 7000,
        });
      } finally {
        await page.keyboard.up('a');
      }
      await page.keyboard.press('e', { delay: 85 });
    } else {
      await page.evaluate(() => window.__game.scene.getScene('PurificationScene').enterRift());
    }
    await page.locator(`[data-departure-grade="${grade}"]`).first().click();
    await inspectGrade?.(page);
    await page.getByRole('button', { name: '整理行装' }).click();
    await inspectFit?.(page);
    await page.getByRole('button', { name: /踏入裂隙/ }).click();
    await duringDeparture?.(page);
    await page.waitForFunction(
      () => {
        const s = window.__game.scene.getScene('RiftScene');
        return (
          s?.devRuntime && s.scene.isActive() && !s.stagedEntry?.isActive() && !s.nativeEntryFence?.isActive()
        );
      },
      null,
      { timeout: !natural && world === 'crystal-fibre' ? 90000 : 180000 },
    );
    if (process.env.RIFT_TRACE)
      console.log(
        'preparation ms',
        await page.evaluate(async () => {
          const { getProceduralPreparationMetrics } = await import('/src/managers/rift-recovery.ts');
          return getProceduralPreparationMetrics();
        }),
      );
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    if (!shared) await browser.close();
  }
}
