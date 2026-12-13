import fs from 'node:fs';
import assert from 'node:assert/strict';
const out = process.env.CAPTURE_DIR;
if (out) fs.mkdirSync(out, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const base = process.env.DEV_URL || 'http://127.0.0.1:3177';
const page = await browser.newPage({ viewport: { width: 1512, height: 1060 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') {
    console.log('error', m.text());
    errors.push(m.text());
  }
});
page.on('pageerror', (e) => {
  console.log(e.message);
  errors.push(e.message);
});
page.on('requestfailed', (r) => {
  console.log('network fail', r.url().slice(0, 200));
});
page.setDefaultTimeout(85000);
try {
  await page.goto(base + '/model-showroom.html?study=grove&stage=blockout&layer=mass&view=plan&time=7.25');
  const canvas = page.locator('section canvas');
  await canvas.waitFor();
  console.log('loaded', await page.title());
  for (const viewport of [
    { width: 900, height: 660 },
    { width: 1280, height: 700 },
    { width: 1512, height: 1060 },
  ]) {
    await page.setViewportSize(viewport);
    const bounds = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      const frame = rect('section canvas');
      return [
        document.documentElement.scrollWidth <= innerWidth,
        rect('footer').bottom <= innerHeight + 1,
        frame.height > innerHeight * 0.55,
        Math.abs(frame.width - 1.5 * frame.height) < 1,
        frame.top >= rect('header').bottom - 1,
        frame.bottom <= rect('footer').top + 1,
      ];
    });
    assert(bounds.every(Boolean), 'Cropped grove preview ' + JSON.stringify({ viewport, bounds }));
  }
  const capture = async (layer, view, grade = 'low') => {
    await page.evaluate(
      ({ layer, view }) => {
        const [l, v] = document.querySelectorAll('select');
        if (l.value !== layer) {
          l.value = layer;
          l.dispatchEvent(new Event('change'));
        }
        if (v.value !== view) {
          v.value = view;
          v.dispatchEvent(new Event('change'));
        }
      },
      { layer, view },
    );
    await page.waitForFunction(
      ({ layer, view, grade }) => {
        const c = document.querySelector('section canvas');
        return c && c.dataset.view === view && c.dataset.layer === layer && c.dataset.grade === grade;
      },
      { layer, view, grade },
    );
    if (!out) return;
    const encoded = await canvas.evaluate((c) => c.toDataURL('image/jpeg', 0.96).split(',')[1]);
    const dir = grade === 'low' ? out : out + '/' + grade;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dir + '/' + layer + '-' + view + '.jpg', Buffer.from(encoded, 'base64'));
    console.log(grade, layer, view, 'ok');
  };
  for (const item of [
    'full-colony',
    'full-colony2',
    'full-volume',
    'mass-plan',
    'mass-hollow',
    'mass-walk',
    'shell-hollow',
    'shell-grove',
    'air-sky',
    'full-spawn',
    'full-grove',
    'full-fibres',
    'full-stump',
    'full-ruler',
    'full-steps',
    'full-shelf',
    'full-seam',
    'full-fern',
    'air-span',
    'air-breach',
    'air-pump',
    'full-exit',
    'full-edge',
    'full-hollow',
    'full-sky',
    'full-beast',
    'full-keeper',
    'full-walk',
  ])
    await capture(...item.split('-'));
  const back = await page.locator('header a').getAttribute('href');
  assert(back.includes('model=grove') && back.includes('study=workshop'));
  assert.equal(await canvas.getAttribute('data-time'), '7.250');
  await page.locator('#pause').click();
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.time) > 7.3);
  await page.locator('#pause').click();
  await capture('mass', 'walk');
  const position = async () => (await canvas.getAttribute('data-position')).split(',').map(Number);
  const before = await position();
  console.log('start', before);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => parseFloat(document.querySelector('section canvas').dataset.position) > 268,
      null,
      { timeout: 22000 },
    );
    await page.waitForTimeout(2600);
  } finally {
    await page.keyboard.up('w');
  }
  const blocked = await position();
  console.log('blocked', blocked);
  assert(blocked[0] > 268 && blocked[0] < 391);
  await page.mouse.move(615, 450);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(931, 450, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  await page.keyboard.down('w');
  await page.waitForTimeout(670);
  await page.keyboard.up('w');
  const turned = await position();
  console.log('turned', turned);
  assert(turned[1] > blocked[1]);
  await page.locator('#reset').click();
  await page.waitForFunction(() => document.querySelector('section canvas').dataset.position === '148,652');
  const save = await page.evaluate(() => Object.keys(localStorage));
  console.log('storage', save);
  assert.deepEqual(errors, []);
  await page.goto(base + '/model-showroom.html?study=grove&stage=animation&layer=full&view=hollow&time=9.25');
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector('section canvas')?.dataset.time === '9.250');
  const late = await canvas.evaluate((c) => c.toDataURL('image/jpeg', 0.96).split(',')[1]);
  if (out) fs.writeFileSync(out + '/full-hollow-late.jpg', Buffer.from(late, 'base64'));
  for (const grade of ['medium', 'severe']) {
    await page.getByLabel('污染等级').selectOption(grade);
    await page.waitForFunction((g) => document.querySelector('section canvas')?.dataset.grade === g, grade);
    assert.equal(new URL(page.url()).searchParams.get('grade'), grade);
    assert.equal(await canvas.getAttribute('data-time'), '9.250');
    const subjects = await page
      .getByLabel('机位', { exact: true })
      .evaluate((el) =>
        [...el.options]
          .filter((o) => /^(beast|keeper|ENM_|volume|colony)/.test(o.value))
          .map((o) => [o.value, o.text.split(' · ')[0]]),
      );
    assert.equal(new Set(subjects.map(([, name]) => name)).size, grade === 'medium' ? 8 : 10);
    for (const [key] of subjects) await capture('full', key, grade);
    for (const key of ['spawn', 'fibres', 'grove', 'edge', 'exit', 'hollow', 'walk'])
      await capture('full', key, grade);
    await capture('mass', 'plan', grade);
    await capture('shell', 'grove', grade);
    await capture('air', 'sky', grade);
    await capture('full', 'hollow', grade);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(save, []);
  console.log('PASS');
} finally {
  await browser.close();
}
