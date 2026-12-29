import { armor, effects, wp, ap, stats, costs, breach, uses, charms, qualities } from '@/generated/arsenal-data';
import { hasMotionStudy } from './motion-workshop';
import {
  CATALOG_ITEMS,
  CATALOG_ABILITIES,
  CATALOG_APPEARANCES,
  CATALOG_OFFERINGS,
} from '@/generated/contaminant-catalog-data';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { WEAPON_DATA } from '@/generated/weapon-data';
import {
  bases as allBases,
  isWeapon,
  category,
  statPool,
  mechanismPool,
  statDefs,
  debts,
  rawStats,
  gates,
  groups,
  attackModes,
  affixes,
  mechanics,
} from '@/systems/arsenal/catalog';
import { experiments, outfits } from '@/systems/arsenal/cases';
import { price } from '@/systems/arsenal/describe';
import { specialty } from '@/systems/arsenal/tools';
import { categoryPools } from '@/systems/arsenal/loot';
import { outfitIcon } from '@/systems/outfit/catalog';
import type { Contaminant } from '@/types/game-types';

export type Section =
  | 'weapon'
  | 'armor'
  | 'stat'
  | 'affix'
  | 'mechanism'
  | 'cost'
  | 'relic'
  | 'breach'
  | 'charm'
  | 'build'
  | 'guide';
export type NodeKind =
  | 'root'
  | 'section'
  | 'group'
  | 'base'
  | 'stat'
  | 'affix'
  | 'mechanism'
  | 'cost'
  | 'relic'
  | 'legacy'
  | 'breach'
  | 'charm'
  | 'build'
  | 'family'
  | 'shell'
  | 'offering'
  | 'guide';
export type Relation = { label: string; key: string };
export type Entry = {
  key: string;
  id: string;
  kind: NodeKind;
  section: Section | '';
  name: string;
  desc: string;
  parent: string;
  tags: string;
  image?: string;
  children: string[];
  links: Relation[];
};
export const entries = new Map<string, Entry>();
export const root = 'all';
export const get = (key: string) => entries.get(key)!;
const normalize = (str: string) => str.toLocaleLowerCase().replace(/[\s·、，/：。%「」\-_.]+/g, '');
function add(key: string, kind: NodeKind, name: string, parent: string, desc: string, image?: string, aliases = '') {
  if (entries.has(key)) throw Error('图谱编号重复 ' + key);
  const section = kind === 'section' ? (key as Section) : (get(parent)?.section ?? '');
  const node: Entry = {
    key,
    id: key.split(':').pop()!,
    name,
    kind,
    parent,
    desc,
    image,
    section,
    tags: normalize([name, aliases, key, desc, get(parent)?.name].join(' ')),
    children: [],
    links: [],
  };
  entries.set(key, node);
  if (parent) get(parent).children.push(key);
  return node;
}
function link(a: string, b: string, relation: string, inverse: string) {
  if (a === b) return;
  const first = get(a),
    second = get(b);
  if (!first || !second) throw Error('缺少图谱条目 ' + a + ' ' + b);
  if (!first.links.some((x) => x.key === b)) first.links.push({ key: b, label: relation });
  if (!second.links.some((x) => x.key === a)) second.links.push({ key: a, label: inverse });
}
add(root, 'root', '装备系统', '', '选择图中任一分支，沿连线查看适配关系、能力与代价。');
const bases = allBases.filter(b => !isWeapon(b) || hasMotionStudy(b.id));
const sections: [Section, string, string, string][] = [
  ['weapon', '武器', '六类武器，每件都有独立的范围、节奏与出手动作。', 'crowbar'],
  ['armor', '防具', '八个穿戴位置，防护、负重与行动代价都计入整套行装。', 'coat_pearl'],
  ['relic', '污染物', '供奉揭晓用途后，出发前可选择分次使用原有能力，或整件破封。', 'amber_beetle'],
  ['breach', '破封', '用掉整件污染物，换取一次恢复、防护或探索能力。', 'salted_vial'],
  ['charm', '灯饰', '已发现的藏品可选一件挂在灯上，不占负重，仍有异化。', 'paper_spiral'],
  ['build', '构筑', '切换同组装备或场景，观察哪些联动能改变战果。', 'sabre'],
  ['mechanism', '机制后缀', '每趟最多开启三条，每组一条。停用机制仍保留本件代价。', 'wrist_dial'],
  ['affix', '数值词缀', '前缀提供稳定收益，数值后缀要满足相应条件才生效。', 'head_net'],
  ['stat', '属性', '查看计算方式、数值上限以及有哪些装备可以提供该属性。', 'mask_range'],
  ['cost', '异化', '每件装备都有代价。多件装备的同种异化会叠加，卸下装备后它的异化随之消失。', 'chain_sickle'],
  ['guide', '规则', '了解如何获得、供奉、穿戴和带回物品。', 'wax_parcel'],
];
for (const [id, name, desc, img] of sections) add(id, 'section', name, root, desc, img);
const guides = [
  [
    'loot',
    '发现与定向',
    '薪柴堆可能出武器或防具，每趟首杀必掉一件防具。寻物偏好只影响款式，不改变受染档位。',
    'crowbar',
  ],
  [
    'rank',
    '受染与词缀',
    '沾染没有词缀，侵染有一条，深染与尽染各有一前一后。机制后缀与数值后缀共用一个位置。受染档位在拾获时已经确定。',
    'hook_spear',
  ],
  [
    'offer',
    '供奉与定向改造',
    '武器、防具与污染物共用供奉位。装备通常需 3 点，定向改造需 4 点。',
    'brass_back_buckle',
  ],
  [
    'carry',
    '负重与出发',
    '带进裂隙和途中捡到的物品都有重量，只有穿戴的装备能提供属性。出发后无法换装。',
    'waist_pouch',
  ],
  ['combat', '攻击与耐久', '按一次攻击键出手一次。一击无论打中多少个目标，都只消耗 1 点耐久。挥空不消耗耐久。', 'pick_hammer'],
  [
    'wound',
    '裂伤与受限',
    '再次击中有裂伤的敌人时，会撕开裂伤，多造成 6 点伤害。减速、凝滞、绊停或重压都会限制敌人的行动。',
    'serrated_sickle',
  ],
  ['fire', '余火', '开启取火或用火机制后，提灯可存两份余火。一次行动最多得一份，用火的行动不再产火。', 'head_lamp'],
  ['shield', '代伤', '一份代伤持续 12 秒，在下次普通敌人攻击时一次用完。巨兽和环境伤害不会消耗它。', 'wrist_bracer'],
  ['p', '污染与同化', '污染达到 75 时，高污染词缀开始生效。在同一趟首次搜完当地两处或满污后继续停留，都会增加当地同化。析污只降低当前污染。', 'mask_filter'],
  [
    'return',
    '归返与损失',
    '撤离时带回仍持有的实物。失陷或主动放弃会失去携入与拾获的物品，留在基地的物品不受影响。',
    'foot_boot',
  ],
];
for (const [key, name, text, image] of guides)
  add('guide:' + key, 'guide', name!, 'guide', text!, image,
    key === 'rank' ? '品质与词缀 ' + qualities.map(q => q.legacy_name).join(' ') : '');
