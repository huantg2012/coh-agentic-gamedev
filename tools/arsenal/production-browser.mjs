/** From the title screen, in a fresh browser context. No game internals, fixtures,
 * modified clocks, direct input dispatch or injected items. Also runs on dist. */
import assert from 'node:assert/strict';

/** Replay a checkpoint made by checkRun in a second origin serving dist.
 * Only the isolated save is transferred. Observe the HUD and fetched files
 * without exposing game objects or changing time in the production build. */
export async function replayBrokenWeapon({ page, ev, shot }, base, [key, data]) {
  const saved = JSON.parse(data);
  const combat = saved.riftCheckpoint.state.combat;
  const weapon = combat.plan.start.weapon;
  const file = '/outfit/' + weapon.definitionId + '_d' + (weapon.roll.rank + 1) + '.glb';
  const url = new URL('index.html', base).href;
  assert.notEqual(new URL(page.url()).origin, new URL(url).origin);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await ev(([k, v]) => localStorage.setItem(k, v), [key, data]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const resume = page.getByText('继续游戏', { exact: true }).first();
  await resume.waitFor({ timeout: 45000 });
  await ev(() => {
    performance.setResourceTimingBufferSize(2048);
    const events = new MutationObserver(() => {
      if (!document.querySelector('[data-hand-focus="attack"]')) return;
      window.firstSwingFiles = performance.getEntriesByType('resource')
        .filter(e => e.responseEnd > 0).map(e => new URL(e.name).pathname);
      events.disconnect();
    });
    events.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-hand-focus'] });
  });
  await resume.click();
  await page.waitForFunction(() => !!window.firstSwingFiles, null, { timeout: 70000 });
  await shot('replayed-strike', 0);
  const loaded = await ev(() => window.firstSwingFiles);
  assert.deepEqual(loaded.filter(p => p.startsWith('/outfit/' + weapon.definitionId) && p.endsWith('.glb')), [file]);
  await page.waitForFunction(([k, t]) => {
    const state = JSON.parse(localStorage.getItem(k)).riftCheckpoint?.state.combat;
    return state?.field.clock > t + 1200 && state.phase === 'idle';
  }, [key, combat.field.clock], { timeout: 35000 });
  const after = await ev(k => JSON.parse(localStorage.getItem(k)), key);
  assert.equal(after.inventory.equipment.weaponId, null);
  assert.ok(after.inventory.run.actionReceipts['strike:1'].broken);
  assert.deepEqual(after.inventory.run.actionReceipts, saved.inventory.run.actionReceipts);
  assert.equal(after.riftCheckpoint.state.combat.field.report.totals.wear, combat.field.report.totals.wear);
  assert.equal(await page.locator('[data-hand-focus="attack"]').count(), 0);
  console.log('正式包已在末击首帧前加载', file, '收招后无重复损耗与结算。');
}

export async function checkCold(api, engage = false) {
  const { page, ev, goto, wait, click, size, shot, sleep } = api;
  const text = (s) => page.getByText(s, { exact: true }).first().click({ timeout: 48000 });
  const until = (s, timeout = 46000) =>
    page.waitForFunction((s) => document.body.innerText.includes(s), s, { timeout });
  const key = async (k) => {
    await page.keyboard.press(k, { delay: 142 });
    await sleep(168);
  };
  // Reading the saved bytes, rather than the loaded scene, exercises durable
  // item identity and receipts independently of the camera or renderer.
  const snapshot = () =>
    ev(() => {
      const save = JSON.parse(localStorage.getItem('coh-save-v1'));
      const { inventory: i, riftCheckpoint: ck } = save;
      const f = ck?.state.combat.field;
      const held = i.items.find((x) => x.id === i.equipment.weaponId);
      return {
        seed: i.run?.dropPlan?.runSeed,
        version: i.run?.arsenalVersion,
        melee: i.run?.meleeVersion,
        runId: i.run?.id,
        stage: i.run?.status,
        clock: f?.clock,
        fieldVersion: f?.version,
        totals: f?.report.totals,
        paid: f?.report.pollution['gear-hit'],
        receipts: i.run?.actionReceipts,
        held: held?.weapon,
        found: i.items.filter((x) => x.source?.nodeId?.startsWith('salvage:')),
        story: i.gearHistory,
        reveals: i.run?.gearReveals,
      };
    });
  const tickPast = (t, timeout = 28000) =>
    page.waitForFunction(
      (t) => (JSON.parse(localStorage.getItem('coh-save-v1'))?.riftCheckpoint?.state.combat.field?.clock ?? -1) > t,
      t,
      { timeout },
    );
  await size(1380, 904);
  const sounds = new Set();
  const resources = response => {
    const path = new URL(response.url()).pathname;
    const key = path.match(/\/(sfx-(?:melee|inspect|gear-reveal)-[\w-]+)\.(?:mp3|ogg)$/)?.[1];
    if (key && response.ok()) sounds.add(key);
  };
  page.on('response', resources);
  await goto('index.html');
  assert.equal(await ev(() => localStorage.getItem('coh-save-v1')), null);
  await text('新游戏');
  await until('坐下');
  await sleep(1390);
  await page.keyboard.down('a');
  try {
    await until('踏入裂隙', 20300);
  } finally {
    await page.keyboard.up('a');
  }
  await key('e');
  await wait('[data-departure-grade=low]');
  await click('[data-departure-grade=low]');
  await wait('[data-prepare-action=next]');
  await click('[data-prepare-action=next]');
  await wait('[data-prepare-action=depart]');
  await wait('.fit-display[data-ready]', 35000);
  await until('回响');
  await shot('fresh-depart', 550);
  await click('[data-prepare-action=depart]');
  await tickPast(150, 90000);
  const first = await snapshot();
  assert.equal(first.version, 8);
  assert.equal(first.melee, 2);
  page.off('response', resources);
  assert.equal(sounds.size, 18, [...sounds].join(', '));
  assert.equal(first.fieldVersion, 8);
  assert.equal(first.held?.definitionId, 'crowbar');
  assert.equal(first.held.roll?.origin, 'relief');
  assert.equal(first.held.usesRemaining, 60);
  assert.equal(first.totals.swings, 0);
  await shot('fresh-field', 255);
  const weapon = page.locator('#rift-hud-tools [data-slot-id=weapon]');
  assert.ok(await weapon.locator('.gear-mark[data-rank="1"]').isVisible());
  assert.match(await weapon.getAttribute('aria-label'), /撬棍，沾染，.*耐久/);
  const sightHud = page.locator('#rift-hud-sight');
  assert(await sightHud.isVisible());
  assert.match(await sightHud.innerText(), /视距\s*\d+\.\d 米/);
  // Being hit intentionally closes the bag. Inspect an empty kit in the
  // starting area before a noisy attack calls in the nearest patrol.
  async function inspectFieldKit() {
    await key('Tab');
    await wait('.inventory-field-gear:not([hidden])', 2600);
    const strip = page.locator('.inventory-field-gear');
    const kit = strip.locator('button[data-gear-id^="kit:"]');
    assert.equal(await kit.count(), 9);
    assert(await strip.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'starter kit overflow');
    assert(await page.locator('.inventory-physiology').evaluate(el =>
      el.scrollWidth <= el.clientWidth + 1 && [...el.querySelectorAll('dd')].every(dd => dd.scrollWidth <= dd.clientWidth + 1)));
    const sight = page.locator('.inventory-physiology [data-physiology="sight"]');
    assert.match(await sight.locator('dt').innerText(), /当前正前方视距/);
    assert.match(await sight.locator('dd').innerText(), /^\d+\.\d 米$/);
    const patrol = page.locator('[data-physiology="patrol"]');
    assert.equal(await patrol.locator('dt').innerText(), '巡逻兵正面视距（示例）');
    assert.equal(await patrol.locator('.inventory-physiology-value').innerText(), '5.8 米');
    assert.ok(await page.locator('[data-physiology="detection"]').isHidden());
    assert.match(await page.locator('.inventory-patrol-note').innerText(), /未追击.*无遮挡.*响声/);
    if (!engage) {
      // With an empty bag the gear row owns the cursor from the start. Ensure
      // that the read-only weapon text is reachable without a mouse or a drop.
      const beforeInspect = await snapshot();
      const press = k => page.keyboard.press(k);
      await press('ArrowUp');
      const weaponId = await strip.locator('button:focus').getAttribute('data-gear-id');
      assert.equal(weaponId, beforeInspect.held.id);
      await press('Enter');
      const open = page.locator('.inventory-explanation[open] summary:focus');
      assert.equal(await open.innerText(), '连续出招');
      await press('End');
      await page.keyboard.down('Space');
      await page.keyboard.down('Space');
      await page.keyboard.up('Space');
      assert.equal(await open.innerText(), '异化征兆与应对');
      await press('ArrowLeft');
      assert.equal(await strip.locator('button:focus').getAttribute('data-gear-id'), weaponId);
      await press('ArrowLeft');
      assert.equal(await strip.locator('button:focus').getAttribute('data-gear-id'), 'kit:lantern');
      const inspected = await snapshot();
      assert.deepEqual(inspected.held, beforeInspect.held);
      assert.equal(inspected.totals.swings, beforeInspect.totals.swings);
    }
    await click('button[data-gear-id="kit:lantern"]');
    await wait('.inventory-detail[data-item-id="kit:lantern"]');
    assert.equal(await page.locator('.inventory-detail h3').innerText(), '守灯人提灯');
    assert.equal(await page.locator('.inventory-actions button:enabled').count(),0);
    await shot('fresh-carry', 196);
    await key('Tab');
    await page.locator('.inventory-field-gear:visible').waitFor({ state: 'hidden' });
  }
  if (!engage) await inspectFieldKit();
  const beforeAttack = await snapshot();
  const feedback = page.waitForFunction(() =>
    document.querySelector('.battle-result[data-kind=hit],.battle-result[data-kind=miss]')?.dataset.kind);
  await key('Space');
  const kind = await (await feedback).jsonValue();
  await tickPast(beforeAttack.clock + 890);
  const swung = await snapshot();
  assert.equal(swung.totals.swings, 1);
  assert.equal(swung.held.usesRemaining, 60 - swung.totals.wear);
  assert.equal(swung.totals.wear, Number(swung.totals.hits > 0));
  assert.equal(kind, swung.totals.wear ? 'hit' : 'miss');
  if (!swung.totals.wear) {
    assert.match(await ev(() => document.querySelector('.gear-strike')?.textContent ?? ''), /挥空 · 未扣耐久/);
  }
  await shot('fresh-strike', 0);
  if (engage) await fight(api, snapshot, key, tickPast);
  else {
    // Three distinct taps from a stock loadout. Check the durable result
    // without relying on game globals or a particular patrol location.
    await tickPast(swung.clock + 360);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Space');
    await page.waitForFunction(() => {
      const c = JSON.parse(localStorage.getItem('coh-save-v1'))?.riftCheckpoint?.state.combat;
      return c?.field?.report.totals.swings >= 4 && c.phase === 'idle';
    }, null, { timeout: 35000 });
    const series = await snapshot();
    assert.equal(series.totals.swings, 4);
    assert.equal(series.held.usesRemaining, 60 - series.totals.wear);
    assert.equal(series.totals.contacts, series.totals.wear);
  }
  if (engage) await inspectFieldKit();
  await key('Escape');
  const pause = page.locator('.pause-menu-panel');
  await pause.waitFor();
  if (!engage) {
    const pausedAt = (await snapshot()).clock;
    await sleep(290);
    await page.keyboard.down('Escape');
    await pause.waitFor({ state: 'hidden' });
    await sleep(350);
    await page.keyboard.down('Escape'); // same key held down, OS repeat
    await page.keyboard.up('Escape');
    await sleep(180);
    assert.equal(await pause.isVisible(), false, '长按 Esc 关闭菜单后不应再次暂停');
    await tickPast(pausedAt + 300);
    await key('Escape');
    await pause.waitFor();
  }
  const frozen = await snapshot();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await text('继续游戏');
  await tickPast(frozen.clock + 680, 79000);
  const again = await snapshot();
  for (const field of ['runId', 'melee', 'held', 'receipts', 'paid', 'reveals', 'found', 'story'])
    assert.deepEqual(again[field], frozen[field], field);
  for (const field of ['swings', 'hits', 'wear', 'kills'])
    assert.equal(again.totals[field], frozen.totals[field], field);
  await shot('fresh-resumed', 80);
  assert(await sightHud.isVisible());
  assert.match(await sightHud.innerText(), /视距\s*\d+\.\d 米/);
  console.log(
    '新游戏、低污、补发、击打、随身物件与冷续通过',
    again.held.usesRemaining,
    '耐久，',
    again.totals.hits,
    '命中，',
    again.found.map((x) => x.apparel?.definitionId),
  );
}

/** Opt-in live encounter. Read the ordinary saved heading, turn with the arrow
 * keys and only swing when the visible reticle offers an attack. */
async function fight({ page, ev, shot, sleep }, snapshot, key, tickPast) {
  const closest = () =>
    ev(() => {
      const { ai, combat, player } = JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint.state;
      const lock = document.querySelector('.battle-target:not([hidden])')?.dataset.target;
      const target = ai.enemies
        .filter((e) => (!lock || e.id === lock) && combat.enemies.some((c) => c.id === e.id))
        .map((e) => {
          const dx = e.entity.position.x - player.position.x,
            dy = e.entity.position.y - player.position.y;
          const turn = Math.atan2(dy, dx) - player.facingAngle;
          return { dist: Math.hypot(dx, dy), turn: Math.atan2(Math.sin(turn), Math.cos(turn)) };
        })
        .sort((a, b) => a.dist - b.dist)[0];
      return {
        target,
        at: combat.field.clock,
        hp: combat.health,
        aim: document.querySelector('.gear-aim:not([hidden])')?.innerText,
        phase: combat.phase,
      };
    });
  const initial = await snapshot();
  let aimed = false;
  for (let step = 0; step < 27; step++) {
    const saved = await snapshot();
    if (saved.totals.kills) break;
    const { target, at, hp, aim } = await closest();
    if (!target || at > initial.clock + 20000)
      throw Error('无可达的近敌 ' + JSON.stringify({ target, at, hp, seed: saved.seed }));
    if (!aim && await page.locator('.battle-action:visible').count() &&
        !(await page.locator('.battle-target:visible').count())) {
      await key('c');
      if (await page.locator('.battle-target:visible').count()) await shot('fresh-lock', 0);
      continue;
    }
    if (aim) {
      assert.match(aim, /预计命中 \d+ 个敌人.*污染 \+/);
      if (!aimed) {
        aimed = true;
        await shot('fresh-aim', 0);
      }
      await key('Space');
      await tickPast(at + 700);
    } else {
      const action =
        Math.abs(target.turn) > 0.39 ? (target.turn < 0 ? 'ArrowLeft' : 'ArrowRight') : target.dist > 40 ? 'w' : null;
      if (action) {
        await page.keyboard.down(action);
        try {
          await sleep(action === 'w' ? 262 : Math.min(405, Math.round(Math.abs(target.turn) * 315)));
        } finally {
          await page.keyboard.up(action);
        }
      }
      await tickPast(at + 200);
    }
  }
  const down = await snapshot();
  assert.equal(down.totals.kills, 1, JSON.stringify(down.totals));
  assert.ok(aimed);
  assert.ok(down.paid > 0);
  assert.equal(down.held.usesRemaining, 60 - down.totals.wear);
  const drop = down.found[0];
  assert.equal(drop?.kind, 'apparel');
  assert.equal(drop.apparel.stage, 'defense');
  assert.equal(drop.location.kind, 'ground');
  assert.equal(down.reveals[0]?.base, drop.apparel.definitionId);
  // A pile often wins the E key at the starting point. Approach until the
  // actual prompt says pickup, then stop before pressing E.
  const canPick = () =>
    document.querySelector('#loot-search-prompt:not([hidden]) .prompt-action')?.textContent === '拾取';
  for (let i = 0; i < 8 && !(await ev(canPick)); i++) {
    const { at, turn } = await ev((p) => {
      const { player, combat } = JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint.state;
      const a = Math.atan2(p.y - player.position.y, p.x - player.position.x) - player.facingAngle;
      return { at: combat.field.clock, turn: Math.atan2(Math.sin(a), Math.cos(a)) };
    }, drop.location.position);
    const k = Math.abs(turn) > 0.38 ? (turn < 0 ? 'ArrowLeft' : 'ArrowRight') : 'w';
    await page.keyboard.down(k);
    try {
      await page
        .waitForFunction(canPick, null, { timeout: k === 'w' ? 302 : Math.min(520, Math.abs(turn) * 343) })
        .catch(() => {});
    } finally {
      await page.keyboard.up(k);
    }
    await tickPast(at + 220);
  }
  assert.ok(await ev(canPick), '靠近后未获拾取提示');
  await shot('fresh-salvage', 80);
  const near = await snapshot();
  const rank = drop.apparel.roll.rank + 1;
  const record = near.story.byBase[drop.apparel.definitionId];
  assert.equal(record.seen, 1);
  assert.equal(record.byGrade[rank].seen, 1);
  assert.equal(record.byGrade[rank].taken, 0);
  assert.equal(await page.locator('#loot-search-prompt .gear-seal').textContent(), ['沾染', '侵染', '深染', '尽染'][rank - 1]);
  await key('e');
  await tickPast(near.clock + 505);
  const taken = await snapshot();
  assert.equal(taken.found[0]?.location.kind, 'carried', JSON.stringify(taken.found));
  assert.equal(taken.story.byBase[drop.apparel.definitionId].byGrade[rank].taken, 1);
  assert.deepEqual(taken.found[0]?.apparel, drop.apparel);
  console.log('实战获得', drop.apparel.definitionId, down.totals.hits, '命中，污染 +', down.paid);
}
