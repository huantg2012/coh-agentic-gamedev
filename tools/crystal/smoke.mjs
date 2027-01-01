// Run against the built game in an isolated profile. The production world
// draw depends on the seed. Never use the DEV-only ?rift override here.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { preview } from 'vite';
const {
  values: { defeat, fixture, world },
} = parseArgs({
  options: { defeat: { type: 'boolean' }, fixture: { type: 'string' }, world: { type: 'string' } },
});
assert(!defeat || fixture === undefined, 'Choose either --defeat or --fixture');
const grade = fixture ?? 'low';
assert(['low', 'medium', 'severe'].includes(grade), 'Unknown pollution grade');
const worlds = {
  'crystal-fibre': {
    seed: 6,
    name: '晶化林床',
    titan: '缄声冠鹿',
    models: ['crystal/arms', 'crystal/bearer', 'crystal/choir', 'crystal/lantern', 'crystal/remnants'],
  },
  'cinder-ridge': {
    seed: 92,
    name: '余烬脊',
    titan: '吞窑巨像',
    models: ['cinder/beasts', 'cinder/stoker', 'cinder/reader'],
  },
  'ruptured-film': {
    seed: 2,
    name: '破膜盆地',
    titan: '负舟鲸',
    models: ['basin/beasts', 'basin/diver', 'basin/cantor'],
  },
};
assert(!world || Object.hasOwn(worlds, world));
assert(!defeat || !world);
const wanted = worlds[world ?? 'crystal-fibre'];
const seed = defeat ? 3 : fixture || world ? wanted.seed : undefined;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const server = await preview({ preview: { host: '127.0.0.1', port: 4194, open: false } });
let browser;
try {
  // Chromium's minimal headless shell rejects pointer lock even for an
  // isolated canvas. Run the full browser in headless mode for this check.
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    channel: process.env.CHROME_PATH ? undefined : 'chromium',
    headless: true,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
  });
  const page = await browser.newPage({ viewport: { width: 1152, height: 768 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const press = (key, delay = 85) => page.keyboard.press(key, { delay });
  const visible = (text, timeout = 12000) =>
    page.waitForFunction((part) => document.body.innerText.includes(part), text, { timeout });
  await page.goto(server.resolvedUrls.local[0]);
  // Network idle can precede decoding the title art and enabling the controls.
  await page.locator('.joint-action:enabled').first().waitFor();
  await press('Enter');
  await visible('坐下', 30000);
  await page.waitForTimeout(1700);
  await page.keyboard.down('a');
  try {
    await visible('踏入裂隙', 5000);
  } finally {
    await page.keyboard.up('a');
  }
  await press('e');
  await page.locator(`[data-departure-grade="${grade}"]`).first().click();
  const details = page.locator('.inventory-grade-facts').first();
  await details.waitFor();
  await details.evaluate((element) => Promise.all(element.getAnimations().map((a) => a.finished)));
  const facts = await details.innerText();
  assert.equal(facts.includes('巨兽无法击杀'), grade === 'severe', facts);
  if (process.env.PREPARATION_SCREENSHOT) await page.screenshot({ path: process.env.PREPARATION_SCREENSHOT });
  await page.getByRole('button', { name: '整理行装' }).click();
  // Default to an unmodified random departure. Seed 3 also covers defeat and return.
  if (seed !== undefined)
    await page.evaluate((fixedSeed) => {
      const random = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (array) => {
        if (!(array instanceof Uint32Array) || ![1, 2].includes(array.length)) return random(array);
        delete crypto.getRandomValues;
        return array.fill(fixedSeed); // Map and weather, or just the map for earlier builds.
      };
    }, seed);
  const started = Date.now();
  await page.getByRole('button', { name: /踏入裂隙/ }).click();
  const hint = page.locator('[data-rift] .field-help').first();
  await hint.waitFor({ timeout: 125000 });
  const text = await hint.innerText(),
    site = Object.values(worlds).find((row) => text.startsWith(row.name));
  assert(site, text);
  if (seed !== undefined) assert.equal(site.name, wanted.name);
  console.log('Entering', site.name, Date.now() - started, 'ms');
  const canvas = page.locator('[data-crystal] canvas');
  await canvas.waitFor({ timeout: 85000 });
  await page.waitForTimeout(1800);
  if (seed !== undefined) {
    assert(
      await page.evaluate(() => !Object.hasOwn(crypto, 'getRandomValues')),
      'Departure did not request the fixed seed',
    );
  }
  assert(await canvas.evaluate((c) => !!c.getContext('webgl2') && !c.getContext('webgl2').isContextLost()));
  const models = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((r) => new URL(r.name).pathname)
      .filter((url) => url.endsWith('.glb')),
  );
  for (const model of site.models) assert(models.includes('/' + model + '.glb'), model);
  if (process.env.CRYSTAL_SCREENSHOT) await page.screenshot({ path: process.env.CRYSTAL_SCREENSHOT });
  if (grade === 'severe') {
    await visible(site.titan, 9500);
    await visible('无法击杀', 2500);
  } else assert.equal(await page.locator('.titan-call').count(), 0);
  await page.mouse.click(576, 384, { delay: 80 });
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 4500 });
  await page.mouse.move(596, 393);
  await press('Tab');
  await visible('本趟拾获', 3500);
  await page.waitForFunction(() => !document.pointerLockElement);
  await press('Escape');
  if (defeat) {
    // Approach a patrol and let it finish the fight.
    await page.keyboard.down('w');
    await page.waitForTimeout(1320);
    await page.keyboard.up('w');
    await visible('阵亡', 90000);
    await page.waitForTimeout(1400);
    if (process.env.CRYSTAL_DEFEAT_SCREENSHOT)
      await page.screenshot({ path: process.env.CRYSTAL_DEFEAT_SCREENSHOT });
    await press('r');
    await canvas.waitFor({ state: 'detached' });
    await visible('归来之后');
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS: menu, chamber, WebGL, pointer lock, inventory',
    site.name,
    grade,
    seed === undefined ? 'random seed' : `seed ${seed}`,
    defeat ? 'defeat and return' : '',
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
