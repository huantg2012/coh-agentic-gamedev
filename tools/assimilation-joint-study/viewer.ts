import { STUDY_DURATION } from './timeline.ts';
import type { StudyFamily } from './protocol.ts';
import type { RenderMode, StudyLighting } from './render.ts';
import type { PreviewImage, PreviewRequest, PreviewResponse, PreviewSuccess } from './preview-worker.ts';

const WIDTH = 160, HEIGHT = 112, FRAME_INTERVAL = 50;
const families: readonly StudyFamily[] = ['gel-flow', 'folded-slab'];
function element<T extends HTMLElement>(id: string): T {
  const value = document.getElementById(id);
  if (!value) throw new Error(`Missing viewer element: ${id}`);
  return value as T;
}
function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const value = canvas.getContext('2d', { alpha: false });
  if (!value) throw new Error('此浏览器无法创建 Canvas 2D。');
  value.imageSmoothingEnabled = false;
  return value;
}

const play = element<HTMLButtonElement>('play');
const restart = element<HTMLButtonElement>('restart');
const timeline = element<HTMLInputElement>('timeline');
const timeReadout = element<HTMLOutputElement>('time');
const modeControl = element<HTMLSelectElement>('mode');
const lightControl = element<HTMLSelectElement>('lighting');
const scaleControl = element<HTMLSelectElement>('scale');
const phaseReadout = element('phase');
const poseReadout = element('pose');
const statusReadout = element('status');
const errorReadout = element('error');
const pageStarted = performance.now();
const surfaces = new Map(families.map(family => {
  const canvas = element<HTMLCanvasElement>(`${family}-stage`);
  return [family, { canvas, context: context(canvas), native: context(element<HTMLCanvasElement>(`${family}-native`)),
    ground: new ImageData(WIDTH, HEIGHT), metrics: element(`${family}-metrics`) }] as const;
}));
const sprite = document.createElement('canvas');
sprite.width = 64; sprite.height = 80;
const spritePixels = new ImageData(64, 80);
const spriteContext = sprite.getContext('2d');
if (!spriteContext) throw new Error('无法创建角色像素缓冲。');
spriteContext.imageSmoothingEnabled = false;

let worker: Worker | undefined;
let failed = false;
let playing = !document.hidden;
let wasPlayingWhenHidden = document.hidden;
let dirty = true;
let version = 1;
let nextId = 0;
let inFlight: { id: number; sentAt: number } | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastRequestAt = -Infinity;
let firstFrameMs: number | undefined;
let requestedTime = 0;
let shownTime = 0;
let clockStart = performance.now();
let clockTime = 0;
let dropped = 0;
const workerTimes: number[] = [], presentTimes: number[] = [];
function record(values: number[], value: number): void { values.push(value); if(values.length>160) values.shift(); }
function p95(values: number[]): number { const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor((sorted.length-1)*.95)]??0; }
timeline.max = String(STUDY_DURATION);

function stopTimer(): void {
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
}
function currentTime(now = performance.now()): number {
  // Elapsed time stays unbounded so the timeline can carry gait/root across loops.
  return playing ? clockTime + (now - clockStart) / 1000 : requestedTime;
}
function loopTime(elapsed: number): number { return elapsed % STUDY_DURATION; }
function updateButton(): void {
  play.textContent = playing ? '暂停' : '播放';
  play.setAttribute('aria-pressed', String(playing));
}
function fail(message: string): void {
  failed = true; playing = false; dirty = false; stopTimer(); worker?.terminate();
  updateButton(); play.disabled = true; restart.disabled = true; timeline.disabled = true;
  errorReadout.hidden = false; errorReadout.textContent = `样件加载或计算失败\n${message}`;
  statusReadout.textContent = '已停止计算；错误直接显示，未替换为静态占位图。';
}
function schedule(): void {
  if (failed || document.hidden || inFlight || (!playing && !dirty) || timer !== undefined) return;
  const delay = Math.max(0, lastRequestAt + FRAME_INTERVAL - performance.now());
  timer = setTimeout(requestFrame, delay);
}
function requestFrame(): void {
  timer = undefined;
  if (!worker || failed || document.hidden || inFlight || (!playing && !dirty)) return;
  const now = performance.now();
  requestedTime = currentTime(now);
  const request: PreviewRequest = { id: ++nextId, version, time: requestedTime,
    mode: modeControl.value as RenderMode, lighting: lightControl.value as StudyLighting };
  dirty = false; lastRequestAt = now; inFlight = { id: request.id, sentAt: now };
  worker.postMessage(request);
}
function invalidate(): void {
  version++; dirty = true; schedule();
}

