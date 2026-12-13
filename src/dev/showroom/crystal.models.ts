import * as T from 'three';
import { WEAPON_ATTACK_PROFILES, WEAPON_DATA } from '@/generated/weapon-data';
import { glowTexture } from '@/systems/crystal/actors';
import { Fractures } from '@/systems/crystal/fracture';
import { Hands, landmarks } from '@/systems/crystal/equipment';
import type { RiftPresentationView as Frame } from '@/dev/spatial-study/stage/bridge';
import type { Registry } from './catalog';

// The glove and oilskin share a skin in the production rig. Limit the
// inspection overlay to the joints of the piece on display.
export function armPivots(arm: Hands['leftArm'], sleeve = false) {
  return arm.rig
    .getObjectsByProperty('isBone', true)
    .filter((bone) => bone === arm.palm || /_(?:Upper|Fold|Forearm)$/.test(bone.name) === sleeve);
}

const position = { x: 0, y: 0 };
const base = 'src/systems/crystal/';

export default function crystal({ add, assets }: Registry) {
  const texture = glowTexture();
  const hands = new Hands(assets);
  const source = base + 'equipment.ts',
    context = '晶化林床';
  const tool = WEAPON_DATA.crowbar_plain!;
  const { windupMs, activeMs, recoveryMs } = WEAPON_ATTACK_PROFILES[tool.profileId]!;
  const grip = {
    elapsedMs: 0,
    player: { attack: { phase: 'idle' }, weaponDefinitionId: tool.id },
  } as unknown as Frame;
  const hold = (time: number) => {
    const elapsedMs = ((time % 4) - 2.6) * 1000;
    const phase =
      elapsedMs < 0 || elapsedMs >= windupMs + activeMs + recoveryMs
        ? 'idle'
        : elapsedMs < windupMs
          ? 'windup'
          : elapsedMs < windupMs + activeMs
            ? 'active'
            : 'recovery';
    const attack = { phase, elapsedMs, windupMs, activeMs, recoveryMs };
    const stride =
      T.MathUtils.smoothstep(time % 4, 0.7, 1.2) * (1 - T.MathUtils.smoothstep(time % 4, 2.1, 2.6));
    hands.update(
      { ...grip, elapsedMs: time * 1000, player: { ...grip.player, attack } } as Frame,
      time * 6.7,
      stride,
    );
    hands.scene.updateMatrixWorld(true);
  };
  hold(0);
  add({
    id: 'hands',
    name: '第一人称双臂',
    context,
    group: '角色',
    source,
    roots: hands.scene.children.filter((c) => !(c instanceof T.Light)),
    pivots: hands.scene.children.filter((c) => c.name === 'left' || c.name === 'right' || c.userData.gear),
    nearCamera: hands.eye,
    previewSeconds: 4,
    tick: hold,
  });
  for (const [id, label, roots] of [
    ['bar', '撬棍', [hands.scene.getObjectByName('bar')!]],
    ['lantern', '手提灯', [hands.scene.getObjectByName('lantern')!]],
    ['left', '左手套 · 提梁握姿', [hands.leftArm.glove, hands.leftArm.cuff]],
    ['right', '右手与撬棍', [hands.rightArm.glove, hands.rightArm.cuff, hands.scene.getObjectByName('bar')!]],
  ] as const) {
    add({
      id: 'hands/' + id,
      name: label,
      group: '装备',
      context,
      source: base + (id === 'bar' ? 'keeper-gear.ts' : id === 'lantern' ? 'hand-lamp.ts' : 'gear-hand.ts'),
      roots: [...roots],
      pivots:
        id === 'left' ? armPivots(hands.leftArm) : id === 'right' ? armPivots(hands.rightArm) : undefined,
      pitch: id === 'left' ? -0.54 : 0.11,
      yaw: id === 'left' ? 1.74 : id === 'lantern' ? 0.08 : id === 'right' ? -1.15 : 0.38,
      previewSeconds: 4,
      // The full-body card demonstrates the swing. Keep this study centred
      // on the grip through the walk instead of letting it fly off camera.
      tick: (time) => hold((time % 2.24) + 0.21),
    });
  }
  const scene = new T.Scene();
  const frame = {
    piles: [{ id: 'pile', position, visibility: 1, collected: false, searching: true, progress: 0 }],
    exit: { position },
    groundItems: [{ position, kind: 'contaminant', visibility: 1 }],
  } as unknown as Frame;
  const update = landmarks(scene, frame, texture);
  const step = (t: number) => {
    const progress = 0.5 - 0.5 * Math.cos(t * 1.73);
    update({ ...frame, piles: frame.piles.map((p) => ({ ...p, progress })) }, t, () => 1);
  };
  step(0);
  const labels: Record<string, string> = {
    pile: '薪柴堆 · 断纤晶结',
    exit: '撤离信标',
    'ground-item': '掉落物 · 污染碎片',
  };
  scene.children.forEach((root, i) =>
    add({
      id:
        'landmark/' +
        (root.name === 'pile' ? 'fractured-fibres' : root.name === 'ground-item' ? 'flake' : root.name || i),
      name: labels[root.name] ?? (root.name || '标记 ' + i),
      context,
      source: base + (root.name === 'exit' ? 'tide-relics.ts' : 'gear-fibres.ts'),
      yaw: root.name === 'exit' ? 0.3 : -0.62,
      pitch: root.name === 'exit' ? 0.16 : 0.34,
      group: '装置',
      roots: [root],
      tick: root.name === 'ground-item' ? undefined : step,
      previewSeconds: root.name === 'pile' ? (2 * Math.PI) / 1.73 : undefined,
    }),
  );
  const roll = new T.Scene();
  const bundle = { ...frame, piles: [], groundItems: [{ ...frame.groundItems[0], kind: 'weapon' }] } as Frame;
  const follow = landmarks(roll, bundle, texture);
  const sway = (t: number) => follow(bundle, t, () => 1);
  sway(0);
  const wrapped = roll.children.find((o) => o.name === 'ground-item')!;
  add({
    id: 'landmark/splinter',
    name: '掉落物 · 工具残片',
    context,
    source: base + 'gear-fibres.ts',
    yaw: -0.62,
    pitch: 0.34,
    group: '装置',
    roots: [wrapped],
  });
  const remains = new T.Scene();
  const shards = new Fractures(remains, undefined, 1);
  const tumble = (time: number) =>
    shards.update(
      {
        elapsedMs: (time % 6.9) * 1000,
        events: [{ kind: 'enemy-death', id: 'preview', sequence: 1, elapsedMs: 0, position }],
      } as unknown as Frame,
      () => 1,
    );
  tumble(0.7);
  add({
    tick: tumble,
    previewSeconds: 6.9,
    id: 'fracture',
    name: '破碎晶簇',
    context,
    group: '环境',
    source: base + 'fracture.ts',
    roots: [...remains.children],
  });
}
