import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadRemnants } from '@/systems/crystal/models';
import { GAME_CONSTANTS } from '@/config/constants';
import { createPresentationFrame, type RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { RiftGenerationClient } from '@/generation/rift-generation-client';
import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
import type { GeneratedRiftLayout } from '@/generation/types';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { hydrateR100MasterWorld, type R100NativeWorldData } from '@/generation/world-study/r100-native-data';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { isPollutionGrade } from '@/generation/world-study/pollution-grade';
import { glowTexture, remnant } from '@/systems/crystal/actors';
import { findTerrainSafeVolumeSeat } from '@/generation/terrain-safe-volume-seat';
import type { RiftDevRuntimeContext } from '@/scenes/rift-scene';
import { aabbPixelRect } from '@/systems/contamination-host-live';
import { Colonies } from '@/systems/crystal/colonies';
import { crystalFloors } from '@/systems/rift-host-manifest';
import { TileGrid } from '@/systems/tile-grid';
import {
  createVolumePresenceFrame,
  updateVolumePresenceFrame,
  type VolumePresenceInput,
} from '@/systems/volume-presence';
import { CrystalControls } from '@/systems/crystal/controls';
import { Hands, landmarks, keeperEyeHeight } from '@/systems/crystal/equipment';
import { growForest } from '@/systems/crystal/forest';
import { Haze } from '@/systems/crystal/haze';
import { walkableBed } from './grove-blockout';
import './grove-study.css';

type XYZ = [number, number, number];
type Shot = [string, XYZ, XYZ];
const starts: Record<string, string> = {
  routes: 'plan',
  blockout: 'plan',
  layout: 'plan',
  architecture: 'hollow',
  surface: 'fibres',
  districts: 'grove',
  exterior: 'sky',
  animation: 'keeper',
  review: 'spawn',
};

// Build an undamaged, non-interactive snapshot of the live host seats. The
// 32px host grid differs from the 8px walking grid. Use the production floor
// clipping and density functions so a colony cannot grow over a void.
function previewColonies(
  native: R100NativeWorldData,
  layout: GeneratedRiftLayout,
  views: Record<string, Shot>,
) {
  const population = native.crystalPopulation!;
  const severe = native.definition.grade === 'severe';
  const grid = new TileGrid(native.hostTileMap);
  const isWalkableFloor = (col: number, row: number) => grid.isWalkable(col, row);
  const center = (col: number, row: number) => ({
    x: (col + 0.5) * grid.tileSize,
    y: (row + 0.5) * grid.tileSize,
  });
  const subjects: { id: string; position: { x: number; y: number } }[] = [];
  const tiles = new Map<string, { x: number; y: number }[]>();
  const volumes = new Map<
    string,
    { frame: ReturnType<typeof createVolumePresenceFrame>; input: VolumePresenceInput }
  >();
  const { paintFloors, corridorAabbs } = layout.contaminationPins;
  let i = 0,
    j = 0;
  for (const form of layout.contaminationDraw.forms) {
    if (form.portfolio === 'bing') {
      const pin = paintFloors[i++]!;
      const id = 'ENM_BING_' + String(i).padStart(2, '0');
      const position = center(pin.floorCol, pin.floorRow);
      const floors = crystalFloors(pin.floorCol, pin.floorRow, grid);
      tiles.set(
        id,
        floors.map(({ col, row }) => center(col, row)),
      );
      subjects.push({ id, position });
      // Look across the shoreline of the larger colonies. The last three
      // seats keep a close view of the same species for the surface study.
      const across = severe && i <= 3;
      views[i === 1 ? 'colony' : 'colony' + i] = [
        population[id]!.name,
        across
          ? [position.x + (i === 1 ? 0 : 115), 35, position.y + (i === 1 ? 124 : i === 2 ? -42 : -68)]
          : [position.x - 59, 37, position.y + 46],
        [position.x, across ? 10 : 5, position.y],
      ];
    } else if (form.portfolio === 'ding') {
      const box = findTerrainSafeVolumeSeat(corridorAabbs.slice(j, j + 1), isWalkableFloor);
      const id = 'ENM_DING_' + String(++j).padStart(2, '0');
      if (!box) continue;
      const position = center(box.coreCol, box.coreRow);
      subjects.push({ id, position });
      volumes.set(id, {
        frame: createVolumePresenceFrame(),
        input: {
          substrate: form.substrate,
          coverage: form.coverage,
          elapsedMs: 0,
          rect: aabbPixelRect(box, grid.tileSize),
          active: true,
          crystal: true,
          isWalkableFloor,
        },
      });
      const kind = population[id]!.id;
      views[j === 1 ? 'volume' : 'volume' + j] = [
        population[id]!.name,
        severe && kind === 'Veil'
          ? [position.x, 30, position.y - 108]
          : severe && kind === 'Brume'
            ? [position.x - 50, 33, position.y - 113]
            : [position.x - 79, 29, position.y + 35],
        [position.x, severe ? 17 : 15, position.y],
      ];
    }
  }
  const hosts = {
    getSubjects: () => subjects,
    getToolVisualControl: () => undefined,
    getColonyTiles: (id: string) => tiles.get(id),
    getVolumePresenceFrame: (id: string) => volumes.get(id)?.frame,
  };
  const context = {
    crystal: { hosts, range: () => 520 },
    visibilityAt: () => 1,
  } as unknown as RiftDevRuntimeContext;
  const scene = new T.Scene(),
    colonies = new Colonies(scene, context, population, native.definition.grade);
  const fields = Array.from(volumes.values());
  return {
    scene,
    update(frame: ReturnType<typeof createPresentationFrame>, time: number) {
      for (const field of fields) {
        field.input.elapsedMs = time * 1000;
        updateVolumePresenceFrame(field.frame, field.input);
      }
      colonies.update(frame, time);
    },
    dispose: () => colonies.dispose(),
  };
}

export async function groveStudy() {
  const args = new URLSearchParams(location.search),
    stage = args.get('stage') ?? 'review';
  const requestedGrade = args.get('grade');
  const grade = isPollutionGrade(requestedGrade) ? requestedGrade : 'low';
  const back = new URLSearchParams(args.get('return') ?? '');
  back.set('study', 'workshop');
  back.set('model', 'grove');
  back.set('stage', stage);
  document.title = '晶化林床 · 失声潮林 · 整关巡览';
  document.body.className = 'grove-study';
  document.body.innerHTML = `<header><a>‹　建模工坊</a><b>晶化林床　/　失声潮林</b>
    <select aria-label="分层" disabled><option value="full">完整场景</option><option value="mass">行走灰模</option><option value="shell">林床结构</option><option value="air">天幕与远景</option></select>
    <select aria-label="机位" disabled></select>
    <select aria-label="污染等级" disabled><option value="low">低污染</option><option value="medium">中污染</option><option value="severe">重污染</option></select>
    <button id="walk" disabled>从出生点步行</button><button id="pause" disabled>暂停动态</button><button id="reset" disabled>重置机位</button></header>
    <section><span>正在生成晶化林床…</span></section><footer></footer>`;
  document.querySelector('a')!.href = '?' + back;
  const host = document.querySelector('section')!,
    help = document.querySelector('footer')!;
  const layer = document.querySelectorAll('select')[0]!,
    view = document.querySelectorAll('select')[1]!,
    grades = document.querySelectorAll('select')[2]!;
  grades.value = grade;
  const pause = document.querySelector<HTMLButtonElement>('#pause')!,
    walk = document.querySelector<HTMLButtonElement>('#walk')!,
    reset = document.querySelector<HTMLButtonElement>('#reset')!;

  // Use the production worker but never create a gameplay scene, start a
  // mission or attach to a save slot. Everything below owns its own frame.
  const events = new AbortController();
  const { signal } = events;
  window.addEventListener(
    'pagehide',
    (e) => {
      if (!e.persisted) events.abort();
    },
    { signal },
  );
  const [wire, models] = await Promise.all([
    new RiftGenerationClient().generate(
      { kind: 'departure', generation: createR100ProductionRecipe('crystal-fibre', 156, grade) },
      signal,
    ),
    loadRemnants(signal),
  ]).catch((error) => {
    host.textContent = '晶化林床加载失败，请刷新后重试。';
    throw error;
  });
  if (signal.aborted) return;
  const { layout, world } = hydrateRiftGeneration(wire);
  const native = world?.native;
  if (!native?.crystalSpace) throw new Error('缺少晶化林床地形');
  const map = hydrateR100MasterWorld(native, layout);
  const collision = nativeBodyCollision(native, layout);
  const {
    spawnPoint: spawn,
    extractionPoint: { position: exit },
  } = layout;
  const { cols, rows, tileSize } = layout.tileMap;
  const cx = (cols * tileSize) / 2,
    cz = (rows * tileSize) / 2;
  const nearSpawn = (a: { x: number; y: number }) => Math.hypot(a.x - spawn.x, a.y - spawn.y);
  const fibres = native.searchSites!.map((s) => s.position).sort((a, b) => nearSpawn(a) - nearSpawn(b))[0]!;
  const views: Record<string, Shot> = {
    spawn: ['出生点', [spawn.x, keeperEyeHeight, spawn.y], [spawn.x + 204, 39, spawn.y - 1]],
    plan: ['鸟瞰', [cx, cx * 1.24, cz + cx * 0.91], [cx, 0, cz]],
    fibres: ['薪柴堆 · 断纤晶结', [fibres.x - 33, 24, fibres.y + 25.6], [fibres.x, 9, fibres.y]],
    hollow: ['空洞', [187, 60, 759], [407, 102, 639]],
    grove: ['鲸肋林', [1103, 88, 692], [788, 195, 692]],
    edge: ['林缘', [402, 35, 882], [420, 91, 1060]],
    exit: [
      '撤离点',
      grade === 'severe' ? [exit.x - 18, 38, exit.y + 96] : [exit.x + 19, 38, exit.y - 96],
      [exit.x, 36, exit.y],
    ],
    sky: ['天幕', [cx, 183, cz], [cx + 420, 374, cz + 192]],
    walk: ['步行', [spawn.x, keeperEyeHeight, spawn.y], [spawn.x + 100, keeperEyeHeight - 13, spawn.y]],
  };
  if (grade !== 'low') {
    const nearest = [...native.crystalSpace.hollows].sort(
      (a, b) => Math.hypot(a.x - spawn.x, a.z - spawn.y) - Math.hypot(b.x - spawn.x, b.z - spawn.y),
    )[0]!;
    const { x, z, height } = nearest;
    views.hollow = ['空洞', [x - 178, 47, z + 74], [x, height * 0.49, z]];
    views.grove =
      grade === 'medium'
        ? ['鲸肋林', [1081, 119, 191], [808, 141, 348]]
        : ['鲸肋林', [1362, 150, 582], [1089, 148, 424]];
    views.edge = ['林缘', [spawn.x + 78, 33, spawn.y + 26], [spawn.x - 104, 86, spawn.y - 67]];
  }

  const scene = new T.Scene(),
    forestScene = new T.Scene(),
    props = new T.Scene();
  const forest = growForest(forestScene, map);
  for (const model of Object.values(forest.models)) {
    const sight = forest.sights.get(model.id);
    if (!sight) continue;
    const { x, y, z, angle, size, vertical } = sight;
    const distance =
      size *
      (model.distant
        ? model.id === 'pump'
          ? 127
          : 195
        : model.id === 'ruler'
          ? 49
          : model.id === 'seam'
            ? 31
            : model.id === 'stump'
              ? 34
              : 16);
    const centre =
      y +
      vertical *
        (model.distant
          ? model.id === 'pump'
            ? 95
            : 102
          : model.id === 'ruler'
            ? 23
            : model.id === 'stump'
              ? 14
              : 3);
    const a = angle + (model.distant ? 0.14 : 0.32);
    views[model.id] = [
      model.label,
      [
        x + distance * Math.sin(a),
        centre + distance * (model.distant ? 0.1 : ['steps', 'seam'].includes(model.id) ? 0.79 : 0.28),
        z + distance * Math.cos(a),
      ],
      [x, centre, z],
    ];
  }
  const feet = { ...spawn },
    frame = createPresentationFrame(),
    texture = glowTexture();
  frame.piles = (native.searchSites ?? []).map(({ nodeId, position }) => ({
    id: nodeId,
    position,
    collected: false,
    visibility: 1,
    searching: false,
    targeted: false,
    progress: 0,
  }));
  frame.player.weaponDefinitionId = 'crowbar_plain';
  frame.exit.position = exit;
  const updateProps = landmarks(props, frame, texture);
  const hands = new Hands(models);
  const residents = layout.enemySpawns.map(({ id, spawn, facing, type }) => {
    const row = native.crystalPopulation![id]!;
    const rig = remnant(models, row.id, texture, parseInt(row.crystal, 16), grade, hands.scene.environment);
    const size = layout.tileMap.tileSize,
      x = (spawn.col + 0.5) * size,
      z = (spawn.row + 0.5) * size,
      angle = T.MathUtils.degToRad(facing);
    const idle: RiftPresentationEnemy = {
      id,
      position: { x, y: z },
      velocity: { x: 0, y: 0 },
      facing: angle,
      activity: { phase: 'active', progress: 0 },
      attack: { phase: 'idle', progress: 0 },
      visibility: 1,
      substrate: row.substrate,
      coverage: type,
      state: 'idle',
      hp: 1,
    };
    const main = row.kind === 'animal' ? 'beast' : 'keeper';
    const key = views[main] ? id : main;
    // Leave the back inlay in silhouette against the opening between roots.
    const side = row.id === 'Hound' ? angle + Math.PI / 3 : angle;
    views[key] = [
      row.name + (key === id ? ' · ' + id.slice(-2) : ''),
      row.id === 'Hound'
        ? [x + 44 * Math.cos(side), 15, z + 44 * Math.sin(side)]
        : [x + 55 * Math.cos(angle), 23, z + 55 * Math.sin(angle) + 15],
      [x, row.id === 'Hound' ? 10 : 15, z],
    ];
    props.add(rig.root);
    return { rig, idle };
  });
  const patches = previewColonies(native, layout, views);
  const bed = walkableBed(layout);
  const clay = new T.MeshStandardMaterial({ color: 0xc8bda5, roughness: 0.83, side: T.DoubleSide });
  const origin = new T.Mesh(
    new T.CapsuleGeometry(8, keeperEyeHeight - 16, 5, 12),
    new T.MeshStandardMaterial({ color: 0xc98552 }),
  );
  origin.position.set(spawn.x, keeperEyeHeight / 2, spawn.y);
  const sun = new T.DirectionalLight(0xc5d8e2, 2.04),
    sky = new T.HemisphereLight(0x86cabc, 0x985337, 0.68);
  const glow = new T.PointLight(0xffc581, 410, 144, 1.46);
  const fog = new T.FogExp2(0x304953, 0.0022);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.25;
  sun.shadow.bias = -0.00034;
  scene.add(forestScene, props, patches.scene, bed, origin, sun, sun.target, sky, glow);
  const backdrop = new T.Color(0x213033);
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const canvas = renderer.domElement;
  renderer.setSize(1440, 960, false);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.autoClear = false;
  const eye = new T.PerspectiveCamera(69, 1.5, 0.55, 920);
  const haze = new Haze(renderer, eye, hands);
  const orbit = new OrbitControls(eye, canvas);
  orbit.minDistance = 4;
  orbit.maxDistance = 2300;
  orbit.maxPolarAngle = Math.PI * 0.79;
  const keys = new Set<string>();
  const effects: T.Object3D[] = [];
  props.traverse((o) => {
    if (o instanceof T.Sprite || o instanceof T.Light) effects.push(o);
  });
  const originals = new Map<T.Mesh, T.Material | T.Material[]>();
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o !== forest.dome && o !== origin && o !== bed) originals.set(o, o.material);
  });
  const terrainClay = new T.MeshStandardMaterial({ color: 0x6d797a, roughness: 0.91, side: T.DoubleSide });
  const stageLayer = ['routes', 'blockout', 'layout'].includes(stage)
    ? 'mass'
    : stage === 'architecture'
      ? 'shell'
      : stage === 'exterior'
        ? 'air'
        : 'full';
  layer.value = args.get('layer') ?? stageLayer;
  if (!layer.value) layer.value = stageLayer;
  for (const [id, [label]] of Object.entries(views)) view.add(new Option(label, id));
  const requestedView = args.get('view');
  view.value = requestedView === 'camp' ? 'fibres' : (requestedView ?? starts[stage] ?? 'spawn');
  if (!view.value) view.value = layer.value === 'air' ? 'sky' : 'spawn';
  for (const control of [layer, view, grades, walk, pause, reset]) control.disabled = false;
  let paused = args.has('time') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = T.MathUtils.clamp(Number(args.get('time')) || 0, 0, 86400);
  let roaming = false,
    full = false,
    air = false,
    plan = false,
    angle = 0,
    step = 0;
  let dirty = true;
  const controls = new CrystalControls(
    canvas,
    () => roaming,
    native.crystalSpace,
    () => feet,
  );
  const inputs = { x: 0, y: 0 };
  const motion = { x: 0, y: 0, velocityX: 0, velocityY: 0, collided: false };
  const key = (code: string) => Number(keys.has(code));
  const clear = () => {
    keys.clear();
    controls.release();
  };
  const syncUrl = () => {
    const url = new URL(location.href);
    url.searchParams.set('view', view.value);
    url.searchParams.set('layer', layer.value);
    url.searchParams.set('grade', grade);
    if (paused) url.searchParams.set('time', t.toFixed(3));
    else url.searchParams.delete('time');
    history.replaceState(null, '', url);
    pause.textContent = paused ? '播放动态' : '暂停动态';
  };
  const configure = () => {
    const mode = layer.value,
      mass = mode === 'mass',
      shell = mode === 'shell';
    clear();
    full = mode === 'full';
    air = mode === 'air';
    walk.disabled = air || shell;
    const walkOption = view.querySelector<HTMLOptionElement>('[value="walk"]')!;
    walkOption.disabled = walk.disabled;
    if (walk.disabled && view.value === 'walk') view.value = air ? 'sky' : 'hollow';
    view.querySelector<HTMLOptionElement>('[value="plan"]')!.disabled = air;
    if (air && view.value === 'plan') view.value = 'sky';
    roaming = view.value === 'walk';
    plan = view.value === 'plan';
    angle = step = 0;
    controls.pitch = -0.13;
    feet.x = spawn.x;
    feet.y = spawn.y;
    orbit.enabled = !roaming;
    const [, from, to] = views[view.value]!;
    eye.position.set(...from);
    eye.far = plan || shell || mass ? 4200 : 920;
    eye.fov = plan ? 56 : 69;
    eye.updateProjectionMatrix();
    orbit.target.set(...to);
    orbit.update();
    props.visible = !air;
    patches.scene.visible = full && !plan;
    origin.visible = mass && !roaming;
    bed.visible = mass;
    const plain = mass || shell;
    scene.background = plain ? backdrop : null;
    scene.fog = mass && plan ? null : fog;
    for (const [mesh, material] of originals) {
      mesh.material = plain ? (mesh === forest.bed ? terrainClay : clay) : material;
    }
    for (const effect of effects) effect.visible = !plain;
    hands.scene.visible = roaming;
    for (const o of forestScene.children) {
      if (air && ['span', 'breach', 'pump'].includes(view.value)) {
        o.visible =
          o === forest.dome || o === forest.bed || ['ford/span', 'ford/breach', 'ford/pump'].includes(o.name);
        continue;
      }
      if (o === forest.drift.cloud) {
        o.visible = full && !plan;
        continue;
      }
      const small =
        o.name === 'stone' ||
        o.name === 'grass' ||
        (o.name.startsWith('ford/') && !['ford/span', 'ford/breach', 'ford/pump'].includes(o.name));
      const sky = o === forest.dome;
      const rib = o instanceof T.InstancedMesh;
      const hollow = forest.hollowParts.includes(o);
      o.visible = mass
        ? !sky && o !== forest.bed && !rib && (!hollow || o.name === 'crystal-absence')
        : shell
          ? !sky && !small
          : air
            ? sky || (rib && !small)
            : true;
    }
    sky.intensity = plain ? 1.71 : 0.88;
    sky.color.setHex(plain ? 0xd5e4f8 : 0x86cabc);
    sky.groundColor.setHex(plain ? 0x978770 : 0x985337);
    glow.visible = full && !plan;
    sun.color.setHex(plain ? 0xffecd7 : 0xc5d8e2);
    const radius = plan ? 1190 : roaming ? 155 : 310;
    Object.assign(sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 1,
      far: 4 * radius + 100,
    });
    sun.shadow.camera.updateProjectionMatrix();
    help.textContent = roaming
      ? 'WASD 行走　·　单击锁定视角　·　右键拖动或方向键转向　·　Esc 释放　·　巡览不写入存档'
      : '拖动旋转　·　滚轮缩放　·　右键平移　·　' +
        grades.selectedOptions[0]!.text +
        '林床　·　' +
        (mass ? '铜色人形标记出生点，缺口与阻挡沿用正式地图' : '巡览不触发战斗或搜寻');
    syncUrl();
    dirty = true;
  };
  grades.onchange = () => {
    const url = new URL(location.href);
    url.searchParams.set('grade', grades.value);
    location.assign(url);
  };
  layer.onchange = () => {
    if (layer.value === 'air') view.value = 'sky';
    else if (view.value === 'sky' && layer.value !== 'full')
      view.value = layer.value === 'mass' ? 'plan' : 'hollow';
    configure();
  };
  view.onchange = reset.onclick = configure;
  walk.onclick = () => {
    view.value = 'walk';
    configure();
  };
  pause.onclick = () => {
    paused = !paused;
    dirty = true;
    syncUrl();
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (roaming) keys.add(e.code);
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  window.addEventListener('blur', clear, { signal });
  orbit.addEventListener('change', () => {
    dirty = true;
  });

  function draw(dt: number) {
    if (!paused) t += dt;
    let travel = 0;
    if (roaming) {
      inputs.x = key('KeyD') - key('KeyA');
      inputs.y = key('KeyS') - key('KeyW');
      const speed = GAME_CONSTANTS.PLAYER.SPEED / Math.max(1, Math.hypot(inputs.x, inputs.y));
      inputs.x *= speed;
      inputs.y *= speed;
      angle = controls.move(inputs, angle, dt * 1000);
      const half = GAME_CONSTANTS.PLAYER.BODY_SIZE / 2;
      collision.resolveMotion(feet, half, half, inputs.x * dt, inputs.y * dt, inputs, motion);
      travel = Math.hypot(motion.x - feet.x, motion.y - feet.y);
      step += travel * 0.135;
      feet.x = motion.x;
      feet.y = motion.y;
      eye.position.set(feet.x, keeperEyeHeight, feet.y);
      eye.rotation.set(controls.pitch, -Math.PI / 2 - angle, 0, 'YXZ');
      canvas.dataset.position = Math.round(feet.x) + ',' + Math.round(feet.y);
    } else orbit.update();
    if (paused && !dirty && !roaming) return;
    dirty = false;
    const { x, z } = eye.position;
    forest.dome.position.copy(eye.position);
    const edge = forest.update(x, z, t, roaming && full);
    const cx = roaming ? x : orbit.target.x,
      cz = roaming ? z : orbit.target.z;
    const lightScale = plan ? 8 : 1;
    sun.target.position.set(cx, 0, cz);
    sun.position.set(cx + 125 * lightScale, 208 * lightScale, cz - 83 * lightScale);
    glow.position.set(x + 6, 21, z - 8);
    glow.intensity = 415 + 18 * Math.sin(t * 8);
    fog.density = plan ? 0.00037 : roaming ? 0.00271 + 0.005 * edge * edge : air ? 0.0028 : 0.00241;
    fog.color.setRGB(0.029 + edge * 0.019, 0.063 + edge * 0.042, 0.077 + edge * 0.027);
    frame.elapsedMs = t * 1000;
    frame.player.position.x = x;
    frame.player.position.y = z;
    if (patches.scene.visible) patches.update(frame, t);
    updateProps(frame, t, visible);
    for (const { rig, idle } of residents) rig.pose(idle, t, false, 1);
    if (!full) for (const effect of effects) effect.visible = false;
    if ((full || air) && !plan) {
      if (roaming) hands.update(frame, step, Math.min(1, travel / Math.max(0.001, 72 * dt)));
      haze.render(renderer, scene, eye, t, roaming ? 181 : air ? 385 : 345, 0, roaming ? edge : edge * 0.31);
    } else {
      if (canvas.width !== 1440) renderer.setSize(1440, 960, false);
      renderer.clear();
      renderer.render(scene, eye);
    }
    canvas.dataset.view = view.value;
    canvas.dataset.layer = layer.value;
    canvas.dataset.grade = grade;
    canvas.dataset.time = t.toFixed(3);
  }
  const visible = () => 1;
  host.replaceChildren(canvas);
  configure();
  let last = performance.now(),
    raf = 0;
  const loop = (now: number) => {
    draw(T.MathUtils.clamp((now - last) * 0.001, 0, 0.08));
    last = now;
    raf = requestAnimationFrame(loop);
  };
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(raf);
      controls.destroy();
      orbit.dispose();
      patches.dispose();
      haze.dispose();
      for (const root of [scene, hands.scene])
        root.traverse((o) => {
          if (o instanceof T.InstancedMesh) o.dispose();
          if (o instanceof T.SkinnedMesh) o.skeleton.dispose();
        });
      hands.scene.environment?.dispose();
      texture.dispose();
      sun.shadow.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  loop(last);
}
