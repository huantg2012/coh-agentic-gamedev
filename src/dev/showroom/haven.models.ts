import * as T from 'three';
import { keeper } from '@/systems/haven/keeper';
import { keeperAsset } from '@/systems/haven/keeper-model';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { pumpingHouse } from '@/systems/haven/station';
import { drownedCity } from '@/systems/haven/drowned-city';
import { Foundry } from '@/systems/haven/forge';
import { meshes, type Registry, type Exhibit } from './catalog';

const names: Record<string, string> = {
  core: '泵站核心',
  storage: '储藏柜',
  purifier: '净化装置',
  offering: '供奉台',
  growth: '蜕变仪',
  rest: '休息处',
  furnace: '火炉',
  rift: '裂隙入口',
  'supply-crate': '补给箱',
  'supply-can': '储罐',
  'shelf-west': '西侧货架',
  'shelf-east': '东侧货架',
  'shelf-middle': '中央货架',
  'pier-east': '东柱',
  'pier-middle': '中柱',
  'pier-under-west': '西侧底柱',
  'pier-under-middle': '中央底柱',
  'pier-under-east': '东侧底柱',
  deck: '甲板构架',
  compass: '泵井检修盖',
  arcade: '桥下工棚',
  vault: '东廊起重架',
  workshop: '东廊工坊',
  pennants: '吊钩与残布',
  balustrade: '栏杆与缆绳',
  stair: '修补石阶',
  'tide-gate': '潮钟与双闸',
  floor: '踏面',
  substructure: '底层支架',
  shell: '泵站外壳',
  sky: '沉城天幕',
  tide: '潮面',
  ruins: '淹没城区',
  inverted: '倒悬构件',
  windows: '塔楼窗格',
  bones: '潮汐机骸',
  debris: '漂浮残片',
};

// Sample the existing dev instance once. This allows repeatable scrubbing without
// attempting to run the game's stateful stride integrator backwards.
function keeperSamples(actor: ReturnType<typeof keeper>) {
  const dt = 1 / 30;
  const nodes: T.Object3D[] = [];
  actor.root.traverse((node) => {
    if (node instanceof T.Group) nodes.push(node);
  });
  const bind = nodes.map((n) => ({ position: n.position.clone(), quaternion: n.quaternion.clone() }));
  function sample(name: string, seconds: number, speed: number, sit: (time: number) => number) {
    const times = Array.from({ length: seconds * 30 + 1 }, (_, i) => i * dt);
    const frames = nodes.map(() => ({ position: [] as number[], quaternion: [] as number[] }));
    // Warm up with one full gait cycle, then include both ends of the clip.
    for (let i = 0; i < 40; i++) actor.pose(0, dt, speed * dt, 0);
    for (const time of times) {
      actor.pose(time, dt, speed * dt, sit(time));
      nodes.forEach((n, i) => {
        const f = frames[i]!;
        n.position.toArray(f.position, f.position.length);
        n.quaternion.toArray(f.quaternion, f.quaternion.length);
      });
    }
    const tracks: T.KeyframeTrack[] = [];
    nodes.forEach((n, i) => {
      const initial = bind[i]!,
        f = frames[i]!;
      for (const key of ['position', 'quaternion'] as const) {
        const base = initial[key].toArray();
        if (!f[key].some((v, k) => Math.abs(v - base[k % base.length]!) > 1e-7)) continue;
        const Track = key === 'position' ? T.VectorKeyframeTrack : T.QuaternionKeyframeTrack;
        tracks.push(new Track(n.uuid + '.' + key, times, f[key]));
      }
      n.position.copy(initial.position);
      n.quaternion.copy(initial.quaternion);
    });
    return new T.AnimationClip(name, seconds, tracks);
  }
  const smooth = T.MathUtils.smoothstep;
  return [
    sample('待机', 3, 0, () => 0),
    sample('慢走', 4, 1, () => 0),
    sample('坐下与起身', 4, 0, (t) => smooth(t, 0.25, 1.25) - smooth(t, 2.4, 3.55)),
    sample('跑步', 88 / 30, 2.8, () => 0),
  ];
}

