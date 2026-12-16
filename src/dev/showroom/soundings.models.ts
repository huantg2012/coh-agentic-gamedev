import * as T from 'three';
import { TileType } from '@/types/game-types';
import { growCrystalSpace } from '@/generation/world-study/crystal-space';
import type { GeneratedRiftLayout } from '@/generation/types';
import { raiseBasin } from '@/systems/basin/basin';
import { keeperEyeHeight } from '@/systems/crystal/equipment';
import { glowTexture } from '@/systems/crystal/actors';
import { randomStream } from '@/systems/crystal/forest';
import { Clay } from '@/systems/cinder/craft';
import { berth, nacre } from '@/systems/basin/nacre';
import { valve } from '@/systems/basin/calcium';
import { beachCluster } from '@/systems/basin/beach';
import { fissures } from '@/systems/basin/clefts';
import { foundering } from '@/systems/basin/keel';
import { dividend } from '@/systems/basin/dividend';
import { jetsam, lantern, reliquary } from '@/systems/basin/landmarks';
import { span, veil } from '@/systems/basin/silk';
import type { Exhibit, Registry } from './catalog';

const context = '破膜盆地 · 悬潮船墓';
const source = 'src/systems/basin/';

// A single closed inlet on a small sample of the production walking grid.
// The level tour builds the real map and its full collision field instead.
function inlet(time: T.Uniform<number>) {
  const cols = 41,
    rows = 41,
    tileSize = 8;
  const tiles = Array.from({ length: rows }, (_, z) =>
    Array.from({ length: cols }, (_, x) => {
      const d = Math.hypot(x - 20, z - 20);
      return d < 7.66 + Math.cos(z * 0.62) * 1.32 || d > 18 ? TileType.VOID : TileType.FLOOR;
    }),
  );
  const { space } = growCrystalSpace(
    { seed: 156, tileMap: { cols, rows, tileSize, tiles } } as unknown as GeneratedRiftLayout,
    false,
  );
  const stage = new T.Scene();
  return fissures(
    stage,
    time,
    [space.hollows[0]!],
    156,
    { x: 61, y: 147 },
    nacre('ivory', time),
    nacre('timber', time),
    veil(time, true),
  );
}

export default function soundings({ add }: Registry) {
  const time = new T.Uniform(0);
  const tick = (t: number) => {
    time.value = t;
  };
  const pearl = nacre('ivory', time),
    timber = nacre('timber', time);
  const preview = (
    id: string,
    name: string,
    roots: T.Object3D[],
    file: string,
    options: Partial<Exhibit> = {},
  ) => {
    add({
      id: id ? 'soundings/' + id : 'soundings',
      name,
      roots,
      group: '环境',
      source: source + file + '.ts',
      context,
      previewSeconds: options.tick ? 12 : undefined,
      pitch: 0.19,
      ...options,
    });
  };
  function packet() {
    const group = new T.Group();
    const ship = dividend(156 ^ 0x8ed31);
    berth(group, ship.hull, timber, 'packet/hull');
    berth(
      group,
      ship.lights,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      'packet/lights',
    );
    return group;
  }
  function membrane() {
    const g = new Clay(),
      edge = new Clay();
    span(g, edge, randomStream(136), [-185, 209, 0], [185, 162, 0], -14, 156, 78, true);
    const group = new T.Group();
    berth(group, g.geometry(), veil(time), 'canopy');
    berth(group, edge.geometry(), timber, 'stays');
    return group;
  }
  const wreck = packet(),
    sheet = membrane();
  wreck.rotation.z = -0.331;
  wreck.position.set(-6, 116, 31);
  const banks = new T.Group();
  berth(banks, valve(93, true), pearl, 'mooring', [-214, 0, -24], 1.85, 1.27);
  berth(banks, valve(2001, true), pearl, 'mooring', [211, 0, -28], 1.42, -1.1);
  preview('', '裂隙 · 悬潮船墓', [banks, wreck, sheet], 'basin', { pitch: 0.08, yaw: 0.21, tick });
  preview('packet', '悬船 · 舱室与索具', [packet()], 'dividend', { yaw: 0.49, pitch: 0.097 });
  const bare = foundering(time, 156, false);
  preview('whaler', '覆舟 · 肋架与悬钟', [bare.group], 'keel', {
    tick(t) {
      tick(t);
      bare.tick(t);
    },
    yaw: -1.41,
    pitch: -0.13,
  });
  preview('canopy', '承船膜翼', [membrane()], 'silk', { tick, pitch: 0.075, yaw: -0.22 });
  preview('cleft', '泄口 · 暗水与撕膜', inlet(time), 'clefts', { tick, yaw: -1.41, pitch: 0.27 });
  preview('breaker', '卷浪礁', [new T.Mesh(valve(732, true, 1.11), pearl)], 'calcium', {
    group: '地貌',
    yaw: 1.04,
  });
  const bank = new T.Group();
  for (const kind of [0, 1, 2, 3]) {
    berth(
      bank,
      beachCluster(kind),
      pearl,
      'drift',
      [[0, -4, 3, 0][kind]!, 0, [0, -1, -2, 2][kind]!],
      1,
      kind * 0.43,
    );
  }
  preview('shore', '潮线 · 帽贝与裙藻', [bank], 'beach', { group: '地貌', pitch: 0.48, yaw: 0.38 });
  const texture = glowTexture();
  for (const fan of [true, false]) {
    const state = {
      id: 'cache',
      position: { x: fan ? 0 : 2, y: 0 },
      visibility: 1,
      collected: false,
      searching: false,
      progress: 0,
      targeted: false,
    };
    const item = reliquary(state, texture);
    item.update(state, 0);
    preview(fan ? 'fan' : 'cupped', fan ? '藏薪蚌 · 扇壳' : '藏薪蚌 · 深壳', [item.root], 'landmarks', {
      group: '装置',
      yaw: item.root.rotation.y + 0.27,
      pitch: 0.43,
      tick: (t) => item.update(state, t),
      takes: [
        {
          name: '翻找 · 开壳与取空',
          seconds: 3.2,
          sample(t) {
            item.update(
              { ...state, progress: T.MathUtils.smoothstep(t, 0.35, 2.12), collected: t > 2.12 },
              t,
            );
          },
        },
      ],
    });
  }
  const position = { x: 0, y: 0 };
  const light = lantern({ exit: { position, inRange: false, radius: 0 } }, texture);
  light.update(1, 0);
  preview('exit', '返潮浮灯 · 撤离信标', [light.root], 'landmarks', {
    group: '装置',
    tick: (t) => light.update(1, t),
  });
  for (const kind of ['weapon', 'contaminant'] as const) {
    const item = jetsam();
    item.place({ id: kind, kind, visibility: 1, position, definitionId: '' }, 0);
    preview(kind, kind === 'weapon' ? '潮痕 · 遗落的器具' : '潮痕 · 遗落的污染物', [item.root], 'landmarks', {
      pitch: 0.56,
    });
  }
}

