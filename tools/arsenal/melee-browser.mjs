/** An audited map, actual pointer lock, Space, combat, saves and live near pass.
 * Only initial equipment and aim are supplied. No target, combat timer, AI or
 * control method is replaced. All saves belong to the disposable context. */
import assert from 'node:assert/strict';
import { depart, restore } from './field-browser.mjs';

export async function checkMelee(api) {
  const { ev, page, shot, size } = api;
  await size(1210, 842);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { aimEnemy, after, verify } = await depart(api, undefined, [], [], ['short_knife', 'coat_pilot', 'hand_suede']);
  await after(400);
  await ev(() => {
    window.beats = [];
    window.study = [];
    window.reading = () => {
      const p = r.devPresentation.player;
      return {
        now: Math.round(r.arsenal.state.clock), safe: p.resting, hp: p.hp, pos: p.position,
        phase: p.attack.phase, touches: r.arsenal.totals.contacts, attacks: r.arsenal.totals.swings,
        enemies: r.devPresentation.enemies.map(e => [e.state, e.attack.phase, e.hp,
          Math.round(Math.hypot(e.position.x - p.position.x, e.position.y - p.position.y))]),
        light: r.devRuntime.hands.lamp.light.distance,
      };
    };
    __game.events.on('postrender', () => {
      const p = r.combat.getWeaponVisualState(), c = p.plan?.combo;
      if (c) {
        if (beats.length < p.sequence) beats.push({ index: c.index, from: c.from, seq: p.sequence, motion: 0 });
        const last = beats.at(-1);
        last.motion = Math.max(last.motion, r.devRuntime.hands.eye.position.length());
        if (p.elapsedMs >= p.windupMs) last.hit = p.landed;
      }
      const s = reading();
      if (study.at(-1)?.safe !== s.safe) study.push(s);
    });
  });
  const settle = async n => {
    await page.waitForFunction(n => beats.length >= n && r.combat.phase === 'idle', n, { timeout: 35000 });
    await after(80);
    await verify();
  };
  console.log('spawn', await ev(() => reading()));
  await page.keyboard.press('Space');
  await settle(1);
  // The first press acquires pointer lock without an involuntary strike.
  const rect = await ev(() => r.crystal.canvas.getBoundingClientRect().toJSON());
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.waitForFunction(() => r.crystal.locked);
  await after(75);
  assert.equal(await ev(() => r.arsenal.totals.swings), 1);
  await page.mouse.dblclick(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await settle(3);
  assert.deepEqual(await ev(() => beats.map(b => b.index)), [0, 0, 1]);
  await ev(() => document.exitPointerLock());
  await aimEnemy();
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => r.combat.visibleStrike(() => true)?.victims?.length > 0, null, { timeout: 22000 });
  } finally {
    await page.keyboard.up('w');
  }
  await ev(() => {
    const capture = () => {
      const p = r.combat.getWeaponVisualState();
      if (p.sequence === 6 && p.plan && p.elapsedMs >= p.windupMs) {
        window.third = { landed: p.landed, index: p.plan.combo.index, events: r.devPresentation.events.slice(-3) };
        __game.events.off('postrender', capture);
        __game.loop.sleep();
      }
    };
    __game.events.on('postrender', capture);
  });
  for (let i = 0; i < 3; i++) await page.keyboard.press('Space');
  await page.waitForFunction(() => !!window.third, null, { timeout: 26000 });
  await shot('melee-third', 5);
  const beats = await ev(() => window.beats);
  console.log('beats', beats.map(b => [b.index + 1, !!b.hit, b.motion.toFixed(3)]));
  assert.deepEqual(beats.map(b => b.index), [0, 0, 1, 0, 1, 2]);
  assert.ok(beats.slice(3).some(b => b.hit));
  assert.ok(beats.every(x => x.motion > .02));
  await ev(() => __game.loop.wake());
  await settle(6);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => beats.length >= 10);
  await page.keyboard.up('Space');
  await settle(10);
  assert.deepEqual(await ev(() => beats.slice(6, 10).map(b => b.index)), [0, 1, 2, 0]);
  await ev(() => r.stopAim());
  console.log('after combat', await ev(() => [reading(), Object.keys(saves)]));
  // A safe player with no input draws the weapon into the lantern beam.
  await page.waitForFunction(() => reading().light > 2.68 || r.arsenal.state.clock > 40000, null, { timeout: 180000 });
  console.log('inspection', await ev(() => [reading(), study.map(s => [s.now, s.safe])]));
  const before = await ev(() => reading());
  assert.ok(before.light > 2.68 && before.safe);
  await shot('melee-inspect', 135);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => reading().light < 1.45 && r.combat.phase !== 'idle');
  assert.equal(await ev(() => reading().attacks), before.attacks + 1);
  await settle(before.attacks + 1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => r.devRuntime.reduceMotion.matches);
  await page.keyboard.press('Space');
  await settle(before.attacks + 2);
  assert.equal(await ev(() => beats.at(-1).motion), 0);
  await page.emulateMedia({ reducedMotion: null });
  const saves = await ev(() => window.saves);
  for (const pick of ['combo-2', 'combo-3']) {
    assert.ok(saves[pick], Object.keys(saves).join(','));
    const c = JSON.parse(saves[pick][1]).riftCheckpoint.state.combat;
    assert.equal(c.plan.combo.index + 1, Number(pick.at(-1)));
    const result = await restore(api, saves, pick);
    assert.equal(result.seq, c.attackSequence);
  }
  console.log('真实点击、三击、连续出招、检视抢断、减少动态效果和二三击恢复通过。');
}
