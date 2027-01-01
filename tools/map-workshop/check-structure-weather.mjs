// node tools/map-workshop/check-structure-weather.mjs
// Fixed light and identical camera samples isolate the material response.
// No world generation, runtime, saves, or pre-existing development server.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

await mkdir('.vite', { recursive: true });
const tmp = await mkdtemp(resolve('.vite/site-weather-'));
const file = join(tmp, 'index.html');
process.env.TMPDIR = tmp;
let server, browser;
try {
  await writeFile(file, `<!doctype html><link rel="icon" href="data:,">
    <script type="module">
      import * as T from 'three';
      import { RIFT_DISTRICTS } from '/src/generated/rift-districts';
      import { createRiftRelief } from '/src/generation/world-study/rift-relief';
      import { facilityParts } from '/src/generation/world-study/rift-facilities';
      import { buildRiftStructures, bindStructureWeather, prepareSiteTextures } from '/src/systems/crystal/rift-structures';
      import { groundMaterial, groundRain } from '/src/systems/crystal/forest';
      window.fixture = { T, RIFT_DISTRICTS, createRiftRelief, facilityParts, buildRiftStructures, bindStructureWeather, prepareSiteTextures, groundMaterial, groundRain };
    </script>`);
  const entry = relative(process.cwd(), file);
  server = await createServer({
    configFile: false,
    resolve: { alias: { '@': resolve('src') } },
    cacheDir: join(tmp, 'vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: Number(process.env.SITE_PORT ?? 5429), strictPort: true, hmr: false, watch: null },
    optimizeDeps: { entries: [entry] },
  });
  await server.listen();
  browser = await chromium.launchPersistentContext(join(tmp, 'profile'), {
    channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL(entry, server.resolvedUrls.local[0]).href);
  assert.deepEqual(errors, []);
  const readings = await page.evaluate(async () => {
    await window.fixture.prepareSiteTextures();
    const { T, RIFT_DISTRICTS, createRiftRelief, facilityParts, buildRiftStructures, bindStructureWeather } = window.fixture;
    const renderer = new T.WebGLRenderer({ antialias: false });
    const gl = renderer.getContext();
    renderer.setSize(128, 56);
    const camera = new T.OrthographicCamera(-12, 12, 5.25, -5.25, .1, 90);
    camera.up.set(0, 0, -1);
    const scene = new T.Scene();
    const sun = new T.DirectionalLight(0xffe1bd, 2.3);
    sun.position.set(-.8, 1, .43);
    scene.add(sun, new T.HemisphereLight(0xf5ffff, 0xeed7c9, 1.15));
    function sample(x, z, y, target, offset = 0, calls = scene.children.filter(child => child.isMesh).length) {
      camera.position.set(x, y, z + offset);
      camera.lookAt(x, target, z);
      renderer.render(scene, camera);
      if (renderer.info.render.calls !== calls) throw Error('Unexpected draw count');
      const data = new Uint8Array(128 * 56 * 4);
      gl.readPixels(0, 0, 128, 56, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    }
    function compare(a, b) {
      let sum = 0, signed = 0, min = 255, max = 0;
      for (let i = 0; i < a.length; i += 4) {
        const delta = (b[i]+b[i+1]+b[i+2]-a[i]-a[i+1]-a[i+2]) / 3;
        const value = Math.abs(delta);
        sum += value;
        signed += delta;
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      return { mean: sum * 4 / a.length, signed: signed * 4 / a.length, spread: max - min };
    }
    const rows = [];
    for (const { worldId, archetype } of RIFT_DISTRICTS) {
      const policy = createRiftRelief(worldId);
      const parts = facilityParts(policy, archetype);
      const hall = { x: 192, y: 290 };
      const meshes = buildRiftStructures({
        unit: 8, cols: 72, rows: 48, heights: new Float32Array(72 * 48),
        districts: { archetype },
        decks: [parts.crossing(192, 96, 'x')],
        structures: [
          ...parts.walls(hall, 'x', 'hall', 40, parts.wallLength),
          parts.roof(hall, 'x', 'hall', 96, parts.wallLength + 16),
          parts.supply({ x: 428, y: 290, sizeX: 48, sizeY: 16 }, 'open'),
        ],
      });
      // The building, load and bridge have independent culling bounds.
      // Position the overhead view above even the tallest roof ornament.
      const bounds = new T.Box3();
      for (const m of meshes) {
        m.frustumCulled = false;
        bounds.expandByObject(m);
      }
      scene.add(...meshes);
      const views = {
        tread: [192, 96, 78, 46],
        // A 24×10.5 patch at the exact centre looks straight down
        // the open kiln flue. Place the sample on the front roof pitch.
        roof: [192, 321, bounds.max.y + 10, policy.wallHeight + 3],
        supply: [428, 290, 56, policy.coverHeight],
        // Inspect the actual sheltered sill and the deck near its pier.
        inside: [192, 330, 36, policy.coverHeight],
        below: [224, 96, 14, 41],
        ceiling: [192, 290, 35, policy.wallHeight],
        underside: [192, 96, 35, 41],
      };
      const dry = Object.entries(views).map(([name, view]) => {
        const pixels = sample(...view);
        if (!pixels.some((v, i) => i % 4 !== 3 && v)) throw Error(worldId + ' empty view ' + name);
        return pixels;
      });
      const update = bindStructureWeather(meshes);
      const read = () => Object.values(views).map(v => sample(...v));
      const compareToDry = () => Object.fromEntries(read().map((pixels, i) =>
        [Object.keys(views)[i], compare(dry[i], pixels)]));
      update({ sky: 'snow', intensity: 85, wind: -15 });
      update();
      const reset = compareToDry();
      const n = renderer.info.programs.length;
      const modes = {};
      for (const sky of ['rain', 'snow', 'ash']) {
        update({ sky, intensity: 25, wind: 30 });
        const low = compareToDry();
        update({ sky, intensity: 85, wind: 30 });
        modes[sky] = { low, high: compareToDry() };
      }
      const glint = wind => {
        update({ sky: 'rain', intensity: 85, wind });
        return sample(192, 96, 75, 46, 40);
      };
      const wind = compare(glint(-87), glint(87));
      update({ sky: 'clear', intensity: 90, wind: 30 });
      const clear = compareToDry();
      if (renderer.info.programs.length !== n) throw Error('Weather recompiled a shader');
      rows.push({ worldId, reset, modes, wind, clear });
      for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    }
    // Keep exactly the same puddle in view. Only move the shelter mask,
    // without a visible roof, particles, changing light or a moving camera.
    const { groundMaterial, groundRain } = window.fixture;
    const floor = new T.PlaneGeometry(128, 64).rotateX(-Math.PI/2).translate(352, 0, 96);
    floor.setAttribute('reliefHeight', new T.Float32BufferAttribute([0,0,0,0],1));
    camera.zoom = .25;
    camera.updateProjectionMatrix();
    const kit = facilityParts(createRiftRelief('crystal-fibre'), 'grove');
    const climate = { sky: 'rain', intensity: 50, cycle: { period: 20, phase: 0, swing: 40, mask: 12 } };
    function puddle(weather, structures = [], decks = []) {
      const rain = groundRain({ weather, structures, decks });
      const tide = new T.Uniform(1.2);
      const bed = new T.Mesh(floor, groundMaterial(tide, 0, true, rain));
      scene.add(bed);
      function read(sky, intensity) {
        rain?.update(tide.value, { sky, intensity });
        return sample(352, 96, 40, 0, 0, 1);
      }
      const dry = read('clear', 0), n = renderer.info.programs.length;
      const low = compare(dry, read('rain', 20)), high = compare(dry, read('rain', 100));
      const snow = compare(dry, read('snow', 85)), ash = compare(dry, read('ash', 85));
      tide.value += 2;
      const flow = compare(dry, read('clear', 0));
      if (renderer.info.programs.length !== n) throw Error('Rain recompiled the ground shader');
      scene.remove(bed);
      bed.material.dispose();
      return { low, high, snow, ash, flow };
    }
    const ground = {
      open: puddle(climate),
      roof: puddle(climate, [kit.roof({ x: 352, y: 96 }, 'x', 'hall', 96, 112)]),
      bridge: puddle(climate, [], [kit.crossing(352, 96, 'x')]),
      legacy: puddle(undefined),
    };
    floor.dispose();
    renderer.dispose();
    return { rows, ground };
  });
  assert.deepEqual(errors, []);
  const { rows, ground } = readings;
  for (const [name, { low, high, snow, ash, flow }] of Object.entries(ground)) {
    console.log('puddle', name, 'rain Δ', low.mean.toFixed(4), high.mean.toFixed(4), 'current Δ', flow.mean.toFixed(3));
    assert(snow.mean === 0 && ash.mean === 0 && flow.mean > 0, name + ' lost current or showed false drops');
    if (name === 'open') assert(high.mean > low.mean && low.mean > 0, 'missing rain response');
    else assert(low.mean === 0 && high.mean === 0, name + ' unexpected rain response');
  }
  for (const { worldId, modes, wind, reset, clear } of rows) {
    console.log(worldId, 'wind Δ', wind.mean.toFixed(2));
    for (const sample of [...Object.values(reset), ...Object.values(clear)]) assert(sample.mean < .05);
    assert(wind.mean > .1, worldId + ' reflection did not follow the wind');
    for (const [kind, { low, high }] of Object.entries(modes)) {
      console.log(kind, ...['tread', 'roof', 'supply'].map(k => high[k].signed.toFixed(2)));
      // The first snow pass raised the centre of the crystal deck by 78
      // levels, hiding veins. Preserve the scuffed centre on all three.
      if (kind === 'snow') assert(high.tread.signed < 48, worldId + ' obscured tread');
      for (const k of ['inside', 'below', 'ceiling', 'underside']) assert(high[k].mean < .05, worldId + ' leaking ' + k);
      for (const k of ['tread', 'roof', 'supply']) {
        const name = [worldId, kind, k].join('/');
        assert(high[k].mean > .6 && high[k].mean > low[k].mean, name + ' missing front');
        assert(high[k].spread > 2, name + ' flat film');
        assert(kind === 'rain' ? high[k].signed < 0 : high[k].signed > 0, name + ' brightness');
      }
    }
  }
} finally {
  await browser?.close();
  await server?.close();
  await rm(tmp, { recursive: true, force: true });
}
