// Fresh Chrome context per scenario. High-burden and tie cases initialise
// a body. Every scenario selects a world through the production UI.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchRiftBrowser, withRift } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';
import { openHealingFromHearth } from '../haven/controls.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const out = process.env.CAPTURE_DIR;
if (out) await mkdir(out, { recursive: true });
const cases = [
  { tag: 'contact', world: 'crystal-fibre', grade: 'low', route: 'greedy', seed: 156, source: null },
  { tag: 'friendly', world: 'crystal-fibre', grade: 'severe', route: 'avoid', seed: 156, source: 'crystal-fibre' },
  { tag: 'lethal', world: 'cinder-ridge', grade: 'severe', route: 'greedy', seed: 156, source: 'crystal-fibre' },
  { tag: 'tie-reload', world: 'crystal-fibre', grade: 'low', route: 'attack', seed: 156, source: 'cinder-ridge',
    points: 6, resumeAt: 'second-search' },
];
const shot = async (page, name) => {
  if (!out) return;
  await page.waitForTimeout(750);
  await page.screenshot({ path: out + '/' + name + '.png' });
};
const disk = () => {
  const { assimilation, assimilationSources, assimilationProgress, cycle, kindlingReserve, healingCycles, modules } =
    JSON.parse(localStorage.getItem('coh-save-v1'));
  return { assimilation, sources: assimilationSources, progress: assimilationProgress, cycle,
    kindlingReserve, healingCycles, integrity: Object.fromEntries(modules.map(m => [m.type, m.hp])) };
};
const binding = async (page, source, seed, points) => {
  await page.evaluate(async ({ source, seed, points }) => {
    // DEV fixes only layout. No ?rift= override, inventory, movement, AI or combat fixtures.
    history.replaceState(null, '', '/?seed=' + seed);
    if (!source) return;
    const path = '/src/managers/game-state.ts';
    const url = performance.getEntriesByType('resource').find(e => new URL(e.name).pathname === path)?.name ?? path;
    const { gameState } = await import(url);
    gameState.setAssimilation(points, source);
  }, { source, seed, points });
};
async function checkTiedReload(page, job, trip) {
  assert.equal(trip.checkpoint, 'second-search');
  const original = await page.evaluate(disk);
  assert.equal(original.assimilation, 12);
  assert.equal(original.progress.trip.searches, 2);
  assert.deepEqual(original.sources.worlds, { [job.world]: 6, [job.source]: 6 });
  assert([job.world, job.source].includes(original.progress.primary));
  const effect = await page.evaluate(() => window.__game.scene.getScene('RiftScene').chaos.getPrimary());
  assert.equal(effect.primary, original.progress.primary);
  assert.equal(effect.points, 6);
  for (let round = 0; round < 2; round++) {
    await page.reload();
    await page.locator('.joint-action:enabled').first().waitFor();
    await freeze(page);
    await page.keyboard.press('Enter', { delay: 85 });
    await page.waitForFunction(() => window.__fieldReady);
    const live = await page.evaluate(() => window.__game.scene.getScene('RiftScene').chaos.getPrimary());
    assert.deepEqual(live, effect);
    assert.deepEqual(await page.evaluate(disk), original);
  }
  console.log('PASS two cold reloads after first contact', effect.primary, effect.relation, effect.points);
}
async function resumeHearth(page) {
  await page.reload();
  await page.locator('.joint-action:enabled').first().waitFor();
  await page.keyboard.press('Enter', { delay: 110 });
  await page.waitForFunction(() => {
    const s = window.__game.scene.getScene('PurificationScene');
    return s?.scene.isActive() && s.chamber && !s.menuEntry && !s.transitioning && document.body.innerText.includes('坐下');
  });
  await page.waitForTimeout(750);
}

/** Keep one unmodified save for both trips. Check that the menu's promise
 * matches the actual transaction and that a reload cannot restore the offer. */
