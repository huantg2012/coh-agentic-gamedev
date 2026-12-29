import { power, qualities } from '@/generated/arsenal-data';
import { baseOf, isWeapon, type GearItem } from '@/systems/arsenal/catalog';
import { gearQuality } from '@/systems/arsenal/describe';
import type { GearHistory } from '@/systems/arsenal/history';
import { publicItemName } from '@/systems/arsenal/manifest';

export function revealName(item: GearItem) {
  const grade = gearQuality(item.kind === 'weapon' ? item.weapon : item.apparel);
  return grade.display_name + '　' + publicItemName(item);
}

/** Compare like with like, without attributing affix or loadout bonuses to
 * the grade. Only the first acquisition above the player's own best teaches. */
export function firstUpgrade(item: GearItem, history?: GearHistory): string | undefined {
  if (item.kind !== 'weapon') return;
  const base = baseOf(item.weapon);
  if (!base || !isWeapon(base)) return;
  const grade = gearQuality(item.weapon);
  const rank = grade.quality_rank;
  const records = history?.byBase[base.id]?.byGrade;
  if (rank === 1 || records?.[rank]?.taken !== 1) return;
  let previous: number | undefined;
  for (const q of qualities) {
    const row = records[q.quality_rank];
    if (row?.carried || (row?.taken && q.quality_rank !== rank)) {
      if (q.quality_rank >= rank) return;
      previous = q.quality_rank;
    }
  }
  if (previous === undefined) return;
  const lower = qualities[previous - 1]!;
  const damage = power[base.power - 1]!;
  return '相比' + lower.display_name + '，基础伤害 ' + damage[previous - 1]!.join('–') +
    ' → ' + damage[rank - 1]!.join('–') + '，基础耐久 ' + lower.max_uses + ' → ' + grade.max_uses;
}
