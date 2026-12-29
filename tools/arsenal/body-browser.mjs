import assert from 'node:assert/strict';

// Exercise the actual inventory/forecast and pump house panels, in the isolated
// Chromium context created by browser.mjs. Seed spare headgear and history
// in the starter fixture, then use the standard equipped fixture for tool swaps.
export async function checkBody({page, wait, click, ev, loc, shot, goto, sleep}) {
  await goto('prepare-review.html?fixture=starter&rift=crystal-fibre&seed=2');
  await wait('[data-prepare-action=next]', 45000);
  await click('[data-departure-grade=low]');
  await click('[data-prepare-action=next]');
  await wait('.fit-display[data-ready]', 45000);
  const state = () => ev(() => window.__prepareReview.getState());
  const initial = await state();
  const select = id => click('[data-slot-id="' + id + '"]');
  const names = new Set();
  for (const id of ['head', 'mask', 'coat', 'wrist', 'hand', 'waist', 'leg', 'foot', 'lantern']) {
    await select(id);
    const item = loc('[data-fit-id="kit:' + id + '"]');
    assert.equal(await item.getAttribute('aria-pressed'), 'true');
    assert.match(await item.innerText(), /已装配/);
    assert.equal(await page.locator('.fit-apply').count(), 0);
    names.add(await loc('.fit-identity h4').innerText());
    if (['head', 'lantern'].includes(id)) await shot('initial-' + id, 750);
  }
  assert.equal(names.size, 9);
  assert.deepEqual((await state()).equipment, initial.equipment);
  assert.equal((await state()).inventory.length, initial.inventory.length);
  await ev(async () => {
    const get = path => import(performance.getEntriesByType('resource').findLast(
      e => new URL(e.name).pathname === '/src/' + path + '.ts')?.name ?? '/src/' + path + '.ts');
    const { inventoryStore: store } = await get('systems/inventory-store');
    const { specimen } = await get('systems/arsenal/cases');
    const { gameState: game } = await get('managers/game-state');
    const { inventoryPanel } = await get('ui/dom/inventory-panel');
    const gear = store.getState();
    const helmet = specimen('head_steel');
    helmet.location = { kind: 'stash' };
    const goggles = specimen('mask_watch hood');
    goggles.location = { kind: 'stash' };
    gear.items.push(helmet, goggles);
    if (!store.loadState(gear)) throw Error('Invalid helmet fixture');
    game.setAssimilation(12, 'crystal-fibre');
    game.setAssimilation(27, 'cinder-ridge');
    game.setAssimilation(30);
    inventoryPanel.update();
  });
  await select('head');
  const filter = loc('.gear-find[aria-label="筛选可装配物件"]');
  const cancelSearch = async (word, worn) => {
    await filter.fill(word);
    await click('.fit-cancel');
    assert.equal(await filter.inputValue(), '');
    assert.equal(await loc('.fit-choice[aria-pressed="true"]').getAttribute('data-fit-id'), worn);
    assert.equal(await page.locator('.fit-apply').count(), 0);
    await click('.body-link');
    assert.match(await loc('[data-exposure=low]').innerText(), /入场视距\s*\d+\.\d 米/);
    await click('.fit-actions .fit-remove');
  };
  await cancelSearch('钢', 'kit:head');
  await click('[data-fit-id=sample-head_steel]');
  assert.ok(!(await state()).equipment.headId);
  await click('.fit-apply');
  await page.waitForFunction(() => window.__prepareReview.getState().equipment.headId === 'sample-head_steel');
  await cancelSearch('守灯兜帽', 'sample-head_steel');
  await click('[data-fit-id="kit:head"]');
  assert.equal((await state()).equipment.headId, 'sample-head_steel');
  await click('.fit-apply');
  await page.waitForFunction(() => !window.__prepareReview.getState().equipment.headId);
  assert.equal((await state()).inventory.find(i => i.id === 'sample-head_steel').location, 'stash');

  // The optional hood effect trades sight for quiet. Preview both directions
  // before and after flipping the switch, then return to the starting kit.
  await select('mask');
  await click('[data-fit-id=sample-mask_watch]');
  await click('.fit-apply');
  await page.waitForFunction(() => window.__prepareReview.getState().equipment.maskId === 'sample-mask_watch');
  await click('[data-section=total]');
  const effect = page.locator('.fit-effect').filter({hasText:'掩声'});
  const firstColumn = () => page.locator('.fit-scenarios tbody tr')
    .filter({hasText:'视距'}).locator('td').first().innerText();
  const beforeToggle = await firstColumn();
  const benefit = (await effect.innerText()).match(/视距 (\d+\.\d 米) → (\d+\.\d 米)/);
  assert(benefit && benefit[1] === beforeToggle && benefit[1] !== benefit[2]);
  await effect.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await shot('sight-trade', 450);
  await effect.locator('button').click();
  await page.waitForFunction(needle => document.querySelector('.fit-effect')?.textContent.includes(needle),
    '视距 ' + benefit[2] + ' → ' + beforeToggle);
  assert.equal(await firstColumn(), benefit[2]);
  await click('[data-section=gear]');
  await click('[data-fit-id="kit:mask"]');
  await click('.fit-apply');
  await page.waitForFunction(() => !window.__prepareReview.getState().equipment.maskId);
  await select('head');
  await click('.body-link');
  await wait('[data-exposure=low]');
  const short = await loc('[data-exposure]').innerText();
  await page.keyboard.press('ArrowRight');
  assert.equal(await loc('.fit-exposure .fit-option[aria-pressed="true"]').getAttribute('value'), '1');
  await page.keyboard.press('ArrowDown');
  assert.ok(await loc('[data-exposure=low]').isVisible());
  await page.keyboard.press('ArrowUp');
  await click('.fit-options button[value="10"]');
  const long = await loc('[data-exposure]').innerText();
  assert.notEqual(short, long);
  assert.match(long, /满污视距\s*\d+\.\d 米/);
  assert.match(long, /巡逻兵正面视距\s*\d+\.\d 米/);
  assert.match(long, /预计主源\s*晶化林床/);
  assert.match(await loc('.fit-facts').innerText(), /余烬脊/);
  await shot('body-forecast');
  assert.equal((await state()).base.assimilation, 30);
  await page.keyboard.press('Escape');
  await click('[data-departure-grade=severe]');
  await click('.body-link');
  await wait('[data-exposure=severe]');
  await click('.fit-options button[value="10"]');
  assert.notEqual(await loc('[data-exposure]').innerText(), long);
  assert.match(await loc('[data-exposure]').innerText(), /巡逻兵正面视距\s*(\d+\.\d 米|友好，不主动攻击)/);
  await ev(() => window.__prepareReview.close());
  await sleep(550);
  const open = async () => {
    await ev(() => window.__game.scene.getScene('PurificationScene').openWorldInteraction('growth'));
    await wait('#growth-panel');
    await page.keyboard.press('Tab');
    await wait('#healing-confirm-btn');
    await click('[data-healing-action="broad"]');
  };
  await open();
  assert.match(await loc('.healing-change').innerText(), /30%.*15%/s);
  assert.match(await loc('#healing-price').innerText(), /冲击/);
  await click('#healing-details');
  assert.equal(await page.locator('.healing-source').count(), 3);
  assert.match(await loc('.healing-effects').innerText(), /余烬脊 · 主源\s*15% → 7\.5%/);
  assert.match(await loc('.healing-effects').innerText(), /满污视距¹\s*7\.5 米 → 7\.0 米/);
  assert.match(await loc('.healing-effects').innerText(), /敌人索敌距离\s*[−-]9\.0% → [−-]4\.5%/);
  await shot('body-mixed', 700);
  await click('#healing-details');
  await page.setViewportSize({width:1152,height:720});
  await sleep(250);
  assert.ok(await loc('.healing-face').evaluate(el =>
    el.clientHeight >= el.scrollHeight - 1 && el.scrollWidth <= el.clientWidth + 1), 'clipped source chart');
  const clipped = await loc('.healing-content').evaluate(el => {
    const bounds = el.getBoundingClientRect();
    const price = document.querySelector('#healing-price').getBoundingClientRect();
    return [...el.querySelectorAll('button, p, h3, .healing-change, .healing-gauge')].filter(node => {
      const box = node.getBoundingClientRect();
      return box.left < bounds.left-1 || box.right > bounds.right+1 || box.top < bounds.top-1 ||
        box.bottom > Math.min(bounds.bottom, price.top)+1;
    }).map(node => node.outerHTML.slice(0,85));
  });
  assert.deepEqual(clipped, [], 'clipped healing facts');
  await shot('body-compact');
  await page.setViewportSize({width:1440,height:928});
  await click('#growth-close-btn');
  await sleep(600);
  assert.equal((await state()).base.assimilation, 30);
  const hp = value => ev(async value => {
    const path = '/src/managers/game-state.ts';
    const { gameState: game } = await import(performance.getEntriesByType('resource').findLast(
      e => new URL(e.name).pathname === path)?.name ?? path);
    const hp = game.getModule('PURIFIER').hp;
    if (hp > value) game.applyDamage('PURIFIER', hp - value);
    else game.healModule('PURIFIER', value - hp);
  }, value);
  await hp(24);
  await open();
  assert.ok(await loc('#healing-confirm-btn').isDisabled());
  await click('#growth-close-btn');
  await sleep(600);
  await hp(80);
  // Keep a real late-stage offering in the rack. Broad healing should
  // finish the same instance once, including its prefix and portrait.
  const offered = await ev(async () => {
    const get = path => import(performance.getEntriesByType('resource').findLast(
      e => new URL(e.name).pathname === '/src/' + path + '.ts')?.name ?? '/src/' + path + '.ts');
    const { inventoryStore: store } = await get('systems/inventory-store');
    const { makeGear, catalog } = await get('systems/arsenal/catalog');
    const { trial } = await get('systems/arsenal/describe');
    const source = catalog.coat_canvas;
    const item = makeGear(source,'dye-impact',trial(source,3,'a_always_guard','unload').roll);
    item.apparel.impactCharges = 2;
    const snapshot = store.getState();
    snapshot.items.push({...item, location:{kind:'stash'}});
    if (!store.loadState(snapshot) || !store.slotOffering(item.id,0).ok) throw Error('无法放入供奉');
    window.impactStore=store;
    return item.apparel.roll;
  });
  await open();
  const before = (await state()).base;
  await page.keyboard.down('Enter');
  await wait('#impact-result-panel');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  assert.ok(await loc('#impact-result-panel').isVisible());
  const after = (await state()).base;
  assert.equal(after.healingCycles, before.healingCycles + 1);
  assert.equal(after.assimilation, 15);
  assert.deepEqual(after.assimilationSources.worlds, { 'crystal-fibre': 6, 'cinder-ridge': 7.5 });
  assert.equal(after.assimilationSources.unattributed, 1.5);
  const result = await ev(() => window.impactStore.getItem('dye-impact'));
  assert.equal(result.location.kind,'stash');
  assert.equal(result.apparel.stage,'tool');
  assert.deepEqual(result.apparel.roll,offered);
  const receipt=loc('#impact-result-panel .impact-offering[data-slot="0"]');
  assert.match(await receipt.innerText(), /加衬帆布短衣·卸甲.*尽染.*2 → 3 \/ 3.*供奉完成/s);
  assert.match(await receipt.innerText(), /减伤 \+12 点.*12 点常驻减伤换取 3 点负重上限/s);
  assert.equal((await receipt.innerText()).match(/卸甲/g)?.length,1);
  assert.equal(await receipt.locator('.gear-seal').count(),1);
  assert.match(await receipt.locator('img').getAttribute('src'), /coat_canvas_d4\.webp$/);
  await receipt.scrollIntoViewIfNeeded();
  await shot('body-healed', 650);
  console.log('PASS starter kit, gear swap, two grades, source totals, keep, repair threshold and one paid cycle');

  // Q already uses healing. Moving the passive monocle to F for the same
  // use would be illegal, so the original sight must not appear as a trial.
  await goto('prepare-review.html?fixture=equipped&rift=crystal-fibre&seed=2');
  await wait('[data-prepare-action=next]', 45000);
  await click('[data-prepare-action=next]');
  await wait('.fit-display[data-ready]', 45000);
  await select('0');
  const heal = '.fit-option:has-text("简易缝肉")';
  await click(heal);
  await click('.fit-apply');
  await page.waitForFunction(() => window.__prepareReview.getState().equipment.breach?.['prepare-fixture-0'] === 'heal');
  const equipped = (await state()).equipment;
  await select('1');
  const monocle = '[data-fit-id="prepare-fixture-2"]';
  await click(monocle);
  await click(heal);
  const blocked = async () => {
    assert.match(await loc('.fit-facts').innerText(), /这项破封已占用/);
    assert.equal(await page.locator('.fit-comparison, .fit-scenarios, [data-exposure]').count(), 0);
    assert.ok(await loc('.fit-apply').isDisabled());
    assert.ok(await loc('.fit-cancel').isEnabled());
  };
  await blocked();
  await click('[data-section=body]');
  assert.match(await loc('.fit-facts').innerText(), /暂时无法估算/);
  assert.equal(await page.locator('[data-exposure]').count(), 0);
  await click('[data-section=total]');
  await blocked();
  await click('.fit-cancel');
  assert.deepEqual((await state()).equipment, equipped);

  await click(monocle);
  await click(heal);
  await click('[data-section=total]');
  await click('.fit-option:has-text("回迹")');
  const sight = page.locator('.fit-row:has-text("预计视距") b');
  const ranges = await sight.allTextContents();
  assert.equal(ranges.length, 2);
  for (const value of ranges) assert.match(value, /^\d+\.\d 米$/);
  assert.ok(parseFloat(ranges[0]) > parseFloat(ranges[1]), 'moving the monocle removes passive sight');
  assert.equal(await loc('.fit-scenarios tr:has-text("视距") td').innerText(), ranges[1]);
  assert.ok(await loc('.fit-apply').isEnabled());
  await click('[data-section=gear]');
  assert.deepEqual(await sight.allTextContents(), ranges);
  await click('.fit-cancel');
  assert.deepEqual((await state()).equipment, equipped);
  console.log('PASS rejected trial hides stale sight, cancel and valid tool swap restore accurate estimates');
}
