// Capture from the installed level tour. Advance at a fixed frame rate so a
// slow PNG readback cannot speed up the wind, particles or actor motion.
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
export async function recordReel(study, shows) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const root = process.env.DEV_URL ?? 'http://127.0.0.1:3177',
    dir = process.argv[2];
  assert(dir, '请指定分帧输出目录');
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
  });
  let frameIndex = 0;
  const errors = [];
  const fps = 24;
  try {
    for (const [grade, shots] of shows) {
      const page = await browser.newPage({ viewport: { width: 1500, height: 1078 } });
      page.on('pageerror', (e) => {
        console.warn(e.message);
        errors.push(e.message);
      });
      page.on('console', (e) => {
        if (e.type() === 'error') {
          console.warn(e.text());
          errors.push(e.text());
        }
      });
      await page.goto(
        root + '/model-showroom.html?study=' + study + '&grade=' + grade + '&time=7.25&view=' + shots[0][0],
      );
      await page.waitForSelector('section canvas[data-grade="' + grade + '"]', { timeout: 75000 });
      const centre = await page.evaluate(async () => {
        // Only the disposable tour tab uses this clock. The active camera still
        // receives ordinary orbit input and the scene runs its own update.
        const raf = window.requestAnimationFrame.bind(window);
        let next = [],
          now = 0;
        window.requestAnimationFrame = (f) => next.push(f);
        await new Promise((done) =>
          raf((t) => {
            now = t;
            done();
          }),
        );
        const canvas = document.querySelector('section canvas');
        const box = canvas.getBoundingClientRect();
        const x = box.x + box.width * 0.5,
          y = box.y + box.height * 0.5;
        const gl = canvas.getContext('webgl2');
        const pause = document.querySelector('#pause');
        if (pause.textContent !== '播放动态') throw Error('clock');
        pause.click();
        let pointer = 1;
        canvas.addEventListener('pointerdown', (e) => {
          pointer = e.pointerId;
        });
        window.expose = (ms, dx, dy, expected) => {
          const a = canvas.clientHeight / (Math.PI * 2);
          canvas.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerId: pointer,
              pointerType: 'mouse',
              clientX: x + dx * a,
              clientY: y + dy * a,
              buttons: 1,
              button: 0,
              bubbles: true,
              isPrimary: true,
            }),
          );
          const tasks = next;
          next = [];
          now += ms;
          for (const run of tasks) run(now);
          if (gl.isContextLost() || canvas.dataset.view !== expected) throw Error('frame ' + expected);
          return [Number(canvas.dataset.time), canvas.toDataURL('image/png').split(',')[1]];
        };
        return [x, y];
      });
      let wall = Date.now();
      for (const [view, n, dx, dy] of shots) {
        await page.evaluate((view) => {
          const s = document.querySelector('[aria-label="机位"]');
          s.value = view;
          s.dispatchEvent(new Event('change'));
        }, view);
        await page.mouse.move(...centre);
        await page.mouse.down();
        const preview = [];
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1),
            amount = f * 0.76 + (0.5 - 0.5 * Math.cos(f * Math.PI)) * 0.24 - 0.5;
          const data = await page.evaluate(
            ([ms, sx, sy, id]) => window.expose(ms, sx, sy, id),
            [1000 / fps, dx * amount, dy * amount, view],
          );
          assert.deepEqual(errors, []);
          if (!i || i === n - 1) preview.push(data[0]);
          const file = String(frameIndex++).padStart(4, '0') + '.png';
          await writeFile(dir + '/' + file, Buffer.from(data[1], 'base64'));
        }
        await page.mouse.up();
        assert(Math.abs(preview[1] - preview[0] - (n - 1) / fps) < 0.002);
        console.log(
          grade,
          view,
          frameIndex - n,
          frameIndex - 1,
          preview,
          Math.round((Date.now() - wall) * 0.001) + 's',
        );
        wall = Date.now();
      }
      await page.close();
    }
    console.log('Frames, seconds:', frameIndex, frameIndex / fps);
  } finally {
    await browser.close();
  }
}
