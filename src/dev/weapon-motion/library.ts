import { bases, isWeapon, type WeaponBase } from '@/systems/arsenal/catalog';
import { motions } from '@/systems/arsenal/motion';
import { hasMotionStudy } from '@/arsenal/motion-workshop';
import { bladeEdges } from '../showroom/blade-edges';
import { clubHeads, type ClubHead } from '../showroom/club-heads';
import { hammerHeads } from '../showroom/hammer-heads';
import { spearHeads, type SpearHead } from '../showroom/spear-heads';
import type { WeaponStudy } from './weapon-study';

export type Take = WeaponStudy['takes'][number];
type Draft = Parameters<WeaponStudy['selectDraft']>[0];
export type Version = {
  draft: Draft;
  label: string;
  note: string;
  group: '动作集' | '版本';
  status: '游戏原版' | '握持试作' | '历史试作' | '动作试作' | '已验收' | '分段预览';
  // An ordered list of solo versions supplies both the clip names and
  // the corresponding contact to align when comparing with a sequence.
  strokes?: readonly Draft[];
  // The same part (triple, pair, or solo) across recorded performances.
  edition?: { id: string; label: string; part: number };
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
  note: '按初版配置重放第一人称动作，供逐帧对照。这里只预览姿势，不运行伤害判定。',
};
const grip: Version = {
  draft: 5, label: '动态握持', status: '握持试作', group: '版本', button: 'grip',
  note: '沿用初版攻击节奏，按柄形调整手掌和各指。切换游戏原版可对齐接触帧。',
};

const clawHistory: Version[] = [
  { ...grip, label: 'V5 · 动态握持', status: '历史试作', plot: 'angles', note: '保留 V4 的轨迹，让手掌相对握柄转动，手指重新包住握柄。' },
  { draft: 4, group: '版本', button: 'release', label: 'V4 · 连贯挥砸', plot: 'velocity', status: '历史试作',
    note: '让前臂展开与手腕下转重叠，锤面持续加速至命中。' },
  { draft: 3, group: '版本', button: 'drive', label: 'V3 · 转肩挥砸', plot: 'velocity', status: '历史试作',
    note: '转肩带动上臂，肘先下行，手和锤头随后落下。可与 V4 对照接触前的速度。' },
  { draft: 2, group: '版本', button: 'heavy', label: 'V2 · 过顶重砸', status: '历史试作',
    note: '扩大蓄力与随挥幅度。切到右侧视角，检查出手时肘与拳的运动方向。' },
  { draft: 1, group: '版本', button: 'draft', label: 'V1 · 斜砸', status: '历史试作',
    note: '第一版短行程斜砸。对照后续版本的转肩、压腕和接触时机。' },
];

const formerCrowbar: Version[] = [
  { draft: 10, group: '动作集', button: 'triple', label: '三连击', strokes: [7, 8, 6], loop: true,
    trace: '弯头轨迹', status: '动作试作', note: '右肩带出斜扫，屈肘提手后换侧回扫，最后沉肩长扫。连打时借第三击的回收接回第一击。' },
  { draft: 9, group: '动作集', button: 'pair', label: '前两击', strokes: [7, 8],
    trace: '弯头轨迹', status: '分段预览', note: '第一击挥空后顺势提手，命中后先抽离。回扫后收招，左手再把灯提回身前。' },
  { draft: 7, group: '动作集', button: 'forehand', label: '第一击 · 正手斜扫', name: '正手斜扫', short: '斜扫',
    status: '动作试作', note: '右肩后收，弯头从右上向左下斜扫。命中时沿原弧提回，挥空时屈肘收向左胸。' },
  { draft: 8, group: '动作集', button: 'backhand', label: '第二击 · 交叉回扫', name: '交叉回扫', short: '回扫',
    status: '分段预览', once: true, note: '从第一击的收势提手，弯头换侧横过视线，向右上随挥。左手把灯收在左胯外。' },
  { draft: 6, group: '动作集', button: 'sweep', label: '第三击 · 沉肩长扫', name: '沉肩长扫', short: '长扫',
    status: '分段预览', once: true, note: '从第二击的右侧收势继续蓄力，压低肩线长扫。挥空时让弯头走远，再从下方收回。' },
];

