// Run against a Vite dev server. This isolated profile uses the game menu and
// real host simulation. Only the player's position is set by the test.
import assert from 'node:assert/strict';
import { withRift } from './browser.mjs';
await withRift('severe', async (page) => {
  const observations = await page.evaluate(async () => {
    const s = window.__game.scene.getScene('RiftScene');
    const { audioManager } = await import('/src/managers/audio-manager.ts');
    const e = s.hosts.getCrystalExposure();
    const hud = document.querySelector('[data-crystal-affliction]');
    const origin = s.devRuntime.world.layout.spawnPoint;
    const check = (ok, what) => {
      if (!ok) throw new Error(what);
    };
    const move = (q) => {
      check(s.nativeBody.supports(q, 10, 10), 'Unavailable position');
      const state = s.player.exportRuntimeState();
      state.bodyPosition.x += q.x - state.position.x;
      state.bodyPosition.y += q.y - state.position.y;
      state.position = { x: q.x, y: q.y };
      state.velocity = { x: 0, y: 0 };
      s.player.restoreRuntimeState(state);
    };
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const mod = () => new Map(s.player.exportRuntimeState().speedModifiers).get('crystal_contact');
    const results = [];
    const seen = new Set();
    for (const [id, row] of Object.entries(e.population)) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      if (!row.affliction) continue;
      const deadline = performance.now() + 10000;
      while (e.remaining || e.active || !s.devRuntime.time) {
        check(performance.now() < deadline, 'Contact did not clear after ' + row.name);
        await frame();
      }
      const hp = s.combat.getHealth(),
        pollution = s.chaos.getValue();
      const volume = row.kind === 'volume';
      const sound = volume ? 'sfx-suspended-sea-fall' : 'sfx-suspended-sea-drain';
      do {
        check(performance.now() < deadline, 'Could not reach ' + row.name);
        const v = s.hosts.getVolumePresenceFrame(id);
        if (!volume) move(s.hosts.getColonyTiles(id)[0]);
        else if (v?.hasPresence) move({ x: v.coreX, y: v.coreY });
        await frame();
      } while (e.active?.id !== row.id || hud.hidden);
      check(hp - s.combat.getHealth() === row.damage, 'Damage ' + row.name);
      check(s.chaos.getValue() > pollution, 'Pollution ' + row.name);
      check(mod() === 1 - row.slow / 100, 'Slow ' + row.name);
      check(
        audioManager.voices.some((v) => v.key === sound && v.sound.isPlaying),
        'Sound ' + row.name,
      );
      for (const term of [
        row.name,
        row.affliction,
        '−' + row.slow + '%',
        '伤害 ' + row.damage,
        '+' + row.pollution + '/秒',
      ])
        check(hud.innerText.includes(term), 'HUD ' + term);
      results.push(hud.innerText.replace('\n', ' '));
      move(origin);
      while (e.active && performance.now() < deadline) await frame();
      check(!e.active && !mod() && hud.hidden, 'Exit ' + row.name);
    }
    check(seen.size === 10, 'Missing species');
    return results;
  });
  assert.equal(observations.length, 6);
  console.log('PASS', observations);
});
