// Reproduce a short, decelerating orbit with the scene clock paused.
// Mouse input still drives OrbitControls. Sample the same frames in both views.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const root = process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/';
const errors = [];
// Preserve every earlier rectangle and ceiling. The rebuilt figure faces
// the other way, so also follow its actual shoulder, arms and diving mask.
// Each row gives the name, x, y, width, height and fraction above threshold.
const wideRegions = [
  ['harness', 537, 141, 94, 74, 0.04],
  ['crystal', 840, 80, 315, 275, 0.05],
  ['ground', 830, 525, 360, 155, 0.08],
  ['shoulder', 590, 165, 94, 74, 0.04],
  ['tank crystal', 656, 45, 120, 104, 0.05],
];
const closeRegions = [
  ['crown', 515, 85, 116, 104, 0.04],
  ['tank straps', 630, 49, 101, 108, 0.034],
  ['hem', 484, 365, 44, 103, 0.055],
  ['upper arm', 652, 164, 78, 78, 0.055],
  ['shoulder', 589, 140, 116, 104, 0.04],
  ['mask', 441, 105, 101, 108, 0.034],
  ['forearm', 725, 303, 44, 103, 0.055],
  ['fibres', 501, 203, 78, 78, 0.055],
  ['lens and rim', 435, 163, 78, 78, 0.055],
  ['comb', 445, 205, 78, 78, 0.055],
];
try {
  for (const view of ['original', 'pixel']) {
    for (const close of [false, true]) {
      const regions = close ? closeRegions : wideRegions;
      const boxes = regions.map((r) => r.slice(1, 5));
      const page = await browser.newPage({ viewport: { width: 1280, height: 842 } });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      const clock = new Date('2026-12-12T12:00:00.000Z');
      await page.clock.install({ time: clock });
      await page.clock.pauseAt(new Date(+clock + 1000));
      await page.goto(
        new URL('model-showroom.html?study=pixel&model=Bearer&lines=720&view=' + view, root).href,
      );
      await page.waitForSelector('#shots button[aria-pressed=true]', { state: 'attached' });
      await page.evaluate(() => document.getElementById('pause').click());
      await page.clock.runFor(32);
      if (close) {
        await page.evaluate(() =>
          document
            .querySelector('#frame canvas')
            .dispatchEvent(new WheelEvent('wheel', { deltaY: -390, clientX: 640, clientY: 400 })),
        );
        await page.clock.runFor(32);
      }
      await page.mouse.move(640, 400);
      await page.mouse.down();
      await page.mouse.move(649, 396);
      await page.mouse.up();
      for (let i = 0; i < 18; i++) {
        await page.clock.runFor(16);
        await page.evaluate((areas) => {
          const canvas = document.querySelector('#frame canvas');
          if (canvas.width !== 1280 || canvas.height !== 720) throw new Error('Expected 1280 × 720 study');
          const gl = canvas.getContext('webgl2');
          window.metrics ??= areas.map(() => ({ n: 0, energy: 0, spikes: 0, total: 0, travel: 0 }));
          areas.forEach(([x, y, w, h], index) => {
            const bytes = new Uint8Array(w * h * 4);
            gl.readPixels(x, canvas.height - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            const m = window.metrics[index],
              a = new Float32Array(w * h);
            for (let k = 0; k < a.length; k++) {
              const v = 0.21 * bytes[k * 4] + 0.72 * bytes[k * 4 + 1] + 0.07 * bytes[k * 4 + 2];
              a[k] = v;
              m.total += v;
              if (!m.prev2) continue;
              // Second differences flag abrupt brightness changes, including moving edges.
              const delta = v - 2 * m.prev[k] + m.prev2[k];
              m.energy += delta * delta;
              if (Math.abs(delta) > 48) m.spikes++;
              m.travel += Math.abs(v - m.first[k]);
              m.n++;
            }
            m.first ??= a;
            m.prev2 = m.prev;
            m.prev = a;
          });
        }, boxes);
      }
      const metrics = await page.evaluate(() =>
        window.metrics.map((m) => ({
          rms: Math.sqrt(m.energy / m.n),
          spikes: m.spikes / m.n,
          mean: ((m.total / m.n) * 16) / 18,
          travel: m.travel / m.n,
        })),
      );
      assert.deepEqual(errors, []);
      assert.equal(metrics.length, regions.length);
      for (const [i, m] of metrics.entries()) {
        const label = [view, close ? 'close' : 'wide', regions[i][0]].join(' ');
        console.log(label, JSON.stringify(m));
        assert(m.travel > 3 && m.mean > 10, label + ' missing motion or blank image');
        assert(m.spikes < regions[i][5], label + ' brightness spikes increased');
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
}
