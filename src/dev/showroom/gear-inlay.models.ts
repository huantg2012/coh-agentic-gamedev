import * as T from 'three';
import { GAME_CONSTANTS } from '@/config/constants';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { glowTexture } from '@/systems/crystal/actors';
import { Hands, landmarks } from '@/systems/crystal/equipment';
import { ViewArm } from '@/systems/crystal/gear-hand';
import type { Registry } from './catalog';
import { armPivots } from './crystal.models';

const base = 'src/systems/crystal/';
const context = '晶化林床';
const channel = GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS;

function component(parent: T.Object3D, key: string) {
  const roots: T.Object3D[] = [];
  parent.traverse((o) => {
    if (o.userData.gear === key) roots.push(o);
  });
  if (!roots.length) throw new Error('缺少模型部件 ' + key);
  return roots;
}

export default function gearInlay({ add, assets }: Registry) {
  const texture = glowTexture();
  // A preview can be rendered while another entry is playing. Each action
  // needs its own pose, but both sleeves can share the empty-handed walk.
  for (const [id, name] of [
    ['reach', '双臂 · 拨开断纤'],
    ['impact', '双臂 · 受击回护'],
    ['empty', '双臂 · 空手行走'],
  ] as const) {
    const hands = new Hands(assets),
      frame = createPresentationFrame();
    if (id !== 'empty') frame.player.weaponDefinitionId = WEAPON_DATA.crowbar_plain!.id;
    if (id === 'impact') {
      frame.events.push({
        kind: 'player-hit',
        elapsedMs: 0,
        id: 'preview',
        source: 'preview',
        sequence: 1,
        amount: 1,
        position: { x: 0, y: 0 },
        direction: { x: 1, y: 0 },
      });
    }
    const tick = (time: number) => {
      frame.elapsedMs = time * 1000;
      if (id === 'reach') {
        const elapsed = frame.elapsedMs % (channel + 740);
        // The scrubber can jump directly from a half-open grip to the end.
        // Sample a completed reach there, independent of the previous frame.
        frame.search.channelId = 'preview';
        frame.search.progress = Math.min(1, elapsed / channel);
      }
      if (id === 'impact') frame.events[0]!.elapsedMs = Math.floor(time / 1.87) * 1870 + 639;
      hands.update(frame, time * 6.7, id === 'empty' ? 1 : 0);
      // The studio measures the deformed vertices before its first render.
      hands.scene.updateMatrixWorld(true);
    };
    tick(0.7);
    add({
      id: 'hands/' + id,
      name,
      context,
      group: '角色',
      source: base + (id === 'impact' ? 'equipment.ts' : 'gear-hand.ts'),
      roots: hands.scene.children.filter((o) => !(o instanceof T.Light)),
      pivots: hands.scene.children.filter((c) => c.name === 'left' || c.name === 'right' || c.userData.gear),
      nearCamera: hands.eye,
      pitch: id === 'reach' ? 0.84 : 0.52,
      yaw: id === 'reach' ? 2.94 : 0.13,
      previewSeconds: id === 'reach' ? (channel + 740) / 1000 : id === 'impact' ? 1.87 : (2 * Math.PI) / 6.7,
      tick,
    });
    if (id !== 'empty') continue;
    for (const [side, label] of [
      ['cuff-l', '左臂 · 灯侧油布袖'],
      ['cuff-r', '右臂 · 油布护袖'],
    ] as const) {
      const s = side === 'cuff-r' ? 'R' : 'L';
      const arm = new ViewArm(assets, s);
      arm.anchor.rotation.set(-Math.PI / 2, 0, s === 'R' ? -0.48 : 0.48, 'ZXY');
      arm.anchor.updateMatrixWorld(true);
      add({
        id: 'hands/' + side,
        name: label,
        context,
        group: '装备',
        source: base + 'gear-hand.ts',
        roots: [arm.sleeve, arm.cuff],
        pivots: armPivots(arm, true),
        yaw: s === 'R' ? -2.42 : 2.42,
        pitch: -0.24,
      });
    }
  }

  // Keep the wrist fixed for the close-up so the fingers remain in frame
  // while flexing. The full reach above still follows the player's elbow.
  const arm = new ViewArm(assets, 'R');
  const fingers = (time: number) => {
    arm.flex(0.48 - 0.467 * Math.cos(2.73 * time - 1.12));
    arm.anchor.updateMatrixWorld(true);
  };
  fingers(0.7);
  add({
    id: 'hands/fingers',
    name: '右手套 · 拨纤指节',
    group: '装备',
    context,
    source: base + 'gear-hand.ts',
    roots: [arm.glove, arm.cuff],
    pivots: armPivots(arm),
    yaw: -2.74,
    pitch: 1.07,
    previewSeconds: (2 * Math.PI) / 2.73,
    tick: fingers,
  });

  const frame = createPresentationFrame(),
    stage = new T.Scene();
  frame.piles.push(
    {
      id: 'intact',
      position: { x: 0, y: 0 },
      collected: false,
      visibility: 1,
      searching: true,
      targeted: true,
      progress: 0,
    },
    {
      id: 'spent',
      position: { x: 0, y: 0 },
      collected: true,
      visibility: 1,
      searching: false,
      targeted: false,
      progress: 0,
    },
  );
  const variations = [
    ['split', '分股', 32],
    ['flat', '贴地', 64],
  ] as const;
  for (const [id, , x] of variations) {
    frame.piles.push(
      { ...frame.piles[0]!, id, position: { x, y: 0 } },
      { ...frame.piles[1]!, id: id + '-spent', position: { x, y: 0 } },
    );
  }
  const update = landmarks(stage, frame, texture);
  const tick = (time: number) => {
    for (const p of frame.piles) if (!p.collected) p.progress = 0.5 - 0.5 * Math.cos(time * 1.73);
    update(frame, time, () => 1);
  };
  tick(0.7);
  const intact = stage.getObjectByName('intact')!,
    spent = stage.getObjectByName('spent')!,
    exit = stage.getObjectByName('exit')!;
  for (const [id, label] of variations) {
    for (const collected of [false, true]) {
      const suffix = collected ? '-spent' : '';
      const root = stage.getObjectByName(id + suffix)!;
      if (root.userData.fibreForm !== id) throw Error('断纤形态不符 ' + id);
      add({
        id: 'landmark/fibre-' + id + suffix,
        name: '断纤晶结 · ' + label + (collected ? ' · 搜尽' : ''),
        context,
        group: '装置',
        source: base + 'gear-fibres.ts',
        roots: [root],
        yaw: -0.67,
        pitch: 0.33,
        tick: collected ? undefined : tick,
        previewSeconds: collected ? undefined : (2 * Math.PI) / 1.73,
      });
    }
  }
  for (const [id, name] of [
    ['fibre-bed', '贴地断纤床'],
    ['fibre-rind', '弓形晶化纤维'],
    ['fibre-seam', '断纤间的蜜色残渣'],
    ['fibre-spent', '断纤晶结 · 搜尽'],
  ] as const) {
    add({
      id: 'landmark/' + id,
      name,
      context,
      group: '装置',
      source: base + 'gear-fibres.ts',
      roots: id === 'fibre-spent' ? [spent] : component(intact, id),
      pitch: 0.31,
      yaw: -0.62,
      tick: id === 'fibre-spent' || id === 'fibre-bed' ? undefined : tick,
    });
  }
  for (const [id, name] of [
    ['dial', '潮刻转轮'],
    ['winch', '绞盘'],
    ['crown', '晶化断冠'],
  ] as const) {
    add({
      id: 'landmark/' + id,
      name: '撤离信标 · ' + name,
      context,
      group: '装置',
      source: base + 'gear-beacon.ts',
      roots: component(exit, id),
      tick: id === 'crown' ? undefined : tick,
    });
  }
}
