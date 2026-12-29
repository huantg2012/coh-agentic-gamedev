/** Exercise a live player strike with every released model. Each scene is a
 * fresh, isolated expedition. Aim follows an actual patrol, with the normal
 * visibility, movement, contact, pollution, loot and wear rules. */
import assert from 'node:assert/strict';
import { depart } from './field-browser.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const csv = (name) =>
  readFileSync(new URL('../../data/arsenal-' + name + '-bases.csv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split(','));
const groups = new Map();
for (const [id, name] of csv('armor')) {
  if (!groups.has(name)) groups.set(name, []);
  groups.get(name).push(id);
}
export async function checkAllWeapons(api) {
  const { page, ev, shot, size } = api;
  // A development run loads several hundred Vite modules before the first
  // GLB. Keep every network entry for the appearance check below.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(6000));
  const only = process.env.ARSENAL_WEAPONS?.split(',');
  const grade = Number(process.env.ARSENAL_DYE || 1);
  assert([1, 2, 3, 4].includes(grade));
  const published = new Set(readFileSync(new URL('../../data/arsenal-combos.csv', import.meta.url), 'utf8')
    .trim().split(/\r?\n/).slice(1).map(line => line.split(',')[0]));
  const every = csv('weapon').filter(([id]) => published.has(id));
  await size(1180, 809);
  let n = 0;
  for (const [j, [id, type, name]] of every.entries()) {
    if (only && !only.includes(id)) continue;
    // A coprime offset rotates every slot through its seven authorized models.
    const armor = Array.from(groups.values(), (items, i) => items[(j + 3 * i) % items.length]);
    const layout = [id, ...armor].map(id => grade === 1 ? id : { id, grade });
    const { verify, aimEnemy, after } = await depart(api, undefined, [], [], layout);
    const gear = await ev(() => {
      const p = r.arsenal.plan();
      return [
        p?.base,
        p?.mode,
        p?.reach,
        p?.width,
        p?.interval,
        r.arsenal.weapon?.usesRemaining,
        r.combat.getWeaponVisualDefinitionId(),
        r.arsenal.total().condition,
        r.arsenal.weapon.roll.rank,
      ];
    });
    assert.equal(gear[0], id);
    assert.equal(await ev(() => st.getRun().meleeVersion), 2);
    assert.equal(await ev(() => r.arsenal.plan().combo?.index), published.has(id) ? 0 : undefined);
    assert.equal(gear[6], id);
    assert.equal(gear[8], grade - 1);
    assert.equal(gear[5], [60,75,90,110][grade - 1]);
    await page.waitForFunction(
      (id) => {
        const mesh = r.devRuntime?.hands?.scene?.getObjectByName('bar')?.getObjectByName(id);
        return !!mesh && r.arsenal.state.clock >= 200;
      },
      id,
      { timeout: 14000 },
    );
    const appearance = async () => ev(({id,grade}) => {
      const paths = performance.getEntriesByType('resource').map(r => new URL(r.name).pathname);
      const icon = document.querySelector('.rift-weapon-icon');
      return [
        paths.some(p => p.endsWith('/outfit/' + id + '_d' + grade + '.glb')),
        paths.some(p => p.endsWith('/outfit/' + id + '.glb')),
        icon?.querySelector('.gear-mark')?.dataset.rank,
        icon?.querySelector('img')?.src.endsWith('/' + id + '_d' + grade + '.webp'),
      ];
    }, {id,grade});
    const expected = [true, false, String(grade), true];
    assert.deepEqual(await appearance(), expected, id + ' 起手前的实物和武器栏');
    await shot('field-' + id, 20);
    await aimEnemy();
    // A fixed x coordinate may leave us outside the patrol's hearing, and
    // wide obstacles sometimes separate the patrol from the entrance.
    // Use the actual controls to close the gap. The game still owns range,
    // visibility, solid surfaces and the exact moment of contact.
    const ready = () => !!r.combat.visibleStrike(() => true)?.victims?.length;
    for (const key of ['w', 'd', 'w', 'a', 'w']) {
      if (await ev(ready)) break;
      const start = await ev(() => r.arsenal.state.clock);
      await page.keyboard.down(key);
      try {
        await page.waitForFunction(
          (until) => r.arsenal.state.clock > until || !!r.combat.visibleStrike(() => true)?.victims?.length,
          start + (key === 'w' ? 1450 : 390),
          { timeout: 19000 },
        );
      } finally {
        await page.keyboard.up(key);
      }
    }
    await page.waitForFunction(ready, null, { timeout: 6800 });
    // Stop only the outer frame pump immediately after a real contact. The
    // saved state is never written or advanced by the capture helper.
    await ev(() => {
      window.holdAtHit = () => {
        const p = r.combat.getWeaponVisualState();
        if (p.landed && p.plan) {
          window.struck = { id: p.plan.base, at: p.elapsedMs, target: p.plan.contact, seq: p.sequence };
          __game.events.off('postrender', window.holdAtHit);
          __game.loop.sleep();
        }
      };
      __game.events.on('postrender', window.holdAtHit);
    });
    await page.keyboard.press('Space');
    await page.waitForFunction(
      () => !!window.struck || (r.arsenal.totals.swings > 0 && r.combat.phase === 'idle'),
      null,
      { timeout: 12000 },
    );
    const hit = await ev(() => window.struck);
    assert.equal(hit?.id, id, JSON.stringify(await ev(() => r.arsenal.report.log)));
    assert.ok(hit.at >= hit.target && hit.at - hit.target <= 101, JSON.stringify(hit));
    const paid = await ev(() => document.querySelector('.gear-strike:not([hidden])')?.textContent);
    assert.deepEqual(await appearance(), expected, id + ' 命中时的实物和武器栏');
    assert.match(paid ?? '', /命中 ×[1-9].*污染 \+/);
    await shot('impact-' + id, 35);
    await ev(() => __game.loop.wake());
    await after(gear[4] + 90);
    await verify();
    const finish = await ev(() => [
      r.arsenal.weapon?.usesRemaining,
      r.arsenal.totals.swings,
      r.arsenal.totals.wear,
      r.arsenal.totals.hits,
      r.arsenal.report.actions.find((row) => row.receipt === 'strike:1')?.line,
      r.arsenal.report.pollution['gear-hit'],
      r.arsenal.totals.kills,
    ]);
    assert.deepEqual(finish.slice(0, 3), [gear[5] - 1, 1, 1]);
    assert.ok(finish[3] >= 1 && finish[5] > 0, JSON.stringify(finish));
    // For the second swing, face away from the patrol. Never remove a body,
    // force the attack to miss, or patch the inventory. Capture the follow-through
    // after the contact point, including the return sweep of a two-sided weapon.
    await ev(() => {
      r.stopAim();
      const turnAway = () => {
        const p = r.player.getPosition(),
          e = [...r.combat.enemies.values()].find((x) => x.alive);
        if (!e) return;
        const v = e.view.getPosition();
        r.player.facingAngle = Math.atan2(p.y - v.y, p.x - v.x);
      };
      turnAway();
      r.events.on('preupdate', turnAway);
      const capture = () => {
        const p = r.combat.getWeaponVisualState();
        if (p.sequence !== 2 || !p.plan || p.elapsedMs < p.plan.contact + (p.plan.interval - p.plan.contact) * 0.12)
          return;
        window.missed = {
          id: p.plan.base,
          landed: p.landed,
          at: p.elapsedMs,
          message: document.querySelector('.gear-strike:not([hidden])')?.textContent,
        };
        __game.events.off('postrender', capture);
        __game.loop.sleep();
      };
      __game.events.on('postrender', capture);
    });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !!window.missed, null, { timeout: 12500 });
    const miss = await ev(() => window.missed);
    assert.equal(miss?.id, id);
    assert.equal(miss.landed, false, id);
    assert.match(miss.message ?? '', /挥空 · 未扣耐久/);
    await shot('miss-' + id, 30);
    await ev(() => __game.loop.wake());
    await after(gear[4] + 80);
    await verify();
    const again = await ev(() => [
      r.arsenal.weapon?.usesRemaining,
      r.arsenal.totals.swings,
      r.arsenal.totals.wear,
      r.arsenal.totals.hits,
      r.arsenal.report.pollution['gear-hit'],
      r.arsenal.report.actions.find((row) => row.receipt === 'strike:2')?.line,
    ]);
    assert.deepEqual(again, [gear[5] - 1, 2, 1, finish[3], finish[5], '挥空 · 未扣耐久']);
    assert.deepEqual(await appearance(), expected, id + ' 挥空后的实物和武器栏');
    if (process.env.ARSENAL_PROOFS) {
      const record = { id, type, name, armor, grade, interval: gear[4], hit, miss, line: finish[4], wear: again[2] };
      writeFileSync(join(process.env.ARSENAL_PROOFS, 'sortie-' + id + '.json'), JSON.stringify(record, null, 2));
    }
    n++;
    console.log(type, name, '接触', Math.round(hit.at), 'ms', finish[4], '再挥空', Math.round(miss.at), 'ms');
  }
  assert.equal(n, only?.length ?? 18);
}
