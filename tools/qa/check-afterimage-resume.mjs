// Exhaust a real mirror, then reload while its last decoy is still on screen.
// Only the pre-departure kit is supplied. No save, effect, inventory, position
// or cooldown writes. Fixed steps advance the ordinary scene and Three renderer.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { withRift } from '../crystal/browser.mjs';
import { kit } from '../field-routes/kit.mjs';
import { freeze } from '../field-routes/reload.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { DEV_URL, CAPTURE_DIR } = process.env;
if (DEV_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(DEV_URL)) throw Error('Expected local Vite URL');
const mirror = 'silver_back_hand_mirror';
const job = {
  world: 'crystal-fibre', grade: 'low', seed: 2, keepStarter: true,
  kit: ['hand_leather', 'waist_sash', 'leg_cargo'], tools: [[mirror, null]],
};

// Observe which programs belonged to this specific decoy at the end of
// loading. Do not count world compositing shaders or the title's context.
async function observeLoading(page) {
  await page.evaluate(async () => {
    const { Haze } = await import('/src/systems/crystal/haze.ts');
    const original = Haze.prototype.prepareWorld;
    Haze.prototype.prepareWorld = function (renderer, scene, ...args) {
      Haze.prototype.prepareWorld = original;
      const result = original.call(this, renderer, scene, ...args);
      const actor = scene.getObjectByName('留影');
      const material = actor?.getObjectByProperty('isSkinnedMesh', true)?.material;
      if (!material) return result;
      const programs = () => [...(renderer.properties.get(material).programs?.values() ?? [])];
      const prepared = new Set(programs());
      const used = new Set();
      const render = renderer.renderBufferDirect;
      renderer.renderBufferDirect = function (...input) {
        const value = render.apply(this, input);
        if (input[3] === material && material.uniforms.alpha.value > 0)
          used.add(renderer.properties.get(material).currentProgram);
        return value;
      };
      window.__decoyReport = (current) => ({
        sameActor: actor === current, prepared: prepared.size, drawn: used.size,
        late: [...used].filter(p => !prepared.has(p)).length,
      });
      return result;
    };
  });
}

async function step(page, frames) {
  return page.evaluate(count => {
    const g = window.__game, s = g.scene.getScene('RiftScene');
    window.__decoyClock ??= g.loop.now;
    const dt = 1000 / 30;
    for (let i = 0; i < count; i++) g.headlessStep((window.__decoyClock += dt), dt);
    if (!s.scene.isActive() || s.runController.isRunEnded() || s.frameCommit?.isBlocked())
      throw Error('Trip ended or save blocked while exercising the mirror');
    return { charges:s.toolSystem.getSlotUses(0), uses:s.arsenal.totals.tools,
      power:s.devPresentation.tools.powers.find(p => p.family === 'image_lure') };
  }, frames);
}

async function snapshot(page) {
  await page.waitForFunction(() => {
    const view = window.__game.scene.getScene('RiftScene').devRuntime;
    const actor = view.scene.getObjectByName('留影');
    return actor && ['Worn-hand', 'Worn-waist', 'Worn-leg', 'crowbar'].every(name => actor.getObjectByName(name));
  }, null, { timeout: 30000 });
  const sample = await step(page, 2);
  const state = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene');
    const actor = s.devRuntime.scene.getObjectByName('留影');
    let lights = 0;
    actor.traverseVisible(o => { if (o.isLight) lights++; });
    return {
      clock:s.devElapsedMs, hash:s.recovery.identity.signature, slot:s.arsenal.store.getEquipment().toolIds[0],
      visible:actor.visible, lights, position:[actor.position.x, actor.position.z],
      programs:window.__decoyReport?.(actor),
    };
  });
  assert.equal(sample.charges, 0);
  assert.equal(state.slot, null);
  assert.equal(sample.power.model, mirror);
  assert.deepEqual(state.position, [sample.power.point.x, sample.power.point.y]);
  assert(state.visible && !state.lights, JSON.stringify(state));
  assert(state.programs?.sameActor, 'The live decoy was not present during level warmup');
  // Unskinned crowbar, keeper and gloves, one-channel sash, three-channel trousers.
  assert(state.programs.drawn >= 4 && !state.programs.late, JSON.stringify(state.programs));
  return {...sample, ...state};
}

