// Measure the actual Three.js render during a trip from the front door.
// Fixed runs advance Phaser at 30 Hz (no Phaser display pass). The 3D
// renderer still runs on every POST_UPDATE. Never turn these into FPS.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { withRift, launchRiftBrowser } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { CAPTURE_DIR, DEV_URL, WORLD, GRADE, SEED, REALTIME, SECONDS, REPEATS, BASELINE, CHECK_DROP } = process.env;
const toolIds = process.env.TOOL_IDS?.split(',').filter(Boolean);
const kitIds = process.env.KIT_IDS?.split(',').filter(Boolean);
if (CHECK_DROP && !REALTIME) throw Error('CHECK_DROP requires REALTIME=1');
if (toolIds && (CHECK_DROP || !toolIds.length || toolIds.length > 2))
  throw Error('Choose one or two active tools, separately from the drop check');
if (DEV_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(DEV_URL))
  throw Error('Expected local Vite URL');
const worlds = WORLD ? [WORLD] : ['crystal-fibre', 'cinder-ridge', 'ruptured-film'];
const grades = GRADE ? [GRADE] : ['low', 'medium', 'severe'];
if (CAPTURE_DIR) await mkdir(CAPTURE_DIR, { recursive: true });

// Optional paired startup run. Import the same scene module in both builds
// before walking to the gate, so module fetching isn't billed to either pass.
async function profileStartup(page) {
  await page.evaluate(async () => {
    const { Haze } = await import('/src/systems/crystal/haze.ts');
    const timings = window.__encounterStartup = {};
    for (const method of ['prepareWorld', 'render']) {
      const original = Haze.prototype[method];
      if (!original) continue;
      Haze.prototype[method] = function (...args) {
        Haze.prototype[method] = original;
        const t = performance.now();
        const result = original.apply(this, args);
        timings[method] = Math.round((performance.now() - t) * 10) / 10;
        return result;
      };
    }
  });
}

// Optional short trace for a slow first hit. Keep driver profiling out
// of the ordinary real-time and fixed-step measurements.
async function traceHit(page, label) {
  if (!process.env.TRACE_HIT) return;
  assert(REALTIME && CAPTURE_DIR, 'TRACE_HIT requires REALTIME=1 and CAPTURE_DIR');
  const client = await page.context().newCDPSession(page);
  const events = [];
  client.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  await client.send('Tracing.start', {
    categories: 'toplevel,devtools.timeline,blink.user_timing,v8,gpu,cc,disabled-by-default-devtools.timeline',
    transferMode: 'ReportEvents',
  });
  return async () => {
    const done = new Promise(resolve => client.once('Tracing.tracingComplete', resolve));
    await client.send('Tracing.end');
    await done;
    await client.detach();
    await writeFile(CAPTURE_DIR + '/' + label + '.trace.json', JSON.stringify({ traceEvents: events }));
  };
}

