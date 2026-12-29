import assert from 'node:assert/strict';
import { depart } from './field-browser.mjs';

/** This is a transaction check, not a route or pressure test. Stop at the
 * actual exit by resetting only the fixture player's body after the kill.
 * E, loot, settlement, saving, reloading and the wish ledger run unchanged. */
export async function checkExtract(api) {
  const { ev, page, shot, sleep } = api;
  const { aimEnemy, press, after, verify } = await depart(api, undefined, [], [], ['crowbar']);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(
      () => r.player.getPosition().x > 195 || r.combat.visibleStrike(() => true)?.victims?.length,
    );
  } finally {
    await page.keyboard.up('w');
  }
  await aimEnemy();
  await page.waitForFunction(() => !!document.querySelector('.gear-aim:not([hidden])'), null, { timeout: 22500 });
  assert.match(await ev(() => document.querySelector('.gear-aim')?.textContent), /预计命中 1 个敌人/);
  await shot('extract-aim', 0);
  for (let j = 0; j < 6; ++j) {
    await press('Space');
    await after(718);
    if (await ev(() => r.arsenal.totals.kills)) break;
  }
  await ev(() => r.stopAim());
  await verify();
  const [drop, report] = await ev(() => [
    st.getItems().find((i) => i.source?.nodeId?.startsWith('salvage:')),
    r.arsenal.report,
  ]);
  assert.equal(report.totals.kills, 1, JSON.stringify(report.log));
  assert.equal(drop?.kind, 'apparel');
  assert.equal(drop.location.kind, 'ground');
  assert.equal(drop.apparel.stage, 'defense');
  // Move past a nearer pile to let the shared prompt grant E to the drop.
  const spot = await ev((id) => {
    const target = st.getItem(id).location.position,
      p = r.player.getPosition();
    return {
      prompt: r.search.getPrompt(),
      dist: Math.hypot(target.y - p.y, target.x - p.x),
      heading: Math.atan2(target.y - p.y, target.x - p.x),
      at: r.arsenal.state.clock,
    };
  }, drop.id);
  if (spot.prompt !== 'pickup') {
    await ev((a) => (r.player.facingAngle = a), spot.heading);
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(
        (t) => r.search.getPrompt() === 'pickup' || r.arsenal.state.clock > t,
        spot.at + 620,
        { timeout: 6100 },
      );
    } finally {
      await page.keyboard.up('w');
    }
    await after(130);
  }
  assert.equal(await ev(() => r.search.getPrompt()), 'pickup', JSON.stringify(spot));
  await page.waitForFunction(
    (id) => !!r.devRuntime.scene.getObjectByName('workshop/' + id),
    drop.apparel.definitionId,
    { timeout: 7000 },
  );
  const prompt = await ev(async (drop) => {
    const { outfitIcon, outfitModelId } = await m('systems/outfit/catalog');
    const el = document.querySelector('#loot-search-prompt');
    return [el?.textContent, el?.querySelector('img:not([hidden])')?.getAttribute('src'),
      outfitIcon(outfitModelId(drop)), el?.querySelector('.gear-seal')?.textContent];
  }, drop);
  const grade = ['沾染', '侵染', '深染', '尽染'][drop.apparel.roll.rank];
  assert.match(prompt[0], /拾取[\s\S]+重量/);
  assert.equal(prompt[1], prompt[2]);
  assert.equal(prompt[3], grade);
  await page.keyboard.down('ArrowDown');
  await after(405);
  await page.keyboard.up('ArrowDown');
  await shot('extract-ground');
  await press('e');
  await after(220);
  const picked = await ev((id) => st.getItem(id), drop.id);
  assert.equal(picked.location.kind, 'carried');
  assert.deepEqual(picked.apparel, drop.apparel);
  await verify();
  await ev(() => {
    const dest = r.extraction.extractionPoint.position;
    r.player.getSprite().body.reset(dest.x, dest.y);
  });
  await page.waitForFunction(() => r.search.getPrompt() === 'extract', null, { timeout: 8200 });
  await shot('extract-gate');
  await press('e');
  await page.waitForFunction(() => st.getRun()?.status === 'settled' && !r.frameCommit?.isBlocked());
  await sleep(1450);
  await shot('extract-result');
  assert.deepEqual(await page.locator('#rift-result-panel [data-receipt-page="0"] .gear-seal').allTextContents(), [grade, '沾染']);
  await page.keyboard.press('2');
  await shot('extract-ledger');
  await page.keyboard.press('3');
  await shot('extract-kept');
  const strikes = page.locator('#rift-result-panel [data-receipt-page="2"] .gear-fact b').filter({hasText:'撬棍'});
  assert.ok(await strikes.count() > 0);
  assert.equal(await strikes.first().locator('.gear-seal').textContent(), '沾染');
  const check = await ev((id) => {
    const run = st.getRun();
    return [
      run.outcome,
      run.returnedIds,
      run.gearReport?.totals,
      run.belongings,
      st.getItem(id),
      st.getGearHistory(),
      r.frameCommit?.isBlocked(),
    ];
  }, drop.id);
  assert.equal(check[0], 'extract');
  assert.deepEqual(check[1], [drop.id]);
  assert.equal(check[2].wear, report.totals.wear);
  assert.ok(check[3].some((x) => x.state === 'kept' && x.qualityRank === 1 && x.remaining === 60 - report.totals.wear));
  assert.equal(check[4].location.kind, 'stash');
  assert.deepEqual(check[4].apparel, drop.apparel);
  assert.equal(check[5].byBase[drop.apparel.definitionId].returned, 1);
  assert.ok(!check[6]);
  const fit = await ev(async (id) => {
    const { catalog, armorSlot } = await m('systems/arsenal/catalog');
    const { equipmentLifecycleDefinition: life } = await m('systems/equipment-lifecycle');
    const copy = st.fittingCopy(),
      state = st.getState();
    if (!copy.loadState(state)) throw Error('归来后库存无法重载');
    const item = copy.getItem(id);
    const charges = life(item).offeringCharges;
    const base = item.apparel.definitionId,
      slot = armorSlot(catalog[base]);
    const result = copy.slotOffering(id, 0);
    if (!result.ok) throw Error(result.error);
    let ready;
    for (let i = 0; i < charges; ++i) {
      const k = 'extract-test-' + i,
        pay = () => copy.finishOfferingImpact([id], 1, {}, k);
      const result = pay(),
        replay = pay();
      if (!result.ok || !replay.ok || replay.value.length || copy.getItem(id)?.apparel?.impactCharges !== i + 1)
        throw Error('供奉不一致 ' + i);
      if (i + 1 < charges && copy.prepareApparel(slot, id).ok) throw Error('供奉未满就能穿戴');
      ready = result.value;
    }
    const wear = copy.prepareApparel(slot, id);
    const item2 = copy.getItem(id);
    return {
      wear,
      ready,
      history: copy.getGearHistory().byBase[base],
      charges,
      slot,
      item: item2,
      canReload: copy.fittingCopy().loadState(copy.getState()),
    };
  }, drop.id);
  assert.ok(fit.canReload && fit.wear.ok);
  assert.equal(fit.ready[0].itemId, drop.id);
  assert.equal(fit.item.id, drop.id);
  assert.deepEqual(fit.item.apparel.roll, drop.apparel.roll);
  assert.equal(fit.item.apparel.stage, 'tool');
  assert.equal(fit.item.location.kind, 'carried');
  assert.equal(fit.history.matured, 1);
  console.log(
    '首杀落地、按键拾取、撤离、随身与带回记录、供奉至穿戴通过',
    drop.apparel.definitionId,
    fit.charges,
    '次',
  );
}
