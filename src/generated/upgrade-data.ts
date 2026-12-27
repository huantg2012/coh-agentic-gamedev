// AUTO-GENERATED from data/upgrades.csv + data/growth-route.csv — DO NOT EDIT
import type { GrowthProgressionState, GrowthUpgradeId } from '@/types/game-types';

export type GrowthResponsibility = 'body' | 'base' | 'equipment';
export type GrowthUnlockRequirement = 'none' | Exclude<keyof GrowthProgressionState, 'version'>;

export interface UpgradeDef {
  readonly id: GrowthUpgradeId;
  readonly name: string;
  readonly axis: string;
  readonly responsibility: GrowthResponsibility;
  readonly maxLevel: number;
  readonly effectPerLevel: number;
  readonly effectUnit: string;
  readonly costs: readonly number[];
  readonly description: string;
}

export const UPGRADE_DATA: Record<GrowthUpgradeId, UpgradeDef> = {
  'growth_chaos_resist': {
    id: 'growth_chaos_resist',
    name: '渗透抗性',
    axis: '出击效率',
    responsibility: 'body',
    maxLevel: 5,
    effectPerLevel: 0.04,
    effectUnit: '污染自然增长速度减免',
    costs: [10, 17, 23, 33, 38],
    description: '多次进入裂隙后，你的身体开始适应其中的污染。',
  },
  'growth_kindling_affinity': {
    id: 'growth_kindling_affinity',
    name: '薪柴亲和',
    axis: '资源效率',
    responsibility: 'body',
    maxLevel: 3,
    effectPerLevel: 1,
    effectUnit: '每堆额外薪柴',
    costs: [6, 13, 24],
    description: '你学会了从每堆薪柴里挑出更多能用的部分。',
  },
  'growth_vitality': {
    id: 'growth_vitality',
    name: '生命强化',
    axis: '生存韧性',
    responsibility: 'body',
    maxLevel: 4,
    effectPerLevel: 15,
    effectUnit: '最大生命值增加',
    costs: [4, 12, 19, 30],
    description: '一次次抵御污染后，你的身体逐渐变得坚韧。',
  },
  'growth_sortie_slot': {
    id: 'growth_sortie_slot',
    name: '出击扩容',
    axis: '出击扩展',
    responsibility: 'equipment',
    maxLevel: 1,
    effectPerLevel: 1,
    effectUnit: '增加主动工具位',
    costs: [18],
    description: '可以多带一件主动工具。被动工具仍只能选一件，重量照常计入。',
  },
  'growth_defense_slot': {
    id: 'growth_defense_slot',
    name: '供奉扩容',
    axis: '防御扩展',
    responsibility: 'base',
    maxLevel: 3,
    effectPerLevel: 1,
    effectUnit: '增加供奉位',
    costs: [9, 16, 28],
    description: '每次冲击可多供奉一件物品。每件物品的供奉进度不会加快。',
  },
  'growth_forecast_clarity': {
    id: 'growth_forecast_clarity',
    name: '预兆洞察',
    axis: '信息优势',
    responsibility: 'base',
    maxLevel: 3,
    effectPerLevel: 1,
    effectUnit: '预告详情',
    costs: [11, 14, 26],
    description: '逐步看清下次冲击的强度、主要受击装置和供奉减伤前的伤害。',
  },
};
