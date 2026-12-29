// OUTFIT_PROOFS=/path/to/studies node tools/outfit/dye/evidence.mjs iron_hammer_d1,cane_d4
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { archive, digest, editions, readDrawings } from '../archive.mjs';

import { bladeViews } from './blade-finish.mjs';
import { poleViews } from './pole-finish.mjs';
import { handleViews } from './handle-finish.mjs';
import { briefs } from './briefs.mjs';
const views = { ...bladeViews, ...poleViews, ...handleViews };

const root = process.env.OUTFIT_PROOFS || join(tmpdir(), 'coh-outfit-proof');
const selection = (process.argv[2] ?? '').split(',').map((id) => {
  const item = editions.find((e) => e.kind === 'weapon' && e.id === id);
  assert(item, '请指定受染武器编号，多个编号用逗号分隔');
  return item;
});
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const stage = await build({
  entryPoints: ['tools/outfit/dye/evidence-stage.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
});
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN,
  channel: process.env.CHROME_BIN ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
try {
  for (const { id, patternId, grade, name } of selection) {
    const dir = join(root, id);
    const { sourceArt, meshes, brief } = JSON.parse(readFileSync(join(dir, 'study.json'), 'utf8'));
    assert.deepEqual(readDrawings(id, sourceArt.concept.dir, sourceArt.views.dir), sourceArt, id + ' 设计稿已变更');
    const evidence = { sourceArt };
    const files = new Map();
    for (const key of ['concept', 'views']) {
      const { dir, files: names, hashes } = sourceArt[key];
      assert.equal(names.length, 1, id + ' 请指定单张' + (key === 'concept' ? '造型原画' : '三视设计稿'));
      const bytes = readFileSync(join('docs/art/workshop', dir, names[0]));
      assert.equal(digest(bytes), hashes[0]);
      files.set('/' + key, bytes);
    }
    for (const key of ['body', 'surface']) {
      const bytes = readFileSync(join(dir, key + '.glb'));
      evidence[key] = digest(bytes);
      assert.equal(evidence[key], meshes[key], id + ' 未登记的模型变更 ' + key);
      files.set('/' + key, bytes);
    }
    const grades = editions.filter((e) => e.patternId === patternId).sort((a, b) => a.grade - b.grade);
    for (const item of grades) files.set('/d' + item.grade, readFileSync('public/outfit/' + item.id + '.glb'));
    evidence.baseline = digest(files.get('/d' + grade));
    files.set('/baseline', files.get('/d' + grade));
    if (brief.series) {
      for (const other of grades) {
        const folder = briefs[other.id].series ? join(root, other.id) : archive(other.id, 'surface', '10');
        const candidate = join(folder, 'surface.glb');
        // For an individual repaint the remaining grades stay at their live versions.
        if (existsSync(candidate)) files.set('/d' + other.grade, readFileSync(candidate));
      }
      evidence.series = grades.map((e) => digest(files.get('/d' + e.grade)));
    }
    const finishFrom = brief?.finishFrom;
    if (finishFrom) {
      const ref = readFileSync(join(archive(id, 'surface', finishFrom), 'surface.glb'));
      if (brief.series) files.set('/baseline', ref);
      files.set('/previous', ref);
      evidence.reference = digest(ref);
    }

    // One page per workpiece. Serve only the exact snapshots hashed above.
    const page = await browser.newPage();
    try {
      await page.route('**/*', (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/')
          return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' });
        if (path === '/stage.js')
          return route.fulfill({ contentType: 'text/javascript', body: stage.outputFiles[0].text });
        if (files.has(path)) return route.fulfill({ body: files.get(path) });
        return route.abort();
      });
      await page.goto('http://workshop.invalid/');
      const photos = await page.evaluate(
        async (options) => {
          const { photograph } = await import('/stage.js');
          return photograph(options);
        },
        {
          patternId,
          name,
          grade,
          labels: grades.map((e) => e.gradeName),
          finishFrom,
          seriesStudy: brief.series,
          lens: views[patternId],
        },
      );
      for (const key of ['form', 'detail', 'grades', ...(finishFrom ? ['finish'] : [])]) {
        assert(photos[key].startsWith('data:image/webp;base64,'), id + ' 摄影失败 ' + key);
        const bytes = Buffer.from(photos[key].split(',')[1], 'base64');
        writeFileSync(join(dir, key + '.webp'), bytes);
        evidence[key] = digest(bytes);
      }
      writeFileSync(join(dir, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log(id, '已拍摄三视、细节及四档对照');
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
