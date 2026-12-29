/** Orthographic plates. All paired exposures share world coordinates, scale and lights. */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

type Lens = [label: string, x: number, y: number, height: number, yaw: number, tilt: number, roll: number];
type Setup = { front?: number; side?: number; pose: number; details: [Lens, Lens]; earlier?: [string, string] };
const quarter = Math.PI / 2;
const setups: Record<string, Setup> = {
  iron_hammer: {
    pose: 0.36,
    details: [
      ['端面与侧板', -0.319, 0.893, 0.557, 0.72, -0.12, -0.07],
      ['箍口与木颈', -0.08, 0.437, 0.493, -0.46, 0.23, -0.26],
    ],
  },
  crowbar: {
    front: quarter,
    pose: 0.36,
    earlier: ['弯头', '杆身'],
    details: [
      ['反钩', -0.26, 1.19, 0.58, 0.48, -0.2, -0.16],
      ['杆身', -0.08, 0.541, 0.578, -0.28, 0.12, -1.23],
    ],
  },
  cane: {
    pose: -0.11,
    earlier: ['杖身', '杖腰'],
    details: [
      ['上下双孔', -0.08, 0.11, 1.18, -0.04, 0, -1.02],
      ['交织处', -0.08, 0.13, 0.54, 0.64, -0.1, -0.77],
    ],
  },
  telescopic_baton: {
    side: -quarter,
    pose: 0.14,
    earlier: ['套管', '套管根部'],
    details: [
      ['螺壳走势', -0.08, 0.86, 1.08, 0.1, 0.02, -1.03],
      ['壳根与开口', -0.08, 0.479, 0.475, -0.52, -0.15, -0.7],
    ],
  },
};

// Wide flags, hammer heads and knife guards often cross the nominal thirds.
// If they do, split only along full-height gutters in the original sheet.
function gutters(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const w = (canvas.width = image.width),
    h = (canvas.height = image.height);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w);
  for (let i = 0; i < w * h; i++) {
    const k = 4 * i;
    if (pixels[k + 3]! >= 64 && pixels[k]! + pixels[k + 1]! + pixels[k + 2]! <= 650) ink[i % w] = 1;
  }
  const thirds = [Math.floor(w / 3), Math.floor(w / 3) * 2];
  if (!thirds.some((x) => ink[x])) return [0, ...thirds, w];
  const gaps: number[] = [];
  for (let x = 1; x < w; x++) {
    if (!ink[x - 1] || ink[x]) continue;
    const start = x;
    while (x < w && !ink[x]) x++;
    if (x < w && x - start > 4) gaps.push(Math.floor((x + start) / 2));
  }
  if (gaps.length !== 2) throw Error('三视稿缺少可辨认的分栏，请检查图稿');
  return [0, ...gaps, w];
}

function drawing(image: HTMLImageElement, start = 0, end = image.width) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const w = (canvas.width = end - start),
    h = (canvas.height = image.height);
  ctx.drawImage(image, -start, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  let x0 = w,
    x1 = 0,
    y0 = h,
    y1 = 0;
  for (let i = 0; i < w * h; i++) {
    const k = i * 4;
    if (pixels[k + 3]! < 64 || pixels[k]! + pixels[k + 1]! + pixels[k + 2]! > 650) continue;
    const x = i % w,
      y = Math.floor(i / w);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  if (x1 <= x0 || y1 <= y0) throw Error('无法定位三视稿轮廓');
  const width = x1 - x0 + 1,
    height = y1 - y0 + 1;
  return {
    ratio: width / height,
    draw(ctx: CanvasRenderingContext2D, left: number, top: number, size: number, length: number) {
      const scale = length / height;
      const x = left + (size - width * scale) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top - 24, size, length + 48);
      ctx.clip();
      ctx.drawImage(canvas, x - x0 * scale, top - y0 * scale, w * scale, h * scale);
      ctx.restore();
    },
  };
}

