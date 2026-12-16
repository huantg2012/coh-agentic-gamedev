import * as T from 'three';
import { TileType } from '@/types/game-types';
import { growCrystalSpace } from '@/generation/world-study/crystal-space';
import type { GeneratedRiftLayout } from '@/generation/types';
import { glowTexture } from '@/systems/crystal/actors';
import { fired } from '@/systems/cinder/fired';
import { seat } from '@/systems/cinder/craft';
import { gallery, gantry, kilnModel, skip, throat, windCloth, windsock } from '@/systems/cinder/works';
import { breath } from '@/systems/cinder/updraft';
import { scarp } from '@/systems/cinder/ridge';
import { nest, reentry, recovered } from '@/systems/cinder/landmarks';
import type { Registry, Exhibit } from './catalog';

const context = '余烬脊 · 倒灰窑场';
const source = 'src/systems/cinder/';

// The turntable is a section through the foot of just one flue. The tour
// at ?study=kilns builds a whole level with the same worker as a departure.
function section(time: T.Uniform<number>) {
  const cols = 41,
    rows = 41,
    tileSize = 8;
  const tiles = Array.from({ length: rows }, (_, z) =>
    Array.from({ length: cols }, (_, x) => {
      const radius = Math.hypot(x - 20, z - 20);
      return radius < 6.73 + Math.cos(z) * 0.55 || radius > 18 ? TileType.VOID : TileType.FLOOR;
    }),
  );
  const { space } = growCrystalSpace(
    { seed: 92, tileMap: { cols, rows, tileSize, tiles } } as unknown as GeneratedRiftLayout,
    false,
  );
  const stage = new T.Scene(),
    hole = space.hollows[0]!;
  const part = breath(stage, [hole], time, { x: hole.x, y: hole.z });
  return {
    roots: [...part.pieces],
    x: hole.x,
    z: hole.z,
    tick(t: number) {
      time.value = t;
      part.animate(t);
    },
  };
}

export default function kilns({ add }: Registry) {
  const time = new T.Uniform(0);
  const base = fired('kiln'),
    iron = fired('iron'),
    brick = fired('brick');
  const draft = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const preview = (
    id: string,
    name: string,
    roots: T.Object3D[],
    file = 'works',
    opts: Partial<Exhibit> = {},
  ) => {
    add({
      id: 'kilns/' + id,
      name,
      group: '环境',
      context,
      source: source + file + '.ts',
      roots,
      pitch: 0.19,
      previewSeconds: opts.tick ? 12 : undefined,
      ...opts,
    });
  };
  const shell = (n: number) => {
    const kiln = kilnModel(n);
    return [new T.Mesh(kiln.wall, brick), new T.Mesh(kiln.frame, base), new T.Mesh(kiln.coals, draft)];
  };
  const flue = section(time);
  const bank = new T.Group();
  seat(
    bank,
    new T.CylinderGeometry(133, 114, 18, 59),
    new T.MeshStandardMaterial({ color: 0x58362b }),
    'plate',
    flue.x,
    -9,
    flue.z,
  );
  seat(bank, scarp(91), base, 'scarp', flue.x + 66, 0.3, flue.z - 63, 0.82, -0.58);
  const sock = windsock();
  seat(bank, sock.base, iron, 'vane', flue.x - 84, 1, flue.z + 12, 1.45);
  seat(bank, sock.cloth, windCloth(time), 'streamer', flue.x - 84, 1, flue.z + 12, 1.45);
  add({
    id: 'kilns',
    name: '裂隙 · 倒灰窑场',
    context,
    source: source + 'ridge.ts',
    roots: [bank, ...flue.roots],
    tick: flue.tick,
    previewSeconds: 16,
    group: '环境',
    pitch: 0.24,
  });
  const isolated = section(time);
  preview('flue', '失地 · 倒灰空洞', isolated.roots, 'updraft', { tick: isolated.tick });
  preview('bottle', '瓶窑 · 火膛与外箍', shell(0), 'works', { yaw: 0.43 });
  preview('ruin', '塌窑 · 残垣', shell(1));
  preview('arches', '连窑烟道', [new T.Mesh(gallery(271, 69, 92), base)]);
  preview('throat', '倒悬窑口', [new T.Mesh(throat(1), base)]);
  preview('headstock', '索道 · 索塔', [new T.Mesh(gantry(), iron)], 'works', { yaw: 0.46 });
  const bucket = new T.Mesh(skip(), iron);
  preview('skip', '索道 · 吊斗', [bucket], 'works', {
    tick: (t) => {
      bucket.rotation.z = 0.096 * Math.sin(t * 1.7);
    },
  });
  preview('vane', '司风幡', [new T.Mesh(sock.base, iron), new T.Mesh(sock.cloth, windCloth(time))], 'works', {
    yaw: -1.17,
    tick: (t) => {
      time.value = t;
    },
  });
  preview('scarp', '风蚀卷层岩', [new T.Mesh(scarp(283), base)], 'ridge', {
    group: '地貌',
    pitch: 0.147,
    yaw: 1.14,
  });

  const texture = glowTexture();
  for (const flat of [false, true]) {
    const state = {
      id: 'nest',
      position: { x: flat ? 92 : 0, y: 0 },
      visibility: 1,
      collected: false,
      searching: false,
      progress: 0,
      targeted: false,
    };
    const piece = nest(state, texture);
    const tick = (t: number) => piece.update(state, t);
    preview(
      flat ? 'shallow' : 'nest',
      flat ? '凝灰瓷巢 · 风蚀' : '凝灰瓷巢 · 卷壳',
      [piece.root],
      'landmarks',
      {
        group: '装置',
        yaw: -1.44,
        pitch: 0.5,
        tick,
        takes: [
          {
            name: '翻找 · 露芯与取空',
            seconds: 3.2,
            sample(t) {
              piece.update(
                { ...state, progress: T.MathUtils.smoothstep(t, 0.45, 2.16), collected: t > 2.16 },
                t,
              );
            },
          },
        ],
      },
    );
  }
  const position = { x: 0, y: 0 };
  const bells = reentry({ exit: { position, inRange: false, radius: 0 } }, texture);
  preview('exit', '回风钟 · 撤离信标', [bells.root], 'landmarks', {
    group: '装置',
    tick: (t) => bells.update(1, t),
  });
  for (const kind of ['weapon', 'contaminant'] as const) {
    const item = recovered();
    item.place({ id: kind, kind, visibility: 1, position, definitionId: '' }, 0);
    preview(
      kind,
      kind === 'weapon' ? '断铁 · 遗落的器具' : '冷釉粒 · 遗落的污染物',
      [item.root],
      'landmarks',
      { pitch: 0.52 },
    );
  }
}
