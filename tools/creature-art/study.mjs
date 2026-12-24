// Measure one creature or one colony patch after grade filtering and batching.
import { checkFaces } from './budget.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const [out, ...subset] = process.argv.slice(2);
assert(out, '请指定工作目录');
await mkdir(out, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  if (process.env.MODEL_ROOT) {
    const { existsSync } = await import('node:fs');
    await page.route('**/*.glb*', (r) => {
      const f = join(process.env.MODEL_ROOT, new URL(r.request().url()).pathname);
      return existsSync(f) ? r.fulfill({ path: f }) : r.continue();
    });
  }
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('console', (e) => {
    if (e.type() === 'error') {
      errors.push(e.text());
      console.error(e.text().slice(0, 400));
    }
  });
  await page.route('**/studio-measure', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="icon" href="data:,"><section style="width:1080px;height:850px"></section>',
    }),
  );
  await page.goto(new URL('/studio-measure', process.env.DEV_URL ?? 'http://127.0.0.1:3177').href);
  const ids = await page.evaluate(async (subset) => {
    const { collect } = await import('/src/dev/showroom/catalog.ts');
    const { Studio } = await import('/src/dev/showroom/studio.ts');
    const { entries, errors } = await collect();
    if (errors.length) throw Error(errors.join('\n'));
    const s = new Studio(document.querySelector('section'));
    s.showGrid = false;
    s.running = false;
    s.renderer.setClearColor(0x32383c, 1);
    s.exposure = 1.06;
    window.stage = s;
    window.entries = entries.filter((e) => e.group === '怪物' && (!subset.length || subset.includes(e.id)));
    return window.entries.map((e) => e.id);
  }, subset);
  assert(ids.length && subset.every((key) => ids.includes(key)), '模型编号无效');
  const measurements = {};
  for (const id of ids) {
    const { url, farUrl, distantUrl, ...meta } = await page.evaluate((id) => {
      const s = window.stage,
        e = window.entries.find((v) => v.id === id);
      s.select(e);
      const angle = id === 'titan/stag' ? 0.9 : e.yaw;
      s.reset(angle, e.pitch);
      s.orbit.enableDamping = false;
      s.camera.position.lerp(s.orbit.target, 0.102);
      s.draw(0);
      const { triangles, calls } = s.renderer.info.render;
      const byMaterial = {};
      for (const o of s.stats.parts) {
        const x = o.geometry;
        const n = ((x.index?.count ?? x.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
        const key = o.material.name || o.name || o.material.type;
        byMaterial[key] = (byMaterial[key] ?? 0) + n;
      }
      const src = s.renderer.domElement;
      const picture = document.createElement('canvas');
      picture.width = src.width;
      picture.height = src.height;
      const pen = picture.getContext('2d');
      const capture = (quality) => {
        pen.clearRect(0, 0, src.width, src.height);
        pen.drawImage(src, 0, 0);
        return picture.toDataURL('image/webp', quality).split(',')[1];
      };
      const url = capture(0.93);
      const faces = s.stats.faces;
      if (s.maxLevel !== 2) throw Error('缺少 LOD 2 ' + id);
      const sample = (level) => {
        s.setLevel(level);
        s.draw(0);
        return [s.stats.faces, s.renderer.info.render.triangles, capture(0.88)];
      };
      const [farFaces, farTriangles, farUrl] = sample(1);
      const [distantFaces, distantTriangles, distantUrl] = sample(2);
      s.setLevel(0);
      return {
        url,
        farUrl,
        triangles,
        calls,
        faces,
        farFaces,
        distantFaces,
        distantTriangles,
        distantUrl,
        farTriangles,
        name: e.name,
        context: e.context,
        byMaterial,
      };
    }, id);
    measurements[id] = meta;
    checkFaces(id, meta.faces, meta.farFaces, meta.distantFaces);
    await writeFile(join(out, id.replaceAll('/', '-') + '-far.webp'), Buffer.from(farUrl, 'base64'));
    await writeFile(join(out, id.replaceAll('/', '-') + '-distant.webp'), Buffer.from(distantUrl, 'base64'));
    await writeFile(join(out, id.replaceAll('/', '-') + '.webp'), Buffer.from(url, 'base64'));
  }
  assert.deepEqual(errors, []);
  await writeFile(join(out, 'stats.json'), JSON.stringify(measurements, null, 2) + '\n');
  console.log(Object.keys(measurements).length, 'entries', out);
} finally {
  await browser.close();
}
