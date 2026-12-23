// Exercise the actual workshop, both the catalog and packaged images. Run after
// building, with DEV_URL pointing to Vite dev or preview.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { archiveFile } from '../creature-art/budget.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const root = process.env.DEV_URL ?? 'http://127.0.0.1:3177';
const rows = (await (await fetch(new URL('/showroom-workshop.json', root))).json()).filter((r) =>
  /^(grove|rift)-.*-02$/.test(r.id),
);
const ids = rows.filter((r) => r.stage === 'review').map((r) => r.model);
assert.equal(new Set(ids).size, 108);
assert.equal(ids.length, 108);
const stagesById = new Map(ids.map((id) => [id, new Set()]));
for (const row of rows) {
  if (row.stage === 'concept') {
    assert(
      row.files.every((f) => f.file.endsWith('.png')),
      'concept must be an independent painting',
    );
  } else if (row.alsoFor) {
    assert(['body', 'rig', 'clothes', 'gear'].includes(row.stage));
    assert(['Bearer', 'Choir'].includes(row.model));
    assert.deepEqual(
      row.alsoFor,
      ['low', 'severe'].map((g) => 'fauna/' + row.model + '/' + g),
    );
  }
  for (const id of [row.model, ...(row.alsoFor ?? [])]) {
    const list = stagesById.get(id);
    assert(list && !list.has(row.stage), id + ' / ' + row.stage);
    list.add(row.stage);
  }
}
assert.equal(rows.filter((r) => r.stage === 'concept').length, 9);
assert.equal(rows.length, 583);
const cast = { hands: [19, 19], Bearer: [70], Choir: [88] };
for (const model of Object.keys(cast)) {
  const own = rows.filter((r) => r.model === model);
  assert.equal(stagesById.get(model).size, 10);
  const views = own.find((r) => r.stage === 'views');
  assert.equal(views.files[0].file, 'design.png');
  assert.equal(views.files[1].file, 'views.webp');
  assert.equal(views.files[2].file, 'orthographic.png');
  for (const stage of ['body', 'rig', 'clothes', 'gear', 'binding']) {
    const row = own.find((r) => r.stage === stage);
    assert.equal(row.files.filter((f) => f.file.endsWith('.glb')).length, 1);
  }
}
for (const key of ['arms', 'bearer', 'choir', 'lantern']) {
  const dir = key === 'lantern' ? 'hands-gear' : (key === 'arms' ? 'hands' : key) + '-binding';
  const blend = await readFile('docs/art/workshop/rift-' + dir + '-02/' + key + '.blend');
  assert(blend.length > 1000000, key);
  assert(['424c454e', '28b52ffd', '1f8b0800'].includes(blend.toString('hex', 0, 4)), key);
}
const fauna = (await readFile('data/crystal-fauna.csv', 'utf8'))
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((row) => row.split(',')[0]);
for (const id of [
  ...fauna.flatMap((id) => ['fauna/' + id + '/low', id, 'fauna/' + id + '/severe']),
  'hands',
  'hands/bar',
  'hands/left',
  'hands/right',
  'hands/lantern',
  'forest/absence',
  'hands/reach',
  'hands/impact',
  'hands/empty',
  'hands/fingers',
  'landmark/fractured-fibres',
  'landmark/fibre-spent',
  'landmark/fibre-split',
  'landmark/fibre-flat',
  'landmark/fibre-split-spent',
  'landmark/fibre-flat-spent',
  'landmark/splinter',
  'landmark/flake',
  'landmark/exit',
  'grove',
  'fracture',
])
  assert(ids.includes(id), id);
