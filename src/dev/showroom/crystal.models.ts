import * as T from 'three';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { glowTexture, remnant } from '@/systems/crystal/actors';
import { Colonies } from '@/systems/crystal/colonies';
import { Fractures } from '@/systems/crystal/fracture';
import { Hands, landmarks } from '@/systems/crystal/equipment';
import { createVolumePresenceFrame, updateVolumePresenceFrame } from '@/systems/volume-presence';
import type { RiftPresentationView as Frame } from '@/dev/spatial-study/stage/bridge';
import type { RiftDevRuntimeContext as Context } from '@/scenes/rift-scene';
import type { Registry } from './catalog';

const position = { x: 0, y: 0 };
const kinds = { human: '人形', animal: '动物', paint: '占漆', volume: '占空' };
const base = 'src/systems/crystal/';

export default function crystal({ add, assets, warn }: Registry) {
  const texture = glowTexture();
  for (const row of CRYSTAL_FAUNA) {
    const { id, name, kind } = row;
    const context = '晶化林床 · ' + kinds[kind];
    if (kind === 'human' || kind === 'animal') {
      const template = assets.get('crystal/remnants.glb')?.root.getObjectByName(id);
      if (!template) {
        warn(name + ' 缺少模型节点 ' + id);
        continue;
      }
      const actor = remnant(template, texture, parseInt(row.crystal, 16));
      const idle = {
        position,
        velocity: position,
        attack: { phase: 'idle', progress: 0 },
        activity: { phase: 'active' },
        facing: Math.PI / 2,
      } as Frame['enemies'][number];
      add({
        id,
        name,
        context,
        group: '怪物',
        source: base + 'actors.ts',
        roots: [actor.root],
        tick: (t) => actor.pose(idle, t, false, 1),
      });
    } else {
      const scene = new T.Scene(),
        volume = createVolumePresenceFrame();
      // Exercise the same colony renderer and density simulation with no player occlusion.
      const hosts = {
        getSubjects: () => [{ id, position }],
        getToolVisualControl: () => null,
        getVolumePresenceFrame: () => (kind === 'volume' ? volume : null),
        getColonyTiles: () => [position, { x: 32, y: 0 }, { x: 0, y: 32 }, { x: -32, y: 0 }],
      };
      const contextStub = {
        crystal: { hosts, range: () => 500 },
        visibilityAt: () => 1,
      } as unknown as Context;
      const colony = new Colonies(scene, contextStub, { [id]: row });
      const frame = { player: { position: { x: 0, y: 140 } } } as Frame;
      add({
        id,
        name,
        context,
        group: '怪物',
        source: base + 'colonies.ts',
        roots: [...scene.children],
        pitch: kind === 'paint' ? 0.66 : 0.23,
        tick: (t) => {
          if (kind === 'volume')
            updateVolumePresenceFrame(volume, {
              substrate: row.substrate,
              coverage: 'wide',
              elapsedMs: t * 1000,
              rect: { x: -55, y: -42, w: 110, h: 84 },
              active: true,
              crystal: true,
            });
          colony.update(frame, t);
        },
      });
    }
  }
  const hands = new Hands(texture);
  const source = base + 'equipment.ts',
    context = '晶化林床';
  const grip = {
    elapsedMs: 0,
    player: { attack: { phase: 'idle' }, weaponDefinitionId: 'crowbar' },
  } as unknown as Frame;
  const hold = (time: number) => hands.update({ ...grip, elapsedMs: time * 1000 }, 0, 0);
  hold(0);
  add({
    id: 'hands',
    name: '第一人称双臂',
    context,
    group: '角色',
    source,
    roots: hands.scene.children.filter((c) => !(c instanceof T.Light)),
    tick: hold,
  });
  const tools: Record<string, string> = {
    bar: '撬棍',
    lantern: '手提灯',
    left: '左手套',
    right: '右手与撬棍',
  };
  hands.scene.traverse((root) => {
    if (root.name)
      add({
        id: 'hands/' + root.name,
        name: tools[root.name] ?? root.name,
        group: '装备',
        context,
        source,
        roots: [root],
        tick: hold,
      });
  });
  const scene = new T.Scene();
  const frame = {
    piles: [{ id: 'pile', position, visibility: 1, progress: 0 }],
    exit: { position },
    groundItems: [{ position, visibility: 1 }],
  } as unknown as Frame;
  const update = landmarks(scene, frame, texture);
  const step = (t: number) => update(frame, t, () => 1);
  step(0);
  const labels: Record<string, string> = { pile: '搜寻遗留物', exit: '撤离信标', 'ground-item': '掉落物' };
  scene.children.forEach((root, i) =>
    add({
      id: 'landmark/' + (root.name || i),
      name: labels[root.name] ?? (root.name || '标记 ' + i),
      context,
      source,
      group: '装置',
      roots: [root],
      tick: step,
    }),
  );
  const remains = new T.Scene();
  const shards = new Fractures(remains, undefined, 1);
  shards.update(
    {
      elapsedMs: 1100,
      events: [{ kind: 'enemy-death', id: 'preview', sequence: 1, elapsedMs: 0, position }],
    } as unknown as Frame,
    () => 1,
  );
  add({
    id: 'fracture',
    name: '破碎晶簇',
    context,
    group: '环境',
    source: base + 'fracture.ts',
    roots: [...remains.children],
  });
}
