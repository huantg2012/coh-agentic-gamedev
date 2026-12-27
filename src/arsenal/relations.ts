import type { Entry, Relation } from './graph';
import { get } from './graph';
import { affixes, catalog, category, rawStats } from '@/systems/arsenal/catalog';
import { amountText } from '@/systems/arsenal/describe';

function family(n: Entry) {
  if (n.kind === 'root') return '分类';
  if (n.kind === 'family') return '可用物品';
  if (n.key === 'weapon') return '武器类型';
  if (n.key === 'armor') return '穿戴部位';
  if (n.kind === 'section' && n.section === 'relic') return '能力与物品';
  if (n.kind === 'section') return '浏览' + n.name;
  return '组内条目';
}

/** A spoke always has the same meaning as its neighbours. Start at the
 * catalogue, the matching equipment or the actual loadout, not a guide link. */
export function relations(n: Entry) {
  const by = new Map<string, Relation[]>();
  const preferred = n.children.length
    ? family(n)
    : (
        {
          stat: '基础物品',
          affix: '适配装备',
          mechanism: '适配装备',
          cost: '代价来源',
          build: '穿戴实物',
          breach: '专长来源',
          relic: '破封专长',
          charm: '佩挂收益',
        } as Partial<Record<Entry['kind'], string>>
      )[n.kind];
  const items = [...n.children.map((key) => ({ key, label: family(n) })), ...n.links];
  if (!items.length && n.parent) items.push({ key: n.parent, label: '所属分类' });
  for (const r of items) {
    if (!by.has(r.label)) by.set(r.label, []);
    by.get(r.label)!.push(r);
  }
  if (preferred && by.has(preferred)) return new Map([[preferred, by.get(preferred)!], ...by]);
  return by;
}

export function legend(n: Entry, label: string) {
  const name = '「' + n.name + '」';
  const words: Record<string, string> = {
    穿戴实物: name + '的原搭配用到了这些装备。可在详情对照不同穿法。',
    关键词缀: name + '把这些词缀分配在不同装备上。',
    随身工具: name + '还带了这些污染物。',
    整件破封: name + '在这些用途上消耗整件污染物。',
    增加属性: name + '提高这项属性。具体数值取决于档位。',
    相关属性: '这些属性会参与' + name + '的结算。',
    适配装备:
      name + '可以出现在这些装备的' + (n.kind === 'affix' && affixes[n.id]?.side === 'P' ? '前' : '后') + '缀位。',
    对应词缀: '这些词缀能提高' + name + '。',
    基础物品: '这些装备自带' + name + '。数值表示每件的基础贡献。',
    联动机制: '这些机制会改变或使用' + name + '的数值。',
    代价来源: '这些装备都要承担' + name + '的代价。',
    异化代价: (n.kind === 'charm' ? '挂上' : '使用') + name + '要承担这些代价。',
    关联构筑: '这些搭配示例用到了' + name + '。',
    规则: '查看与' + name + '有关的规则。',
    撕开裂伤: '这些机制可以消耗' + name + '留下的裂伤。',
    造成裂伤: '这些机制可以预先留下裂伤，供' + name + '使用。',
    余火去向: '这些机制能使用' + name + '提供的余火。',
    余火来源: '这些机制能为' + name + '提供余火。',
    限制敌人行动: '这些能力能限制敌人的行动，使' + name + '有机会触发。',
    破封专长: '整件消耗' + name + '时，这项用途享受专长加成。',
    原能力代价: '使用' + name + '的原能力要付出这些代价。',
    简易破封: '整件消耗' + name + '也能用于这些用途，效果按简易破封计算。',
    专长来源: '这些污染物擅长' + name + '，每次破封都会消耗整件。',
    简易来源: '这些污染物可用于' + name + '，效果按简易破封计算。',
    佩挂收益: '挂上' + name + '会增加这项属性。',
  };
  if (n.kind === 'root' || (n.children.length && family(n) === label)) return '';
  return words[label] || n.name + ' · ' + label;
}

export function qualifier(n: Entry, other: Entry) {
  if (other.kind === 'base') {
    const b = catalog[other.id]!;
    const amount = n.kind === 'stat' && rawStats(b).find(([key]) => key === n.id);
    return amount ? '+' + amountText(amount[0], amount[1]) : category(b);
  }
  if (other.kind === 'affix' || other.kind === 'mechanism') return get(other.parent).name;
  return '';
}
