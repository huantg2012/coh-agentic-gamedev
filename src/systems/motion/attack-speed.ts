import { CRYSTAL_ATTACK_SPEED, CRYSTAL_SWINGS } from '@/generated/crystal-swings';
import { ATTACK_SPEED_BY_UPGRADE, ATTACK_SPEED_BY_WEAPON } from '@/generated/survival-data';
import type { GrowthUpgradeId } from '@/types/game-types';
import { strokeRate, type CrystalStroke } from '../weapon-swing';

/** Factors multiply attacks per second. A 10% bonus is 1.1, not 0.1. */
export interface AttackSpeedModifiers {
  readonly equipmentMultiplier?: number;
  readonly growthMultiplier?: number;
}

const { baseIntervalMs, minMultiplier, maxMultiplier } = CRYSTAL_ATTACK_SPEED;

/** Read the equipped definition already accepted by combat. Each purchased
 * level contributes its listed bonus to the player's single growth factor. */
export function readAttackSpeedModifiers(
  weaponDefinitionId: string,
  getLevel: (id: GrowthUpgradeId) => number,
): AttackSpeedModifiers {
  let growthMultiplier = 1;
  for (const { id, bonus } of ATTACK_SPEED_BY_UPGRADE) growthMultiplier += getLevel(id) * bonus;
  return { equipmentMultiplier: ATTACK_SPEED_BY_WEAPON[weaponDefinitionId] ?? 1, growthMultiplier };
}

function factor(value = 1): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** Resolve once at commitment. Keep fractional milliseconds across chained swings. */
export function attackIntervalMs(modifiers?: AttackSpeedModifiers): number {
  const speed = factor(modifiers?.equipmentMultiplier) * factor(modifiers?.growthMultiplier);
  return baseIntervalMs / Math.min(maxMultiplier, Math.max(minMultiplier, speed));
}

export function validAttackInterval(ms: unknown): ms is number {
  return (
    typeof ms === 'number' && ms >= baseIntervalMs / maxMultiplier && ms <= baseIntervalMs / minMultiplier
  );
}

export function strokeBufferMs(stroke: Readonly<CrystalStroke>): number {
  return CRYSTAL_SWINGS[stroke.id].bufferMs / strokeRate(stroke.intervalMs);
}

/** Preserve the short impact pause at normal and slower speeds. Above the
 * authored rate compress it enough to fit even two hits before the next input. */
export function strokeHoldMs(stroke: Readonly<CrystalStroke>): number {
  return CRYSTAL_SWINGS[stroke.id].holdMs / Math.max(1, strokeRate(stroke.intervalMs));
}
