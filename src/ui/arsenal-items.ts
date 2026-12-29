import { KEEPER_KIT } from '@/generated/outfit-data';
import { styles, availableItem } from '@/systems/arsenal/melee';
import { wornIds, type InventoryItem } from '@/types/inventory-types';
import type { InventoryStore } from '@/systems/inventory-store';
import type { InventoryPanelItem, InventoryPanelMode } from './dom/inventory-panel';
import {
  type Base,
  type Mechanism,
  armorSlot,
  baseOf,
  charms,
  debts,
  gearOf,
  groups,
  gearName,
  category,
  isWeapon,
  affixes,
  directionBlock,
  directedRoll,
  gearWeight,
  mechanics,
  mechanismPool,
  offeringNeed,
  weaponSpec,
} from '@/systems/arsenal/catalog';
import { seconds } from '@/systems/arsenal/wording';
import { gradeStats } from '@/systems/arsenal/history';
import { describe, gearQuality, price, statText } from '@/systems/arsenal/describe';
import { breachOptions, toolDebt, useOf } from '@/systems/arsenal/tools';
import { getCatalogDefinition, getContaminantSlot } from '@/systems/contaminant-catalog';
import { outfitIcon, outfitModelId } from '@/systems/outfit/catalog';
import { sightExample } from './sight-example';
import { forecast, fitWeight } from './arsenal-fitting';

type Piece = Exclude<InventoryItem, { kind: 'contaminant' }>;
type Relic = Extract<InventoryItem, { kind: 'contaminant' }>;
const pieceSlot = (b: Base) => isWeapon(b) ? 'weapon' : armorSlot(b);
const spareGroup = (item: Piece, b: Base) => item.kind + ':' + category(b);

/** Rebuild with each panel snapshot. Keep individual sources even when two
 * equipped effects conflict, since a preview replaces just one slot. */
export function indexPieces(store: InventoryStore, mode: InventoryPanelMode, items = store.getItems()) {
  const eq = store.getEquipment();
  const worn = new Set(wornIds(eq));
  const disabled = new Set(eq.disabled);
  const spares = new Map<string, Set<string>>();
  const effects: { slot: ReturnType<typeof pieceSlot>; effect: Mechanism }[] = [];
  if (mode !== 'rift') {
    for (const item of items) {
      if (item.kind === 'contaminant') continue;
      const g = gearOf(item)!;
      if (g.stage !== 'tool') continue;
      const b = baseOf(g);
      if (!b) continue;
      if (item.location.kind === 'stash' && availableItem(item)) {
        const key = spareGroup(item, b);
        const group = spares.get(key) ?? new Set<string>();
        group.add(item.id);
        spares.set(key, group);
      }
      if (mode === 'catalog' && worn.has(item.id) && !disabled.has(item.id) && g.roll?.mechanism)
        effects.push({ slot: pieceSlot(b), effect: mechanics[g.roll.mechanism]! });
    }
  }
  return { mode, eq, worn, disabled, spares, effects, history: store.getGearHistory() };
}

function improvement(index: ReturnType<typeof indexPieces>, item: Piece, old: ReturnType<typeof describe>, life?: number) {
  const g = gearOf(item)!;
  const base = old.b;
  const end = old.words[old.words.length - 1]!;
  const slot = pieceSlot(base);
  const enabled = index.effects.filter((source) => source.slot !== slot);
  return mechanismPool(base).flatMap((f) => {
    const next = directedRoll(g, f.id);
    if (!next) return [];
    const same = enabled.find(({ effect }) => effect.group === f.group)?.effect;
    const warning =
      same
        ? '与在身的「' + same.name + '」同组，出发前须停用一项。'
        : enabled.length >= 3
          ? '在身已有三项效果，出发前须停用一项。'
          : '';
    const changed = { ...g, roll: next };
    const weapon = weaponSpec(changed);
    const nextLife = weapon?.maxUses;
    const nextWeight = weapon?.weight ?? gearWeight(changed);
    const loss = life !== nextLife ? `成熟耐久 ${life} → ${nextLife}`
      : old.weight !== nextWeight ? `重量 ${fitWeight(old.weight)} → ${fitWeight(nextWeight)}`
      : end.text.replace(/。$/, '');
    return [
      {
        id: f.id,
        name: groups[f.group] + ' · ' + f.name,
        result: weapon?.name ?? gearName(changed),
        loss: end.label.replace(' · 特殊效果', '') + '　' + loss,
        gain: f.text,
        retained: next.prefix ? old.words[0]?.label : undefined,
        need: offeringNeed(changed),
        warning,
      },
    ];
  });
}

