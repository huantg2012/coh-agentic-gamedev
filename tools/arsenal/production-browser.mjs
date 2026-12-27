/** From the title screen, in a fresh browser context. No game internals, fixtures,
 * modified clocks, direct input dispatch or injected items. Also runs on dist. */
import assert from 'node:assert/strict';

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
    const key = path.match(/\/(sfx-(?:melee|inspect)-[\w-]+)\.(?:mp3|ogg)$/)?.[1];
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
  assert.equal(sounds.size, 14, [...sounds].join(', '));
  assert.equal(first.fieldVersion, 8);
  assert.equal(first.held?.definitionId, 'crowbar');
  assert.equal(first.held.roll?.origin, 'relief');
  assert.equal(first.held.usesRemaining, 60);
  assert.equal(first.totals.swings, 0);
  await shot('fresh-field', 255);
  const feedback = page.waitForFunction(() =>
    document.querySelector('.battle-result[data-kind=hit],.battle-result[data-kind=miss]')?.dataset.kind);
  await key('Space');
  const kind = await (await feedback).jsonValue();
  await tickPast(first.clock + 890);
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
  await key('Tab');
  await wait('.inventory-field-gear:not([hidden])');
  await shot('fresh-carry', 196);
  await key('Tab');
  await key('Escape');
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
      assert.match(aim, /预计命中 ×\d+.*污染 \+/);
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
  assert.equal(down.story.byBase[drop.apparel.definitionId]?.seen, 1);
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
  await key('e');
  await tickPast(near.clock + 505);
  const taken = await snapshot();
  assert.equal(taken.found[0]?.location.kind, 'carried', JSON.stringify(taken.found));
  assert.deepEqual(taken.found[0]?.apparel, drop.apparel);
  console.log('实战获得', drop.apparel.definitionId, down.totals.hits, '命中，污染 +', down.paid);
}
