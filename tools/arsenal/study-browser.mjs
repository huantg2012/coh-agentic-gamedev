import assert from 'node:assert/strict';

// Exercise the same controls in dev and in a production build. No in-page
// imports or test inventory: all state lives in this temporary browser tab.
export async function checkStudyUI({ page, ev, size, goto, click, wait, loc, shot, fill }) {
  const tab = async (id) => click('.pool-tabs [data-page="' + id + '"]');
  const pick = async (id) => click('[data-pick="' + id + '"]');
  const set = async (id, value) => loc('#' + id).selectOption(value);
  const trial = () =>
    ev(() => [
      document.querySelector('.qualities button[aria-pressed=true]').innerText,
      document.querySelector('#pre').value,
      document.querySelector('#post').value,
      document.querySelector('.example-name').innerText,
    ]);
  const text = async (q) => (await loc(q).innerText()).replace(/\s+/g, '');
  const record = async (name) => {
    if (!process.env.ARSENAL_PROOFS) return;
    await page.waitForSelector('.receipt.visible', { state: 'hidden' });
    await shot(name, 210);
  };
  const noOverflow = async () =>
    assert.deepEqual(
      await ev(() => [
        document.documentElement.scrollWidth <= innerWidth,
        [...document.querySelectorAll('.pool-tabs,.sheet-result,#pool-content,.inherent,.socket-row,.qualities td,.qualities th,.qualities button')].every(
          (x) => !x.clientWidth || x.clientWidth + 1 >= x.scrollWidth,
        ),
      ]),
      [true, true],
    );
  await size(1490, 940);
  await goto('equipment.html');
  await wait('#hero canvas:not([hidden])');
  await fill('#query', '护目镜');
  await page.keyboard.press('Enter');
  await wait('.mount #hero canvas:not([hidden])');
  assert.equal(await loc('#window').isVisible(), false);
  assert.equal(await text('.object-title h2'), '护目镜');
  assert.match(await text('.boon'), /抗污\+3点视距加成\+14%/);
  assert.match(await text('.debt'), /僵指·翻找多用0\.12秒/);
  assert.deepEqual(await trial(), ['沾染', '', '', '护目镜']);
  assert.deepEqual(await page.locator('.qualities button').allInnerTexts(), ['沾染', '侵染', '深染', '尽染']);
  assert.equal(await ev(() => new Set([...document.querySelectorAll('.qualities path')].map(x => x.getAttribute('d'))).size), 4);
  assert.deepEqual(await page.locator('.qualities tbody tr:first-child td').allTextContents(), ['—', 'Ⅰ', 'Ⅰ/Ⅱ', 'Ⅲ']);
  assert.deepEqual(await page.locator('.qualities tbody tr:last-child td').allTextContents(), ['0%', '25%', '35%', '40%']);
  assert.equal(await text('.pool-tabs'), '常驻前缀9条件后缀10机制后缀6搭配示例1');
  assert.equal(await page.locator('.choice').count(), 9);
  assert.equal(await text('.sight-example'), '视距示例11.2米→12.7米');
  assert.match(await text('.sight-conditions'), /中污染裂隙.*个人污染为15.*尚未同化/);
  await record('goggles');
  await pick('a_always_guard');
  assert.deepEqual(await trial(), ['侵染', 'a_always_guard', '', '加衬护目镜']);
  await tab('condition');
  assert.equal(await page.locator('.choice').count(), 10);
  assert.equal(await loc('[data-pick="a_chase_guard"]').isDisabled(), true);
  assert.match(await text('.blocked .reason'), /加衬/);
  await pick('a_chase_move');
  assert.deepEqual(await trial(), ['深染', 'a_always_guard', 'a_chase_move', '加衬护目镜·疾行']);
  assert.match(await text('[data-to="stat:move"].total-row'), /移速0%$/);
  await click('[data-change="test"][data-i="1"]');
  assert.match(await text('[data-to="stat:move"].total-row'), /6%$/);
  await record('condition');
  await tab('mechanism');
  assert.equal(await page.locator('.choice').count(), 6);
  await pick('hood');
  assert.deepEqual(await trial(), ['深染', 'a_always_guard', 'hood', '加衬护目镜·掩声']);
  assert.match(await text('.applied'), /视距加成14%5%.*武器消声0%18%.*翻找消声0%20%/);
  assert.equal(await page.locator('.condition-test').count(), 0);
  assert.match(await text('.boon'), /视距加成\+14%/);
  assert.equal(await text('.sight-example'), '视距示例11.2米→11.7米');
  await record('exchange');
  await pick('feed');
  assert.match(await text('.applied'), /减伤0点4点/);
  await click('[data-change="pt"]');
  assert.match(await text('.applied'), /减伤0点2点/);
  await click('[data-change="pt"]');
  assert.match(await text('.applied'), /减伤0点4点/);
  await record('feed');
  await click('.lookup[data-to="mechanism:feed"]');
  await wait('#return-item');
  assert.equal(await text('#return-item'), '回到护目镜');
  assert.equal(await loc('#satellites .orb').first().getAttribute('data-to'), 'base:mask_watch');
  assert.equal(
    await ev(() => [...document.querySelectorAll('#satellites .orb')].every((x) => x.dataset.to.startsWith('base:'))),
    true,
  );
  await click('[data-filter="余火去向"]');
  assert.equal(await page.locator('#satellites .orb').count(), 5);
  assert.match(await text('#relation'), /渴饮.*余火/);
  assert.equal(
    await ev(
      () => new Set([...document.querySelectorAll('#satellites .orb i path')].map((p) => p.getAttribute('d'))).size,
    ),
    5,
  );
  await record('links');
  await click('#return-item');
  await wait('.study');
  const combination = ['深染', 'a_always_guard', 'feed', '加衬护目镜·渴饮'];
  assert.deepEqual(await trial(), combination);
  assert.equal(await text('.pool-tabs [aria-pressed=true]'), '机制后缀6');
  assert.match(await text('.applied'), /减伤0点4点/);
  await click('.lookup[data-to="mechanism:feed"]');
  await click('#satellites [data-to="base:crowbar"]');
  await wait('.study');
  assert.equal(await loc('.choice-list .pick').getAttribute('data-pick'), 'feed');
  assert.deepEqual(await trial(), ['沾染', '', '', '撬棍']);
  await page.goBack();
  await wait('#return-item');
  await page.goBack();
  await wait('.study');
  assert.deepEqual(await trial(), combination);
  await click('[data-change="rank"][data-i="1"]');
  assert.deepEqual(await trial(), ['侵染', '', 'feed', '护目镜·渴饮']);
  await click('[data-clear]');
  await tab('matches');
  assert.match(await text('.case-heading'), /高污突围/);
  assert.deepEqual(await page.locator('.compare tbody tr td:first-of-type').allTextContents(), ['3', '0']);
  await record('substitution');
  await click('.run-notes summary');
  await click('[data-sample]');
  assert.deepEqual(await trial(), ['侵染', '', 'feed', '护目镜·渴饮']);
  assert.deepEqual(await page.locator('.compare tbody tr td:first-of-type').allTextContents(), ['3', '3']);
  assert.match(await text('.run-notes'), /余火1.*护身/);
  await click('[data-remove="post"]');
  await set('post', 'bloodprice');
  assert.match(await text('.pairing .cannot'), /不能同时启用|只能保留一件的效果/);
  await set('post', 'echo');
  assert.deepEqual(await trial(), ['侵染', '', 'echo', '护目镜·应声']);
  await set('pre', 'a_always_light');
  assert.match(await text('.applied'), /重量0\.80\.6/);
  await click('[data-change="pt"]');
  assert.match(await text('.applied'), /重量0\.80\.7/);
  await click('[data-clear]');
  await tab('pre');
  for (const width of [320, 375, 390, 610, 768, 890, 891, 950, 1024, 1190, 1280, 1440]) {
    await size(width, 800);
    await noOverflow();
  }
  await size(390, 844);
  await record('goggles-mobile');
  await pick('a_always_guard');
  await tab('mechanism');
  await pick('feed');
  await click('.peek');
  await wait('.sheet-result:visible');
  assert.equal(await text('.example-name'), '加衬护目镜·渴饮');
  await click('[data-change="rank"][data-i="3"]');
  await record('trial-mobile');
  await click('.case-link');
  assert.equal(await loc('.sheet-result').isVisible(), false);
  await record('case-mobile');
  await noOverflow();
  await size(1440, 900);
  await page.keyboard.press(']');
  await wait('.study');
  assert.equal(await text('.object-title h2'), '双罐面罩');
  await page.keyboard.press('[');
  assert.deepEqual(await trial(), ['尽染', 'a_always_guard', 'feed', '加衬护目镜·渴饮']);
  assert.equal(await page.locator('[data-change="pt"]').count(), 0);
  assert.match(await text('.fixed-tier'), /Ⅲ档/);
  await goto('equipment.html#base:coat_canvas');
  await wait('.mount #hero canvas:not([hidden])');
  await set('pre', 'a_always_guard');
  await set('post', 'unload');
  assert.match(await text('.exchange'), /卸甲未生效.*10点.*2点/);
  await loc('[data-change="rank"][data-i="3"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await loc('[data-change="rank"][data-i="3"]').evaluate(btn => btn === document.activeElement), true);
  assert.match(await text('.exchange'), /卸甲已生效.*12点→0点/);
  assert.match(await text('.applied'), /负重上限16\.019\.0/);
  await record('dye-canvas-coat');
  await goto('equipment.html#base:crowbar');
  await wait('.mount #hero canvas:not([hidden])');
  const baseline = () => page.locator('.qualities tbody tr:first-child td').allTextContents();
  assert.deepEqual(await baseline(), ['22–28', '29–35', '36–44', '46–56']);
  assert.deepEqual(await page.locator('.qualities tbody tr:nth-child(2) td').allTextContents(), ['60', '75', '90', '110']);
  await set('pre', 'w_always_life');
  await click('[data-change="rank"][data-i="3"]');
  await click('[data-change="pt"]');
  await click('[data-change="st"]');
  assert.match(await text('.applied'), /耐久上限110次126次/);
  assert.match(await text('.applied'), /伤害加成0点/);
  assert.equal(await page.locator('.study [data-to^="cost:"]').count(), 1);
  assert.deepEqual(await baseline(), ['22–28', '29–35', '36–44', '46–56']);
  await record('dye-crowbar');
  await goto('equipment.html#base:trident');
  await wait('.mount #hero canvas:not([hidden])');
  await tab('matches');
  assert.match(await text('.case-heading'), /同部位换装.*长矛穿阵/);
  await record('swap-spear');
  await click('[data-sample]');
  assert.equal((await trial())[2], 'spread');
  await click('.mount #hero canvas');
  await wait('.stage[data-ready=true] canvas');
  assert.equal(await text('#viewer h2'), '侵染·三叉戟·分击');
  await page.keyboard.press(']');
  await wait('.stage[data-ready=true] canvas');
  assert.match(await text('#viewer h2'), /侵染/);
  assert.match(await page.locator('.sample-set [aria-pressed=true] img').getAttribute('src'), /boar_spear_d2\.webp$/);
  await page.keyboard.press('[');
  await wait('.stage[data-ready=true] canvas');
  assert.equal(await text('#viewer h2'), '侵染·三叉戟·分击');
  await page.keyboard.press('Escape');
  await wait('.mount #hero canvas:not([hidden])');
  await click('[data-view="actor"]');
  await wait('.stage[data-ready=true] canvas');
  await page.keyboard.press('Escape');
  await wait('.mount #hero canvas:not([hidden])');
  assert.equal((await trial())[2], 'spread');
  // Stay on the same page so the preview moves from the equipment sheet back to the dial.
  await fill('#query', '独目偶首');
  await page.keyboard.press('Enter');
  const hero = '#focus #hero canvas:not([hidden])';
  await wait(hero);
  assert.equal(await text('#caption button'), '独目偶首');
  await record('puppet-return');
  await click(hero);
  await wait('.stage[data-mode=object][data-ready=true] canvas');
  assert.equal(await text('#viewer h2'), '独目偶首');
  await page.keyboard.press('Escape');
  await wait(hero);
  await size(320, 640);
  await page.waitForFunction(() => {
    const model = document.querySelector('#focus canvas').getBoundingClientRect();
    const name = document.querySelector('#caption button').getBoundingClientRect();
    const link = document.querySelector('#satellites .orb i').getBoundingClientRect();
    return model.bottom <= name.top + 0.5 && name.bottom < link.top;
  });
  await record('puppet-mobile');
  await click('#caption button');
  await wait('.stage[data-mode=object][data-ready=true] canvas');
  await page.keyboard.press('Escape');
  await wait(hero);
  assert.deepEqual(await ev(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  console.log('单件图谱自带属性、试配、更换词缀、反查、换装比较、返回圆盘后点击实物、存档隔离及 12 种宽度通过');
}
