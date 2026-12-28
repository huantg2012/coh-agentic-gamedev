import { GAME_CONSTANTS } from '@/config/constants';
import { FIELD_CURVES, FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import { clamp } from '@/utils/math';
import { assimilationHostilityMultiplier, getAssimilationModulators, getPrimaryModulators,
  type PrimaryAssimilation } from './assimilation-system';
import type { PendingSideEffect } from './defense-engine';
import { LIGHT_EATER_CLEAR_RADIUS } from './vision-light-eater';

export function reduceSight(scale: number, fraction: number) {
  return clamp(scale * (1 - fraction), GAME_CONSTANTS.VISIBILITY.MIN_RADIUS_SCALE, 1);
}

/** Read the same carried effects for a preview and for the start of a trip.
 * Only the scene consumes them. A resumed trip uses its frozen multiplier. */
export function departureExposure(start: number, effects: readonly PendingSideEffect[]) {
  let extra = 0, visionScale = 1;
  for (const e of effects) {
    if (e.type === 'initial_chaos') extra += e.value;
    if (e.type === 'vision_reduction') visionScale = reduceSight(visionScale, e.value);
  }
  return { pollution: clamp(start + extra, 0, GAME_CONSTANTS.CHAOS.HARD_CAP), visionScale };
}

/** Unobstructed forward range in the world for a new trip. Gear includes
 * the equipped passive tool. Use live VisibilitySystem once inside a rift. */
export function forecastSight(grade: PollutionGrade, pollution: number, assimilation: number,
  gearPercent = 0, visionScale = 1) {
  const radius = LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(pollution, assimilation).radiusScale;
  return radius * (FIELD_CURVES[grade].fieldSightPercent / 100) * (1 + gearPercent / 100) * visionScale;
}

export function forecastPrimarySight(grade: PollutionGrade, pollution: number, effect: PrimaryAssimilation,
  gearPercent = 0, visionScale = 1) {
  const radius = LIGHT_EATER_CLEAR_RADIUS * getPrimaryModulators(pollution, effect).radiusScale;
  return radius * (FIELD_CURVES[grade].fieldSightPercent / 100) * (1 + gearPercent / 100) * visionScale;
}

export function forecastPrimaryPatrolSight(grade: PollutionGrade, effect: PrimaryAssimilation) {
  const { sight } = FIELD_PRESSURE.find(row => row.grade === grade)!;
  return sight * patrolRecognitionScale(FIELD_CURVES[grade].fieldSightPercent / 100, effect.perceptionFactor);
}

/** Clearer air benefits the player without extending the patrol's own sight.
 * The AI still resolves individual cones, hearing, pursuit and control effects. */
export function patrolRecognitionScale(fieldSightScale: number, adaptation: number) {
  return Math.min(1, fieldSightScale) * adaptation;
}

export interface PatrolSight {
  readonly sight: number;
  readonly fieldSightScale: number;
}

/** Frontal vision of a standard, unprovoked guard on its route. */
export function patrolSightExample(patrol: PatrolSight, assimilation: number | null) {
  const adaptation = assimilation === null ? 1 : assimilationHostilityMultiplier(assimilation);
  return patrol.sight * patrolRecognitionScale(patrol.fieldSightScale, adaptation);
}

/** Use today's rules only at home. The field bag reads its departing recipe. */
export function forecastPatrolSight(grade: PollutionGrade, assimilation: number) {
  const { sight } = FIELD_PRESSURE.find(row => row.grade === grade)!;
  return patrolSightExample({ sight, fieldSightScale: FIELD_CURVES[grade].fieldSightPercent / 100 }, assimilation);
}