assert.equal(ids.filter((id) => id.startsWith('terrain/')).length, 23);
assert.equal(ids.filter((id) => id.startsWith('forest/')).length, 9);
assert.equal(ids.filter((id) => id.startsWith('ford/')).length, 9);
assert.equal(ids.filter((id) => id.startsWith('canopy/')).length, 4);
assert.equal(ids.filter((id) => id.startsWith('absence/')).length, 4);
// The -02 archive contains the original Blender exports. The active
// game packages are the sculpted LOD versions, archived alongside them.
for (const key of ['bearer', 'choir', 'remnants']) {
  const path = 'crystal/' + key + '.glb';
  const result = await fetch(new URL('/' + archiveFile(path), root));
  assert(result.ok && Buffer.from(await result.arrayBuffer()).equals(await readFile('public/' + path)), path);
}
let inspected = 0;
for (const row of rows) {
  assert(row.files.length && row.note && row.title);
  for (const { file } of row.files) {
    const key = '/docs/art/workshop/' + row.id + '/' + file;
    const res = await fetch(new URL(key, root));
    assert(res.ok, key);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert((await readFile('.' + key)).equals(bytes), key);
    if (file.endsWith('.glb')) {
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const meta = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      if (row.stage === 'blockout') {
        assert(
          meta.nodes.some((n) => n.name === 'entry-height-31.375'),
          file,
        );
        const count = { 'low.glb': 11, 'medium.glb': 17, 'severe.glb': 24 };
        assert.equal(meta.meshes.length, count[file], file);
      } else if (file === 'remnants.glb' || file === 'lantern.glb') {
        if (file === 'lantern.glb') assert(bytes.equals(await readFile('public/crystal/' + file)));
        else for (const name of ['Hound', 'Loom']) assert(meta.nodes.some((n) => n.name === name));
      } else {
        const joints = cast[row.model];
        assert(joints, key);
        if (file === 'body.glb') assert(!meta.skins?.length);
        else
          assert.deepEqual(
            meta.skins.map((s) => s.joints.length),
            joints,
            key,
          );
        if (file === 'final.glb') {
          if (row.model === 'hands') assert(bytes.equals(await readFile('public/crystal/arms.glb')), key);
          assert.deepEqual(
            meta.animations.map((a) => a.name).sort(),
            row.model === 'hands' ? ['FlexL', 'FlexR'] : ['Idle', 'Recover', 'Strike', 'Walk', 'Windup'],
          );
          if (row.model !== 'hands')
            assert.deepEqual(
              ['Low', 'Medium', 'Severe'].map(
                (t) => meta.nodes.find((n) => n.name === 'Crystal' + t)?.extras.crystalCount,
              ),
              row.model === 'Bearer' ? [2, 4, 17] : [3, 10, 47],
            );
        }
      }
    } else {
      const meta = await sharp(bytes).metadata();
      assert(meta.width >= 640 && meta.height >= 400, key);
    }
    inspected++;
  }
}
assert.equal(inspected, 757);
console.log(ids.length, 'subjects', rows.length, 'stages', inspected, 'assets');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1552, height: 984 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text());
  });
  await page.goto(new URL('/model-showroom.html?study=workshop&model=grove&stage=concept', root).href);
  const snap = async (key) => {
    if (process.env.CAPTURE_DIR)
      await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + key + '.png' });
  };
  await page.locator('#art').waitFor();
  await page.locator('#art').evaluate((el) => el.decode());
  await snap('workshop');
  const stages = page.locator('#sequence button');
  assert.equal(await stages.count(), 10);
  for (const stage of await stages.all()) {
    await stage.click();
    await page.locator('#art').evaluate((el) => el.decode());
    const link = new URL(await page.locator('#explore').getAttribute('href'), root);
    assert.equal(link.searchParams.get('study'), 'grove');
    assert.equal(link.searchParams.get('stage'), await stage.getAttribute('data-stage'));
    if (['blockout', 'districts'].includes(link.searchParams.get('stage'))) {
      const items = page.locator('#assets button');
      const count = await items.count();
      const files = link.searchParams.get('stage') === 'blockout' ? 3 : 1;
      for (let i = count - files; i < count; i++) {
        await items.nth(i).click();
        await page.waitForSelector('#stage canvas:not(#joints):visible');
        await page.waitForSelector('#reset:enabled');
        assert.equal(await page.textContent('#notice'), '');
      }
    }
  }
  await snap('review');
  await page.locator('#live').click();
  await page.waitForSelector('#stage canvas:not(#joints):visible');
  await page.waitForFunction(() => {
    const c = document.querySelector('#stage canvas:not(#joints)');
    const gl = c.getContext('webgl2');
    const pixels = new Uint8Array(4 * c.width * c.height);
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let covered = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 120) covered++;
    return covered > c.width * c.height * 0.025;
  });
  await snap('model');
  const complete = await page.evaluate(
    (expected) => {
      const select = document.querySelector('#subject');
      const missed = [];
      for (const [id, stages] of expected) {
        select.value = id;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        const steps = [...document.querySelectorAll('#sequence button')];
        if (
          select.value !== id ||
          steps.length !== stages.length ||
          steps.some(
            (step) =>
              !stages.includes(step.dataset.stage) ||
              !['待评审', '共用设定', '共用画稿', '共用模型', '通过', '需修改', '暂过'].includes(step.dataset.status),
          )
        )
          missed.push(id);
      }
      return missed;
    },
    [...stagesById].map(([id, list]) => [id, [...list]]),
  );
  assert.deepEqual(complete, []);
  // Read the actual precursor exports, then the animated production file.
  // Clicking the live model alone could otherwise mask a broken archive.
  for (const id of [...Object.keys(cast), 'fauna/Bearer/low', 'fauna/Choir/severe']) {
    await page.selectOption('#subject', id);
    assert.equal(await stages.count(), 10);
    const variant = id.startsWith('fauna/');
    if (!variant) {
      await page.locator('[data-stage="views"]').click();
      await page.locator('#art').evaluate((el) => el.decode());
      assert((await page.locator('#art').getAttribute('src')).endsWith('/design.png'));
      await snap(id + '-design');
    }
    for (const stage of variant ? ['rig'] : ['body', 'rig', 'clothes', 'gear', 'binding']) {
      await page.locator('[data-stage="' + stage + '"]').click();
      if (variant) assert.equal(await page.textContent('#archive'), '共用模型');
      const item = page.locator('#assets button').filter({ hasText: /^3D/ });
      assert.equal(await item.count(), 1);
      await item.click();
      await page.waitForSelector('#stage canvas:not(#joints):visible');
      await page.waitForSelector('#reset:enabled');
      assert.equal(await page.textContent('#notice'), '');
      assert((await page.locator('#file3d').getAttribute('href')).endsWith('.glb'));
      if (stage === 'binding') await page.locator('#timeline').waitFor();
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      if (!variant) await snap(id + '-' + stage);
    }
    await page.locator('[data-stage="animation"]').click();
    await page.locator('#live').click();
    await page.locator('#timeline').waitFor();
    await snap(id.replaceAll('/', '-') + '-live');
  }
  await page.selectOption('#subject', 'Loom');
  await page.locator('[data-stage="animation"]').click();
  await page.locator('#archive').click();
  await page.locator('#art').evaluate((el) => el.decode());
  await snap('loom');
  await page.locator('#live').click();
  await page.locator('#timeline').waitFor();
  await page.locator('#play').click();
  await page.locator('#play').click();
  assert.equal(await page.textContent('#play'), '暂停');
  await page.fill('#model-search', '裂隙 晶树');
  await page.keyboard.press('Enter');
  assert.equal(await page.inputValue('#subject'), 'forest/crystal');
  await page.locator('[data-stage="concept"]').click();
  await page.locator('#art').evaluate((el) => el.decode());
  assert.equal(await page.textContent('#archive'), '共用设定');
  assert(await page.locator('#review').isHidden());
  for (const [key, at] of [
    ['hands/reach', 0.65],
    ['fauna/Choir/severe', 3.99],
  ]) {
    const url = new URL('/model-showroom.html?study=workshop&stage=rig&view=live&bones=1', root);
    url.searchParams.set('model', key);
    url.searchParams.set('at', at);
    await page.goto(url.href);
    await page.locator('#timeline').waitFor();
    assert.equal(await page.inputValue('#subject'), key);
    const t = async () => Number(await page.inputValue('#timeline'));
    assert(Math.abs((await t()) - at) < 1e-6);
    await page.waitForFunction(() => {
      const c = document.querySelector('#joints');
      return (
        !c.hidden &&
        c.width &&
        c
          .getContext('2d')
          .getImageData(0, 0, c.width, c.height)
          .data.some((p, i) => i % 4 === 3 && p)
      );
    });
    await snap(key.startsWith('hands') ? 'reach' : 'choir');
    await page.locator('#previous').click();
    assert((await t()) < at);
    await page.locator('#next').click();
    assert((await t()) >= at - 1e-6);
    await page.locator('#bones').click();
    assert(await page.locator('#joints').isHidden());
  }
  await page.goto(
    new URL('/model-showroom.html?study=workshop&model=landmark%2Fpile&stage=concept', root).href,
  );
  await page.locator('#art').waitFor();
  await page.locator('#art').evaluate((el) => el.decode());
  assert.equal(await page.inputValue('#subject'), 'landmark/fractured-fibres');
  assert((await page.locator('#art').getAttribute('src')).endsWith('fractured-fibres-concept-02/fibres.png'));
  await snap('fibres');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  assert.deepEqual(errors, []);
  console.log('PASS: stage coverage, workshop media, 19 GLBs, links, pose scrubbing, alias and search');
} finally {
  await browser.close();
}
