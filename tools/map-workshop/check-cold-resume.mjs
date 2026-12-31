// CAPTURE_DIR=/tmp/fresh node tools/map-workshop/check-cold-resume.mjs <baseline-commit> [--quick]
// node tools/map-workshop/check-cold-resume.mjs --check [path/to/cold-resume.jsonl]
// Two local Vite origins, one Chrome process, one isolated storage context per trial.
// Only the session and recovery managers differ. Never persist the real save fixture.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { createServer } from 'vite';
import { launchRiftBrowser, withRift } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';
import { percentile } from '../field-routes/metrics.mjs';

const cases = [
  ['crystal-fibre', 'low', 156],
  ['cinder-ridge', 'medium', 92],
  ['ruptured-film', 'severe', 156],
];
const digest = (value) =>
  createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');
const managers = ['src/managers/session.ts', 'src/managers/rift-recovery.ts'];
const model = /^\/(crystal|basin|cinder|titans)\/[^/]+\.glb$/;

async function serve(arm, sources, out) {
  const used = new Set();
  const delays = [];
  const cacheDir = join(out, '.vite-' + arm);
  let slow = false;
  const server = await createServer({
    logLevel: 'error',
    cacheDir,
    server: {
      host: '127.0.0.1',
      port: 0,
      open: false,
      hmr: false,
      watch: null,
      fs: { allow: [resolve('.'), cacheDir] },
    },
    plugins: [
      {
        name: 'cold-resume-pair',
        enforce: 'pre',
        load(id) {
          const file = id.split('?')[0];
          if (!sources.has(file)) return;
          used.add(file);
          return sources.get(file);
        },
        configureServer(vite) {
          // Playwright routing would disable HTTP cache for the entire page.
          vite.middlewares.use((req, res, next) => {
            const path = req.url.split('?')[0];
            if (!slow || !model.test(path)) return next();
            const start = performance.now();
            setTimeout(() => {
              delays.push({ path, ms: performance.now() - start });
              next();
            }, 400);
          });
        },
      },
    ],
  });
  await server.listen();
  return {
    arm,
    server,
    delays,
    source: digest([...sources.values()]),
    origin: 'http://127.0.0.1:' + server.httpServer.address().port,
    begin(delay) {
      slow = delay;
      delays.length = 0;
    },
    checked() {
      assert.equal(used.size, managers.length, 'Both managers must come from the selected source');
    },
  };
}

async function capture(browser, origin, [world, grade, seed]) {
  process.env.DEV_URL = origin;
  const paths = new Set();
  let raw;
  await withRift(
    grade,
    async (page) => {
      await page.waitForFunction(() => window.__fieldReady);
      const prior = await page.evaluate(
        () => JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint.sequence,
      );
      await page.reload();
      await page.locator('.joint-action:enabled').first().waitFor();
      raw = await page.evaluate(() => localStorage.getItem('coh-save-v1'));
      const cp = JSON.parse(raw).riftCheckpoint,
        r = cp.identity.generation;
      assert(cp.runId && cp.sequence > prior && cp.state.phase === 'active');
      assert.deepEqual(
        [r.package.algorithmRevision, r.profile.id, r.gradeDefinition.id, r.requestedSeed],
        [16, world, grade, seed],
      );
      assert.equal(paths.size, r.contentDefinition.hunt.titan ? 6 : 5);
    },
    {
      browser,
      world,
      seed,
      duringDeparture: freeze,
      beforeDeparture: (page) =>
        page.on('request', (req) => {
          const path = new URL(req.url()).pathname;
          if (model.test(path)) paths.add(path);
        }),
    },
  );
  return { world, grade, seed, raw, paths: [...paths].sort() };
}

function installProbe() {
  const probe = (window.__resume = { workers: [], closed: 0 });
  performance.setResourceTimingBufferSize(4096);
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && probe.enter === undefined) probe.enter = performance.now();
    },
    true,
  );
  window.Worker = class extends window.Worker {
    constructor(url, options) {
      const created = performance.now();
      super(url, options);
      if (options?.name !== 'rift-generation') return;
      const log = (this.probe = { created });
      probe.workers.push(log);
      this.addEventListener('message', ({ data }) => {
        if (data.started) log.ack ??= performance.now();
        if (data.result) {
          log.reply = performance.now();
          log.ms = data.result.generationMs;
          log.identity = data.result.identity.signature;
        }
      });
    }
    postMessage(data, ...args) {
      if (this.probe) {
        this.probe.sent = performance.now();
        this.probe.kind = data.input.kind;
      }
      super.postMessage(data, ...args);
    }
    terminate() {
      if (this.probe) probe.closed++;
      super.terminate();
    }
  };
}

