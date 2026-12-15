import type { ApparelDefinition, ApparelSlot } from '@/generated/outfit-data';

export const slotName: Record<ApparelSlot, string> = { mask: '面罩', coat: '防护服' };
export const rankName = ['', '普通', '优良', '精良', '卓越'];

export function apparelStats(def: ApparelDefinition, compare?: ApparelDefinition) {
  const rows = [
    ['guard', '承伤减免'], ['resistance', '污染抗性'], ['sight', '视距'], ['capacity', '携行上限'],
  ] as const;
  return rows.flatMap(([key, label]) => {
    const format = (n: number) => key === 'capacity' ? '+' + n / 10 : n + '%';
    if (!def[key] && !compare?.[key]) return [];
    return [{ label, value: format(def[key]), comparison: compare && format(compare[key]) }];
  });
}
