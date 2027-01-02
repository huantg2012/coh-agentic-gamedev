import { createServer } from 'vite';
import { mkdtemp, cp, rm, symlink, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const root = await mkdtemp(path.join(tmpdir(), 'coh-workshop-'));
let browser, server;
try {
  for (const file of ['src', 'public', 'node_modules'])
    await symlink(path.resolve(file), path.join(root, file), 'dir');
  for (const file of [
    'model-showroom.html',
    'docs/art/workshop/keeper-body-01',
    'docs/art/workshop/keeper-gear',
    'docs/art/workshop/keeper-review',
  ])
    await cp(file, path.join(root, file), { recursive: true });
  server = await createServer({
    root,
    configFile: path.resolve('vite.config.ts'),
    cacheDir: path.join(root, '.cache'),
    server: { host: '127.0.0.1', port: 3223, open: false, fs: { allow: [root, process.cwd()] } },
  });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const dir = path.join(root, 'docs/art/workshop');
  const count = (await readdir(dir)).length;
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1024, height: 688 } });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text());
      errors.push(m.text());
    }
  });
  const click = (s) => page.locator(s).click();
  const save = async (note) => {
    await page.fill('textarea', note);
    const response = page.waitForResponse(
      (r) => r.url().endsWith('workshop.json') && r.request().method() === 'POST',
    );
    await click('#submit');
    const r = await response;
    assert.equal(r.status(), 200, await r.text());
    await page.locator('#editor').waitFor({ state: 'hidden' });
    await page.getByText(note, { exact: true }).waitFor();
  };
  await page.goto(url + 'model-showroom.html?model=keeper&mode=白模');
  await page.waitForSelector('[data-model=keeper][aria-pressed=true]');
  await click('#workshop');
  await page.waitForSelector('#sequence button');
  const steps = () =>
    page.locator('#sequence button').evaluateAll((nodes) => nodes.map((n) => n.dataset.stage));
  const full = [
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
  assert.deepEqual(await steps(), full);
  assert.equal(await page.textContent('#progress'), '1 / 10 已留档');
  assert.equal(await page.getAttribute('[data-stage=gear]', 'data-status'), '旧版参考');
  await click('[data-stage=rig]');
  await page.waitForSelector('#joints:visible');
  assert.equal(await page.textContent('#bones'), '骨架 · 52');
  assert.equal(await page.getAttribute('[data-stage=rig]', 'data-status'), '待制作');
  assert.equal(await page.textContent('#archive'), '素模参考');
  assert.equal(await page.isVisible('#motion'), false);
  await page.waitForFunction(() => {
    const c = document.querySelector('#joints');
    return c
      .getContext('2d')
      .getImageData(0, 0, c.width, c.height)
      .data.some((v) => v > 0);
  });
  await click('#bones');
  assert.equal(await page.isVisible('#joints'), false);
  await click('#bones');
  await click('#create');
  assert.equal(await page.inputValue('#basis'), '');
  await page.selectOption('#basis', 'keeper-body-01');
  assert.match(await page.textContent('#basis-note'), /素模高 1.75 米/);
  await page.fill('[name=title]', '临时骨架对照');
  await page.check('#snapshot');
  await save('隔离项目的绑定测试');
  assert.match(await page.getAttribute('#based-on', 'href'), /revision=keeper-body-01/);
  await page.locator('#art').evaluate((img) => img.decode());
  assert.equal(
    await page.locator('#art').evaluate((img) => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const a = ctx.getImageData(0, 0, c.width, c.height).data;
      return a.some((v, i) => i % 4 === 0 && v === 127 && a[i + 1] === 255 && a[i + 2] === 224);
    }),
    true,
  );
  await click('[data-stage=binding]');
  await click('#create');
  assert.equal(await page.isVisible('#basis'), false); // Only retired gear is present.
  await page.fill('[name=title]', '临时穿戴测试');
  await page.setInputFiles('#files', 'docs/art/workshop/keeper-body-01/keeper-body.glb');
  await save('测试穿戴归档');
  await page.waitForSelector('#bones:visible');
  assert.equal(await page.isVisible('#motion'), false);
  await click('[data-stage=animation]');
  assert.equal(await page.textContent('#source-label'), '当前模型 · 泵站正式版');
  assert.deepEqual(await page.locator('#clip option').allTextContents(), [
    '持灯待机',
    '行走',
    '起步与收步',
    '原地转身',
    '坐下与起身',
    '举灯观察',
    '疲惫待机',
    '全身演练 · 平扫',
    '全身演练 · 低位上挑',
    '全身演练 · 高位斜落',
    '全身演练 · 左侧受击',
    '全身演练 · 右侧受击',
    '全身演练 · 倒地',
    '慢走',
    '跑步',
  ]);
  await page.selectOption('#clip', '1');
  await page.selectOption('#speed', '0.5');
  await page.waitForFunction(() => document.querySelector('#timeline').valueAsNumber > 0.3);
  await click('#play');
  const scrub = async (t) =>
    page.locator('#timeline').evaluate((slider, t) => {
      slider.valueAsNumber = t;
      slider.dispatchEvent(new Event('input'));
    }, t);
  await scrub(1);
  await click('#next');
  assert.ok(Math.abs(Number(await page.inputValue('#timeline')) - 31 / 30) < 0.0001);
  await click('#previous');
  assert.equal(Number(await page.inputValue('#timeline')), 1);
  await page.locator('#timeline').press('ArrowRight');
  assert.equal(await page.textContent('#heading'), '动作制作');
  await click('#repeat');
  await scrub(1.19);
  await click('#play');
  await page.waitForFunction(() => document.querySelector('#play').textContent === '播放');
  assert.ok(Math.abs(Number(await page.inputValue('#timeline')) - 1.2) < 0.0001);
  await click('#repeat');
  await click('#play');
  await page.waitForFunction(() => document.querySelector('#timeline').valueAsNumber < 1);
  await click('#blend');
  await page.selectOption('#clip', '4');
  assert.equal(await page.getAttribute('#timeline', 'max'), '5');
  // Export two deterministic tracks solely inside the temporary project.
  const fixture = await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js');
    const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
    const root = new T.Group();
    const box = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
    box.name = 'TestBox';
    root.add(box);
    const animations = ['横移', '上移'].map(
      (name, i) =>
        new T.AnimationClip(name, 1, [
          new T.VectorKeyframeTrack('TestBox.position', [0, 1], [0, 0, 0, i ? 0 : 0.5, i ? 0.5 : 0, 0]),
        ]),
    );
    const buffer = await new GLTFExporter().parseAsync(root, { binary: true, animations });
    return Array.from(new Uint8Array(buffer));
  });
  await click('#create');
  await page.fill('[name=title]', '临时动作');
  await page.setInputFiles('#files', {
    name: 'motion.glb',
    mimeType: 'model/gltf-binary',
    buffer: Buffer.from(fixture),
  });
  await save('多片段归档');
  await page.reload();
  await page.waitForSelector('#clip:visible');
  assert.deepEqual(await page.locator('#clip option').allTextContents(), ['横移', '上移']);
  await scrub(0.7);
  const rendered = () =>
    page
      .locator('#stage canvas')
      .first()
      .evaluate((c) => c.toDataURL());
  const horizontal = await rendered();
  await page.selectOption('#clip', '1');
  await scrub(0.7);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.ok(horizontal !== (await rendered()));
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url) => {
          window.copiedLink = url;
        },
      },
    });
  });
  await click('#copy');
  const copiedLink = await page.evaluate(() => window.copiedLink);
  await click('#open-craft');
  await click('#copy-brief');
  await page.waitForFunction(() => window.copiedLink.startsWith('# 模型开工提纲'));
  await click('#craft-close');
  await page.goto(copiedLink);
  await page.waitForSelector('#clip:visible');
  assert.equal(await page.inputValue('#clip'), '1');
  assert.equal(await page.inputValue('#timeline'), '0.7');
  assert.equal(await page.textContent('#play'), '播放');
  assert.equal(await page.isVisible('#bones'), false);
  assert.equal(await page.textContent('#progress'), '4 / 10 已留档');
  await click('[data-stage=gear]');
  await click('#assets button:nth-child(2)');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#art')?.naturalWidth > 0);
  assert.equal(await page.locator('#art').getAttribute('alt'), '背负装置');
  await click('#plus');
  assert.equal(await page.textContent('#fit-image'), '140%');
  await click('[data-stage=concept]');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.textContent('#heading'), '三视图');
  await click('#create');
  await page.fill('[name=title]', '第一稿');
  await page.setInputFiles('#files', [
    'docs/art/workshop/keeper-review/keeper.png',
    'public/crystal/remnants.glb',
  ]);
  await save('临时图与三维件');
  const first = await page.inputValue('#revision');
  await click('#assets button:nth-child(2)');
  await page.waitForSelector('#stage canvas:visible', { timeout: 12000 });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#stage canvas');
    const gl = canvas.getContext('webgl2');
    const a = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, a);
    return a.some((x, i) => i % 4 === 3 && x > 10);
  });
  await click('#review');
  assert.equal(await page.isVisible('#basis'), false);
  await page.selectOption('#decision', '需修改');
  await save('测试修改意见');
  assert.equal(await page.textContent('#verdict'), '需修改');
  await click('#live');
  await click('#create');
  await page.fill('[name=title]', '第二稿');
  await page.check('#snapshot');
  await save('截图测试');
  assert.equal(await page.textContent('#verdict'), '待评审');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#revision')?.options.length === 2);
  assert.equal(await page.textContent('#versions'), '2 版');
  await page.selectOption('#revision', first);
  assert.equal(await page.textContent('#verdict'), '需修改');
  const search = page.getByRole('combobox', { name: '搜索模型' });
  const options = page.locator('#model-results [role=option]');
  const type = page.getByRole('combobox', { name: '按类型筛选模型' });
  const subjects = () => page.locator('#subject option').evaluateAll((items) => items.map((o) => o.value));
  const all = await subjects();
  const references = [
    'keeper-legacy', 'keeper-lantern', 'outfit/baton', 'outfit/flail',
    'outfit/crowbar_plain', 'outfit/solidify', 'outfit/baseball_bat', 'outfit/head_felt',
  ];
  for (const id of references) assert(!all.includes(id), id);
  for (const id of ['keeper', 'hands/lantern', 'outfit/sickle', 'outfit/head_felt_d1', 'outfit/wax_parcel'])
    assert(all.includes(id), id);
  await type.selectOption('角色');
  assert.equal(await page.inputValue('#subject'), 'keeper');
  assert.equal(await page.inputValue('#revision'), first);
  await type.selectOption('');
  const savedURL = page.url();
  await click('#heading');
  await page.keyboard.press('/');
  assert(await search.evaluate((el) => el === document.activeElement));
  await search.fill('没有这样的模型');
  await search.press('Enter');
  assert.match(await page.innerText('#model-count'), /没有找到/);
  await search.fill('  KeEpEr ');
  assert.equal(await options.first().locator('code').textContent(), 'keeper');
  assert.equal(await options.filter({ hasText: 'keeper-legacy' }).count(), 0);
  await search.fill('双臂');
  await search.press('ArrowDown');
  assert.equal(await options.nth(1).getAttribute('aria-selected'), 'true');
  await search.press('ArrowUp');
  await search.press('ArrowLeft');
  await search.press('Escape');
  assert.equal(page.url(), savedURL);
  assert.equal(await search.inputValue(), '');
  assert(await page.locator('#model-popup').isHidden());
  await search.fill('守灯人');
  await search.press('Enter');
  assert.equal(await page.inputValue('#revision'), first);
  await search.fill('提灯 装备');
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  assert.equal(page.url(), savedURL);
  await options.filter({ hasText: 'hands/lantern' }).click();
  assert.equal(await page.inputValue('#subject'), 'hands/lantern');
  assert.equal(new URL(page.url()).searchParams.get('model'), 'hands/lantern');
  await type.selectOption('武器');
  await search.fill('手提灯');
  assert.equal(await options.count(), 0);
  await search.fill('棒球棍');
  const bats = [1, 2, 3, 4].map((rank) => 'outfit/baseball_bat_d' + rank);
  assert.deepEqual(await options.locator('code').allTextContents(), bats);
  await search.press('Enter');
  await type.selectOption('武器 · 棍');
  assert.equal(await page.inputValue('#subject'), bats[0]);
  assert(!(await subjects()).includes('outfit/trident_d1'));
  await page.selectOption('#subject', bats[3]);
  assert.equal(new URL(page.url()).searchParams.get('model'), bats[3]);
  assert.equal(new URL(page.url()).searchParams.get('type'), '武器 · 棍');
  await type.selectOption('');
  assert.deepEqual(await subjects(), all);
  await search.fill('潮钟泵堂');
  await search.press('Enter');
  assert.equal(await page.inputValue('#subject'), 'station');
  assert(await page.locator('#explore').isVisible());
  assert((await steps()).includes('architecture'));
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.selectOption('#subject', 'hands');
  assert.deepEqual(await steps(), full);
  assert.equal(await page.textContent('[data-stage=body] b'), '双臂素模');
  await page.selectOption('#subject', 'outfit/wax_parcel');
  assert.deepEqual(await steps(), ['concept', 'views', 'body', 'surface', 'review']);
  await page.selectOption('#subject', 'landmark/exit');
  assert.equal(await page.textContent('[data-stage=rig] b'), '关节与约束');
  await page.selectOption('#subject', 'Hound');
  assert.deepEqual(await steps(), ['concept', 'views', 'body', 'rig', 'animation', 'surface', 'review']);
  for (const id of ['Choir', 'fauna/Bearer/severe', 'fauna/Choir/low', 'Bearer']) {
    await page.selectOption('#subject', id);
    assert.deepEqual(await steps(), full);
  }
  assert.equal(await page.locator('#missing').isVisible(), true);
  await click('#open-craft');
  await click('#craft nav [value=brief]');
  assert(await page.isVisible('#craft-brief'));
  await click('#craft-close');
  assert.equal(await page.locator('#missing').isVisible(), true);
  await click('#back');
  await page.waitForSelector('[data-model=Bearer][aria-pressed=true]');
  assert.equal(await page.textContent('#modes button[aria-pressed=true]'), '白模');
  assert.equal((await page.request.post(url + 'showroom-workshop.json')).status(), 403);
  assert.equal((await readdir(dir)).length, count + 5);
  assert.deepEqual(errors, []);
  console.log(
    'Workshop OK: model search, subject workflows, skeleton capture, motion controls, multi-clip GLB, links, images, reviews, version history, model isolation, return mode, local write guard.',
  );
} finally {
  await browser?.close();
  await server?.close();
  await rm(root, { recursive: true, force: true });
}
