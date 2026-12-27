// COH-F048. Read the real workshop via Vite or a server pointed at the static build.
// SHOWROOM_URL=http://127.0.0.1:3177 node tools/qa/check-keeper.mjs
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const base = new URL(process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/');
if (!base.pathname.endsWith('/') && !base.pathname.endsWith('.html')) base.pathname += '/';
const url = new URL('model-showroom.html?study=workshop&model=keeper', base);
const archive = new URL('showroom-workshop.json', url);
const stages = [
  'concept',
  'views',
  'body',
  'rig',
  'clothes',
  'gear',
  'binding',
  'animation',
  'surface',
  'review',
];
const motions = ['持灯待机', '行走', '起步与收步', '原地转身', '坐下与起身', '举灯观察', '疲惫待机'];
const gaits = ['慢走', '跑步'];
const drills = ['平扫', '低位上挑', '高位斜落', '左侧受击', '右侧受击', '倒地'].map((name) => '全身演练 · ' + name);
const revisions = {
  concept: '03', views: '03', body: '01', rig: '01', clothes: '04',
  gear: '04', binding: '04', animation: '04', surface: '04', review: '04',
};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: !process.env.CHROME_PATH && !process.env.PLAYWRIGHT_MODULE ? 'chrome' : undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' || /INVALID_OPERATION|GL_INVALID/.test(m.text())) errors.push(m.text());
});

// Measure rendered pixels, not just button states. The skeleton is a separate
// canvas and must not contribute to the WebGL rotation or playback checks.
async function frame(selector = '#stage canvas:not(#joints)') {
  return page.locator(selector).evaluate(async (view) => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(view, 0, 0, 160, 160);
    const pixels = ctx.getImageData(0, 0, 160, 160).data;
    let visible = 0,
      hash = 2166136261;
    for (let i = 0; i < pixels.length; i++) {
      if (i % 4 === 3 && pixels[i] > 10) visible++;
      hash = Math.imul(hash ^ pixels[i], 16777619);
    }
    if (visible < 20) throw Error('空白画面：' + (view.id || 'WebGL'));
    return hash;
  });
}

async function playback(stage, revision) {
  const clips = await page.locator('#clip option').allTextContents();
  if (stage === 'live') assert.deepEqual(clips, [...motions, ...drills, ...gaits], '当前模型与动作链接顺序');
  else {
    const expected = stage === 'rig' ? ['关节检查']
      : stage === 'binding' ? ['行走', '坐下与起身', '举灯观察']
      : revision === '01' ? motions : [...motions, ...gaits];
    assert.deepEqual([...clips].sort(), [...expected].sort(), stage + '-' + revision);
  }
  assert.match(await page.textContent('#bones'), /^骨架 · [1-9]\d*$/);
  if (!(await page.isVisible('#joints'))) await page.click('#bones');
  await page.waitForSelector('#joints:visible');
  await frame('#joints');
  await page.click('#bones');
  assert.equal(await page.isVisible('#joints'), false);
  // The clock must advance on its own before inspecting individual paused poses.
  await page.selectOption('#clip', '0');
  assert.equal(await page.inputValue('#timeline'), '0');
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#timeline').valueAsNumber > 0.1);
  await page.click('#play');
  assert.equal(await page.textContent('#play'), '播放');
  for (const [i, name] of clips.entries()) {
    await page.selectOption('#clip', String(i));
    assert.equal(await page.inputValue('#timeline'), '0');
    const start = await frame();
    await page.locator('#timeline').evaluate((bar) => {
      bar.valueAsNumber = Number(bar.max) * 0.46;
      bar.dispatchEvent(new Event('input'));
    });
    assert.notEqual(await frame(), start, stage + ' 未显示动作变化 ' + name);
  }
  return clips;
}

async function model(stage, path, revision) {
  await page.waitForFunction(
    () =>
      !document.querySelector('#turn').disabled ||
      document.querySelector('#notice').textContent.includes('失败'),
  );
  assert.equal(await page.textContent('#notice'), '', path);
  if (stage === 'live') {
    assert.equal(await page.isVisible('#file3d'), false);
    assert.equal(await page.textContent('#source-label'), '当前模型 · 泵站正式版');
  } else assert.equal(await page.locator('#file3d').evaluate((a) => a.href), path);
  if ((await page.textContent('#play')) === '暂停' && (await page.isVisible('#play')))
    await page.click('#play');
  // Pause motion before testing the turntable, so a moving sleeve cannot pass this check.
  const before = await frame();
  await page.click('#turn');
  assert.equal(await page.getAttribute('#turn', 'aria-pressed'), 'true');
  assert.notEqual(await frame(), before, path + ' 转台未改变画面');
  await page.click('#turn');
  await page.click('#reset');
  if (['rig', 'binding', 'animation', 'surface', 'review', 'live'].includes(stage))
    return playback(stage, revision);
  return [];
}