for (const group of [...categoryPools('weapon'), ...categoryPools('apparel')]) {
  const rows = bases.filter((b) => category(b) === group);
  add(
    'group:' + group,
    'group',
    group,
    'type' in rows[0]! ? 'weapon' : 'armor',
    '发现同组所有在裂隙中能找到的装备后，可以标记其中一件。',
    rows[0]!.id,
  );
}
for (const b of bases) {
  const info = 'type' in b ? attackModes[b.mode] + ' · ' + b.shape : b.shape;
  const aliases =
    'type' in b
      ? [
          b.grip,
          b.attack,
          ...Object.values(WEAPON_DATA)
            .filter(() => b.id === 'crowbar')
            .map((w) => w.name),
        ]
      : [b.legacy_name, b.wear];
  add(
    'base:' + b.id,
    'base',
    b.name,
    'group:' + category(b),
    info,
    b.id,
    [...aliases, debts[b.cost]!.name, ...rawStats(b).map(([id]) => statDefs[id]!.name),
      ...qualities.flatMap(q => [q.display_name + b.name, q.legacy_name + b.name])].join(' '),
  );
}
for (const s of stats) add('stat:' + s.id, 'stat', s.name, 'stat', s.rule, undefined, s.where);
for (const c of costs)
  add('cost:' + c.id, 'cost', c.name, 'cost', price(c.id), undefined, c.hint + c.on + c.response);
for (const side of ['P', 'S'])
  for (const kind of ['w', 'a']) {
    const title = (kind === 'w' ? '武器' : '防具') + (side === 'P' ? '前缀' : '数值后缀');
    add(
      'pool:' + kind + side,
      'group',
      title,
      'affix',
      side === 'P' ? '常驻属性与本件收益。' : '条件成立时自动生效。',
    );
    for (const v of kind === 'w' ? wp : ap)
      if (v.side === side) {
        const key = 'affix:' + v.id;
        add(
          key,
          'affix',
          v.name,
          'pool:' + kind + side,
          gates[v.when] + ' · ' + statDefs[v.stat]!.name,
          undefined,
          v.scope,
        );
        link(key, 'stat:' + v.stat, '增加属性', '对应词缀');
      }
  }