async function measure(job) {
  const { runTrip } = await import('/tools/field-routes/pilot.mjs');
  const game = window.__game;
  const scene = game.scene.getScene('RiftScene');
  const view = scene.devRuntime;
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const gpu = gl.getExtension('WEBGL_debug_renderer_info');
  const device = gpu && gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL);
  const frames = [];
  let marker, slot;
  let deferredLinks = 0, deferredQuery = 0;
  const lights = [];
  view.scene.traverse((node) => {
    if (node.isPointLight) lights.push(node);
  });
  const visible = (lamp) => {
    for (let n = lamp; n; n = n.parent) if (!n.visible) return false;
    return true;
  };
  const restore = [];
  const watch = (obj, key, first, last, betweenFrames = false) => {
    const original = obj[key];
    obj[key] = function (...args) {
      if (!frame && !betweenFrames) return original.apply(this, args);
      first?.(...args);
      const now = performance.now();
      const result = original.apply(this, args);
      last?.(performance.now() - now, ...args);
      return result;
    };
    restore.push(() => (obj[key] = original));
  };
  let frame, start, previous;
  const link = gl.linkProgram;
  gl.linkProgram = function (...args) {
    if (frame) frame.links++;
    else deferredLinks++;
    return link.apply(this, args);
  };
  restore.push(() => (gl.linkProgram = link));
  for (const name of ['getProgramInfoLog','getProgramParameter','getShaderInfoLog','getActiveUniform','getActiveAttrib'])
    watch(gl, name, null, (dt) => {
      if (frame) frame.query += dt;
      else deferredQuery += dt;
    }, true);
  watch(gl, 'bufferData', (_, bytes) => frame.buffers += bytes?.byteLength ?? Number(bytes));
  watch(scene, 'commitRuntimeFrame', null, (dt) => frame.checkpoint += dt);
  if (job.profileSave) {
    const { saveManager } = await import('/src/managers/save-manager.ts');
    // Capture includes the minimap. Prepare includes validation and JSON.
    // All timings nest within commitRuntimeFrame, so never sum them again.
    watch(scene, 'captureRuntimeCheckpoint', null, dt => frame.capture = dt);
    watch(scene.minimap, 'exportRuntimeState', null, dt => frame.map = dt);
    watch(saveManager, 'prepareRiftCommit', null, dt => frame.prepare = dt);
    watch(Storage.prototype, 'setItem', null, (dt, key, text) => {
      frame.store = (frame.store ?? 0) + dt;
      frame.storedUnits = Math.max(frame.storedUnits ?? 0, text.length);
    });
  }
  watch(view, 'afterUpdate', null, (dt) => frame.view += dt);
  watch(view.actors, 'update', null, (dt) => frame.pose += dt);
  watch(renderer, 'render', null, (dt, root) => {
    frame.render += dt;
    if (root !== view.scene) return;
    frame.draws = renderer.info.render.calls;
    frame.triangles = renderer.info.render.triangles;
  });
  const begin = () => {
    frame = { links: 0, query: 0, checkpoint: 0, buffers: 0, view: 0, pose: 0, render: 0 };
    start = performance.now();
    frame.interval = previous ? start - previous : 0;
    previous = start;
  };
  const end = () => {
    if (!frame) return;
    frame.step = performance.now() - start;
    frame.ms = Math.round(scene.devElapsedMs);
    frame.programs = renderer.info.programs.length;
    // Tools can mount a complete animated character after the frame loop
    // starts. Include any new light objects in that optional diagnostic.
    const current = job.tools ? [] : lights;
    if (job.tools) view.scene.traverseVisible(o => { if (o.isPointLight) current.push(o); });
    const submitted = current.filter(l => l.layers.test(view.camera.layers) && visible(l));
    frame.lights = submitted.length;
    frame.active = submitted.filter(l => l.intensity > 0).length;
    frame.visible = scene.devPresentation.enemies.filter((e) => e.visibility > 0).length;
    frame.hits = scene.arsenal.totals.hits;
    frame.kills = scene.arsenal.totals.kills;
    if (job.grade === 'severe' && !job.fixed && scene.titan?.cycle >= 0) {
      frame.cycle = scene.titan.cycle;
      frame.resolved = scene.titan.resolved;
      frame.marks = scene.titan.marks.length;
    }
    if (job.tools) {
      frame.tools = scene.arsenal.totals.tools;
      frame.powers = scene.devPresentation.tools.powers.map(e => e.family);
    }
    if (job.trace && frame.hits > (frames.at(-1)?.hits ?? 0))
      performance.mark('coh:contact-' + frame.hits);
    if (job.trace && frame.tools > (frames.at(-1)?.tools ?? 0))
      performance.mark('coh:power-' + frame.tools);
    // End the input route before it collects the item, then let ordinary
    // game frames reveal the GLB. Neither the scene nor its clock is edited.
    if (job.checkDrop && frame.kills) {
      job.limit = 0;
      marker ??= view.scene.children.find((child) => child.name === 'ground-item');
      slot ??= marker?.getObjectByName('workshop-slot');
      if (marker?.visible)
        frame.drop = slot?.visible && slot.children.some((item) => item.visible) ? 'model' : 'marker';
    }
    frame.attack = scene.devPresentation.player.attack.phase;
    frames.push(frame);
    frame = null;
  };
  game.events.on('prestep', begin);
  game.events.on('poststep', end);
  const finish = () => {
    game.events.off('prestep', begin);
    game.events.off('poststep', end);
    for (const undo of restore.splice(0)) undo();
  };
  // The pilot wakes Phaser after capturing its result. wake() synchronously
  // ticks an extra real frame before returning, outside the fixed route.
  if (job.fixed) watch(game.loop, 'wake', finish, null, true);
  try {
    const result = await runTrip(job);
    if (job.checkDrop) {
      const deadline = performance.now() + 5000;
      // One more update supplies the interval starting at the first frame
      // that actually displays the item, including any post-render wait.
      while (performance.now() < deadline && frames.at(-2)?.drop !== 'model')
        await new Promise(requestAnimationFrame);
    }
    return { device, deferredLinks, deferredQuery, startup: window.__encounterStartup,
      world: result.world, grade: result.grade, actual: result.actual, hash: result.hash,
      reason: result.reason, fights: result.fights.length, choices: result.choices.length, end: result.end, frames };
  } finally {
    finish();
  }
}

