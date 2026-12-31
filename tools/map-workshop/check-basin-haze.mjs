// node tools/map-workshop/check-basin-haze.mjs
// Render the real MSAA world / far prefilter / haze composite on an isolated
// WebGL canvas. Measure the linear image before film grain and display scaling.
// No game, expedition, profile data, or development server is required.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { build } from 'vite';

const tmp = await mkdtemp(join(tmpdir(), 'basin-haze-'));
process.env.TMPDIR = tmp;
let browser;
try {
  const entry = resolve('src/basin-fixture.ts');
  const bundle = await build({
    configFile: false, publicDir: false, envFile: false, logLevel: 'error', cacheDir: join(tmp, 'vite'),
    resolve: { alias: { '@': resolve('src') } },
    plugins: [{
      name: 'basin-fixture',
      resolveId: id => id === entry ? entry : null,
      load: id => id === entry ? `
        export * as T from 'three';
        export { Haze } from './systems/crystal/haze';
        export { nacre } from './systems/basin/nacre';
        export { terrainBed } from './systems/crystal/terrain-drape';
        export { buildRiftStructures } from './systems/crystal/rift-structures';
        export { createRiftRelief } from './generation/world-study/rift-relief';
        export { facilityParts } from './generation/world-study/rift-facilities';
      ` : null,
    }],
    build: { write: false, minify: false, lib: { entry, name: 'Fixture', formats: ['iife'] } },
  });
  browser = await chromium.launchPersistentContext(join(tmp, 'profile'), {
    channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addScriptTag({ content: bundle[0].output[0].code });
  const result = await page.evaluate((capture) => {
    const { T, Haze, nacre, terrainBed, buildRiftStructures, createRiftRelief, facilityParts } = window.Fixture;
    const w = 360, h = 240;
    const renderer = new T.WebGLRenderer();
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    const gl = renderer.getContext();
    const target = new T.WebGLRenderTarget(w, h, { depthBuffer: false });
    const camera = new T.PerspectiveCamera(69, w / h, .55, 1930);
    const scene = new T.Scene(), hands = { eye: camera, scene: new T.Scene() };
    const basin = 'ruptured-film', wet = .031, dry = 1;
    const images = {};
    let heightMaps = 0;
    function setup(id, surface, embedded = false) {
      const haze = new Haze(renderer, camera, embedded ? undefined : hands, id, surface);
      if (!!haze.bed !== (id === basin && !!surface)) throw Error('Unexpected terrain sampler');
      if (haze.bed) {
        heightMaps++;
        haze.bed.addEventListener('dispose', () => heightMaps--);
      }
      haze.world.setSize(w, h);
      haze.layers.setSize(w / 2, h / 2);
      haze.uniforms.texel.value.set(1 / w, 1 / h);
      haze.uniforms.time.value = 6;
      haze.uniforms.reach.value = 216;
      haze.uniforms.pressure.value = .15;
      return haze;
    }
    function render(haze, name) {
      renderer.setRenderTarget(haze.world);
      renderer.render(scene, camera);
      haze.uniforms.rotation.value.setFromMatrix4(camera.matrixWorld);
      renderer.setRenderTarget(haze.layers);
      renderer.render(haze.quad, haze.camera);
      renderer.setRenderTarget(target);
      renderer.render(haze.backdrop, haze.camera);
      const bytes = new Uint8Array(4 * w * h);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, bytes);
      if (name && capture) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d'), image = ctx.createImageData(w, h);
        for (let i = 0; i < bytes.length; i += 4) {
          const j = 4 * w * (h - 1 - Math.floor(i / (4 * w))) + i % (4 * w);
          for (let c = 0; c < 3; c++) image.data[j + c] = 255 * (bytes[i + c] / 255) ** (1 / 2.2);
          image.data[j + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        images[name] = canvas.toDataURL().split(',')[1];
      }
      return bytes;
    }
    // Mean absolute change in the green channel, with y measured from the bottom.
    const near = [120, 60, 47, 74], far = [120, 60, 102, 109];
    function difference(a, b, [x, width, y0, y1]) {
      let sum = 0;
      for (let y = y0; y < y1; y++) for (let i = 4 * (w * y + x) + 1; i < 4 * (w * y + x + width); i += 4)
        sum += Math.abs(a[i] - b[i]);
      return sum / (width * (y1 - y0));
    }
    function stripes() {
      return new T.ShaderMaterial({
        uniforms: { alpha: { value: 1 }, phase: { value: 0 }, band: { value: 1 } },
        vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform float alpha,phase,band;
          void main(){
            float stripe=step(2.,mod(gl_FragCoord.x+phase,4.));
            gl_FragColor=vec4(vec3(.018+.54*stripe*band),alpha);
          }`,
      });
    }
    const plane = new T.Mesh(new T.PlaneGeometry(2200, 1500), stripes());
    const overlay = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'void main(){gl_FragColor=vec4(.15,.1,.22,.32);}',
    }));
    overlay.frustumCulled = false;
    overlay.visible = false;
    scene.add(plane, overlay, new T.HemisphereLight(0xf2ffff, 0xc3b899, 2.1));
    function phaseResponse(haze, material, area) {
      material.uniforms.phase.value = 0;
      const a = render(haze);
      material.uniforms.phase.value = 2;
      const b = render(haze);
      material.uniforms.phase.value = 0;
      return difference(a, b, area);
    }
    const reflections = [], clarity = [], coverage = [];
    const modes = [['plain', null], ['veil', T.NormalBlending], ['light', T.AdditiveBlending]];
    const blend = mode => {
      overlay.visible = mode !== null;
      if (overlay.visible) overlay.material.blending = mode;
    };
    const flat = setup(basin);
    for (const height of [-60, 0, 36]) {
      const surface = { unit: 8, cols: 128, rows: 128, heights: new Float32Array(128 * 128).fill(height) };
      const haze = setup(basin, surface);
      const bed = new T.Mesh(terrainBed(surface, 0, () => 0), stripes());
      scene.add(bed);
      camera.position.set(512, height + 31.375, 896);
      plane.position.set(512, height, camera.position.z - 154);
      const u = bed.material.uniforms;
      u.band.value = 0;
      u.alpha.value = wet;
      const row = { height, near: phaseResponse(haze, plane.material, near), flat: phaseResponse(flat, plane.material, near) };
      u.alpha.value = dry;
      row.dry = phaseResponse(haze, plane.material, near);
      u.alpha.value = wet;
      plane.position.z = camera.position.z - 350;
      row.far = phaseResponse(haze, plane.material, near);
      // A stripe pattern on distant wet ground must blur just like dry ground,
      // even where absolute height would normally exempt titan skin from haze.
      plane.position.z = camera.position.z - 720;
      u.band.value = 1;
      row.wetFog = phaseResponse(haze, bed.material, far);
      row.flatFog = phaseResponse(flat, bed.material, far);
      u.alpha.value = dry;
      row.dryFog = phaseResponse(haze, bed.material, far);
      reflections.push(row);
      if (height > 0) {
        // A veil or additive sprite can raise water's resolved alpha. Neither
        // should sharpen the distant bed or turn dry opaque ground reflective.
        for (const [label, mode] of modes.slice(1)) {
          blend(mode);
          u.alpha.value = wet;
          const fog = phaseResponse(haze, bed.material, far);
          plane.position.z = camera.position.z - 154;
          const pool = phaseResponse(haze, plane.material, near);
          u.alpha.value = dry;
          const floor = phaseResponse(haze, plane.material, near);
          plane.position.z = camera.position.z - 720;
          coverage.push({ label, pool, floor, fog });
        }
        // Lift this same striped target 64 units above the ground. Compare
        // ordinary, titan, transparent veil and additive sprite coverage.
        bed.position.y = 64;
        camera.position.y += 64;
        for (const id of [basin, 'crystal-fibre', 'cinder-ridge']) {
          const shaped = setup(id, surface), reference = setup(id);
          for (const [label, mode] of modes) {
            blend(mode);
            u.alpha.value = 0;
            const titan = phaseResponse(shaped, bed.material, far);
            const original = phaseResponse(reference, bed.material, far);
            u.alpha.value = dry;
            const opaque = phaseResponse(shaped, bed.material, far);
            clarity.push({ id, label, titan, original, opaque });
          }
          shaped.dispose();
          reference.dispose();
        }
        blend(null);
        bed.position.y = 0;
        camera.position.y -= 64;
        // Real nacre, real shelter, looking out of the open end. The opaque
        // overhead shell and flank must not pick up sheen from the doorway.
        const parts = facilityParts(createRiftRelief(basin), 'inlet');
        const centre = { x: 512, y: 896 };
        const room = buildRiftStructures({ ...surface, districts: { archetype: 'inlet' }, decks: [],
          structures: [...parts.walls(centre, 'y', 'room', 40, parts.wallLength),
            parts.roof(centre, 'y', 'room', 96, parts.wallLength + 16)] });
        scene.add(...room);
        bed.material.dispose();
        bed.material = nacre('bed', new T.Uniform(6), 1, true);
        plane.position.z = camera.position.z - 154;
        const current = render(haze, 'room-terrain'), baseline = render(flat, 'room-flat');
        row.roof = difference(current, baseline, [80, 200, 213, 239]);
        row.wall = difference(current, baseline, [8, 50, 53, 156]);
        row.exit = difference(current, baseline, near);
        // Compare the same architecture and ground after the display pass.
        // An embedded canvas has its own CSS size and device pixel ratio.
        // It must never be resized by the settings of a game that used it.
        const editor = setup(basin, surface, true);
        const display = (lens) => {
          lens.render(renderer, scene, camera, 6, 216, 15, 0);
          const bytes = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
          return bytes;
        };
        hands.scene.visible = false;
        const reference = display(haze);
        row.gameFrame = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        renderer.setPixelRatio(2);
        renderer.setSize(540, 360, false);
        const same = display(editor);
        row.editorFrame = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        row.differences = same.length === reference.length ?
          same.reduce((n, c, i) => n + Number(c !== reference[i]), 0) : -1;
        row.bright = same.reduce((n, c, i) => n + Number(i % 4 !== 3 && c > 32), 0);
        renderer.setSize(225, 150, false);
        display(editor);
        row.narrow = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        renderer.setPixelRatio(1);
        editor.dispose();
        hands.scene.visible = true;
        for (const mesh of room) {
          mesh.removeFromParent();
          mesh.geometry.dispose();
          mesh.material.dispose();
        }
        // Raised undulating sandbars at the same camera pose. A single
        // camera-relative water plane or swapped height-map axes must fail.
        const relief = { ...surface, heights: surface.heights.map((y, k) =>
          y + 7 * Math.sin(((k % 128) - 63.5) / 3) + 3 * Math.sin((Math.floor(k / 128) - 111.5) / 2)) };
        bed.geometry.dispose();
        bed.material.dispose();
        bed.geometry = terrainBed(relief, 0, () => 0);
        bed.material = stripes();
        bed.material.uniforms.alpha.value = wet;
        bed.material.uniforms.band.value = 0;
        const sloped = setup(basin, relief);
        row.slope = phaseResponse(sloped, plane.material, near);
        sloped.dispose();
      }
      bed.removeFromParent();
      bed.geometry.dispose();
      bed.material.dispose();
      haze.dispose();
    }
    flat.dispose();
    for (const mesh of [plane, overlay]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    renderer.setRenderTarget(null);
    target.dispose();
    const error = gl.getError();
    renderer.dispose();
    return { reflections, clarity, coverage, error, heightMaps, images };
  }, !!process.env.POND_SHOTS);
  const { images, ...readings } = result;
  if (process.env.POND_SHOTS) for (const [name, base64] of Object.entries(images))
    await writeFile(join(process.env.POND_SHOTS, name + '.png'), Buffer.from(base64, 'base64'));
  console.log(JSON.stringify(readings, null, 2));
  assert.deepEqual(errors, []);
  assert.equal(result.error, 0);
  assert.equal(result.heightMaps, 0);
  for (const r of result.reflections) {
    assert(r.near > 5 && r.dry === 0 && r.far < r.near * .1);
    assert(Math.abs(r.wetFog - r.dryFog) < .1 && r.dryFog < 5);
    if (r.height === 0) assert.equal(r.near, r.flat);
    else assert.equal(r.flat, 0);
    if (r.height > 0) {
      assert(r.flatFog > r.wetFog + 20 && r.slope > r.near * .6);
      assert(r.roof === 0 && r.wall === 0 && r.exit > 1);
      assert.deepEqual(r.gameFrame, [1080, 720]);
      assert.deepEqual(r.editorFrame, r.gameFrame);
      assert.deepEqual(r.narrow, [450, 300]);
      assert(r.bright > 10000);
      assert.equal(r.differences, 0);
    }
  }
  for (const r of result.coverage) assert(r.pool > 3 && r.floor === 0 && r.fog < 5);
  for (const r of result.clarity) {
    assert.equal(r.titan, r.original);
    assert(r.titan > r.opaque + 10);
  }
  console.log('PASS basin reflections, shelter, distance fog and titan alpha');
} finally {
  await browser?.close();
  await rm(tmp, { recursive: true, force: true });
}