try {
  // Guard the real review ledger even if a future change misroutes a UI click.
  await page.route(archive.href, (route) => {
    if (route.request().method() === 'GET') return route.continue();
    errors.push('已拦截工坊写入请求');
    return route.abort();
  });
  const [response] = await Promise.all([page.waitForResponse(archive.href), page.goto(url.href)]);
  assert.ok(response.ok(), archive.href);
  const records = await response.json();
  await page.waitForSelector('#sequence button[aria-pressed=true]');
  assert.equal(await page.inputValue('#subject'), 'keeper');
  assert.equal(await page.inputValue('#revision'), 'keeper-review-' + revisions.review, '默认版本');
  assert.equal(await page.textContent('#progress'), '10 / 10 已留档');
  assert.deepEqual(
    await page.locator('#sequence button').evaluateAll((buttons) => buttons.map((b) => b.dataset.stage)),
    stages,
  );
  async function archiveRevision(stage, revision) {
    const id = 'keeper-' + stage + '-' + revision;
    const row = records.find((r) => r.id === id && r.model === 'keeper' && r.stage === stage);
    assert.ok(row && !row.legacy, id);
    assert.equal(await page.inputValue('#revision'), id);
    assert.equal(await page.getAttribute('#archive', 'aria-pressed'), 'true');
    assert.equal(await page.textContent('#verdict'), row.reviews.at(-1)?.status ?? '待评审');
    const assets = page.locator('#assets button');
    assert.equal(await assets.count(), row.files.length);
    let images = 0,
      models = 0,
      clips = [];
    for (const [i, file] of row.files.entries()) {
      if (i) await assets.nth(i).click();
      assert.equal(await assets.nth(i).getAttribute('aria-pressed'), 'true');
      const path = new URL('docs/art/workshop/' + id + '/' + file.file, url).href;
      if (/\.glb$/i.test(file.file)) {
        clips = await model(stage, path, revision);
        models++;
      } else {
        const img = page.locator('#art:visible');
        assert.equal(
          await img.evaluate(async (el) => {
            await el.decode();
            return el.naturalWidth && el.naturalHeight && el.currentSrc;
          }),
          path,
        );
        images++;
      }
    }
    if (['concept', 'views', 'surface'].includes(stage)) assert.ok(images > 0, id + ' 缺少图片');
    if (!['concept', 'views'].includes(stage))
      assert.ok(models > 0, id + ' 缺少三维模型');
    if (stage === 'review' && revision === revisions.review) {
      assert.ok(images >= 2, id + ' 缺少验收图');
      for (const image of ['compare.png', 'shoulder.png', 'boots.png', 'shape.png'])
        assert.ok(row.files.some((f) => f.file === image), id + ' 缺少对照图 ' + image);
      assert.ok(row.files.some((f) => f.file === 'keeper.glb'));
      const [archived, published] = await Promise.all(
        ['docs/art/workshop/' + id + '/keeper.glb', 'haven/keeper-v3.glb'].map(async (file) => {
          const response = await page.request.get(new URL(file, url).href);
          assert.ok(response.ok(), file);
          return response.body();
        }),
      );
      assert.ok(archived.equals(published), '泵站使用的模型与工坊整体验收版不一致');
    }
    console.log(id, { images, models, clips: clips.length, verdict: await page.textContent('#verdict') });
  }
  // Keep the default selection check separate from switching to an older revision.
  for (const stage of ['review', ...stages.slice(0, -1)]) {
    if (stage !== 'review') await page.click('[data-stage=' + stage + ']');
    if (stage === 'animation') {
      // The animation step opens the deployed character, including the six practice takes.
      assert.equal(await page.getAttribute('#live', 'aria-pressed'), 'true');
      await model('live', '泵站正式版');
      await page.click('#archive');
    }
    await archiveRevision(stage, revisions[stage]);
    if (stages.indexOf(stage) >= stages.indexOf('clothes')) {
      for (const previous of ['03', '02', '01']) {
        await page.selectOption('#revision', 'keeper-' + stage + '-' + previous);
        await archiveRevision(stage, previous);
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log('COH-F048 守灯人工坊 10 步检查通过', url.href);
} finally {
  await browser.close();
}
