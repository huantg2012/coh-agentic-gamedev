// Run on a Vite development server. The browser has an isolated profile.
// Use 'home' for the pump station and fixture matrix or 'rift' for the field route.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const out = process.env.UI_SHOTS ?? '/tmp/ui-art';
await mkdir(out, { recursive: true });
const errors = [];
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const p = await browser.newPage({ viewport: { width: 1152, height: 768 } });
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const wait = (n) => p.waitForTimeout(n),
  key = (k) => p.keyboard.press(k, { delay: 95 });
const shot = async (name) => {
  await wait(480);
  await p.screenshot({ path: out + '/' + name + '.jpg', quality: 95 });
  console.log(name);
  const overflow = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.game-panel,.inventory-wrap,.key-hint-bar,.inventory-bottom,.inventory-prepare-editor,.panel-heading,.inventory-body,.core-work,.inventory-header,.inventory-filters,.inventory-grade-options,.healing-content',
      ),
    ]
      .filter(
        (x) => x.clientWidth && (x.scrollWidth > x.clientWidth + 3 || x.scrollHeight > x.clientHeight + 4),
      )
      .map((x) => [x.id || x.className, x.scrollWidth - x.clientWidth, x.scrollHeight - x.clientHeight]),
  );
  assert.deepEqual(overflow, [], name + ' content clipping');
  const outOfBounds = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.game-panel,.core-integrity,.core-work,#rift-hud-status-stack,#rift-hud-resource-stack,.purif-prompt-inner',
      ),
    ]
      .filter((x) => {
        if (!x.clientWidth) return false;
        const r = x.getBoundingClientRect();
        return r.top < -1 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
      })
      .map((x) => x.id || x.className),
  );
  assert.deepEqual(outOfBounds, [], name + ' outside viewport');
};
const enter = async () => {
  await p.goto(
    new URL('/?rift=crystal-fibre&seed=156', process.env.DEV_URL ?? 'http://127.0.0.1:3177/').href,
  );
  await p.waitForFunction(() => window.__game?.scene.isActive('MainMenuScene'));
  await p.locator('.joint-action:enabled').first().waitFor();
  await wait(620);
};
const move = async (key) => {
  await p.evaluate(async (key) => {
    const {
      CHAMBER_DEVICE_WORLD_ANCHORS: a,
      CHAMBER_DEVICE_FLOORS: f,
      LAST_LIGHT_STATIONS: stations,
    } = await import('/src/systems/last-light-layout.ts');
    const { createLastLightMovementState } = await import('/src/systems/last-light-locomotion.ts');
    const s = window.__game.scene.getScene('PurificationScene');
    const b = stations.find((x) => x.key === key).position;
    const yaw = Math.atan2(a[key].x - b[0], a[key].z - b[2]);
    Object.assign(s.chamber, { yaw, pitch: -0.16, heading: yaw + Math.PI });
    Object.assign(s.locomotion.state, createLastLightMovementState(a[key], f[key]));
  }, key);
  await wait(540);
  await keypress('e');
  await wait(820);
};
const keypress = key,
  mode = process.argv[2];
