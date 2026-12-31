// TRIAL_DIRECT=1 TRIAL_PORT=5378 node tools/map-workshop/check-trial-browser.mjs
// Repeat with TRIAL_TOUCH=1 for the stacked layout and touch controls.
import assert from 'node:assert/strict';

export async function checkDirect({ page, world, touch, capture, previewImage, difference, saveDraft, ready }) {
  if (touch) await page.setViewportSize({ width: 320, height: 760 });
  const click = (selector) => touch ? page.locator(selector).tap() : page.locator(selector).click();
  const shot = async (tag) => {
    if (!process.env.TRIAL_SCREENSHOTS) return;
    await page.locator('#notice').waitFor({ state: 'hidden', timeout: 8000 });
    await capture((touch ? 'touch-' : '') + 'direct-' + tag);
  };
  const width = async (selector) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await page.locator(selector).evaluate((e) => e.scrollWidth <= e.clientWidth + 1), selector);
  };
  const before = (await saveDraft()).file;
  const spawn = before.pins.find((p) => p.kind === 'spawn');
  await click('[data-stage=enemies]');
  await click('#check-exit');
  assert.equal(await page.inputValue('#destination'), 'exit');
  assert.equal(await page.locator('#facility').count(), 0);
  assert.equal(await page.locator('[data-way]').count(), 1);
  assert.equal(await page.getAttribute('[data-way]', 'data-way'), 'ground');
  await width('#exit-review');
  const clock = page.locator('#clock');
  const end = Number(await clock.getAttribute('max'));
  assert(end > 21);
  const at = async (i) => {
    assert.equal(Number(await clock.inputValue()), i);
    assert.equal(await page.innerText('#read-clock'), (i / 10).toFixed(1) + ' / ' + (end / 10).toFixed(1) + ' 秒');
  };
  const seek = async (i) => {
    await clock.evaluate((el, i) => {
      el.valueAsNumber = i;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, i);
    await at(i);
  };
  await at(0);
  const review = await page.innerText('#exit-review');
  assert.match(review, /前方视距.*最长空段.*开局.*固定/s);
  await page.locator('#exit-review').scrollIntoViewIfNeeded();
  await shot('review');

  // Validate each jump against the timeline and the corresponding channel.
  // An empty interval can reach all the way to the unsampled exit marker.
  for (const [key, name] of ['开局', '固定'].entries()) {
    const row = '#exit-review > div:nth-child(' + (key + 2) + ')';
    const buttons = page.locator(row + ' [data-exit-tick]');
    if (!(await buttons.count())) {
      assert.match(await page.innerText(row), /全程可见/);
      continue;
    }
    const points = await buttons.evaluateAll((items) => items.map((b) => Number(b.dataset.exitTick)));
    assert.equal(points.length, 2);
    const [first, last] = points;
    assert(first >= 0 && first < last && last <= end);
    assert((await page.innerText(row)).includes(((last - first) / 10).toFixed(1) + ' 秒'));
    for (const [j, tick] of points.entries()) {
      const selector = row + ' [data-exit-tick="' + tick + '"]';
      assert.equal(Number(await page.innerText(selector)), tick / 10);
      await click(selector);
      await at(tick);
      if (tick === end) assert.match(await page.innerText('#exit-sight'), /到达撤离点/);
      else {
        const count = (await page.innerText('#exit-sight')).match(new RegExp(name + ' (\\d+) 人'));
        assert(count && (j ? Number(count[1]) > 0 : Number(count[1]) === 0), name + ' gap at ' + tick);
      }
    }
  }

  await seek(0);
  await click('#route-eye');
  await page.waitForSelector('#route-picture[data-status=ready],#route-picture[data-status=error]');
  assert.equal(await page.getAttribute('#route-picture', 'data-status'), 'ready', await page.innerText('#route-picture'));
  await at(0);
  await width('.route-inspect');
  if (touch) {
    const view = await page.locator('#preview canvas').boundingBox();
    const bar = await clock.boundingBox();
    assert(view.y >= -1 && bar.y + bar.height <= 760, JSON.stringify({ view, bar }));
  }
  assert.match(await page.innerText('#passage'), /出发前观察.*已走 0.0 米/);
  await shot('start');
  const opening = await previewImage();
  await seek(19);
  assert.match(await page.innerText('#hearing-now'), /已停步/);
  await seek(20);
  assert.doesNotMatch(await page.innerText('#hearing-now'), /已停步/);
  assert.match(await page.innerText('#route-heading'), /行进方向/);
  await click('#run-clock');
  await page.waitForFunction(() => document.querySelector('#clock').valueAsNumber > 20);
  await click('#run-clock');
  assert.equal(await page.innerText('#run-clock'), '播放');
  await seek(end);
  assert.match(await page.innerText('#exit-sight'), /到达撤离点/);
  assert.match(await page.innerText('#hearing-now'), /已停步/);
  const length = (await page.innerText('#passage')).match(/已走 ([\d.]+ 米)/)[1];
  assert.notEqual(length, '0.0 米');
  assert(difference(opening, await previewImage()) > 1, 'Camera still at the entrance');
  await shot('exit');
  await click('#route-eye');
  await at(end);
  assert(await page.locator('#preview').isHidden());

  // Restore the supply route before entering the direct route via its second entry point.
  await page.selectOption('#destination', 'main');
  assert.equal(await page.inputValue('#clock'), '0');
  assert.equal(await page.locator('#exit-review,#exit-sight').count(), 0);
  assert(await page.locator('#facility').isVisible());
  await page.selectOption('#destination', 'exit');
  await at(0);
  assert.equal(await page.innerText('#exit-review'), review);
  await seek(end);
  await click('#trial-route');
  const { frame, state } = await ready(before.weather.sky);
  assert.deepEqual(state.probe.player, { x: spawn.x, y: spawn.y });
  assert.equal(state.probe.playerLayer, 0);
  assert.equal(state.probe.enemies.length, before.pins.filter((p) => p.kind === 'patrol').length);
  await page.waitForFunction(() => document.querySelector('#trial-guide output').textContent.includes('参照线'));
  assert.match(await page.innerText('#trial-guide strong'), /直达撤离/);
  assert.match(await page.textContent('#trial-guide span'), /撤离点.*不翻找/);
  await width('#trial-guide');
  if (state.paused) await frame.locator('#status').click();
  await frame.waitForFunction(() => window.__mapTrial().probe.elapsedMs > 400);
  await shot('trial');
  await click('#trial-exit');
  await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
  assert(await page.locator('#trial-guide').isHidden());
  await click('#last-walk');
  const plan = await page.innerText('#planned-route');
  assert.match(plan, /直达撤离/);
  assert(plan.includes('计划 ' + length), plan);
  await page.locator('#walk-clock').press('Home');
  assert.match(await page.innerText('#walk-reading'), /距同层参照线 0.0 米/);
  await shot('return');
  assert.deepEqual((await saveDraft()).file, before);
  assert(await page.locator('#undo').isDisabled());
  console.log(world, 'direct exit', end / 10, 's', length, 'from', state.probe.player);
}
