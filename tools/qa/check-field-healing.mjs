// One unmodified save from the main menu through a saturated trip and healing.
// Reuse DEV_URL or serve locally. Fixed steps drive the clock in the rift.
// No control teleports, gear grants, manual assimilation or save injection.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { withRift } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';
import { havenControls } from '../haven/controls.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const out = process.env.CAPTURE_DIR;
if (out) await mkdir(out, {recursive:true});
const job = {world:'crystal-fibre', grade:'medium', seed:156, route:'linger', fixed:true, hz:20, limit:420};

async function check(page) {
  page.setDefaultTimeout(120000);
  const shot = async name => {
    if (!out) return;
    await page.waitForTimeout(790);
    await page.screenshot({path:out+'/'+name+'.png'});
  };
  const snapshot = () => page.evaluate(() => {
    const {assimilation, assimilationSources, healingCycles, kindlingReserve, modules, cycle} =
      JSON.parse(localStorage.getItem('coh-save-v1'));
    return {assimilation, sources:assimilationSources, healingCycles, kindlingReserve, cycle,
      integrity:Object.fromEntries(modules.map(m => [m.type, m.hp]))};
  });
  const active = async () => {
    await page.waitForFunction(() => {
      const s = window.__game.scene.getScene('PurificationScene');
      return s?.scene.isActive() && s.chamber && !s.menuEntry && !s.transitioning;
    });
    await page.waitForTimeout(750);
  };
  const press = key => page.keyboard.press(key, {delay:110});
  const {scene, facePoint, forwardUntil} = havenControls(page);
  try {
    await page.waitForFunction(() => window.__fieldReady);
    const result = await page.evaluate(async job =>
      (await import('/tools/field-routes/pilot.mjs')).runTrip(job), job);
    const {reason, hash, totals, world, start, end} = result;
    console.log('Field result', reason, world, hash, start.assim, end.assim, totals.saturatedMs);
    assert.equal(world, job.world);
    assert.equal(start.assim, 0);
    assert(result.saved && ['extract','player_died'].includes(reason));
    assert(totals.saturatedMs >= 5000 && end.assim > 0 && end.assim < 15);
    await page.locator('#rift-result-title').waitFor();
    await shot('result');
    await page.locator('#rift-result-continue').click();
    await page.getByText('归来之后', {exact:true}).waitFor();
    await page.locator('#impact-close-btn').click();
    await active();
    const before = await snapshot();
    assert(Math.abs(before.assimilation - end.assim) < .006);
    assert(Math.abs(before.sources.worlds[world] - before.assimilation) < 1e-7);
    assert.equal(before.healingCycles, 0);
    console.log('Retained after first return', before);

    // Re-enter from the title to check actual persistence and start at the hearth.
    await page.reload();
    await page.locator('.joint-action:enabled').first().waitFor();
    await press('Enter');
    await active();
    assert.equal((await scene()).nearTarget, 'rest');
    await facePoint(5.6, -.15);
    await forwardUntil(0);
    await facePoint(8.96, -4.63);
    await forwardUntil(-4.36);
    assert.equal((await scene()).route, 'upper');
    const target = await page.evaluate(async () =>
      (await import('/src/systems/last-light-layout.ts')).LAST_LIGHT_STATIONS.find(s => s.key === 'growth'));
    await facePoint(target.position[0], target.position[2]);
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(() =>
        window.__game.scene.getScene('PurificationScene').probeJourneyState().nearTarget === 'growth',
        null, {timeout:12000});
    } finally { await page.keyboard.up('w'); }
    await page.waitForTimeout(650);
    assert.equal((await scene()).nearTarget, 'growth');
    await press('e');
    await page.locator('#growth-panel').waitFor();
    await press('Tab');
    await page.locator('#healing-confirm-btn').waitFor();
    assert.equal(await page.locator('.healing-source').count(), 1);
    assert.match(await page.locator('.healing-source').innerText(), /晶化林床/);
    assert((await page.locator('.healing-change').innerText()).includes(before.assimilation.toFixed(1)+'%'));
    await shot('choice');
    await press('Escape');
    await page.locator('#growth-panel').waitFor({state:'hidden'});
    assert.deepEqual(await snapshot(), before);
    await page.waitForTimeout(850);
    await press('e');
    await page.locator('#growth-panel').waitFor();
    if (!await page.locator('#healing-confirm-btn').isVisible()) await press('Tab');
    await page.locator('#healing-confirm-btn').click();
    await page.getByText('疗愈之后', {exact:true}).waitFor();
    await shot('healed');
    const after = await snapshot();
    assert.equal(after.assimilation, 0);
    assert.deepEqual(after.sources.worlds, {});
    assert.equal(after.healingCycles, 1);
    assert.equal(after.kindlingReserve, before.kindlingReserve);
    assert.deepEqual(Object.keys(before.integrity).sort(), ['CORE','PURIFIER','STORAGE']);
    assert.deepEqual(Object.keys(after.integrity).sort(), Object.keys(before.integrity).sort());
    assert(Object.entries(after.integrity).some(([id, hp]) => hp < before.integrity[id]));
    console.log('One paid cycle', after);
    await page.locator('#impact-close-btn').click();
    await page.reload();
    await page.locator('.joint-action:enabled').first().waitFor();
    await press('Enter');
    await active();
    assert.deepEqual(await snapshot(), after);
    if (out) await writeFile(out+'/cycle.json', JSON.stringify({
      job, hash, reason, endMs:end.ms, saturatedMs:totals.saturatedMs, before, after,
    }, null, 2)+'\n');
    console.log('PASS full field → return → reload → keep → heal → reload');
  } catch (error) {
    console.error((await page.locator('body').innerText()).slice(-520));
    await shot('failed');
    throw error;
  }
}

if (process.env.DEV_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(process.env.DEV_URL))
  throw Error('Expected local Vite URL');
const server = process.env.DEV_URL ? undefined : await createServer({
  logLevel:'error', server:{ host:'127.0.0.1', port:0, open:false, hmr:false, watch:null },
});
try {
  if (server) {
    await server.listen();
    process.env.DEV_URL = server.resolvedUrls.local[0];
  }
  await withRift(job.grade, check, { ...job, walkToGate:true, duringDeparture:freeze });
} finally {
  await server?.close();
}