async function edges() {
  // Hold one real request until the loader has been painted.
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await p.route(
    '**/keeper-at-dusk.webp',
    async (route) => {
      await held;
      await route.continue();
    },
    { times: 1 },
  );
  const starting = enter();
  try {
    await p.locator('.field-loading progress').waitFor({ timeout: 20000 });
    await shot('boot');
  } finally {
    release();
  }
  await starting;
  assert.equal(await p.locator('.field-loading').count(), 0);
  for (const mode of ['loading', 'abandon', 'root']) {
    await p.evaluate((mode) => window.__game.scene.getScene('MainMenuScene').renderMenu(mode), mode);
    if (mode !== 'root') await shot('title-' + mode);
  }
  await key('Enter');
  await p.waitForFunction(() => window.__game?.scene.isActive('PurificationScene'));
  await wait(2380);
  await p.evaluate(() => window.__game.scene.getScene('PurificationScene').requestSaveRetry());
  await shot('save-retry');
  await p.locator('#save-retry-notice button').click();
  assert.equal(await p.locator('#save-retry-notice').count(), 0);
  await p.evaluate(async () => {
    (await import('/src/managers/game-state.ts')).gameState.addKindling(10);
  });
  await move('purifier');
  await key('ArrowRight');
  await shot('repair');
  assert.match(await p.locator('.core-repair-preview').innerText(), /修复至/);
  await key('Escape');
  await wait(720);
  await move('rift');
  await p.locator('[data-departure-grade]').nth(1).click();
  await shot('medium');
  await key('Escape');
  assert.deepEqual(errors, []);
  console.log('PASS field UI edges');
}
try {
  if (mode === 'edges') await edges();
  else {
    await enter();
    await shot('title');
    await key('Enter');
    await p.waitForFunction(() => window.__game?.scene.isActive('PurificationScene'));
    await wait(2240);
    if (!mode || mode === 'home') {
      await shot('home');
      await key('Escape');
      await shot('pause');
      await p.locator('.pause-menu-row[data-index="0"]').click();
      await p.locator('[data-mode=confirmOverwrite]').waitFor({ timeout: 3500 });
      await shot('confirm');
      await key('Escape');
      await wait(430);
      await key('Escape');
      await wait(415);
      await key('Tab');
      await shot('status');
      for (let i of [1, 2, 3]) {
        await p
          .locator('.crt-tab[data-tab="' + i + '"]')
          .first()
          .click({ timeout: 2500 });
        await shot('status' + i);
      }
      await key('Escape');
      await wait(450);
      for (let id of ['core', 'purifier', 'storage', 'offering', 'growth']) {
        await move(id);
        await shot(id);
        if (['core', 'purifier', 'storage'].includes(id)) {
          const g = await p.evaluate(
            (id) =>
              window.__game.scene.getScene('PurificationScene').getIntegrityScreenGeometry(id.toUpperCase()),
            id,
          );
          assert(await p.locator('.core-identity').first().isVisible());
          await p.waitForFunction(
            () => {
              const el = document.querySelector('.core-integrity');
              return (
                el &&
                getComputedStyle(el).visibility === 'visible' &&
                Number(getComputedStyle(el).opacity) > 0.94
              );
            },
            null,
            { timeout: 2800 },
          );
          assert(await p.locator('.core-integrity').first().isVisible(), JSON.stringify(g));
        }
        if (id === 'growth') {
          await key('Tab');
          await shot('healing');
          assert(await p.locator('#healing-confirm-btn').isVisible());
        }
        await key('Escape');
        await wait(600);
      }

      // Render deliberately hard-to-reach states using the real presenters, without committing anything.
      await p.evaluate(async () => {
        const { inventoryPanel } = await import('/src/ui/dom/inventory-panel.ts');
        const items = [
          {
            name: '潮水里打捞起的沾满铁锈的旧撬棍',
            weight: 30,
            id: 'a',
            kind: 'weapon',
            location: 'carried',
            description: '表面只剩薄薄一层油漆。',
            stats: [{ label: '耐久度', value: '60 / 60' }],
          },
          { name: '残渣', id: 'b', kind: 'contaminant', location: 'ground', weight: 10 },
        ];
        inventoryPanel.open({
          mode: 'rift',
          getSnapshot: () => ({ items, equipment: [], weight: 30, capacity: 160 }),
          onAction() {},
          onClose() {},
        });
      });
      // A single nearby item is already selected for pickup.
      await p.locator('.inventory-item').last().click();
      await shot('exchange');
      assert.equal(await p.locator('.inventory-item.is-picked').count(), 2);
      assert(await p.locator('#inventory-panel.is-exchange').isVisible());
      await p.evaluate(async () => {
        (await import('/src/ui/dom/inventory-panel.ts')).inventoryPanel.close();
      });
      for (const name of ['lost', 'survived', 'abandoned']) {
        await p.evaluate(async (name) => {
          const { riftResultPanel } = await import('/src/ui/dom/rift-result-panel.ts');
          const survived = name === 'survived';
          riftResultPanel.show(
            {
              survived,
              abandoned: name === 'abandoned',
              kindlingGained: survived ? 42 : 0,
              killCount: 2,
              peakChaos: 54,
              elapsedMs: 67000,
              acquired: survived ? [{ type: 'solidify', rarity: 'fine', publicName: '残渣' }] : [],
              weapons: survived ? ['普通撬棍'] : [],
              passiveTriggers: new Map(),
            },
            () => {},
          );
        }, name);
        await shot(name);
        await p.locator('#rift-result-continue').click();
      }
      await p.evaluate(async () => {
        const { impactResultPanel } = await import('/src/ui/dom/impact-result-panel.ts');
        impactResultPanel.show(
          ['CORE', 'STORAGE', 'PURIFIER'].map((moduleId, i) => ({
            moduleId,
            newHp: 70 - i * 10,
            damage: 10,
          })),
          1,
          () => {},
          { actualSeverity: 'light' },
        );
      });
      await shot('impact');
      await p.locator('#impact-close-btn').click();
    }
    if (mode !== 'home') {
      await move('rift');
      await shot('prep');
      await p.locator('[data-departure-grade="severe"]').first().click({ timeout: 3000 });
      await shot('severe');
      await p.locator('[data-departure-grade=low]').first().click();
      await p.getByRole('button', { name: '整理行装' }).click({ timeout: 3000 });
      await shot('equipment');
      await p.getByRole('button', { name: /踏入裂隙/ }).click({ timeout: 3000 });
      await shot('preparing');
      await p.waitForFunction(() => document.body.innerText.includes('晶化林床'), null, { timeout: 85000 });
      await wait(1820);
      await shot('rift');
      await p.mouse.click(555, 372);
      await shot('locked');
      await key('Tab');
      await shot('pack');
      await key('Escape');
      await wait(640);
      await key('Escape');
      await shot('pauseRift');
      await p.getByRole('button', { name: '放弃本趟', exact: true }).click();
      await p.locator('[data-mode=confirmAbandon]').waitFor({ timeout: 3500 });
      await shot('abandon');
      await key('Escape');
      await wait(600);
      await key('Escape');
      await wait(560);
      await p.evaluate(async () => {
        const s = window.__game.scene.getScene('RiftScene');
        s.hud.restoreReadouts({ health: 8, maxHealth: 100, chaos: 100, kindling: 235 });
        s.hud.setBurden(160, 160);
        const { Affliction } = await import('/src/systems/crystal/affliction.ts');
        const { CRYSTAL_FAUNA } = await import('/src/generated/crystal-fauna.ts');
        new Affliction(document.querySelector('#dom-ui-root')).update(
          { active: CRYSTAL_FAUNA.find((x) => x.kind === 'paint'), remaining: 700 },
          true,
        );
        window.__game.loop.sleep();
        s.search.hud.setPrompt('search');
        s.search.hud.setChannel(0.62);
      });
      await shot('affliction');
      assert(await p.locator('#rift-hud.critical').isVisible());
      assert((await p.locator('[data-crystal-affliction]:visible').count()) > 0);
      await p.evaluate(() =>
        window.__game.scene
          .getScene('RiftScene')
          .showSettlementRetry('保存失败，游戏已暂停。请重试保存。', () => {}),
      );
      await shot('retry');
      await p.locator('#inventory-settlement-retry button').click();
      assert((await p.locator('#inventory-settlement-retry').count()) === 0);
    }
    await enter();
    await shot('continue');
    await key('ArrowDown');
    await key('Enter');
    await shot('overwrite');
    assert.deepEqual(errors, []);
    console.log('PASS field UI', mode ?? 'full');
  }
} catch (e) {
  console.error(errors);
  await p.screenshot({ path: out + '/error.jpg' });
  throw e;
} finally {
  await browser.close();
}
