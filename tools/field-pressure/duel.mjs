import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { withRift } from '../crystal/browser.mjs';

// Follow the visible sentry with right-drag and W. Space uses the stock
// weapon. Sample damage, actor removal and durability from actual frames.
const out = process.env.CAPTURE_DIR;
if (out) await mkdir(out, { recursive: true });
const world = process.env.WORLD ?? 'crystal-fibre';
const selected = process.argv.slice(2);
for (const grade of selected.length ? selected : ['low', 'medium', 'severe']) {
  await withRift(
    grade,
    async (page) => {
      await page.waitForFunction(() => window.__game.scene.getScene('RiftScene').devElapsedMs >= 1050);
      const id = await page.evaluate(
        () => window.__game.scene.getScene('RiftScene').devPresentation.enemies[0].id,
      );
      const read = () =>
        page.evaluate((id) => {
          const s = window.__game.scene.getScene('RiftScene'),
            frame = s.devPresentation,
            p = frame.player;
          const e = frame.enemies.find((e) => e.id === id);
          const dx = e?.position.x - p.position.x,
            dy = e?.position.y - p.position.y;
          const yaw = Math.atan2(dy, dx) - p.facing;
          return {
            ms: Math.round(s.devElapsedMs),
            player: p.hp,
            hp: e?.hp ?? 0,
            dist: e ? Math.round(Math.hypot(dx, dy)) : null,
            yaw: e ? Math.atan2(Math.sin(yaw), Math.cos(yaw)) : null,
            visible: (e?.visibility ?? 0) > 0,
            durability: p.durability,
            attack: e?.attack.phase,
            count: frame.enemies.length,
            swing: s.combat.getSwingSnapshot().sequence,
            blocked: s.frameCommit?.isBlocked(),
          };
        }, id);
      const start = await read();
      let state = start;
      assert.equal(start.hp, { low: 50, medium: 65, severe: 75 }[grade]);
      let forward = false,
        last = -1000,
        pose;
      const trace = [];
      const tick = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      try {
        while (state.hp > 0 && state.ms < 13200 && state.player > 0 && !state.blocked) {
          if (
            state.hp !== trace.at(-1)?.hp ||
            state.player !== trace.at(-1)?.player ||
            state.attack !== trace.at(-1)?.attack
          ) {
            trace.push(state);
            if (out && !pose && state.attack === 'windup') {
              pose = true;
              await page.screenshot({ path: out + '/' + world + '-' + grade + '-combat.jpg', quality: 93 });
            }
          }
          const walking = state.dist > 33 && Math.abs(state.yaw) < 0.56 && state.visible;
          if (walking !== forward) {
            if (walking) await page.keyboard.down('w');
            else await page.keyboard.up('w');
            forward = walking;
          }
          if (state.visible && Math.abs(state.yaw) > 0.04) {
            const delta = Math.max(-422, Math.min(422, Math.round(state.yaw / 0.0026)));
            await page.mouse.move(576, 375);
            await page.mouse.down({ button: 'right' });
            await page.mouse.move(576 + delta, 375);
            await page.mouse.up({ button: 'right' });
          }
          if (state.dist <= 37 && state.visible && Math.abs(state.yaw) < 0.32 && state.ms - last >= 650) {
            await page.keyboard.press('Space', { delay: 60 });
            last = state.ms;
          }
          await tick();
          state = await read();
        }
      } finally {
        if (forward) await page.keyboard.up('w');
      }
      trace.push(state);
      console.log(
        world,
        grade,
        JSON.stringify(trace.map((q) => [q.ms, q.player, q.hp, q.dist, q.attack, q.swing, q.durability])),
      );
      if (out)
        await writeFile(
          out + '/' + world + '-' + grade + '.json',
          JSON.stringify({ world, grade, id, trace }, null, 2) + '\n',
        );
      assert(!state.blocked && state.player > 0);
      assert.equal(state.hp, 0);
      assert.equal(state.count, start.count - 1);
      assert(state.durability < start.durability && state.swing > 0);
    },
    { walkToGate: true, world, seed: world === 'cinder-ridge' ? 92 : 156 },
  );
}