const demonstratedCrowbar: Version[] = [
  { draft: 15, group: '动作集', button: 'triple', label: '三连击', strokes: [11, 12, 13], loop: true,
    trace: '弯头轨迹', status: '动作试作', note: '按示范重做。拳头带着撬棍向左下斜扫，在低处翻手向右上回扫，再从右上向下挥落。' },
  { draft: 14, group: '动作集', button: 'pair', label: '前两击', strokes: [11, 12],
    trace: '弯头轨迹', status: '分段预览', note: '正手斜扫后在左下方翻手。命中时先脱离靶面，挥空时让手走得更远，再接反手。' },
  { draft: 11, group: '动作集', button: 'forehand', label: '第一击 · 正手斜扫', name: '正手斜扫', short: '斜扫',
    status: '动作试作', note: '掌心和拇指一侧朝向镜头。右拳先向左下带，弯头留在拳头右上方。' },
  { draft: 12, group: '动作集', button: 'backhand', label: '第二击 · 反手回扫', name: '反手回扫', short: '回扫',
    status: '分段预览', once: true, note: '左下起手，手背转向镜头。拳头向右上越过靶心，弯钩从左侧横扫回来。' },
  { draft: 13, group: '动作集', button: 'drop', label: '第三击 · 向下挥落', name: '向下挥落', short: '挥落',
    status: '分段预览', once: true, note: '从右上方落拳，弯头保持在拳头上方。命中时屈肘收回，挥空时顺势向下再提回。' },
];

function edition(id: string, label: string, parts: Version[], archived = false): Version[] {
  return parts.map((v, part) => ({
    ...v, edition: { id, label, part },
    status: archived ? '历史试作' : v.status,
    button: archived ? id + '-' + v.button : v.button,
  }));
}

// The clubs share the movement and review links. Only the crowbar
// has earlier takes to compare. Name the physical contact of each stroke.
function clubVersions(head?: ClubHead) {
  const trace = head?.trace ?? '弯头轨迹';
  const front = head?.points[7].label ?? '弯头';
  const back = head?.points[8].label ?? '弯钩';
  const drop = head?.points[6].label ?? '弯头';
  const windup: Version[] = [
    { ...demonstratedCrowbar[0]!, draft: 20, strokes: [16, 17, 18], trace,
      note: head ? `右拳带着${front}向左下斜扫，翻手后用${back}向右上回扫。第三击举高挥落，跟踪${drop}。`
        : '右肩后收抬拳，压到左下翻手，再举高挥落。三击与示范版同时触靶，出手前的行程更大。' },
    { ...demonstratedCrowbar[1]!, draft: 19, strokes: [16, 17], trace,
      note: '第一击命中后先离靶，挥空时则顺势向左多带一段。右拳在低处翻手，接反手回扫。' },
    { ...demonstratedCrowbar[2]!, draft: 16,
      note: `右肩向后转，拳头抬到画面右上方。肘先往下走，拳头带着${front}斜扫。` },
    { ...demonstratedCrowbar[3]!, draft: 17,
      note: `右拳向左多带一段，在低处把手背转向镜头，再随肩膀回转，带动${back}向右上方回扫。` },
    { ...demonstratedCrowbar[4]!, draft: 18,
      note: `把右拳举到画面上缘，提臂时提前翻掌。肘先下沉，拳头带着${drop}向下挥落。` },
  ];
  const impact: Version[] = [
    { ...windup[0]!, draft: 25, strokes: [21, 22, 23],
      note: '右肩后拉蓄力，正反两扫紧接着出手。第三击从高处猛砸，命中后停住 84 毫秒，挥空时顺势压到低处。' },
    { ...windup[1]!, draft: 24, strokes: [21, 22],
      note: '第一击扫到左下，命中后弹开，挥空时继续带过。前臂在低处翻转，紧接着反手回扫。' },
    { ...windup[2]!, draft: 21,
      note: `右肩向后拉，肘先沉下。拳头带着${front}向左下加速斜扫，命中后停住 56 毫秒。` },
    { ...windup[3]!, draft: 22,
      note: `前臂在左下方提前翻转。右肩回转带动${back}向右上猛扫，命中后停住 48 毫秒。` },
    { ...windup[4]!, draft: 23,
      note: `右拳举高，肘先下沉，${drop}随后加速砸下。命中后停住 84 毫秒，挥空时手臂继续下压。` },
  ];
  return [...edition('impact', '重击版', impact), ...edition('windup', '蓄势版', windup, true)];
}

const crowbar: Version[] = [
  ...clubVersions(),
  ...edition('demo', '示范版', demonstratedCrowbar, true),
  ...edition('old', '初稿', formerCrowbar, true),
  grip, game,
];

