// First-person interaction regression on the production low-grade recipe, seed 156.
// Default: approach the fight and the exit from controlled, supported positions.
// --walk: reach extraction from spawn using only player inputs, without the staged fight.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { withRift } from './browser.mjs';

await withRift('low', async (page) => {
  const out = process.env.CAPTURE_DIR;
  if (out) await mkdir(out, { recursive: true });
  const capture = async (name) => {
    if (out) await page.screenshot({ path: out + '/' + name + '.jpg', quality: 95 });
  };
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 });
  const hold = async (key, until) => {
    await page.keyboard.down(key);
    try {
      await until();
    } finally {
      await page.keyboard.up(key);
    }
  };
  const walk = async (prompt) => {
    const position = () =>
      page.evaluate(() => window.__game.scene.getScene('RiftScene').player.getPosition());
    const from = await position();
    await hold('w', () =>
      wait((prompt) => window.__game.scene.getScene('RiftScene').search.getPrompt() === prompt, prompt),
    );
    await wait(() => !window.__game.scene.getScene('RiftScene').player.isMoving());
    const to = await position();
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    assert(distance > 8, 'No meaningful forward movement');
    return distance;
  };
  const approach = async (kind) =>
    page.evaluate((kind) => {
      const s = window.__game.scene.getScene('RiftScene'),
        frame = s.devPresentation;
      const actor = kind === 'combat' ? frame.enemies.at(-1) : null;
      if (kind === 'combat' && !actor) throw new Error('No enemy in crystal population');
      const target = actor ?? frame.exit;
      const radius = actor ? 38 : 87;
      for (let i = 0; i < 16; i++) {
        const facing = ((i - 4) * Math.PI) / 8;
        const at = (d) => ({
          x: target.position.x - d * Math.cos(facing),
          y: target.position.y - d * Math.sin(facing),
        });
        let clear = true;
        for (let d = radius; d > 8; d -= 4) {
          const pos = at(d);
          if (!s.nativeBody.supports(pos, 10, 10)) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        const p = at(radius),
          state = s.player.exportRuntimeState();
        state.bodyPosition.x += p.x - state.position.x;
        state.bodyPosition.y += p.y - state.position.y;
        state.position = p;
        state.facingAngle = facing;
        state.velocity = { x: 0, y: 0 };
        s.player.restoreRuntimeState(state);
        return actor ? { id: actor.id, hp: actor.hp } : null;
      }
      throw new Error('No supported approach for ' + kind);
    }, kind);

  await wait(() => window.__game.scene.getScene('RiftScene').devRuntime.time > 0);
  await capture('01-explore');
  const distance = await walk('search');
  await hold('ArrowDown', () => wait(() => window.__game.scene.getScene('RiftScene').crystal.pitch < -0.36));
  const cache = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene');
    return { id: s.search.getPresentationTarget().targetId, amount: s.search.getCarriedKindling() };
  });
  assert(cache.id);
  await hold('e', async () => {
    await wait((id) => {
      const search = window.__game.scene.getScene('RiftScene').search;
      return search.getPresentationTarget().channelId === id && search.getChannelProgress01() > 0.32;
    }, cache.id);
    await capture('02-search');
    await wait(
      (id) =>
        window.__game.scene
          .getScene('RiftScene')
          .search.getPresentationNodes()
          .some((node) => node.id === id && node.collected),
      cache.id,
    );
  });
  const kindling = await page.evaluate(() =>
    window.__game.scene.getScene('RiftScene').search.getCarriedKindling(),
  );
  assert(kindling > cache.amount);
  await capture('03-found');
  console.log('Walk and search', distance, cache.id, kindling);

  await hold('ArrowUp', () => wait(() => window.__game.scene.getScene('RiftScene').crystal.pitch > -0.21));
  if (process.argv.includes('--walk')) {
    // Seed 156 starts facing east. Step around the hollows on the north side
    // of the first fibre site, then cross the moss below the signal. The body keeps
    // moving briefly after key-up, so let it settle at each corner.
    const step = async (key, limit) => {
      await hold(key, () =>
        wait(({ key, limit }) => {
          const p = window.__game.scene.getScene('RiftScene').player.getPosition();
          return key === 'a' ? p.y < limit : p.x > limit;
        }, { key, limit }),
      );
      await wait(() => !window.__game.scene.getScene('RiftScene').player.isMoving());
    };
    await step('a', 588);
    await step('w', 395);
    await step('a', 543);
    await step('w', 742);
    await step('a', 475);
    await step('w', 925);
  } else {
    const enemy = await approach('combat');
    await wait(
      (id) => window.__game.scene.getScene('RiftScene').devRuntime.actors.enemies.get(id)?.root.visible,
      enemy.id,
    );
    await capture('04-encounter');
    await page.mouse.click(576, 384);
    await wait(() => !!document.pointerLockElement);
    const health = () =>
      page.evaluate((id) => window.__game.scene.getScene('RiftScene').combat.getEnemyHealth(id) ?? 0, enemy.id);
    const swing = () =>
      page.evaluate(() => window.__game.scene.getScene('RiftScene').combat.getSwingSnapshot().sequence);
    const initial = await swing();
    for (let i = 0; i < 8 && (await health()) > 0; i++) {
      const before = await swing();
      await page.mouse.click(576, 384);
      await wait(
        (n) => window.__game.scene.getScene('RiftScene').combat.getSwingSnapshot().sequence > n,
        before,
      );
      if (i === 0) {
        await wait(
          ({ id, hp }) => window.__game.scene.getScene('RiftScene').combat.getEnemyHealth(id) < hp,
          enemy,
        );
        await capture('05-strike');
      }
      await wait(() => {
        const a = window.__game.scene.getScene('RiftScene').combat.getAttackState();
        return a.phase === 'idle' && a.cooldownRemainingMs === 0;
      });
    }
    assert.equal(await health(), 0);
    const swings = (await swing()) - initial;
    assert(swings > 0);
    await wait((id) => {
      const s = window.__game.scene.getScene('RiftScene');
      return !s.ai.getEnemyById(id) && s.devRuntime.actors.fractures.batch.count > 0;
    }, enemy.id);
    await hold('ArrowDown', () => wait(() => window.__game.scene.getScene('RiftScene').crystal.pitch < -0.56));
    await capture('06-fracture');
    console.log('Combat', enemy, swings);

    await hold('ArrowUp', () => wait(() => window.__game.scene.getScene('RiftScene').crystal.pitch > -0.16));
    await approach('exit');
    await wait(() => {
      const s = window.__game.scene.getScene('RiftScene');
      return !s.extraction.canExtract() && s.visibilityAt(s.devPresentation.exit.position) > 0;
    });
  }
  await capture('07-retreat');
  const retreat = await walk('extract');
  await capture('08-exit');
  await page.keyboard.press('e', { delay: 80 });
  await page.getByText('撤离成功', { exact: true }).waitFor({ timeout: 15000 });
  const result = await page.evaluate(() =>
    window.__game.scene.getScene('RiftScene').runController.exportRuntimeState(),
  );
  assert.equal(result.lastEndReason, 'extract');
  assert.equal(result.lastKindling, kindling);
  assert(result.settlementSaved);
  await capture('09-settled');
  await page.keyboard.press('r', { delay: 85 });
  await page.locator('[data-crystal] canvas').waitFor({ state: 'detached' });
  await page.getByText('归来之后', { exact: true }).waitFor({ timeout: 15000 });
  await capture('10-return');
  console.log('PASS', retreat, 'exit approach, extraction, kindling settled and returned');
});
