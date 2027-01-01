/** Exercise generated teams through the actual importer, undo stack, and embedded game. */
import assert from 'node:assert/strict';

export async function checkUnit({ page, world, touch, capture, saveDraft, ready }) {
  const act = (key) => page.locator('[data-unit="' + key + '"]');
  const open = async () => {
    await page.locator('[data-stage=enemies]').click();
    const toggle = page.locator('#edit-group');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await page.waitForSelector('#unit-id');
  };
  await open();
  const current = page.locator('#unit-id');
  const group = await current.inputValue();
  assert.match(await current.locator('option:checked').innerText(), /2 人/);
  const start = await saveDraft();
  assert(await act('restore').isDisabled());
  await current.selectOption({ index: 0 });
  await current.selectOption(group);
  await page.click('#find-unit');
  assert(await page.isDisabled('#undo'));
  await act('reverse').click();
  assert(await act('restore').isEnabled(), await page.innerText('#notice'));
  const changed = await saveDraft();
  const diff = [];
  assert.deepEqual({ ...changed.file, pins: start.file.pins }, start.file);
  for (const [i, p] of changed.file.pins.entries()) {
    const old = start.file.pins[i];
    if (JSON.stringify(old) === JSON.stringify(p)) continue;
    assert.equal(old.kind, 'patrol');
    assert.deepEqual(p, { ...old, ...old.end, end: { x: old.x, y: old.y } });
    diff.push(p.id);
  }
  assert.equal(diff.length, 2);
  await page.click('#undo');
  assert.deepEqual((await saveDraft()).file, start.file);
  await page.click('#redo');
  assert.deepEqual((await saveDraft()).file, changed.file);
  await page.click('#find-unit');
  await page.locator('#unit-controls').scrollIntoViewIfNeeded();
  await capture('watch-unit');
  const compare = page.locator('[data-unit-probe]');
  await compare.click();
  const report = page.locator('#unit-probe');
  assert.equal(await report.locator('li').count(), 6);
  assert.match(await report.innerText(), /生成时[\s\S]*当前草案[\s\S]*直达撤离[\s\S]*全程前方可见/);
  await report.locator('strong').last().scrollIntoViewIfNeeded();
  await capture('watch-unit-review');
  const size = page.viewportSize();
  for (const width of [1100, 760, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page
      .locator('#unit-controls')
      .evaluate((el) =>
        [el, ...el.querySelectorAll('button, li')]
          .filter((b) => b.scrollWidth > b.clientWidth + 1)
          .map((b) => [b.nodeName, b.textContent.slice(0, 50), b.scrollWidth, b.clientWidth]),
      );
    assert.deepEqual(overflow, [], world + ' ' + width + 'px ' + JSON.stringify(overflow));
  }
  await page.setViewportSize(size);
  const jump = report.locator('button[data-watch-jump]').last();
  if (await jump.count()) {
    const tick = await jump.getAttribute('data-moment'),
      kind = await jump.getAttribute('data-watch-route');
    await jump.click();
    assert.equal(await page.inputValue('#destination'), kind);
    assert.equal(await page.inputValue('#clock'), tick);
    await open();
    await current.selectOption(group);
  }
  await act('restore').click();
  assert.deepEqual((await saveDraft()).file, start.file);
  await page.locator('#file').setInputFiles(changed.path);
  await page.waitForFunction(() => document.querySelector('#notice')?.textContent.includes('已核对底图签名'));
  assert.deepEqual((await saveDraft()).file, changed.file);
  // Both starts occupy the same pixel. Choose the second by identity, move
  // just that member, undo back into the conflict and resolve the whole team.
  const conflict = structuredClone(changed.file);
  const [here, other] = diff.map((id) => conflict.pins.find((p) => p.id === id));
  Object.assign(other, { x: here.x, y: here.y, end: { ...here.end } });
  await page.locator('#file').setInputFiles({
    name: 'occupied-start.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(conflict)),
  });
  const list = page.locator('#overlapping-guards');
  await list.waitFor();
  assert.match(await page.innerText('#checks'),/2 名巡逻守卫.*同一格/);
  assert(await page.isDisabled('#trial'));
  assert.deepEqual(await list.locator('option').evaluateAll(a=>a.map(p=>p.value)),diff);
  await list.selectOption(other.id);
  await page.locator('#checks').scrollIntoViewIfNeeded();
  await capture('occupied-start');
  await page.getByRole('button',{name:'在图上移开'}).click();
  const canvas = page.locator('#map');
  await canvas.scrollIntoViewIfNeeded();
  const {width,height} = await canvas.boundingBox();
  const position={x:width/2+(here.x > conflict.cols * conflict.unit / 2 ? -22 : 22),y:height/2};
  if (touch) await canvas.tap({position});
  else await canvas.click({position});
  await list.waitFor({state:'detached',timeout:5000});
  const fixed = (await saveDraft()).file;
  assert.deepEqual(fixed.pins.filter(p=>p.id!==other.id),conflict.pins.filter(p=>p.id!==other.id));
  const moved=fixed.pins.find(p=>p.id===other.id);
  assert.notEqual(moved.x,here.x);
  assert.equal(moved.end.x-moved.x,here.end.x-here.x);
  await page.click('#undo');
  assert(await list.isVisible());
  await page.click('#redo');
  await open();
  await current.selectOption(group);
  await act('restore').click();
  assert.deepEqual((await saveDraft()).file,start.file);
  await act('reverse').click();
  assert.deepEqual((await saveDraft()).file,changed.file);
  assert(await page.isEnabled('#trial'));
  await page.click('#trial');
  const { state } = await ready(changed.file.weather.sky);
  assert.equal(state.probe.enemies.length, changed.file.pins.filter((p) => p.kind === 'patrol').length);
  await page.click('#trial-exit');
  await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
  assert.deepEqual((await saveDraft()).file, changed.file);
  console.log('PASS', world, touch ? 'touch' : 'desktop', group, diff);
}
