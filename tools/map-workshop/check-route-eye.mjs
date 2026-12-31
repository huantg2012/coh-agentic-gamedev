/** Use the private Vite server and browser profile from check-trial-browser. */
import assert from 'node:assert/strict';

export async function checkRouteEye({ page, world, touch, capture, previewImage, difference, saveDraft }) {
  if (touch) await page.setViewportSize({ width: 320, height: 760 });
  const click = (selector) => (touch ? page.locator(selector).tap() : page.locator(selector).click());
  const files = [];
  const before = (await saveDraft()).file;
  const width = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator('.route-inspect').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  };
  const seek = async (n) => {
    await page.locator('#clock').evaluate((input, n) => {
      input.value = String(n);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, n);
  };
  const ready = async () => {
    await page.waitForSelector('#route-picture[data-status=ready],#route-picture[data-status=error]', {
      timeout: 35000,
    });
    assert.equal(
      await page.getAttribute('#route-picture', 'data-status'),
      'ready',
      await page.innerText('#route-picture'),
    );
  };
  // Freeze downloads so both frames have the same scenery, camera and
  // clock. Only the second one includes the official guard model.
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/*.glb', async (route) => {
    files.push(new URL(route.request().url()).pathname);
    await gate;
    await route.continue();
  });
  await click('[data-stage=survey]');
  await click('[data-analysis=pace]');
  const box = page.locator('#approaches');
  if (!(await box.evaluate((e) => e.open))) await box.locator('summary').click();
  const target = page.locator('[data-approach].early').first();
  await target.click();
  const group = Number(await target.getAttribute('data-approach')) + 1;
  const time = Number(await page.inputValue('#clock'));
  assert.deepEqual(files, []);
  const shot = async (name) => {
    if (!process.env.TRIAL_SCREENSHOTS) return;
    await page.locator('#notice').waitFor({ state: 'hidden', timeout: 8000 });
    await capture((touch ? 'touch-' : '') + 'guard-' + name);
  };
  let empty;
  try {
    await click('#route-eye');
    await page.waitForSelector('#route-picture[data-status=loading]');
    empty = await previewImage();
  } finally {
    release();
  }
  await ready();
  await width();
  assert.equal(Number(await page.inputValue('#clock')), time);
  const rect = await page.locator('#preview canvas').boundingBox();
  assert(Math.abs(rect.width / rect.height - 1.5) < 0.001);
  if (touch) {
    const timeline = await page.locator('#clock').boundingBox();
    assert(rect.y >= -1 && timeline.y + timeline.height <= 760, JSON.stringify({ rect, timeline }));
  }
  assert.equal(files.length, 3, JSON.stringify(files));
  const folder = { 'crystal-fibre': 'crystal', 'cinder-ridge': 'cinder', 'ruptured-film': 'basin' }[world];
  assert(files.every((name) => name.startsWith('/' + folder + '/') && !/arms|lantern/.test(name)));
  const initial = await previewImage();
  const hero = difference(empty, initial);
  console.log(world, 'first group', group, 'at', time / 10, 'guard against empty frame', hero);
  assert(hero > 0.05, 'Guard missing from the route');
  await shot('forward');
  assert.match(await page.innerText('#route-picture'), /画幅内 [1-9].+环顾可辨 [1-9]/);
  assert.match(await page.innerText('#hearing-now'), /重污染 76% × 天气 \d+%/);
  assert.equal(await page.innerText('#track-guard'), '看向第 ' + group + ' 组');
  await click('#track-guard');
  const turn = await previewImage();
  assert(difference(initial, turn) > 1);
  assert.equal(await page.innerText('#route-heading'), '跟随第 ' + group + ' 组');
  assert.match(await page.innerText('#route-picture'), /画幅内 [1-9]/);
  await shot('turn');
  await click('#scenery');
  await page.waitForSelector('#scenery[aria-pressed=true]', { timeout: 35000 });
  // A locator screenshot also contains any pending toast over the canvas.
  await page.locator('#notice').waitFor({ state: 'hidden', timeout: 8000 });
  const full = await previewImage();
  assert(difference(turn, full) > 1);
  await shot('full');
  const sky = await page.innerText('#route-storm');
  await seek(time + 10);
  const next = await previewImage();
  assert(difference(next, full) > 1);
  await shot('next');
  await seek(time);
  const back = await previewImage();
  console.log('same location after reverse seek', difference(back, full), sky);
  if (difference(back, full) >= 0.2) await shot('unexpected-back');
  assert(difference(back, full) < 0.2);
  assert.equal(await page.innerText('#route-storm'), sky);
  await click('#track-guard');
  await previewImage();
  await shot('heading');
  await click('#scenery');
  await click('#run-clock');
  await page.waitForFunction((t) => Number(document.querySelector('#clock').value) > t, time);
  if (!touch) {
    const rect = await page.locator('#preview canvas').boundingBox();
    const x = rect.x + rect.width * 0.45,
      y = rect.y + rect.height * 0.5;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 56, y + 16, { steps: 4 });
    await page.mouse.up();
    await previewImage();
    assert.equal(await page.innerText('#route-heading'), '自由转头');
  } else await click('#run-clock');
  assert.equal(await page.innerText('#run-clock'), '播放');
  await page.locator('#guard-times [data-observe-at]').first().click();
  assert.equal(Number(await page.inputValue('#clock')), time);
  await page.locator('[data-approach]:not([aria-pressed=true]):not([data-tick=""])').first().click();
  const other = Number(await page.getAttribute('[data-approach][aria-pressed=true]', 'data-approach')) + 1;
  assert.notEqual(other, group);
  assert.equal(await page.innerText('#track-guard'), '看向第 ' + other + ' 组');
  for (const way of ['over', 'under']) {
    await click('[data-way="' + way + '"]');
    await click('#jump-facility');
    await ready();
    assert.match(
      await page.innerText('#hearing-now'),
      way === 'over' ? /^桥面/ : /^桥下 · 脚步听距 76%.*天气 100%/,
    );
    await width();
    await shot(way);
  }
  assert.equal(files.length, 3);
  if (world === 'crystal-fibre' && !touch) {
    await click('#run-clock');
    await click('#generate');
    await page.waitForSelector('#waiting:not([hidden])');
    const pause = await page.inputValue('#clock');
    assert.equal(await page.innerText('#run-clock'), '播放');
    await click('#cancel');
    await page.waitForSelector('#waiting[hidden]', {state:'attached'});
    await ready();
    assert.equal(await page.inputValue('#clock'), pause);
  }
  const at = await page.inputValue('#clock');
  await click('#route-eye');
  assert.equal(await page.inputValue('#clock'), at);
  assert(await page.locator('#preview').isHidden());
  assert.deepEqual((await saveDraft()).file, before);
  assert(await page.locator('#undo').isDisabled());
  console.log(world, 'official models, timing, heading, play, scrub, patrols, bridge and draft passed');
}