for (const [key, name] of Object.entries(groups))
  add('effect:' + key, 'group', name, 'mechanism', '同组只能开启一条。');
for (const f of effects) {
  add('mechanism:' + f.id, 'mechanism', f.name, 'effect:' + f.group, f.text, undefined, f.weapons + ' ' + f.armor);
  for (const s of f.stat.split('/')) if (statDefs[s]) link('mechanism:' + f.id, 'stat:' + s, '相关属性', '联动机制');
  if (f.group === 'source' || f.group === 'sink') link('mechanism:' + f.id, 'guide:fire', '规则', '余火机制');
  if (['wound', 'mark'].includes(f.group) || f.id === 'pin' || f.id === 'extract')
    link('mechanism:' + f.id, 'guide:wound', '规则', '裂伤与受限');
  if (f.stat === 'shield' || f.fact === 'blocked') link('mechanism:' + f.id, 'guide:shield', '规则', '代伤联动');
}
for (const from of effects)
  for (const to of effects) {
    if (from.group === 'source' && to.group === 'sink')
      link('mechanism:' + from.id, 'mechanism:' + to.id, '余火去向', '余火来源');
    if (from.group === 'mark' && (to.group === 'wound' || to.id === 'extract'))
      link('mechanism:' + from.id, 'mechanism:' + to.id, '撕开裂伤', '造成裂伤');
  }
for (const b of bases) {
  const key = 'base:' + b.id;
  for (const [id] of rawStats(b)) link(key, 'stat:' + id, '固有属性', '基础物品');
  link(key, 'cost:' + b.cost, '异化代价', '代价来源');
  for (const m of mechanismPool(b)) link(key, 'mechanism:' + m.id, '机制后缀', '适配装备');
  for (const side of ['P', 'S'] as const)
    for (const w of statPool(b, side)) link(key, 'affix:' + w.id, side === 'P' ? '常驻前缀' : '条件后缀', '适配装备');
}
for (const b of breach) {
  const key = 'breach:' + b.kind,
    ex = b.extra === '-' ? '' : '、' + debts[b.extra]!.name;
  add(
    key,
    'breach',
    b.name,
    'breach',
    b.hint + ' · ' + debts[b.debt]!.name + ex,
    undefined,
    {
      heal: '治疗回血补血生命',
      purge: '净化解毒消除污染降污',
      shield: '护盾抵挡伤害',
      free: '解控减速',
      trace: '路径足迹回程',
      rush: '加速翻找搜刮',
    }[b.kind],
  );
  for (const id of [b.debt, b.extra]) if (id !== '-') link(key, 'cost:' + id, '异化代价', '破封来源');
  if (b.kind === 'heal' || b.kind === 'purge') link(key, 'mechanism:overflow', '溢出用途', '恢复来源');
  if (b.kind === 'shield') link(key, 'guide:shield', '保护规则', '代伤来源');
}
for (const u of uses) {
  const a = CATALOG_ABILITIES[u.family],
    id = 'family:' + u.family,
    b = breach.find((b) => b.name === u.open)!;
  const shell = Object.values(CATALOG_ITEMS).find((c) => c.familyId === u.family)!;
  add(id, 'family', u.use, 'relic', a.targetContract, shell.id);
  link(id, 'breach:' + b.kind, '破封专长', '原能力');
  link(id, 'cost:' + u.debt, '使用代价', '原能力');
  if (['tripwire', 'solidify', 'slow_zone'].includes(u.family))
    for (const m of ['pin', 'stagger']) link(id, 'mechanism:' + m, '受限联动', '限制敌人行动');
}
for (const d of Object.values(CATALOG_ITEMS)) {
  if (!d.familyId) continue;
  const u = uses.find((v) => v.family === d.familyId)!,
    key = 'relic:' + d.id;
  add(key, 'relic', d.name, 'family:' + d.familyId, d.description, d.id, u.open + ' ' + debts[u.debt]!.name);
  link(key, 'cost:' + u.debt, '原能力代价', '污染物');
  for (const b of breach)
    if (b.name === u.open || ['heal', 'purge'].includes(b.kind))
      link(
        key,
        'breach:' + b.kind,
        b.name === u.open ? '破封专长' : '简易破封',
        b.name === u.open ? '专长来源' : '简易来源',
      );
}
for (const c of charms) {
  add('charm:' + c.id, 'charm', c.name, 'charm', c.hint, c.id, debts[c.debt]!.name + statDefs[c.stat]!.name);
  link('charm:' + c.id, 'cost:' + c.debt, '异化代价', '灯饰');
  link('charm:' + c.id, 'stat:' + c.stat, '佩挂收益', '灯饰');
}
add('shells', 'group', '未知外壳', 'relic', '外壳决定携行重量。获得时不会显示壳内真名。', 'wax_parcel');
for (const x of Object.values(CATALOG_APPEARANCES))
  add('shell:' + x.id, 'shell', x.name, 'shells', '重量 ' + x.weight / 10 + ' · 供奉揭晓', x.id);
