// New browser profile for each world. Keep the real Worker, renderer and save transaction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withRift } from '../crystal/browser.mjs';

if (process.env.GAME_URL) process.env.DEV_URL = process.env.GAME_URL;
const out = path.resolve(process.env.QA_OUTPUT_DIR ?? 'tmp/rift-loading');
fs.mkdirSync(out, { recursive: true });
for (const world of ['ruptured-film', 'cinder-ridge', 'crystal-fibre']) {
  await withRift(
    'medium',
    async (page) => {
      await page.locator('.rift-loading').waitFor({ state: 'detached' });
      const steps = await page.evaluate(() => window.loadingSteps);
      assert(steps.length >= 4 && steps.at(-1) === 100);
      assert.deepEqual(
        steps,
        [...steps].sort((a, b) => a - b),
      );
      assert.equal(await page.locator('.pause-menu-panel').count(), 0);
      await page.screenshot({ path: path.join(out, world + '-entered.jpg') });
      console.log('PASS', world, steps);
    },
    {
      world,
      beforeDeparture: async (page) => {
        await page.setViewportSize({ width: 1440, height: 810 });
      },
      duringDeparture: async (page) => {
        const cover = page.locator('.rift-loading');
        await cover.waitFor();
        assert.equal(await cover.getAttribute('data-world'), world);
        assert.deepEqual(await cover.boundingBox(), { x: 0, y: 0, width: 1440, height: 810 });
        assert.equal(await cover.locator('button').count(), 0);
        await cover.evaluate((root) => {
          const bar = root.querySelector('[role=progressbar]');
          const values = (window.loadingSteps = []);
          const record = () => values.push(Number(bar.getAttribute('aria-valuenow')));
          record();
          new MutationObserver(record).observe(bar, { attributeFilter: ['aria-valuenow'] });
          window.dispatchEvent(new Event('blur'));
        });
        for (const key of ['Escape', 'Enter', 'Space']) await page.keyboard.press(key);
        await page.mouse.click(740, 422);
        await page.waitForFunction(
          () =>
            document.querySelector('.rift-loading [role=progressbar]')?.getAttribute('aria-valuenow') >= 30,
        );
        await page.waitForFunction(() => {
          const bar = document.querySelector('.crossing-track');
          return (
            bar &&
            Math.abs(
              (bar.firstElementChild.offsetWidth / bar.offsetWidth) * 100 -
                Number(bar.getAttribute('aria-valuenow')),
            ) < 0.5
          );
        });
        await page.screenshot({ path: path.join(out, world + '.jpg'), quality: 94 });
      },
    },
  );
}