export default function haven({ add, assets }: Registry) {
  const f = new Foundry(),
    clock = { value: 0 };
  const character = keeper(new T.Scene(), f);
  let samples: T.AnimationClip[] | undefined;
  const source = 'src/systems/haven/keeper.ts';
  const released = assets.get(keeperAsset);
  if (released) {
    // The raw file has its own player. Give the character a separate skeleton.
    const root = clone(released.root);
    const clips = released.clips;
    const mixer = new T.AnimationMixer(root);
    const idle = T.AnimationClip.findByName(clips, '持灯待机');
    if (idle) mixer.clipAction(idle).play();
    mixer.setTime(0);
    add({
      id: 'keeper',
      name: '守灯人',
      source: 'public/' + keeperAsset,
      context: '净化点 · 潮痕 V3',
      group: '角色',
      roots: [root],
      motion: { root, clips },
      tick: (t) => mixer.setTime(t),
    });
  }
  const fallbackContext = '净化点 · 备用模型';
  add({
    id: released ? 'keeper-legacy' : 'keeper',
    name: released ? '守灯人（旧版）' : '守灯人',
    source,
    context: fallbackContext,
    group: '角色',
    workshopType: released ? '已归档' : undefined,
    roots: [character.root],
    motion: {
      root: character.root,
      get clips() {
        return (samples ??= keeperSamples(character));
      },
    },
    tick: (time, dt) => character.pose(time, dt, 0, 0),
  });
  const equipment: Record<string, string> = {
    lantern: '守灯人提灯',
    tool: '随身工具',
    coat: '拼接外套',
    hood: '防护面罩',
    pack: '背负装置',
    infection: '污染指示器',
  };
  const labels: Record<string, string> = { ...equipment, chest: '上身', head: '头部' };
  character.root.name = '守灯人';
  for (const [key, part] of Object.entries(character.parts)) {
    part.name = labels[key] ?? key;
    if (key === 'chest' || key === 'head') continue;
    add({
      id: 'keeper-' + key,
      name: part.name,
      source,
      context: fallbackContext,
      group: '装备',
      workshopType: released ? '已归档' : undefined,
      roots: [part],
    });
  }
  const context = '净化点';
  const station = new T.Scene(),
    city = new T.Scene();
  const house = pumpingHouse(station, f, clock);
  const move = drownedCity(city, f, clock);
  const state = {
    moduleHealth: { core: 1, storage: 1, purifier: 1 },
    thickenLevel: 0,
    offeringCharge: 0.5,
    growthLevels: {},
  } as Parameters<typeof house.update>[0];
  function list(scene: T.Scene, file: string, tick: Exhibit['tick']) {
    const groups = new Map<string, T.Object3D[]>();
    scene.children.forEach((root, i) => {
      if (!meshes([root]).length) return;
      const id = root.name || 'part-' + i;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id)!.push(root);
    });
    const source = 'src/systems/haven/' + file + '.ts';
    add({
      id: file,
      name: file === 'station' ? '净化点 · 潮钟泵堂' : '沉城全景',
      context,
      source,
      group: '环境',
      roots: [...groups.values()].flat().filter((r) => r.name !== 'sky'),
      tick,
      pitch: 0.54,
    });
    for (const [key, roots] of groups) {
      // Wind and mist belong to the full level. They have no standalone solid surface.
      if (key === 'salt-wind') continue;
      add({
        id: file + '/' + key,
        name: names[key] ?? key,
        pitch: key === 'sky' ? -0.31 : undefined,
        group: house.devices.has(key) ? '装置' : '环境',
        source,
        context,
        roots,
        tick,
      });
    }
  }
  house.devices.forEach((model, id) => {
    model.name = id;
  });
  list(station, 'station', (t, dt) => {
    clock.value = t;
    house.update(state, dt);
  });
  list(city, 'drowned-city', (t) => {
    clock.value = t;
    move();
  });
}
