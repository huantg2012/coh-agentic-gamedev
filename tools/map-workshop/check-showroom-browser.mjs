/** Inspect the same constructions both on the turntable and inside a generated level.
 * The showroom never needs a save. The browser and Vite cache belong to this run.
 */
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const parts = ['crossing','shelter','supply','looseCover','outcrop','cradle','apron'];
const tmp = await mkdtemp(resolve('node_modules/.rift-sites-'));
const worlds = [
  ['crystal-fibre', 'grove', 'low'],
  ['cinder-ridge', 'kilns', 'medium'],
  ['ruptured-film', 'soundings', 'severe'],
];
const errors = [];
let browser, server;
async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 744 } });
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('INVALID_OPERATION')) errors.push(m.text());
  });
  await page.goto(new URL('model-showroom.html?' + query, server.resolvedUrls.local[0]).href);
  return page;
}

async function shot(page, name) {
  if (process.env.SITE_SHOTS)
    await page.screenshot({
      path: join(process.env.SITE_SHOTS, name + '.jpg'),
      type: 'jpeg',
      quality: 91,
    });
}

async function catalog() {
  const page = await open('model=rift-sites/cinder-ridge/crossing');
  const card = (id) => page.locator('[data-model="' + id + '"]');
  await card('rift-sites/cinder-ridge/crossing').and(page.locator('[aria-pressed=true]')).waitFor();
  assert.equal(await page.textContent('#title'), '运炭高架');
  await page.locator('input[type=search]').fill('裂隙设施');
  assert.equal(await page.locator('[data-model]:visible').count(), worlds.length * parts.length);
  for (const [world] of worlds) {
    for (const key of parts) {
      const id = 'rift-sites/' + world + '/' + key;
      const button = card(id);
      await button.click();
      assert.equal(await page.textContent('#identifier'), id);
      assert.equal(await page.textContent('#path'), 'src/systems/crystal/rift-structures.ts');
      assert((await page.locator('#parts button').count()) >= 2);
      await page.waitForSelector('[data-model="' + id + '"][data-ready="1"]');
      assert.equal(await page.textContent('#status'), '');
      await shot(page, world + '-' + key);
    }
  }
  await page.close();
  console.log('三地二十一件建筑和地物均可检索、渲染和分件查看。');
}

