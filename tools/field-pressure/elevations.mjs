// Render the finished GLB for review only. The illustrated design sheets are inputs to Blender.
// Keep the output outside the workshop until it is archived as a new revision.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const out = process.argv[2];
assert(out, '请指定导出目录');
await mkdir(out, { recursive: true });
const kinds = process.argv.slice(3);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text());
  });
  await page.route('**/titan-elevations', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">',
    }),
  );
  await page.route('**/titan-finished/*.glb', async (r) => {
    const kind = new URL(r.request().url()).pathname.split('/').pop().slice(0, -4);
    await r.fulfill({ contentType: 'model/gltf-binary', body: await readFile(join(out, kind, 'final.glb')) });
  });
  await page.goto(new URL('/titan-elevations', process.env.DEV_URL ?? 'http://127.0.0.1:3177').href);
  const plates = await page.evaluate(async (kinds) => {
    const T = await import('/@id/three');
    const { RIFT_TITANS } = await import('/src/generated/rift-field-pressure.ts');
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
    const { RoomEnvironment } = await import(
      '/node_modules/three/examples/jsm/environments/RoomEnvironment.js'
    );
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.125;
    const room = new RoomEnvironment();
    const gen = new T.PMREMGenerator(renderer);
    const env = gen.fromScene(room, 0.04);
    const plates = [];
    for (const rule of RIFT_TITANS) {
      if (kinds.length && !kinds.includes(rule.kind)) continue;
      const { scene: group } = await new GLTFLoader().loadAsync('/titan-finished/' + rule.kind + '.glb');
      const scene = new T.Scene();
      scene.environment = env.texture;
      scene.environmentIntensity = 0.48;
      const key = new T.DirectionalLight(0xffedd6, 2.04);
      const rim = new T.DirectionalLight(0xc7ddfc, 2.58);
      const fill = new T.HemisphereLight(0xe2efff, 0xe7c999, 0.61);
      scene.add(group, key, rim, fill);
      group.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(group, true);
      const centre = bounds.getCenter(new T.Vector3());
      const size = bounds.getSize(new T.Vector3());
      const width = 3600,
        margin = 112,
        gap = 116;
      const unit = (width - 2 * margin - 2 * gap) / (2 * size.x + size.z);
      const h = Math.ceil(size.y * unit),
        top = 195;
      const sheet = document.createElement('canvas');
      sheet.width = width;
      sheet.height = h + top + 172;
      const pen = sheet.getContext('2d');
      const accents = { stag: '#594370', kiln: '#8e462c', whale: '#1e606f' };
      const accent = accents[rule.kind];
      const titles = { stag: '失声潮林', kiln: '倒灰窑场', whale: '悬潮船墓' };
      pen.fillStyle = '#e7e5df';
      pen.fillRect(0, 0, width, sheet.height);
      const line = (x, y, x2, y2, color, w = 1) => {
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x2, y2);
        pen.strokeStyle = color;
        pen.lineWidth = w;
        pen.stroke();
      };
      const label = (str, x, y, size, align = 'left', color = '#283134') => {
        pen.font = '500 ' + size + 'px "PingFang SC",sans-serif';
        pen.textAlign = align;
        pen.fillStyle = color;
        pen.fillText(str, x, y);
      };
      const max = width - 72;
      pen.fillStyle = accent;
      pen.fillRect(72, 50, 9, 57);
      label(rule.name, 110, 101, 58);
      label(titles[rule.kind] + '     /     重污染', 447, 98, 34, 'left', accent);
      label('成品复核       ·       模型正交投影', max, 98, 32, 'right');
      line(72, 141, max, 141, '#646968', 2);
      for (let j = 0; j <= 8; j++) {
        const y = top + (h * j) / 8;
        line(72, y, max, y, j % 4 ? '#88877932' : '#88877975', 1.3);
        line(72, y, 87, y, accent, 2);
        line(max - 15, y, max, y, accent, 2);
      }
      let x = margin;
      for (const [i, span] of [size.x, size.z, size.x].entries()) {
        const w = Math.ceil(span * unit),
          pad = 14;
        const facing = new T.Vector3(Math.sin((i * Math.PI) / 2), 0, Math.cos((i * Math.PI) / 2));
        const halfW = (w + 2 * pad) / (2 * unit),
          halfH = (h + 2 * pad) / (2 * unit);
        const camera = new T.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 2000);
        camera.position.copy(centre).addScaledVector(facing, 900);
        camera.lookAt(centre);
        renderer.setSize(w + 2 * pad, h + 2 * pad, false);
        const right = new T.Vector3(facing.z, 0, -facing.x);
        key.position.copy(facing).addScaledVector(right, -0.66).y = 1.44;
        rim.position.copy(facing).multiplyScalar(-1).addScaledVector(right, 1.35).y = 0.71;
        renderer.render(scene, camera);
        pen.drawImage(renderer.domElement, x - pad, top - pad);
        if (i) line(x - gap / 2, top - 8, x - gap / 2, top + h + 16, '#63686554');
        const mid = x + w / 2;
        line(mid, top + h + 14, mid, top + h + 40, accent, 3);
        label(['正 面', '侧 面', '背 面'][i], mid, top + h + 103, 40, 'center', accent);
        x += w + gap;
      }
      plates.push([rule.kind, 'elevations.webp', sheet.toDataURL('image/webp', 0.978).split(',')[1]]);
      // Material study. Use the same pigment, normals and lighting as
      // the elevations. Every camera measures its subject in world units.
      const studies = {
        stag: [
          ['额骨与黑曜石', [0, 6, 64], 54, 0.68, 0.07],
          ['象牙肋骨与紫晶', [17, 1, -12], 47, 1.32, 0.24],
          ['枝角与露珠', [34, 41, -15], 61, 1.55, -0.28],
        ],
        kiln: [
          ['炉面与铜饰', [0, 4, 33], 54, 0.32, 0.08],
          ['肩轮与窑砖', [31, 12, 2], 40, 1.46, 0.18],
          ['钳指与铰链', [34, -47, 25], 43, 0.88, -0.29],
        ],
        whale: [
          ['鲸须与喉褶', [11, -3, 53], 68, 0.81, -0.17],
          ['鲸皮与肋带', [18, -1, -15], 51, 1.47, 0.25],
          ['船首与索具', [7, 25, 44], 53, 0.96, 0.22],
        ],
      };
      sheet.width = 2960;
      sheet.height = 1280;
      pen.fillStyle = '#171c21';
      pen.fillRect(0, 0, sheet.width, sheet.height);
      label(rule.name, 62, 91, 52, 'left', '#f4efdf');
      label('材质与纹理   /   成品局部', 2898, 88, 31, 'right', '#c2bdb3');
      line(63, 135, 2897, 135, '#9c9486', 1.6);
      const crop = 924;
      renderer.setSize(crop, crop, false);
      for (const [j, [what, loc, span, yaw, tilt]] of studies[rule.kind].entries()) {
        const xx = 64 + j * (crop + 30);
        const c = new T.Vector3(...loc);
        const facing = new T.Vector3(Math.sin(yaw), Math.sin(tilt), Math.cos(yaw)).normalize();
        const camera = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.1, 2000);
        camera.position.copy(c).addScaledVector(facing, 470);
        camera.lookAt(c);
        const right = new T.Vector3(facing.z, 0, -facing.x);
        key.position.copy(facing).addScaledVector(right, -0.92).y = 1.34;
        rim.position.copy(facing).multiplyScalar(-1).addScaledVector(right, 1.15).y = 0.5;
        const bg = pen.createLinearGradient(0, 182, 0, 182 + crop);
        bg.addColorStop(0, '#626563');
        bg.addColorStop(1, '#262a2d');
        pen.fillStyle = bg;
        pen.fillRect(xx, 182, crop, crop);
        renderer.render(scene, camera);
        pen.drawImage(renderer.domElement, xx, 182);
        label('0' + (j + 1), xx, 1204, 32, 'left', '#cba774');
        label(what, xx + 88, 1205, 40, 'left', '#e4e1d5');
      }
      plates.push([rule.kind, 'surface.webp', sheet.toDataURL('image/webp', 0.97).split(',')[1]]);
      group.traverse((node) => {
        if (node.isMesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
    }
    gen.dispose();
    env.dispose();
    room.dispose();
    renderer.dispose();
    return plates;
  }, kinds);
  assert.deepEqual(errors, []);
  for (const [kind, name, bytes] of plates) {
    await writeFile(join(out, kind, name), Buffer.from(bytes, 'base64'));
    console.log(kind, name);
  }
} finally {
  await browser.close();
}
