/** Production components in an isolated Vite document. No game scene or player save.
 * npm run check:assimilation-ui. COH_QA_BASE_URL may point to an existing local Vite. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';

const output = process.env.CAPTURE_DIR;
if (output) await mkdir(output, { recursive: true });
const executablePath = process.env.CHROME_PATH ??
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined);
if (process.env.COH_QA_BASE_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(process.env.COH_QA_BASE_URL))
  throw Error('Expected local Vite URL');
const server = process.env.COH_QA_BASE_URL ? undefined : await createServer({
  logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
});
let browser;
try {
  if (server) await server.listen();
  browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  const save = async name => {
    if (!output) return;
    await page.waitForTimeout(740);
    await page.screenshot({ path: join(output, name + '.png') });
  };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(35000);
  await page.route('**/qa-primary-assimilation', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html lang="zh-CN"><head><style>*{box-sizing:border-box;margin:0;padding:0}body{background:#10191b}</style></head><body></body></html>',
  }));
  await page.goto(new URL('/qa-primary-assimilation', process.env.COH_QA_BASE_URL ?? server.resolvedUrls.local[0]).href);
  await page.evaluate(async () => {
    // Use each dependency's exact Vite URL, including any HMR timestamp.
    performance.setResourceTimingBufferSize(5000);
    const load = path => import(performance.getEntriesByType('resource').find(e => new URL(e.name).pathname === path)?.name ?? path);
    const { openInventory } = await load('/src/ui/inventory-presenter.ts');
    const { inventoryPanel } = await load('/src/ui/dom/inventory-panel.ts');
    const { RiftHud } = await load('/src/ui/dom/rift-hud.ts');
    const { growthPanel } = await load('/src/ui/dom/growth-panel.ts');
    const { riftResultPanel } = await load('/src/ui/dom/rift-result-panel.ts');
    const { FieldEffects } = await load('/src/systems/arsenal/events.ts');
    const { gameState: state } = await load('/src/managers/game-state.ts');
    const { inventoryStore: inventory } = await load('/src/systems/inventory-store.ts');
    const { saveManager } = await load('/src/managers/save-manager.ts');
    const { performAssimilationAdjustment, performHealingCycle } = await load('/src/managers/healing-cycle.ts');
    const { selectDestination } = await load('/src/managers/assimilation-destination.ts');
    const { growthSystem } = await load('/src/systems/growth-system.ts');
    const { impactSystem } = await load('/src/systems/impact-system.ts');
    const records = new Map();
    saveManager.setStorage({ getItem: k => records.get(k) ?? null, setItem: (k, v) => records.set(k, v), removeItem: k => records.delete(k) });
    const init = points => {
      state.reset();
      inventory.reset();
      inventory.ensureStarter();
      state.setAssimilation(points, 'crystal-fibre');
    };
    const begin = (searches, impact, survived = true) => {
      state.incrementCycle();
      if (impact) state.incrementCycle();
      const id = 'ui-test-' + state.getCycle();
      const start = inventory.beginRun(id);
      if (!start.ok) throw Error(start.error);
      state.beginAssimilationTrip(id, 'cinder-ridge');
      state.recordAssimilationSearch('cinder-ridge', searches, 0, 0);
      const finish = inventory.settleRun(id, survived ? 'extract' : 'death', survived ? 1 : 0);
      if (!finish.ok) throw Error(finish.error);
      riftResultPanel.show({ survived, kindlingGained: survived ? 1 : 0, killCount: 1, peakChaos: 55, elapsedMs: 27000,
        acquired: [], passiveTriggers: new Map(), gearReport: new FieldEffects().report });
    };
    const end = impact => {
      riftResultPanel.close();
      state.settleAssimilationTrip(inventory.getRun(), impact);
      inventory.markBaseSettled();
    };
    const grow = () => growthPanel.open(() => {}, { getAnchor: () => ({ x: 160, y: 320 }) }, c => {
      const outcome = c.action === 'broad' ? performHealingCycle() : performAssimilationAdjustment(c.action, c.target);
      if (!outcome.ok) throw Error(outcome.reason);
    });
    const field = { getAssimilation: () => state.getAssimilation(), getFieldSight: () => 185,
      getAssimilationWorld: () => window.world, patrolSight: { sight: 136, fieldSightScale: .76 } };
    const hud = new RiftHud();
    init(92);
    window.world = 'crystal-fibre';
    hud.create({ ...field, canExtract: () => false, isRunEnded: () => false });
    hud.restoreReadouts({ health: 100, maxHealth: 100, chaos: 70, kindling: 0 });
    const bag = () => openInventory({ mode: 'rift', ...field, onClose() {} });
    const outfit = () => {
      selectDestination('cinder-ridge');
      openInventory({ mode: 'prepare', onClose() {}, onDepart() {}, getDepartureGrades: () =>
        ({ selected: 'medium', options: [{ id: 'medium', label: '中污染', risk: '', preparation: '', reward: '' }] }) });
    };
    window.qa = { state, inventory, inventoryPanel, init, hud, bag, begin, end, grow, outfit, growthSystem, impactSystem };
  });
  const read = selector => page.locator(selector).innerText();
  const press = key => page.keyboard.press(key);
  const fits = () => page.locator('.healing-content .decision-aside').evaluate(element => ({
    horizontal: element.scrollWidth - element.clientWidth, vertical: element.scrollHeight - element.clientHeight,
  }));
  const checkPrice = async pattern => {
    const price = page.locator('#healing-price');
    assert.match(await price.innerText(), pattern);
    assert.equal(await page.locator('#healing-confirm-btn').getAttribute('aria-describedby'), 'healing-price');
    assert.ok(await price.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const details = document.querySelector('.healing-content').getBoundingClientRect();
      const confirm = document.querySelector('#healing-confirm-btn').getBoundingClientRect();
      return rect.height > 0 && rect.top >= details.bottom - 1 && rect.bottom <= confirm.top + 1
        && rect.left >= 0 && rect.right <= innerWidth + 1 && confirm.bottom <= innerHeight + 1
        && [...el.children].every(child => {
          const bounds = child.getBoundingClientRect();
          return bounds.top >= rect.top && bounds.bottom <= rect.bottom && bounds.right <= rect.right + 1;
        });
    }), '消耗应完整显示在预览与确认键之间');
  };
  assert.match(await read('#rift-hud-affinity'), /晶化林床.*友好/);
  await page.evaluate(() => window.qa.bag());
  assert.match(await read('.inventory-physiology'), /友好/);
  await press('Escape');
  await page.evaluate(() => { window.world = 'cinder-ridge'; window.qa.hud.refreshFieldConditions(); });
  assert.match(await read('#rift-hud-affinity'), /致命/);
  await save('foreign-hud');
  await page.evaluate(() => window.qa.bag());
  assert.match(await read('.inventory-physiology'), /远 .*%[\s\S]*致命[\s\S]*敌人伤害/);
  await save('foreign-bag');
  await press('Escape');
  await page.evaluate(() => { window.qa.hud.destroy(); window.qa.outfit(); });
  await page.locator('.body-link').click();
  assert.match(await read('.fit-facts'), /晶化林床.*主源[\s\S]*余烬脊.*致命[\s\S]*培养藏/);
  await save('forecast');
  await page.locator('.fit-options button[value="5"]').click();
  assert.equal(await page.locator('.fit-options button[value="5"]').getAttribute('aria-pressed'), 'true');
  await press('Shift+Enter');
  const dialog = page.getByRole('alertdialog');
  assert.match(await dialog.innerText(), /晶化林床[\s\S]*余烬脊[\s\S]*一击[\s\S]*培养藏/);
  assert.doesNotMatch(await dialog.innerText(), /%|倍|移速/);
  assert.equal(await page.evaluate(() => document.activeElement.matches('.rift-danger .paper-tab')), true);
  assert(await dialog.locator('.paper-tab').evaluate(el => getComputedStyle(el).backgroundImage.includes('tab.svg')));
  assert.equal(await page.locator('.fit-knobs').isVisible(), false);
  await save('warning');
  await press('Shift+Enter');
  assert(await dialog.isVisible());
  await press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.matches('.risk-accepted')), true);
  await press('Escape');
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.locator('.fit-options button[value="5"]').getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => {
    window.qa.inventoryPanel.close();
    window.qa.init(12);
    window.qa.begin(2, false);
  });
  assert.match(await read('.result-assimilation'), /首次深入 \+6.0%[\s\S]*总同化 18.0%.*主源 晶化林床 12.0%/);
  assert.doesNotMatch(await read('.result-assimilation'), /深化|定向疗愈/);
  await save('receipt');
  await page.evaluate(() => { window.qa.end(false); window.qa.grow(); });
  await press('Tab');
  assert.match(await read('[data-healing-reason]'), /免受冲击/);
  assert(await page.locator('#healing-confirm-btn').isDisabled());
  assert.equal(await page.locator('[data-healing-action=deepen]').count(), 0);
  await press('Enter');
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), 18);
  await press('Escape');
  await page.evaluate(() => { window.qa.init(12); window.qa.begin(2, true); window.qa.end(true); window.qa.grow(); });
  await press('Tab');
  assert.match(await read('.healing-content'), /随机选定/);
  assert.match(await read('.healing-content'), /等概率/);
  await checkPrice(/归返机会 1 次.*薪柴 0.*无额外冲击/s);
  await save('tie-preview');
  await press('Enter');
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), 12);
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilationOpportunity()), null);
  for (const count of [1, 2]) {
    await page.evaluate(n => { window.qa.init(28); window.qa.begin(n, true); window.qa.end(true); window.qa.grow(); }, count);
    await page.locator('[data-cultivation-page="healing"]').click();
    await page.locator('[data-healing-source="crystal-fibre"]').click();
    assert.match(await read('#healing-confirm-btn'), /定向疗愈/);
    if (count === 2) {
      await checkPrice(/归返机会 1 次.*薪柴 0.*无额外冲击/s);
      assert.match(await read('.healing-change'), /28%.*22%/s);
      assert.doesNotMatch(await read('.healing-content'), /完整度|满污视距|深化/);
      const roster = await read('.healing-face');
      assert.match(roster, /总同化.*34%.*晶化林床.*主源.*28%.*余烬脊.*6%/s);
      await save('target-preview');
      await press('v');
      await checkPrice(/归返机会 1 次.*薪柴 0.*无额外冲击/s);
      assert.match(await read('.healing-effects'), /34%.*28%/s);
      assert.equal(await read('.healing-face'), roster);
      assert.deepEqual(await fits(), { horizontal: 0, vertical: 0 });
      await save('target-details');
      await press('Escape');
      await page.locator('.healing-change').waitFor();
      await page.locator('[data-healing-action="broad"]').click();
      await checkPrice(/一次冲击.*薪柴 0.*归返机会失效/s);
      assert.match(await read('.healing-face'), /潮汐与供奉/);
      await save('broad-opportunity');
      await page.locator('[data-healing-source="crystal-fibre"]').click();
    }
    assert.deepEqual(await fits(), { horizontal: 0, vertical: 0 });
    const before = await page.evaluate(() => window.qa.state.getAssimilation());
    await page.locator('#healing-confirm-btn').click();
    assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), before - (count === 1 ? 3 : 6));
    assert.equal(await page.evaluate(() => window.qa.state.getAssimilationOpportunity()), null);
  }
  await page.evaluate(() => window.qa.grow());
  await press('Tab');
  assert.match(await read('.healing-face'), /晶化林床.*主源.*22%.*余烬脊.*6%/s);
  assert(await page.locator('#healing-confirm-btn').isDisabled());
  await page.locator('[data-healing-action=broad]').click();
  await checkPrice(/一次冲击.*薪柴 0.*潮汐与供奉推进/s);
  await save('broad-preview');
  assert.deepEqual(await fits(), { horizontal: 0, vertical: 0 });
  await press('Escape');
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), 28);
  await page.evaluate(() => window.qa.grow());
  await press('Tab');
  assert.match(await read('.healing-face'), /晶化林床.*主源.*22%.*余烬脊.*6%/s);
  assert(await page.locator('#healing-confirm-btn').isDisabled());
  await page.locator('[data-healing-action=broad]').click();
  await press('Enter');
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), 13);
  await page.evaluate(() => {
    const { init, state, begin, end, grow } = window.qa;
    init(26);
    state.setAssimilation(30, 'ruptured-film');
    begin(2, true); end(true);
    state.applyDamage('PURIFIER', state.getModule('PURIFIER').hp - 24);
    grow();
  });
  await press('Tab');
  await page.locator('[data-healing-source="crystal-fibre"]').click();
  assert.match(await read('[data-healing-reason]'), /25/);
  await checkPrice(/归返机会 1 次.*薪柴 0.*无额外冲击/s);
  assert(await page.locator('#healing-confirm-btn').isDisabled());
  await press('Escape');
  await page.evaluate(() => { window.qa.state.healModule('PURIFIER', 1); window.qa.grow(); });
  await press('Tab');
  await page.locator('[data-healing-source="crystal-fibre"]').click();
  await press('ArrowDown');
  assert.equal(await page.locator('.healing-choice.card-selected:focus').getAttribute('data-healing-source'), 'cinder-ridge');
  assert(await page.locator('#healing-confirm-btn').isEnabled());
  assert.match(await read('.healing-face'), /晶化林床.*主源.*26%.*余烬脊.*6%.*破膜盆地.*4%/s);
  assert.equal(await page.locator('[data-healing-source]').count(), 3);
  await press('v');
  assert.match(await read('.healing-face'), /晶化林床.*主源.*26%.*余烬脊.*6%.*破膜盆地.*4%/s);
  await press('Escape');
  await save('three-sources');
  assert.deepEqual(await fits(), { horizontal: 0, vertical: 0 });
  await press('Escape');
  await page.evaluate(() => window.qa.outfit());
  assert.match(await read('.inventory-message'), /定向疗愈机会将失效/);
  await page.locator('.body-link').click();
  assert.match(await read('.fit-sources'), /晶化林床.*主源.*26.*余烬脊.*6.*破膜盆地.*4/s);
  await save('three-forecast');
  await page.evaluate(() => { window.qa.inventoryPanel.close(); window.qa.bag(); });
  assert.match(await read('.inventory-sources'), /主源 晶化林床.*26.*余烬脊.*6.*破膜盆地.*4/s);
  await save('three-bag');
  await press('Escape');
  await page.evaluate(() => { window.qa.init(0); window.qa.begin(2, false, false); });
  assert.match(await read('.result-assimilation'), /首次深入[\s\S]*保留/);
  assert.doesNotMatch(await read('.result-assimilation'), /深化/);
  await save('lost');
  await page.evaluate(() => window.qa.end(false));
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilationOpportunity()), null);
  for (const amount of [0, 100]) {
    await page.evaluate(n => {
      const { init, begin, end, grow } = window.qa;
      init(n); begin(n ? 2 : 1, !n); end(!n); grow();
    }, amount);
    await press('Tab');
    await page.locator('[data-healing-action="broad"]').click();
    await checkPrice(/一次冲击.*薪柴 0.*潮汐与供奉推进/s);
    assert.doesNotMatch(await read('.healing-face'), /本次机会/);
    assert.equal(await page.locator('#healing-confirm-btn').isDisabled(), amount === 0);
    await press('Escape');
  }
  await page.evaluate(() => {
    const { init, state, begin, end, grow } = window.qa;
    init(0); state.setAssimilation(3, 'retired-rift'); state.setAssimilation(4);
    begin(1, true); end(true); grow();
  });
  await press('Tab');
  assert.match(await read('[data-healing-source="retired-rift"]'), /旧来源/);
  assert.match(await read('[data-healing-source="unattributed"]'), /来源不明/);
  await press('Enter');
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilationSources().unattributed), 1);
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), 1);
  await page.evaluate(() => {
    const { init, state, begin, end, grow, growthSystem, impactSystem } = window.qa;
    init(92); begin(1, true); end(true);
    const body = state.getState();
    Object.assign(body.assimilationProgress.route, { remaining: 0, worldId: 'ruptured-film' });
    state.loadState(body);
    const growth = growthSystem.getState();
    growth.upgrades.growth_forecast_clarity = 3;
    growthSystem.loadState(growth);
    impactSystem.generateForecast(1.4, 0, 1.6, () => .4);
    grow();
  });
  await press('Tab');
  assert.match(await read('.healing-face .healing-route'), /随机去向.*破膜盆地/);
  assert.match(await read('.healing-outcome'), /重新攻击/);
  await save('drawn');
  await press('ArrowDown');
  await press('v');
  await checkPrice(/一次冲击.*薪柴 0.*归返机会失效/s);
  assert.match(await read('.healing-cost'), /供奉减伤前.*核心 \d+.*储藏 \d+.*净化器 \d+/s);
  await save('forecast-cost');
  await press('Escape');
  await press('Escape');
  assert.equal(await page.evaluate(() => window.qa.state.getAssimilation()), 92);
  assert.deepEqual(errors, []);
  console.log('主源同化组件通过。检查了友好与致命状态、背包、行装预估、首触回执、失陷、首次豁免、并列预览、来源常驻、两档定向疗愈、净化器门槛、广谱疗愈、保留离开和首屏排版。');
} finally {
  await browser?.close();
  await server?.close();
}
