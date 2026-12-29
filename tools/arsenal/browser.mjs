/** Disposable Vite + Chrome run. Never attaches to the player's profile or reads a disk save. */
import assert from 'node:assert/strict';
import { createServer, preview } from 'vite';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { checkRelease, checkEvidence, checkDyeFolio } from './release-browser.mjs';
import { checkBody } from './body-browser.mjs';
import { checkConsole } from './console-browser.mjs';
import { checkCold, replayBrokenWeapon } from './production-browser.mjs';
import { checkExtract } from './extraction-browser.mjs';
import { checkMelee } from './melee-browser.mjs';
import { checkFocus } from './focus-browser.mjs';
import { checkAllWeapons } from './weapon-browser.mjs';
import { checkWeaponStudy } from './weapon-study-browser.mjs';
import { checkPractice } from './practice-browser.mjs';
import { checkPracticeWeapons } from './practice-weapons.mjs';
import { checkAtlas } from './atlas-browser.mjs';
import { checkStudyUI } from './study-browser.mjs';
import { checkRun, checkFitting, checkSearch, checkTerrain } from './field-browser.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const dir = process.env.ARSENAL_PROOFS;
if (dir) await mkdir(dir, { recursive: true });
const url = process.env.ARSENAL_URL;
if (url && !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url)) throw Error('Expected local Vite URL');
const targets = new Set(process.argv.slice(2));
const built = targets.has('release');
if (built && Array.from(targets).some((t) => !['release', 'evidence', 'cold', 'salvage', 'study', 'console'].includes(t)))
  throw Error('请选择开发服务或正式包中的一种检查');
const server = url
  ? null
  : built
    ? await preview({ preview: { host: '127.0.0.1', port: 5229, open: false }, logLevel: 'error' })
    : await createServer({ server: { host: '127.0.0.1', port: 5219, open: false, watch: null, hmr: false }, logLevel: 'error' });
let browser;
try {
  if (!built) await server?.listen();
  const base = (url || server.resolvedUrls.local[0]).replace(/\/?$/, '/');
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-dev-shm-usage'],
  });
  const checks = {
    cold: checkCold,
    extract: checkExtract,
    atlas: checkAtlas,
    study: checkStudyUI,
    fit: checkFitting,
    run: checkRun,
    search: checkSearch,
    terrain: checkTerrain,
    motion: checkWeaponStudy,
    practice: checkPractice,
  };
  // The live weapon sweep is much longer than the UI checks.
  // The live patrol depends on the world chosen for this unseeded new game.
  if (targets.has('release')) checks.release = checkRelease;
  if (targets.has('replay')) checks.replay = async (api) => {
    const checkpoint = await checkRun(api);
    const dist = await preview({ preview: { host: '127.0.0.1', port: 5229, open: false }, logLevel: 'error' });
    try {
      await replayBrokenWeapon(api, dist.resolvedUrls.local[0], checkpoint);
    } finally {
      await dist.close();
    }
  };
  if (targets.has('evidence')) checks.evidence = checkEvidence;
  if (!targets.size || targets.has('dye-folio')) checks['dye-folio'] = checkDyeFolio;
  if (targets.has('salvage')) checks.salvage = (api) => checkCold(api, true);
  if (targets.has('melee')) checks.melee = checkMelee;
  if (targets.has('focus')) checks.focus = checkFocus;
  if (targets.has('console')) checks.console = checkConsole;
  if (targets.has('body')) checks.body = checkBody;
  if (!targets.size || targets.has('dye-ui')) checks['dye-ui'] = (await import('./dye-ui-browser.mjs')).checkDyeUI;
  if (!targets.size || targets.has('dye-field')) checks['dye-field'] = (await import('./dye-field-browser.mjs')).checkDyeField;
  if (targets.has('dye-perf')) checks['dye-perf'] = (await import('../outfit/dye/benchmark.mjs')).checkDyePerformance;
  if (targets.has('weapons')) checks.weapons = checkAllWeapons;
  if (targets.has('practice-weapons')) checks['practice-weapons'] = checkPracticeWeapons;
  for (const target of targets) assert.ok(Object.hasOwn(checks, target), 'Unknown target ' + target);
  for (const [name, check] of Object.entries(checks)) {
    if (targets.size && !targets.has(name)) continue;
    const context = await browser.newContext({ viewport: { width: 1440, height: 928 }, deviceScaleFactor: 1 });
    const errors = [];
    context.on('page', (p) => {
      p.on('pageerror', (e) => {
        errors.push(e.stack);
        console.error(e.message);
      });
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text() + ' ' + m.location().url);
      });
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push([r.status(), r.url()]);
      });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(22000);
    const sleep = (ms) => page.waitForTimeout(ms);
    const loc = (q) => page.locator(q).first();
    const wait = (q, timeout = 25000) => loc(q).waitFor({ timeout });
    const goto = async (route = 'equipment.html') => page.goto(base + route, { waitUntil: 'domcontentloaded' });
    const shot = async (file, ms = 180, selector) => {
      await sleep(ms);
      if (dir) await (selector ? loc(selector) : page).screenshot({ path: join(dir, file + '.png') });
    };
    try {
      await check({
        page,
        goto,
        wait,
        sleep,
        shot,
        loc,
        ev: (fn, data) => page.evaluate(fn, data),
        click: (q) => loc(q).click(),
        fill: (q, value) => loc(q).fill(value),
        size: (width, height) => page.setViewportSize({ width, height }),
      });
      assert.deepEqual(errors, []);
    } catch (error) {
      console.error(
        name,
        errors,
        await page
          .locator('body')
          .innerText({ timeout: 3000 })
          .then((s) => s.slice(-320))
          .catch(() => ''),
      );
      if (dir) await shot('failed-' + name).catch(() => {});
      throw error;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server?.close();
}
