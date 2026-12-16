// Render the installed, navigable workshop tour. Uses neither a save nor
// replacement camera matrices. Gameplay captures belong to grade-walk.mjs.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
export async function survey(study, title, sequence) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const [out, ...which] = process.argv.slice(2);
  assert(out, '请指定临时目录');
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
  });
  const base = process.env.DEV_URL || 'http://127.0.0.1:3177';
  try {
    const page = await browser.newPage({ viewport: { width: 1512, height: 1060 } });
    page.setDefaultTimeout(85000);
    const errors = [];
    function fail(message) {
      errors.push(message);
      console.error(message.slice(0, 1200));
    }
    page.on('pageerror', (e) => fail(e.stack ?? e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') fail(m.text());
    });
    for (const grade of which.length ? which : ['low', 'medium', 'severe']) {
      assert(['low', 'medium', 'severe'].includes(grade));
      const dir = join(out, grade);
      await mkdir(dir, { recursive: true });
      const tour = async (time) => {
        await page.goto(
          base + '/model-showroom.html?study=' + study + '&grade=' + grade + '&view=spawn&time=' + time,
        );
        await page.locator('section canvas[data-grade="' + grade + '"]').waitFor();
        assert((await page.title()).includes(title));
      };
      await tour(7.25);
      const options = await page
        .locator('select[aria-label="机位"] option')
        .evaluateAll((opts) => opts.map((v) => [v.value, v.textContent]));
      assert(options.some(([id]) => id === 'walk'));
      console.log(grade, options.map(([id]) => id).join(' '));
      await writeFile(join(dir, 'views.json'), JSON.stringify(Object.fromEntries(options), null, 2));
      const capture = async (layer, view, suffix = '') => {
        await page.evaluate(
          ({ layer, view }) => {
            const [l, v] = document.querySelectorAll('select');
            for (const [s, value] of [
              [l, layer],
              [v, view],
            ]) {
              if (s.value === value) continue;
              s.value = value;
              if (s.value !== value) throw Error('未知机位 ' + value);
              s.dispatchEvent(new Event('change'));
            }
          },
          { layer, view },
        );
        const canvas = page.locator('section canvas[data-layer="' + layer + '"][data-view="' + view + '"]');
        const raw = await canvas.evaluate((c) => {
          if (c.getContext('webgl2')?.isContextLost()) throw Error('WebGL context lost');
          return c.toDataURL('image/webp', 0.96).split(',')[1];
        });
        const img = Buffer.from(raw, 'base64');
        assert(img.length > 2500, 'empty frame ' + view);
        await writeFile(join(dir, layer + '-' + view + suffix + '.webp'), img);
        assert.deepEqual(errors, []);
      };
      for (const [id] of options) {
        if (!process.env.VIEWS || new RegExp(process.env.VIEWS).test(id)) await capture('full', id);
      }
      for (const [layer, view] of [
        ['mass', 'plan'],
        ['mass', 'walk'],
        ['shell', 'hollow'],
        ['shell', 'grove'],
        ['air', 'sky'],
        ['air', 'edge'],
      ]) {
        await capture(layer, view);
      }
      if (grade === 'low') {
        const walk = page.locator('section canvas[data-view="walk"]');
        await capture('full', 'walk');
        const from = await walk.getAttribute('data-position');
        await page.keyboard.down('w');
        try {
          await page.waitForFunction((p) => document.querySelector('canvas').dataset.position !== p, from, {
            timeout: 8000,
          });
        } finally {
          await page.keyboard.up('w');
        }
        await capture('full', 'hollow');
        for (const time of [8.55, 10.4]) {
          await tour(time);
          for (const view of sequence)
            if (options.some(([v]) => v === view)) await capture('full', view, '-' + time);
        }
      }
      console.log(grade, 'PASS');
    }
  } finally {
    await browser.close();
  }
}
