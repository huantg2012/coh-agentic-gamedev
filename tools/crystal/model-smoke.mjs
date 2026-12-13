// Isolated Chrome profile, main menu > purification > regular crystal departure.
import assert from 'node:assert/strict';
import { withRift } from './browser.mjs';

await withRift('low', async (page) => {
  const capture = async (name) => {
    if (process.env.CAPTURE_DIR)
      await page.screenshot({ path: process.env.CAPTURE_DIR + '/model-' + name + '.jpg', quality: 93 });
  };
  await page.waitForTimeout(450);
  await capture('idle');
  const setup = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene'),
      r = s.devRuntime,
      f = s.devPresentation;
    const hands = r.hands;
    const check = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
    check(
      hands.bar.visible &&
        hands.lamp.cage.getWorldPosition(hands.lamp.root.position.clone()).y <
          hands.leftArm.anchor.position.y,
      'lantern not suspended',
    );
    const initial = hands.lamp.cage.rotation.x;
    hands.update(f, 3, 1);
    check(hands.lamp.cage.rotation.x !== initial, 'no swing on walk');
    hands.update(f, 0, 0);
    // Hold world physics still. Step the real combat clock below, not a mock pose.
    s.scene.pause();
    const draw = () => {
      s.syncDevPresentation();
      r.update(s.devElapsedMs, false);
      r.afterUpdate();
    };
    let elapsed = 0;
    const tick = (ms) => {
      while (ms > 0) {
        const dt = Math.min(10, ms);
        s.devElapsedMs += dt;
        s.combat.update(dt);
        elapsed += dt;
        ms -= dt;
      }
      draw();
    };
    window.stepStroke = (next) => {
      check(next >= elapsed, 'backwards');
      tick(next - elapsed);
      const hand = hands.rightArm.anchor;
      const head = hands.bar.children[0]
        .localToWorld(new hand.position.constructor(-0.451, 1.172, 0))
        .project(hands.eye);
      return {
        head: head.x,
        height: head.y,
        grip: [
          hand.position.x,
          hand.position.y - 0.009 * Math.sin(f.elapsedMs * 0.001 * 1.6),
          hand.position.z,
        ],
        arm: hand.quaternion.toArray(),
        phase: f.player.attack.phase,
        held: f.player.attack.contactRemainingMs,
      };
    };
    window.fixture = { s, r, f, draw, tick, check };
    s.combat.requestPlayerAttack();
    return f.player.weaponDefinitionId;
  });
  assert(setup);
  const states = {};
  for (const t of [0, 55, 110, 119, 120, 135, 150, 165, 179, 180, 219, 280, 350, 399, 400, 500]) {
    states[t] = await page.evaluate((t) => window.stepStroke(t), t);
    if ([110, 135, 150, 165, 219, 350].includes(t)) await capture('stroke-' + t);
  }
  const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  for (const t of [120, 180, 400]) {
    assert(distance(states[t - 1].grip, states[t].grip) < 0.05, 'wrist pop');
    assert(distance(states[t - 1].arm, states[t].arm) < 0.05, 'rotation pop');
  }
  assert(distance(states[0].grip, states[400].grip) < 1e-6, 'rest pose');
  console.log([120, 150, 180].map((t) => states[t].head));
  // The new arc starts over the right shoulder. Project a point on the
  // actual geometry rather than the old unscaled group-space proxy.
  assert(
    states[120].head > 0.9 &&
      Math.hypot(states[150].head, states[150].height) < 0.06 &&
      states[180].head < -0.38,
  );
  assert(states[135].head > states[150].head && states[150].head > states[165].head);
  const enemy = await page.evaluate(() => {
    const { s, r, f, draw, check } = window.fixture;
    for (const e of [...f.enemies].reverse()) {
      const p = e.position;
      for (const range of [37, 32, 28])
        for (let i = 0; i < 16; i++) {
          const facing = (i * Math.PI) / 8;
          const q = { x: p.x - range * Math.cos(facing), y: p.y - range * Math.sin(facing) };
          if (!s.nativeBody.supports(q, 10, 10)) continue;
          const state = s.player.exportRuntimeState();
          state.bodyPosition.x += q.x - state.position.x;
          state.bodyPosition.y += q.y - state.position.y;
          Object.assign(state, { position: q, facingAngle: facing, velocity: { x: 0, y: 0 } });
          s.player.restoreRuntimeState(state);
          s.syncVisionState();
          s.visibility.update(q, facing, 16, true);
          if (s.visibilityAt(p) <= 0) continue;
          s.crystal.pitch = -0.4;
          s.devElapsedMs += 300;
          draw();
          check(r.actors.enemies.get(e.id).root.visible, 'enemy not visible');
          window.fixture.id = e.id;
          return { id: e.id, hp: e.hp };
        }
    }
    throw Error('No clear support near target');
  });
  await capture('alive');
  const result = await page.evaluate(() => {
    const { s, r, f, id, tick, check } = window.fixture;
    const actor = r.actors.enemies.get(id),
      fragments = r.actors.fractures;
    let swings = 0;
    while (s.combat.getEnemyHealth(id) > 0 && swings < 12) {
      swings++;
      s.combat.requestPlayerAttack();
      tick(120);
      tick(30);
      if (!f.player.attack.contactRemainingMs) tick(1);
      check(f.player.attack.contactRemainingMs > 0, 'missed target');
      const q = r.hands.rightArm.anchor.quaternion.clone();
      tick(10);
      check(q.angleTo(r.hands.rightArm.anchor.quaternion) < 0.0001, 'lost impact hold');
      if (!s.combat.getEnemyHealth(id)) break;
      tick(340);
    }
    const death = f.events.find((e) => e.kind === 'enemy-death' && e.id === id);
    check(death && !actor.root.visible && !s.ai.getEnemyById(id), 'still alive');
    check(fragments.batch.count === 72 && fragments.piles.length === 1, 'did not fracture exactly once');
    window.fixture.start = death.elapsedMs;
    return { swings, id, fragments: fragments.batch.count };
  });
  for (const ms of [130, 1100, 4500, 6100, 7050]) {
    const state = await page.evaluate((ms) => {
      const { s, r, f, start, tick, check } = window.fixture;
      tick(start + ms - s.devElapsedMs);
      if (ms >= 1100) check(f.player.attack.phase === 'idle', 'arm did not recover');
      const fx = r.actors.fractures;
      const count = fx.batch.count;
      const height = fx.batch.instanceMatrix.array[13];
      if (ms === 1100) {
        fx.update(f, () => 0);
        check(fx.batch.count === 0, 'hidden fragments visible');
        fx.update({ ...f, events: [] }, s.visibilityAt);
        check(fx.batch.count === count, 'event eviction lost pile');
      }
      return { count, height, piles: fx.piles.length };
    }, ms);
    if (ms === 130) assert(state.height > 0.1);
    if (ms === 1100) assert(state.height < 0.2);
    assert.equal(state.count, ms < 7000 ? 72 : 0);
    assert.equal(state.piles, ms < 7000 ? 1 : 0);
    await capture('shards-' + ms);
  }
  console.log('PASS', setup, enemy, result, 'impact hold, grounded shards, occlusion and expiry');
});

