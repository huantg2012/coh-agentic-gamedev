/** Consumer-level checks of the built site and the local, offline review.
 * No development imports, injected equipment or game globals on this path. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
export async function checkRelease({ page, ev, goto, wait, click, shot, size }) {
  await size(1430, 906);
  await goto('launcher.html');
  assert.equal(await page.locator('.tool.outfit strong').innerText(), '装备系统');
  const [tab] = await Promise.all([page.context().waitForEvent('page'), click('.tool.outfit')]);
  try {
    await tab.waitForSelector('#hero canvas:not([hidden])', { timeout: 46000 });
    assert.equal(new URL(tab.url()).pathname, '/equipment.html');
    const home = await tab.evaluate(() => ({
      storage: localStorage.length,
      groups: document.querySelectorAll('#satellites button').length,
      models: performance
        .getEntriesByType('resource')
        .filter((e) => e.name.endsWith('.glb'))
        .map((e) => e.name.split('/').pop()),
    }));
    assert.deepEqual(home, { storage: 0, groups: 11, models: ['trident.glb'] });
  } finally {
    await tab.close();
  }
  await goto('equipment.html#base:trident');
  await wait('#hero canvas:not([hidden])');
  for (const [id, want] of [
    ['trident', '三叉戟'],
    ['foot_rain', '雨靴'],
    ['mask_tide', '潜水面罩'],
  ]) {
    if (id !== 'trident') await goto('equipment.html#base:' + id);
    const [proof] = await Promise.all([page.context().waitForEvent('page'), click('.object-title a')]);
    try {
      await proof.waitForFunction((id) => location.hash === '#' + id, id);
      assert.equal(new URL(proof.url()).pathname, '/docs/qa/artifacts/arsenal/index.html');
      if (id === 'trident') {
        await proof.waitForSelector('#still:visible');
        assert.equal(await proof.locator('#name').innerText(), want);
        await proof.locator('#still').evaluate((i) => i.decode());
        await proof.click('[data-view=miss]');
        await proof.locator('#still').evaluate((i) => i.decode());
        assert.match(await proof.locator('#miss').innerText(), /挥空.*耐久仍为 59/);
        await proof.click('[data-view=movie]');
        await proof.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
      } else {
        await proof.waitForSelector('#wall[open] #garment');
        assert.equal(await proof.locator('#garment').innerText(), want);
        await proof.locator('#worn').evaluate((i) => i.decode());
        assert.equal(await proof.evaluate(() => localStorage.length), 0);
        await proof.click('#workshop');
        await proof.waitForSelector('#title');
        assert.equal(await proof.locator('#title').innerText(), want);
        if (id === 'mask_tide') {
          await proof.fill('#query', '退潮螺面');
          const titles = proof.locator('#library button .title');
          assert.deepEqual(await titles.allTextContents(), [want, ...['沾染', '侵染', '深染', '尽染'].map(g => want + ' · ' + g)]);
          assert.equal(await proof.locator('#title').innerText(), want);
          await proof.fill('#query', '退潮螺面 尽染');
          assert.deepEqual(await titles.allTextContents(), [want + ' · 尽染']);
          assert.equal(await proof.locator('#title').innerText(), want + ' · 尽染');
        }
      }
    } finally {
      await proof.close();
    }
  }
  await goto('equipment.html#base:trident');
  await wait('#hero canvas:not([hidden])');
  await click('[data-view=actor]');
  await wait('.stage[data-ready=true] canvas', 46000);
  await click('[data-mode-btn=pair]');
  await wait('.stage[data-ready=true] canvas');
  await click('[data-cmd=contact]');
  await shot('built-pair');
  const at = await ev(() => [document.querySelector('output').textContent, localStorage.length]);
  // Trident uses the 302 / 906 / 1563 ms thrusts at 78% speed.
  assert.equal(at[0], '命中 0.39 秒');
  assert.equal(await page.locator('[data-cmd=contact]').innerText(), '命中 · 0.387 秒');
  assert.equal(at[1], 0);
  await click('[data-cmd=loop]');
  const slider = page.getByRole('slider', { name: '回放时间' });
  await page.waitForFunction(() => Number(document.querySelector('.timeline input')?.max) > 2300);
  for (const [ms, expected] of [[1162, '2 · 命中 1.16 秒'], [2004, '3 · 命中 2.00 秒']]) {
    await slider.fill(String(ms));
    await page.waitForFunction(s => document.querySelector('output')?.textContent === s, expected);
  }
  await shot('built-trident-finish');
  await goto('model-showroom.html?model=outfit%2Ftrident');
  await wait('#outfit-try:not([hidden])', 65000);
  assert.equal(await ev(() => document.querySelector('#identifier').innerText), 'outfit/trident');
  await click('#outfit-try');
  await wait('.outfit-view[open] .outfit-actor canvas', 34000);
  await wait('.outfit-view[open] .outfit-near canvas', 34000);
  await shot('built-trial', 940);
  await goto('model-showroom.html?study=workshop&model=outfit%2Ftrident&stage=review');
  await wait('#sequence button[data-stage=animation]', 62000);
  await page.waitForFunction(() => document.querySelector('#profile')?.innerText === '手持武器流程');
  const flow = await ev(() => Array.from(document.querySelectorAll('#sequence button'), (e) => e.dataset.stage));
  assert.deepEqual(flow, ['concept', 'views', 'body', 'rig', 'animation', 'surface', 'review']);
  await shot('built-review', 950);
  await click('#sequence button[data-stage=animation]');
  await page.waitForFunction(
    () =>
      location.href.includes('stage=animation') &&
      performance
        .getEntriesByType('resource')
        .some((e) => e.name.includes('/outfit-trident-animation-') && e.name.endsWith('/animation.glb')),
    null,
    { timeout: 40000 },
  );
  await shot('built-animation', 1310);
  await click('#attack');
  await wait('#strike-info', 40000);
  assert.equal(new URL(page.url()).pathname, '/weapon-motion.html');
  assert.equal(await page.locator('#weapons [aria-pressed=true]').getAttribute('data-weapon'), 'trident');
  const marks = page.locator('#strike-cues').getByRole('button', { name: /命中/ });
  assert.equal(await marks.count(), 3);
  await page.locator('#strike-cues').getByRole('button', { name: '3 命中', exact: true }).click();
  await shot('built-first-person');
  await goto('docs/art/outfit/index.html#trident');
  await page.waitForFunction(() => document.querySelector('h2')?.textContent.includes('三叉戟'));
  await checkDyeFolio({ page, ev, click, shot });
  await goto('model-showroom.html?study=workshop&model=outfit%2Ftrident_d4&stage=review');
  await wait('#sequence button[data-stage=animation]', 62000);
  assert.deepEqual(await ev(() => [...document.querySelectorAll('#sequence button')].map(e => e.dataset.stage)), flow);
  assert.equal(new URL(await page.locator('#attack').evaluate(a => a.href)).searchParams.get('weapon'), 'trident');
  await shot('built-dye-review', 890);
  console.log('正式包启动入口、按需加载、双视角、陈列室、工坊动作和离线档案索引通过');
}

export async function checkDyeFolio({ page, ev, click, shot }) {
  const inspect = async (id, near) => {
    await page.waitForFunction(id => document.querySelector('#editions [aria-pressed=true]')?.dataset.id === id, id);
    const data = await ev(async () => {
      const images = [...document.querySelectorAll('#editions img, figure:not([hidden]) img')];
      await Promise.all(images.map(img => img.decode()));
      return {
        hash: location.hash,
        files: images.map(i => new URL(i.src).pathname.split('/').slice(-2).join('/')),
        glb: document.querySelector('#glb').href,
        labels: [...document.querySelectorAll('#editions button')].map(b => b.textContent),
        steps: document.querySelector('#stageCount').textContent,
      };
    });
    assert.equal(data.hash, '#' + id);
    assert.deepEqual(data.labels, ['母型', '沾染', '侵染', '深染', '尽染']);
    assert.equal(data.steps, '7 道工序');
    assert.equal(data.files.length, near ? 10 : 9);
    assert.equal(new Set(data.files.slice(0, 5)).size, 5);
    for (const file of data.files.slice(5)) assert.ok(file.startsWith('outfit-' + id + '-'), file);
    assert.ok(data.glb.includes('/outfit-' + id + '-review-'));
  };
  if (!page.url().includes('/docs/art/outfit/index.html')) {
    await page.goto(new URL('../../docs/art/outfit/index.html#trident', import.meta.url).href);
  }
  await inspect('trident', true);
  await click('#editions [data-id=trident_d4]');
  await inspect('trident_d4', true);
  await shot('dye-folio');
  await click('#finished button');
  await page.keyboard.press('ArrowLeft');
  await inspect('trident_d3', true);
  await page.keyboard.press('Escape');
  await page.locator('#query').fill('钢盔 尽染');
  await inspect('head_steel_d4', false);
  await click('#editions [data-id=head_steel_d2]');
  await inspect('head_steel_d2', false);
  await page.locator('#query').fill('coat_canvas_d4');
  await inspect('coat_canvas_d4', true);
  console.log('行装图录的五件对照、版本、放大、左右切换和检索通过');
}
export async function checkEvidence({ page, ev, click, size, fill, shot }) {
  const file = new URL('../../docs/qa/artifacts/arsenal/index.html', import.meta.url);
  const roster = readFileSync(new URL('../../data/arsenal-weapon-bases.csv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split(',').slice(0, 3));
  await page.goto(file.href);
  await page.waitForFunction(
    () =>
      document.querySelector('video')?.readyState >= 2 &&
      document.querySelector('#name').innerText === '三叉戟' &&
      !document.querySelector('video').seeking,
  );
  await click('#play');
  await page.waitForFunction(() => media.paused && media.currentTime > 28, null, { timeout: 16000 });
  await size(394, 852);
  await click('[data-view=impact]');
  await fill('#filter', '链');
  await page.keyboard.press('Enter');
  await shot('offline-mobile');
  assert.equal(await ev(() => document.querySelector('#name').innerText), '链锤');
  assert.ok(await ev(() => document.body.scrollWidth <= innerWidth));
  const garments = readFileSync(new URL('../../data/arsenal-armor-bases.csv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split(',').slice(0, 3));
  await fill('#filter', '雨靴');
  assert.equal(await page.locator('#items button').count(), 4);
  await click('#armorgrid');
  await click('[data-model=foot_rain]');
  await page.waitForFunction(() => document.getElementById('worn').naturalWidth > 0);
  await shot('offline-rain');
  assert.equal(await ev(() => location.hash), '#foot_rain');
  assert.ok(await ev(() => wall.scrollWidth <= wall.clientWidth));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await ev(() => current.name), '链锤');
  await click('#returnwall');
  await click('[data-model=foot_rain]');
  await click('[data-sortie=machete]');
  assert.deepEqual(await ev(() => [location.hash, view, document.querySelector('#kit .current')?.innerText]), [
    '#machete',
    'field',
    '雨靴',
  ]);
  await click('[data-worn=foot_rain]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !wall.open && location.hash === '#machete');
  await click('#weapongrid');
  await click('[data-model=trident]');
  assert.deepEqual(await ev(() => [location.hash, view]), ['#trident', 'movie']);
  await size(1180, 805);
  const plates = await ev(async () => {
    const results = [];
    for (const kind of ['weapons', 'armor']) {
      openWall(kind);
      const buttons = Array.from(plate.querySelectorAll('[data-model]'));
      await Promise.all(
        buttons.map(async (b) => {
          const image = b.querySelector('img');
          await image.decode();
          if (!image.src.endsWith('/' + b.dataset.model + '.webp')) throw Error('图标失配 ' + image.src);
        }),
      );
      results.push(buttons.map((b) => [b.dataset.model, b.innerText.trim()]));
    }
    const checked = [];
    let total = 0;
    for (const button of Array.from(plate.querySelectorAll('[data-model]'))) {
      const id = button.dataset.model;
      button.click();
      const name = $('garment').innerText;
      const runs = Array.from($('runs').children, (b) => b.dataset.sortie);
      const expect = items.filter((it) => it.dressed.includes(name)).map((it) => it.id);
      if (!runs.length || runs.join('|') !== expect.join('|')) throw Error('穿戴记录不一致 ' + id);
      total += runs.length;
      if (!$('workshop').href.endsWith('/art/outfit/index.html#' + id)) throw Error('档案不一致 ' + id);
      for (const image of [$('worn'), $('finished')]) {
        await image.decode();
        if (!image.src.includes('outfit-' + id + '-') || image.naturalWidth < 800)
          throw Error('穿戴图失配 ' + image.src);
      }
      checked.push([id, $('slot').innerText, name]);
      openWall('armor');
    }
    wall.close();
    return { results, checked, total };
  });
  assert.deepEqual(
    plates.results,
    [roster, garments].map((rows) => rows.map(([id, , name]) => [id, name])),
  );
  assert.deepEqual(plates.checked, garments);
  assert.equal(plates.total, roster.length * 8);
  await fill('#filter', '');
  const report = await ev(async () => {
    const gear = new Set(),
      list = [];
    let count = 0,
      end = 0;
    for (const row of items) {
      if (row.begin !== end || !(row.begin < row.hit && row.hit < row.end)) throw Error('时间轴失配 ' + row.id);
      if (!(row.hitTime >= row.hitTarget && row.missTime > 0 && row.missTime < row.liveInterval))
        throw Error('实战时刻失配 ' + row.id);
      end = row.end;
      list.push([row.id, row.kind, row.name]);
      row.dressed.forEach((x) => gear.add(x));
      select(row.i);
      for (const key of ['poses', 'field', 'impact', 'miss']) {
        display(key);
        const image = document.querySelector('#still');
        await image.decode();
        if (image.naturalWidth < 800 || !image.src.includes(row.id)) throw Error('图片失配 ' + image.src);
        count++;
      }
      display('movie');
      for (let i = 0; i < 160 && (media.seeking || media.readyState < 2); i++)
        await new Promise(requestAnimationFrame);
      if (media.readyState < 2 || Math.abs(media.currentTime - row.begin / 30) > 0.1)
        throw Error('片段定位失败 ' + row.name);
    }
    return {
      list,
      count,
      garments: gear.size,
      dimensions: [media.videoWidth, media.videoHeight],
      end,
      length: Math.round(media.duration * 30),
    };
  });
  assert.deepEqual(report.list, roster);
  assert.equal(report.garments, 56);
  assert.equal(report.count, 120);
  assert.deepEqual(report.dimensions, [1920, 1080]);
  assert.equal(report.end, report.length);
  await click('[data-view=poses]');
  await click('#file');
  await page.waitForFunction(() => document.querySelector('h2')?.innerText.includes('鱼枪'));
  console.log('离线回放逐段定位及档案链接通过', report.length, '帧，120 张武器图，112 张防具图，240 处穿戴记录');
}
