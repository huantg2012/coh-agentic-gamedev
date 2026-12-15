// Generated from data/survival-attributes.csv, weapons.csv and upgrades.csv. Do not edit.
import type { GrowthUpgradeId } from '@/types/game-types';
export const SURVIVAL_RULES = {
  "resistance_cap_percent": 60,
  "burden_slow_start_ratio": 0.5,
  "burden_max_slow_ratio": 0.16
} as const;
export const ATTACK_SPEED_BY_WEAPON: Readonly<Record<string, number>> = {
  "crowbar_plain": 1,
  "crowbar_good_standard": 1,
  "crowbar_good_light": 1.08,
  "crowbar_good_resistant": 1,
  "crowbar_fine_standard": 1,
  "crowbar_fine_light": 1.12,
  "crowbar_fine_resistant": 1,
  "crowbar_excellent_standard": 1,
  "crowbar_excellent_light": 1.16,
  "crowbar_excellent_resistant": 1
};
export const ATTACK_SPEED_BY_UPGRADE: readonly { readonly id: GrowthUpgradeId; readonly bonus: number }[] = [];