function stats(rows, key, pct = 100) {
  const values = rows.map((r) => r[key]).sort((a, b) => a - b);
  return Math.round(10 * (values[Math.ceil(values.length * pct / 100) - 1] ?? 0)) / 10;
}
function summarize(result) {
  const { frames } = result;
  const combat = frames.filter((r) => r.visible > 0 && r.draws);
  const contacts = frames.filter((f, i) => f.hits > (frames[i - 1]?.hits ?? 0));
  const saves = frames.filter(f => f.capture !== undefined);
  const first = frames.findIndex(f => f.hits > 0);
  const after = first >= 0 ? frames[first + 1] : undefined;
  const model = frames.findIndex(f => f.drop === 'model');
  const afterModel = model >= 0 ? frames[model + 1] : undefined;
  // Include the frame after each event to capture the full interval,
  // including work outside the measured game step.
  const hunt = frames.slice(0, -1).flatMap((f, i) => {
    if (f.cycle === undefined) return [];
    const previous = frames[i - 1];
    if (previous?.cycle === f.cycle && previous.resolved === f.resolved) return [];
    return [{ cycle: f.cycle, resolved: f.resolved, marks: f.marks, at: f.ms,
      visible: f.visible, interval: Math.round(frames[i + 1].interval * 10) / 10 }];
  });
  return {
    load: result.load,
    startup: result.startup,
    samples: frames.length,
    visible: combat.length,
    hits: frames.at(-1).hits,
    kills: frames.at(-1).kills,
    ...(frames.at(-1).tools === undefined ? {} : {
      tools: frames.at(-1).tools, powers: [...new Set(frames.flatMap(f => f.powers))],
    }),
    ...(REALTIME && after ? { contactInterval: Math.round(after.interval * 10) / 10 } : {}),
    lights: [...new Set(frames.map((f) => f.lights))],
    links: frames.reduce((sum, f) => sum + f.links, 0),
    deferredLinks: result.deferredLinks,
    deferredQuery: Math.round(result.deferredQuery * 10) / 10,
    peakLinks: stats(frames, 'links'),
    peakQuery: stats(frames, 'query'),
    peakCheckpoint: stats(frames, 'checkpoint'),
    hitCheckpoints: contacts.map(f => Math.round(f.checkpoint * 10) / 10),
    ...(saves.length ? { saves: {
      count: saves.length,
      storedUnits: Math.max(...saves.map(f => f.storedUnits ?? 0)),
      ...Object.fromEntries(['checkpoint', 'capture', 'map', 'prepare', 'store'].map(key =>
        [key, [50, 95, 100].map(p => stats(saves.filter(f => Number.isFinite(f[key])), key, p))])),
    } } : {}),
    peakRender: stats(frames, 'render'),
    typical: [stats(frames,'render',50),stats(frames,'render',95)],
    combatRender: [stats(combat, 'render', 50), stats(combat, 'render', 95), stats(combat, 'render')],
    peakStep: stats(frames, 'step'),
    step33: frames.filter((f) => f.step > 33.33).length,
    ...(!REALTIME ? {} : { actualIntervals: [50,95,99,100].map((p) => stats(frames.slice(1), 'interval', p)) }),
    ...(afterModel ? { modelInterval: Math.round(afterModel.interval * 10) / 10 } : {}),
    ...(hunt.length ? { hunt } : {}),
    ...(CHECK_DROP ? { drops: [...new Set(frames.filter((f) => f.drop).map((f) => f.drop))] } : {}),
  };
}

