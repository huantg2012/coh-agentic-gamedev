import assert from 'node:assert/strict';
import { depart } from './field-browser.mjs';

export async function checkFocus(api) {
  const { ev, page, size } = api;
  const shot = (name) => api.shot(name, 0, '[data-crystal=first-person]');
  await size(1320, 922);
  const { after, verify, walk } = await depart(api, undefined, [], [], ['long_spear', 'coat_pilot', 'hand_suede']);
  await after(260);
  const read = () =>
    ev(() => {
      const f = r.crystal.focus,
        p = r.player.getPosition();
      const id = f.lock.id,
        target = f.subjects.get(id),
        pos = target?.position;
      const yaw = r.player.getFacingAngle(),
        delta = pos && Math.atan2(pos.y - p.y, pos.x - p.x) - yaw;
      return {
        count: f.lock.count,
        id,
        yaw,
        error: pos && Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))),
        distance: pos && Math.hypot(pos.x - p.x, pos.y - p.y),
        hp: r.combat.getEnemyHealth(id),
        marker: document.querySelector('.battle-target:not([hidden])')?.dataset.target,
        hud: document.querySelector('.battle-hud')?.innerText,
        bag: document.querySelector('#rift-hud-burden kbd')?.textContent,
        opening: window.p.isOpen(),
      };
    });
  const key = async (k, ms = 130) => {
    await page.keyboard.press(k);
    await after(ms);
    return read();
  };
  // Hold the completed frame for screenshots only. The detector reads the
  // rendered result and cannot advance or inject an attack.
  const strike = async (name, selector) => {
    await ev((selector) => {
      window.blow = null;
      const capture = () => {
        const hit = document.querySelector(selector);
        if (!hit) return;
        window.blow = {
          id: hit.dataset.target,
          value: hit.querySelector('.battle-value').textContent,
          label: hit.querySelector('.battle-type')?.textContent,
        };
        __game.events.off('postrender', capture);
        __game.loop.sleep();
      };
      __game.events.on('postrender', capture);
    }, selector);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !!window.blow, null, {timeout: 10000});
    await shot(name);
    return ev(() => window.blow);
  };
  const resume = () => ev(() => __game.loop.wake());
  await page.waitForSelector('.battle-hint');
  const locked = await key('c', 320);
  console.log('lock', locked);
  assert.ok(locked.id && locked.marker === locked.id && locked.count === 1 && !locked.opening);
  assert.equal(locked.bag, 'B');
  assert.ok(locked.error < 0.11);
  await shot('lock');
  assert.equal((await strike('miss', '.battle-result[data-kind=miss]')).value, 'MISS');
  await resume();
  assert.equal(await ev(() => r.arsenal.weapon.usesRemaining), 60);
  await page.waitForFunction(() => r.combat.phase === 'idle');
  const single = await key('Tab');
  assert.ok(!single.opening && single.id === locked.id && single.hud.includes('没有其他可见目标'));
  await walk('d', 140);
  const moved = await read();
  console.log('strafe', moved);
  assert.equal(moved.id, locked.id);
  assert.ok(moved.error < 0.17);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => r.combat.visibleStrike((p) => r.visibilityAt(p) > 0)?.victims?.length, null, {
      timeout: 17500,
    });
  } finally {
    await page.keyboard.up('w');
  }
  const before = await read();
  console.log('in range', before);
  assert.equal(before.id, locked.id);
  const hit = await strike('hit', '.battle-result[data-kind=hit]');
  const struck = await read();
  console.log('strike', hit, struck);
  assert.equal(hit?.id, locked.id);
  assert.match(hit.label, /刺击/);
  assert.ok(Number(hit.value) > 0 && before.hp - struck.hp === Number(hit.value));
  assert.equal(await ev(() => r.arsenal.weapon.usesRemaining), 59);
  await resume();
  await after(110);
  assert.equal((await key('b')).opening, true);
  assert.equal((await read()).id, undefined);
  await key('Escape', 250);
  await page.waitForFunction(() => r.combat.phase === 'idle' && !p.isOpen());
  assert.equal((await key('c')).id, locked.id);
  await strike('kill', '.battle-result[data-killed]');
  const down = await read();
  assert.equal(down.id, undefined);
  assert.equal(down.marker, undefined);
  assert.match(down.hud, /刺击 · 击杀/);
  await resume();
  await after(1120);
  await verify();
  // Set up a second starting point facing the two real cache guards. The
  // simulation still controls movement, light, obstacles, AI and selection.
  await ev(async () => {
    const { hasLineOfSight } = await m('utils/grid-raycast');
    const { bodyHasSupport } = await m('systems/ai/physical-grid');
    const [a, b] = ['ENM_INF_02', 'ENM_INF_03'].map((id) => r.ai.getEnemyById(id).getPosition());
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2,
      angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    for (const d of [108, 88, 70])
      for (let i = 0; i < 32; i++) {
        const t = angle + (i % 2) * Math.PI + ((Math.round(i / 2) * Math.PI) / 16) * (i % 4 < 2 ? 1 : -1);
        const p = { x: x + Math.cos(t) * d, y: y + Math.sin(t) * d };
        if (
          !bodyHasSupport(r.formFloorGrid, p, 12, 12) ||
          ![a, b].every((e) => hasLineOfSight(r.combat.occluders, p, e))
        )
          continue;
        r.player.getSprite().body.reset(p.x, p.y);
        r.player.facingAngle = Math.atan2(y - p.y, x - p.x);
        r.crystal.pitch = -0.16;
        return;
      }
    throw Error('Could not find an open approach');
  });
  await after(180);
  console.log('guards', await read());
  await page.waitForFunction(() => r.crystal.focus.lock.count > 1, null, { timeout: 5700 });
  await page.mouse.click(670, 460, { button: 'middle' });
  await after(130);
  const a = await read();
  console.log('first', a);
  assert.ok(a.id && a.count >= 2);
  await shot('guards');
  const b = await key('Tab');
  console.log('second', b);
  assert.ok(b.id && b.id !== a.id && b.marker === b.id && !b.opening);
  assert.equal((await key('Shift+Tab')).id, a.id);
  await page.keyboard.down('Tab');
  assert.equal((await key('c')).id, undefined);
  await page.keyboard.down('Tab'); // OS auto-repeat after release must not open inventory.
  await after(120);
  assert.equal((await read()).opening, false);
  await page.keyboard.up('Tab');
  assert.equal((await key('Tab')).opening, true);
  await verify();
  console.log('锁定、跟随、实伤、挥空、双向切换、解锁和背包通过');
}
