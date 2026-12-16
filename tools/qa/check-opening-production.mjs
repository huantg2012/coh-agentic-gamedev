/** Exercise the built root entry in an isolated browser, never the user's save.
 * OPENING_PRODUCTION_URL defaults to the local vite preview on 3028. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ??
    pathToFileURL(
      path.join(
        homedir(),
        '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs',
      ),
    ).href
);
const url = process.env.OPENING_PRODUCTION_URL ?? 'http://127.0.0.1:3028/';
const out = process.env.OPENING_PRODUCTION_OUT ?? '/tmp/harbour-qa';
const key = 'coh-save-v1',
  checks = [],
  errors = [],
  requests = [],
  failures = [];
const hash = (value) => createHash('sha256').update(value).digest('hex');
const sourceFingerprints = Object.fromEntries(
  [
    'src/scenes/main-menu-scene.ts',
    'src/main.ts',
    'src/scenes/boot-scene.ts',
    'src/scenes/menu-entry-transition.ts',
    'src/art/harbour-motion.ts',
    'src/art/harbour-mark.ts',
    'public/assets/art/last-lamplighter.svg',
    'src/ui/dom/main-menu.css',
    'public/assets/art/keeper-at-dusk.webp',
  ].map((file) => [file, hash(readFileSync(file))]),
);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROMIUM_EXECUTABLE_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
let page;
const make = async (record, unavailable = false) => {
  await page?.context().close();
  const context = await browser.newContext({ viewport: { width: 1152, height: 768 } });
  await context.route('**/__opening-qa', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
  );
  const p = await context.newPage();
  p.on('pageerror', (error) => errors.push(String(error)));
  p.on('request', (request) => requests.push(request.url()));
  p.on('response', (response) => {
    if (response.status() >= 400) failures.push([response.status(), response.url()]);
  });
  await p.goto(new URL('/__opening-qa', url).href);
  if (record !== undefined) await p.evaluate(([k, value]) => localStorage.setItem(k, value), [key, record]);
  if (unavailable)
    await context.addInitScript((k) => {
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function (name) {
        if (name === k) throw new DOMException('QA unavailable', 'SecurityError');
        return get.call(this, name);
      };
    }, key);
  await p.goto(url);
  await p.locator('.joint-action:enabled').first().waitFor({ timeout: 60000 });
  return p;
};
const saved = (p) => p.evaluate((k) => localStorage.getItem(k), key);
const shot = async (name) => {
  await page.waitForTimeout(710);
  const ok = await page.evaluate(() => {
    const bounds = document.querySelector('.joint-title').getBoundingClientRect();
    const foot = document.querySelector('.joint-foot').getBoundingClientRect();
    return [...document.querySelectorAll('.joint-copy,.joint-action,.joint-warning,.joint-summary')].every(
      (el) => {
        if (!el.offsetWidth) return true;
        const b = el.getBoundingClientRect();
        return (
          b.left >= bounds.left - 1 &&
          b.right <= bounds.right + 1 &&
          b.top >= bounds.top &&
          b.bottom < foot.top
        );
      },
    );
  });
  assert(ok, name + ' title fits above control hints');
  await page.screenshot({ path: out + '/' + name + '.jpg', quality: 96 });
};
const haven = async (p) => {
  await p.locator('#purif-hud #purif-report-entry').waitFor({ timeout: 30000 });
  await p.locator('#menu-entry-transition').waitFor({ state: 'detached', timeout: 30000 });
  assert.equal(await p.locator('.joint-title').count(), 0);
  assert.equal(await p.locator('.joint-title-motion').count(), 0);
  assert.equal(await p.locator('canvas[data-last-light-renderer="haven-shoulder"]').count(), 1);
};
try {
  page = await make();
  assert.equal(
    new URL(await page.locator('.joint-art').getAttribute('src'), url).pathname,
    '/assets/art/keeper-at-dusk.webp',
  );
  assert.equal(await page.locator('.joint-title-motion').count(), 1);
  assert.equal(await page.locator('.joint-controls').count(), 0);
  checks.push('built root loads the harbour, one motion canvas and no DEV controls');
  await shot('start');
  const motion = page.locator('.joint-title-motion');
  const sample = () =>
    motion.evaluate((c) => {
      const g = c.getContext('2d');
      return [
        [659, 415, 18, 20],
        [533, 387, 100, 48],
        [574, 97, 85, 103],
      ].map((r) => g.getImageData(...r).data.reduce((n, x) => n + x, 0));
    });
  const first = await sample();
  await page.waitForTimeout(780);
  const second = await sample();
  assert(first.every((n, i) => n > 0 && n !== second[i]));
  checks.push('live lamp, ocean and eclipse pixels change independently');

  await page.locator('.joint-action').first().focus();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));

  const frozen = await page.locator('.joint-title-motion').getAttribute('data-motion-time');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.joint-title-motion').getAttribute('data-motion-time'), frozen);
  await page.keyboard.down('Enter');
  for (let i = 0; i < 8; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await page.waitForTimeout(200);
  assert.equal(await saved(page), null);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(
    (t) => document.querySelector('.joint-title-motion').dataset.motionTime !== t,
    frozen,
  );
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true })),
  );
  assert.equal(await page.locator('.joint-title').count(), 1);
  assert.equal(await page.locator('#menu-entry-transition').count(), 0);
  checks.push('dispatched blur freezes title; no save or activation on held Enter, motion resumes on focus');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(
    () => {
      const c = document.querySelector('.joint-title-motion');
      return !c
        .getContext('2d')
        .getImageData(0, 0, c.width, c.height)
        .data.some((v, i) => i % 4 === 3 && v !== 0);
    },
    null,
    { timeout: 5000 },
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  checks.push('production reduced-motion clears the overlay');

  await page.getByRole('button', { name: '新游戏', exact: true }).click();
  await page.locator('#menu-entry-transition[data-mode=new]').waitFor();
  await page.waitForTimeout(165);
  await page.screenshot({ path: out + '/depart.jpg', quality: 94 });
  await haven(page);
  const record = await saved(page);
  assert(record && JSON.parse(record).modules.length === 3);
  await page.screenshot({ path: out + '/haven.jpg', quality: 94 });
  checks.push('real start enters promoted haven, removes title motion and persists a full save');
  await page.reload();
  await page.getByRole('button', { name: '继续游戏', exact: true }).waitFor({ timeout: 60000 });
  await page.locator('.joint-action:enabled').first().waitFor();
  assert.equal(await saved(page), record);
  assert.equal(await page.locator('.joint-summary-row').count(), 3);
  checks.push('reload reads the genuine created save and restores Continue plus three summary rows');
  await shot('continue');
  await page.keyboard.press('ArrowDown');
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /新游戏/);
  await page.keyboard.press('Enter');
  await shot('confirm');
  assert.equal(await page.locator('.joint-title').getAttribute('data-menu-mode'), 'overwrite');
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /继续已保存/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.joint-title').getAttribute('data-menu-mode'), 'root');
  assert.equal(await saved(page), record);
  checks.push('restart confirmation defaults to keeping the record; Escape preserves exact bytes');
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await haven(page);
  const resumed = JSON.parse(await saved(page)),
    original = JSON.parse(record);
  for (const field of ['modules', 'cycle', 'tide', 'growth', 'kindlingReserve'])
    assert.deepEqual(resumed[field], original[field]);
  checks.push('real Continue returns to haven with modules, cycle, tide, growth and reserve retained');

  page = await make('{"broken":"preserve-me"');
  await page.getByRole('button', { name: '新游戏', exact: true }).click();
  assert.equal(await page.locator('.joint-title').getAttribute('data-menu-mode'), 'overwrite');
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /保留记录/);
  await shot('damaged');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.joint-title').getAttribute('data-menu-mode'), 'root');
  assert.equal(await saved(page), '{"broken":"preserve-me"');
  checks.push(
    'malformed existing record is not treated as empty; default confirmation preserves exact bytes',
  );

  // Explicit replacement is exercised on disposable malformed bytes only.
  await page.getByRole('button', { name: '新游戏', exact: true }).click();
  await page.getByRole('button', { name: '清除后进入', exact: true }).click();
  await haven(page);
  assert.equal(JSON.parse(await saved(page)).modules.length, 3);
  checks.push('explicit replacement creates a complete new record');
  page = await make(undefined, true);
  await page.getByRole('button', { name: '新游戏', exact: true }).click();
  assert.match(await page.locator('.joint-warning').innerText(), /无法安全创建记录/);
  assert.equal(await page.locator('#purif-hud').count(), 0);
  assert.equal(await page.locator('.joint-title').count(), 1);
  checks.push('unreadable storage blocks starting instead of resetting progress');

  await shot('unavailable');
  const active = JSON.stringify(
    JSON.parse(readFileSync('tools/recovery/fixtures/open-native-active.json', 'utf8')).record,
  );
  page = await make(active);
  // Suspend the generation worker to reach a genuine pending load without racing it.
  await page.evaluate(() => {
    const RealWorker = window.Worker;
    window.Worker = class extends RealWorker {
      constructor(url, options) {
        super(url, options);
        if (options?.name === 'rift-generation') {
          this.postMessage = () => {
            window.failGeneration = () =>
              this.dispatchEvent(new ErrorEvent('error', { message: 'test generation failure' }));
          };
        }
      }
    };
  });
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.locator('[data-menu-mode=loading]').waitFor();
  await shot('loading');
  await page.keyboard.press('Escape');
  await page.locator('[data-menu-mode=root]').waitFor();
  assert.equal(await saved(page), active);
  checks.push('cancel pending native generation leaves exact active record');
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.evaluate(() => window.failGeneration());
  await page.waitForTimeout(250);
  if (await page.locator('[data-menu-mode=loading]').count())
    await page.evaluate(() => window.failGeneration());
  await page.locator('[data-menu-mode=abandon]').waitFor({ timeout: 6000 });
  await shot('interrupted');
  assert.match(await page.locator('.joint-action.is-selected').innerText(), /保留记录/);
  await page.keyboard.press('Escape');
  assert.equal(await saved(page), active);
  checks.push('interrupted native preparation defaults to keep, Escape retains exact bytes');
  assert.equal(requests.filter((request) => new URL(request).pathname.startsWith('/docs/')).length, 0);
  assert.equal(errors.length, 0);
  assert.equal(failures.length, 0);
  checks.push('production assets require no docs URLs; no page exceptions or HTTP failures');
  const result = {
    ok: true,
    verifiedAt: new Date().toISOString(),
    url,
    sourceFingerprints,
    checks,
    errors,
    failures,
    uniqueRequests: [...new Set(requests)],
    scope:
      'Built root, fresh isolated Chromium contexts. Blur is dispatched, not an OS focus test. Controlled cancellation and worker failure, not full active-Rift replay or long-session performance.',
  };
  await writeFile(`${out}/result.json`, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, checks, out }));
} catch (error) {
  await page?.screenshot({ path: `${out}/failure.png` }).catch(() => {});
  await writeFile(
    `${out}/failure.json`,
    JSON.stringify({ ok: false, error: String(error.stack), checks, errors, failures }, null, 2),
  );
  throw error;
} finally {
  await browser.close();
}
