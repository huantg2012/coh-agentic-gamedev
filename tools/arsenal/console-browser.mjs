import assert from 'node:assert/strict';

// Only public controls. Check what actually survived in the isolated browser save.
export async function checkConsole({ page, goto, wait, click, size, shot, sleep, ev }) {
  const key = (k) => page.keyboard.press(k, { delay: 90 });
  const text = (s) => page.getByText(s, { exact: true }).first().click({ timeout: 48000 });
  const until = (s) => page.waitForFunction((s) => document.body.innerText.includes(s), s, { timeout: 46000 });
  const modal = page.locator('#debug-console');
  const input = modal.locator('.dc-bar input');
  const command = async (line) => {
    await input.fill(line);
    await key('Enter');
  };
  const report = () => modal.locator('[role=status]').innerText();
  const read = () => ev(() => JSON.parse(localStorage.getItem('coh-save-v1')));
  const saved = async () => (await read()).inventory.items.filter((x) => x.id.startsWith('DBG_'));
  const clock = async () => (await read()).riftCheckpoint.state.combat.field.clock;
  const tick = (n) =>
    page.waitForFunction(
      (n) => JSON.parse(localStorage.getItem('coh-save-v1'))?.riftCheckpoint?.state.combat.field?.clock > n,
      n,
      { timeout: 90000 },
    );
  const open = async () => {
    await key('F2');
    await wait('#debug-console[open]');
  };
  const close = async () => {
    await key('Escape');
    await modal.waitFor({ state: 'hidden' });
  };
  await size(1380, 904);
  await goto('index.html');
  await text('新游戏');
  await until('坐下');
  await sleep(1400);
  await open();
  await input.fill('fp');
  await key('Tab');
  assert.equal((await input.inputValue()).trim(), 'fps');
  await key('Enter');
  await wait('#debug-monitor');
  await click('[data-toggle=fps]');
  assert.equal(await page.locator('#debug-monitor').isVisible(), false);
  await click('[data-tab="2"]');
  await shot('help');
  await click('[data-example="1"]');
  assert.equal((await saved()).length, 0);
  assert.equal(await input.inputValue(), 'grant 羊角锤 尽染 2');
  await command('grant 羊角锤 卓越 21');
  assert.equal((await saved()).length, 0);
  await input.fill('矛');
  await key('ArrowDown');
  await key('Tab');
  assert.match(await input.inputValue(), /^grant /);
  await input.fill('');
  await click('[data-filter="武器"]');
  await click('[data-item=long_spear]');
  assert.deepEqual(await modal.locator('[data-rank]').allTextContents(), ['沾染', '侵染', '深染', '尽染']);
  await click('[data-rank="3"]');
  await modal.locator('[data-affix=prefix]').selectOption({ index: 1 });
  await modal.locator('[data-affix=suffix]').selectOption({ index: 1 });
  await click('[data-dest=equip]');
  await shot('grant');
  await click('[data-grant]');
  assert.match(await report(), /已保存/);
  await input.focus();
  await key('ArrowUp');
  assert.match(await input.inputValue(), /^grant long_spear .*p=.*s=/);
  const [weapon] = await saved();
  assert.equal(weapon.weapon.definitionId, 'long_spear');
  assert.equal(weapon.weapon.roll.rank, 3);
  assert.equal((await read()).inventory.equipment.weaponId, weapon.id);
  await input.fill('钢盔');
  const quantity = modal.locator('input[type=number]');
  await click('[data-dest=stash]');
  await quantity.fill('2');
  await click('[data-grant]');
  assert.equal((await saved()).length, 3);
  await input.fill('');
  await page.keyboard.type('hud on');
  await key('Enter');
  await click('#debug-console [data-corner]');
  await size(1160, 650);
  await shot('switches');
  await key('Backquote');
  await modal.waitFor({ state: 'hidden' });
  await wait('#debug-monitor');
  await until('FPS');
  await until('长矛');
  await shot('hub');
  await size(1380, 904);
  await key('Escape');
  await wait('.pause-console-entry');
  await click('.pause-console-entry');
  await wait('#debug-console[open]');
  await close();
  await wait('.pause-console-entry');
  await key('Escape');
  await page.locator('.pause-console-entry').waitFor({ state: 'hidden' });
  await page.keyboard.down('a');
  try {
    await until('踏入裂隙');
  } finally {
    await page.keyboard.up('a');
  }
  await key('e');
  await wait('[data-departure-grade=low]');
  await click('[data-departure-grade=low]');
  await click('[data-prepare-action=next]');
  await wait('.fit-display[data-ready]', 35000);
  await click('[data-prepare-action=depart]');
  await tick(250);
  await until('出手');
  await shot('field');
  await open();
  await command('grant 短刀 equip');
  assert.match(await report(), /不能换装/);
  await command('grant 短刀 普通 1 bag');
  assert.match(await report(), /已保存/);
  const frozen = await clock();
  await command('grant 琥珀甲虫 卓越');
  assert.match(await report(), /卓越.*已保存/);
  assert.deepEqual(await modal.locator('[data-rank]').allTextContents(), ['普通', '优良', '精良', '卓越']);
  assert.equal(await clock(), frozen);
  const items = await saved();
  assert.equal(items.length, 5);
  assert.equal(items[3].location.kind, 'carried');
  assert.equal(items[4].location.kind, 'stash');
  await close();
  await tick(frozen + 320);
  const before = await clock();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await text('继续游戏');
  await tick(before + 250);
  await until('FPS');
  await until('出手');
  assert.equal((await read()).riftCheckpoint.state.combat.field.report.totals.swings, 0);
  assert.deepEqual(
    (await saved()).map((x) => x.id),
    items.map((x) => x.id),
  );
  await open();
  await command('hud off');
  await close();
  assert.equal(await page.locator('#debug-monitor').isVisible(), false);
}
