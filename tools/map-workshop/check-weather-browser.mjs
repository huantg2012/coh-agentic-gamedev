/** Inspect the same front in the workshop, a round-tripped draft and an isolated first-person trial. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { checkWeatherRoll } from './check-weather-roll.mjs';

const tmp = await mkdtemp(resolve('node_modules/.climate-'));
const shots = process.env.WEATHER_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const sky = { 'ruptured-film': 'rain', 'crystal-fibre': 'snow', 'cinder-ridge': 'ash' };
const worlds = process.argv.slice(2).filter((v) => !v.startsWith('--'));
const rolling = process.argv.includes('--roll');
const targets = rolling ? ['ruptured-film'] : worlds.length ? worlds : Object.keys(sky);
const grade = process.argv.includes('--severe') ? 'severe' : 'low';
let server, browser;
try {
  server = await createServer({
    cacheDir: join(tmp, 'vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, watch: null },
    optimizeDeps: { entries: ['map-workshop.html', 'map-trial.html', ...(rolling ? ['index.html'] : [])] },
  });
  await server.listen();
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
  });
  for (const world of targets) {
    assert(sky[world]);
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1450, height: 970 },
    });
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error' && /shader error|VALIDATE_STATUS|shader failed/i.test(e.text())) errors.push(e.text());
    });
    page.setDefaultTimeout(95000);
    const shot = async (label) => {
      if (!shots) return;
      // The draft entry fades to the secondary button when a local start
      // becomes available. Capture both actions in their steady state.
      await page.locator('#trial').evaluate((b) => Promise.all(b.getAnimations().map(a => a.finished)));
      await page.screenshot({ path: join(shots, world + '-' + label + '.jpg'), quality: 88, type: 'jpeg' });
    };
    const save = async () => {
      const waiting = page.waitForEvent('download');
      await page.click('#save');
      const file = await waiting;
      const path = await file.path();
      const draft = JSON.parse(await readFile(path, 'utf8'));
      if (await page.isVisible('#downloaded')) await page.click('#downloaded');
      return { path, draft };
    };
    await page.goto(
      server.resolvedUrls.local[0] +
        'map-workshop.html?revision=16&world=' +
        world +
        '&grade=' +
        grade +
        '&seed=156&weatherSeed=156',
    );
    await page.locator('#trial:enabled').waitFor();
    const base = (await save()).draft;
    const { x, y } = base.pins.find((pin) => pin.kind === 'spawn');
    const anchor = { x, y };
    assert.equal(base.revision, 16);
    assert.equal(base.weather.sky, sky[world]);
    if (rolling) {
      await checkWeatherRoll(page, base, save, server.resolvedUrls.local[0]);
      assert.deepEqual(errors, []);
      await context.close();
      continue;
    }
    let permitPreview;
    const ready = new Promise((resolve) => {
      permitPreview = resolve;
    });
    await page.route(/\/src\/dev\/map-workshop\/preview\.ts(\?|$)/, async (route) => {
      await ready;
      await route.continue();
    });
    await page.click('[data-stage=weather]');
    await page.waitForSelector('#front-clock');
    try {
      for (const button of ['#front-clock', '#front-toggle', '#front-use', '[data-front="50"]'])
        assert(await page.locator(button).isDisabled(), 'early ' + button);
    } finally {
      permitPreview();
    }
    await page.waitForSelector('#front-clock:enabled');
    await page.click('[data-front="0"]');
    const until = async (intensity) =>
      page.waitForFunction(
        (n) => document.querySelector('#front-label')?.textContent === '强度 ' + n,
        intensity,
      );
    await until(base.weather.intensity - base.weather.cycle.swing);
    assert(await page.locator('#undo').isDisabled());
    await page.click('[data-front="50"]');
    await until(base.weather.intensity + base.weather.cycle.swing);
    assert.equal(await page.textContent('#front-toggle'), '播放');
    await shot('panel');
    const locations = page.locator('#front-location');
    const options = await locations.locator('option').evaluateAll((list) => list.map((el) => el.value));
    async function checkFrame(playable) {
      await page.waitForFunction((fixed) => {
        const host = document.querySelector('#preview');
        const canvas = host.querySelector('canvas');
        const { width, height } = canvas.getBoundingClientRect();
        const target = fixed ? Math.min(host.clientWidth, host.clientHeight * 1.5) : host.clientWidth;
        const tall = fixed ? target / 1.5 : host.clientHeight;
        return target > 0 && Math.abs(width - target) < 1 && Math.abs(height - tall) < 1 &&
          Math.abs(canvas.width - canvas.height * (target / tall)) < 3;
      }, playable, { timeout: 6000 });
    }
    const site = async (id, message) => {
      const value = options.find((v) => v.startsWith(id));
      assert(value, id);
      await locations.selectOption(value);
      await page.waitForFunction(
        (s) => document.querySelector('#front-exposure')?.textContent.includes(s),
        message,
      );
      assert(await page.locator('#legend').isHidden());
      assert.equal(await page.textContent('#front-toggle'), '播放');
      await checkFrame(id !== 'roof');
      await shot(id);
    };
    async function compareAtSite(edited = false) {
      const current = await locations.inputValue();
      const time = await page.inputValue('#front-clock');
      const readout = await page.innerText('#readout');
      const light = await page.textContent('#front-label');
      const message = await page.innerText('#front-exposure');
      await page.click('#compare');
      await page.waitForSelector('#front-exposure:visible');
      assert.equal(await locations.count(), 0);
      assert.equal(await page.innerText('#readout'), readout);
      assert(await page.locator('#legend').isHidden());
      const before = await page.innerText('#front-base');
      assert.match(before, /周期内 .* 秒 · 强度 \d+ · 室外脚步听距/);
      if (edited) assert(!before.includes(light + ' ·'), before + ' / ' + light);
      else {
        assert(before.includes(light + ' ·'));
        assert.equal(await page.innerText('#front-exposure'), message);
      }
      await shot(edited ? 'baseline' : 'baseline-' + current);
      await page.click('#back');
      await page.waitForSelector('#front-clock:enabled');
      assert.equal(await locations.inputValue(), current);
      assert.equal(await page.inputValue('#front-clock'), time);
      assert.equal(await page.textContent('#front-toggle'), '播放');
      assert.equal(await page.textContent('#front-label'), light);
      assert.equal(await page.innerText('#front-exposure'), message);
    }
    async function trialHere(place, tag = '') {
      assert(await page.locator('#trial-weather.primary').isVisible());
      assert.equal(await page.textContent('#trial'), '从草案出生点试玩');
      if (!process.argv.includes('--placements')) return;
      const location = await locations.inputValue();
      const clock = await page.inputValue('#front-clock');
      const name = await page.innerText('#readout');
      await page.click('#trial-weather');
      const frame = await (await page.waitForSelector('#trial-window iframe')).contentFrame();
      await frame.waitForFunction(
        () =>
          window.__mapTrial?.().probe?.elapsedMs > 600 ||
          document.getElementById('status')?.textContent.startsWith('无法开始'),
      );
      const state = await frame.evaluate(
        () => window.__mapTrial?.() || { error: document.getElementById('status')?.textContent },
      );
      assert(state.running && state.probe, state.error);
      assert.equal(state.probe.playerLayer, place === '桥面' ? 1 : 0);
      assert.deepEqual(state.layoutSpawn, anchor);
      assert.notDeepEqual(state.probe.player, anchor);
      assert(Number.isFinite(state.probe.playerFacing));
      assert.deepEqual(state.weather, { ...base.weather, cycle: { ...base.weather.cycle, phase: 50 } });
      await shot('play-' + location + tag);
      await page.click('#trial-exit');
      await page.locator('#trial-window').waitFor({ state: 'hidden' });
      await page.waitForSelector('#front-clock:enabled');
      assert.equal(await locations.inputValue(), location);
      assert.equal(await page.inputValue('#front-clock'), clock);
      assert.equal(await page.textContent('#front-toggle'), '播放');
      assert.deepEqual((await save()).draft, base);
      await page.click('#last-walk');
      await page.locator('#walk-clock').press('Home');
      assert.equal(
        await page.textContent('#walk-weather-start'),
        '定点试玩 · ' + name + ' · 天气开场进度 50%',
      );
      const reading = await page.innerText('#walk-reading');
      assert(reading.startsWith(place), reading);
      const peak = base.weather.intensity + base.weather.cycle.swing;
      assert(reading.includes(' ' + peak + ' · '), reading);
      const step = place === '桥面' ? 1 - (peak * base.weather.cycle.mask) / 10000 : 1;
      const ratio = grade === 'severe' ? 0.76 : 1;
      assert(reading.includes('脚步听距 ' + Math.round(100 * ratio * step) + '%'), reading);
      if (grade === 'severe')
        assert(reading.includes('重污染 76% × 天气 ' + Math.round(100 * step) + '%'), reading);
      await shot('check-' + location + tag);
      await page.click('[data-stage=weather]');
      await page.waitForSelector('#front-clock:enabled');
      await page.click('[data-front="50"]');
      await until(peak);
      await locations.selectOption(location);
      await page.waitForSelector('#front-exposure:visible');
      return state.probe;
    }
    const scenery = page.locator('#scenery');
    const landscape = process.argv.includes('--scenery');
    async function loadScenery() {
      await scenery.click();
      await page.waitForSelector('#scenery:enabled');
      assert.equal(await scenery.getAttribute('aria-pressed'), 'true', await page.innerText('#notice'));
      await page.waitForSelector('#notice', { state: 'hidden' });
    }
    async function sampledColours() {
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      return sharp(await page.locator('#preview canvas').screenshot()).resize(128, 96).removeAlpha().raw().toBuffer();
    }
    await site('over', '露天');
    await page.setViewportSize({width: 320, height: 844});
    await checkFrame(true);
    assert(await page.locator('#trial-weather').evaluate(b => b.getBoundingClientRect().bottom <= innerHeight),
      'Narrow screens should fit the current view and its trial button');
    await shot('narrow-weather');
    await page.setViewportSize({width: 1450, height: 970});
    await checkFrame(true);
    if (landscape) {
      const before = await sampledColours();
      const change = (other) => other.reduce((sum, value, i) => sum + Math.abs(value - before[i]), 0) / before.length;
      await loadScenery();
      const horizon = change(await sampledColours());
      await shot('real-over');
      assert(horizon > 2, world + ' missed foreground or banks ' + horizon);
      await site('under', '桥下遮蔽');
      assert.equal(await scenery.getAttribute('aria-pressed'), 'true');
      await shot('real-under');
      await site('inside', '屋内遮蔽');
      await shot('real-inside');
      await site('roof', '屋顶俯视');
      await shot('real-roof');
      await site('over', '露天');
      await scenery.click();
      assert.equal(await scenery.getAttribute('aria-pressed'), 'false');
      assert(change(await sampledColours()) < 1.2, 'Survey terrain was not restored');
      assert.deepEqual((await save()).draft, base);
      assert(await page.locator('#undo').isDisabled());
      console.log(world, 'scenery change', horizon.toFixed(2));
    }
    await trialHere('桥面');
    await compareAtSite();
    const hearing = (mask) =>
      Math.round(100 - ((base.weather.intensity + base.weather.cycle.swing) * mask) / 100);
    assert((await page.textContent('#front-exposure')).includes(hearing(base.weather.cycle.mask) + '%'));
    await site('under', '桥下遮蔽');
    await trialHere('桥下');
    assert((await page.textContent('#front-exposure')).includes('100%'));
    await site('inside', '屋内遮蔽');
    // Compare only the rendered scene, without the button or sidebar. The
    // storm is paused, so re-lighting must return to the original image.
    const lantern = page.locator('#front-lamp');
    const brightness = async () => {
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const pixels = await page.locator('#preview canvas').screenshot();
      return (await sharp(pixels).resize(128, 96).greyscale().raw().toBuffer())
        .reduce((sum, v) => sum + v, 0) / (128 * 96);
    };
    assert.equal(await lantern.getAttribute('aria-pressed'), 'true');
    const lit = await brightness();
    await lantern.click();
    const dark = await brightness();
    assert(dark < lit - 0.5, 'Lamp did not illuminate the room ' + [world, dark, lit]);
    await shot('inside-unlit');
    await compareAtSite();
    assert.equal(await lantern.getAttribute('aria-pressed'), 'false');
    await lantern.click();
    assert(Math.abs(await brightness() - lit) < .5, 'Lamp did not return to its opening position');
    const inside = await trialHere('屋内');
    if (inside) {
      // OrbitControls uses the height (not width) of its canvas for a turn.
      const canvas = page.locator('#preview canvas');
      const { x, y, width, height } = await canvas.boundingBox();
      const cx = x + width / 2,
        cy = y + height / 2;
      await page.mouse.move(cx - height / 4, cy);
      await page.mouse.down();
      await page.mouse.move(cx + height / 4, cy, { steps: 5 });
      await page.mouse.up();
      await shot('inside-turned');
      const turned = await trialHere('屋内', '-turned');
      assert.deepEqual(turned.player, inside.player);
      assert(Math.cos(turned.playerFacing - inside.playerFacing) < -0.999, 'Trial ignored the camera turn');
      if (world === targets[0]) {
        // Drag 45° right and 30° upward from the original viewpoint. A
        // four-way facing can reproduce a half turn, but not this view.
        const rect = await canvas.boundingBox();
        const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + rect.height / 8, y - rect.height / 12, { steps: 5 });
        await page.mouse.up();
        await shot('inside-diagonal');
        const diagonal = await trialHere('屋内', '-diagonal');
        assert.deepEqual(diagonal.player, inside.player);
        assert(Math.cos(diagonal.playerFacing - inside.playerFacing - Math.PI / 4) > 0.999, 'Trial snapped the yaw');
        assert(Math.abs(diagonal.playerPitch - inside.playerPitch - Math.PI / 6) < 0.03, 'Trial lost the pitch');
        for (const [direction, limit] of [[1, 1.22], [-1, -1.35]]) {
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x, y - direction * rect.height / 3, { steps: 5 });
          await page.mouse.up();
          const vertical = await trialHere('屋内', direction > 0 ? '-up' : '-down');
          assert(Math.abs(vertical.playerPitch - limit) < 1e-5, 'Pitch limits differ at ' + limit);
          assert(Math.cos(vertical.playerFacing - inside.playerFacing) > 0.999, 'Lost heading at pitch limit');
        }
        const back = await trialHere('屋内', '-reset');
        assert.deepEqual(back.player, inside.player);
        assert(Math.cos(back.playerFacing - inside.playerFacing) > 0.999, 'Turn leaked across views');
        assert(Math.abs(back.playerPitch - inside.playerPitch) < 1e-5, 'Pitch leaked across views');
      }
    }
    await compareAtSite();
    assert((await page.textContent('#front-exposure')).includes('100%'));
    await site('roof', '屋顶俯视');
    assert.equal(await lantern.count(), 0);
    assert(await page.locator('#trial-weather').isHidden());
    assert(!(await page.textContent('#front-exposure')).includes('听距'));
    assert.deepEqual((await save()).draft, base);
    assert(await page.locator('#undo').isDisabled());
    await page.click('#fit');
    assert.equal(await locations.inputValue(), '');
    await checkFrame(false);
    assert(await page.locator('#legend').isVisible());
    await locations.selectOption('over');
    await page.click('#front-use');
    await page.waitForSelector('#phase');
    assert.equal(await page.inputValue('#phase'), '50');
    await page.click('#undo');
    assert.equal(await page.inputValue('#phase'), String(base.weather.cycle.phase));
    await page.click('#redo');
    if (landscape) await loadScenery();
    await page.fill('#period', '52');
    await page.fill('#mask', '18');
    assert.equal(await locations.inputValue(), 'over');
    await page.waitForFunction(
      (n) => document.querySelector('#front-exposure')?.textContent.includes(n + '%'),
      hearing(18),
    );
    if (landscape) {
      assert.equal(await scenery.getAttribute('aria-pressed'), 'true');
      await shot('real-front');
    }
    await compareAtSite(true);
    await page.fill('#front-clock', '26');
    await until(base.weather.intensity - base.weather.cycle.swing);
    await page.click('[data-front=start]');
    await until(base.weather.intensity + base.weather.cycle.swing);
    const { draft, path } = await save();
    assert.deepEqual(draft.weather.cycle, { ...base.weather.cycle, phase: 50, period: 52, mask: 18 });
    await page.click('#front-reset');
    assert.equal(await page.inputValue('#period'), String(base.weather.cycle.period));
    await page.click('#undo');
    await page.locator('#file').setInputFiles(path);
    await page.waitForSelector('[data-stage=plan][aria-current=step]');
    await page.click('[data-stage=weather]');
    assert.equal(await page.inputValue('#mask'), '18');
    await page.click('[data-front=start]');
    await until(base.weather.intensity + base.weather.cycle.swing);
    assert.equal(await page.inputValue('#phase'), '50');
    for (const width of [320, 1024, 1450]) {
      await page.setViewportSize({ width, height: 970 });
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector('#panel').scrollWidth <= document.querySelector('#panel').clientWidth,
        ),
        world + ' ' + width,
      );
    }
    await page.click('#eye');
    await page.waitForFunction(() => document.querySelector('#preview canvas')?.width > 100);
    await shot('preview');
    if (!process.env.PANEL_ONLY) {
      if (process.argv.includes('--placements')) {
        // Make both the location and the preview phase disagree with the draft.
        // The secondary entry must use neither of them.
        await locations.selectOption('over');
        await page.click('[data-front="0"]');
        await until(base.weather.intensity - base.weather.cycle.swing);
        await page.waitForSelector('#trial-weather.primary:enabled');
        assert.equal(await page.textContent('#trial'), '从草案出生点试玩');
        await shot('two-entries');
      }
      await page.click('#trial');
      const handle = await page.waitForSelector('#trial-window iframe');
      const frame = await handle.contentFrame();
      await frame.waitForFunction(
        () =>
          window.__mapTrial?.().running ||
          document.querySelector('#status')?.textContent.startsWith('无法开始'),
      );
      const state = await frame.evaluate(
        () => window.__mapTrial?.() || { error: document.querySelector('#status').textContent },
      );
      assert(state.running && state.probe, state.error);
      assert.deepEqual(state.layoutSpawn, anchor);
      assert.deepEqual(state.probe.player, anchor);
      assert.deepEqual(state.weather, draft.weather);
      await frame.waitForFunction(() => window.__mapTrial?.().probe?.elapsedMs > 1200);
      await shot('trial');
      await page.click('#trial-exit');
      await page.locator('#trial-window').waitFor({ state: 'hidden' });
      assert.equal(await page.inputValue('#phase'), '50');
      await page.click('#last-walk');
      await page.locator('#walk-clock').press('Home');
      await page.waitForFunction(() =>
        document.getElementById('walk-reading')?.textContent.includes('脚步听距'),
      );
      const reading = await page.locator('#walk-reading').innerText();
      assert.match(reading, /露天 · 脚步听距 \d{1,2}%/);
      assert.equal(await page.locator('#walk-weather-start').count(), 0);
      await shot('record');
    }
    if (world === 'ruptured-film') {
      // A v15 draft has no play button. Reset followed by undo must
      // restore falling rain without having to regenerate the map.
      const old = await context.newPage();
      old.on('pageerror', (e) => errors.push(e.message));
      old.setDefaultTimeout(95000);
      await old.emulateMedia({ reducedMotion: 'no-preference' });
      await old.goto(
        server.resolvedUrls.local[0] + 'map-workshop.html?revision=15&world=' + world + '&grade=low&seed=156',
      );
      await old.waitForSelector('#trial:enabled');
      await old.click('[data-stage=weather]');
      await old.waitForSelector('#preview canvas');
      await old.selectOption('#sky', 'rain');
      await old.click('#front-reset');
      assert.equal(await old.inputValue('#sky'), 'clear');
      await old.click('#undo');
      assert.equal(await old.inputValue('#sky'), 'rain');
      assert.equal(await old.locator('#front-toggle, #roll-weather').count(), 0);
      const canvas = old.locator('#preview canvas');
      const initial = await canvas.screenshot();
      assert(!initial.equals(await canvas.screenshot()), 'legacy rain remained frozen');
      await old.close();
    }
    assert.deepEqual(errors, []);
    console.log(world, grade, sky[world], draft.weather.cycle, '通过');
    await context.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(tmp, { recursive: true, force: true });
}