type Location = [number, number, number];

// The navigable exhibit uses the installed scene, including the water overhead.
// Its lenses follow the generated landmarks rather than fixed survey coordinates.
export function surveyBasin(
  scene: T.Scene,
  map: Parameters<typeof raiseBasin>[1],
  views: Record<string, [string, Location, Location]>,
  fibres: { x: number; y: number },
) {
  const forest = raiseBasin(scene, map);
  const {
    spawnPoint: spawn,
    extractionPoint: { position: exit },
  } = map.layout;
  const hole = [...map.crystalSpace!.hollows].sort(
    (a, b) => Math.hypot(a.x - spawn.x, a.z - spawn.y) - Math.hypot(b.x - spawn.x, b.z - spawn.y),
  )[0]!;
  const { x, y, z } = forest.ship.position;
  views.spawn = ['落点', [spawn.x, keeperEyeHeight, spawn.y], [spawn.x + 196, 40, spawn.y - 12]];
  views.fibres = ['藏薪蚌', [fibres.x - 39, 26, fibres.y + 7], [fibres.x, 9, fibres.y]];
  views.hollow = ['泄口', [hole.x - 145, 37, hole.z + 26], [hole.x, 33, hole.z]];
  views.grove = ['悬潮船墓', [spawn.x + 42, 65, spawn.y], [x + 1, 128, spawn.y - 43]];
  views.packet = ['悬船', [x - 194, y + 15, z + 91], [x, y + 27, z]];
  views.rigging = ['桅顶与悬索', [x + 49, y + 73, z - 126], [x, y + 41, z]];
  const keel = forest.sights.get('whaler')!;
  views.whaler = ['覆舟', [keel.x - 337, 80, keel.z - 88], [keel.x, keel.y, keel.z + 12]];
  views.bell = ['悬钟', [keel.x - 103, keel.y - 57, keel.z + 179], [keel.x - 26, keel.y + 4, keel.z + 178]];
  views.canopy = ['膜翼', [x - 8, 39, z + 357], [x + 214, y + 11, z + 238]];
  views.edge = ['潮线', [spawn.x + 91, 44, spawn.y + 64], [spawn.x - 62, 86, spawn.y - 103]];
  views.exit = ['返潮浮灯', [exit.x - 89, 33, exit.y + 19], [exit.x, 40, exit.y]];
  views.sky = ['悬海', [spawn.x + 148, 90, spawn.y + 46], [x + 59, y + 240, z + 177]];
  views.reach = ['滩涂', [spawn.x + 32, 8, spawn.y + 69], [spawn.x + 251, 17, spawn.y + 136]];
  const crest = forest.sights.get('breaker');
  if (crest)
    views.breaker = [
      '卷浪礁',
      [crest.x - 112, 73, crest.z + (crest.z > spawn.y ? -138 : 138)],
      [crest.x, 77, crest.z],
    ];
  return forest;
}
