import assert from 'node:assert/strict';
import { join } from 'node:path';
import sharp from 'sharp';

// Use the unselected, live controls at their native size. Every sample is a
// crowbar with 13 uses, so a spare count or a selected state can't give away
// the grade. The review strip preserves the captured pixels in shuffled order.
async function inspectMarks(page) {
  const dir = process.env.ARSENAL_PROOFS;
  const sheet = [], paths = new Set();
  const style = await page.addStyleTag({ content: '.fit-tray { filter:grayscale(1) }' });
  const tray = page.locator('.fit-tray');
  const outer = await tray.evaluate(el => el.scrollLeft);
  try {
    let width = 0, height = 0;
    for (const rank of [3, 1, 4, 2]) {
      const choice = tray.locator('[data-fit-id="bar-' + (rank-1) + '-13"]');
      assert.notEqual(await choice.getAttribute('aria-pressed'), 'true');
      const spoken = await choice.ariaSnapshot();
      assert.deepEqual(spoken.match(/沾染|侵染|深染|尽染/g), [['沾染','侵染','深染','尽染'][rank-1]]);
      const path = await choice.locator('.gear-mark').evaluate(mark => {
        const box = mark.getBoundingClientRect();
        const area = mark.closest('button').getBoundingClientRect();
        if (box.left < area.left || box.top < area.top || box.right > area.right || box.bottom > area.bottom ||
            box.width < 18 || getComputedStyle(mark).visibility !== 'visible') return '';
        return mark.querySelector('path').getAttribute('d');
      });
      assert.ok(path && !paths.has(path));
      paths.add(path);
      if (dir) {
        await choice.locator('img').evaluate(img => img.decode());
        const input = await choice.screenshot({ animations: 'disabled' });
        const size = await sharp(input).metadata();
        sheet.push({input, left:width, top:0});
        width += size.width;
        height = Math.max(height,size.height);
      }
    }
    if (dir) await sharp({create:{width,height,channels:3,background:'#16211e'}})
      .composite(sheet).png().toFile(join(dir,'dye-marks.png'));
  } finally {
    await tray.evaluate((el, value) => { el.scrollLeft = value; }, outer);
    await style.evaluate(el => el.remove());
  }
}

/** Exercise the public controls with real, deterministic drops in the
 * in-memory preparation fixture. Never open the player's normal profile. */
