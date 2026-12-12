import * as T from 'three';
import { keeper } from '@/systems/haven/keeper';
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
  floor: '踏面',
  substructure: '底层支架',
  shell: '泵站外壳',
  sky: '沉城天幕',
  tide: '潮面',
  ruins: '淹没城区',
  inverted: '倒悬城区',
  windows: '楼群窗格',
  bones: '潮汐机骸',
  debris: '悬浮残片',
};

export default function haven({ add }: Registry) {
  const f = new Foundry(),
    clock = { value: 0 };
  const character = keeper(new T.Scene(), f);
  const source = 'src/systems/haven/keeper.ts';
  const context = '净化点';
  add({
    id: 'keeper',
    name: '守灯人',
    source,
    context,
    group: '角色',
    roots: [character.root],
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
    add({ id: 'keeper-' + key, name: part.name, source, context, group: '装备', roots: [part] });
  }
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
      name: file === 'station' ? '泵站全景' : '沉城全景',
      context,
      source,
      group: '环境',
      roots: [...groups.values()].flat().filter((r) => r.name !== 'sky'),
      tick,
      pitch: 0.54,
    });
    for (const [key, roots] of groups) {
      add({
        id: file + '/' + key,
        name: names[key] ?? key,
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
