import assert from 'node:assert/strict';

// Opt-in pass over the whole rack, including the single-stroke and ranged clips.
export async function checkPracticeWeapons({ page, goto, loc, wait, size }) {
  await size(840, 580);
  page.setDefaultNavigationTimeout(90000);
  await goto('weapon-motion.html?weapon=short_spear&practice=1');
  await wait('#stage canvas:not(#joints)', 60000);
  const list = loc('#practice-weapon');
  const weapons = await list.locator('option').evaluateAll(nodes => nodes.map(n => [n.value, n.label]));
  assert.equal(weapons.length, 29);
  let chains = 0;
  for (const [id, label] of weapons) {
    await list.selectOption(id);
    await page.waitForFunction(label => document.title.startsWith(label + ' · 体验模式'), label);
    const n = await page.locator('#practice-chain span').count();
    if (n === 3) chains++;
    else assert.equal(n, 1);
    for (let i = 0; i < n; i++) await page.keyboard.press('Space');
    await page.waitForFunction(n => Number(document.querySelector('#practice-total').textContent) === n, n);
    const hits = Number(await loc('#practice-hits').innerText());
    console.log(label, hits, '/', n);
    assert.equal(hits, n, label + '起始站位应能完成试打');
  }
  assert.equal(chains, 18);
}
