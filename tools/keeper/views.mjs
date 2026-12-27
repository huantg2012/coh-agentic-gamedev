// Render the exported file in Three. One camera per column, no deformation of reference artwork.
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright-core');
const [source, output, raw = '{}'] = process.argv.slice(2);
const opts = JSON.parse(raw);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: !process.env.CHROME_PATH && !process.env.PLAYWRIGHT_MODULE ? 'chrome' : undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const { cols = [0, 90, 180], w = 570, h = 800 } = opts;
  const page = await browser.newPage({ viewport: { width: cols.length * w, height: h } });
  if (opts.reel) {
    await mkdir(output, { recursive: true });
    let frame = 0;
    await page.exposeFunction('writeFrame', async (url) => {
      const name = String(frame++).padStart(4, '0') + '.jpg';
      await writeFile(resolve(output, name), Buffer.from(url.split(',')[1], 'base64'));
      if (frame % 60 === 0) console.log('Frame', frame);
    });
  }
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 120));
  });
  // Serve package modules untransformed to share one Three instance across addons.
  await page.route('**/node_modules/three/**', (r) => {
    const file = new URL(r.request().url()).pathname.slice(1);
    return r.fulfill({ path: resolve(file), contentType: 'text/javascript' });
  });
  await page.route('**/keeper.glb', (r) =>
    r.fulfill({ path: resolve(source), contentType: 'model/gltf-binary' }),
  );
  if (opts.baseline) await page.route('**/baseline.glb', (r) =>
    r.fulfill({ path: resolve(opts.baseline), contentType: 'model/gltf-binary' }),
  );
  await page.route('**/keeper-plate', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!DOCTYPE html><style>*{margin:0}body{display:flex;background:radial-gradient(ellipse at center,#545b63,#292d32 76%,#1e2124)}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>',
    }),
  );
  await page.goto((process.env.SHOWROOM_URL ?? 'http://127.0.0.1:3177') + '/keeper-plate');
  console.log(
    await page.evaluate(
      async ({
        cols,
        w,
        h,
        height = 1.99,
        target = [0, 0.91, 0],
        pitch = 0,
        light = 1,
        white = false,
        clip = '',
        time = 0,
        part,
        reel,
        baseline,
      }) => {
        const T = await import('three');
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
        const variants = [await new GLTFLoader().loadAsync('/keeper.glb')];
        if (baseline) variants.push(await new GLTFLoader().loadAsync('/baseline.glb'));
        const gltf = variants[0];
        const scene = new T.Scene();
        const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.setSize(w, h);
        r.toneMapping = T.ACESFilmicToneMapping;
        r.toneMappingExposure = light;
        r.shadowMap.enabled = true;
        r.shadowMap.type = T.PCFShadowMap;
        const pmrem = new T.PMREMGenerator(r);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
        scene.environmentIntensity = 0.32;
        const clay = new T.MeshStandardMaterial({ color: 0x9d9c98, roughness: 0.76, side: T.DoubleSide });
        for (const model of variants) model.scene.traverse((o) => {
          if (o.isMesh) {
            if (part && !new RegExp(part).test(o.name + ' ' + o.material.name)) o.visible = false;
            if (white) o.material = clay;
            o.castShadow = !o.material.transparent;
            o.receiveShadow = true;
            o.frustumCulled = false;
          }
        });
        const floor = new T.Mesh(new T.PlaneGeometry(150, 150), new T.ShadowMaterial({ opacity: 0.3 }));
        floor.receiveShadow = true;
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.003;
        scene.add(floor);
        const sun = (color, power, x, y, z) => {
          const l = new T.DirectionalLight(color, power);
          l.position.set(x, y, z);
          scene.add(l);
          scene.add(l.target);
          l.target.position.y = 1;
          return l;
        };
        const key = sun(0xffe5ca, 2.6, -2.1, 3.4, 3.3);
        key.castShadow = true;
        Object.assign(key.shadow.camera, {
          top: 1.35,
          bottom: -1.35,
          left: -1.35,
          right: 1.35,
          near: 0.1,
          far: 10,
        });
        key.shadow.mapSize.set(2048, 2048);
        key.shadow.bias = -0.00018;
        key.shadow.normalBias = 0.002;
        sun(0x97ddff, 4.8, -1.3, 3, -2);
        sun(0xffaa6f, 2.7, 3, 1.7, -1.4);
        scene.add(new T.HemisphereLight(0xe3eeff, 0xcfb294, 1.08));
        const cam = new T.OrthographicCamera();
        const mixers = variants.map((asset) => new T.AnimationMixer(asset.scene));
        function render(v) {
          const conf = typeof v === 'number' ? { yaw: v } : v;
          const index = conf.previous ? 1 : 0;
          const asset = variants[index], mixer = mixers[index];
          for (const other of variants) if (other !== asset) other.scene.removeFromParent();
          if (!asset.scene.parent) scene.add(asset.scene);
          const a = ((conf.yaw ?? 0) * Math.PI) / 180;
          const center = new T.Vector3(...(conf.target ?? target));
          const span = conf.height ?? height;
          Object.assign(cam, {
            left: (-span * w) / h / 2,
            right: (span * w) / h / 2,
            top: span / 2,
            bottom: -span / 2,
            near: 0.03,
            far: 24,
          });
          cam.position
            .setFromSphericalCoords(4, Math.PI / 2 - ((conf.pitch ?? pitch) * Math.PI) / 180, a)
            .add(center);
          cam.lookAt(center);
          cam.updateProjectionMatrix();
          mixer.stopAllAction();
          const name = conf.clip ?? clip;
          if (name !== '') {
            const sample =
              typeof name === 'number' ? asset.animations[name] : asset.animations.find((c) => c.name === name);
            if (!sample) throw Error(name + ' not in ' + asset.animations.map((c) => c.name));
            mixer.clipAction(sample).play();
            mixer.setTime((conf.time ?? time) * sample.duration);
          }
          r.render(scene, cam);
        }
        if (reel) {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          const bg = ctx.createRadialGradient(0.45 * w, 0.43 * h, 10, 0.46 * w, 0.46 * h, 0.7 * h);
          bg.addColorStop(0, '#505964');
          bg.addColorStop(0.8, '#262c34');
          bg.addColorStop(1, '#181e24');
          // A seat at the same height as the marker in Haven, just for the seated take.
          const seat = new T.Group();
          scene.add(seat);
          const wood = new T.MeshStandardMaterial({ color: 0x4f3731, roughness: 0.8 });
          function plank(x, y, z, sx, sy, sz) {
            const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), wood);
            m.receiveShadow = m.castShadow = true;
            m.position.set(x, y, z);
            seat.add(m);
          }
          for (const x of [-0.13, 0.13]) plank(x, 0.188, -0.361, 0.047, 0.376, 0.247);
          for (const z of [-0.445, -0.335, -0.225]) plank(0, 0.381, z, 0.369, 0.046, 0.104);
          plank(0, 0.274, -0.36, 0.246, 0.049, 0.037);
          for (const [clip, yaw0, yaw1, span, y, z, repeats = 1, rate = 1] of [
            ['持灯待机', -22, 17, 1.19, 1.278, 0, 1, 0.52],
            ['起步与收步', 25, 47, 2, 0.91, 0],
            ['行走', 53, 141, 2, 0.91, 0, 3],
            ['原地转身', -14, -41, 1.99, 0.91, 0],
            ['举灯观察', 22, 67, 1.97, 0.92, 0.08],
            ['坐下与起身', -43, -72, 1.98, 0.91, -0.115],
            ['疲惫待机', 32, 2, 1.96, 0.91, 0],
          ]) {
            seat.visible = clip === '坐下与起身';
            const frames =
              Math.round(gltf.animations.find((c) => c.name === clip).duration * 30 * rate) * repeats;
            for (let i = 0; i < frames; i++) {
              const t = i / frames;
              const yaw = yaw0 + (yaw1 - yaw0) * t * t * (3 - 2 * t);
              render({ clip, time: t * repeats * rate, yaw, height: span, target: [0, y, z], pitch: 3 });
              ctx.fillStyle = bg;
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(r.domElement, 0, 0);
              await window.writeFrame(canvas.toDataURL('image/jpeg', 0.965));
            }
          }
        } else
          for (const v of cols) {
            render(v);
            const image = new Image();
            image.src = r.domElement.toDataURL();
            await image.decode();
            document.body.append(image);
          }
        return [r.info.render.triangles, gltf.animations.map((c) => c.name)];
      },
      { ...opts, cols, w, h },
    ),
  );
  if (!opts.reel) await page.screenshot({ path: output });
} finally {
  await browser.close();
}
