/** Shared, pure physiology projections. Rules: system-assimilation-healing.md. */
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import { ASSIMILATION_RULES as RULES } from '@/generated/assimilation-data';
import { R100_WORLD_SELECTION_POLICY } from '@/generated/r100-world-selection';

export const ASSIMILATION_MAX = RULES.maximum;
export const POLLUTION_SATURATION = RULES.pollution_saturation;
export const HEALING_PER_CYCLE = RULES.healing_per_cycle;
export const HEALING_PURIFIER_MIN_HP = RULES.healing_purifier_min_hp;

export const FIRST_CONTACT_POINTS = RULES.first_contact_points;
export const DEEPEN_POINTS = RULES.deepen_points;
export const DIRECTED_HEAL_POINTS = RULES.directed_heal_points;
export const DIRECTED_DEEP_HEAL_POINTS = RULES.directed_deep_heal_points;
export const PRIMARY_SIGHT_BONUS_MAX = RULES.primary_sight_bonus;
export const FRIENDLY_POINTS = RULES.primary_friendly_threshold;
export const LETHAL_POINTS = RULES.foreign_lethal_threshold;

/** Absolute body points. Unknown historical exposure still occupies capacity. */
export interface AssimilationSources {
  readonly version: 1;
  readonly worlds: Readonly<Record<string, number>>;
  readonly unattributed: number;
}

const SOURCE_SUM_EPSILON = 1e-8;

export function meetsAssimilationThreshold(points: number, threshold: number): boolean {
  return points + SOURCE_SUM_EPSILON >= threshold;
}

/** Stable order independent of acquisition/save order. Only a real source can
 * win a tie. The persisted decision is made on mutation, never by a preview. */
export function primaryCandidates(sources: AssimilationSources): string[] {
  const { departureWorlds } = R100_WORLD_SELECTION_POLICY;
  const points = (id: string) => sources.worlds[id] ?? 0;
  const highest = Math.max(0, ...departureWorlds.map(points));
  return departureWorlds.filter(id => points(id) > 0 && highest - points(id) <= SOURCE_SUM_EPSILON);
}

export interface PrimaryAssimilation {
  readonly primary: string | null;
  readonly worldId: string;
  readonly points: number;
  readonly relation: 'neutral' | 'matched' | 'foreign';
  readonly sightBonus: number;
  readonly perceptionFactor: number;
  readonly speedFactor: number;
  readonly damageFactor: number;
  readonly pollutionFactor: number;
  readonly friendly: boolean;
  readonly lethal: boolean;
}

/** The save owner resolves ties. A secondary source can never supply either
 * benefit or cost, even while visiting that source's own world. */
export function resolvePrimaryAssimilation(sources: AssimilationSources, primary: string | null,
  worldId: string): PrimaryAssimilation {
  const points = primary && R100_WORLD_SELECTION_POLICY.departureWorlds.some(id => id === primary)
    ? bounded(sources.worlds[primary] ?? 0) : 0;
  const relation = !points ? 'neutral' : primary === worldId ? 'matched' : 'foreign';
  const h = relation === 'matched' ? points / ASSIMILATION_MAX : 0;
  const e = relation === 'foreign' ? points / ASSIMILATION_MAX : 0;
  const friendly = relation === 'matched' && meetsAssimilationThreshold(points, FRIENDLY_POINTS);
  return {
    primary: points ? primary : null, worldId, points, relation,
    sightBonus: PRIMARY_SIGHT_BONUS_MAX * h,
    perceptionFactor: friendly ? 0 : 1 - RULES.hostility_reduction * h + RULES.foreign_perception_gain * e,
    speedFactor: 1 + RULES.primary_speed_bonus * h - RULES.foreign_speed_loss * e ** 2,
    damageFactor: 1 + RULES.foreign_damage_gain * e ** 3,
    pollutionFactor: 1 + RULES.foreign_pollution_gain * e,
    friendly, lethal: relation === 'foreign' && meetsAssimilationThreshold(points, LETHAL_POINTS),
  };
}

export function getPrimaryModulators(pollution: number, effect: PrimaryAssimilation) {
  const base = getAssimilationModulators(pollution, effect.relation === 'matched' ? effect.points : 0);
  return { ...base, radiusScale: base.radiusScale + effect.sightBonus, speedMult: base.speedMult * effect.speedFactor };
}
export function validAssimilationWorldId(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,95}$/.test(value);
}