// Optional live input and full-population render stress test. Only the latter
// synthesizes events, without killing the population in the simulation.
if (process.argv.includes('--live'))
  await withRift('severe', async (page) => {
    await page.waitForTimeout(700);
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('RiftScene');
      const f = s.devPresentation,
        r = s.devRuntime;
      window.samples = [];
      s.events.on('postupdate', () => {
        window.samples.push([
          s.combat.getSwingSnapshot().sequence,
          f.player.attack.phase,
          r.hands.rightArm.anchor.position.x,
          r.hands.lamp.cage.rotation.x,
          f.player.attack.elapsedMs,
        ]);
      });
    });
    await page.keyboard.down('w');
    await page.waitForTimeout(540);
    await page.keyboard.up('w');
    await page.keyboard.press('Space', { delay: 100 });
    await page.waitForFunction(() => window.samples.some((v) => v[0] === 1 && v[1] === 'idle'), null, {
      timeout: 8000,
    });
    await page.mouse.click(580, 375);
    await page.waitForFunction(() => !!document.pointerLockElement);
    await page.waitForTimeout(850);
    await page.mouse.click(580, 375);
    await page.waitForFunction(() => window.samples.some((v) => v[0] >= 2 && v[1] === 'idle'), null, {
      timeout: 8000,
    });
    const stats = await page.evaluate(() => {
      const results = [1, 2].map((n) => {
        const list = samples.filter((v) => v[0] === n);
        return {
          sequence: n,
          phases: [...new Set(list.map((v) => v[1]))],
          min: Math.min(...list.map((v) => v[2])),
          max: Math.max(...list.map((v) => v[2])),
        };
      });
      const s = window.__game.scene.getScene('RiftScene'),
        fx = s.devRuntime.actors.fractures;
      const f = s.devPresentation;
      const entries = Object.entries(s.hosts.getCrystalExposure().population);
      const ev = entries.map(([id], i) => ({
        kind: 'enemy-death',
        id,
        elapsedMs: f.elapsedMs,
        position: f.player.position,
        sequence: 900 + i,
      }));
      fx.update({ ...f, events: ev }, () => 1);
      const species = new Set(entries.map(([, r]) => r.id)).size,
        count = fx.batch.count;
      fx.update({ ...f, events: ev, elapsedMs: f.elapsedMs + 7000 }, () => 1);
      return {
        results,
        walk: samples.slice(0, 8).map((x) => x[3]),
        species,
        count,
        length: ev.length,
        left: fx.batch.count,
      };
    });
    console.log(stats);
    assert(stats.results.every((r) => r.min < 0.55 && r.max > 1));
    assert.equal(stats.species, 10);
    assert.equal(stats.count, 72 * stats.length);
    assert.equal(stats.left, 0);
  });
