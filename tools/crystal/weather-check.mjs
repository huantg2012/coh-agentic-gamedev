// DEV_URL=http://127.0.0.1:3177 node tools/crystal/weather-check.mjs
// A fresh WebGL context, the real grove shaders and film, no mission or save slot.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const url = new URL('/crystal-weather-probe.html', process.env.DEV_URL ?? 'http://127.0.0.1:3177');
  await page.route(url.href, (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,">' }),
  );
  await page.goto(url.href);
  const { images, ...report } = await page.evaluate(async (capture) => {
    const [
      T,
      { growCrystalSpace },
      { TileType },
      { cloudBreak },
      { absences },
      { Haze },
      { keeperEyeHeight },
      { sceneWidth, sceneHeight },
    ] = await Promise.all([
      import('/@id/three'),
      import('/src/generation/world-study/crystal-space.ts'),
      import('/src/types/game-types.ts'),
      import('/src/systems/crystal/cloud-break.ts'),
      import('/src/systems/crystal/absences.ts'),
      import('/src/systems/crystal/haze.ts'),
      import('/src/systems/crystal/equipment.ts'),
      import('/src/systems/render/pixel-film.ts'),
    ]);

    // Exercise both the smallest legal cavity and broad, stepped boundaries.
    // The same tile-to-edge conversion supplies the production sight mask.
    function hollow(radius, seed) {
      const tiles = Array.from({ length: 15 }, (_, z) =>
        Array.from({ length: 15 }, (_, x) => {
          const d = Math.hypot(x - 7, z - 7);
          return d < radius || d >= 7 ? TileType.VOID : TileType.FLOOR;
        }),
      );
      const tileMap = { tiles, rows: 15, cols: 15, tileSize: 32 };
      return growCrystalSpace({ tileMap, seed }, false).space.hollows[0];
    }
    function populate(scene, h) {
      let state = 43;
      return absences(scene, [h], () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
      });
    }
    const point = new T.Vector3();
    const checks = { meshes: 0, vertices: 0, rays: 0 };
    function inspect(h) {
      const scene = new T.Scene();
      const pose = populate(scene, h);
      const wall = scene.getObjectByName('crystal-absence');
      const pos = wall.geometry.getAttribute('position');
      checks.meshes++;
      for (const time of [0, 0.37, 0.91, 1.65, 3.22, 7.7]) {
        pose(time);
        const anchors = new Set();
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          wall.getVertexPosition(i, point);
          if (!Number.isFinite(point.lengthSq())) throw Error('Non-finite wall');
          if (y === 0 || y === 29 || y === 32) {
            anchors.add(y);
            if (point.x !== pos.getX(i) || point.y !== y || point.z !== pos.getZ(i))
              throw Error('Ground or eye-height seam drifted');
          } else if (y > 32 && point.y <= 32) throw Error('Crown crossed the eye band');
          else if (y > 0 && y < 29 && !(point.y > 0 && point.y < 29)) throw Error('Waist crossed its seam');
          checks.vertices++;
        }
        if (anchors.size !== 3) throw Error('Missing anchor layer');
        for (const xyz of [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 0, 1],
          [0, 0, -1],
          [0, -1, 0],
        ]) {
          const dir = new T.Vector3(...xyz);
          const start = new T.Vector3(h.x, keeperEyeHeight, h.z).addScaledVector(dir, -320);
          const hits = new T.Raycaster(start, dir).intersectObject(wall, false);
          if (dir.y ? !(hits[0]?.point.y > 42) : hits.length < 2)
            throw Error('Missing cap or sight wall at t=' + time);
          checks.rays++;
        }
      }
    }
    for (const radius of [0.7, 1.43, 2.25, 2.6, 3.7, 4.4, 5.9])
      for (const seed of [0, 1, 3, 156, 876, 0x9e3779b9, 0xffffffff]) inspect(hollow(radius, seed));

    const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true });
    renderer.setSize(sceneWidth, sceneHeight);
    renderer.info.autoReset = renderer.autoClear = false;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    const gl = renderer.getContext();
    const camera = new T.PerspectiveCamera(69, sceneWidth / sceneHeight, 0.55, 920);
    const haze = new Haze(renderer, camera, { scene: new T.Scene(), eye: new T.PerspectiveCamera() });
    const scene = new T.Scene();
    const h = hollow(2.25, 156);
    const pose = populate(scene, h);
    const parts = scene.children.slice();
    const dome = cloudBreak();
    scene.add(dome, new T.HemisphereLight(0x99b6cc, 0x815855, 0.82));
    scene.fog = new T.FogExp2(0x244447, 0.49 / 216);
    const pixels = () => new Uint8Array(320 * 310 * 4);
    const viewport = [(sceneWidth - 320) / 2, (sceneHeight - 310) / 2, 320, 310];
    const images = {};
    const start = pixels(),
      previous = pixels(),
      next = pixels();
    function sample(mode, time, result) {
      const edge = mode === 'fringe' ? 1 : 0;
      if (mode === 'hollow') pose(time);
      dome.material.uniforms.seconds.value = mode === 'sky' ? time : 7.25;
      dome.material.uniforms.fringe.value = edge;
      renderer.info.reset();
      haze.render(renderer, scene, camera, 7.25, edge ? 128 : 216, 96 * edge, edge);
      gl.readPixels(...viewport, gl.RGBA, gl.UNSIGNED_BYTE, result);
    }
    function measure(mode) {
      const wall = mode === 'hollow',
        direction = mode === 'opposite' ? -1 : 1;
      for (const part of parts) part.visible = wall;
      camera.position.set(h.x, keeperEyeHeight, h.z + (wall ? 203 : 0));
      if (wall) camera.lookAt(h.x, 78, h.z);
      else camera.lookAt(h.x + direction, keeperEyeHeight + 0.54, h.z + 0.46 * direction);
      dome.position.copy(camera.position);
      sample(mode, 7.25, start);
      if (capture) images[mode] = renderer.domElement.toDataURL().split(',')[1];
      let bright = 0,
        dark = 0;
      for (let j = 1; j < start.length; j += 4) {
        if (start[j] > 218) bright++;
        if (start[j] < 8) dark++;
      }
      const count = start.length / 4;
      if (mode === 'opposite' || mode === 'fringe') return { bright: bright / count };
      previous.set(start);
      const elapsed = [];
      let minimum = 1;
      // Warm-up is excluded. The sample includes a synchronous readback, so
      // these timings diagnose regressions but are not gameplay frame times.
      for (let i = 1; i <= 12; i++) {
        const before = performance.now();
        sample(mode, 7.25 + i * (wall ? 0.5 : 2), next);
        elapsed.push(performance.now() - before);
        let changed = 0;
        for (let j = 0; j < next.length; j += 4) {
          const diff =
            Math.abs(next[j] - previous[j]) +
            Math.abs(next[j + 1] - previous[j + 1]) +
            Math.abs(next[j + 2] - previous[j + 2]);
          if (diff > 26) changed++;
        }
        minimum = Math.min(minimum, changed / count);
        previous.set(next);
      }
      sample(mode, 7.25, next);
      if (!next.every((n, i) => n === start[i])) throw Error('Replay differs for ' + mode);
      elapsed.sort((a, b) => a - b);
      const medianReadbackMs = Number(((elapsed[5] + elapsed[6]) / 2).toFixed(2));
      return {
        bright: bright / count,
        dark: dark / count,
        minimum,
        medianReadbackMs,
        calls: renderer.info.render.calls,
      };
    }
    const sky = measure('sky'),
      opposite = measure('opposite'),
      fringe = measure('fringe'),
      wall = measure('hollow');

    // Project identical four-pixel stripes onto successive depth planes.
    // Pressure and peripheral fog must not alter the near-field focus.
    const stripes = new T.Scene();
    const plane = new T.Uniform(0);
    const test = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { plane },
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `uniform float plane;
        void main(){
          gl_FragDepth=plane;
          gl_FragColor=vec4(vec3(.018+.54*step(2.,mod(gl_FragCoord.x,4.))),1.);
        }`,
      }),
    );
    test.frustumCulled = false;
    stripes.add(test);
    camera.position.set(0, keeperEyeHeight, 0);
    camera.lookAt(0, keeperEyeHeight, -1);
    const line = new Uint8Array(128 * 4);
    function contrast(dist, pressure = 15, edge = 0) {
      const { near, far } = camera;
      plane.value = (far * (dist - near)) / (dist * (far - near));
      haze.render(renderer, stripes, camera, 6, 216, pressure, edge);
      gl.readPixels(sceneWidth / 2 - 64, sceneHeight / 2, 128, 1, gl.RGBA, gl.UNSIGNED_BYTE, line);
      let diff = 0;
      for (let i = 0; i < 128; i++) diff += (i % 4 < 2 ? -1 : 1) * line[i * 4 + 1];
      return Math.abs(diff / 64);
    }
    const focus = {
      near: contrast(35),
      mid: contrast(197),
      far: contrast(350),
      pressure: contrast(35, 95, 1),
      edge: contrast(197, 15, 0.92),
    };
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL error');
    haze.dispose();
    renderer.dispose();
    return { checks, sky, opposite, fringe, wall, focus, gpu, sceneWidth, sceneHeight, images };
  }, Boolean(process.env.CAPTURE_DIR));
  console.log(report);
  if (process.env.CAPTURE_DIR) {
    mkdirSync(process.env.CAPTURE_DIR, { recursive: true });
    for (const [mode, data] of Object.entries(images))
      writeFileSync(join(process.env.CAPTURE_DIR, 'weather-' + mode + '.png'), Buffer.from(data, 'base64'));
  }
  assert.deepEqual(errors, []);
  const { sky, opposite, fringe, wall, focus } = report;
  assert(sky.bright > 0.025 && fringe.bright > 0.025, 'Moon lost in cloud or peripheral fog');
  assert(opposite.bright < sky.bright * 0.1, 'Duplicate moon at the opposite azimuth');
  assert(wall.dark > 0.03 && wall.dark < 0.75, 'Missing or overextended dark interior');
  assert(sky.minimum > 0.01 && wall.minimum > 0.08, 'Frozen cloud bank or hollow');
  assert(focus.near > 80 && focus.near > focus.mid && focus.mid > focus.far);
  assert(Math.abs(focus.pressure - focus.near) < 1 && focus.far < focus.near * 0.1 && focus.edge < focus.mid);
} finally {
  await browser.close();
}
