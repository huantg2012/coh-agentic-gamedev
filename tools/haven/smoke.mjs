import assert from 'node:assert/strict';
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
const scene = () =>
  page.evaluate(() => {
    const s = window.__game.scene.getScene('PurificationScene'),
      h = s.chamber;
    return {
      ...s.probeJourneyState(),
      yaw: h.yaw,
      pitch: h.pitch,
      target: h.target,
      visible: h.actor.root.visible,
    };
  });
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
  await shot('arrival');
  await press('e');
  await wait(890);
  await shot('hearth');
  assert((await scene()).resting);
  await press('e');
  await wait(920);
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
  assert((await scene()).yaw < face.yaw - 0.2);
  await page.keyboard.down('w');
  await wait(407);
  await page.keyboard.up('w');
  const after = await scene();
  assert(after.worldPlayer.x < initial.worldPlayer.x);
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
  // Climb from spawn with real mouse and keyboard events, no relocation.
  const facePoint = async (x, z) => {
    const { worldPlayer: p, yaw } = await scene();
    const delta = Math.atan2(p.x - x, p.z - z) - yaw;
    const dx = -Math.round(Math.atan2(Math.sin(delta), Math.cos(delta)) / 0.005);
    await page.mouse.move(576, 384);
    await page.mouse.down();
    await page.mouse.move(576 + dx, 384, { steps: 8 });
    await page.mouse.up();
    await wait(240);
  };
  const forwardUntil = async (z) => {
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(
        (limit) => window.__game.scene.getScene('PurificationScene').locomotion.getWorldPosition().z < limit,
        z,
        { timeout: 8500 },
      );
    } finally {
      await page.keyboard.up('w');
    }
  };
  await facePoint(1.83, -0.102);
  await forwardUntil(-0.03);
  await facePoint(3.71, -4.49);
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
  // Only the station matrix uses fixtures. The actual locomotion, E handler,
  // scene, equipment, camera and panels all run from the normal game entry.
  for (const key of ['core', 'purifier', 'offering', 'growth', 'storage', 'rift']) {
    await page.evaluate(async (key) => {
      const {
        CHAMBER_DEVICE_WORLD_ANCHORS: anchors,
        CHAMBER_DEVICE_FLOORS: floors,
        LAST_LIGHT_STATIONS: stations,
      } = await import('/src/systems/last-light-layout.ts');
      const { createLastLightMovementState } = await import('/src/systems/last-light-locomotion.ts');
      const s = window.__game.scene.getScene('PurificationScene');
      const a = anchors[key],
        b = stations.find((x) => x.key === key).position;
      const yaw = Math.atan2(a.x - b[0], a.z - b[2]);
      Object.assign(s.locomotion.state, createLastLightMovementState(a, floors[key]));
      Object.assign(s.chamber, { yaw, pitch: -0.16, heading: yaw + Math.PI });
    }, key);
    await wait(775);
    assert.equal((await scene()).nearTarget, key === 'offering' ? 'defense' : key);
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
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  console.log(errors);
  await browser.close();
}
