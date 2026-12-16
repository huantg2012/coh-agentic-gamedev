// Start a fresh, disposable profile for each encounter. Move only the keeper
// to a navigable, visible approach, then observe the regular chase and strike.
import { withRift } from './browser.mjs';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
const folder = process.env.CAPTURE_DIR;
const kilns = process.argv.includes('--kilns');
const basin = process.argv.includes('--basin');
const order = process.argv.slice(2).filter((arg) => arg !== '--kilns' && arg !== '--basin');
if (folder) mkdirSync(folder, { recursive: true });
for (const kind of order.length ? order : ['Bearer', 'Choir']) {
  assert(['Bearer', 'Choir'].includes(kind));
  await withRift(
    'severe',
    async (page) => {
      await page.waitForFunction(() => window.__game.scene.getScene('RiftScene').devRuntime.time > 280);
      // Let the scene receive its first interactive frame before clicking.
      await page.mouse.click(572, 389);
      await page.waitForFunction(() => document.pointerLockElement, null, { timeout: 5000 });
      await page.waitForTimeout(500);
      const info = await page.evaluate(() => {
        const scene = window.__game.scene.getScene('RiftScene'),
          r = scene.devRuntime,
          frame = scene.devPresentation;
        const name = (e) => r.actors.enemies.get(e.id).actor.root.name;
        window.people = { scene, r, frame, name };
        return frame.enemies.map((e) => [
          name(e),
          e.id,
          e.position.x,
          e.position.y,
          e.facing,
          e.activity.phase,
        ]);
      });
      console.log(info);
      const result = await page.evaluate((kind) => {
        const { scene: s, r, frame: f, name } = window.people;
        const candidates = [];
        for (const e of f.enemies.filter((e) => name(e) === kind)) {
          for (let radius of [70, 65, 60, 55, 46, 40, 35])
            for (let i = 0; i < 32; i++) {
              const look = e.facing + Math.PI + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI) / 16;
              const step = (d) => ({
                x: e.position.x - d * Math.cos(look),
                y: e.position.y - d * Math.sin(look),
              });
              let clear = true;
              for (let j = radius; j > 14; j -= 3) {
                if (!s.nativeBody.supports(step(j), 10, 10)) {
                  clear = false;
                  break;
                }
              }
              if (!clear) continue;
              const pos = step(radius);
              const distance = Math.min(
                200,
                ...f.enemies
                  .filter((o) => o.id !== e.id)
                  .map((o) => Math.hypot(o.position.x - pos.x, o.position.y - pos.y)),
              );
              const score =
                radius * 0.48 + Math.min(81, distance) * 0.24 + 21 * Math.cos(look - e.facing - Math.PI);
              candidates.push({ pos, look, radius, score, id: e.id });
            }
        }
        candidates.sort((a, b) => b.score - a.score);
        for (const c of candidates) {
          const { pos, look, radius, id } = c;
          const state = s.player.exportRuntimeState();
          state.bodyPosition.x += pos.x - state.position.x;
          state.bodyPosition.y += pos.y - state.position.y;
          state.position = pos;
          state.velocity = { x: 0, y: 0 };
          state.facingAngle = look;
          s.player.restoreRuntimeState(state);
          s.syncVisionState();
          s.visibility.update(pos, look, 16, true);
          const enemy = f.enemies.find((e) => e.id === id);
          if (s.visibilityAt(enemy.position) <= 0) continue;
          const root = r.actors.enemies.get(id).actor.root;
          const joint = (key) => root.getObjectByName(key);
          const log = { kind, candidate: c, observations: [], names: [...root.children].map((o) => o.name) };
          window.sampleLog = log;
          const sample = () => {
            const e = f.enemies.find((o) => o.id === id);
            const p = f.player.position;
            const dist = Math.hypot(e.position.x - p.x, e.position.y - p.y);
            log.observations.push([
              Math.round(f.elapsedMs),
              +dist.toFixed(3),
              e.state,
              e.attack.phase,
              root.visible,
              joint('Spine').rotation.x,
              joint('PalmL').rotation.x,
              joint('FootL').quaternion.w,
              r.hands.lamp.root.rotation.z,
              r.hands.rightArm.anchor.position.y,
              joint('Eye').getWorldPosition(root.position.clone()).project(r.camera).y,
              r.camera.rotation.x,
            ]);
          };
          window.endSampling = () => s.events.off('postupdate', sample);
          s.events.on('postupdate', sample);
          return c;
        }
        throw Error('no nearby support');
      }, kind);
      console.log(kind, result);
      const end = Date.now() + 10000;
      let i = 0,
        last = 0;
      while (Date.now() < end) {
        const rec = await page.evaluate(() => window.sampleLog?.observations.at(-1));
        if (rec && rec[0] !== last) {
          const filename = kind + '-' + String(i++).padStart(3, '0') + '.jpg';
          if (folder) await page.screenshot({ path: folder + '/' + filename, quality: 94 });
          await page.evaluate(
            ({ filename, rec }) => {
              (window.sampleLog.pictures ??= []).push({ filename, rec });
            },
            { filename, rec },
          );
          last = rec[0];
          if (rec[3] === 'recover' && i > 6) break;
        } else await page.waitForTimeout(25);
      }
      const report = await page.evaluate(() => {
        window.endSampling();
        return window.sampleLog;
      });
      const samples = report.observations.filter((o) => o[4]);
      assert(samples.length > 5);
      const span = (i) => Math.max(...samples.map((o) => o[i])) - Math.min(...samples.map((o) => o[i]));
      console.log(
        kind,
        samples.length,
        'shots',
        report.pictures.length,
        'state',
        [...new Set(samples.map((o) => o[2]))],
        [...new Set(samples.map((o) => o[3]))],
        'ranges',
        [1, 5, 6, 7, 8, 9].map((i) => span(i)),
      );
      if (folder) writeFileSync(folder + '/' + kind + '.json', JSON.stringify(report, null, 2));
      assert(span(5) > 0.001 && span(6) > 0.008 && span(8) > 0.0001 && span(9) > 0.0001);
      assert.deepEqual([...new Set(samples.map((o) => o[3]))], ['idle', 'windup', 'strike', 'recover']);
      const close = samples.filter((r) => r[1] < 31);
      assert(close.length > 3);
      const highest = Math.max(...close.map((v) => Math.abs(v[10])));
      console.log('Highest eye projection at contact:', highest);
      assert(highest < 0.95, 'Eye exits the frame before impact');
    },
    {
      walkToGate: true,
      ...(basin ? { world: 'ruptured-film' } : kilns ? { world: 'cinder-ridge', seed: 92 } : {}),
    },
  );
}
