/** Move only the generated cache pair into the clear approach. A stationary
 * visitor must record contact, select the group and still undo to this exact walk. */
import assert from 'node:assert/strict';
export async function checkContact({ page, world, touch, ready, capture, saveDraft }) {
  const draft = (await saveDraft()).file;
  const { x, y } = draft.pins.find((p) => p.kind === 'spawn');
  for (const [index, key] of ['ENM_INF_02', 'ENM_INF_03'].entries()) {
    const p = draft.pins.find((p) => p.id === key);
    assert.equal(p.kind, 'patrol');
    Object.assign(p, { x: x + 72 + 24 * index, y: y + 24 * index, end: { x: x + 24, y: y + 24 * index } });
  }
  await page.locator('#file').setInputFiles({
    name: 'real-patrol-contact.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(draft)),
  });
  await page.waitForFunction(() => document.querySelector('#notice')?.textContent.includes('已核对底图签名'));
  assert(await page.locator('#trial').isEnabled(), await page.innerText('#notice'));
  await page.evaluate(() => {
    window.captured = [];
    window.addEventListener('message', (e) => {
      if (e.data?.kind === 'workshop-sample' && e.data.point?.contacts) window.captured.push(e.data.point);
    });
  });
  await page.click('#trial');
  const { frame, state } = await ready(draft.weather.sky);
  if (state.paused) await frame.locator('#status').click();
  await frame.waitForFunction(
    () => window.__mapTrial().probe.elapsedMs > 3200 || window.__mapTrial().probe.ended,
  );
  await page.click('#trial-exit');
  await page.locator('#trial-window iframe').waitFor({ state: 'detached' });
  const groups = await page.evaluate(() =>
    window.captured.flatMap((p) =>
      p.contacts.filter((c) => c.group === 1).map((c) => ({ ...c, ms: p.ms, px: p.x, py: p.y })),
    ),
  );
  console.log(
    world,
    'group 2',
    groups.map((c) => [c.kind, c.seat, Math.round(c.ms)]),
  );
  const near = groups.filter((c) => c.kind === 'near');
  assert.equal(new Set(near.map((c) => c.seat)).size, 2);
  assert(near.every((c) => Math.hypot(c.px - c.x, c.py - c.y) <= 82));
  const read = groups.find((c) => c.kind === 'read'),
    pursuit = groups.find((c) => c.kind === 'pursuit');
  assert(read && pursuit);
  await page.click('#last-walk');
  const row = page.locator('#walk-contacts section').filter({ has: page.locator('[data-contact-unit="1"]') });
  assert.match(await row.innerText(), /两人首次靠近相隔/);
  const readBtn = row.getByRole('button', { name: /^看清/ });
  const chaseBtn = row.getByRole('button', { name: /^追击/ });
  assert((await readBtn.innerText()).includes((read.ms / 1000).toFixed(2)));
  assert((await chaseBtn.innerText()).includes((pursuit.ms / 1000).toFixed(2)));
  async function marks(kind) {
    // A valid panel and clock can still point to empty space after a zoom.
    const pixels = await page.locator('#map').evaluate(async (canvas, kind) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const w = canvas.width,
        h = canvas.height;
      const rgba = canvas
        .getContext('2d')
        .getImageData(Math.floor(w / 2) - 90, Math.floor(h / 2) - 80, 180, 160).data;
      const guard = kind === 'read' ? [132, 241, 205] : [255, 146, 107];
      const hits = (r, g, b) => {
        let found = 0;
        for (let i = 0; i < rgba.length; i += 4)
          if (rgba[i] === r && rgba[i + 1] === g && rgba[i + 2] === b && rgba[i + 3] === 255) found++;
        return found;
      };
      return [hits(255, 205, 121), hits(...guard)];
    }, kind);
    assert(
      pixels.every((n) => n >= 4),
      world + ' ' + kind + ' lost player/guard ' + JSON.stringify(pixels),
    );
  }
  await chaseBtn.click();
  await marks('pursuit');
  assert.match(await page.innerText('#walk-reading'), /第 2 组.*追击/);
  await readBtn.click();
  await marks('read');
  assert.match(await page.innerText('#walk-reading'), /看清第 2 组/);
  const tick = await page.inputValue('#walk-clock');
  assert.equal(tick, await readBtn.getAttribute('data-walk-moment'));
  await row.scrollIntoViewIfNeeded();
  await capture('patrol-contact');
  for (const width of [760, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await marks('read');
    assert(await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'overflow at ' + width);
  }
  await chaseBtn.click();
  const back = page.locator('#walk-inspect');
  assert.match(await back.innerText(), /第 2 组.*追击/);
  assert.equal(await chaseBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(await readBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('[data-walk-moment][aria-pressed=true]').count(), 1);
  await marks('pursuit');
  await capture('contact-touch');
  await back.click();
  assert(await chaseBtn.evaluate((b) => b === document.activeElement));
  if (!touch) await page.setViewportSize({ width: 1360, height: 840 });
  await row.locator('[data-contact-unit]').click();
  assert.equal(await page.inputValue('#unit-id'), '1');
  await page.click('[data-unit=reverse]');
  assert(await page.isHidden('#last-walk'));
  await page.click('#undo');
  await page.click('#last-walk');
  assert.equal(await page.inputValue('#walk-clock'), await chaseBtn.getAttribute('data-walk-moment'));
  assert.deepEqual((await saveDraft()).file, draft);
  console.log('PASS', world, touch ? 'touch' : 'desktop', 'visit, follow patrol, undo');
}