const plantedSpear: Version[] = [
  { draft: 10, group: '动作集', button: 'triple', label: '三连击', strokes: [7, 8, 6], loop: true,
    status: '动作试作', note: '收肘刺上胸，沉身追刺圆扣，再把右拳提到肩侧，向前下方重刺头靶。开启连打可看拔矛接第一击。' },
  { draft: 9, group: '动作集', button: 'pair', label: '前两击', strokes: [7, 8],
    status: '分段预览', note: '第一刺回抽时就开始沉肩。切换命中和挥空，比较矛尖离靶与继续前探的距离。' },
  { draft: 7, group: '动作集', button: 'level', label: '第一击 · 中线平刺', name: '中线平刺', short: '平刺',
    status: '动作试作', note: '右拳向肋边抽回，肩先送，肘随即展开，矛尖沿杆身直抵上胸。' },
  { draft: 8, group: '动作集', button: 'low', label: '第二击 · 沉身低刺', name: '沉身低刺', short: '低刺',
    status: '分段预览', once: true, note: '从上胸抽开，肩和右拳一同下沉，贴着低线刺向圆扣。左手把灯收在身侧。' },
  { draft: 6, group: '动作集', button: 'high', label: '第三击 · 提手重刺', name: '提手重刺', short: '重刺',
    status: '分段预览', once: true, note: '从低处抽矛提到右肩，矛尖定向后爆发前送。命中时钉住 78 毫秒，挥空时肩继续跟进。' },
];

function spearDriveVersions(head: SpearHead) {
  const trace = head.label + '轨迹';
  return [
    ...edition('turn', '转体版', [
      { ...plantedSpear[0]!, draft: 25, strokes: [21, 22, 23],
        note: '沉肘持矛，转肩引肘刺上胸。收拳翻臂，反手向上挑。再提至右肩上方，向前下方贯入。切到固定镜头，比较每一刺接触和收住的位置。' },
      { ...plantedSpear[1]!, draft: 24, strokes: [21, 22],
        note: '看第一刺怎样转进反手。拳往下收时，' + head.label + '先抬起，再从低处领着拳向右前上方刺出。' },
      { ...plantedSpear[2]!, draft: 21, name: '引肘正刺', label: '第一击 · 引肘正刺', short: '正刺',
        note: '右肩带肘沿一条弧线向外后方拉开。矛杆对准上胸再加速，触靶后继续前送约 22 厘米。拳收住，肩再压进。' },
      { ...plantedSpear[3]!, draft: 22, name: '反手上刺', label: '第二击 · 反手上刺', short: '上刺',
        note: '右肘留在右侧，沉拳到左下方。' + head.label + '先进入视野，右拳沿杆轴加速，触靶后再挑进约 24 厘米。肩肘收住才抽矛。' },
      { ...plantedSpear[4]!, draft: 23, name: '高位突击', label: '第三击 · 高位突击', short: '突击',
        note: '借回抽提肘开肩，右拳还在抬高，肩已经开始送出。命中后继续推靶，离靶后右臂收住，再沿杆回抽。' },
    ]),
    ...edition('drive', '重刺版', [
      { ...plantedSpear[0]!, draft: 20, strokes: [16, 17, 18],
        note: head.note },
      { ...plantedSpear[1]!, draft: 19, strokes: [16, 17] },
      { ...plantedSpear[2]!, draft: 16 },
      { ...plantedSpear[3]!, draft: 17 },
      { ...plantedSpear[4]!, draft: 18,
        note: '提拳猛刺，命中后肩和拳带着矛继续压下去。靶头退开，右臂收住，再抽矛。挥空时看拳和矛尖怎样越过落点。' },
    ], true),
  ].map(v => ({ ...v, trace }));
}

const shortSpear: Version[] = [
  ...spearDriveVersions(spearHeads.short_spear!),
  ...edition('yield', '让位版', [
    { ...plantedSpear[0]!, draft: 15, strokes: [11, 12, 13],
      note: '平刺和低刺接高位重刺。第三击命中时，拳和矛尖推着靶面前送，右肩再跟进。切换第三击的命中与挥空，比较矛尖和肩肘怎样收住。' },
    { ...plantedSpear[1]!, draft: 14, strokes: [11, 12] },
    { ...plantedSpear[2]!, draft: 11 },
    { ...plantedSpear[3]!, draft: 12 },
    { ...plantedSpear[4]!, draft: 13,
      note: '提手蓄力，沿矛轴加速前送。命中后靶面先退，矛尖停下，肩再压进，最后沿杆回抽。挥空时越过靶位，手臂继续前伸再收回。' },
  ], true),
  ...edition('planted', '定格版', plantedSpear, true),
  grip, game,
];