export async function checkDyeUI({page, goto, size, wait, click, ev, loc, shot}) {
  await page.clock.install();
  await size(960, 688);
  await goto('prepare-review.html?fixture=starter&rift=crystal-fibre&seed=2');
  await wait('[data-prepare-action=next]', 45000);
  const press = key => page.keyboard.press(key);
  const capture = name => shot('dye-' + name, 480, '#dom-ui-root');
  const slot = id => click('.fit-slot[data-slot-id="' + id + '"]');
  const section = id => click('.fit-section[data-section="' + id + '"]');
  const state = () => ev(() => window.st.getState());
  const expectReading = async (item, text, rank) => {
    assert.match(await loc(item).getAttribute('aria-label'), text);
    assert.equal(await page.locator(item + ' .gear-mark').count(), rank ? 1 : 0);
    if (rank) assert.equal(await loc(item + ' .gear-mark').getAttribute('data-rank'), String(rank));
  };
  await click('[data-prepare-action=next]');
  await wait('.fit-display[data-ready]', 45000);
  const load = () => loc('.prepare-load').innerText();
  assert.match(await load(), /^负重 [\d.]+ \/ [\d.]+$/);
  await capture('starter');
  await slot('head');
  await expectReading('[data-fit-id="kit:head"]', /已装配/);
  assert.equal(await page.locator('.fit-identity .gear-seal').count(), 0);
  await ev(() => window.__prepareReview.reset('expanded'));
  await wait('[data-prepare-action=next]');
  await ev(async () => {
    const get = path => import(performance.getEntriesByType('resource').findLast(
      e => new URL(e.name).pathname === '/src/' + path + '.ts')?.name ?? '/src/' + path + '.ts');
    const {inventoryStore: st} = await get('systems/inventory-store');
    const {inventoryPanel: p} = await get('ui/dom/inventory-panel');
    const {makeGear, catalog} = await get('systems/arsenal/catalog');
    const {trial} = await get('systems/arsenal/describe');
    const make = (id, base, rank, prefix = '', end = '', ready = true) =>
      makeGear(catalog[base], id, trial(catalog[base], rank, prefix, end).roll, ready);
    Object.assign(window, {st, p, get, make});
    const state = st.getState();
    const add = item => state.items.push({...item, location:{kind:'stash'}});
    add(make('shirt-deep', 'coat_canvas', 2, 'a_always_guard', 'unload'));
    add(make('shirt-full', 'coat_canvas', 3, 'a_always_guard', 'unload'));
    add(make('wrist', 'wrist_band', 1, '', 'hood'));
    add(make('pin', 'hand_mesh', 1, '', 'pin'));
    add(make('conflict', 'long_spear', 1, '', 'bloodprice'));
    const twin = make('twin', 'crowbar', 0);
    twin.weapon.usesRemaining = 9;
    add(twin);
    const spear = make('spear', 'short_spear', 0);
    spear.weapon.usesRemaining = 13;
    add(spear);
    const sabre = make('sabre', 'sabre', 2, 'w_always_life', 'point');
    sabre.weapon.usesRemaining = 9;
    add(sabre);
    for (const rank of [1, 2, 0, 3]) {
      for (const n of [9, 13]) {
        const c = make('bar-' + rank + '-' + n, 'crowbar', rank, rank ? 'w_always_life' : '',
          rank === 2 ? 'w_high_clean' : rank > 1 ? 'point' : '');
        c.weapon.usesRemaining = n;
        add(c);
      }
      add(make('offer-' + rank, 'crowbar', rank, rank ? 'w_always_life' : '', rank > 1 ? 'point' : '', false));
    }
    const pending = make('progress', 'coat_canvas', 3, 'a_always_guard', 'unload', false);
    pending.apparel.impactCharges = 2;
    add(pending);
    add(make('long-offer', 'coat_canvas', 3, 'a_always_guard', 'unload', false));
    if (!st.loadState(state) || !st.prepareWeapon('bar-0-9').ok || !st.prepareApparel('coat', 'shirt-deep').ok ||
      !st.prepareApparel('hand', 'pin').ok)
      throw Error('无法准备试装样例');
    p.update();
  });
  await click('[data-prepare-action=next]');
  await wait('.fit-display[data-ready]', 45000);

  const before = await state();
  const order = () => ev(() => [...document.querySelectorAll('.fit-choice')].map(b => b.dataset.fitId));
  assert.deepEqual((await order()).slice(0, 5), ['bar-0-9','bar-3-13','bar-3-9','bar-2-13','bar-2-9']);
  for (const [i, name] of ['沾染', '侵染', '深染', '尽染'].entries()) {
    await expectReading('[data-fit-id="bar-' + i + '-13"]', new RegExp(name + '，.+，耐久 13'), i + 1);
  }
  await expectReading('.fit-slot[data-slot-id="weapon"]', /撬棍，沾染，武器已装配，耐久 9/, 1);
  await expectReading('.fit-slot[data-slot-id="0"]', /已装配/);
  await inspectMarks(page);
  await press('ArrowRight');
  await capture('weapons');
  await press('End');
  assert.equal(await ev(() => document.querySelector('.fit-tray').scrollLeft > 0 &&
    document.querySelector('.fit-grid > .is-worn').dataset.fitId === 'bar-0-9'), true);
  await capture('last');
  await click('.fit-cancel');
  await press('/');
  const find = loc('[aria-label="筛选可装配物件"]');
  await find.fill('卓越 耐久≤10');
  assert.deepEqual(await order(), ['bar-3-9']);
  await find.fill('尽染 撬棍 耐久≤10');
  assert.deepEqual(await order(), ['bar-3-9']);
  await click('.fit-cancel');
  const wear = async (...readings) => {
    const facts = await loc('.fit-highlights').innerText();
    assert.deepEqual(facts.match(/\d+ \/ \d+/g), readings);
    assert.equal(facts.match(/耐久/g)?.length, 1);
    assert.equal(await page.locator('.fit-specific dt').filter({hasText:'耐久上限'}).count(), 0);
  };
  await wear('9 / 60');
  await click('[data-fit-id="bar-0-13"]');
  await wear('9 / 60', '13 / 60');
  await click('[data-fit-id="twin"]');
  await wear('9 / 60');
  assert.match(await loc('.fit-highlights').innerText(), /主要数值不变/);
  await capture('equal-weapon');
  await click('[data-fit-id="spear"]');
  await wear('9 / 60', '13 / 60');
  const extra = await ev(() => st.getWeight(st.getItem('spear')) - st.getWeight(st.getItem(st.getEquipment().weaponId)));
  assert.equal(await load(), await ev(extra => '试装后负重 ' + (st.getCarryWeight() + extra) / 10 + ' / ' +
    st.getCapacity() / 10 + (extra ? '（' + (extra > 0 ? '+' : '−') + Math.abs(extra) / 10 + '）' : ''), extra));
  assert.match(await loc('.fit-highlights').innerText(), /首击伤害.*每击最多命中.*攻击距离.*单击用时/s);
  await capture('cross-weapon');
  await click('[data-fit-id="sabre"]');
  await wear('9 / 60', '9 / 106');
  await capture('cross-grade');
  assert.ok(await ev(() => {
    const facts = document.querySelector('.fit-facts');
    const bottom = facts.querySelector('.fit-more summary').getBoundingClientRect().bottom;
    return bottom <= facts.getBoundingClientRect().bottom + 1;
  }), '跨武器双词缀对比挤出了单件详情');
  await click('[data-fit-id="conflict"]');
  await wear('75 / 75');
  assert.match(await loc('.fit-facts').innerText(), /不能同时启用.+整套效果/);
  assert.equal(await page.locator('.fit-highlights .fit-row').count(), 0);
  await capture('weapon-conflict');
  await click('.fit-cancel');
  assert.deepEqual(await state(), before);
  await slot('coat');
  await capture('before');
  assert.match(await load(), /^负重 [\d.]+ \/ 16$/);
  assert.match(await loc('.fit-facts').innerText(), /卸甲未生效.+还差 2 点/);
  await click('[data-fit-id="shirt-full"]');
  assert.match(await load(), /^试装后负重 [\d.]+ \/ 19$/);
  await capture('trial');
  const table = () => ev(() => [...document.querySelectorAll('.fit-highlights .fit-row:not(.fit-key-row)')]
    .map(row => [...row.querySelectorAll('b')].map(b => b.innerText)));
  const change = await table();
  assert.deepEqual(change, [['10 点', '12 点'], ['10 点', '0 点'], ['16.0', '19.0']]);
  assert.match(await loc('.fit-facts').innerText(), /卸甲已生效/);
  assert.deepEqual(await state(), before);
  await press('Enter');
  await page.waitForFunction(() => st.getEquipment().coatId === 'shirt-full');
  assert.equal(await load(), await ev(() => '负重 ' + st.getCarryWeight() / 10 + ' / 19'));
  assert.deepEqual((await table()).map(row => row[1]), change.map(row => row[1]));
  await capture('worn');
  await slot('wrist');
  await click('[data-fit-id="wrist"]');
  assert.match(await loc('.fit-facts').innerText(), /不能同时启用.+整套效果/);
  assert.equal((await state()).equipment.wristId ?? null, null);
  await capture('conflict');
  await section('total');
  await click('[data-effect="shirt-full"]');
  await page.waitForFunction(() => st.getEquipment().disabled?.includes('shirt-full'));
  assert.equal(await ev(() => document.activeElement.dataset.effect), 'shirt-full');
  await section('gear');
  assert.equal(await loc('.fit-choice[aria-pressed=true]').getAttribute('data-fit-id'), 'wrist');
  await click('.fit-cancel');
  await ev(async () => {
    window.__prepareReview.close();
    const {statusPanel} = await get('ui/dom/status-panel');
    window.statusPanel = statusPanel;
    statusPanel.open(undefined, null, () => {});
  });
  await click('#status-panel [data-tab="1"]');
  await wait('.inventory-sort');
  await loc('.inventory-sort').selectOption('quality');
  const row = id => '.inventory-item[data-item-id="' + id + '"]';
  await expectReading(row('bar-3-9'), /加固撬棍·专攻，尽染，.+耐久 9/);
  assert.match(await loc(row('bar-3-9')).innerText(), /尽染/);
  await expectReading(row('prepare-fixture-4'), /未鉴定/);
  const filter = loc('.gear-find[aria-label="筛选库存"]');
  await filter.fill('卓越');
  const list = () => ev(() => [...document.querySelectorAll('.inventory-item')].map(b => b.dataset.itemId));
  const old = await list();
  await filter.fill('尽染');
  assert.deepEqual(await list(), old);
  assert.deepEqual(old.slice(0, 2), ['bar-3-13', 'bar-3-9']);
  assert.ok(old.includes('long-offer') && !old.includes('prepare-fixture-4'));
  await click(row('bar-3-9'));
  await capture('catalog');
  const discard = loc('.inventory-discard');
  await discard.focus();
  // Capture on the same 480 ms tick even if a software renderer spends
  // longer than the 1500 ms hold threshold encoding the screenshot.
  await page.clock.pauseAt(new Date(await ev(() => Date.now()) + 1000));
  await page.keyboard.down('Enter');
  await page.clock.runFor(480);
  await wait('.discard-warning');
  assert.match(await loc('.discard-warning').innerText(), /加固撬棍·专攻，尽染，耐久 9.+无法找回/);
  await shot('dye-discard', 0, '#dom-ui-root');
  await page.keyboard.up('Enter');
  await page.clock.fastForward(1600);
  await page.clock.resume();
  assert.ok((await state()).items.some(i => i.id === 'bar-3-9'));
  await filter.fill('可改造');
  await click(row('offer-1'));
  const choice = loc('[aria-label="选择替换效果"]');
  await choice.selectOption('point');
  await capture('catalog-preview');
  assert.ok(await loc('.inventory-actions .inventory-discard').isHidden());
  assert.ok(await loc('.inventory-detail .inventory-word').isHidden());
  assert.match(await loc('.direct-loss').innerText(), /加固 Ⅰ.+83 → 75/);
  await choice.focus();
  await press('Escape');
  assert.equal(await choice.inputValue(), '');
  assert.ok(await loc('.inventory-actions .inventory-discard').isVisible());
  assert.ok(await loc('.inventory-detail .inventory-word').isVisible());
  await ev(() => {
    statusPanel.close();
    st.configure({defenseSlotCount: () => 4});
    for (const [i, id] of ['offer-0', 'offer-2', 'long-offer', 'progress'].entries())
      if (!st.slotOffering(id, i).ok) throw Error('无法供奉 ' + id);
    window.__game.scene.getScene('PurificationScene').openWorldInteraction('defense');
  });
  await wait('.slot-grid .slot-cell');
  await loc('[data-id=offer-1]').hover();
  await choice.selectOption('point');
  assert.match(await loc('.direct-name').innerText(), /撬棍·专攻/);
  assert.match(await loc('.direct-gain').innerText(), /只打 1 个敌人.*伤害增加 6 点/);
  assert.match(await loc('.direct-commit').innerText(), /3 → 4 点/);
  assert.ok(await loc('#defense-inspect-dock .readout-copy').isHidden());
  await capture('offering');
  await choice.focus();
  await press('Tab');
  await press('Enter');
  await page.waitForFunction(() => st.getItem('offer-1').weapon.roll.directed);
  assert.match(await loc('#defense-inspect-dock').innerText(), /已定向改造/);
  await capture('directed');
  await loc('.slot-cell[data-index="3"]').hover();
  await wait('#defense-inspect-dock .direct-locked');
  assert.match(await loc('#defense-inspect-dock').innerText(), /已积累供奉点/);
  await capture('blocked');
  await ev(async () => {
    const {defensePanel} = await get('ui/dom/defense-panel');
    const {openInventory} = await get('ui/inventory-presenter');
    defensePanel.close();
    if (!st.prepareWeapon('bar-2-13').ok) throw Error('无法携出条件武器');
    const versions = {catalogVersion:'contaminant-v1', lootAlgorithmVersion:1, combatRulesVersion:2, arsenalVersion:8, meleeVersion:2};
    const begin = st.beginRun('packs', versions);
    if (!begin.ok) throw Error(begin.error);
    const pos = {x:0, y:0};
    for (let i = 0; i < 6; i++) {
      const id = 'find-' + i;
      const drop = make(id, 'crowbar', 3, 'w_always_life', 'point', false);
      const added = st.revealBatch(id, [drop], pos);
      if (!added.ok) throw Error(added.error);
    }
    st.noticeGroundGear(() => true);
    window.pollution = 74;
    openInventory({mode:'rift', getFieldGear: () => st.getAttributes(window.pollution),
      getDropPosition:() => pos, canTake:() => true, canDrop:() => true,
      getNearby: () => st.getItems().filter(i => i.location.kind === 'ground'), onClose:() => {}});
  });
  await wait('.inventory-item[data-lane="nearby"]');
  const take = loc('.inventory-item[data-lane="nearby"]');
  await take.click();
  await click('.inventory-item[data-lane="main"]');
  await capture('exchange');
  assert.match(await loc('.inventory-detail').innerText(), /尽染/);
  assert.match(await loc('.inventory-detail').innerText(), /供奉/);
  assert.equal(await page.locator('.inventory-field-gear [data-gear-id^="kit:"] .gear-mark').count(), 0);
  await click('.inventory-field-gear [data-gear-id="shirt-full"]');
  await capture('disabled');
  assert.match(await loc('.inventory-detail').innerText(), /已停用/);
  await click('.inventory-field-gear [data-gear-id="bar-2-13"]');
  assert.match(await loc('.inventory-detail').innerText(), /未触发.+污染达到 75/);
  await ev(() => { window.pollution = 75; p.refreshPhysiology(); });
  assert.doesNotMatch(await loc('.inventory-detail').innerText(), /未触发/);
  console.log('受染行装、换装与交换、供奉改造、库存检索、长按取消、随身和附近同档展示通过');
}
