// Run against the dev server. The optional capture directory must already exist.
import assert from 'node:assert/strict';
import { withRift } from './browser.mjs';

const basin = process.argv.includes('--basin');
const world = basin ? 'ruptured-film' : 'crystal-fibre';
async function checkVision(page) {
  await page.locator('.rift-loading').waitFor({ state: 'detached' });
  const capture = async (name) => {
    if (process.env.CAPTURE_DIR)
      await page.screenshot({
        path: process.env.CAPTURE_DIR + (basin ? '/basin-vision-' : '/vision-') + name + '.jpg',
        quality: 95,
      });
  };
  const sample = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('RiftScene');
      const r = s.devRuntime;
      const p = s.devPresentation.piles[1],
        o = r.scene.getObjectByName(p.id);
      const seam = o.children.find((i) => i.userData.gear === 'fibre-seam');
      const core = seam?.children.find((i) => i.isMesh) ?? o.getObjectByName('basin/cache/pearls');
      // Inspect the actual coverage uniform on the luminous part of the search site.
      const reveal = r.renderer.properties.get(core.material).uniforms?.reveal;
      const glow = o.getObjectByProperty('isSprite', true);
      if (!reveal && o.visible) throw Error('Missing search-site reveal uniform');
      return {
        x: s.player.getPosition().x,
        y: s.player.getPosition().y,
        glow: glow?.material.opacity,
        reach: r.haze.uniforms.reach.value,
        edge: r.lastEdge,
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
  await capture('entry');
  if (basin) {
    // The second shell sits southeast of the spawn. Keep it in frame on the way back.
    await page.mouse.move(500, 374);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(820, 374);
    await page.mouse.up({ button: 'right' });
    await page.waitForFunction(() => window.__game.scene.getScene('RiftScene').player.getFacingAngle() > 0.8);
  }
  const first = await sample();
  const hidden = await at('s', basin ? 70 : 78);
  const dim = await at('w', basin ? 92 : 112);
  const lit = await at('w', basin ? 112 : 147);
  console.log({ first, hidden, dim, lit });
  assert.equal(hidden.visibility, 0);
  assert(!hidden.visible && hidden.coverage === 0);
  assert(hidden.edge > lit.edge && hidden.reach < hidden.range);
  if (basin) assert(hidden.glow === 0 && dim.glow > 0 && dim.glow < lit.glow);
  assert(dim.visible && dim.coverage > 0 && dim.coverage < lit.coverage);
  assert(lit.visible && lit.visibility > dim.visibility);
  await page.waitForTimeout(500);
  await capture('low');
  await page.evaluate(() => window.__game.scene.getScene('RiftScene').chaos.addChaos('qa', 78));
  await page.waitForTimeout(640);
  const sick = await sample();
  assert(sick.pressure > 90 && sick.range < lit.range && sick.reach < lit.reach && !sick.visible);
  if (basin) assert.equal(sick.glow, 0);
  await capture('high');
  console.log({ sick });
  await page.reload();
  await page.locator('.joint-action:enabled').first().waitFor();
  await page.keyboard.press('Enter', { delay: 75 });
  await page.waitForFunction(
    () =>
      window.__game.scene.getScene('RiftScene')?.devRuntime?.haze &&
      !window.__game.scene.getScene('RiftScene').nativeEntryFence?.isActive() &&
      document.querySelector('[data-crystal] canvas'),
    null,
    { timeout: 80000 },
  );
  await page.waitForTimeout(650);
  const resumed = await sample();
  console.log({ resumed });
  assert(
    Math.hypot(resumed.x - sick.x, resumed.y - sick.y) < 1 &&
      Math.abs(resumed.reach - sick.reach) < 2 &&
      Math.abs(resumed.pressure - sick.pressure) < 2 &&
      !resumed.visible &&
      resumed.visibility === 0 &&
      (resumed.coverage === null || resumed.coverage === 0),
  );

  // Walk close to the first hollow. Find a supported point behind it that
  // is still within lamp range. Only the render copy of the enemy is moved.
  await at('w', basin ? 218 : 255);
  const obstruction = await page.evaluate(() => {
    const s = window.__game.scene.getScene('RiftScene'),
      r = s.devRuntime;
    const frame = s.devPresentation,
      pos = frame.player.position;
    const enemy = frame.enemies[0],
      model = r.actors.enemies.get(enemy.id).actor;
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
    const clear = probe({ x: pos.x + 28, y: pos.y }, t + 0.25);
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
    function contrast(distance, pressure = 15, edge = 0) {
      const n = camera.near,
        f = camera.far;
      material.uniforms.plane.value = (f * (distance - n)) / (distance * (f - n));
      haze.render(renderer, scene, camera, 6, 216, pressure, edge);
      const pixels = new Uint8Array(128 * 4);
      gl.readPixels(480, 428, 128, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let signal = 0;
      for (let i = 0; i < 128; i++) signal += (i % 4 < 2 ? -1 : 1) * pixels[i * 4 + 1];
      return Math.abs(signal / 64);
    }
    const near = contrast(35),
      middle = contrast(197),
      far = contrast(350),
      edge = contrast(197, 15, 0.92),
      nearSick = contrast(35, 95, 1);
    material.dispose();
    r.afterUpdate();
    return { near, middle, far, edge, nearSick, error: gl.getError() };
  });
  console.log(metrics);
  assert(metrics.near > 80 && metrics.near > metrics.middle && metrics.middle > metrics.far);
  assert(metrics.far < metrics.near * 0.1 && Math.abs(metrics.near - metrics.nearSick) < 1);
  assert(metrics.edge < metrics.middle);
  assert.equal(metrics.error, 0);
  if (basin) await checkReflection(page);
}

// Reverse the stripes on a wall behind a level pool. A fixed patch of water
// should respond to a nearby wall but not carry the pattern far beyond reach.
async function checkReflection(page) {
  const metrics = await page.evaluate(() => {
    const r = window.__game.scene.getScene('RiftScene').devRuntime;
    const { renderer, camera } = r,
      gl = renderer.getContext();
    const scene = new r.scene.constructor();
    // This synthetic plane has no expedition terrain and uses nacre's wet
    // alpha minimum. A zero alpha is reserved for titan skin.
    const hands = { eye: r.hands.eye, scene: new r.scene.constructor() };
    hands.scene.visible = false;
    const haze = new r.haze.constructor(renderer, camera, hands, 'ruptured-film');
    const material = new haze.composite.constructor({
      uniforms: {
        wall: { value: 0 },
        clip: haze.uniforms.clipPlanes,
        lens: haze.uniforms.lens,
        eye: haze.uniforms.eye,
        phase: { value: 0 },
      },
      vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform float wall,phase;
        uniform vec2 clip,lens;
        uniform vec3 eye;
        varying vec2 st;
        void main(){
          float ground=eye.y/max(.0001,(1.-2.*st.y)*lens.y);
          float d=min(ground,wall);
          gl_FragDepth=clip.y*(d-clip.x)/(d*(clip.y-clip.x));
          float stripe=step(2.,mod(gl_FragCoord.x+phase,4.));
          gl_FragColor=ground<wall ? vec4(.018,.018,.018,.031) : vec4(vec3(.018+.54*stripe),1.);
        }`,
    });
    const test = new haze.quad.constructor(haze.quad.geometry, material);
    test.frustumCulled = false;
    scene.add(test);
    camera.position.set(0, 31.375, 0);
    camera.rotation.set(0, 0, 0);
    function patch(wall, phase) {
      material.uniforms.wall.value = wall;
      material.uniforms.phase.value = phase;
      haze.render(renderer, scene, camera, 6, 216, 15, 0);
      const pixels = new Uint8Array(128 * 16 * 4);
      gl.readPixels(480, 192, 128, 16, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    }
    function difference(wall) {
      const a = patch(wall, 0),
        b = patch(wall, 2);
      let signal = 0;
      for (let i = 1; i < a.length; i += 4) signal += Math.abs(a[i] - b[i]);
      return signal / (a.length / 4);
    }
    const near = difference(154),
      far = difference(350);
    material.dispose();
    haze.dispose();
    r.afterUpdate();
    return { near, far, error: gl.getError() };
  });
  console.log({ reflection: metrics });
  assert(metrics.near > 10 && metrics.far < 0.1 * metrics.near);
  assert.equal(metrics.error, 0);
}

await withRift('low', checkVision, { world });
console.log('PASS:', world, 'vision, movement, high pollution, reload, depth filter');
