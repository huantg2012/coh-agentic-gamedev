// New browser profile for each world. Keep the real Worker, renderer and save transaction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withRift } from '../crystal/browser.mjs';

if (process.env.GAME_URL) process.env.DEV_URL = process.env.GAME_URL;
const out = path.resolve(process.env.QA_OUTPUT_DIR ?? 'tmp/rift-loading');
fs.mkdirSync(out, { recursive: true });
// Reuse the real cover after the departure, so that a slow browser and a
// quick map exercise the same narrow sizes without racing the transition.
async function checkCoverSizes(page, world) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => document.body.append(window.loadingCover));
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [760, 360],
    [761, 420],
    [820, 460],
    [1024, 1024],
  ]) {
    await page.setViewportSize({ width, height });
    const conflicts = await page.evaluate(() => {
      const nodes = [
        '.crossing-caption div',
        '.crossing-caption h1',
        '.crossing-forecast',
        '.crossing-meter svg',
        '.crossing-track',
        '.crossing-readout span',
        '.crossing-readout b',
      ];
      const conflicts = [];
      for (const [i, name] of nodes.entries()) {
        const a = document.querySelector(name).getBoundingClientRect();
        if (
          !(a.width && a.height) ||
          a.left < 0 ||
          a.top < 0 ||
          a.bottom > innerHeight ||
          a.right > innerWidth
        )
          conflicts.push(name);
        for (const other of nodes.slice(i + 1)) {
          const b = document.querySelector(other).getBoundingClientRect();
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            conflicts.push(name + ' + ' + other);
        }
      }
      return conflicts;
    });
    assert.deepEqual(conflicts, [], world + ' ' + width + '×' + height + ': ' + conflicts.join(', '));
    if (width === 390) await page.screenshot({ path: path.join(out, world + '-portrait.jpg'), quality: 94 });
  }
  await page.evaluate(() => window.loadingCover.remove());
}

for (const world of ['ruptured-film', 'cinder-ridge', 'crystal-fibre']) {
  await withRift(
    'medium',
    async (page) => {
      await page.locator('.rift-loading').waitFor({ state: 'detached' });
      const { steps, messages, forecast, sky } = await page.evaluate(() => ({
        steps: window.loadingSteps,
        messages: window.loadingMessages,
        forecast: window.loadingForecast,
        sky: window.__game.scene.getScene('RiftScene').recovery.identity.generation.weather,
      }));
      assert(messages.includes('辨认守卫的足迹') && messages.includes('辨认桥梁与屋舍'), world);
      if (sky.cycle.mask && sky.sky !== 'clear' && sky.intensity + sky.cycle.swing > 0)
        assert(
          forecast.includes('屋内和桥下除外') &&
            forecast.includes({ rain: '雨声', snow: '风雪', ash: '风声' }[sky.sky]),
        );
      assert(steps.length >= 4 && steps.at(-1) === 100);
      assert.deepEqual(
        steps,
        [...steps].sort((a, b) => a - b),
      );
      assert.equal(await page.locator('.pause-menu-panel').count(), 0);
      await page.screenshot({ path: path.join(out, world + '-entered.jpg') });
      await checkCoverSizes(page, world);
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
          window.loadingCover = root.cloneNode(true);
          window.loadingCover.querySelector('[role=status]').textContent = '寻找可以落脚的地方';
          window.loadingCover.style.setProperty('--passage', '100');
          const bar = root.querySelector('[role=progressbar]');
          const values = (window.loadingSteps = []);
          const messages = (window.loadingMessages = []);
          const advice = root.querySelector('.crossing-forecast');
          window.loadingForecast = advice.textContent;
          const record = () => {
            values.push(Number(bar.getAttribute('aria-valuenow')));
            messages.push(root.querySelector('[role=status]').textContent);
          };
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
        const advice = cover.locator('.crossing-forecast');
        assert((await advice.innerText()).length > 0);
        const bounds = await advice.boundingBox();
        assert(bounds.x + bounds.width < (await cover.locator('.crossing-meter').boundingBox()).x);
        await page.screenshot({ path: path.join(out, world + '.jpg'), quality: 94 });
      },
    },
  );
}
