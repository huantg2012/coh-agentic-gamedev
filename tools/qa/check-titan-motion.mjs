// Run the normal departure into a fresh, isolated profile per trip. Pause
// requestAnimationFrame only. Every step runs the game and its WebGL pass.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchRiftBrowser, withRift } from '../crystal/browser.mjs';
import { freeze, checkResume } from '../field-routes/reload.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { CAPTURE_DIR, KIND, MOVIE, REDUCE, RESUME, PITCH } = process.env;
assert(!MOVIE || (CAPTURE_DIR && !RESUME), 'Record and reload in separate trips');
assert(!KIND || ['whale', 'stag', 'kiln'].includes(KIND));
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5315, strictPort: true, open: false, hmr: false, watch: null },
});
let browser;
try {
  await server.listen();
  process.env.DEV_URL = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = await launchRiftBrowser();
  for (const [kind, world, seed] of [
    ['whale', 'ruptured-film', 2],
    ['kiln', 'cinder-ridge', 92],
    ['stag', 'crystal-fibre', 6],
  ]) {
    if (KIND && KIND !== kind) continue;
    console.log(kind, world, seed);
    const folder = CAPTURE_DIR && CAPTURE_DIR + '/' + kind;
    if (folder) await mkdir(folder, { recursive: true });
    await withRift(
      'severe',
      async (page) => {
        await page.waitForFunction(() => window.__fieldReady);
        if (REDUCE) await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(900);
        const r = await page.evaluate(() => window.__game.scene.getScene('RiftScene').titan.rules);
        assert.equal(r.kind, kind);
        const last = r.firstMs + r.windupMs + 2 * r.spacingMs;
        const times = [
          200,
          1800,
          3400,
          5200,
          6600,
          7400,
          8200,
          9000,
          9900,
          10850,
          ...[0, 440, 800, 1500, 2200, r.windupMs - 380, r.windupMs - 130].map((t) => r.firstMs + t),
          ...Array.from({ length: r.spacingMs ? 3 : 1 }, (_, i) => r.firstMs + r.windupMs + r.spacingMs * i),
          ...[210, 640, 1230, 1900, 2600, 3500, 4100, 4900].map((t) => last + t),
        ];
        const step = async (ms) =>
          page.evaluate(
            ({ ms, pitch }) => {
              const g = window.__game,
                s = g.scene.getScene('RiftScene'),
                v = s.devRuntime;
              if (pitch !== undefined) {
                const dy = Math.round((s.crystal.pitch - Number(pitch)) / 0.0026);
                if (dy) {
                  s.crystal.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2 }));
                  document.dispatchEvent(new MouseEvent('mousemove', { movementY: dy, buttons: 2 }));
                  document.dispatchEvent(new MouseEvent('mouseup', { button: 2 }));
                }
              }
              const dt = 1000 / 30;
              window.__titanNow ??= g.loop.now;
              for (let i = 0; s.devElapsedMs < ms - 0.1 && i < 180; i++)
                g.headlessStep((window.__titanNow += dt), dt);
              const actor = v.scene.getObjectByName(s.titan.rules.name);
              const banner = document.querySelector('.titan-call');
              return {
                ms: Math.round(s.devElapsedMs),
                y: Math.round(actor.position.y),
                visible: actor.visible,
                risk: banner.hidden ? null : banner.dataset.risk,
                hits: s.titan.resolved,
                hp: s.combat.getHealth(),
                reduced: v.reduceMotion.matches,
                pitch: s.crystal.pitch,
                blocked: !!s.frameCommit?.isBlocked() || v.renderer.getContext().isContextLost(),
              };
            },
            { ms, pitch: PITCH },
          );
        let frame = 0;
        let marker = 0;
        // Cut only the empty interval between the introductory pass and the
        // lock. Step all intervening frames in the game, even when not filming.
        const record = MOVIE
          ? Array.from({ length: Math.ceil((last + 5000) * 0.03) }, (_, i) => ((i + 1) * 1000) / 30).filter(
              (ms) => ms <= 10500 || ms >= r.firstMs - 100,
            )
          : times;
        let probe = false;
        for (const ms of record) {
          const state = await step(ms);
          assert(!state.blocked && state.hp > 0 && state.ms >= ms - 1, JSON.stringify(state));
          assert.equal(state.reduced, !!REDUCE);
          if (state.ms > 2900 && state.ms < 6400) assert.equal(state.risk, 'intro');
          if (state.ms > r.firstMs + 30 && state.ms < r.firstMs + r.windupMs - 1)
            assert.equal(state.risk, 'danger');
          if (state.ms > last + 1) {
            assert.equal(state.hp, 100 - r.damage);
            assert.equal(state.hits, r.spacingMs ? 3 : 1);
          }
          if (!MOVIE || ms >= times[marker]) {
            console.log(
              [state.ms, state.visible ? state.y : '—', state.risk, state.hits, state.hp, state.pitch].join(
                ' ',
              ),
            );
            marker++;
          }
          if (folder) {
            const label = String(MOVIE ? frame++ : Math.round(ms)).padStart(5, '0');
            await page.screenshot({ path: folder + '/' + label + '.jpg', quality: 95 });
          }
          if (RESUME && ms === r.firstMs + 1500) await checkResume(page, { tag: kind, resumeAt: 'titan' });
          if (!probe && !REDUCE && ms > last + 1230) {
            // Resample the frozen visual frame at the current time. The next
            // simulation step still uses the original motion preference.
            probe = true;
            const inspect = () =>
              page.evaluate(() => {
                const s = window.__game.scene.getScene('RiftScene'),
                  runtime = s.devRuntime;
                const body = runtime.scene.getObjectByName(s.titan.rules.name);
                runtime.titan(runtime.time, s.devPresentation.player.position, false, runtime.creatureView);
                return [
                  body.getObjectByName('巨兽 · 余流').material.uniforms.amount.value,
                  s.titan.exportState(),
                  s.devElapsedMs,
                  s.combat.getHealth(),
                ];
              });
            const prior = await inspect();
            await page.emulateMedia({ reducedMotion: 'reduce' });
            const muted = await inspect();
            assert.deepEqual(muted, [0.24, ...prior.slice(1)]);
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            assert.deepEqual(await inspect(), prior);
          }
        }
        console.log('PASS', kind, 'recorded', frame, 'frames');
      },
      { browser, world, seed, walkToGate: true, duringDeparture: freeze },
    );
  }
} finally {
  await browser?.close();
  await server.close();
}