async function workshop() {
  const page = await open('study=workshop&model=rift-sites/crystal-fibre/crossing&stage=review');
  const subject = page.locator('#subject');
  await subject.waitFor();
  const steps = ['concept', 'views', 'body', 'surface', 'review'];
  for (const [world] of worlds) {
    for (const key of parts) {
      const id = 'rift-sites/' + world + '/' + key;
      await subject.selectOption(id);
      assert.equal(new URL(page.url()).searchParams.get('model'), id);
      assert.equal(await page.textContent('#progress'), '5 / 5 已留档');
      for (const stage of steps) {
        await page.locator('[data-stage="' + stage + '"]').click();
        await page.waitForFunction(() => {
          const image = document.getElementById('art');
          return image.complete && image.naturalWidth > 0 && !document.getElementById('picture').hidden;
        });
        const src = await page.getAttribute('#art', 'src');
        assert(src.includes('rift-sites-') && src.includes('-' + key + '-' + stage + '-'));
        assert.equal(await page.locator('#missing').isVisible(), false);
        if (stage === 'views') {
          assert.match(src, /\/views\.png$/);
          await page.locator('#assets button').filter({ hasText: '尺寸详图' }).click();
          await page.waitForFunction(() => {
            const img = document.getElementById('art');
            return img.src.endsWith('/dimensions.png') && img.complete && img.naturalWidth > 0;
          });
        }
        if (stage === 'review') {
          assert.match(src, /\/field\.jpg$/);
          assert(await page.isVisible('#review'), '本机建模工坊应能填写评审意见');
          assert.equal(await page.locator('#assets button').filter({ hasText: '3D' }).count(), 1);
        }
        if (stage === 'body') {
          await page.locator('#assets button').filter({ hasText: '3D' }).first().click();
          await page.waitForSelector('#reset:enabled');
          assert.match(await page.getAttribute('#file3d', 'href'), /body\.glb/);
        }
      }
      await shot(page, world + '-' + key + '-archive');
      if (key === 'shelter') {
        await page.locator('#assets button').filter({ hasText: '3D' }).click();
        await page.waitForSelector('#reset:enabled');
        assert.match(await page.getAttribute('#file3d', 'href'), /finished\.glb/);
        assert.equal(await page.textContent('#notice'), '');
      }
      await page.click('#live');
      await page.waitForSelector('#reset:enabled');
      assert.equal(await page.textContent('#notice'), '');
      await page.click('#archive');
    }
  }
  await page.selectOption('#subject', 'rift-sites/crystal-fibre/shelter');
  await page.click('[data-stage=views]');
  const drawing = await page.inputValue('#revision');
  await page.click('#open-craft');
  assert.equal(new URL(page.url()).searchParams.get('craft'), 'views');
  assert.match(await page.getAttribute('#craft article a', 'href'), /-views-v05/);
  for (const topic of steps) {
    await page.click('#craft nav button[value="' + topic + '"]');
    const images = page.locator('#craft img');
    assert.equal(await images.count(), 3);
    await images.evaluateAll((nodes) => Promise.all(nodes.map((img) => img.decode())));
  }
  await page.keyboard.press('ArrowRight');
  assert.match(await page.textContent('#craft-brief'), /独立绘制/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#craft', { state: 'hidden' });
  assert.equal(await page.inputValue('#revision'), drawing);
  assert.equal(await page.textContent('#heading'), '三视图');
  await page.close();
  console.log('三地设施的五阶段记录、可旋转素模、当前模型与建模精研均可打开。');
}

async function tour(study, grade) {
  const page = await open(new URLSearchParams({ study, grade, view: 'bridge', layer: 'full', time: '4' }));
  const canvas = page.locator('section canvas').first();
  const frame = (view, layer) =>
    page
      .locator(
        'section canvas[data-view="' + view + '"][data-grade="' + grade + '"][data-layer="' + layer + '"]',
      )
      .first()
      .waitFor();
  await frame('bridge', 'full');
  const deck = Number(await canvas.getAttribute('data-elevation'));
  for (const view of ['bridge', 'underpass', 'shelter']) {
    await page.selectOption('select[aria-label="机位"]', view);
    await frame(view, 'full');
    assert.equal(await canvas.getAttribute('data-floor-layer'), view === 'bridge' ? '1' : '0');
    const h = Number(await canvas.getAttribute('data-elevation'));
    assert(Number.isFinite(h));
    if (view === 'underpass') assert(Math.abs(deck - h - 46) < 0.01, [study, deck, h].join('/'));
    await shot(page, study + '-' + view);
  }
  await page.selectOption('select[aria-label="分层"]', 'air');
  await frame('sky', 'air');
  assert(await page.isDisabled('#walk'));
  await page.selectOption('select[aria-label="分层"]', 'mass');
  await page.selectOption('select[aria-label="机位"]', 'plan');
  await frame('plan', 'mass');
  await shot(page, study + '-plan');
  await page.click('#walk');
  await frame('walk', 'mass');
  const spawn = await canvas.getAttribute('data-position');
  const elevation = await canvas.getAttribute('data-elevation');
  assert(spawn && elevation && Number.isFinite(Number(elevation)));
  assert.equal(await canvas.getAttribute('data-floor-layer'), '0');
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(
      (initial) => document.querySelector('section canvas[data-position]')?.dataset.position !== initial,
      spawn,
    );
  } finally {
    await page.keyboard.up('KeyW');
  }
  await page.click('#reset');
  await page.waitForFunction(
    (initial) => document.querySelector('section canvas[data-position]')?.dataset.position === initial,
    spawn,
  );
  await page.selectOption('select[aria-label="分层"]', 'full');
  await frame('walk', 'full');
  await shot(page, study + '-walk');
  await page.close();
  console.log(
    study,
    grade,
    '桥面、桥下、室内、行走灰模、移动与复位通过。出生坐标',
    spawn,
    '地面高度',
    elevation,
  );
}

try {
  server = await createServer({
    cacheDir: join(tmp, 'vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
    optimizeDeps: { entries: ['model-showroom.html'] },
  });
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  if (!process.argv.includes('--tours')) {
    await catalog();
    await workshop();
  }
  if (!process.argv.includes('--catalog')) for (const [, study, grade] of worlds) await tour(study, grade);
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(errors.slice(0, 5));
  throw error;
} finally {
  await browser?.close();
  await server?.close();
  await rm(tmp, { recursive: true, force: true });
}