// The native fence commits the restored zero-time picture before the first
// controllable frame. Compare those complete checkpoints, not two later clocks.
function observeEntry() {
  const probe = window.__resume,
    game = window.__game;
  performance.clearResourceTimings();
  game.events.on('poststep', function read() {
    const s = game.scene.getScene('RiftScene'),
      fence = s?.nativeEntryFence;
    if (!probe.landing && fence?.isActive() && fence.preparedFrame != null) {
      probe.picture = performance.now();
      probe.landing = localStorage.getItem('coh-save-v1');
    }
    if (window.__fieldReady) {
      probe.ready = performance.now();
      game.events.off('poststep', read);
    }
  });
}

async function resume(browser, endpoint, f, delay) {
  const { origin, arm, source } = endpoint;
  const context = await browser.newContext({
    viewport: { width: 1152, height: 768 },
    storageState: {
      cookies: [],
      origins: [{ origin, localStorage: [{ name: 'coh-save-v1', value: f.raw }] }],
    },
  });
  try {
    endpoint.begin(delay);
    const page = await context.newPage(),
      errors = [];
    page.setDefaultTimeout(120000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript(installProbe);
    await page.goto(origin);
    await page.locator('.joint-action:enabled').first().waitFor();
    endpoint.checked();
    assert(await page.evaluate((raw) => localStorage.getItem('coh-save-v1') === raw, f.raw));
    // Populate the ordinary browser cache with the exact models observed on
    // departure. No parsing, cache overrides or application preloads here.
    if (!delay)
      await page.evaluate(
        (paths) =>
          Promise.all(
            paths.map(async (path) => {
              const response = await fetch(path);
              if (!response.ok) throw Error(path);
              await response.arrayBuffer();
            }),
          ),
        f.paths,
      );
    await freeze(page);
    await page.evaluate(observeEntry);
    await page.keyboard.press('Enter', { delay: 85 });
    await page.waitForFunction(() => window.__fieldReady);
    const { probe, checkpoint, glb } = await page.evaluate(
      (paths) => ({
        probe: window.__resume,
        checkpoint: window.__game.scene.getScene('RiftScene').recovery.checkpoint,
        glb: performance.getEntriesByType('resource').flatMap((r) => {
          const path = new URL(r.name).pathname;
          if (!paths.includes(path) || r.startTime < window.__resume.enter) return [];
          return [
            {
              path,
              start: r.startTime - window.__resume.enter,
              end: r.responseEnd - window.__resume.enter,
              transferBytes: r.transferSize,
              bodyBytes: r.encodedBodySize,
            },
          ];
        }),
      }),
      f.paths,
    );
    assert.deepEqual(errors, []);
    assert(isDeepStrictEqual(checkpoint, JSON.parse(f.raw).riftCheckpoint), 'Different restored checkpoint');
    const { riftCheckpoint: landed, inventory } = JSON.parse(probe.landing);
    assert(landed.sequence === checkpoint.sequence + 1 && landed.runId === checkpoint.runId);
    assert(isDeepStrictEqual(landed.identity, checkpoint.identity));
    assert.equal(landed.elapsedMs, checkpoint.elapsedMs);
    assert(isDeepStrictEqual(landed.state.player.position, checkpoint.state.player.position));
    assert.equal(landed.state.ai.playerLayer, checkpoint.state.ai.playerLayer);
    const landing = { landed, inventory };
    if (f.landing)
      assert(isDeepStrictEqual(f.landing, landing), 'Restored frame or inventory differs across runs');
    else f.landing = landing;
    assert.deepEqual(glb.map((r) => r.path).sort(), f.paths);
    assert.deepEqual(endpoint.delays.map((r) => r.path).sort(), delay ? f.paths : []);
    assert.equal(probe.workers.length, 1);
    assert.equal(probe.closed, 1);
    const [worker] = probe.workers;
    assert.equal(worker.kind, 'recovery');
    assert.equal(worker.identity, checkpoint.identity.signature);
    const since = (t) => t - probe.enter;
    return {
      world: f.world,
      grade: f.grade,
      seed: f.seed,
      arm,
      source,
      delay,
      identity: worker.identity,
      watchRule: checkpoint.identity.generation.watchRule,
      inputDigest: digest(f.raw),
      landingDigest: digest(landing),
      workerCreated: since(worker.created),
      sent: since(worker.sent),
      ack: since(worker.ack),
      reply: since(worker.reply),
      compute: worker.ms,
      picture: since(probe.picture),
      ready: since(probe.ready),
      glb,
      delays: [...endpoint.delays],
    };
  } finally {
    await context.close();
  }
}

const qa = new URL('../../docs/qa/', import.meta.url);
function report(rows, archived = false) {
  const result = [];
  // An old capture predates the watchRule field. Resolve the exact
  // published cohort for each version, even on the same weather table.
  function identity(world, grade, seed, rule) {
    const table = rule === 3 ? 'rift-space-r16-exit-fixed' : 'rift-space-r16';
    const [head, ...maps] = readFileSync(new URL(table + '.csv', qa), 'utf8').trim().split(/\r?\n/);
    const header = head.split(',');
    const map = maps.find((line) => line.startsWith([world, grade, seed].join(',') + ','));
    assert(map);
    const values = map.split(',');
    assert.equal(Number(values[header.indexOf('watch_rule')]), rule);
    return values[header.indexOf('identity')];
  }
  const quick = rows[0]?.quick === true;
  if (archived) assert.equal(quick, false);
  const jobs = quick ? cases.slice(0, 1) : cases;
  const samples = quick ? 1 : 2;
  assert.equal(rows.length, jobs.length * samples * 4);
  for (const arm of ['A', 'B'])
    assert.equal(new Set(rows.filter((r) => r.arm === arm).map((r) => r.source)).size, 1);
  assert.equal(new Set(rows.map((r) => r.source)).size, 2);
  for (const [world, grade, seed] of jobs) {
    const worldRows = rows.filter((r) => r.world === world);
    assert(worldRows.length);
    const rule = worldRows[0].watchRule ?? (grade === 'severe' ? 2 : 1);
    assert.equal(new Set(worldRows.map((r) => r.watchRule)).size, 1);
    assert.equal(worldRows[0].identity, identity(world, grade, seed, rule));
    for (const r of worldRows)
      for (const key of ['source', 'inputDigest', 'landingDigest']) assert.match(r[key], /^[0-9a-f]{64}$/);
    for (const k of ['identity', 'inputDigest', 'landingDigest'])
      assert.equal(new Set(worldRows.map((r) => r[k])).size, 1);
    for (const delay of [false, true]) {
      const group = worldRows.filter((r) => r.delay === delay);
      assert.equal(group.length, samples * 2);
      for (const r of group) {
        assert.deepEqual([r.grade, r.seed, r.quick], [grade, seed, quick]);
        const times = [0, r.workerCreated, r.sent, r.ack, r.reply, r.picture, r.ready];
        assert(times.every((t, i) => Number.isFinite(t) && (!i || t >= times[i - 1])));
        assert(r.compute > 0 && r.compute <= r.reply - r.sent + 1);
        if (archived && r.arm === 'B')
          assert(
            r.glb.every((g) => g.end < r.reply),
            'Unexpected overlap result',
          );
        const paths = r.glb.map((g) => g.path).sort();
        assert.equal(paths.length, grade === 'severe' ? 6 : 5);
        assert.equal(new Set(paths).size, paths.length);
        assert.deepEqual(paths, worldRows[0].glb.map((g) => g.path).sort());
        assert.deepEqual(r.delays.map((d) => d.path).sort(), delay ? paths : []);
        assert(r.delays.every((d) => d.ms >= 398));
        for (const g of r.glb) {
          assert(model.test(g.path) && g.start >= 0 && g.start <= g.end && g.end <= r.ready);
          assert(
            Number.isInteger(g.bodyBytes) &&
              g.bodyBytes > 0 &&
              Number.isInteger(g.transferBytes) &&
              g.transferBytes >= 0,
          );
          if (archived) assert(g.transferBytes > 0, 'Measured transfers must agree with the report');
          if (delay) assert(g.end - g.start >= 398);
          if (r.arm === 'A') assert(g.start >= r.reply, 'Baseline must load after the map');
        }
      }
      const order = group.map((r) => r.arm).join('');
      assert(quick ? ['AB', 'BA'].includes(order) : ['ABBA', 'BAAB'].includes(order));
    }
  }
  for (const delay of [false, true]) {
    const subset = rows.filter((r) => r.delay === delay);
    const pairs = [];
    for (let i = 0; i < subset.length; i += 2) {
      const [a, b] = subset.slice(i, i + 2).sort((x, y) => x.arm.localeCompare(y.arm));
      assert(a.arm === 'A' && b.arm === 'B' && a.world === b.world);
      pairs.push(a.ready - b.ready);
    }
    const stats = ['A', 'B'].map((arm) => {
      const g = subset.filter((r) => r.arm === arm);
      const mid = (fn) => Math.round(percentile(g.map(fn)));
      return {
        arm,
        n: g.length,
        glbStart: mid((r) => Math.min(...r.glb.map((p) => p.start))),
        glbEnd: mid((r) => Math.max(...r.glb.map((p) => p.end))),
        ack: mid((r) => r.ack),
        glbBeforeReply: g.filter((r) => r.glb.every((p) => p.start < r.reply)).length,
        reply: mid((r) => r.reply),
        picture: mid((r) => r.picture),
        ready: mid((r) => r.ready),
      };
    });
    const times = (key) => stats.map((s) => s[key]).join(' / ');
    const faster = pairs.filter((n) => n > 0).length + '/' + pairs.length;
    const files = subset.flatMap((r) => r.glb);
    const label = delay ? '模型额外等待 400 毫秒' : '预先读取模型';
    result.push([
      label,
      times('glbStart'),
      times('glbEnd'),
      times('reply'),
      times('picture'),
      times('ready'),
      Math.round(percentile(pairs)),
      faster,
    ]);
    console.log(
      label,
      stats,
      'models with transfers',
      files.filter((g) => g.transferBytes > 0).length + '/' + files.length,
    );
  }
  const table = result.map((r) => '| ' + r.join(' | ') + ' |').join('\n');
  if (archived) {
    assert(readFileSync(new URL('rift-environment.md', qa), 'utf8').includes('\n' + table + '\n'));
    console.log('三地 24 次真实存档恢复的地图、状态摘要和时序均与表格一致。');
  } else console.log(table);
}

async function run(ref) {
  assert(/^[a-f0-9]{7,40}$/.test(ref ?? ''), 'Supply a baseline commit hash');
  assert(process.env.CAPTURE_DIR, 'Use an isolated, writable CAPTURE_DIR');
  const quick = process.argv.includes('--quick');
  process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
  if (process.platform === 'darwin')
    process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const baseline = new Map(),
    candidate = new Map();
  for (const m of managers) {
    const a = execFileSync('git', ['show', ref + ':' + m], { encoding: 'utf8' });
    const b = readFileSync(m, 'utf8');
    assert(!a.includes('onColdCrystal') && b.includes('onColdCrystal'), m);
    baseline.set(resolve(m), a);
    candidate.set(resolve(m), b);
  }
  const dir = resolve(process.env.CAPTURE_DIR);
  await mkdir(dir, { recursive: true });
  const file = await open(join(dir, 'cold-resume.jsonl'), 'wx');
  const servers = [],
    rows = [];
  let browser;
  try {
    servers.push(await serve('A', baseline, dir));
    servers.push(await serve('B', candidate, dir));
    browser = await launchRiftBrowser();
    for (const [i, job] of (quick ? cases.slice(0, 1) : cases).entries()) {
      servers[1].begin(false);
      const f = await capture(browser, servers[1].origin, job);
      // First cold recovery at each origin warms Vite transforms only. Each
      // measured trial gets a fresh browser context and the same saved bytes.
      if (!i) for (const endpoint of servers) await resume(browser, endpoint, f, false);
      for (const delay of i % 2 ? [true, false] : [false, true]) {
        for (let pair = 0; pair < (quick ? 1 : 2); pair++) {
          const order = (pair + i + Number(delay)) % 2 ? [...servers].reverse() : servers;
          for (const endpoint of order) {
            const row = { quick, ...(await resume(browser, endpoint, f, delay)) };
            rows.push(row);
            await file.writeFile(JSON.stringify(row) + '\n');
            console.log(row.world, delay ? '+400ms' : 'primed', pair, row.arm, Math.round(row.ready), 'ms');
          }
        }
      }
    }
    report(rows);
  } finally {
    await file.close();
    await browser?.close();
    await Promise.all(servers.map((s) => s.server.close()));
  }
}

if (process.argv[2] === '--check') {
  const file = process.argv[3] ?? new URL('artifacts/rift-environment/cold-resume.jsonl', qa);
  report(readFileSync(file, 'utf8').trim().split(/\r?\n/).map(JSON.parse), !process.argv[3]);
} else await run(process.argv[2]);
