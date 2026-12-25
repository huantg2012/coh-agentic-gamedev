// Full keyboard-and-mouse crossing in a fresh, non-persistent browser per grade.
// The test only reads the admitted world, presentation and result. No scene clock,
// player transform, inventory, encounter state, or recovery data is rewritten.
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { withRift } from './browser.mjs';
import { planDetour } from '../field-pressure/flank.mjs';

// --resume also reloads after a successful search, then walks out of the same run.
const flank = process.argv.includes('--flank');
const resume = process.argv.includes('--resume');
const kilns = process.argv.includes('--kilns');
const basin = process.argv.includes('--basin');
const world = basin ? 'ruptured-film' : kilns ? 'cinder-ridge' : 'crystal-fibre';
const seed = kilns ? 92 : 156;
const requested = process.argv
  .slice(2)
  .filter((value) => value !== '--flank' && value !== '--resume' && value !== '--kilns' && value !== '--basin');
for (const grade of requested.length ? requested : ['low', 'medium', 'severe']) {
  assert(['low', 'medium', 'severe'].includes(grade));
  const cross = async (page) => {
    const output = process.env.CAPTURE_DIR && process.env.CAPTURE_DIR + '/' + grade;
    if (output) await mkdir(output, { recursive: true });
    const capture = async (key) => {
      if (output) await page.screenshot({ path: output + '/' + key + '.jpg', quality: 96 });
    };
    const wait = (fn, arg, timeout = 16000) => page.waitForFunction(fn, arg, { timeout });
    await wait(() => window.__game.scene.getScene('RiftScene').devRuntime.time > 120);
    const hint = await page.locator('[data-rift] .field-help').textContent();
    assert(hint?.startsWith((basin ? '破膜盆地' : kilns ? '余烬脊' : '晶化林床') + '　·　'), hint);
    const start = await page.evaluate(() => {
      const scene = window.__game.scene.getScene('RiftScene');
      const { world } = scene.devRuntime;
      const frame = scene.devPresentation;
      const { x, y } = frame.player.position;
      const nearest = [...frame.piles].sort(
        (a, b) =>
          Math.hypot(x - a.position.x, y - a.position.y) - Math.hypot(x - b.position.x, y - b.position.y),
      )[0];
      return {
        world: world.sample.profile.id,
        grade: world.definition.grade,
        requested: scene.recovery.identity.generation.requestedSeed,
        seed: world.layout.seed,
        spawn: { x, y },
        site: nearest.position,
        exit: frame.exit.position,
        piles: frame.piles.length,
        hollows: world.crystalSpace.hollows.length,
        species: [...new Set(Object.values(world.crystalPopulation).map((row) => row.id))],
      };
    });
    assert.equal(start.grade, grade);
    assert.equal(start.world, world);
    // Admission can reject a deployment without changing the requested
    // world or grade. Check both identities for the v2 patrol layouts.
    assert.equal(start.requested, seed);
    const actual = basin ? (grade === 'severe' ? 601545476 : 1994243856)
      : kilns && grade === 'severe' ? 45283550 : seed;
    assert.equal(start.seed, actual);
    console.log(grade, JSON.stringify(start));
    const read = () =>
      page.evaluate(() => {
        const scene = window.__game.scene.getScene('RiftScene');
        return {
          ...scene.player.getPosition(),
          angle: scene.devPresentation.player.facing,
          pitch: scene.crystal.pitch,
          hp: scene.combat.getHealth(),
          chaos: scene.chaos.getValue(),
          prompt: scene.search.getPrompt(),
          amount: scene.search.getCarriedKindling(),
        };
      });
    const trace = [];
    const hold = async (key, action) => {
      await page.keyboard.down(key);
      try {
        await action();
      } finally {
        await page.keyboard.up(key);
      }
    };
    const face = async (q, pitch) => {
      for (let n = 0; n < 6; n++) {
        const p = await read(),
          angle = Math.atan2(q.y - p.y, q.x - p.x) - p.angle;
        const dx = Math.round(Math.atan2(Math.sin(angle), Math.cos(angle)) / 0.0026);
        const dy = Math.round((p.pitch - pitch) / 0.0026);
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        await page.mouse.move(576, 374);
        await page.mouse.down({ button: 'right' });
        await page.mouse.move(
          576 + Math.max(-425, Math.min(425, dx)),
          374 + Math.max(-277, Math.min(277, dy)),
        );
        await page.mouse.up({ button: 'right' });
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        );
      }
      throw Error('Could not face ' + JSON.stringify(q) + ' from ' + JSON.stringify(await read()));
    };
    const walkTo = async (q, prompt) => {
      const from = await read();
      if (prompt && from.prompt === prompt) return;
      if (!prompt && Math.hypot(q.x - from.x, q.y - from.y) < 9) return;
      await face(q, -0.17);
      await hold('w', async () =>
        wait(
          ({ q, prompt, from }) => {
            const scene = window.__game.scene.getScene('RiftScene');
            const p = scene.player.getPosition();
            return (
              scene.runController.isRunEnded() || scene.frameCommit?.isBlocked() ||
              (prompt && scene.search.getPrompt() === prompt) ||
              Math.hypot(q.x - p.x, q.y - p.y) < 9 ||
              (q.x - from.x) * (q.x - p.x) + (q.y - from.y) * (q.y - p.y) < 0
            );
          },
          { q, prompt, from },
          65000,
        ),
      );
      const interruption = await page.evaluate(() => {
        const scene = window.__game.scene.getScene('RiftScene');
        if (!scene.runController.isRunEnded() && !scene.frameCommit?.isBlocked()) return null;
        return { ms: scene.devElapsedMs, hp: scene.combat.getHealth(), position: scene.player.getPosition(),
          blocked: scene.frameCommit?.isBlocked(), end: scene.runController.exportRuntimeState().lastEndReason };
      });
      if (interruption) {
        await capture('interrupted');
        throw Error('Walking interrupted ' + JSON.stringify(interruption));
      }
      await wait(() => !window.__game.scene.getScene('RiftScene').player.isMoving());
      const at = await read();
      trace.push(at);
      console.log(grade, 'walk', Math.round(at.x), Math.round(at.y), at.prompt, at.hp);
    };
    await capture('entry');
    await walkTo(start.site, 'search');
    const here = await read();
    assert.equal(here.prompt, 'search');
    assert(Math.hypot(here.x - start.spawn.x, here.y - start.spawn.y) > 6);
    await face(start.site, -0.53);
    const site = await page.evaluate(
      () => window.__game.scene.getScene('RiftScene').search.getPresentationTarget().targetId,
    );
    const inspect = () =>
      page.evaluate((id) => {
        const s = window.__game.scene.getScene('RiftScene'),
          root = s.devRuntime.scene.getObjectByName(id);
        const part = (k) => root.children.find((c) => c.userData.gear === k);
        return {
          form: root.userData.basinForm ?? root.userData.fibreForm ?? root.userData.kilnForm,
          visible: root.visible,
          seam: (root.getObjectByName('basin/cache/heart') ?? part('fibre-seam') ?? part('cold-seam'))
            .visible,
          // The upper valve rolls aside after looting. Its pitch breathes even at rest.
          ...(root.userData.basinForm
            ? { lidRoll: root.getObjectByName('basin/cache/upper').rotation.z }
            : { height: (part('fibre-rind') ?? part('shell').children[0]).scale.y }),
          collected: s.search.getPresentationNodes().find((o) => o.id === id).collected,
        };
      }, site);
    const ready = await inspect();
    assert(ready.visible && ready.seam && !ready.collected);
    await capture('deposit');
    await hold('e', () =>
      wait(() => window.__game.scene.getScene('RiftScene').search.getChannelProgress01() > 0.18),
    );
    await wait(() => window.__game.scene.getScene('RiftScene').search.getChannelProgress01() === null);
    assert.deepEqual(await inspect(), ready);
    assert.equal((await read()).amount, here.amount);
    let reaching;
    await hold('e', async () => {
      await wait(() => window.__game.scene.getScene('RiftScene').search.getChannelProgress01() > 0.42);
      if (basin) {
        reaching = await inspect();
        assert(reaching.visible && reaching.seam && !reaching.collected);
        assert(reaching.lidRoll < ready.lidRoll);
      }
      await capture('reach');
      await wait(
        (id) =>
          window.__game.scene
            .getScene('RiftScene')
            .search.getPresentationNodes()
            .some((n) => n.id === id && n.collected),
        site,
      );
    });
    const spent = await inspect();
    assert(spent.visible && !spent.seam && spent.collected);
    assert(basin ? spent.lidRoll > ready.lidRoll : spent.height < ready.height);
    await page.waitForTimeout(320);
    await capture('spent');
    const amount = (await read()).amount;
    assert.equal(amount, here.amount + 1);
    console.log(grade, 'collected', site, amount, spent);
    let recovery;
    if (resume) {
      const position = await read();
      await page.reload();
      await page.waitForFunction(() => window.__game?.scene.isActive('MainMenuScene'));
      await page.locator('.joint-action:enabled').first().waitFor();
      await page.keyboard.press('Enter', { delay: 85 });
      await wait(
        () => {
          const s = window.__game.scene.getScene('RiftScene');
          return s?.devRuntime?.time > 120 && !s.stagedEntry?.isActive() && !s.nativeEntryFence?.isActive();
        },
        null,
        kilns || basin ? 180000 : 90000,
      );
      const after = await read();
      assert(Math.hypot(after.x - position.x, after.y - position.y) < 1);
      assert.equal(after.amount, amount);
      const restored = await inspect();
      assert.deepEqual(restored, spent);
      recovery = { before: position, after, restored };
      await capture('resumed');
      console.log(grade, 'resumed', site, amount);
    }
    // Leave a margin at every corner for inertia. Path queries use the same
    // continuous displacement sweeps as the player, including the hollow walls.
    const route = await page.evaluate(flank ? planDetour : () => {
      const s = window.__game.scene.getScene('RiftScene');
      const { cols, rows, tileSize: t, margin } = s.devRuntime.world.crystalSpace;
      const body = s.nativeBody,
        start = s.player.getPosition(),
        end = s.devPresentation.exit.position;
      const index = (p) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
      const point = (i) => ({ x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t });
      const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      for (const radius of [22, 17, 13, 10]) {
        const safe = (a, b) => {
          if (body.displacementFraction(a, radius, radius, b.x - a.x, b.y - a.y) !== 1) return false;
          const span = Math.ceil(dist(a, b) / t);
          for (let k = 1; k < span; k++) {
            const mid = { x: a.x + ((b.x - a.x) * k) / span, y: a.y + ((b.y - a.y) * k) / span };
            if (margin[index(mid)] < 42) return false;
          }
          return true;
        };
        const first = index(start),
          last = index(end),
          queue = [first],
          previous = new Int32Array(cols * rows).fill(-1);
        previous[first] = first;
        for (let i = 0; i < queue.length && previous[last] === -1; i++) {
          const a = queue[i],
            p = point(a);
          for (const b of [a + 1, a - 1, a + cols, a - cols]) {
            if (previous[b] !== -1 || margin[b] < 42) continue;
            const q = point(b);
            if (dist(p, q) > t || !body.supports(q, radius, radius) || !safe(p, q)) continue;
            previous[b] = a;
            queue.push(b);
          }
        }
        if (previous[last] === -1) continue;
        const path = [end];
        for (let j = previous[last]; j !== first; j = previous[j]) path.unshift(point(j));
        path.unshift(start);
        const result = [];
        for (let i = 0; i < path.length - 1; ) {
          let j = path.length - 1;
          while (j > i && !safe(path[i], path[j])) j--;
          if (i === j) {
            result.length = 0;
            break;
          }
          result.push(path[j]);
          i = j;
        }
        if (result.length) return { radius, path: result };
      }
      throw Error('No continuous supported route');
    });
    console.log(grade, 'sweeps', JSON.stringify(route));
    for (let i = 0; i < route.path.length; i++) {
      await walkTo(route.path[i], 'extract');
      if ((await read()).prompt === 'extract') break;
      if (i === 0 || i === Math.floor(route.path.length / 2)) await capture('trail-' + i);
    }
    await wait(() => window.__game.scene.getScene('RiftScene').extraction.canExtract());
    await face(start.exit, 0.12);
    await capture('exit');
    const final = await read();
    await page.keyboard.press('e', { delay: 95 });
    await page.getByText('撤离成功', { exact: true }).waitFor({ timeout: 15000 });
    const result = await page.evaluate(() =>
      window.__game.scene.getScene('RiftScene').runController.exportRuntimeState(),
    );
    assert.equal(result.lastEndReason, 'extract');
    assert.equal(result.lastKindling, amount);
    assert(result.settlementSaved);
    await capture('settled');
    await page.keyboard.press('r', { delay: 100 });
    await page.locator('[data-crystal] canvas').waitFor({ state: 'detached' });
    await page.getByText('归来之后', { exact: true }).waitFor({ timeout: 15000 });
    const record = {
      start,
      ready,
      reaching,
      spent,
      site,
      route,
      trace,
      final,
      settled: result.lastKindling,
      resumed: resume,
      recovery,
      returned: true,
    };
    if (output) await writeFile(output + '/walk.json', JSON.stringify(record, null, 2) + '\n');
    console.log('PASS', grade, final, 'returned');
  };
  await withRift(grade, cross, { walkToGate: true, world, seed });
}
