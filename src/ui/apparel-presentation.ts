import type { ApparelDefinition } from '@/generated/outfit-data';

export { slotNames as slotName } from '@/systems/arsenal/catalog';

export function apparelStats(def: ApparelDefinition, compare?: ApparelDefinition) {
  const rows = [
    ['guard', '承伤减免'], ['resistance', '污染抗性'], ['sight', '视距加成'], ['capacity', '携行上限'],
  ] as const;
  return rows.flatMap(([key, label]) => {
    const format = (n: number) => key === 'capacity' ? '+' + n / 10 : n + '%';
    if (!def[key] && !compare?.[key]) return [];
    return [{ label, value: format(def[key]), comparison: compare && format(compare[key]) }];
  });
}