export function projectPiece(
  store: InventoryStore,
  item: Piece,
  inField: boolean,
  index = indexPieces(store, inField ? 'rift' : 'catalog'),
): Partial<InventoryPanelItem> & { name: string } {
  const g = gearOf(item)!,
    eq = index.eq,
    disabled = index.disabled.has(item.id);
  const d = describe(g, disabled, inField && !store.getRun()?.meleeVersion),
    b = d.b;
  const slot = isWeapon(b) ? undefined : armorSlot(b);
  const assigned = slot ? eq[`${slot}Id`] : eq.weaponId;
  const maxDurability = slot ? undefined : weaponSpec(g)?.maxUses;
  const ready = g.stage === 'tool';
  const trait = d.fixed.join('　');
  const stats = d.rows.map((row) => ({ label: row[0]!, value: row[1]! }));
  if (!ready) stats.unshift({ label: '供奉进度', value: `${g.impactCharges} / ${d.need}` });
  const statsOnItem = [g.roll?.prefix, g.roll?.suffix].filter((v) => v !== undefined);
  const words = d.words.map((word, position) => {
    const value = statsOnItem[position];
    return value ? { ...word, condition: affixes[value.id]!.when } : { ...word, mechanism: d.f?.id, disabled };
  });
  const more = [{ label: '异化征兆与应对', text: d.costs.text }];
  if (d.a?.combo) more.unshift({ label: '连续出招', text: styles[b.id]!.role + '。' });
  if (!inField) {
    const group = index.spares.get(spareGroup(item, b));
    const backups = group ? group.size - Number(group.has(item.id)) : 0;
    stats.push({ label: '库中同类替补', value: String(backups) });
    const log = index.history;
    const history = log?.byBase[b.id];
    if (history) {
      const same = gradeStats(log, d.rank.quality_rank, b.id);
      const rates = [
        same.returnRate === undefined ? '' : `带回 ${same.returned} / ${same.seen} 件（${Math.round(same.returnRate * 100)}%）`,
        same.firstRate === undefined ? '' : `带回后首次携出 ${same.first} / ${same.returned} 件（${Math.round(same.firstRate * 100)}%）`,
        same.lost ? `遗失 ${same.lost} 件` : '',
        same.recoveryAverage === undefined ? '' : `重新带回 ${same.recovered} 次，平均用时 ${same.recoveryAverage.toFixed(1)} 趟`,
      ].filter(Boolean);
      more.push({
        label: '同款装备记录',
        text: `见过 ${history.seen} 件，带回 ${history.returned} 件，完成供奉 ${history.matured} 件。带入裂隙 ${history.carried} 次，遗失 ${history.lost} 件，用尽 ${history.spent} 件。`
          + (rates.length ? `\n${d.rank.display_name}同款　${rates.join('，')}。` : ''),
      });
    }
  }
  const keywords = [
    b.name,
    d.rank.legacy_name + d.name,
    d.rank.legacy_name + b.name,
    d.rank.display_name + b.name,
    !isWeapon(b) && b.legacy_name,
    category(b),
    d.f && groups[d.f.group],
    ...d.words.map((x) => x.label + ' ' + x.text),
    ...(!ready ? ['待成熟', '供奉' + g.impactCharges, '需' + d.need + '点'] : []),
  ]
    .filter(Boolean)
    .join(' ');
  const blocked = index.mode === 'catalog' ? directionBlock(g) : undefined;
  return {
    name: d.name,
    baseName: b.name,
    keywords,
    apparelSlot: slot,
    quality: d.rank.display_name,
    qualityRank: d.rank.quality_rank,
    usesRemaining: !slot && ready ? g.usesRemaining : undefined,
    maxDurability,
    equippedLabel: assigned === item.id ? (slot ? category(b) : '在手') : undefined,
    icon: outfitIcon(outfitModelId(item)),
    flaw: d.costs.label,
    trait,
    description: [
      category(b),
      d.origin,
      trait,
      ready ? (slot ? '整趟有效' : '命中耗 1 耐久，挥空不耗') : '供奉完成后可带入裂隙',
    ]
      .filter(Boolean)
      .join(' · '),
    stats,
    words,
    explanations: more,
    offering: ready ? undefined : { current: g.impactCharges, need: d.need },
    directReason: blocked,
    direct: blocked === '' ? improvement(index, item, d, maxDurability) : undefined,
  };
}

