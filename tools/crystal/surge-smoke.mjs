// Normal menu and live scene, followed by a repeatable locked-camera take.
// Set CAPTURE_DIR to an existing directory for 6 seconds of 24 fps JPEG frames.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { withRift } from './browser.mjs';

await withRift('low', async (page) => {
  const live = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('RiftScene'),
        r = s.devRuntime;
      return {
        time: r.time,
        position: s.devPresentation.player.position,
        weights: r.scene.getObjectByName('crystal-absence').morphTargetInfluences,
      };
    });
  const first = await live();
  await page.waitForFunction(
    (t) => window.__game.scene.getScene('RiftScene').devRuntime.time > t + 640,
    first.time,
  );
  const next = await live();
  assert.deepEqual(first.position, next.position);
  assert.notDeepEqual(first.weights, next.weights);
  const changes = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene'),
      r = s.devRuntime;
    s.scene.pause();
    // Lock the actual camera and atmosphere. Only advance the hollow clock.
    const p = s.devPresentation.player;
    Object.assign(p.position, { x: 220, y: 641 });
    if (!s.nativeBody.supports(p.position, 10, 10)) throw Error('No support at viewpoint');
    p.facing = 0.055;
    s.crystal.pitch = 0.2;
    r.time = 20000;
    r.afterUpdate();
    const { renderer, scene, camera, hands } = r;
    const { range, pressure } = r.context.crystal;
    const canvas = renderer.domElement,
      gl = renderer.getContext();
    const render = (time) => {
      const edge = r.forest.update(p.position.x, p.position.y, time);
      r.haze.render(renderer, scene, camera, 20, range(), pressure(), edge);
      renderer.clearDepth();
      renderer.render(hands.scene, hands.eye);
    };
    // Hold the hands and stars outside the sample rectangle. Read the actual
    // colour buffer, including the depth-aware haze pass.
    const sample = (time) => {
      render(time);
      const pixels = new Uint8Array(320 * 310 * 4);
      gl.readPixels(560, 396, 320, 310, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    };
    const diff = (a, b) => {
      let n = 0;
      for (let j = 0; j < a.length; j += 4)
        if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 26) n++;
      return n / (a.length / 4);
    };
    const start = sample(20),
      changes = [];
    let last = start;
    for (let j = 1; j <= 12; j++) {
      const now = sample(20 + j * 0.5);
      changes.push(diff(last, now));
      last = now;
    }
    if (diff(start, sample(20)) !== 0) throw Error('Hollow pose depends on render history');
    window.surgeFrame = (t) => {
      render(t);
      return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
    };
    return changes;
  });
  console.log('stationary player, 12 half-second intervals', changes);
  assert(changes.every((v) => v > 0.08));
  if (process.env.CAPTURE_DIR) {
    for (let i = 0; i < 144; i++) {
      const jpeg = await page.evaluate((t) => window.surgeFrame(t), 20 + i / 24);
      writeFileSync(
        process.env.CAPTURE_DIR + '/' + String(i).padStart(3, '0') + '.jpg',
        Buffer.from(jpeg, 'base64'),
      );
    }
  }
});
