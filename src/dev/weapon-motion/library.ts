import { bases, isWeapon, type WeaponBase } from '@/systems/arsenal/catalog';
import { motions } from '@/systems/arsenal/motion';
import type { WeaponStudy } from './weapon-study';

export type Take = WeaponStudy['takes'][number];
type Draft = Parameters<WeaponStudy['selectDraft']>[0];
export type Version = {
  draft: Draft;
  label: string;
  note: string;
  group: '动作集' | '版本';
  status: '游戏原版' | '握持试作' | '历史试作' | '已验收' | '分段预览';
  // An ordered list of solo versions supplies both the clip names and
  // the corresponding contact to align when comparing with a sequence.
  strokes?: readonly Draft[];
  loop?: boolean;
  once?: boolean;
  name?: string;
  short?: string;
  trace?: string;
  plot?: 'angles' | 'velocity';
  button: string;
};

const game: Version = {
  draft: 0, label: '游戏原版', status: '游戏原版', group: '版本', button: 'game',
  note: '按当前游戏的武器配置重放第一人称动作。这里只预览姿势，不运行伤害判定。',
};
const grip: Version = {
  draft: 5, label: '动态握持', status: '握持试作', group: '版本', button: 'grip',
  note: '沿用游戏的攻击节奏，按柄形调整手掌和各指。切换游戏原版可对齐接触帧。',
};

// The numbers are permanent review URL identifiers scoped to a weapon.
// Order here is display order. The first entry opens from the library.
const hammer: Version[] = [
  { draft: 10, group: '动作集', button: 'triple', label: '三连击', strokes: [7, 8, 6], loop: true,
    trace: '锤面 / 羊角轨迹', status: '已验收', note: '正手斜砸后用羊角反击，借上扬的余势接过顶重砸。开启连打可检查第三击到第一击。' },
  { draft: 9, group: '动作集', button: 'pair', label: '前两击', strokes: [7, 8],
    trace: '锤面 / 羊角轨迹', status: '分段预览', note: '正手随挥转入反手。逐击切换命中或挥空，观察变向和收招。' },
  { draft: 7, group: '动作集', button: 'forehand', label: '第一击 · 正手斜砸', name: '正手斜砸', short: '正手',
    status: '已验收', note: '右肩后撤蓄力，平锤面从右上斜过目标，随挥至身体左下方。' },
  { draft: 8, group: '动作集', button: 'backhand', label: '第二击 · 反手回击', name: '反手回击', short: '反手',
    trace: '羊角轨迹', once: true, status: '分段预览', note: '从左下收势反向转肩，叉尖向右前上方挥出。单击回到待机时停播。' },
  { draft: 6, group: '动作集', button: 'sink', label: '第三击 · V6 斜握沉肘', name: '过顶重砸', short: '过顶',
    plot: 'angles', status: '已验收', note: '保留 V6 过顶重砸原片。锤柄斜过掌心，肘部提前下沉，锤面延续 V4 的位置和朝向。' },
  { ...grip, label: 'V5 · 动态握持', status: '历史试作', plot: 'angles', note: '保留 V4 的轨迹，让手掌相对握柄转动，手指重新包住握柄。' },
  { draft: 4, group: '版本', button: 'release', label: 'V4 · 连贯挥砸', plot: 'velocity', status: '历史试作',
    note: '让前臂展开与手腕下转重叠，锤面持续加速至命中。' },
  { draft: 3, group: '版本', button: 'drive', label: 'V3 · 转肩挥砸', plot: 'velocity', status: '历史试作',
    note: '转肩带动上臂，肘先下行，手和锤头随后落下。可与 V4 对照接触前的速度。' },
  { draft: 2, group: '版本', button: 'heavy', label: 'V2 · 过顶重砸', status: '历史试作',
    note: '扩大蓄力与随挥幅度。切到右侧视角，检查出手时肘与拳的运动方向。' },
  { draft: 1, group: '版本', button: 'draft', label: 'V1 · 斜砸', status: '历史试作',
    note: '第一版短行程斜砸。对照后续版本的转肩、压腕和接触时机。' },
  game,
];

const sets: Record<string, Version[]> = { claw_hammer: hammer };
const tracks = {
  sweep: '横扫', rise: '上撩', hook: '钩割', thrust: '直刺', chain: '链击',
  drop: '下砸', cast: '投掷', rail: '发射',
};

function item(base: WeaponBase) {
  const versions = sets[base.id] ?? [grip, game];
  const track = tracks[motions[base.id]!.track as keyof typeof tracks] ?? '出手';
  const combo = versions.find(v => v.strokes?.length === 3);
  const stages = [0, 1, 2].map(i => combo?.strokes?.[i]);
  return { base, versions, track, combo, stages };
}

export const library = bases.filter(isWeapon).map(item);
export type Item = ReturnType<typeof item>;
export const defaultItem = library.find(w => w.base.id === 'claw_hammer') ?? library[0]!;

export function strokeVersions(item: Item, version: Version) {
  return version.strokes?.map(draft => item.versions.find(v => v.draft === draft)!) ?? [version];
}
