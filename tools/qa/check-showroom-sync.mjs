import { createServer } from 'vite';
import { mkdtemp, writeFile, unlink, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const publicDir = await mkdtemp(path.join(tmpdir(), 'coh-showroom-'));
const server = await createServer({
  publicDir,
  server: { open: false, host: '127.0.0.1', port: 3219, fs: { allow: [process.cwd(), publicDir] } },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  // The catalog needs the full set of independent character and prop rigs.
  await cp('public/crystal', path.join(publicDir, 'crystal'), { recursive: true });
  await server.listen();
  const page = await browser.newPage();
  const file = path.join(publicDir, 'crystal', '新模型.obj');
  const triangle = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  const card = page.locator('[data-model="crystal/新模型.obj"]');
  const current = page.locator('#stats dd').first();
  await page.goto(server.resolvedUrls.local[0] + 'model-showroom.html');
  await page.waitForSelector('[data-model=keeper]');
  for (const id of ['hands', 'Bearer', 'Choir']) await page.waitForSelector('[data-model="' + id + '"]');
  const count = await page.locator('[data-model]').count();
  await writeFile(file, triangle);
  await card.click();
  assert.equal(await current.textContent(), '1');
  await writeFile(file, triangle + 'v 1 1 0\nf 2 4 3\n');
  await page.waitForFunction(() => document.querySelector('#stats dd')?.textContent === '2');
  assert.equal(await page.locator('#title').textContent(), '新模型.obj');
  await unlink(file);
  await page.waitForFunction(() => document.querySelector('#title')?.textContent === '守灯人');
  assert.equal(await card.count(), 0);
  assert.equal(await page.locator('[data-model]').count(), count);
  console.log('PASS', count, '→', count + 1, '→ mesh replaced →', count);
} finally {
  await browser.close();
  await server.close();
  await rm(publicDir, { force: true, recursive: true });
}
