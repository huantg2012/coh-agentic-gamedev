// Manual, authorized gameplay only. withRift creates and closes a fresh context.
// DEV_URL, CHROME_PATH and PLAYWRIGHT_MODULE follow tools/crystal/browser.mjs.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withRift } from '../crystal/browser.mjs';

const directory = process.argv[2];
const grade = process.env.LEVEL_GRADE ?? 'medium';
if (!['low', 'medium', 'severe'].includes(grade)) throw new Error('Invalid LEVEL_GRADE');
const entryOnly = process.env.ENTRY_ONLY === '1';
if (directory) await mkdir(directory, { recursive: true });

async function sample(page, level) {
  await page.evaluate(() => new Promise(resolve => {
    let frames = 0;
    const next = () => ++frames < 20 ? requestAnimationFrame(next) : resolve();
    requestAnimationFrame(next);
  }));
  const cdp = directory && await page.context().newCDPSession(page);
  if (cdp) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    await cdp.send('Profiler.start');
  }

  const sample = await page.evaluate(async level => {
    const game = window.__game;
    const haven = level === 'haven';
    const view = haven ? game.scene.getScene('PurificationScene').chamber : game.scene.getScene('RiftScene').devRuntime;
    const renderer = view.renderer, info = renderer.info;
    const { autoReset } = info;
    const method = haven ? 'update' : 'afterUpdate';
    const update = view[method];
    const render = renderer.render;
    const renderShadow = renderer.shadowMap.render;
    const scene = haven ? view.world : view.scene;
    const values = { interval: [], frame: [], render: [], submit: [], calls: [], tri: [], world: [], shadows: [] };
    let start, last, visual, submit, world, shadows, timer;
    function begin() {
      start = performance.now();
      if (last !== undefined) values.interval.push(start - last);
      last = start;
      visual = submit = world = shadows = 0;
      // Three normally resets its counters for each pass, including the final
      // two-triangle screen quad. Count all passes for this Phaser frame.
      info.reset();
    }
    let complete;
    function end() {
      if (start === undefined) return;
      values.frame.push(performance.now() - start);
      values.render.push(visual);
      values.submit.push(submit);
      values.calls.push(info.render.calls);
      values.tri.push(info.render.triangles);
      values.world.push(world - shadows);
      values.shadows.push(shadows);
      if (values.interval.length >= 120) complete();
    }
    try {
      info.autoReset = false;
      view[method] = function (...args) {
        const t = performance.now();
        const result = update.apply(this, args);
        visual += performance.now() - t;
        return result;
      };
      renderer.render = function (...args) {
        const t = performance.now(), before = info.render.triangles;
        const result = render.apply(this, args);
        submit += performance.now() - t;
        if (args[0] === scene) world += info.render.triangles - before;
        return result;
      };
      renderer.shadowMap.render = function (...args) {
        const before = info.render.triangles;
        const result = renderShadow.apply(this, args);
        shadows += info.render.triangles - before;
        return result;
      };
      await new Promise((resolve, reject) => {
        complete = resolve;
        timer = setTimeout(() => reject(Error('No complete frame sample in ' + level)), 20000);
        game.events.on('prestep', begin);
        game.events.on('postrender', end);
      });
    } finally {
      clearTimeout(timer);
      game.events.off('prestep', begin);
      game.events.off('postrender', end);
      view[method] = update;
      renderer.render = render;
      renderer.shadowMap.render = renderShadow;
      info.autoReset = autoReset;
    }
    const summary = {};
    for (const [key, series] of Object.entries(values)) {
      const sorted = series.slice().sort((a, b) => a - b);
      summary[key] = [0.5, 0.95, 0.99].map(q => +sorted[Math.ceil(q * sorted.length) - 1].toFixed(2));
    }
    summary.over20 = values.interval.filter(ms => ms > 20).length;
    summary.fps = +(1000 * values.interval.length / values.interval.reduce((a, b) => a + b, 0)).toFixed(2);
    summary.programs = info.programs.length;
    const { width, height } = renderer.domElement;
    return { summary, ...values, size: [width, height], position: view.camera.position, yaw: view.camera.rotation.y };
  }, level);

  console.log(level, sample.size, 'p50 / p95 / p99', sample.summary);
  if (cdp) {
    const { profile } = await cdp.send('Profiler.stop');
    await cdp.detach();
    await writeFile(join(directory, level + '.cpuprofile'), JSON.stringify(profile));
    await writeFile(join(directory, 'live-' + level + '.json'), JSON.stringify(sample, null, 2));
    await page.screenshot({ path: join(directory, 'live-' + level + '.png') });
  }
}

async function observeEntry(page) {
  await page.evaluate(() => {
    const NativeWorker = window.Worker;
    const log = window.__levelEntry = { workers: [], assets: [] };
    const record = entries => {
      for (const item of entries) if (/\.glb($|\?)/.test(item.name)) {
        log.assets.push({ path: new URL(item.name).pathname.split('/').pop(),
          start: item.startTime, end: item.responseEnd, bytes: item.decodedBodySize });
      }
    };
    log.resources = new PerformanceObserver(list => record(list.getEntries()));
    log.resources.observe({ type: 'resource' });
    log.finish = () => {
      record(log.resources.takeRecords());
      log.resources.disconnect();
      window.Worker = NativeWorker;
    };
    // Listen alongside the client. Its deadline, request, transfer list and
    // termination behaviour remain under the real game's control.
    window.Worker = class extends NativeWorker {
      constructor(url, options) {
        const start = performance.now();
        super(url, options);
        if (options?.name !== 'rift-generation') return;
        const worker = { start };
        log.workers.push(worker);
        this.addEventListener('message', ({ data }) => {
          if (data.started) worker.startupMs = Math.round(performance.now() - start);
          if (data.result) {
            worker.generationMs = Math.round(data.result.generationMs);
            worker.totalMs = Math.round(performance.now() - start);
            const { signature, attempt } = data.result.world.metadata;
            Object.assign(worker, { signature, attempt });
          }
        });
      }
    };
  });
}
await withRift(grade, async page => {
  const entry = await page.evaluate(() => {
    const end = performance.now(), log = window.__levelEntry;
    log.finish();
    const start = log.workers[0]?.start ?? end;
    const assets = log.assets.map(item => ({ ...item, start: Math.round(item.start - start), end: Math.round(item.end - start) }));
    delete window.__levelEntry;
    return { workers: log.workers, assets, activeMs: Math.round(end - start) };
  });
  console.log('entry', grade, JSON.stringify(entry));
  if (directory) await writeFile(join(directory, 'entry.json'), JSON.stringify(entry, null, 2));
  if (!entryOnly) await sample(page, 'rift');
}, {
  beforeDeparture: async page => {
    if (!entryOnly) await sample(page, 'haven');
    await observeEntry(page);
  },
});
