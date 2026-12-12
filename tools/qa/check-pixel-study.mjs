import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 842 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
const root = process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177/';
const output = process.env.PIXEL_SHOTS;
if (output) await mkdir(output, { recursive: true });
const shot = async (name) => {
  if (output) await page.locator('#frame canvas').screenshot({ path: output + '/' + name + '.png' });
};
async function sample() {
  return page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const c = document.querySelector('#frame canvas'),
      gl = c.getContext('webgl2');
    const buf = new Uint8Array(c.width * c.height * 4);
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const colors = new Set();
    let hash = 1;
    for (let k = 0; k < buf.length; k += 4) {
      const rgb = buf[k] * 65536 + buf[k + 1] * 256 + buf[k + 2];
      colors.add(rgb);
      hash = (Math.imul(31, hash) + rgb) | 0;
    }
    // Test the palette on the torso, away from the lamp and the eye.
    // The full frame now deliberately contains full-colour gradients.
    function region(x, y, w, h) {
      const palette = new Set();
      let jumps = 0;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const k = ((c.height - 1 - y - j) * c.width + x + i) * 4;
          palette.add(buf[k] * 65536 + buf[k + 1] * 256 + buf[k + 2]);
          const above = k + c.width * 4;
          if (
            j &&
            Math.max(
              Math.abs(buf[k] - buf[above]),
              Math.abs(buf[k + 1] - buf[above + 1]),
              Math.abs(buf[k + 2] - buf[above + 2]),
            ) > 7
          )
            jumps++;
        }
      return { colors: palette.size, jumps: jumps / (w * (h - 1)) };
    }
    const torso = region(608, 245, 78, 120);
    // The strip above the creature contains sky and a few motes.
    const sky = region(555, 6, 150, 39);
    // Average small screen regions so pixel boundaries and the dither matrix
    // do not dominate measurements of exposure and colour drift.
    const blocks = [];
    for (let y = 0; y + 12 <= c.height; y += 12)
      for (let x = 0; x + 12 <= c.width; x += 12) {
        const rgb = [0, 0, 0];
        for (let j = 0; j < 12; j++)
          for (let i = 0; i < 12; i++) {
            const offset = ((y + j) * c.width + x + i) * 4;
            for (let k = 0; k < 3; k++) rgb[k] += buf[offset + k];
          }
        blocks.push(rgb.map((v) => v / 144));
      }
    return { count: colors.size, hash, blocks, torso, sky };
  });
}
function checkSky(sky) {
  // A coarse palette flattens the sky into bands. Strong noise can hide those
  // contours but introduces equally abrupt transitions between adjacent rows.
  assert(sky.colors > 120 && sky.jumps < 0.02, 'Grove sky gradient broke up into steps or noise');
}
function drift(reference, actual) {
  const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let rgb = 0,
    bias = 0,
    shadows = 0,
    bright = 0,
    nLow = 0,
    nHigh = 0;
  reference.forEach((block, i) => {
    const diff = actual[i].map((v, j) => v - block[j]);
    rgb += diff.reduce((sum, value) => sum + Math.abs(value), 0) / 3;
    const y = luma(block),
      delta = luma(diff);
    bias += delta;
    if (y < 70) {
      nLow++;
      shadows += delta;
    }
    if (y > 165) {
      nHigh++;
      bright += delta;
    }
  });
  assert(nLow > 0 && nHigh > 0);
  return {
    rgb: rgb / reference.length,
    bias: bias / reference.length,
    shadows: shadows / nLow,
    bright: bright / nHigh,
  };
}
try {
  await page.goto(new URL('model-showroom.html?study=pixel', root).href);
  await page.waitForSelector('#shots button[aria-pressed=true]');
  await page.locator('#pause').click();
  assert.equal(await page.locator('#sizes [aria-pressed=true]').textContent(), '720p');
  assert.equal(await page.locator('#size').textContent(), '1280 × 720');
  assert.deepEqual(await page.locator('#frame canvas').evaluate((c) => [c.width, c.height]), [1280, 720]);
  const hashes = new Set();
  let keeperHash;
  for (const [i, name] of ['keeper', 'bearer'].entries()) {
    await page.locator('#shots button').nth(i).click();
    await page.locator('#modesStudy button').first().click();
    const original = await sample();
    await page.locator('#modesStudy button').last().click();
    for (const index of [0, 1, 2, 3]) {
      await page.locator('#sizes button').nth(index).click();
      assert.equal(new URL(page.url()).searchParams.get('lines'), ['720', '480', '360', '240'][index]);
      const { count, hash, blocks, torso, sky } = await sample();
      const stats = drift(original.blocks, blocks);
      console.log(name, index, count, stats);
      if (name === 'keeper' && index === 0) keeperHash = hash;
      if (name === 'bearer') {
        // The accent should survive in the crystal without tinting most of the backdrop.
        const mint = blocks.filter(([r, g, b]) => g - r > 22 && g >= b - 6).length / blocks.length;
        console.log('Green / teal fraction', mint);
        assert(mint > 0.005 && mint < 0.18);
      }
      if (name === 'bearer') checkSky(sky);
      assert(torso.colors > 22 && torso.colors < original.torso.colors / 10);
      assert(
        stats.rgb < 6 &&
          Math.abs(stats.bias) < 4 &&
          Math.abs(stats.shadows) < 5 &&
          Math.abs(stats.bright) < 7,
      );
      hashes.add(hash);
      if (index === 0) await shot(name);
    }
    await page.locator('#sizes button').first().click();
    const baseline = await sample();
    const exposure = page.locator('#compensation');
    await exposure.focus();
    await page.keyboard.press('PageDown');
    const darker = await sample();
    assert(drift(baseline.blocks, darker.blocks).bias < -2);
    await page.locator('#zero').click();
    assert.equal((await sample()).hash, baseline.hash);
    await page.locator('#dither').click();
    const plain = await sample();
    hashes.add(plain.hash);
    if (name === 'bearer') checkSky(plain.sky);
    await page.locator('#dither').click();
    await page.locator('#modesStudy button').first().click();
    assert((await sample()).count > 500);
    await page.keyboard.press('Space');
    assert(await page.locator('#handle').isVisible());
    await shot(name + '-compare');
    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(410, 400, { steps: 4 });
    await page.mouse.up();
    assert((await page.locator('#handle').boundingBox()).x < 430);
    await page.mouse.move(410, 400);
    await page.mouse.down();
    await page.mouse.move(640, 400, { steps: 3 });
    await page.mouse.up();
    await page.keyboard.press('Space');
  }
  assert.equal(hashes.size, 10);
  await page.locator('#frame canvas').hover();
  await page.mouse.wheel(0, -320);
  await page.waitForTimeout(600);
  await shot('detail');
  await page.keyboard.press('f');
  await page.locator('#shots button').first().click();
  assert.equal((await sample()).hash, keeperHash, 'Grove lighting leaked into the pump station');
  await page.locator('header a').click();
  await page.waitForSelector('[data-model=keeper]');
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  await browser.close();
}
