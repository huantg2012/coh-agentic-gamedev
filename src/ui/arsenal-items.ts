import { styles, availableItem } from '@/systems/arsenal/melee';
import type { InventoryItem } from '@/types/inventory-types';
import type { InventoryStore } from '@/systems/inventory-store';
import type { InventoryPanelItem } from './dom/inventory-panel';
import {
  armorSlot,
  baseOf,
  charms,
  debts,
  gearOf,
  groups,
  gearName,
  category,
  isWeapon,
  directedRoll,
  mechanismPool,
  weaponSpec,
} from '@/systems/arsenal/catalog';
import { describe, price, statText } from '@/systems/arsenal/describe';
import { breachOptions, toolDebt, useOf } from '@/systems/arsenal/tools';
import { getCatalogDefinition, getContaminantSlot } from '@/systems/contaminant-catalog';
import { outfitIcon } from '@/systems/outfit/catalog';
import { forecast, fitWeight } from './arsenal-fitting';

type Piece = Exclude<InventoryItem, { kind: 'contaminant' }>;
type Relic = Extract<InventoryItem, { kind: 'contaminant' }>;
export function improvement(store: InventoryStore, item: Piece) {
  const g = gearOf(item)!;
  if (
    g.stage !== 'defense' ||
    g.impactCharges > 0 ||
    !g.roll ||
    g.roll.directed ||
    g.roll.origin !== 'drop' ||
    !g.roll.rank
  )
    return;
  const base = baseOf(g)!;
  const old = describe(g);
  const end = old.words[old.words.length - 1]!;
  const current = store.getAssembly().effects;
  const eq = store.getEquipment();
  const replaced = store.getItem((isWeapon(base) ? eq.weaponId : eq[`${armorSlot(base)}Id`]) ?? '');
  const oldMechanism = replaced && gearOf(replaced)?.roll?.mechanism;
  return mechanismPool(base).flatMap((f) => {
    const next = directedRoll(g, f.id);
    if (!next) return [];
    const same = current[f.group],
      enabled = Object.values(current).filter((m) => m.id !== oldMechanism);
    const warning =
      same && same.id !== oldMechanism
        ? '与已开启的「' + same.name + '」同组，临行只能开一条。'
        : enabled.length >= 3
          ? '临行已开启三条机制，需停用一条。'
          : '';
    const result = gearName({ ...g, roll: next });
    return [
      {
        id: f.id,
        name: groups[f.group] + ' · ' + f.name,
        explanation: `改为「${result}」。${f.text}。${warning}
失去「${end.label}」${end.text}。${g.roll!.rank > 1 ? '保留前缀。' : ''}
供奉从 3 点增至 4 点。只可改一次，无法撤销。`,
      },
    ];
  });
}

export function projectPiece(
  store: InventoryStore,
  item: Piece,
  inField: boolean,
): Partial<InventoryPanelItem> & { name: string } {
  const g = gearOf(item)!,
    eq = store.getEquipment(),
    disabled = !!eq.disabled?.includes(item.id);
  const d = describe(g, disabled, inField && !store.getRun()?.meleeVersion),
    b = d.b;
  const slot = isWeapon(b) ? undefined : armorSlot(b);
  const assigned = slot ? eq[`${slot}Id`] : eq.weaponId;
  const ready = g.stage === 'tool';
  const trait = d.fixed.join('　');
  const stats = d.rows.map((row) => ({ label: row[0]!, value: row[1]! }));
  if (!ready) stats.unshift({ label: '供奉积累', value: `${g.impactCharges} / ${d.need}` });
  const history = store.getGearHistory()?.byBase[b.id];
  const more = [...d.words, { label: '异化征兆与应对', text: d.costs.text }];
  if (d.a?.combo) more.unshift({ label: '连续出招', text: styles[b.id]!.role + '。连击时刻从首次出手起算，假设每击命中。' });
  if (!inField) {
    const backups = store.getItems().filter((i) => {
      if (!availableItem(i) || i.id === item.id || i.location.kind !== 'stash' || i.kind !== item.kind) return false;
      const spare = gearOf(i),
        base = spare && baseOf(spare);
      return spare?.stage === 'tool' && base && category(base) === category(b);
    });
    stats.push({ label: '库中同类替补', value: String(backups.length) });
    if (history)
      more.push({
        label: '此基础物品的经历',
        text: `见过 ${history.seen} 件，带回 ${history.returned} 件，成熟 ${history.matured} 件。携入 ${history.carried} 次，失陷 ${history.lost} 件，耗尽 ${history.spent} 件。`,
      });
  }
  const keywords = [
    b.name,
    !isWeapon(b) && b.legacy_name,
    category(b),
    d.f && groups[d.f.group],
    ...d.words.map((x) => x.label + ' ' + x.text),
    ...(!ready ? ['待成熟', '供奉' + g.impactCharges, '需' + d.need + '点'] : []),
  ]
    .filter(Boolean)
    .join(' ');
  return {
    name: d.name,
    keywords,
    apparelSlot: slot,
    quality: d.rank.display_name,
    qualityRank: d.rank.quality_rank,
    usesRemaining: !slot && ready ? g.usesRemaining : undefined,
    maxDurability: slot ? undefined : weaponSpec(g)?.maxUses,
    equippedLabel: assigned === item.id ? (slot ? category(b) : '在手') : undefined,
    icon: outfitIcon(g.definitionId),
    flaw: d.costs.label,
    trait,
    description: [
      category(b),
      d.origin,
      trait,
      ready ? (slot ? '整趟有效' : '命中耗 1 耐久，挥空不耗') : '供奉成熟后可带入裂隙',
    ]
      .filter(Boolean)
      .join(' · '),
    stats,
    explanations: more,
    direct: !inField ? improvement(store, item) : undefined,
  };
}

export function comparison(store: InventoryStore, item: Piece, growth: number) {
  const g = gearOf(item)!,
    b = baseOf(g)!;
  const slot = isWeapon(b) ? 'weapon' : armorSlot(b);
  if (store.isEquipped(item.id) || !store.usesArsenal()) return '';
  const view = store.compareAfterOffering(item.id);
  if (!view) return '';
  const before = forecast(view, {}, growth),
    after = forecast(view, { slot, id: item.id }, growth);
  const rows = Object.entries(after.rows).filter(([k, x]) => before.rows[k]?.value !== x.value);
  const current = view.getEquipment()[`${slot}Id` as const];
  const equipped = current && gearOf(view.getItem(current)!);
  const label =
    (g.stage === 'defense' ? '供奉后试装' : '试装') + ' · 替换' + (equipped ? gearName(equipped) : '空位');
  return [
    label,
    '仅计已穿戴物，平地，未被追击',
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
    description: x.hint + '。系上才生效。挂饰不占负重，失陷后仍可使用。',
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
    const time = (x.time / 1000).toFixed(2) + ' 秒';
    const requirement = {
      rush: '靠近未翻找的常规物资堆',
      heal: '生命未满',
      purge: '身上有污染',
      shield: '当前没有代伤，有效 12 秒',
      free: '解除现有限制并在短时间内防止再次受限',
      trace: '显示已走的脚印 8 秒',
    }[x.kind];
    return {
      kind: x.kind,
      title: x.short,
      label: x.label,
      info: `${requirement}。${time}，${x.entry.mobile ? '可走动' : '须站定'}。成功后整件消耗，腾出 ${fitWeight(store.getWeight(item))} 重。`,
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
