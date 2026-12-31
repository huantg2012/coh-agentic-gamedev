import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
import { withRift, launchRiftBrowser } from '../crystal/browser.mjs';
import { kit } from './kit.mjs';
import { freeze, checkResume } from './reload.mjs';
import assert from 'node:assert/strict';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { DEV_URL, CAPTURE_DIR: out, JOBS } = process.env;
if (DEV_URL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(DEV_URL))
  throw Error('Expected local Vite URL');
if (!out) throw Error('Set CAPTURE_DIR to an isolated results directory');
const jobs = JOBS ? JSON.parse(await readFile(JOBS, 'utf8')) : process.argv.slice(2).map((v) => JSON.parse(v));
if (!jobs.length) throw Error('Supply one JSON job per argument or JOBS=path.json');
const server = DEV_URL
  ? null
  : await createServer({
      logLevel: 'error',
      server: { host: '127.0.0.1', port: Number(process.env.FIELD_PORT ?? 0),
        strictPort: true, open: false, hmr: false, watch: null },
    });
if (server) {
  await server.listen();
  process.env.DEV_URL = 'http://127.0.0.1:' + server.httpServer.address().port;
}
await mkdir(out, { recursive: true });
let browser,
  count = 0;
try {
  for (const job of jobs) {
    const { world, grade, seed, route, tag, natural } = job;
    const name = tag ?? [world, grade, seed, route].join('-');
    if (!/^[a-z0-9_-]+$/i.test(name)) throw Error('Invalid job name');
    const path = out + '/' + name;
    if (existsSync(path + '.json')) continue;
    if (!browser?.isConnected() || count >= 10) {
      await browser?.close();
      browser = await launchRiftBrowser();
      count = 0;
    }
    count++;
    const begin = Date.now();
    console.log('start', path);
    try {
      let result;
      await withRift(
        grade,
        async (page) => {
          page.setDefaultTimeout(240000);
          const shots = [],
            pending = [];
          if (job.capture && !job.fixed) {
            await page.exposeFunction('__fieldShot', (phase, ms) => {
              shots.push([phase, ms]);
              pending.push(page.screenshot({ path: path + '-' + phase + '.jpg', quality: 84 }));
            });
          }
          if (!job.fixed)
            await page.waitForFunction(() => window.__game.scene.getScene('RiftScene').devElapsedMs > 90);
          else await page.waitForFunction(() => window.__fieldReady);
          const load = Date.now();
          result = await page.evaluate(
            async (job) => (await import('/tools/field-routes/pilot.mjs')).runTrip(job),
            job,
          );
          if (job.resumeAt) {
            assert.equal(result.checkpoint, job.resumeAt, '未抵达预定读档时刻');
            result = await checkResume(page, job);
            return;
          }
          await Promise.all(pending);
          if (shots.length) result.shots = shots;
          result.wall = [load - begin, Date.now() - load];
          console.log(
            result.world,
            grade,
            seed,
            route,
            result.reason,
            result.choices.length,
            result.fights.length,
            result.end.hp,
            result.end.poll,
            result.end.fuel,
            result.end.load,
            result.end.ms,
            result.wall,
          );
          assert.equal(result.grade, grade);
          if (!natural) {
            assert.equal(result.world, world);
            assert.equal(result.requested, seed);
          }
          if (result.saved) {
            if (result.reason === 'extract') {
              await page.getByText('撤离成功', { exact: true }).waitFor({ timeout: 16000 });
              assert.equal(result.settled, result.end.fuel);
            }
            if (job.capture) {
              const title = page.locator('#rift-result-title');
              await title.waitFor({ timeout: 16000 });
              assert.equal(await title.textContent(), result.reason === 'extract' ? '撤离成功' : '阵亡');
              await page.waitForFunction(() =>
                document
                  .querySelector('.result-totals')
                  ?.getAnimations()
                  .every((a) => a.playState === 'finished'),
              );
              await page.keyboard.press('2');
              const ledger = page.locator('[data-receipt-page="1"]');
              await ledger.waitFor();
              const pace = ledger.getByText('追击与污染', { exact: true });
              await pace.scrollIntoViewIfNeeded();
              result.ledger = await ledger.innerText();
              assert(result.ledger.includes(result.pace.firstFullMs === undefined ? '污染未满' : '污染首次达到上限'));
              await page.screenshot({ path: path + '.jpg', quality: 88 });
            }
            await page.keyboard.press('r', { delay: 100 });
            await page.getByText('归来之后', { exact: true }).waitFor({ timeout: 18000 });
            result.returned = true;
          }
        },
        {
          browser,
          world,
          seed,
          natural,
          walkToGate: true,
          beforeDeparture: (page) => kit(page, job),
          duringDeparture: job.fixed ? freeze : undefined,
        },
      );
      await writeFile(path + '.json', JSON.stringify(result) + '\n');
    } catch (e) {
      console.error(path, e.stack?.slice(0, 1200));
      process.exitCode = 1;
    }
  }
} finally {
  await browser?.close();
  await server?.close();
}
