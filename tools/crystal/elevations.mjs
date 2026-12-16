// Three orthographic elevations at one scale, from the final game meshes
// in their bind pose. No image reference or development rig is loaded.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
export async function elevations(region, label, leads) {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const out = process.argv[2];
  assert(out, '请指定临时目录');
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.route('**/elevations', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><link rel="icon" href="data:,">' }),
    );
    await page.goto(new URL('elevations', process.env.DEV_URL ?? 'http://127.0.0.1:3177').href);
    for (const [role, caption] of leads) {
      const proof = await page.evaluate(
        async ({ role, caption, region, label }) => {
          const T = await import('/@id/three');
          const { GLTFLoader } = await import('/@id/three/examples/jsm/loaders/GLTFLoader.js');
          const { scene: figure } = await new GLTFLoader().loadAsync('/' + region + '/' + role + '.glb');
          for (const g of ['Low', 'Severe']) figure.getObjectByName('Crystal' + g).removeFromParent();
          figure.updateMatrixWorld(true);
          const box = new T.Box3().setFromObject(figure, true);
          const extent = box.getSize(new T.Vector3()),
            centre = box.getCenter(new T.Vector3());
          const width = 744,
            height = 1040;
          const y = Math.max(extent.y * 1.055, (Math.max(extent.x, extent.z) * 1.072 * height) / width) * 0.5;
          const x = (y * width) / height;
          const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
          r.setSize(width, height);
          r.toneMapping = T.ACESFilmicToneMapping;
          r.toneMappingExposure = 1.21;
          const scene = new T.Scene();
          const sky = new T.HemisphereLight(0xccdeec, 0xb89180, 1.78);
          const key = new T.DirectionalLight(0xffebd8, 2.57);
          const rim = new T.DirectionalLight(0xffcdad, 2.17);
          const fill = new T.DirectionalLight(0xabcaff, 1.43);
          scene.add(figure, sky, key, rim, fill);
          const camera = new T.OrthographicCamera(-x, x, y, -y, 0.01, 60);
          const sheet = document.createElement('canvas');
          sheet.width = 3 * width + 96;
          sheet.height = height + 202;
          const g = sheet.getContext('2d');
          g.fillStyle = '#283136';
          g.fillRect(0, 0, sheet.width, sheet.height);
          g.fillStyle = '#dddbd1';
          g.font = '500 39px PingFang SC,sans-serif';
          g.fillText(caption, 63, 69);
          g.font = '500 22px PingFang SC,sans-serif';
          g.fillStyle = '#b8b9b1';
          g.textAlign = 'right';
          g.fillText(
            label + '      /      中污染     ·     绑定姿态     ·     正交投影',
            sheet.width - 61,
            65,
          );
          const foot = 99 + height * (0.5 + (extent.y * 0.25) / y);
          const scale = (extent.y * height) / (2 * y);
          for (let k = 0; k <= 8; k++) {
            g.fillStyle = k % 2 ? '#9db1b416' : '#9db1b42e';
            g.fillRect(50, Math.floor(foot - (k * scale) / 8), sheet.width - 100, 1);
          }
          g.textAlign = 'center';
          for (let i = 0; i < 3; i++) {
            const a = i * Math.PI * 0.5;
            const along = new T.Vector3(Math.sin(a), 0, Math.cos(a));
            const side = new T.Vector3(Math.cos(a), 0, -Math.sin(a));
            key.position.copy(along).multiplyScalar(3.5).addScaledVector(side, -2.8);
            key.position.y = 4.1;
            rim.position.copy(along).multiplyScalar(-4).addScaledVector(side, 2.6);
            rim.position.y = 3;
            fill.position.copy(side).multiplyScalar(4).addScaledVector(along, 0.3);
            fill.position.y = 1;
            camera.position.copy(centre).addScaledVector(along, 10);
            camera.lookAt(centre);
            r.render(scene, camera);
            g.drawImage(r.domElement, 48 + width * i, 99);
            g.fillStyle = '#ddd4c9';
            g.font = '500 24px PingFang SC,sans-serif';
            g.fillText(['正 面', '侧 面', '背 面'][i], 48 + width * (i + 0.5), sheet.height - 51);
          }
          r.dispose();
          return sheet.toDataURL('image/webp', 0.966).split(',')[1];
        },
        { role, caption, region, label },
      );
      assert.deepEqual(errors, []);
      await writeFile(join(out, role + '.webp'), Buffer.from(proof, 'base64'));
      console.log(role, 'PASS');
    }
  } finally {
    await browser.close();
  }
}