add('offerings', 'group', '供奉反应', 'relic', '供奉时的反应独立于物件最终的用途。');
for (const x of Object.values(CATALOG_OFFERINGS))
  add('offering:' + x.id, 'offering', x.name, 'offerings', x.description);
add('legacy', 'group', '旧藏工具', 'relic', '旧库存保留原有用途，仍可选择破封。');
for (const d of Object.values(CONTAMINANT_DATA).filter((x) => x.active)) {
  const id = 'legacy:' + d.id;
  add(id, 'legacy', d.displayNameTool, 'legacy', d.summaryTool, d.id);
  const key = specialty({
    id: d.id,
    type: d.id,
    stage: 'tool',
    usesRemaining: 1,
    impactCharges: 3,
    rarity: 'common',
  } as Contaminant);
  if (key) link(id, 'breach:' + key, '破封专长', '旧藏来源');
  link(id, 'cost:' + (d.toolType === 'passive' ? 'stiff' : 'sting'), '工具代价', '旧藏来源');
}
for (const b of [...experiments, ...outfits]) {
  const key = 'build:' + b.id,
    specs = 'pairs' in b ? [...b.pairs.map((x) => x[0]!), ...b.fixed] : b.settings;
  add(key, 'build', b.name, 'build', 'ask' in b ? b.ask : b.text, undefined, 'branch' in b ? b.branch : '同装换缀');
  for (const spec of specs) {
    const [base, ...words] = spec.split(' ');
    link(key, 'base:' + base, '穿戴实物', '关联构筑');
    for (const word of words) {
      const name = word.split('.')[0]!;
      if (!affixes[name] && !mechanics[name]) throw Error('样例未知词缀 ' + name);
      link(key, (mechanics[name] ? 'mechanism:' : 'affix:') + name, '关键词缀', '关联构筑');
    }
  }
  if ('scene' in b)
    for (const [id, mode] of b.scene.tools ?? []) {
      link(key, 'relic:' + id, '随身工具', '关联构筑');
      if (typeof mode === 'number') link(key, 'breach:' + breach[mode]!.kind, '整件破封', '关联构筑');
    }
}
for (const [id, links] of Object.entries({
  loot: ['weapon', 'armor', 'guide:rank'],
  rank: ['affix', 'mechanism', 'guide:offer'],
  offer: ['offerings', 'shells', 'relic'],
  carry: ['stat:carry', 'stat:load', 'stat:move', 'family:capacity'],
  combat: ['weapon', 'stat:force', 'stat:haste', 'stat:life', 'stat:quiet', 'stat:clean'],
  wound: ['stat:slow', 'family:tripwire', 'family:slow_zone', 'family:solidify'],
  p: ['stat:ward', 'stat:seal', 'stat:clean', 'stat:hide', 'breach:purge', 'cost:leak'],
  return: ['guide:offer', 'guide:carry', 'guide:loot'],
}))
  for (const other of links) link('guide:' + id, other, '进一步了解', '规则');
export function pathOf(node: Entry): Entry[] {
  const path = [node];
  let p = node;
  while (p.parent) {
    p = get(p.parent);
    path.unshift(p);
  }
  return path;
}
export const records = [...entries.values()];
export function search(query: string, section = '') {
  const words = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  return records
    .filter((x) => x.key !== root && (!section || x.section === section) && words.every((q) => x.tags.includes(q)))
    .map((x) => ({
      x,
      rank: words.reduce(
        (n, q) =>
          n + (normalize(x.name) === q ? 10 : normalize(x.name).includes(q) ? 5 : normalize(x.id) === q ? 4 : 0),
        0,
      ),
    }))
    .sort((a, b) => b.rank - a.rank)
    .map((r) => r.x);
}
export const counts: Record<Section, number> = {
  weapon: bases.filter(isWeapon).length,
  armor: armor.length,
  stat: stats.length,
  affix: wp.length + ap.length,
  mechanism: effects.length,
  cost: costs.length,
  relic: Object.values(CATALOG_ITEMS).filter((d) => d.familyId).length,
  breach: breach.length,
  charm: charms.length,
  build: experiments.length + outfits.length,
  guide: guides.length,
};
export const icon = (n: Entry) => (n.image ? outfitIcon(n.image) : undefined);