type Palette = { backdrop: readonly number[]; floor: readonly number[] };
const palettes: Record<StudyFamily, Record<StudyLighting, Palette>> = {
  'gel-flow': { rift: { backdrop: [17, 25, 27], floor: [26, 38, 38] }, haven: { backdrop: [31, 36, 35], floor: [53, 63, 56] } },
  'folded-slab': { rift: { backdrop: [20, 24, 26], floor: [34, 36, 38] }, haven: { backdrop: [36, 35, 33], floor: [64, 61, 52] } },
};
function drawGround(image: PreviewImage, message: PreviewSuccess, ground: ImageData): void {
  const { right, up, scale } = message.projection;
  const determinant = right[0] * up[1] - right[1] * up[0];
  const palette = palettes[image.family][message.lighting];
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const offset = (y * WIDTH + x) * 4;
    const onPlane = y >= 57;
    const base = onPlane ? palette.floor : palette.backdrop;
    let lift = 0;
    if (onPlane) {
      const sx = (x - 80) / scale, sy = (82 - y) / scale;
      const worldX = (sx * up[1] - right[1] * sy) / determinant + image.root[0];
      const worldZ = (right[0] * sy - sx * up[0]) / determinant + image.root[2];
      // Sparse marks belong to a fixed world grid. No per-frame random texture.
      const gx = Math.abs(worldX / .65 - Math.round(worldX / .65));
      const gz = Math.abs(worldZ / .65 - Math.round(worldZ / .65));
      lift = (gx < .055 && gz < .15) || (gz < .055 && gx < .15) ? 5 : 0;
      if ((Math.floor(worldX / 1.3) + Math.floor(worldZ / 1.3)) % 2 === 0) lift += 1;
    }
    for (let c = 0; c < 3; c++) ground.data[offset + c] = base[c]! + lift;
    ground.data[offset + 3] = 255;
  }
  // Small pixel contact patches only: never dilate the body alpha into an outline.
  for (const contact of image.contacts) {
    const cx = Math.round(contact.x), cy = Math.round(contact.y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -6; dx <= 6; dx++) {
      const px = cx + dx, py = cy + dy;
      if (px < 0 || px >= WIDTH || py < 57 || py >= HEIGHT || dx * dx / 36 + dy * dy / 4 > 1) continue;
      const shade = contact.stance ? .83 : .94;
      const offset = (py * WIDTH + px) * 4;
      for (let c = 0; c < 3; c++) ground.data[offset + c] = Math.round(ground.data[offset + c]! * shade);
    }
  }
}
function present(message: PreviewSuccess, roundTripMs: number): void {
  const drawStart=performance.now();
  for (const image of message.images) {
    const surface = surfaces.get(image.family)!;
    if (image.width !== 64 || image.height !== 80 || image.rgba.length !== 64 * 80 * 4) throw new Error('角色帧尺寸不符合 64 × 80 合同。');
    drawGround(image, message, surface.ground);
    surface.context.putImageData(surface.ground, 0, 0);
    spritePixels.data.set(image.rgba);
    spriteContext!.putImageData(spritePixels, 0, 0);
    surface.context.drawImage(sprite, 48, 16);
    surface.native.drawImage(surface.canvas, 0, 0);
    surface.metrics.textContent = `计算 ${image.computeMs.toFixed(1)} ms · 覆盖 ${image.coverage} px\nroot x ${image.root[0].toFixed(3)} / z ${image.root[2].toFixed(3)} · 支撑 ${image.contacts.filter(contact => contact.stance).length}/${image.contacts.length}`;
  }
  shownTime = message.time;
  const displayedTime = loopTime(shownTime);
  timeline.value = String(displayedTime);
  timeReadout.textContent = `${displayedTime.toFixed(2)} / ${STUDY_DURATION.toFixed(2)} s`;
  phaseReadout.textContent = `${message.label} · ${message.phase}`;
  const { pose } = message;
  poseReadout.textContent = `A ${(pose.amount * 100).toFixed(1)} · 步态 ${pose.gait.toFixed(2)} · 步幅 ${pose.stride.toFixed(2)} · 转向 ${(pose.yaw * 180 / Math.PI).toFixed(0)}° · 挥击 ${pose.attack.toFixed(2)} · 收拢 ${pose.settle.toFixed(2)}`;
  if (firstFrameMs === undefined) firstFrameMs = performance.now() - pageStarted;
  const bytes = message.images.reduce((sum, image) => sum + image.rgba.byteLength, 0);
  record(workerTimes,message.computeMs);record(presentTimes,performance.now()-drawStart);
  statusReadout.textContent = `首帧等待 ${firstFrameMs.toFixed(0)} ms（含模块载入） · 双族 CPU ${message.computeMs.toFixed(1)} ms · 本帧往返 ${roundTripMs.toFixed(1)} ms · 近${workerTimes.length}帧 p95：Worker ${p95(workerTimes).toFixed(1)} / 页面绘制 ${p95(presentTimes).toFixed(1)} ms · RGBA 传输 ${(bytes / 1024).toFixed(0)} KiB · 已丢弃旧设置 ${dropped} 帧`;
}

