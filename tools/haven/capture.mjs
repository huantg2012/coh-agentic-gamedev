// TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/haven/capture.mjs <output directory>
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { blockout } from '../../src/dev/showroom/tide-blockout.ts';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const folder = process.argv[2];
assert(folder, 'Provide a new working folder. Workshop revisions are immutable.');
await mkdir(folder, { recursive: true });
const save = (name, bytes) => writeFile(path.join(folder, name), bytes, { flag: 'wx' });
// The exporter reads its generated binary blob using the browser FileReader API.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((data) => {
      this.result = data;
      this.onloadend();
    });
  }
};
const glb = await new GLTFExporter().parseAsync(blockout(), { binary: true });
assert(glb instanceof ArrayBuffer && glb.byteLength > 10000);
await save('blockout.glb', new Uint8Array(glb));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage({ viewport: { width: 1440, height: 1058 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
const url = new URL('model-showroom.html', process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/');
const canvas = page.locator('canvas[data-keeper=v3]');
async function shoot(time, list) {
  await page.goto(url + '?study=tide&time=' + time);
  await canvas.waitFor({ timeout: 25000 });
  for (const name of list) {
    const [view, layer = 'full'] = name.split('-');
    await page.selectOption('[aria-label=分层]', layer);
    await page.selectOption('[aria-label=机位]', view);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    const image = await canvas.evaluate((c) => c.toDataURL());
    assert(image.length > 80000, name);
    await save(name + '.png', Buffer.from(image.split(',')[1], 'base64'));
    console.log(name, image.length);
  }
}
try {
  await shoot(1.2, [
    'hall',
    'plan',
    'walk',
    'plan-mass',
    'east-mass',
    'walk-mass',
    'hall-shell',
    'plan-shell',
    'east-shell',
    'east',
    'west',
    'garden',
    'sea-air',
    'quay',
    'court',
    'hearth',
    'tower',
    'rift',
    'bronze',
    'gate',
    'quay-air',
  ]);
  await shoot(5.2, ['gate-full', 'hearth-full', 'east-full', 'sea-air-late']);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
