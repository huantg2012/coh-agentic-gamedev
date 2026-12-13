// Run against the dev server. The optional capture directory must already exist.
import assert from 'node:assert/strict';
import { withRift } from './browser.mjs';

await withRift('low', async (page) => {
  const capture = async (name) => {
    if (process.env.CAPTURE_DIR)
      await page.screenshot({ path: process.env.CAPTURE_DIR + '/vision-' + name + '.jpg', quality: 95 });
  };
  const sample = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('RiftScene');
      const r = s.devRuntime;
      const p = s.devPresentation.piles[1],
        o = r.scene.getObjectByName(p.id);
      const seam = o.children.find((i) => i.userData.gear === 'fibre-seam');
      const resin = seam.children.find((i) => i.isMesh);
      // This is the actual screen-door coverage uniform used by the amber
      // seam. There is no always-visible flare attached to a search node.
      const reveal = r.renderer.properties.get(resin.material).uniforms?.reveal;
      if (!reveal && o.visible) throw Error('Missing search-site reveal uniform');
      return {
        x: s.player.getPosition().x,
        visibility: p.visibility,
        visible: o.visible,
        coverage: reveal?.value ?? null,
        pressure: r.context.crystal.pressure(),
        range: r.context.crystal.range(),
      };
    });
  const at = async (key, goal) => {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ key, goal }) => {
          const x = window.__game.scene.getScene('RiftScene').player.getPosition().x;
          return key === 's' ? x < goal : x > goal;
        },
        { key, goal },
        { timeout: 15000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
    await page.waitForTimeout(230);
    return sample();
  };
  const first = await sample();
  const hidden = await at('s', 78);
  const dim = await at('w', 112);
  const lit = await at('w', 147);
  console.log({ first, hidden, dim, lit });
  assert.equal(hidden.visibility, 0);
  assert(!hidden.visible && hidden.coverage === 0);
  assert(dim.visible && dim.coverage > 0 && dim.coverage < lit.coverage);
  assert(lit.visible && lit.visibility > dim.visibility);
  await page.waitForTimeout(500);
  await capture('low');
  await page.evaluate(() => window.__game.scene.getScene('RiftScene').chaos.addChaos('qa', 78));
  await page.waitForTimeout(640);
  const sick = await sample();
  assert(sick.pressure > 90 && sick.range < lit.range && !sick.visible);
  await capture('high');
  console.log({ sick });
  await page.reload();
  await page.locator('.joint-action:enabled').first().waitFor();
  await page.keyboard.press('Enter', { delay: 75 });
  await page.waitForFunction(
    () =>
      window.__game.scene.getScene('RiftScene')?.devRuntime?.haze &&
      document.querySelector('[data-crystal] canvas'),
    null,
    { timeout: 80000 },
  );
  await page.waitForTimeout(650);
  const resumed = await sample();
  console.log({ resumed });
  assert(
    Math.abs(resumed.x - sick.x) < 1 &&
      Math.abs(resumed.pressure - sick.pressure) < 2 &&
      !resumed.visible && resumed.visibility === 0 &&
      (resumed.coverage === null || resumed.coverage === 0),
  );

  // Walk close to the first hollow. Find a supported point behind it that
  // is still within lamp range. Only the render copy of the enemy is moved.
  await at('w', 255);
  const obstruction = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene'),
      r = s.devRuntime;
    const frame = s.devPresentation,
      pos = frame.player.position;
    const enemy = frame.enemies[0],
      model = r.actors.enemies.get(enemy.id);
    let blocked = null;
    for (let x = pos.x + 120; x > pos.x && !blocked; x -= 4) {
      for (let y = pos.y - 100; y < pos.y + 100; y += 4) {
        const point = { x, y };
        if (
          r.context.unoccludedVisibilityAt(point) > 0 &&
          !r.context.visibilityAt(point) &&
          s.nativeBody.supports(point, 10, 10)
        ) {
          blocked = point;
          break;
        }
      }
    }
    if (!blocked) throw Error('Missing shadow sample');
    function probe(position, time) {
      const visibility = r.context.visibilityAt(position);
      r.actors.update({ ...frame, enemies: [{ ...enemy, position, visibility }] }, time);
      return model.root.visible;
    }
    const t = r.time / 1000;
    const clear = probe({ x: pos.x + 38, y: pos.y }, t + 0.25);
    r.haze.render(r.renderer, r.scene, r.camera, t, r.context.crystal.range(), s.chaos.getValue(), 0);
    const behind = probe(blocked, t + 0.26);
    r.afterUpdate();
    return { from: pos, blocked, clear, behind };
  });
  console.log(obstruction);
  assert(obstruction.clear && !obstruction.behind);

  // After the actual walk, measure a controlled signal through this renderer.
  // A four-pixel stripe should lose contrast at distance, not at arm's length.
  const metrics = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene'),
      r = s.devRuntime;
    s.scene.pause();
    const { renderer, camera, haze } = r,
      gl = renderer.getContext();
    const scene = new r.scene.constructor();
    const material = new haze.composite.constructor({
      uniforms: { plane: { value: 0 } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform float plane;
        void main(){
          gl_FragDepth=plane;
          float stripe=step(2.,mod(gl_FragCoord.x,4.));
          gl_FragColor=vec4(vec3(.018+.54*stripe),1.);
        }`,
    });
    const test = new haze.quad.constructor(haze.quad.geometry, material);
    test.frustumCulled = false;
    scene.add(test);
    function contrast(distance, pressure = 15) {
      const n = camera.near,
        f = camera.far;
      material.uniforms.plane.value = (f * (distance - n)) / (distance * (f - n));
      haze.render(renderer, scene, camera, 6, 216, pressure, 0);
      const pixels = new Uint8Array(128 * 4);
      gl.readPixels(656, 480, 128, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let signal = 0;
      for (let i = 0; i < 128; i++) signal += (i % 4 < 2 ? -1 : 1) * pixels[i * 4 + 1];
      return Math.abs(signal / 64);
    }
    const near = contrast(35),
      middle = contrast(197),
      far = contrast(350),
      nearSick = contrast(35, 95);
    material.dispose();
    r.afterUpdate();
    return { near, middle, far, nearSick, error: gl.getError() };
  });
  console.log(metrics);
  assert(metrics.near > 80 && metrics.near > metrics.middle && metrics.middle > metrics.far);
  assert(metrics.far < metrics.near * 0.1 && Math.abs(metrics.near - metrics.nearSick) < 1);
  assert.equal(metrics.error, 0);
});
console.log('PASS: crystal vision, movement, high pollution, reload, depth filter');
