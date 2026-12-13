/** Offline studio. Serve only the specified GLB and Three modules to an isolated browser. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
if (!process.argv[2]) throw Error('Specify the output PNG path');
const file = resolve(process.argv[3] ?? 'public/crystal/arms.glb');
const three = resolve(dirname(createRequire(import.meta.url).resolve('three')), '..');
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/cast')
      return route.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><body><script type="importmap">' +
          JSON.stringify({
            imports: { three: '/js/build/three.module.js', 'three/addons/': '/js/examples/jsm/' },
          }) +
          '</script></body>',
      });
    if (path === '/model.glb')
      return route.fulfill({ contentType: 'model/gltf-binary', body: readFileSync(file) });
    const p = resolve(three, path.slice(4));
    if (path.startsWith('/js/') && p.startsWith(three + sep) && p.endsWith('.js'))
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(p) });
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost:25000/cast');
  // Use the unposed bind mesh. Handedness and all three lens positions
  // correspond to the right hand in the design sheet. No design pixels are used.
  const result = await page.evaluate(async () => {
    const T = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const { scene: model } = await new GLTFLoader().loadAsync('/model.glb');
    const camera = new T.OrthographicCamera(-0.135, 0.135, 0.2025, -0.2025, 0.05, 4);
    const center = new T.Vector3(0, 0, -0.024);
    camera.up.set(0, 0, 1);
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    const width = 800,
      height = 1200;
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.91;
    const scene = new T.Scene();
    scene.background = new T.Color(0x85858a);
    const env = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0.04).texture;
    scene.environmentIntensity = 0.52;
    const key = new T.DirectionalLight(0xffe1c7, 2.56);
    const edge = new T.DirectionalLight(0xacf0ff, 4.12);
    const fill = new T.DirectionalLight(0xffede3, 1.2);
    scene.add(model, key, edge, fill, new T.HemisphereLight(0xcceaff, 0xffddaf, 0.6));
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, {
      left: -0.34,
      right: 0.34,
      top: 0.34,
      bottom: -0.34,
      near: 0.1,
      far: 5.2,
    });
    key.shadow.normalBias = 0.00011;
    key.shadow.bias = -0.00004;
    model.getObjectByName('ArmL').visible = false;
    model.getObjectByName('ArmR').position.set(0, 0, 0);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });
    const sheet = document.createElement('canvas');
    sheet.width = width * 3;
    sheet.height = height;
    const ctx = sheet.getContext('2d');
    const views = [
      [0, 1, 0],
      [-1, 0, 0],
      [0, -1, 0],
    ];
    for (const [i, xyz] of views.entries()) {
      camera.position.set(...xyz).add(center);
      camera.lookAt(center);
      camera.updateMatrixWorld();
      const light = (sun, x, y, z) => sun.position.set(x, y, z).applyQuaternion(camera.quaternion);
      light(key, -1, 1.2, 1.6);
      light(edge, 1, 0.8, -1);
      light(fill, 0.87, -0.86, 0.64);
      renderer.render(scene, camera);
      if (!renderer.info.render.triangles) throw Error('Empty hand');
      ctx.drawImage(renderer.domElement, width * i, 0);
    }
    return sheet.toDataURL('image/png').split(',')[1];
  });
  if (errors.length) throw Error(errors.join('\n'));
  writeFileSync(process.argv[2], Buffer.from(result, 'base64'));
} finally {
  await browser.close();
}
