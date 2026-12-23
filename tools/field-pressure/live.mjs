import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { withRift } from '../crystal/browser.mjs';

// Isolated browser and normal keyboard controls. Do not alter the clock,
// player transform, inventory, enemy AI, collision or save during the test.
const directory = process.env.CAPTURE_DIR;
if (directory) await mkdir(directory, { recursive: true });
const selected = process.argv.slice(2);
const worlds = selected.length ? selected : ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
for (const world of worlds) {
  const seed = world === 'cinder-ridge' ? 92 : 156;
  const skip = process.env.STAND === '1',
    reload = process.env.RESUME === '1';
  const grades = process.env.ALL_GRADES ? ['severe', 'medium', 'low'] : ['severe'];
  for (const grade of grades)
    await withRift(
      grade,
      async (page) => {
        const label = world + '-' + grade;
        const capture = async (name) => {
          if (directory)
            await page.screenshot({ path: directory + '/' + label + '-' + name + '.jpg', quality: 94 });
        };
        const to = async (ms) => {
          await page.waitForFunction(
            (ms) => {
              const s = window.__game.scene.getScene('RiftScene');
              return s.devElapsedMs >= ms || s.runController.isRunEnded() || s.frameCommit?.isBlocked();
            },
            ms,
            { timeout: 38000 },
          );
          const state = await read();
          assert(!state.blocked && state.hp > 0, JSON.stringify(state));
        };
        const read = () =>
          page.evaluate(() => {
            const s = window.__game.scene.getScene('RiftScene'),
              r = s.devRuntime,
              frame = s.devPresentation,
              p = frame.player;
            const first = frame.enemies[0],
              t = s.titan;
            const banner = document.querySelector('.titan-call');
            return {
              ms: s.devElapsedMs,
              hp: s.combat.getHealth(),
              position: { ...p.position },
              grade: r.world.definition.grade,
              seed: r.world.layout.seed,
              count: frame.enemies.length,
              health: first.hp,
              first: first.state,
              visibility: first.visibility,
              model: r.actors.enemies.get(first.id).actor.root.visible,
              bearing:
                Math.atan2(first.position.y - p.position.y, first.position.x - p.position.x) - p.facing,
              titan: t?.exportState(),
              kind: t?.rules.kind,
              firstMs: t?.rules.firstMs,
              damage: t?.rules.damage,
              warning: banner && !banner.hidden ? banner.textContent : null,
              atRisk: banner?.dataset.risk,
              active: s.scene.isActive(),
              paused: s.scene.isPaused(),
              blocked: s.frameCommit?.isBlocked(),
              seen: frame.enemies.filter((e) => e.visibility > 0.01).length,
            };
          });
        await to(1150);
        const entry = await read();
        console.log(label, 'entry', JSON.stringify(entry));
        assert.equal(entry.grade, grade);
        assert.equal(entry.count, { low: 5, medium: 14, severe: 30 }[grade]);
        assert.equal(entry.health, { low: 50, medium: 65, severe: 75 }[grade]);
        assert.equal(entry.first, 'patrol');
        assert.equal(entry.hp, 100);
        assert(!entry.blocked);
        assert(entry.visibility > 0 && entry.model && Math.abs(entry.bearing) < 0.71, 'opening guard');
        await capture('entry');
        if (grade !== 'severe') {
          assert(!entry.titan);
          return;
        }
        assert.equal(
          entry.kind,
          { 'crystal-fibre': 'stag', 'cinder-ridge': 'kiln', 'ruptured-film': 'whale' }[world],
        );
        await to(entry.firstMs + 420);
        const locked = await read();
        assert.equal(locked.titan.cycle, 0);
        assert.equal(locked.titan.resolved, 0);
        assert.equal(locked.atRisk, 'danger');
        assert(locked.warning);
        console.log(label, 'locked', JSON.stringify(locked));
        await capture('warning');
        let before, after;
        if (reload) {
          await page.keyboard.press('Escape', { delay: 80 });
          await page.getByText('合上，继续本趟', { exact: true }).waitFor({ timeout: 6000 });
          before = await read();
          assert(before.paused);
          await page.waitForTimeout(420);
          assert.deepEqual(await read(), before, 'clock advances in pause');
          await page.reload();
          await page.locator('.joint-action:enabled').first().waitFor();
          await page.keyboard.press('Enter', { delay: 85 });
          await page.waitForFunction(
            () => {
              const s = window.__game.scene.getScene('RiftScene');
              return (
                s?.devRuntime &&
                s.scene.isActive() &&
                !s.stagedEntry?.isActive() &&
                !s.nativeEntryFence?.isActive()
              );
            },
            null,
            { timeout: 180000 },
          );
          after = await read();
          console.log(label, 'restored', JSON.stringify(after));
          assert.equal(after.seed, before.seed);
          assert.deepEqual(after.titan, before.titan);
          assert.equal(after.hp, before.hp);
          assert(after.ms >= before.ms - 0.01);
          assert(after.ms < before.ms + 800);
        }
        const strikes = locked.titan.strikes,
          first = strikes[0].dueMs,
          last = strikes.at(-1).dueMs;
        if (!skip) {
          await page.waitForFunction(
            () =>
              window.__game.scene.getScene('RiftScene').devElapsedMs > 0 &&
              document.querySelector('.titan-call')?.dataset.risk === 'danger',
          );
          const key = entry.kind === 'whale' ? 's' : 'd';
          await page.keyboard.down(key);
          try {
            await to((after ?? locked).ms + (entry.kind === 'whale' ? 780 : 1080));
          } finally {
            await page.keyboard.up(key);
          }
          await page.waitForFunction(
            () => document.querySelector('.titan-call')?.dataset.risk === 'safe',
            null,
            { timeout: 3200 },
          );
          const escaped = await read();
          assert(escaped.ms < first, 'escape was late');
          console.log(label, 'clear', JSON.stringify(escaped));
          await capture('clear');
        }
        await to(first + 150);
        await capture('strike');
        await to(last + 700);
        const result = await read();
        console.log(label, 'after', JSON.stringify(result));
        assert(!result.blocked);
        assert.equal(result.titan.resolved, strikes.length);
        assert.equal(result.hp, locked.hp - (skip ? entry.damage : 0));
        if (directory)
          await writeFile(
            directory + '/' + label + '.json',
            JSON.stringify({ entry, locked, before, after, result }, null, 2) + '\n',
          );
      },
      { seed, world, walkToGate: true },
    );
}
