// Use the normal game renderer in an isolated browser profile. The development
// service exposes the scene for measuring the *skinned* tank, including motion.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { Triangle, Vector3 } from 'three';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: !process.env.CHROME_PATH && !process.env.PLAYWRIGHT_MODULE ? 'chrome' : undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.setDefaultTimeout(60000);
const out = process.env.KEEPER_SHOTS;
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
async function shot(name, wait = 500) {
  await page.waitForTimeout(wait);
  if (out) await page.screenshot({ path: out + '/' + name + '.png' });
}
try {
  if (out) await mkdir(out, { recursive: true });
  await page.goto(process.env.DEV_URL ?? 'http://127.0.0.1:3177/');
  await page.locator('.joint-action:enabled').first().waitFor();
  await page.getByRole('button', { name: '画面设置' }).click();
  await page.getByRole('button', { name: /^720p/ }).click();
  await page.keyboard.press('Escape', { delay: 100 });
  await page.getByRole('button', { name: '新游戏', exact: true }).click();
  await page.waitForSelector('canvas[data-world=haven][data-keeper=v3]');
  await page.waitForTimeout(1200);
  const set = async (amount, equipped, yaw) => {
    await page.evaluate(
      async ({ amount, equipped, yaw }) => {
        const { gameState } = await import('/src/managers/game-state.ts');
        const h = window.__game.scene.getScene('PurificationScene').chamber;
        gameState.setAssimilation(amount);
        h.equipped = equipped;
        h.length = 1.12;
        h.yaw = yaw;
        h.pitch = -0.15;
      },
      { amount, equipped, yaw },
    );
    await page.waitForFunction(
      ({ amount, equipped }) => {
        const actor = window.__game.scene.getScene('PurificationScene').chamber.actor;
        return actor.infection.visible === amount > 0 && actor.tool.visible === equipped;
      },
      { amount, equipped },
    );
    // The visibility flags can remain unchanged while the new amount is pending.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    return page.evaluate(
      () =>
        window.__game.scene.getScene('PurificationScene').chamber.actor.infection.children[0].geometry
          .drawRange.count,
    );
  };
  await set(0, false, -0.93);
  const low = await set(1, true, -0.93);
  await shot('low', 850);
  const mid = await set(26, true, -0.93);
  await shot('side');
  await set(26, true, 0.21);
  await shot('back');
  await set(26, true, 1.14);
  await shot('profile');
  await set(100, false, 0.42);
  await shot('unloaded');
  const high = await set(100, true, 0.42);
  assert(low > 0 && low < mid && mid < high, JSON.stringify({ low, mid, high }));
  await shot('high');

  const sample = await page.evaluate(() => {
    const { actor } = window.__game.scene.getScene('PurificationScene').chamber;
    const { tool, infection } = actor;
    const frame = tool.parent;
    const point = frame.position.clone();
    const skin = [];
    const contacts = [];
    actor.root.traverse((mesh) => {
      if (!mesh.isSkinnedMesh || !['bronze', 'iron'].includes(mesh.material.name)) return;
      const transform = frame.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      const positions = [];
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        const p = mesh.getVertexPosition(i, point).applyMatrix4(transform);
        if (Math.abs(p.x) > 0.08 || Math.abs(p.y) > 0.14 || p.z > 0.012) continue;
        positions[i] = p.clone();
        if (mesh.material.name === 'iron' && Math.abs(Math.abs(p.y) - 0.077) < 0.02 && p.x < -0.03)
          contacts.push({ mesh, i, ref: p.clone() });
      }
      const ids = mesh.geometry.index.array;
      for (let i = 0; i < ids.length; i += 3) {
        const a = positions[ids[i]],
          b = positions[ids[i + 1]],
          c = positions[ids[i + 2]];
        if (a && b && c) skin.push([a.toArray(), b.toArray(), c.toArray()]);
      }
    });
    const vertices = (group) => {
      const result = [];
      group.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const transform = frame.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
          result.push(mesh.getVertexPosition(i, point).applyMatrix4(transform).toArray());
      });
      return result;
    };
    const end = vertices(tool).filter(([, y]) => y < -0.26);
    const stats = { samples: 0, drift: 0, minHeight: Infinity, contacts: contacts.length };
    // Sample the actual cuffs against the mount throughout the same sit,
    // rise, turn and walking sequence that will be captured below.
    window.samplePack = () => {
      const inverse = frame.matrixWorld.clone().invert();
      for (const { mesh, i, ref } of contacts) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
        stats.drift = Math.max(stats.drift, point.distanceTo(ref));
      }
      for (const p of end)
        stats.minHeight = Math.min(stats.minHeight, point.fromArray(p).applyMatrix4(frame.matrixWorld).y);
      stats.samples++;
      window.packFrame = requestAnimationFrame(window.samplePack);
    };
    window.packStats = stats;
    window.samplePack();
    return { skin, metal: vertices(tool), veins: vertices(infection) };
  });
  const triangles = sample.skin.map((tri) => new Triangle(...tri.map((p) => new Vector3(...p))));
  assert(triangles.length > 0 && sample.veins.length > 0);
  const nearest = new Vector3();
  function gap(v) {
    const p = new Vector3(...v);
    let d = Infinity;
    for (const tri of triangles) d = Math.min(d, tri.closestPointToPoint(p, nearest).distanceTo(p));
    return d;
  }
  const veins = Math.max(...sample.veins.map(gap));
  const cuffs = [-1, 1].map((sign) =>
    Math.min(...sample.metal.filter(([, y]) => Math.abs(y - 0.077 * sign) < 0.02).map(gap)),
  );
  console.log({ veins, cuffs, low, mid, high });
  await page.keyboard.press('e', { delay: 100 });
  await page.getByText('起身', { exact: false }).first().waitFor();
  await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene').chamber.sit > 0.995);
  await shot('seat', 850);
  await page.keyboard.press('e', { delay: 100 });
  await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene').chamber.sit < 0.01);
  await shot('rise', 270);
  const position = () =>
    page.evaluate(() => {
      const h = window.__game.scene.getScene('PurificationScene').chamber;
      return [h.actor.root.position.x, h.actor.root.position.z, h.actor.root.rotation.y, h.sit];
    });
  const start = await position();
  await page.keyboard.down('a');
  await shot('step', 530);
  await page.keyboard.up('a');
  const stop = await position();
  const stats = await page.evaluate(() => {
    cancelAnimationFrame(window.packFrame);
    return window.packStats;
  });
  console.log(stats);
  assert(Math.hypot(stop[0] - start[0], stop[1] - start[1]) > 0.25 && Math.abs(stop[2] - start[2]) > 0.3);
  assert(start[3] < 0.02);
  assert(veins < 0.003, 'veins detached from skinned tank');
  assert(
    cuffs.every((d) => d < 0.003),
    'missing contact at one of the two cuffs',
  );
  assert(stats.samples > 15 && stats.contacts > 0 && stats.drift < 0.00005, 'slip at chest');
  assert(stats.minHeight > 0.46, 'handle below bench top');
  assert.deepEqual(errors, []);
  console.log('PASS back harness, state changes, sitting and walking');
} finally {
  await browser.close();
}