export async function photograph({
  patternId,
  name,
  grade,
  labels,
  finishFrom,
  seriesStudy,
  lens,
}: {
  patternId: string;
  name: string;
  grade: number;
  labels: string[];
  finishFrom?: string;
  seriesStudy?: boolean;
  lens?: Setup;
}) {
  const loader = new GLTFLoader();
  const [concept, views] = await Promise.all(
    ['/concept', '/views'].map(async (path) => {
      const image = new Image();
      image.src = path;
      await image.decode();
      return image;
    }),
  );
  const [body, sample, ...published] = await Promise.all(
    ['/body', '/surface', '/d1', '/d2', '/d3', '/d4'].map(async (path) => (await loader.loadAsync(path)).scene),
  );
  const baseline = (await loader.loadAsync('/baseline')).scene;
  const variants = published.map((model, i) => (i === grade - 1 ? sample! : model));
  const bounds = (models: T.Object3D[], yaw: number) => {
    const box = new T.Box3();
    for (const model of models) {
      model.rotation.set(0, yaw, 0);
      box.expandByObject(model, true);
    }
    return { center: box.getCenter(new T.Vector3()), size: box.getSize(new T.Vector3()) };
  };
  const zero = bounds([body!], 0);
  const {
    front = 0,
    side = front + quarter,
    pose,
    details,
  } = lens ??
    setups[patternId] ?? {
      pose: -0.28,
      details: [0.32, 0.08].map(
        (v, i): Lens => [
          i ? '中段' : '前端',
          zero.center.x,
          zero.center.y + v * zero.size.y,
          0.4 * zero.size.y,
          -0.32,
          0.08,
          -0.46,
        ],
      ),
    };
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const env = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  scene.environment = env.fromScene(room, 0.05).texture;
  env.dispose();
  room.dispose();
  const key = new T.DirectionalLight(0xffe4c8, 2.45),
    rim = new T.DirectionalLight(0xa2d6ff, 2.1);
  const fill = new T.DirectionalLight(0xdfefff, 0.65);
  rim.position.set(3, 2, -3);
  fill.position.set(3, 1, 3);
  scene.add(key, rim, fill);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')!;
  const gold = '#f1c488',
    white = '#e5ece9';
  const rect = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const text = (
    label: string,
    x: number,
    y: number,
    color = white,
    align: CanvasTextAlign = 'center',
    size = 30,
  ) => {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = '500 ' + size + 'px "PingFang SC", sans-serif';
    ctx.fillText(label, x, y);
  };
  function plate(width: number, height: number, title: string, note: string) {
    canvas.width = width;
    canvas.height = height;
    rect(0, 0, width, height, '#121c21');
    text(title, 32, 46, gold, 'left', 38);
    text(note, width - 32, 46, white, 'right');
    rect(0, 90, width, 2, '#4b5b5c');
  }
  const capture = () => {
    const gl = renderer.getContext();
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('工坊摄影失败');
    return canvas.toDataURL('image/webp', 0.96);
  };
  function shoot(
    model: T.Object3D,
    x: number,
    y: number,
    w: number,
    h: number,
    center: T.Vector3,
    height: number,
    yaw: number,
    tilt = 0,
    roll = 0,
    macro = false,
  ) {
    const fade = ctx.createLinearGradient(0, y, 0, y + h);
    fade.addColorStop(0, '#263840');
    fade.addColorStop(0.41, '#435356');
    fade.addColorStop(1, '#1a272f');
    rect(x, y, w, h, fade);
    const raking = macro || model === body;
    key.position.set(raking ? -5 : -3, 3, raking ? 2 : 4);
    key.intensity = raking ? 3.35 : 2.42;
    scene.environmentIntensity = raking ? 0.34 : 0.48;
    renderer.toneMappingExposure = model === body ? 0.78 : 1.12;
    renderer.setSize(w, h, false);
    model.rotation.set(tilt, yaw, roll, 'ZXY');
    if (macro) center.applyEuler(model.rotation);
    camera.position.copy(center);
    camera.position.z += 10;
    camera.top = height / 2;
    camera.bottom = -camera.top;
    camera.right = (camera.top * w) / h;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    scene.add(model);
    renderer.render(scene, camera);
    scene.remove(model);
    ctx.drawImage(renderer.domElement, x, y);
  }

  // Each pair shares an ink height and a centre. Orthographic scale is fixed across all three views.
  const length = 800,
    sketch = drawing(concept!);
  const upsideDown = ['dagger', 'machete', 'sabre', 'boning_knife'].includes(patternId);
  const angles = [front, side, front + Math.PI];
  const cuts = gutters(views!);
  const columns = angles.map((yaw, i) => {
    const art = drawing(views!, cuts[i], cuts[i + 1]),
      { center, size } = bounds([body!], yaw);
    const width = Math.ceil(length * Math.max(0.19, art.ratio, size.x / size.y) + 76);
    return { art, width, center, yaw };
  });
  const conceptWidth = Math.ceil(sketch.ratio * length + 76);
  plate(
    conceptWidth + columns.reduce((sum, c) => sum + 2 * c.width + 8, 0),
    length + 228,
    name,
    patternId === 'crowbar' ? '按钩叉定正面' : '三视设计与素模',
  );
  function illustration(art: ReturnType<typeof drawing>, x: number, w: number) {
    rect(x, 160, w, length + 56, '#fdf9f2');
    art.draw(ctx, x, 188, w, length);
  }
  text('造型原画', conceptWidth / 2, 126);
  illustration(sketch, 0, conceptWidth);
  let left = conceptWidth;
  columns.forEach(({ art, width, center, yaw }, i) => {
    left += 8;
    const face = ['正面', '侧面', '背面'][i];
    text(face + '设计', left + width / 2, 126);
    text(face + '素模', left + width * 1.5, 126, gold);
    illustration(art, left, width);
    if (upsideDown) center.set(-center.x, -center.y, center.z);
    shoot(
      body!,
      left + width,
      160,
      width,
      length + 56,
      center,
      (zero.size.y * (length + 56)) / length,
      yaw,
      0,
      upsideDown ? Math.PI : 0,
    );
    left += width * 2;
  });
  const form = capture();

  function compare(prior: T.Object3D, label: string, title: string) {
    plate(2052, 1460, name, title);
    const pair = [prior, sample!],
      full = bounds(pair, pose);
    const wide = Math.min(500, Math.max(360, Math.ceil((1210 * full.size.x) / full.size.y) + 48));
    pair.forEach((model, i) => {
      const x = i * 1028;
      text(i ? '试样' : label, x + 512, 126, i ? gold : white, 'center', 34);
      shoot(
        model,
        x,
        160,
        wide,
        1288,
        full.center,
        Math.max(full.size.y, (full.size.x * 1288) / wide) * 1.09,
        pose,
      );
      details.forEach(([label, cx, cy, height, yaw, tilt, roll], j) => {
        const w = 1020 - wide,
          h = 578,
          top = 160 + 646 * j;
        shoot(model, x + wide + 4, top, w, h, new T.Vector3(cx, cy, 0), height, yaw, tilt, roll, true);
        const caption = grade < 4 ? (setups[patternId]?.earlier?.[j] ?? label) : label;
        text(caption, x + wide + w / 2, top + h + 32);
      });
    });
    return capture();
  }
  const detail = compare(baseline!, '现版', '同尺度对照　·　侧光细节');
  const finish = seriesStudy
    ? detail
    : finishFrom
      ? compare((await loader.loadAsync('/previous')).scene, '试样 ' + finishFrom, '相同造型　·　材质对比')
      : undefined;

  const series = bounds(variants, pose),
    h = 1110;
  const w = Math.max(396, Math.ceil((h * series.size.x) / series.size.y) + 58);
  plate(4 * w, h + 172, name.split(' · ')[0]!, '同款四档');
  variants.forEach((model, i) => {
    const current = !seriesStudy && i === grade - 1;
    text(labels[i] + (current ? '　·　试样' : ''), w * (i + 0.5), 126, current ? gold : white);
    shoot(model, w * i + 2, 160, w - 4, h, series.center, series.size.y * 1.075, pose);
  });
  return { form, detail, finish, grades: capture() };
}