let browser, server;
try {
  if (!DEV_URL) {
    server = await createServer({
      logLevel: 'error',
      server: { host: '127.0.0.1', port: 5311, strictPort: true, open: false, hmr: false, watch: null },
    });
    await server.listen();
    process.env.DEV_URL = 'http://127.0.0.1:' + server.httpServer.address().port;
  }
  browser = await launchRiftBrowser();
  for (const world of worlds) for (const grade of grades) for (let trial = 1; trial <= Number(REPEATS ?? 1); trial++) {
    const job = { world, grade, seed: Number(SEED ?? 2), route: 'attack',
      fixed: !REALTIME, limit: Number(SECONDS ?? (toolIds ? 15 : 10)), checkDrop: Boolean(CHECK_DROP),
      ...(process.env.PROFILE_SAVE ? { profileSave: true } : {}),
      ...(kitIds ? { kit: kitIds, keepStarter: true } : {}),
      ...(toolIds ? { tools: toolIds.map(id => [id, null, 'after']) } : {}) };
    const label = [job.world, job.grade, job.seed, trial].join('-');
    console.log('start', label);
    let depart;
    await withRift(grade, async page => {
      if (job.fixed) await page.waitForFunction(() => window.__fieldReady);
      const load = Date.now() - depart;
      const stop = await traceHit(page, label);
      const result = await page.evaluate(measure, stop ? { ...job, trace: true } : job).finally(() => stop?.());
      result.load = load;
      assert.equal(result.world, world);
      assert.equal(result.grade, grade);
      const summary = summarize(result);
      console.log(label, JSON.stringify(summary));
      if (CAPTURE_DIR)
        await writeFile(CAPTURE_DIR + '/' + label + '.json', JSON.stringify({ job, summary, ...result }) + '\n');
      assert(summary.visible > 0, 'No patrol appeared');
      assert(summary.hits > 0, 'No contact');
      if (!BASELINE) {
        assert.equal(summary.lights.length, 1, 'View-dependent light count causes shader churn');
        assert(summary.lights[0] <= 5, 'Unbounded light count');
        // Reference runs exercise a complete encounter, including the first kill and drop.
        if (job.seed === 2 && job.limit <= 15) {
          assert.equal(summary.links, 0, 'Unexpected in-frame shader links on the reference route');
          assert.equal(summary.deferredLinks, 0, 'Async drops or gear triggered new shader links during play');
        }
        if (job.seed === 2 && job.limit >= 10) assert(summary.kills > 0, 'No kill on the reference route');
        if (CHECK_DROP) {
          assert.deepEqual(summary.drops, ['marker', 'model']);
          assert(Number.isFinite(summary.modelInterval), 'Missing interval for the first visible drop');
        }
        if (toolIds) assert.equal(summary.tools, toolIds.length, 'Not all equipped tools were used');
      }
    }, { browser, world, seed: job.seed, walkToGate: true,
      beforeDeparture: async page => {
        if (process.env.PROFILE_STARTUP) await profileStartup(page);
        if (toolIds || kitIds) {
          const { kit } = await import('../field-routes/kit.mjs');
          await kit(page, job);
        }
      },
      duringDeparture: async page => {
        depart = Date.now();
        if (job.fixed) await freeze(page);
      },
    });
  }
} finally {
  await browser?.close();
  await server?.close();
}
