import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Foundry, type XYZ, v } from '@/systems/haven/forge';
import { drownedCity } from '@/systems/haven/drowned-city';
import { firelight, tideLighting, pumpingHouse } from '@/systems/haven/station';
import { havenKeeper, prepareKeeper } from '@/systems/haven/keeper-model';
import { optics } from '@/systems/haven/optics';
import { createLastLightMovementState, stepLastLightMovement } from '@/systems/last-light-locomotion';
import { LAST_LIGHT_WORLD_WALK_SPEED } from '@/systems/last-light-layout';
import { blockout } from './tide-blockout';
import './tide-study.css';

const views: Record<string, [string, XYZ, XYZ, number]> = {
  hall: ['全景', [4.27, 4.52, 16.1], [3.99, 3.42, -1], 61],
  plan: ['鸟瞰', [12.4, 19.5, 19], [4.52, 1.62, -1.9], 53],
  court: ['广场', [4.5, 2.62, 6.84], [3.1, 2.6, -4.1], 67],
  west: ['西岸', [2.95, 2.26, 4.28], [-2.55, 1.63, 0.25], 62],
  east: ['东廊', [4.91, 2.28, 2.29], [8.99, 3.15, -4.67], 60],
  gate: ['双闸', [0.46, 2.31, -1.4], [1.72, 3.91, -10], 66],
  tower: ['灯塔', [7.65, 1.82, 1.17], [12.8, 2.08, 3.4], 55],
  quay: ['回望', [10.82, 4.4, -3.08], [3.46, 0.85, 3.24], 60],
  sea: ['沉城', [-4.88, 3.03, -4.71], [-15.83, 4.03, -10], 58],
  undertow: ['逆海', [-1.27, 3.19, -7.17], [-8.81, 8.34, -15.36], 67],
  hearth: ['炉边', [2.25, 1.52, 2.96], [5.13, 0.55, 5.17], 58],
  rift: ['裂隙', [3.67, 1.24, 3.01], [1.72, 0.21, 5.11], 55],
  bronze: ['地坪', [1.28, 1.96, 4.21], [3.17, 0.13, 0.94], 64],
  garden: ['温室', [7.1, 4.04, -3.13], [5.65, 4.06, -6.3], 62],
  walk: ['步行', [4, 2, 6], [4, 1, -4], 58],
};
const starts: Record<string, string> = {
  routes: 'plan',
  blockout: 'plan',
  layout: 'plan',
  exterior: 'undertow',
  districts: 'east',
  animation: 'gate',
  surface: 'court',
};
export async function tideStudy() {
  const args = new URLSearchParams(location.search),
    stage = args.get('stage') ?? 'review';
  document.title = '潮钟泵堂 · 整关巡览';
  document.body.className = 'tide-study';
  document.body.innerHTML = `<header><a>‹　建模工坊</a><b>净化点　/　潮钟泵堂</b>
 <select aria-label="分层"><option value="full">完整场景</option><option value="mass">行走灰模</option><option value="shell">建筑层</option><option value="air">天海与远景</option></select>
 <select aria-label="机位">${Object.entries(views)
   .map(([id, [name]]) => '<option value="' + id + '">' + name + '</option>')
   .join('')}</select>
 <button id="walk">从出生点步行</button><button id="pause">暂停动态</button><button id="reset">重置机位</button></header>
 <section><span>正在搭建泵堂…</span></section><footer></footer>`;
  const back = document.querySelector('a')!,
    host = document.querySelector('section')!,
    help = document.querySelector('footer')!;
  const q = new URLSearchParams(args.get('return') ?? '');
  q.set('study', 'workshop');
  q.set('model', 'station');
  q.set('stage', stage);
  back.href = '?' + q;
  const layer = document.querySelectorAll('select')[0]!,
    view = document.querySelectorAll('select')[1]!;
  const pause = document.querySelector<HTMLButtonElement>('#pause')!,
    walk = document.querySelector<HTMLButtonElement>('#walk')!;
  const initial =
    args.get('layer') ??
    (['blockout', 'routes', 'layout'].includes(stage)
      ? 'mass'
      : stage === 'architecture'
        ? 'shell'
        : stage === 'exterior'
          ? 'air'
          : 'full');
  layer.value = ['full', 'mass', 'shell', 'air'].includes(initial) ? initial : 'full';
  const angle = args.get('view') ?? starts[stage] ?? 'hall';
  view.value = Object.prototype.hasOwnProperty.call(views, angle) ? angle : 'hall';
  const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true, antialias: true });
  const canvas = renderer.domElement,
    eye = new T.PerspectiveCamera(58, 1.5, 0.045, 200);
  renderer.setSize(1440, 960, false);
  const orbit = new OrbitControls(eye, canvas);
  orbit.minDistance = 0.4;
  orbit.maxDistance = 52;
  orbit.maxPolarAngle = Math.PI * 0.53;
  orbit.enableDamping = true;
  const world = new T.Scene(),
    f = new Foundry(),
    clock = { value: Math.max(0, Number(args.get('time')) || 0) };
  const environment = new T.Scene(),
    station = new T.Scene();
  const city = drownedCity(environment, f, clock);
  const house = pumpingHouse(station, f, clock);
  const mass = blockout();
  world.add(environment, station, mass);
  const flame = tideLighting(world, renderer);
  const film = optics(renderer);
  const roof = new Set([
    'substructure',
    'stair',
    'tide-gate',
    'vault',
    'arcade',
    'floor',
    'balustrade',
    'workshop',
    'compass',
    'pennants',
  ]);
  const state = {
    moduleHealth: { core: 1, storage: 1, purifier: 1 },
    thickenLevel: 0,
    offeringCharge: 0.5,
    growthLevels: {},
  } as Parameters<typeof house.update>[0];
  await prepareKeeper();
  const actor = havenKeeper(world, f);
  actor.infection.visible = actor.tool.visible = false;
  const effects: T.Object3D[] = [];
  station.traverse((o) => {
    if (o instanceof T.Sprite || (o instanceof T.Mesh && o.material instanceof T.ShaderMaterial))
      effects.push(o);
  });
  const lamps = world.children.filter((o) => o instanceof T.PointLight);
  const clay = new T.MeshStandardMaterial({ color: 0xc2b8a5, side: T.DoubleSide, roughness: 0.84 });
  const groundColor = new T.Color(0x36484e);
  const inputs = new Set<string>(),
    feet = createLastLightMovementState(),
    ray = new T.Raycaster();
  const obstacles = [...house.occluders, ...Array.from(house.devices.values(), (r) => r.children[0]!)];
  let yaw = 0.21,
    pitch = 0.042,
    dist = 1.58,
    heading = yaw + Math.PI;
  let paused = args.has('time') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let roaming = false;
  function configure() {
    const setting = layer.value;
    const clayMode = setting === 'mass',
      frame = setting === 'shell';
    walk.disabled = setting === 'air' || frame;
    if (walk.disabled && view.value === 'walk') view.value = setting === 'air' ? 'sea' : 'plan';
    roaming = view.value === 'walk';
    inputs.clear();
    orbit.enabled = !roaming;
    mass.visible = clayMode;
    station.visible = !clayMode && setting !== 'air';
    for (const child of station.children) child.visible = !frame || roof.has(child.name);
    for (const o of effects) o.visible = !frame;
    for (const l of lamps) l.visible = !frame && !clayMode;
    environment.visible = !clayMode && !frame;
    world.background = environment.visible ? null : groundColor;
    world.overrideMaterial = frame ? clay : null;
    actor.root.visible = roaming || (!frame && setting !== 'air' && view.value !== 'hearth');
    const [, from, to, fov] = views[view.value]!;
    eye.position.set(...from);
    eye.fov = fov;
    eye.updateProjectionMatrix();
    orbit.target.set(...to);
    orbit.update();
    yaw = 0.21;
    pitch = 0.042;
    dist = 1.58;
    heading = yaw + Math.PI;
    Object.assign(feet, createLastLightMovementState());
    help.textContent = roaming
      ? 'WASD 行走　·　拖动转向　·　滚轮调距离　·　巡览不写入存档，交互请进入正式游戏'
      : '拖动旋转　·　滚轮缩放　·　右键平移　·　选择步行可试走灰模或完整场景';
    pause.textContent = paused ? '播放动态' : '暂停动态';
    const url = new URL(location.href);
    url.searchParams.set('view', view.value);
    url.searchParams.set('layer', setting);
    history.replaceState(null, '', url);
  }
  layer.onchange = view.onchange = configure;
  walk.onclick = () => {
    view.value = 'walk';
    configure();
  };
  document.getElementById('reset')!.onclick = configure;
  pause.onclick = () => {
    paused = !paused;
    pause.textContent = paused ? '播放动态' : '暂停动态';
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (roaming) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!roaming || !e.buttons) return;
    yaw -= e.movementX * 0.005;
    pitch = T.MathUtils.clamp(pitch - e.movementY * 0.004, -0.83, 0.55);
  });
  canvas.addEventListener('wheel', (e) => {
    if (roaming) dist = T.MathUtils.clamp(dist + 0.002 * e.deltaY, 1.12, 3.3);
  });
  window.addEventListener('keydown', (e) => inputs.add(e.code));
  window.addEventListener('keyup', (e) => inputs.delete(e.code));
  window.addEventListener('blur', () => inputs.clear());
  const key = (k: string) => Number(inputs.has('Key' + k));
  function tick(dt: number) {
    if (!paused) clock.value += dt;
    const t = clock.value;
    city();
    house.update(state, paused ? 0 : dt);
    flame.intensity = firelight(t);
    const { x, z } = feet;
    if (roaming)
      stepLastLightMovement(
        feet,
        { x: key('D') - key('A'), y: key('S') - key('W') },
        dt * 1000,
        LAST_LIGHT_WORLD_WALK_SPEED,
        yaw,
      );
    const travel = Math.hypot(x - feet.x, z - feet.z);
    if (travel > 1e-6) heading = feet.facing;
    actor.root.position.copy(feet);
    actor.root.rotation.y +=
      Math.atan2(Math.sin(heading - actor.root.rotation.y), Math.cos(heading - actor.root.rotation.y)) *
      (roaming ? 1 - Math.exp(-15 * dt) : 1);
    actor.pose(t, paused && !travel ? 0 : dt, travel, 0);
    if (roaming) {
      const from = v(feet.x, feet.y + 1.51, feet.z);
      const back = v(0.34 * dist, 0.065 - dist * Math.sin(pitch), dist * Math.cos(pitch)).applyAxisAngle(
        T.Object3D.DEFAULT_UP,
        yaw,
      );
      const reach = back.length();
      ray.set(from, back.normalize());
      ray.far = reach + 0.13;
      const hit = ray.intersectObjects(mass.visible ? [mass] : obstacles, true)[0];
      eye.position.copy(from).addScaledVector(back, hit ? Math.max(0.16, hit.distance - 0.14) : reach);
      eye.rotation.set(pitch, yaw, 0, 'YXZ');
    } else orbit.update();
    if (environment.visible) film.render(world, eye);
    else renderer.render(world, eye);
    canvas.dataset.route = feet.route;
    canvas.dataset.keeper = actor.version;
  }
  host.replaceChildren(canvas);
  configure();
  let previous = performance.now();
  function loop(now: number) {
    tick(Math.max(0, Math.min(0.1, (now - previous) / 1000)));
    previous = now;
    requestAnimationFrame(loop);
  }
  loop(previous);
}
