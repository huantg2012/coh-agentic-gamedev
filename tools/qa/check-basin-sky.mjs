// Aim the live camera down the old scattering axis. With a blank sky, the
// basin resolve must leave clear pixels untouched above the fog bank.
// Read the actual intermediate buffer before grain, tonemapping and the HUD.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { launchRiftBrowser, withRift } from '../crystal/browser.mjs';
import { freeze } from '../field-routes/reload.mjs';

process.env.PLAYWRIGHT_MODULE ??= 'playwright-core';
if (process.platform === 'darwin')
  process.env.CHROME_PATH ??= '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = process.env.CAPTURE_DIR;
if (dir) await mkdir(dir, {recursive:true});
const server = await createServer({ logLevel: 'error',
  server: { host: '127.0.0.1', port: 5326, open: false, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  process.env.DEV_URL = server.resolvedUrls.local[0].replace(/\/$/, '');
  browser = await launchRiftBrowser();
  await withRift('low', async page => {
    await page.waitForFunction(() => window.__fieldReady);
    // Let the CSS departure fade finish. The simulation is already paused.
    await page.waitForTimeout(900);
    const samples = [];
    for (const phase of [0, 5, 37]) {
      samples.push(await page.evaluate(phase => {
        const v = window.__game.scene.getScene('RiftScene').devRuntime;
        const { haze, renderer, scene, camera } = v;
        const target = camera.position.clone();
        target.x += .72;
        target.y += 1;
        target.z += .15;
        camera.lookAt(target);
        const blank = new scene.constructor();
        blank.background = scene.fog.color.clone().setRGB(0, 0, 0);
        const draw = s => haze.render(renderer, s, camera, phase, 240, 0, 0);
        draw(blank);
        const side = 64, buffer = haze.film.target;
        const bytes = buffer.texture.type === 1009;
        const pixels = new (bytes ? Uint8Array : Uint16Array)(side * side * 4);
        renderer.readRenderTargetPixels(buffer,
          (buffer.width - side) >> 1, (buffer.height - side) >> 1, side, side, pixels);
        let lit = 0;
        for (let k = 0; k < pixels.length; k += 4) {
          if (!pixels[k+3]) throw Error('Did not read the resolve pass');
          if (pixels[k] || pixels[k+1] || pixels[k+2]) lit++;
        }
        draw(scene);
        return {phase, lit};
      }, phase));
      if (dir) await page.screenshot({ path: dir + '/sky-' + phase + '.png' });
    }
    console.log('Basin sky, extra lit pixels / 4096', samples);
    for (const {lit} of samples) assert.equal(lit, 0, 'light over an empty sky');
  }, { browser, world:'ruptured-film', seed:2, walkToGate:true, duringDeparture:freeze });
} finally {
  await browser?.close();
  await server.close();
}