async function check(page) {
  await page.waitForFunction(() => window.__fieldReady);
  const held = async (key, frames) => {
    await page.keyboard.down(key);
    try { await step(page, frames); } finally { await page.keyboard.up(key); }
    return step(page, 3);
  };
  const initial = await step(page, 3);
  assert(initial.charges > 1 && !initial.power && !initial.uses);
  for (let i = 1; i <= initial.charges; i++) {
    if (i === initial.charges) await held('w', 9);
    const use = await held('q', 2);
    assert.equal(use.charges, initial.charges - i);
    assert.equal(use.uses, i);
    assert.equal(use.power.model, mirror);
    if (use.charges) {
      const expired = await step(page, Math.ceil(use.power.remainingMs * .03) + 3);
      assert(!expired.power, 'Previous decoy is still active');
    }
  }
  await held('s', 20);
  const before = await snapshot(page);
  console.log('Before reload', before.uses, before.power.id, before.programs);
  await page.reload();
  await page.locator('.joint-action:enabled').first().waitFor();
  const disk = await page.evaluate(() => JSON.parse(localStorage.getItem('coh-save-v1')).riftCheckpoint);
  const saved = disk.state.tools.catalog.effects.find(e => e.effectId === before.power.id);
  assert.equal(disk.elapsedMs, before.clock);
  assert.equal(saved.definitionId, mirror);
  assert.equal(saved.remainingTime, before.power.remainingMs);
  assert.equal(disk.state.tools.loadoutIds[0], null);
  await observeLoading(page);
  await freeze(page);
  await page.keyboard.press('Enter', { delay:85 });
  await page.waitForFunction(() => window.__fieldReady);
  assert.deepEqual(await page.evaluate(() => window.__game.scene.getScene('RiftScene').recovery.checkpoint), disk);
  const after = await snapshot(page);
  assert.equal(after.hash, before.hash);
  assert.equal(after.uses, before.uses);
  assert.equal(after.power.id, before.power.id);
  assert.deepEqual(after.position, before.position);
  const elapsed = after.clock - before.clock;
  assert(elapsed >= 0 && elapsed < 200);
  assert(Math.abs(before.power.remainingMs - after.power.remainingMs - elapsed) < .01);
  if (CAPTURE_DIR) {
    await mkdir(CAPTURE_DIR, { recursive:true });
    await page.screenshot({path:CAPTURE_DIR + '/last-mirror.png'});
    await writeFile(CAPTURE_DIR + '/last-mirror.json', JSON.stringify({job, before, after}, null, 2) + '\n');
  }
  const end = await step(page, Math.ceil(after.power.remainingMs * .03) + 3);
  assert(!end.power && !end.charges && end.uses === before.uses);
  assert(await page.evaluate(() => !window.__game.scene.getScene('RiftScene').devRuntime.scene.getObjectByName('留影')));
  console.log('PASS Last mirror charge, save, resume, skinned programs, expiry', after.programs);
}

let server;
try {
  if (!DEV_URL) {
    server = await createServer({logLevel:'error', server:{host:'127.0.0.1',port:5334,open:false,hmr:false,watch:null}});
    await server.listen();
    process.env.DEV_URL = server.resolvedUrls.local[0];
  }
  await withRift(job.grade, check, {
    world:job.world, seed:job.seed, walkToGate:true, duringDeparture:freeze,
    beforeDeparture:async page => {
      page.setDefaultTimeout(120000);
      await kit(page, job);
      await observeLoading(page);
    },
  });
} finally {
  await server?.close();
}