async function checkReturnChoice(page, action, expected) {
  const before = await page.evaluate(disk);
  const offer = before.progress.opportunity;
  assert(offer.searches >= 2);
  assert.equal(offer.impactOccurred, action === 'target');
  await resumeHearth(page);
  assert.deepEqual(await page.evaluate(disk), before);
  await openHealingFromHearth(page);
  assert.equal(await page.locator('[data-healing-action=deepen]').count(), 0);
  await page.locator('[data-healing-source=crystal-fibre]').click();
  const price = await page.locator('#healing-price').innerText();
  assert.match(price, /归返机会 1 次.*薪柴 0.*无额外冲击/s);
  const preview = await page.locator('.healing-change').innerText();
  await shot(page, 'return-' + action);
  if (action === 'keep') {
    assert(await page.locator('#healing-confirm-btn').isDisabled());
    assert.match(await page.locator('[data-healing-reason]').innerText(), /免受冲击/);
    await page.keyboard.press('Escape');
  } else {
    assert.match(preview, /6%.*0%/s);
    await page.locator('#healing-confirm-btn').click();
  }
  await page.locator('#growth-panel').waitFor({ state: 'hidden' });
  const after = await page.evaluate(disk);
  assert.equal(after.assimilation, expected);
  assert.deepEqual(after.sources.worlds, expected ? { 'crystal-fibre': expected } : {});
  if (action === 'keep') assert.deepEqual(after, before);
  else assert.equal(after.progress.opportunity, null);
  for (const key of ['integrity', 'cycle', 'healingCycles', 'kindlingReserve']) assert.deepEqual(after[key], before[key]);
  assert.deepEqual(after.progress.route, before.progress.route);
  await resumeHearth(page);
  assert.deepEqual(await page.evaluate(disk), after);
  console.log('PASS', action, before.assimilation, '→', after.assimilation, 'fuel', after.kindlingReserve, after.integrity);
  return { price, preview, before, after };
}

async function checkSecondReturn(page, job) {
  const keep = await checkReturnChoice(page, 'keep', 6);
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(() => document.body.innerText.includes('踏入裂隙'), null, { timeout: 12000 });
  } finally { await page.keyboard.up('a'); }
  await page.keyboard.press('e', { delay: 110 });
  await page.locator('[data-departure-grade="low"]').first().click();
  await page.locator('[data-destination="crystal-fibre"]').click();
  assert.match(await page.locator('.rift-relation').innerText(), /同源/);
  await page.getByRole('button', { name: '整理行装' }).click();
  await page.getByRole('button', { name: /踏入裂隙/ }).click();
  await freeze(page);
  await page.waitForFunction(() => window.__fieldReady, null, { timeout: 180000 });
  const result = await page.evaluate(async job =>
    (await import('/tools/field-routes/pilot.mjs')).runTrip({ ...job, fixed: true, hz: 30, limit: 180 }), job);
  console.log('Second trip', result.reason, result.end.searches, result.end.assim, result.end.hp, result.end.fuel);
  assert.equal(result.reason, 'extract');
  assert.equal(result.end.assim, 6);
  assert.match(await page.locator('.result-assimilation').innerText(), /定向疗愈/);
  await page.locator('#rift-result-continue').click();
  assert.match(await page.locator('#impact-result-panel').innerText(), /获得一次定向疗愈机会/);
  await shot(page, 'opportunity');
  await page.locator('#impact-close-btn').click();
  await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene')?.scene.isActive());
  const target = await checkReturnChoice(page, 'target', 0);
  assert.equal(target.after.progress.route.remaining, 1);
  if (out) await writeFile(out + '/adjustments.json', JSON.stringify({ keep, target }, null, 2) + '\n');
}

