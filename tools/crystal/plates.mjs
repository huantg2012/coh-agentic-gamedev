// Development-only. Render the live catalog, including its actual articulation
// and shader clocks. Writes proofs into an explicit output directory, never
// into previously reviewed workshop records.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const output = process.argv[2];
const basin = process.argv.includes('--basin');
const kilns = process.argv.includes('--kilns');
assert(output, '请指定输出目录');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 840 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text().slice(0, 450));
      errors.push(m.text());
    }
  });
  // Source passes must show the actual precursor meshes, not a clay
  // material over the fully clothed models. The override reads a fresh
  // Blender export before its first publication in the workshop.
  const studies = basin ? process.env.BASIN_STUDIES : kilns ? process.env.CINDER_STUDIES : process.env.CRYSTAL_STUDIES;
  await page.route('**/studies/*.glb', (r) => {
    const url = new URL(r.request().url());
    const [, model, file] = /^\/studies\/(arms|bearer|choir|reader|stoker|diver|cantor)-(body|rig|cloth|gear)\.glb$/.exec(
      url.pathname,
    );
    const id = model === 'arms' ? 'hands' : model;
    const stage = file === 'cloth' ? 'clothes' : file;
    const folder = studies
      ? path.join(studies, model)
      : basin || kilns
        ? 'docs/art/workshop/' + (basin ? 'soundings-' : 'kilns-') + id + '-' + stage + '-01'
        : 'docs/art/workshop/rift-' + id + '-' + stage + '-02';
    return r.fulfill({ contentType: 'model/gltf-binary', path: path.join(folder, file + '.glb') });
  });
  await page.route('**/plates', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!DOCTYPE html><main style="width:820px;height:800px"></main>',
    }),
  );
  await page.goto(new URL('plates', process.env.DEV_URL ?? 'http://127.0.0.1:3177').href);
  const list = await page.evaluate(async ({kilns,basin}) => {
    const { AnimationMixer, LoopOnce } = await import('/@id/three');
    const { GLTFLoader } = await import('/@id/three/examples/jsm/loaders/GLTFLoader.js');
    const { collect } = await import('/src/dev/showroom/catalog.ts');
    const { Studio, measure } = await import('/src/dev/showroom/studio.ts');
    const { skeleton, project } = await import('/src/dev/showroom/workshop-motion.ts');
    const { workflow } = await import('/src/dev/showroom/workflow.ts');
    const { entries, errors } = await collect();
    if (errors.length) throw Error(errors.join(' / '));
    const studio = new Studio(document.querySelector('main'));
    studio.showGrid = false;
    studio.running = false;
    const r = studio.renderer;
    // Additive particles can have nonzero light at zero alpha. Render onto
    // opaque slate and measure the occupied rectangle against that colour.
    r.setClearColor(0x1a262c, 1);
    const plate = document.createElement('canvas'),
      ctx = plate.getContext('2d');
    plate.width = 1360;
    plate.height = 836;
    function label(str, x, y, color, size = 18, family = 'PingFang SC, sans-serif') {
      ctx.fillStyle = color;
      ctx.font = '500 ' + size + 'px ' + family;
      ctx.fillText(str, x, y);
    }
    const W = plate.width,
      H = plate.height;
    function view(e, stage, mode, yaw, pitch, time, box, caption) {
      if (stage === 'animation' && /^(kilns\/(nest|shallow)|soundings\/(fan|cupped))$/.test(e.id)) e.takes[0].sample(time);
      else e.tick?.(time, 0.06);
      studio.stats = measure(e.roots);
      const firstPerson = e.nearCamera && ['review', 'binding', 'animation'].includes(stage);
      if (firstPerson) studio.reset();
      else studio.reset(yaw, pitch);
      studio.mode = mode;
      studio.draw(0);
      const canvas = r.domElement;
      const [x, y, w, h] = box;
      const stamp = document.createElement('canvas');
      stamp.width = canvas.width;
      stamp.height = canvas.height;
      const ink = stamp.getContext('2d', { willReadFrequently: true });
      ink.drawImage(canvas, 0, 0);
      if (stage === 'rig' && mode === '白模') {
        const joints = skeleton(e.roots, e.pivots);
        if (joints.size) {
          const layer = document.createElement('canvas');
          project(joints, studio, layer);
          ink.drawImage(layer, 0, 0);
          caption = '关节与握点 · ' + joints.size;
          if (e.group === '怪物') caption = '分节转轴 · ' + joints.size;
        }
      }
      const img = ink.getImageData(0, 0, stamp.width, stamp.height),
        bytes = img.data;
      let l = stamp.width,
        t = stamp.height,
        b = -1,
        a = -1;
      for (let j = 0; j < stamp.height; j++)
        for (let i = 0; i < stamp.width; i++) {
          const k = 4 * (j * stamp.width + i);
          if (Math.max(Math.abs(bytes[k] - 26), Math.abs(bytes[k + 1] - 38), Math.abs(bytes[k + 2] - 44)) < 4)
            continue;
          l = Math.min(l, i);
          t = Math.min(t, j);
          a = Math.max(a, i);
          b = Math.max(b, j);
        }
      if (a - l < 4 || b - t < 4) throw Error([e.id, stage, mode, 'empty', l, t, a, b].join(' '));
      const sw = a - l + 1,
        sh = b - t + 1,
        scale = Math.min(w / sw, (h - 43) / sh);
      ctx.drawImage(
        stamp,
        l,
        t,
        sw,
        sh,
        x + (w - sw * scale) * 0.5,
        y + (h - 43 - sh * scale) * 0.53,
        sw * scale,
        sh * scale,
      );
      ctx.textAlign = 'center';
      label(caption, x + w * 0.5, y + h - 4, '#c0ccca', 19);
      ctx.textAlign = 'left';
    }
    async function precursor(entry, stage) {
      const model = {
        hands: 'arms',
        Bearer: 'bearer',
        Choir: 'choir',
        'kilns/Bearer': 'stoker',
        'soundings/Bearer': 'diver',
        'soundings/Choir': 'cantor',
        'kilns/Choir': 'reader',
      }[entry.id];
      const file = { body: 'body', rig: 'rig', clothes: 'cloth', gear: 'gear' }[stage];
      if (!model || !file || (model === 'arms' && file === 'gear')) return entry;
      const { scene, animations } = await new GLTFLoader().loadAsync(
        '/studies/' + model + '-' + file + '.glb',
      );
      const mixer = new AnimationMixer(scene);
      const clips = model === 'arms' ? animations : animations.filter((c) => c.name === 'Idle');
      const actions = clips.map((c) => {
        const a = mixer.clipAction(c).setLoop(LoopOnce, 0).play();
        a.paused = a.clampWhenFinished = true;
        return a;
      });
      function tick(t) {
        for (const a of actions) a.time = (t % 1) * a.getClip().duration;
        mixer.update(0);
        scene.updateMatrixWorld(true);
      }
      tick(0.41);
      return {
        ...entry,
        roots: [scene],
        pivots: [],
        nearCamera: undefined,
        pitch: model === 'arms' ? 1.2 : 0.145,
        yaw: model === 'arms' ? 0.21 : 0.34,
        tick,
      };
    }
    window.record = async (id, stage, title, index) => {
      const selected = entries.find((e) => e.id === id);
      const e = await precursor(selected, stage);
      if (stage === 'concept') throw Error('设计稿必须独立绘制，禁止从模型导出。');
      const pale = '#e3e4dc',
        sub = '#9eb1b0',
        tint = '#dab482';
      ctx.fillStyle = '#1a262c';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#bcbeab44';
      ctx.fillRect(50, 105, W - 100, 1);
      ctx.fillRect(50, 757, W - 100, 1);
      label(basin ? '破 膜 盆 地     /     悬 潮 船 墓' : kilns ? '余 烬 脊     /     倒 灰 窑 场' : '裂 隙     /     失 声 潮 林', 51, 44, tint, 17);
      label(e.name, 50, 84, pale, 30);
      ctx.textAlign = 'right';
      label(String(index + 1).padStart(2, '0') + '     ' + title, W - 50, 80, pale, 23);
      label(id, W - 50, 43, sub, 16, 'monospace');
      ctx.textAlign = 'left';
      const p = e.pitch ?? 0.21;
      const original = e.roots;
      const branch = (name) => original.find((o) => o.name === name);
      if (id === 'hands' && stage === 'gear') e.roots = [branch('lantern'), branch('bar')];
      studio.select(e);
      const { size, faces } = studio.stats;
      const high = ['terrain/', 'forest/bed', 'landmark/fractured-fibres', 'forest/stone', 'fracture'].some(
        (prefix) => id.startsWith(prefix),
      );
      const baseline =
        id === 'forest/sky'
          ? -0.38
          : high || /^(kilns|soundings)\/(fan|cupped|nest|shallow|weapon|contaminant)/.test(id)
            ? 0.32
            : 0.075;
      const preferred = e.yaw ?? 0.47;
      const samples = {
        'hands/reach': [0.24, 0.64, 1.08],
        'hands/impact': [0.52, 0.711, 1.1],
        'hands/empty': [0.25, 0.48, 0.71],
        'hands/fingers': [0.54, 1.16, 1.72],
        'landmark/fractured-fibres': [0.06, 0.92, 1.59],
        'landmark/fibre-split': [0.06, 0.92, 1.59],
        'landmark/fibre-flat': [0.06, 0.92, 1.59],
        'landmark/fibre-rind': [0.06, 0.92, 1.59],
        'landmark/fibre-seam': [0.06, 0.92, 1.4],
        'forest/sky': [0.25, 6.5, 12.75],
      };
      const pose = e.group === '怪物' && e.context.match(/人形|动物/);
      const series =
        samples[id] ??
        (pose
          ? [0.6, 3.99, 4.28]
          : id.startsWith('hands')
            ? [0.2, 2.7, 2.75]
            : id === 'fracture'
              ? [0.13, 0.4, 1.05]
              : [0.13, 1.34, 3.7]);
      let frames;
      switch (stage) {
        case 'views':
          frames = [0, Math.PI * 0.5, Math.PI].map((angle, i) => [
            '光照',
            angle,
            baseline,
            0.7,
            ['正面', '侧面', '背面'][i],
          ]);
          break;
        case 'body':
          frames = [
            ['白模', 0.67, p, 0.7, '主体体量'],
            ['白模', -2.29, id === 'hands' ? -1.28 : 0.76, 0.7, id === 'hands' ? '掌侧' : '背侧俯视'],
          ];
          break;
        case 'rig':
          frames = [
            ['线框', preferred, p, series[0], '网格与连接'],
            ['白模', preferred, p, series[1], '运动约束'],
          ];
          break;
        case 'gear':
          frames = [
            ['光照', 0.25, 0.24, 0.7, id === 'hands' ? '提灯' : '配装外形'],
            ['光照', id === 'hands' ? -0.31 : 2.76, 0.15, 0.7, id === 'hands' ? '持握部与弯头' : '背部结构'],
          ];
          break;
        case 'clothes':
          frames = [
            ['光照', -0.48, id === 'hands' ? 1.1 : 0.21, 0.26, id === 'hands' ? '油布袖筒' : '前身与下摆'],
            ['光照', 2.6, id === 'hands' ? -1.13 : 0.05, 0.69, id === 'hands' ? '皮革包边' : '背部裁片'],
          ];
          break;
        case 'animation':
        case 'binding':
          frames = series.map((t) => [
            stage === 'binding' ? '白模' : '光照',
            stage === 'binding' ? -0.27 : preferred,
            p,
            t,
            t.toFixed(2) + ' s',
          ]);
          break;
        case 'surface':
          frames = [
            ['光照', -0.7, 0.5, 0.7, '受光面'],
            ['光照', 2.32, p, 0.7, '背光面'],
          ];
          break;
        default:
          frames = [
            ['光照', preferred, p, 0.7, e.nearCamera ? '模型   /   第一人称' : '模型   /   转台取景'],
          ];
      }
      const width = (1280 - frames.length * 32) / frames.length;
      try {
        frames.forEach(([m, a, b, t, desc], i) => {
          if (id === 'hands' && stage === 'gear') e.roots = [branch(i === 0 ? 'lantern' : 'bar')];
          view(e, stage, m, a, b, t, [56 + (width + 32) * i, 133, width, 587], desc);
        });
      } finally {
        e.roots = original;
        if (e !== selected) {
          e.roots[0].traverse((obj) => {
            if (obj.isSkinnedMesh) obj.skeleton.dispose();
            if (!obj.isMesh) return;
            for (const mat of [obj.material].flat()) {
              for (const v of Object.values(mat)) if (v?.isTexture) v.dispose();
              mat.dispose();
            }
            obj.geometry.dispose();
          });
        }
      }
      label(e.context + '    /    ' + e.group, 51, 801, sub, 17);
      ctx.textAlign = 'right';
      label(
        size
          .toArray()
          .map((n) => n.toFixed(2))
          .join('  ×  ') +
          '     /     ' +
          faces.toLocaleString('en-US') +
          '  TRI',
        W - 51,
        801,
        sub,
        17,
        'monospace',
      );
      ctx.textAlign = 'left';
      return plate.toDataURL('image/webp', 0.91).split(',')[1];
    };
    return entries
      .filter((e) =>
        basin ? e.context.startsWith('破膜盆地') : kilns
          ? e.context.startsWith('余烬脊')
          : e.context.startsWith('晶化林床') || e.id.startsWith('terrain/'),
      )
      .map((e) => ({
        id: e.id,
        name: e.name,
        stages: workflow(
          { ...e, animated: !!e.motion || (!!e.tick && /^(余烬脊|晶化林床|破膜盆地)/.test(e.context)) },
          [],
        ).sequence,
      }));
  }, {kilns,basin});
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'models.json'), JSON.stringify(list, null, 2));
  const match = new RegExp(process.argv.slice(3).find((v) => v !== '--kilns' && v !== '--basin') ?? '.*');
  for (const { id, stages } of list) {
    if (id === 'grove' || id === 'kilns' || id === 'soundings' || !match.test(id)) continue;
    const dir = path.join(output, id.replaceAll('/', '-'));
    fs.mkdirSync(dir, { recursive: true });
    for (const [index, [stage, title]] of stages.entries()) {
      if (stage === 'concept') continue;
      if (/^(fauna|kilns|soundings)\/(Bearer|Choir)\//.test(id) && ['body', 'rig', 'clothes', 'gear'].includes(stage))
        continue;
      if ((kilns || basin) && stage === 'views' && /^(kilns|soundings)\/(Bearer|Choir)/.test(id)) continue;
      const file = path.join(dir, stage + '.webp');
      if (process.env.RESUME && fs.existsSync(file)) continue;
      const image = await page.evaluate((args) => window.record(...args), [id, stage, title, index]);
      fs.writeFileSync(file, Buffer.from(image, 'base64'));
      assert.equal(errors.length, 0, errors[0]);
    }
    console.log(id, stages.length);
  }
} finally {
  await browser.close();
}