// Draft IDs are permanent review links scoped to a weapon.
function bladeVersions(double: boolean) {
  const turn = double ? '低处收肘，保留握法，用对侧刃从左下回撩。' : '右拳还在向左下方走，前臂已经开始转刃，随即从低处回撩。';
  const link = { group: '动作集', trace: '刃口轨迹', status: '动作试作' } as const;
  return edition('cut', '挥砍版', [
    { ...link, draft: 25, button: 'triple', label: '三连击', strokes: [21, 22, 23], loop: true,
      note: '右上起刀，沿斜线切到左下。' + turn + '第三击顺势向右后方高举，转肩带肘向下重斩，刃口过靶后继续走向左下方。' },
    { ...link, draft: 24, button: 'pair', label: '前两击', strokes: [21, 22], status: '分段预览',
      note: '正手斜斩后顺势收刀。' + turn + '左手在刀刃到达前把灯收向身侧。' },
    { ...link, draft: 21, button: 'forehand', label: '第一击 · 正手斜斩', name: '正手斜斩', short: '斜斩',
      note: '右肩后收，屈肘提刀。右拳先过中线，刃口跟着斜切，离靶后继续沉到左下方。' },
    { ...link, draft: 22, button: 'backhand', label: '第二击 · 反手回撩', name: '反手回撩', short: '回撩',
      note: turn + '拳随肩肘向右上方带出，靶头沿刃口的方向偏转。' },
    { ...link, draft: 23, button: 'sweep', label: '第三击 · 高位重斩', name: '高位重斩', short: '重斩',
      note: '右臂向右后方高举，肩先回转，肘向前下方展开。刃口命中后短暂受阻，肩和拳继续下沉，带刀向左下切出。挥空时走完更长的弧线再收刀。' },
  ]);
}

function versionsFor(id: string): Version[] {
  const blade = bladeEdges[id];
  if (blade) return [...bladeVersions(blade.double), grip, game];
  if (id === 'crowbar') return crowbar;
  if (id === 'short_spear') return shortSpear;
  const spear = spearHeads[id];
  if (spear) return [...spearDriveVersions(spear), grip, game];
  const club = clubHeads[id];
  if (club) return [...clubVersions(club), grip, game];
  const head = hammerHeads[id];
  if (!head) return [grip, game];
  const claw = id === 'claw_hammer';
  const front = head.front.label, back = head.back.label;
  const trace = front + ' / ' + back + '轨迹';
  const status = claw ? '已验收' : '动作试作';
  return [
    { draft: 10, group: '动作集', button: 'triple', label: '三连击', strokes: [7, 8, 6], loop: true,
      trace, status, note: `正手斜砸后用${back}反击，借上扬的余势接过顶重砸。开启连打可检查第三击到第一击。` },
    { draft: 9, group: '动作集', button: 'pair', label: '前两击', strokes: [7, 8],
      trace, status: '分段预览', note: '正手随挥转入反手。逐击切换命中或挥空，观察变向和收招。' },
    { draft: 7, group: '动作集', button: 'forehand', label: '第一击 · 正手斜砸', name: '正手斜砸', short: '正手',
      status, note: `右肩后撤蓄力，${claw ? '平锤面' : front}从右上斜过目标，随挥至身体左下方。` },
    { draft: 8, group: '动作集', button: 'backhand', label: '第二击 · 反手回击', name: '反手回击', short: '反手',
      trace: back + '轨迹', once: true, status: '分段预览', note: `从左下收势反向转肩，${claw ? '叉尖' : back}向右前上方挥出。单击回到待机时停播。` },
    { draft: 6, group: '动作集', button: 'sink', label: claw ? '第三击 · V6 斜握沉肘' : '第三击 · 过顶重砸', name: '过顶重砸', short: '过顶',
      plot: 'angles', status, note: claw ? '保留 V6 过顶重砸原片。锤柄斜过掌心，肘部提前下沉，锤面延续 V4 的位置和朝向。'
        : `锤柄斜过掌心，肘部提前下沉，${front}从头顶向前砸落。` },
    ...(claw ? clawHistory : [grip]),
    game,
  ];
}

const tracks = {
  sweep: '横扫', rise: '上撩', hook: '钩割', thrust: '直刺', chain: '链击',
  drop: '下砸', cast: '投掷', rail: '发射',
};

function item(base: WeaponBase) {
  const versions = versionsFor(base.id);
  const track = tracks[motions[base.id]!.track as keyof typeof tracks] ?? '出手';
  const combo = versions.find(v => v.strokes?.length === 3);
  const stages = [0, 1, 2].map(i => combo?.strokes?.[i]);
  return { base, versions, track, combo, stages };
}

export const library = bases.filter(isWeapon).filter(base => hasMotionStudy(base.id)).map(item);
export type Item = ReturnType<typeof item>;
export const defaultItem = library.find(w => w.base.id === 'claw_hammer') ?? library[0]!;

export function strokeVersions(item: Item, version: Version) {
  return version.strokes?.map(draft => item.versions.find(v => v.draft === draft)!) ?? [version];
}