async function run(browser, job) {
  const { tag, world, grade, seed, source, points = 100 } = job;
  const lethal = !!source && world !== source && points >= 90;
  console.log('Start', tag, world, grade, seed);
  let estimate;
  const choose = async page => {
    const destinations = page.locator('[data-destination]:enabled');
    assert.equal(await destinations.count(), 3);
    const first = destinations.first();
    await first.click();
    await page.keyboard.press('ArrowRight');
    assert.equal(await destinations.nth(1).getAttribute('aria-pressed'), 'true');
    await page.locator('[data-destination="' + world + '"]').click();
    assert.equal(await page.locator('[data-destination][aria-pressed=true]').getAttribute('data-destination'), world);
    const copy = await page.locator('.rift-relation').innerText();
    assert.match(copy, !source ? /首次/ : world === source ? /友好/ : lethal ? /致命/ : /异源/);
    estimate = await page.locator('.inventory-grade-sight').innerText();
    await shot(page, tag + '-gate');
    const layout = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      return [rect('.inventory-grade-facts').bottom, rect('.inventory-prepare-narration').top,
        rect('.inventory-bottom').top, rect('.inventory-header').right, rect('#inventory-panel').right];
    });
    assert(layout[0] <= Math.min(layout[1], layout[2]) + 1 && layout[3] < layout[4], JSON.stringify(layout));
  };
  const proceed = async page => {
    if (lethal) {
      const prompt = page.getByRole('alertdialog');
      await prompt.waitFor();
      await shot(page, tag + '-warning');
      assert(await prompt.locator('.paper-tab').evaluate(el=>getComputedStyle(el).backgroundImage.includes('tab.svg')));
      assert.equal(await page.locator('.fit-knobs').isVisible(), false);
      assert.equal(await page.locator('.fit-body>svg').isVisible(), false);
      assert.equal(await page.evaluate(() => document.activeElement.matches('.rift-danger .paper-tab')), true);
      assert.doesNotMatch(await prompt.innerText(), /%|倍|移速/);
      assert.match(await prompt.innerText(), /一击.*可能/);
      assert.equal(await page.locator('.fit-room .fit-drawer').isVisible(), false);
      await page.keyboard.press('Escape');
      assert.equal(await prompt.count(), 0);
      assert.equal((await page.evaluate(disk)).cycle, 0);
      await page.keyboard.press('Shift+Enter');
      await prompt.waitFor();
      await page.getByRole('button', { name: '仍然出发' }).click();
    }
    await freeze(page);
  };
  await withRift(grade, async page => {
    page.setDefaultTimeout(75000);
    await page.waitForFunction(() => window.__fieldReady);
    const field = await page.evaluate(async () => {
      const s = window.__game.scene.getScene('RiftScene');
      const { metresText } = await import('/src/config/rift-distance.ts');
      return {
        package: s.recovery.identity.generation.package.id, mode: s.chaos.exportRuntimeState().assimilationMode,
        effect: s.chaos.getPrimary(), sight: metresText(s.visibility.getEffectiveRadius(0)),
        speed: s.chaos.getModulators().speedMult, hud: document.querySelector('#rift-hud-affinity')?.textContent,
      };
    });
    console.log('Entered', tag, field);
    assert.equal(field.mode, 'primary-v2');
    assert.equal(field.package, 'r100-' + world);
    assert.equal(field.effect.primary, source);
    assert.equal(field.effect.friendly, source === world);
    assert.equal(field.effect.lethal, lethal);
    assert.equal(estimate, '预计视距 ' + field.sight);
    await shot(page, tag + '-field');
    const trip = await page.evaluate(async job =>
      (await import('/tools/field-routes/pilot.mjs')).runTrip({ ...job, fixed: true, hz: 30, limit: 180 }), job);
    if (job.resumeAt) return checkTiedReload(page, job, trip);
    const { reason, saved, hash, start, decision, second, end } = trip;
    const beforeReturn = await page.evaluate(disk);
    console.log('Result', tag, hash, reason, decision?.assim, second?.assim, end.assim, end.hp, end.fuel, end.pursuit);
    if (out) await writeFile(out + '/' + tag + '.json', JSON.stringify(
      { job, field, estimate, hash, reason, saved, start, decision, second, end, beforeReturn }, null, 2) + '\n');
    assert(saved && ['extract', 'player_died'].includes(reason));
    assert.equal(beforeReturn.progress.trip.worldId, world);
    if (!source) {
      assert.equal(decision.assim, 0);
      assert(second.poll < 100 && second.assim === 6 && second.searches === 2);
      assert.equal(beforeReturn.progress.primary, world);
      assert.equal(reason, 'extract');
    } else if (world === source) assert.equal(end.pursuit, 0);
    await page.locator('#rift-result-title').waitFor();
    assert.equal(await page.locator('.toast-inline:is([data-channel="field-loot"],[data-channel="pickup"])').count(), 0);
    await shot(page, tag + '-receipt');
    await page.locator('#rift-result-continue').click();
    await page.locator('#impact-close-btn').waitFor();
    await page.locator('#impact-close-btn').click();
    await page.waitForFunction(() => window.__game.scene.getScene('PurificationScene')?.scene.isActive());
    const after = await page.evaluate(disk);
    assert.equal(after.progress.trip, null);
    assert.equal(after.progress.route.remaining, 2);
    assert.equal(after.assimilation, beforeReturn.assimilation);
    if (!source) await checkSecondReturn(page, job);
    console.log('PASS', tag);
  }, { natural: true, walkToGate: true, browser, beforeDeparture: page => binding(page, source, seed, points),
    inspectGrade: choose, duringDeparture: proceed });
}

if (process.env.DEV_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(process.env.DEV_URL))
  throw Error('Expected local Vite URL');
const server = process.env.DEV_URL ? undefined : await createServer({
  logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
});
const browser = await launchRiftBrowser();
try {
  if (server) { await server.listen(); process.env.DEV_URL = server.resolvedUrls.local[0]; }
  const selected = cases.filter(row => !process.env.CASE || process.env.CASE === row.tag);
  assert(selected.length > 0);
  for (const job of selected) await run(browser, job);
} finally {
  await browser.close();
  await server?.close();
}
