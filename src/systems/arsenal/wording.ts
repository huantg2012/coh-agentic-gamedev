import { metresText } from '@/config/rift-distance';
import type { BreachKind } from '@/types/inventory-types';

export const distance = metresText;
export const seconds = (ms: number) => Math.round(ms) / 1000 + ' 秒';
export const soundRange = (radius: number) => radius > 0 ? distance(radius) : '无声';

/** Hints concern possible listeners, never a count of unseen enemies. */
export function noiseRisk(radius: number) {
  if (radius <= 0) return '不会发出声响';
  if (radius <= 64) return '声音很轻，近处的敌人仍能听见';
  if (radius <= 96) return '可能惊动附近的敌人';
  return '声音传得远，可能招来敌人';
}

export function breachEffect(kind: BreachKind, amount: number) {
  switch (kind) {
    case 'heal': return '恢复 ' + amount + ' 点生命';
    case 'purge': return '清除 ' + amount + ' 点污染';
    case 'shield': return '抵挡最多 ' + amount + ' 点伤害';
    case 'free': return '免受地面减速 ' + amount + ' 秒';
    case 'trace': return '回看过去 ' + amount + ' 秒的足迹';
    case 'rush': return '基础翻找时间缩短 ' + seconds(amount);
  }
}
