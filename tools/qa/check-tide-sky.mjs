// Use the Vite development app to inspect the orbit camera, real floor route
// and game-rendered clock. The player only moves via E / W; no save injection.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.DEV_URL ?? 'http://127.0.0.1:3177/';
const out = process.env.HAVEN_SHOTS;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  reducedMotion: 'no-preference',
});
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error' || /INVALID_OPERATION|WebGL: CONTEXT_LOST|Shader Error/.test(msg.text()))
    errors.push(msg.text());
});
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const advance = () =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
const shot = async (name) => {
  await page.waitForTimeout(550);
  await advance();
  const view = await page.evaluate(() => {
    const s = window.__game.scene.getScene('PurificationScene'),
      h = s.chamber;
    return {
      route: s.locomotion.getRoute(),
      yaw: h.yaw,
      pitch: h.pitch,
      sit: h.sit,
      time: h.clock.value,
      pos: h.camera.position.toArray(),
      lost: h.renderer.getContext().isContextLost(),
    };
  });
  assert(!view.lost);
  const frame = await page.screenshot({ path: out ? join(out, name + '.png') : undefined });
  assert(frame.length > 80000, 'Missing game image ' + name);
  console.log(name, JSON.stringify(view));
  return view;
};
const orbit = (yaw, pitch) =>
  page.evaluate(
    ([yaw, pitch]) => {
      const h = window.__game.scene.getScene('PurificationScene').chamber;
      h.yaw = yaw;
      h.pitch = pitch;
    },
    [yaw, pitch],
  );
async function walkTo(x, z, limit) {
  const { x: px, z: pz } = await page.evaluate(() =>
    window.__game.scene.getScene('PurificationScene').locomotion.getWorldPosition(),
  );
  await orbit(Math.atan2(px - x, pz - z), 0.042);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      (end) => window.__game.scene.getScene('PurificationScene').locomotion.getWorldPosition().z < end,
      limit,
      { timeout: 12000 },
    );
  } finally {
    await page.keyboard.up('w');
  }
}
try {
  await page.goto(base);
  await page.locator('.joint-action:enabled').first().waitFor();
  await button('画面设置').click();
  await button(/^720p/).click();
  await page.keyboard.press('Escape', { delay: 100 });
  await button('开始').click();
  await page.waitForSelector('canvas[data-world=haven][data-keeper=v3]');
  await page.waitForTimeout(950);
  const arrival = await shot('arrival');
  assert.equal(arrival.route, 'main');
  const skyline = await page.evaluate(() => {
    const sky = window.__game.scene.getScene('PurificationScene').chamber.world.getObjectByName('sky');
    const ruins = sky.getObjectByName('倒悬海岸'),
      chips = sky.getObjectByName('悬桥碎石');
    return {
      triangles: ruins.geometry.index.count / 3,
      shards: chips.geometry.instanceCount,
      shared: [ruins, chips].every((mesh) => mesh.material.uniforms.time === sky.material.uniforms.time),
    };
  });
  console.log('Distant shore', skyline);
  assert(skyline.triangles > 0 && skyline.shards > 0 && skyline.shared);
  await page.getByText('坐下', { exact: false }).first().waitFor();
  await orbit(0.63, 0.31);
  await shot('eclipse');
  await orbit(0.63, 0.55);
  await shot('sky');
  await orbit(-2.51, 0.36);
  await shot('reverse');
  await page.keyboard.press('e', { delay: 120 });
  await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene').chamber.sit > 0.995);
  await shot('hearth');
  await page.getByText('起身', { exact: false }).first().waitFor();
  await page.keyboard.press('e', { delay: 120 });
  await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene').chamber.sit < 0.01);
  await walkTo(5.6, -0.15, 0);
  await walkTo(8.96, -4.63, -4.36);
  assert.equal((await shot('gallery')).route, 'upper');
  // The upper landing faces a solid wall to the north. Look over the southern span.
  await orbit(2.64, 0.33);
  const early = await shot('upper');
  await page.waitForTimeout(1500);
  const late = await shot('upper-late');
  assert(late.time > early.time);
  await orbit(1.57, 0.26);
  await shot('west');
  await orbit(2.95, 0.15);
  await shot('tide');
  const canvas = page.locator('canvas[data-keeper=v3]');
  const url = new URL('model-showroom.html?study=tide&view=sea&layer=air&time=1.2', base);
  await page.goto(url.href);
  await canvas.waitFor();
  async function capture(name) {
    await advance();
    const data = await canvas.evaluate((c) => {
      if (c.getContext('webgl2').isContextLost()) throw Error('WebGL context lost');
      return c.toDataURL().split(',')[1];
    });
    assert(data.length > 80000);
    if (out) await writeFile(join(out, name + '.png'), Buffer.from(data, 'base64'));
    console.log(name, data.length);
    return data;
  }
  // Compare only the top strip of this fixed environment view. Dynamic
  // water elsewhere in the image must not be enough to pass the check.
  const strip = () =>
    canvas.evaluate((c) => {
      const tmp = document.createElement('canvas');
      tmp.width = 288;
      tmp.height = 32;
      const g = tmp.getContext('2d');
      g.drawImage(c, 0, 0, c.width, c.height / 6, 0, 0, tmp.width, tmp.height);
      return Array.from(g.getImageData(0, 0, tmp.width, tmp.height).data);
    });
  const delta = (x, y) => x.reduce((sum, n, i) => sum + Math.abs(n - y[i]), 0) / (x.length * 0.75);
  await page.selectOption('[aria-label=机位]', 'undertow');
  await capture('undertow');
  await page.selectOption('[aria-label=机位]', 'sea');
  await capture('sea');
  const first = await strip();
  await advance();
  const still = await strip();
  assert.equal(delta(first, still), 0, 'Paused sky moved');
  await page.locator('#pause').click();
  await page.waitForTimeout(1800);
  await capture('sea-late');
  const motion = delta(first, await strip());
  console.log('Mean absolute RGB difference across top sixth of sea view', motion);
  assert(motion > 0.1, 'Static sky after resume');
  await page.selectOption('[aria-label=分层]', 'full');
  await page.selectOption('[aria-label=机位]', 'hall');
  await capture('hall');
  assert.deepEqual(errors, []);
  console.log('PASS real game and showroom');
} finally {
  await browser.close();
}