export function validAssimilationSources(value: unknown, assimilation: number): value is AssimilationSources {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const source = value as Partial<AssimilationSources>;
  if (source.version !== 1 || typeof source.unattributed !== 'number' || !Number.isFinite(source.unattributed)
    || source.unattributed < 0 || typeof source.worlds !== 'object' || source.worlds === null
    || Array.isArray(source.worlds)) return false;
  const entries = Object.entries(source.worlds);
  if (entries.length > 128) return false;
  let sum = source.unattributed;
  for (const [worldId, points] of entries) {
    if (!validAssimilationWorldId(worldId) || typeof points !== 'number' || !Number.isFinite(points) || points <= 0) return false;
    sum += points;
  }
  return Number.isFinite(assimilation) && assimilation >= 0 && assimilation <= ASSIMILATION_MAX
    && sum <= assimilation + SOURCE_SUM_EPSILON;
}

/** Canonicalize only rounding/gaps; an overdrawn or malformed supplied spectrum rejects. */
export function normalizeAssimilationSources(assimilation: number, sources?: AssimilationSources): AssimilationSources {
  const amount = bounded(assimilation);
  if (sources !== undefined && !validAssimilationSources(sources, amount)) throw new Error('Invalid assimilation sources');
  if (!sources || amount === 0) return { version: 1, worlds: {}, unattributed: amount };
  const worlds: Record<string, number> = { ...sources.worlds };
  let attributed = Object.values(worlds).reduce((sum, points) => sum + points, 0);
  // Only floating-point excess can reach here; preserve its ratios at the bound.
  if (attributed > amount) {
    const factor = amount / attributed;
    for (const id of Object.keys(worlds)) worlds[id] = worlds[id]! * factor;
    attributed = amount;
  }
  return { version: 1, worlds, unattributed: Math.max(0, amount - attributed) };
}

function bounded(value: number, maximum: number = RULES.maximum): number {
  if (!Number.isFinite(value)) throw new Error('Non-finite physiology value');
  return Math.max(0, Math.min(maximum, value));
}

function afterResistance(points: number, resistance: number, growthResistance: number): number {
  return points * (1 - bounded(resistance, RULES.equipment_resistance_cap)) * (1 - bounded(growthResistance, RULES.growth_resistance_cap));
}

/** The entry forecast and the second successful search use the same caps. */
export function firstContactGain(amount: number, resistance: number, growthResistance: number): number {
  return Math.min(ASSIMILATION_MAX - bounded(amount), afterResistance(FIRST_CONTACT_POINTS, resistance, growthResistance));
}

/** Points per minute after saturation. Equipment and growth each apply once. */
export function assimilationPerMinute(grade: PollutionGrade | undefined, resistance = 0, growthResistance = 0): number {
  const base = grade === 'severe' ? RULES.rate_severe : grade === 'medium' ? RULES.rate_medium : RULES.rate_low;
  return afterResistance(base, resistance, growthResistance);
}

/** Pollution and assimilation stay visually distinct: adaptation restores range,
 * not the world's corruption, an intact body or visibility through VOID.
 */
export function getAssimilationModulators(pollution: number, assimilation: number): {
  radiusScale: number; edgeCorruption: number; screenFlicker: number; speedMult: number;
} {
  const p = bounded(pollution) / 100;
  const a = bounded(assimilation) / 100;
  return {
    radiusScale: 1 - RULES.vision_loss * p + RULES.vision_recovery * a * p,
    edgeCorruption: RULES.corruption_base + RULES.corruption_gain * p,
    screenFlicker: RULES.flicker_max * p * p,
    speedMult: 1 - RULES.speed_loss * p,
  };
}

/** Apply once to unprovoked recognition; it is not damage immunity. */
export function assimilationHostilityMultiplier(assimilation: number): number {
  return 1 - RULES.hostility_reduction * bounded(assimilation) / RULES.maximum;
}

export function healingAfter(assimilation: number): number {
  return Math.max(0, bounded(assimilation) - HEALING_PER_CYCLE);
}

export function healingCyclesToClear(assimilation: number): number {
  return Math.ceil(bounded(assimilation) / HEALING_PER_CYCLE);
}
