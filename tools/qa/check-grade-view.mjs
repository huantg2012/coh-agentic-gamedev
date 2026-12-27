// Verify the real default view rather than inferring visibility from the data
// table. Stop on the first playable frame, let the title fade, then take a shot.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchRiftBrowser, withRift } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';
import { kit } from '../field-routes/kit.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { CAPTURE_DIR: dir, WORLD, SEED, BASELINE, GOGGLES } = process.env;
const beforeDeparture = GOGGLES ? page => kit(page, {kit:['mask_watch'],keepStarter:true}) : undefined;
if (dir) await mkdir(dir, {recursive:true});
const server = await createServer({ logLevel:'error',
  server: { host:'127.0.0.1', port:5327, open:false, hmr:false, watch:null } });
let browser;
try {
  await server.listen();
  const { metresText } = await server.ssrLoadModule('/src/config/rift-distance.ts');
  process.env.DEV_URL = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = await launchRiftBrowser();
  const results = [];
  for (const world of WORLD ? [WORLD] : ['crystal-fibre','cinder-ridge','ruptured-film']) {
    let previous;
    for (const grade of ['low','medium','severe']) {
      const seed = Number(SEED ?? 2);
      let estimate;
      const inspectGrade = BASELINE ? undefined : async page => {
        const distance = page.locator('.inventory-grade-sight');
        const text = await distance.innerText();
        assert.match(text, /^预计视距 \d+\.\d 米$/);
        estimate = text.slice('预计视距 '.length);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        assert(await distance.evaluate(el => {
          const a = el.getBoundingClientRect();
          const b = document.querySelector('.inventory-grade-resources').getBoundingClientRect();
          const title = document.querySelector('.inventory-grade-risk');
          const t = title.getBoundingClientRect();
          const bounds = el.closest('.inventory-grade-facts').getBoundingClientRect();
          const scale = bounds.width / el.closest('.inventory-grade-facts').offsetWidth;
          const line = parseFloat(getComputedStyle(title).lineHeight);
          return a.width > 0 && t.height <= (line + 1) * scale && t.right + 10 * scale <= a.left
            && a.right + 12 * scale <= b.left && b.right <= bounds.right + 1 && t.left >= bounds.left;
        }), 'grade headline wrapped or the forecast crowds the reward');
        if (dir && world === 'crystal-fibre') {
          await page.waitForTimeout(600);
          await page.screenshot({path:dir+'/preview-'+grade+'.png'});
        }
      };
      const inspectFit = BASELINE ? undefined : async page => {
        const row = page.locator('.fit-row').filter({hasText:'预计视距'});
        assert.equal(await row.locator('b').last().innerText(), estimate);
        if (world !== 'crystal-fibre') return;
        await page.locator('.fit-nav [data-section=total]').click();
        const toggle = page.locator('.fit-options .fit-option').first();
        assert.equal(await toggle.innerText(), '污染 15');
        const columns = await page.locator('.fit-scenarios tr').filter({hasText:'视距'}).locator('td').allTextContents();
        assert.deepEqual(columns.slice(0, 3), [estimate, estimate, estimate]);
        assert.match(columns[3], /^\d+\.\d 米$/);
        assert(parseFloat(columns[3]) < parseFloat(estimate));
        if (dir) await page.screenshot({path:dir+'/fit-'+grade+'.png'});
        await toggle.click();
        assert.equal(await toggle.innerText(), '污染 75');
        assert.equal(await page.locator('.fit-row').filter({hasText:'污染 75 时视距'}).locator('b').last().innerText(), columns[3]);
        await toggle.click();
        assert.equal(await row.locator('b').last().innerText(), estimate);
        await page.locator('.fit-nav [data-section=gear]').click();
      };
      await withRift(grade, async page => {
        await page.waitForFunction(() => window.__fieldReady);
        await page.waitForTimeout(1050);
        const sample = await page.evaluate(() => {
          const s = window.__game.scene.getScene('RiftScene');
          const v = s.devRuntime;
          const w = v.world, p = w.pollution;
          return {
            world:w.definition.profile, grade:w.definition.grade, seed:w.sample.seed, start:s.chaos.getValue(),
            hud:document.querySelector('.rift-sight-value')?.textContent,
            reach:s.visibility.getEffectiveRadius(0), render:v.context.crystal.range(),
            haze:v.haze.uniforms.reach.value, edge:v.haze.uniforms.edge.value, fog:v.mist.density,
            paints:p.pins.paintFloors.length, volumes:p.volumes.length,
            affected:p.paintAreaPx + p.volumeAreaPx,
            forms:p.forms.length,
          };
        });
        // Compare the raw range before rounding. Only the horizontal
        // visibility radius is a distance, independent of camera pitch.
        sample.distance = metresText(sample.reach);
        if (!BASELINE) {
          const first = await page.evaluate(() => window.__entrySight);
          assert.equal(first?.elapsed, 0, '未测到进场时的第一帧');
          assert.equal(first.hud, metresText(first.reach), '入场第一帧的视距应与当前行装一致');
          assert.equal(first.hud, estimate);
          assert.equal(sample.hud, sample.distance, '场内视距应与玩家当前位置一致');
          assert.equal(sample.distance, estimate, 'The displayed horizon must match the field');
          // Actual 14% sight equipment, with the original starter weapon.
          const expected = GOGGLES ? {low:'16.8 米',medium:'12.7 米',severe:'9.7 米'}
            : {low:'14.7 米',medium:'11.2 米',severe:'8.5 米'};
          assert.equal(estimate, expected[grade]);
        }
        results.push(sample);
        console.log(sample.world, sample.grade, '开场水平视距', sample.distance,
          '地面异常', sample.paints, '空气异常', sample.volumes, '实际种子', sample.seed);
        if (dir) await page.screenshot({path:dir+'/'+world+'-'+grade+'.png'});
        assert.equal(sample.world,world);
        assert.equal(sample.grade,grade);
        assert.equal(sample.reach,sample.render);
        // The forest edge can shorten the fog shader's reach locally.
        if (sample.edge === 0) assert.equal(sample.reach,sample.haze);
        else assert(sample.haze <= sample.reach);
        // Lens grade and current personal pollution are separate inputs.
        assert(Math.abs(sample.start - 15) < .2, 'unexpected initial pollution');
        assert(sample.haze > 0 && sample.fog > 0 && sample.forms === sample.paints + sample.volumes);
        if (!BASELINE && previous) {
          assert(previous.reach > sample.reach * 1.15);
          assert(previous.paints < sample.paints && previous.volumes < sample.volumes);
        }
        previous=sample;
      }, { browser, world, seed, walkToGate:true, beforeDeparture, inspectGrade, inspectFit, duringDeparture:freeze });
    }
  }
  if (dir) await writeFile(dir + '/views.json', JSON.stringify(results,null,2));
} finally {
  await browser?.close();
  await server.close();
}