play.addEventListener('click', () => {
  if (playing) {
    playing = false; requestedTime = shownTime; version++; dirty = false; stopTimer();
  } else {
    clockTime = requestedTime; clockStart = performance.now(); playing = true; dirty = true; version++; schedule();
  }
  updateButton();
});
restart.addEventListener('click', () => {
  playing = false; requestedTime = 0; stopTimer(); updateButton(); invalidate();
});
timeline.addEventListener('input', () => {
  playing = false; requestedTime = Number(timeline.value); stopTimer(); updateButton();
  timeReadout.textContent = `${loopTime(requestedTime).toFixed(2)} / ${STUDY_DURATION.toFixed(2)} s`;
  invalidate();
});
modeControl.addEventListener('change', invalidate);
lightControl.addEventListener('change', invalidate);
scaleControl.addEventListener('change', () => {
  const scale = Number(scaleControl.value);
  document.documentElement.style.setProperty('--stage-width', `${WIDTH * scale}px`);
  document.documentElement.style.setProperty('--stage-height', `${HEIGHT * scale}px`);
  for (const caption of document.querySelectorAll('.scale-caption')) caption.textContent = `${scale}× · 160 × 112 测试平面 / 64 × 80 角色图`;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    wasPlayingWhenHidden = playing;
    if (playing) requestedTime = shownTime;
    playing = false; dirty ||= Boolean(inFlight);
    version++; stopTimer(); updateButton();
  } else {
    playing = wasPlayingWhenHidden; clockTime = requestedTime; clockStart = performance.now();
    updateButton(); schedule();
  }
});
window.addEventListener('pagehide', () => { stopTimer(); worker?.terminate(); });
window.addEventListener('error', event => fail(event.message));
window.addEventListener('unhandledrejection', event => fail(String(event.reason)));

try {
  worker = new Worker(new URL('./preview-worker.ts', import.meta.url), { type: 'module', name: 'assimilation-joint-study' });
  worker.addEventListener('error', event => fail(event.message || 'Worker 模块无法载入。'));
  worker.addEventListener('messageerror', () => fail('Worker 帧数据无法读取。'));
  worker.addEventListener('message', (event: MessageEvent<PreviewResponse>) => {
    const message = event.data;
    if (!inFlight || message.id !== inFlight.id) return;
    const roundTripMs = performance.now() - inFlight.sentAt;
    inFlight = undefined;
    if (message.version !== version || document.hidden) { dropped++; schedule(); return; }
    if (message.type === 'error') { fail(message.message); return; }
    try { present(message, roundTripMs); } catch (error) { fail(String(error)); return; }
    play.disabled = false; restart.disabled = false; timeline.disabled = false;
    schedule();
  });
  updateButton();
  schedule();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