export function comparison(store: InventoryStore, item: Piece, growth: number) {
  const g = gearOf(item)!,
    b = baseOf(g)!;
  const slot = pieceSlot(b);
  if (store.isEquipped(item.id) || !store.usesArsenal()) return '';
  const view = store.compareAfterOffering(item.id);
  if (!view) return '';
  const before = forecast(view, {}, growth),
    after = forecast(view, { slot, id: item.id }, growth);
  const rows = Object.entries(after.rows).filter(([k, x]) => before.rows[k]?.value !== x.value);
  const current = view.getEquipment()[`${slot}Id` as const];
  const equipped = current && gearOf(view.getItem(current)!);
  const worn = equipped ? gearName(equipped) + ' · ' + gearQuality(equipped).display_name : slot === 'weapon' ? null : KEEPER_KIT[slot].name;
  const label = (g.stage === 'defense' ? '供奉后试装' : '试装') +
    (worn ? ' · 替换' + worn : ' · 当前未装备武器');
  if (after.error) return label + '\n' + after.error;
  // In storage or inspecting loot, there is no selected grade for the next trip.
  const { from, to, conditions } = sightExample(before.sight, after.sight);
  const showSight = from !== to && !after.conflicts.length && after.own <= after.capacity;
  return [
    label,
    '只计入身上的装备，按在平地上行走、没有追兵时估算。',
    ...(showSight ? [`视距示例　${from} → ${to}`, conditions] : []),
    ...rows.map(([k, x]) => k + '　' + (before.rows[k]?.value ?? '—') + ' → ' + x.value),
    ...after.notes.map((n) => n.text),
  ].join('\n');
}

export function charmDetail(id: string) {
  const x = charms[id];
  if (!x) return {};
  return {
    trait: statText(x.stat, x.value),
    flaw: price(x.debt),
    description: x.hint + '。系上才生效。灯饰不占负重，撤离失败后仍可使用。',
  };
}
export function relicUsage(store: InventoryStore, item: Relic): Partial<InventoryPanelItem> {
  const c = item.contaminant;
  const cost = toolDebt(c);
  if (!store.usesArsenal() || !cost) return {};
  const activeMode = store.getEquipment().breach?.[item.id];
  const def = getCatalogDefinition(c);
  const originalPassive = getContaminantSlot(c) === 'passive';
  const hint = (def?.familyId && useOf(def.familyId)?.hint) || debts[cost]!.hint;
  const modes = breachOptions(c).map((x) => {
    const charge = x.charges.map(price).join('，');
    const time = seconds(x.time);
    const requirement = {
      rush: '靠近未翻找的物资堆使用，僵指会增加用时',
      heal: '生命未满',
      purge: '身上有污染',
      shield: '没有代伤时可用，抵挡下一次普通敌人的攻击，12 秒后失效',
      free: '只有被地面拖慢时才能使用。仍会受到地面伤害',
      trace: '走过一段路后可用，足迹显示 8 秒',
    }[x.kind];
    return {
      kind: x.kind,
      title: x.short,
      label: x.label,
      info: `${requirement}。基础用时 ${time}，${x.entry.mobile ? '可走动' : '须站定'}。成功后用完整件物品，负重减少 ${fitWeight(store.getWeight(item))}。`,
      cost: charge,
    };
  });
  const chosen = modes.find((m) => m.kind === activeMode);
  return {
    activeMode,
    modes,
    originalPassive,
    trait: price(cost),
    flaw: chosen?.cost ?? price(cost),
    explanations: [
      { label: '原能力 · ' + price(cost), text: hint + '。' + debts[cost]!.response + '。' },
      ...modes.map((m) => ({ label: m.label, text: m.info + m.cost + '。' })),
    ],
  };
}
