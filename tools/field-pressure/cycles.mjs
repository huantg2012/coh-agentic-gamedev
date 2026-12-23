// Hold the entrance for two full attacks. Sample game frames without
// taking screenshots, injecting inputs or changing the simulation clock.
import assert from 'node:assert/strict';
import { withRift } from '../crystal/browser.mjs';

const selected = process.argv.slice(2);
for (const world of selected.length ? selected : ['crystal-fibre', 'cinder-ridge', 'ruptured-film']) {
  const seed = world === 'cinder-ridge' ? 92 : 156;
  await withRift(
    'severe',
    async (page) => {
      const sample = await page.evaluate(async () => {
        const s = window.__game.scene.getScene('RiftScene');
        const hunt = s.titan,
          renderer = s.devRuntime.renderer,
          rule = hunt.rules;
        const volley = rule.kind === 'kiln' ? 3 : 1;
        const end = rule.firstMs + rule.intervalMs + rule.windupMs + (volley - 1) * rule.spacingMs + 500;
        const start = performance.now(),
          elapsed = s.devElapsedMs,
          intervals = [],
          active = [],
          events = [];
        let last = 0,
          previous = elapsed,
          prev = '';
        while (s.devElapsedMs < end && !s.frameCommit?.isBlocked() && !s.runController.isRunEnded()) {
          const now = await new Promise((r) => requestAnimationFrame(r));
          if (now - start > 120000) throw Error('No second volley within 120 seconds.');
          const ms = s.devElapsedMs;
          if (ms <= previous) continue;
          const { cycle, resolved, strikes } = hunt.exportState();
          if (last) {
            intervals.push(now - last);
            if (resolved < strikes.length || (strikes.length && ms - strikes.at(-1).dueMs < 600))
              active.push(now - last);
          }
          const key = [cycle, resolved, s.combat.getHealth()].join('/');
          if (prev !== key) {
            events.push({
              ms: Math.round(ms),
              cycle,
              resolved,
              hp: s.combat.getHealth(),
              due: strikes.map((q) => q.dueMs),
            });
            prev = key;
          }
          previous = ms;
          last = now;
        }
        function stats(values) {
          const sorted = values.slice().sort((a, b) => a - b);
          const p = (n) => Math.round(sorted[Math.floor((sorted.length - 1) * n)] * 10) / 10;
          return {
            frames: values.length,
            meanFps: +((1000 * values.length) / values.reduce((a, b) => a + b, 0)).toFixed(1),
            medianMs: p(0.5),
            p95Ms: p(0.95),
            p99Ms: p(0.99),
            maxMs: p(1),
            over100: values.filter((x) => x > 100).length,
          };
        }
        return {
          name: rule.name,
          damage: rule.damage,
          volley,
          period: rule.intervalMs,
          roster: s.devRuntime.world.layout.enemySpawns.length,
          display: [innerWidth, innerHeight],
          buffer: [renderer.domElement.width, renderer.domElement.height],
          simulationMs: Math.round(s.devElapsedMs - elapsed),
          wallMs: Math.round(performance.now() - start),
          events,
          frames: stats(intervals),
          attack: stats(active),
          blocked: !!s.frameCommit?.isBlocked(),
        };
      });
      console.log(JSON.stringify({ world, seed, ...sample }));
      assert.equal(sample.roster, 30);
      assert(!sample.blocked);
      const first = sample.events.find((e) => e.cycle === 0 && e.resolved === 0);
      const second = sample.events.find((e) => e.cycle === 1 && e.resolved === 0);
      assert(first && second);
      assert.deepEqual(
        second.due,
        first.due.map((ms) => ms + sample.period),
      );
      for (const cycle of [0, 1]) {
        const occurrences = sample.events.filter((e) => e.cycle === cycle);
        assert.deepEqual(
          occurrences.map((x) => x.resolved),
          Array.from({ length: sample.volley + 1 }, (_, i) => i),
        );
        assert.equal(occurrences.at(-1).hp, 100 - sample.damage * (cycle + 1));
      }
    },
    { world, seed, walkToGate: true },
  );
}
