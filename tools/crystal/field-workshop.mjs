// Read the installed workshop over HTTP. No player profile, upload or review is created.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { archiveFile } from '../creature-art/budget.mjs';
export async function checkWorkshop({ study, folder, world, seed, count, steps, humans, site }) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const root = process.env.DEV_URL ?? 'http://127.0.0.1:3177';
  const get = async (path) => {
    const res = await fetch(new URL(path, root));
    assert(res.ok, path + ' ' + res.status);
    return res;
  };
  const records = (await (await get('/showroom-workshop.json')).json()).filter(
    (r) => r.id.startsWith(study + '-') && r.id.endsWith('-01'),
  );
  const subjects = new Map();
  const media = new Set();
  const casts = {
    [study + '/Bearer']: humans[0],
    [study + '/Choir']: humans[1],
    [study + '/Hound']: 'beasts',
  };
  for (const row of records) {
    assert(row.files.length && row.title && row.note, row.id);
    for (const id of [row.model, ...(row.alsoFor ?? [])]) {
      assert(id === study || id.startsWith(study + '/'), id);
      if (!subjects.has(id)) subjects.set(id, new Set());
      const steps = subjects.get(id);
      assert(!steps.has(row.stage), id + ' ' + row.stage);
      steps.add(row.stage);
    }
    for (const { file } of row.files) {
      const url = '/docs/art/workshop/' + row.id + '/' + file;
      const bytes = Buffer.from(await (await get(url)).arrayBuffer());
      assert(bytes.equals(await readFile('.' + url)), url);
      media.add(url);
      if (row.stage === 'concept') assert(file.endsWith('.png'), url);
      if (!file.endsWith('.glb')) {
        const { width, height } = await sharp(bytes).metadata();
        assert(width >= 640 && height >= 400, url);
        continue;
      }
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const meta = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      assert(meta.meshes?.length, url);
      if (row.stage === 'blockout') {
        assert(
          meta.nodes.some((n) => n.name === world + '-' + file.slice(0, -4) + '-' + seed),
          file,
        );
        assert(
          meta.nodes.some((n) => n.name === 'entry-height-31.375'),
          file,
        );
      }
      if (file === 'final.glb') {
        // The archived Blender export is the input to the LOD pass.
        const path = folder + '/' + casts[row.model] + '.glb';
        const game = await get('/' + archiveFile(path));
        assert(Buffer.from(await game.arrayBuffer()).equals(await readFile('public/' + path)), path);
      }
    }
  }
  assert.equal(subjects.size, count);
  assert.equal(
    [...subjects.values()].reduce((sum, s) => sum + s.size, 0),
    steps,
  );
  for (const role of Object.values(casts)) {
    const blend = await readFile(
      'docs/art/workshop/' + study + '-' + role + '-binding-01/' + role + '.blend',
    );
    assert(['424c454e', '28b52ffd', '1f8b0800'].includes(blend.toString('hex', 0, 4)), role);
  }
  console.log(study, subjects.size, 'subjects', records.length, 'records', media.size, 'media');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1552, height: 984 } });
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    const visible = async () =>
      page.waitForFunction(
        () => {
          const canvas = document.querySelector('#stage canvas:not(#joints)');
          if (!canvas?.width || !canvas.height) return false;
          const gl = canvas.getContext('webgl2');
          const rgba = new Uint8Array(canvas.width * canvas.height * 4);
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
          let count = 0;
          for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 120) count++;
          return count > canvas.width * canvas.height * 0.01;
        },
        undefined,
        { timeout: 6000 },
      );
    const snapshot = async (key) => {
      if (process.env.CAPTURE_DIR)
        await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + key + '.png' });
    };
    await page.goto(
      new URL('/model-showroom.html?study=workshop&model=' + study + '&stage=review', root).href,
    );
    const picture = async () => {
      await page.locator('#art').waitFor();
      await page.locator('#art').evaluate((el) => el.decode());
    };
    await picture();
    assert.equal(await page.inputValue('#subject'), study);
    await snapshot('review');
    for (const step of await page.locator('#sequence button').all()) {
      await step.click();
      await picture();
      const q = new URL(await page.locator('#explore').getAttribute('href'), root).searchParams;
      assert.equal(q.get('study'), study);
      assert.equal(q.get('stage'), await step.getAttribute('data-stage'));
    }
    const missing = await page.evaluate(
      (expected) => {
        const select = document.querySelector('#subject');
        const faults = [];
        for (const [id, list] of expected) {
          select.value = id;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          const steps = [...document.querySelectorAll('#sequence button')];
          const progress = document.querySelector('#progress').textContent;
          if (
            select.value !== id ||
            steps.length !== list.length ||
            !progress.startsWith(list.length + ' / ' + list.length + ' ') ||
            steps.some(
              (step) =>
                !list.includes(step.dataset.stage) ||
                !['待评审', '共用设定', '共用画稿', '共用模型', '通过', '需修改', '暂过'].includes(step.dataset.status),
            )
          )
            faults.push([id, progress]);
        }
        return faults;
      },
      [...subjects].map(([id, set]) => [id, [...set]]),
    );
    assert.deepEqual(missing, []);
    for (const [id, stage, item] of [
      [study, 'blockout', 6],
      [study + '/Bearer/severe', 'binding', 0],
      [study + '/Choir/low', 'binding', 0],
      [study + '/Hound', 'rig', 0],
      [study + '/Loom/severe', 'rig', 0],
    ]) {
      await page.selectOption('#subject', id);
      await page.locator('[data-stage="' + stage + '"]').click();
      await page.locator('#assets button').nth(item).click();
      await page.waitForSelector('#stage canvas:not(#joints):visible');
      await page.waitForSelector('#reset:enabled');
      assert.equal(await page.textContent('#notice'), '');
      assert((await page.locator('#file3d').getAttribute('href')).endsWith('.glb'));
      await visible();
      await snapshot(id.replaceAll('/', '-'));
    }
    for (const id of [study + '/' + site, study + '/Bearer/severe', study + '/Hound']) {
      await page.selectOption('#subject', id);
      await page.locator('[data-stage="animation"]').click();
      await page.locator('#timeline').waitFor();
      await visible();
      await snapshot('motion-' + id.replaceAll('/', '-'));
    }
    assert.deepEqual(errors, []);
    console.log('PASS workshop: all stages, media, study links, archived models and live motion.');
  } finally {
    await browser.close();
  }
}
