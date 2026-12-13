/** Offline studio. Serve only the specified GLB and Three modules to an isolated browser. */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const home = process.env.BEARER_OUT;
if(!home)throw new Error('Set BEARER_OUT to the Blender export directory');
const file = resolve(home, (process.argv[2] ?? 'final') + '.glb');
const three = resolve(dirname(createRequire(import.meta.url).resolve('three')), '..');
const views = JSON.parse(readFileSync(new URL('./views.json', import.meta.url), 'utf8'));
const opts = process.env.PLATES ? JSON.parse(process.env.PLATES) : (views[process.argv[3]] ?? {});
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
    if (path === '/model.glb') return route.fulfill({ contentType: 'model/gltf-binary', body: readFileSync(file) });
    const p = resolve(three, path.slice(4));
    if (path.startsWith('/js/') && p.startsWith(three + sep) && p.endsWith('.js'))
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(p) });
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost:25000/cast');
  const result = await page.evaluate(async (opts) => {
    const T = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const file = await new GLTFLoader().loadAsync('/model.glb');
    const model = file.scene;
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    const w = opts.w ?? 586,
      h = opts.h ?? 900;
    renderer.setSize(w, h);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = opts.exposure ?? 1.19;
    const scene = new T.Scene();
    const env = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0.04).texture;
    scene.environmentIntensity = opts.ambient ?? 0.53;
    scene.background = new T.Color(opts.bg ?? 0x666567);
    const addLight = (a, b, c, color, energy) => {
      const l = new T.DirectionalLight(color, energy);
      l.position.set(a, b, c);
      scene.add(l);
    };
    addLight(-3, 5, 2, 0xd3e5ff, 2.17);
    addLight(4, 2, 3, 0xffd8b7, 0.88);
    addLight(1, 2, -3, 0xc7d9ff, 1.73);
    scene.add(new T.HemisphereLight(0xf6f6ff, 0x7d7370, 0.81));
    scene.add(model);
    const clay = new T.MeshStandardMaterial({ color: 0xa4a19b, side: T.DoubleSide, roughness: 0.73 });
    const all = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const group = o.name.startsWith('Crystal')
        ? o.name
        : o.parent.name.startsWith('Crystal')
          ? o.parent.name
          : '';
      all.push([o, group, o.material]);
    });
    const shots = opts.shots ?? [{ yaw: 0 }, { yaw: 1.57, x: 0, z: 54 }, { yaw: Math.PI }];
    const cols = opts.cols ?? shots.length;
    const sheet = document.createElement('canvas');
    sheet.width = w * cols;
    sheet.height = h * Math.ceil(shots.length / cols);
    const ctx = sheet.getContext('2d');
    const counts = [];
    for (const [i, s] of shots.entries()) {
      const unit = 0.00272;
      const size = (s.size ?? opts.size ?? 891) * unit;
      const focus = new T.Vector3(
        (s.x ?? opts.x ?? 0) * unit,
        (s.y ?? opts.y ?? 427) * unit,
        (s.z ?? opts.z ?? 0) * unit,
      );
      const view = new T.OrthographicCamera(
        ((-size * w) / h) * 0.5,
        ((size * w) / h) * 0.5,
        size * 0.5,
        -size * 0.5,
        0.01,
        26,
      );
      const yaw = s.yaw ?? 0.08,
        pitch = s.pitch ?? 0;
      view.position
        .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(7)
        .add(focus);
      view.lookAt(focus);
      for (const [o, g, m] of all) {
        o.visible = !g || g.startsWith('Crystal' + (s.grade ?? opts.grade ?? 'Medium'));
        o.material = (s.clay ?? opts.clay) ? clay : m;
      }
      const clip = file.animations.find((a) => a.name === (s.clip ?? opts.clip ?? 'Idle'));
      let mixer;
      if (clip) {
        mixer = new T.AnimationMixer(model);
        const a = mixer.clipAction(clip);
        a.setLoop(T.LoopOnce);
        a.clampWhenFinished = true;
        a.play();
        mixer.setTime((s.t ?? opts.t ?? 0) * clip.duration);
      }
      renderer.render(scene, view);
      counts.push([renderer.info.render.calls, renderer.info.render.triangles]);
      ctx.drawImage(renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h);
      if (mixer) mixer.stopAllAction();
    }
    return { data: sheet.toDataURL('image/png'), counts };
  }, opts);
  if (errors.length) throw Error(errors.join('\n'));
  const filename = resolve(home, (process.argv[3] ?? 'plate') + '.png');
  writeFileSync(filename, Buffer.from(result.data.split(',')[1], 'base64'));
  console.log(filename, result.counts);
} finally {
  await browser.close();
}
