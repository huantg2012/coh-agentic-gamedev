import assert from 'node:assert/strict';

export async function checkAtlas({ page, goto, ev, shot, wait, size, fill, click, sleep, loc }) {
  await goto('launcher.html');
  const tile = loc('a[href="./equipment.html"]');
  assert.equal(await tile.locator('strong').innerText(), '装备系统');
  assert.equal(await loc('a[href*="model-showroom.html?study=workshop"]').count(), 1);
  await goto();
  await wait('#hero canvas');
  await size(1280, 753);
  await shot('a1');
  await click('#rail [data-to="weapon"]');
  await wait('#satellites [data-to="group:矛"]');
  await click('#satellites [data-to="group:矛"]');
  await click('#satellites [data-to="base:trident"]');
  await wait('#details [data-view=actor]');
  assert.match(await loc('#details').innerText(), /攻击距离\s*\d+\.\d 米/);
  await shot('a2', 475);
  await click('[data-change=rank][data-i="3"]');
  await click('#details [data-view=actor]');
  await wait('.stage[data-ready=true] canvas');
  await click('#viewer [data-cmd=contact]');
  await shot('a3', 300);
  await click('#viewer [data-mode-btn=near]');
  await wait('.stage[data-ready=true] canvas');
  await click('#viewer [data-cmd=start]');
  await shot('a4', 419);
  const instant = async () => ev(() => document.querySelector('#viewer input').valueAsNumber);
  await click('#viewer [data-cmd=contact]');
  await page.waitForFunction(() => document.querySelector('#viewer output').textContent.startsWith('命中'));
  const at = await instant();
  await click('#viewer [data-mode-btn=pair]');
  await wait('.stage[data-mode=pair][data-ready=true] canvas');
  assert.equal(await instant(), at);
  await page.keyboard.press(',');
  await page.waitForFunction(
    (at) => Math.abs(document.querySelector('#viewer input').valueAsNumber - at + 10) < 0.1,
    at,
  );
  await page.keyboard.press('.');
  await page.waitForFunction((at) => Math.abs(document.querySelector('#viewer input').valueAsNumber - at) < 0.1, at);
  await shot('pair');
  await size(390, 844);
  await shot('pair-portrait');
  assert.equal(await instant(), at);
  await size(1280, 753);
  await click('#viewer [data-mode-btn=object]');
  await wait('.stage[data-ready=true] canvas');
  await shot('a5', 230);
  const chosen = async () => ev(() => document.querySelector('.sample-set [aria-pressed=true]')?.dataset.jump);
  assert.equal(await chosen(), 'trident');
  for (const focus of ['head', 'grip']) {
    await click('.spin [data-focal=' + focus + ']');
    assert.equal(
      await ev(() => document.querySelector('.spin [aria-pressed=true][data-focal]')?.dataset.focal),
      focus,
    );
    await shot('focus-' + focus);
  }
  await page.keyboard.press(']');
  await wait('.stage[data-ready=true] canvas');
  assert.equal(await chosen(), 'boar_spear');
  await size(390, 844);
  await page.keyboard.press('[');
  await wait('.stage[data-ready=true] canvas');
  assert.equal(await chosen(), 'trident');
  await click('.spin [data-focal=head]');
  await shot('focus-mobile');
  assert.ok(await ev(() => document.querySelector('#viewer').scrollWidth <= innerWidth));
  await size(1280, 753);
  await page.keyboard.press('Escape');
  await click('#rail [data-to=build]');
  await click('#details [data-to="build:pierce"]');
  await shot('a6', 419);
  await click('#toggle');
  await shot('a7');
  await size(390, 844);
  await click('#toggle');
  await shot('a8');
  await click('#rail [data-to=all]');
  await shot('a9');
  await fill('#query', '回血');
  await shot('aa');
  await page.keyboard.press('Enter');
  await shot('ab');

  assert.equal(await ev(() => document.body.scrollWidth <= innerWidth), true);
  assert.ok(await ev(() => location.hash.includes('heal')));
  await size(1440, 928);
  await goto();
  await wait('#details h3');
  const [renders, nodes, icons, bad, issues] = await ev(async () => {
    const { records, search, entries, icon } = await import('/src/arsenal/graph.ts');
    const { detailPane } = await import('/src/arsenal/details.ts');
    const { catalog, isWeapon } = await import('/src/systems/arsenal/catalog.ts');
    const { gradedModelId } = await import('/src/systems/outfit/catalog.ts');
    const list = document.createElement('aside');
    const pane = detailPane(list);
    let bad = [],
      count = 0;
    if (records.filter(n => n.kind === 'base' && isWeapon(catalog[n.id])).length !== 28) bad.push('武器目录');
    for (const id of ['baton', 'flail']) {
      if (entries.has('base:' + id) || search(catalog[id].name).length) bad.push(id);
    }
    const check = (n) => {
      const raw = list.innerText.match(/.{0,24}(?:声半径|像素|毫秒|\d\s*(?:ms|px)\b|多见会改变声音的残留).{0,24}/i);
      if (raw) throw Error('仍有内部计量或旧提示 ' + n.key + ' ' + raw[0]);
      if (/undefined|NaN|Infinity|\[object Object\]/.test(list.innerText))
        throw Error('unknown: ' + list.innerText.match(/.{0,42}(undefined|NaN|Infinity|\[object Object\]).{0,23}/g));
      if ([...list.querySelectorAll('[data-to]')].some((b) => !entries.has(b.dataset.to)))
        throw Error('link missing');
      if (n.kind === 'base') {
        const b = catalog[n.id],
          anchor = list.querySelector('.object-title a');
        const rank = Number(list.querySelector('[data-change=rank][aria-pressed=true]').dataset.i) + 1;
        const params = new URLSearchParams(anchor?.search);
        if (anchor?.pathname !== '/model-showroom.html' || anchor.target !== '_blank' ||
          params.get('study') !== 'workshop' || params.get('stage') !== 'review' ||
          params.get('model') !== 'outfit/' + gradedModelId(b.id, rank))
          throw Error('工坊与试配实物不一致 ' + b.id);
      }
      count++;
    };
    for (const n of records)
      try {
        pane.open(n);
        check(n);
        if (n.kind === 'base') {
          const b = catalog[n.id];
          if (search(b.name, n.section)[0]?.key !== n.key) throw Error('按现用名称检索失败 ' + b.name);
          if (b.legacy_name && search(b.legacy_name, n.section)[0]?.key !== n.key)
            throw Error('按档案原名检索失败 ' + b.legacy_name);
          for (const i of [1, 2, 3, 1, 0, 3]) {
            list.querySelector('[data-change=rank][data-i="' + i + '"]').click();
            check(n);
            if (!i) continue;
            const field = list.querySelector('#post');
            field.selectedIndex = field.options.length - 1;
            field.dispatchEvent(new Event('change', { bubbles: true }));
            check(n);
            list.querySelector('[data-change=test][data-i="1"]')?.click();
            check(n);
          }
        }
        if (n.kind === 'build')
          for (const key of ['variant', 'scene', 'damage'])
            for (const btn of [...list.querySelectorAll('[data-change=' + key + ']')]) {
              list.querySelector('[data-change=' + key + '][data-i="' + btn.dataset.i + '"]').click();
              check(n);
            }
      } catch (e) {
        bad.push([n.key, e.message]);
      }
    const urls = [...new Set(records.map(icon).filter((x) => x))];
    const issues = [];
    for (const url of urls) if (!(await fetch(url, { method: 'HEAD' })).ok) issues.push(url);
    return [count, records.length, urls.length, bad.slice(0, 9), issues, search('武器').length];
  });
  assert.deepEqual(bad, []);
  assert.deepEqual(issues, []);
  assert.ok(nodes >= 379 && icons >= 153 && renders >= 2000);
  console.log('图谱检查', nodes, '个条目', icons, '张物品图', renders, '次详情渲染');
  await goto('equipment.html#breach:heal');
  await size(1040, 682);
  await wait('#details [data-view=near]');
  const speeds = ['heal', 'purge', 'shield', 'free', 'trace', 'rush'];
  for (const id of speeds) {
    await ev((k) => (location.hash = 'breach:' + k), id);
    await sleep(190);
    await click('#details [data-view=near]');
    await wait('.stage[data-ready=true] canvas');
    await click('[data-cmd=contact]');
    await shot('cast-' + id, 385);
    await click('[data-mode-btn=actor]');
    await wait('.stage[data-ready=true] canvas');
    await click('[data-cmd=contact]');
    await shot('body-' + id, 263);
    await page.keyboard.press('Escape');
    await sleep(135);
  }
  const drops = await ev(async () => (await import('/tools/arsenal/drops.ts')).checkDrops());
  assert.ok(drops.length === 3 && drops[0] > 0 && drops.every((n) => n === drops[0]));
  console.log('三世界掉落加载、遮挡、外壳、切换和回收通过');
  const stats = await ev(async () => await (await import('/tools/arsenal/poses.ts')).measure());
  assert.equal(stats.length, 44);
  assert.equal(new Set(stats.map((s) => s.id)).size, 30);
  for (const s of stats) {
    assert.ok(s.samples.length === 49 && s.turn < 0.55 && s.edge < 0.012 && s.found > 0.5, s.id + ' / ' + s.seq);
  }
  console.log('六组破封动作、44 条近景攻击轨迹通过，最大接触点偏移', Math.max(...stats.map((s) => s.edge)));
}
