import assert from 'node:assert/strict';
import { havenControls } from './controls.mjs';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const dir = process.env.HAVEN_SHOTS ?? '/tmp/pump-house';
await mkdir(dir, { recursive: true });
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('request', (r) => {
  if (/assets\/last-light\//.test(r.url())) errors.push('legacy ' + r.url());
});
const wait = (n) => page.waitForTimeout(n);
const press = (key) => page.keyboard.press(key, { delay: 105 });
const { scene, facePoint, forwardUntil, go, approach } = havenControls(page);
const shot = async (name) => {
  await wait(490);
  await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 95 });
  const s = await scene();
  console.log(name, s.nearTarget, s.target, s.worldPlayer, Math.round(s.fps));
};
const enter = async () => {
  await page.waitForFunction(() => window.__game?.scene.isActive('MainMenuScene'), null, { timeout: 60000 });
  await wait(600);
  await press('Enter');
  await page.waitForFunction(() => window.__game.scene.isActive('PurificationScene'), null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => document.body.innerText.includes('坐下'));
  await wait(1950);
};
try {
  await page.goto(process.env.DEV_URL ?? 'http://127.0.0.1:3177/');
  await enter();
  const initial = await scene();
  assert.equal(initial.nearTarget, 'rest');
  assert(!initial.pendingSave);
  const count = await page.evaluate(() => {
    const h = window.__game.scene.getScene('PurificationScene').chamber;
    let triangles = 0;
    h.actor.root.traverse((o) => {
      if (o.isMesh) triangles += o.geometry.index.count / 3;
    });
    return triangles;
  });
  console.log('keeper triangles', count);
  assert(count > 100000);
  assert.equal(await page.locator('canvas[data-world=haven]').getAttribute('data-keeper'), 'v3');
  await shot('arrival');
  await press('e');
  await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene').locomotion.rest.settled);
  await shot('hearth');
  assert((await scene()).resting);
  await press('e');
  await page.waitForFunction(() => !window.__game.scene.getScene('PurificationScene').locomotion.rest.active);
  assert(!(await scene()).resting);
  await page.mouse.move(865, 400);
  await page.mouse.down();
  await page.mouse.move(310, 368, { steps: 16 });
  await page.mouse.up();
  await shot('mask');
  const face = await scene();
  assert(Math.abs(face.yaw - initial.yaw) > 2);
  await page.keyboard.down('ArrowRight');
  await wait(540);
  await page.keyboard.up('ArrowRight');
  const beforeStep = await scene();
  assert(beforeStep.yaw < face.yaw - 0.2);
  await page.keyboard.down('w');
  await wait(407);
  await page.keyboard.up('w');
  const after = await scene();
  assert(after.worldPlayer.x < beforeStep.worldPlayer.x);
  // Restore the actual persistent record through the title menu.
  const keys = () =>
    page.evaluate(() => Object.keys(localStorage).filter((k) => localStorage[k].length > 600));
  const before = await keys();
  console.log('storage', before);
  assert(before.length);
  await page.reload();
  await enter();
  assert.deepEqual(await keys(), before);
  assert(!(await scene()).pendingSave);
  await facePoint(5.6, -0.15);
  await forwardUntil(0.0);
  await facePoint(8.96, -4.63);
  await forwardUntil(-2.23);
  assert.equal((await scene()).route, 'west-ramp');
  await shot('ramp');
  await forwardUntil(-4.36);
  assert.equal((await scene()).route, 'upper');
  await shot('gallery');
  await page.mouse.wheel(0, 440);
  await page.keyboard.down('ArrowLeft');
  await wait(1380);
  await page.keyboard.up('ArrowLeft');
  await shot('tide');
  // Continue the same trip. Only pointer, wheel and key events can move the actor.
  await page.mouse.wheel(0, -440);
  const visits = [
    ['storage', []],
    [
      'growth',
      [
        [8.96, -4.63],
        [7.63, -5.63],
      ],
    ],
    [
      'core',
      [
        [7.63, -5.63],
        [8.96, -4.63],
        [5.6, -0.15],
        [7.45, 1.3],
      ],
    ],
    [
      'purifier',
      [
        [6.42, 1.35],
        [2.8, 0.85],
      ],
    ],
    ['offering', []],
    ['rift', [[1, 0.4]]],
  ];
  for (const [key, points] of visits) {
    for (const [x, z] of points) await go(x, z);
    await approach(key);
    await shot(key);
    await press('e');
    await wait(720);
    await shot(key + '-panel');
    assert.equal((await scene()).target, key);
    if (['core', 'purifier', 'storage'].includes(key)) {
      assert(await page.locator('.core-integrity').first().isVisible(), key + ' integrity');
      assert(await page.locator('.core-identity').first().isVisible(), key + ' identity');
    }
    if (key === 'rift') {
      const region = await page.evaluate(() => {
        const s = window.__game.scene.getScene('PurificationScene'),
          h = s.chamber;
        return {
          actor: s.getPreparationActorRegion(),
          depth: h.actor.root.position.clone().project(h.camera).z,
        };
      });
      console.log('prep', region);
      assert(region.depth < 1 && region.actor.x >= 0 && region.actor.x + region.actor.width < 362);
    }
    await press('Escape');
    await wait(650);
    if ((await scene()).target) {
      await press('Escape');
      await wait(620);
    }
    assert.equal((await scene()).target, null);
  }
  await go(3.8, 3.8);
  await wait(350);
  assert.equal((await scene()).nearTarget, 'rest');
  assert.equal((await scene()).route, 'main');
  await shot('return');
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  console.log(errors);
  await browser.close();
}
