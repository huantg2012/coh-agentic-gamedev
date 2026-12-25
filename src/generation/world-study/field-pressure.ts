import { FIELD_ENCOUNTERS, FIELD_PRESSURE, RIFT_TITANS } from '@/generated/rift-field-pressure';
import type { PollutionGrade } from './pollution-grade';
import type { FirstPersonWorld } from './first-person';

// The recipe, rather than today's CSV, owns the numeric balance of an in-flight trip.
type Widen<T> = { readonly [K in keyof T]: T[K] extends number ? number : T[K] };
type CurrentPatrol = Widen<(typeof FIELD_PRESSURE)[number]>;
type Response = 'chaseSight' | 'searchMs' | 'callLimit' | 'guardRange';
export type PatrolRules = Omit<CurrentPatrol, Response> & Partial<Pick<CurrentPatrol, Response>>;
export type EncounterRules = Widen<(typeof FIELD_ENCOUNTERS)[number]>;
export type TitanRules = Omit<Widen<(typeof RIFT_TITANS)[number]>, 'name' | 'warning'> & {
  readonly name: string;
  readonly warning: string;
};
export type Hunt = { readonly titan?: TitanRules } & (
  | { readonly version: 1; readonly patrol: PatrolRules; readonly encounters?: undefined }
  | { readonly version: 2; readonly patrol: CurrentPatrol; readonly encounters: EncounterRules }
);
export function createHunt(world: FirstPersonWorld, grade: PollutionGrade): Hunt {
  const patrol = FIELD_PRESSURE.find((row) => row.grade === grade)!;
  const encounters = FIELD_ENCOUNTERS.find((row) => row.grade === grade)!;
  const titan = RIFT_TITANS.find((row) => row.world === world)!;
  return { version: 2, patrol, encounters, ...(grade === 'severe' ? { titan } : {}) };
}
const kinds = { 'crystal-fibre': 'stag', 'cinder-ridge': 'kiln', 'ruptured-film': 'whale' };
const between = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max;

export function validHunt(h: Hunt, world: FirstPersonWorld, grade: PollutionGrade, count: number) {
  const p = h?.patrol,
    t = h?.titan;
  if (
    !p ||
    (h.version !== 1 && h.version !== 2) ||
    grade !== p.grade ||
    p.patrols !== count ||
    !between(count, 3, 32) ||
    !between(p.area, 500000, 3200000) ||
    !between(p.overlap, 32, p.armWidth - 8) ||
    ![p.coreWidth, p.coreHeight, p.armWidth, p.armHeight, p.offset].every(
      (n) => between(n, 32, 3072) && n % 8 === 0,
    ) ||
    !between(p.health, 1, 75) ||
    !between(p.damage, 1, 50) ||
    !between(p.sight, 80, 200) ||
    !between(p.hearing, 80, 240) ||
    !between(p.interceptMs, 0, 500) ||
    !between(p.flankPx, 0, 64) ||
    !between(p.callPx, 0, 360) ||
    !between(p.windupPercent, 100, 130) ||
    !between(p.cooldownPercent, 75, 120) ||
    !between(p.pauseMs, 100, 1600) ||
    !between(p.chaseSpeed, 30, 79) ||
    !between(p.patrolSpeed, 15, 50) ||
    !between(p.sourcePercent, 5, 24) ||
    !between(p.roadStep, 144, 420) ||
    !between(p.openingDistance, 110, 190) ||
    !between(p.spacing, 80, 240)
  )
    return false;
  if (h.version === 1) {
    if (
      h.encounters !== undefined ||
      p.chaseSight !== undefined ||
      p.searchMs !== undefined ||
      p.callLimit !== undefined ||
      p.guardRange !== undefined
    )
      return false;
  } else {
    const e = h.encounters;
    if (
      !e ||
      e.grade !== grade ||
      !between(h.patrol.chaseSight, p.sight, 240) ||
      !between(h.patrol.searchMs, 1000, 5000) ||
      !between(h.patrol.guardRange, 64, 180) ||
      h.patrol.callLimit !== (p.callPx ? 1 : 0) ||
      !between(e.pairs, 1, 15) ||
      !between(e.trios, 0, 10) ||
      2 + 2 * e.pairs + 3 * e.trios > count ||
      !between(e.roadGroups, grade === 'low' ? 2 : 4, count - e.pairs - 2 * e.trios - 1) ||
      !between(e.cachePercent, 30, 65) ||
      !between(e.entryGap, Math.max(217, p.callPx + 1), 320) ||
      !between(e.cacheDepth, 400, 1200) ||
      (grade === 'low' ? e.relicGap !== 0 : !between(e.relicGap, 360, 900)) ||
      (grade === 'low' ? e.returnPercent !== 0 : !between(e.returnPercent, e.cachePercent + 18, 82)) ||
      ![32, 48].includes(e.laneOffset) ||
      !between(e.exitGap, 70, 160) ||
      !between(e.chasePercent, 100, 200)
    )
      return false;
  }
  if (p.interceptMs) {
    if (
      !between(p.pounceWindupMs, 300, 1200) ||
      !between(p.pounceMs, 300, 750) ||
      !between(p.pounceSpeed, 81, 160) ||
      !between(p.restMs, 300, 1000) ||
      !between(p.cycleMs, p.pounceWindupMs + p.pounceMs + p.restMs + 500, 6000)
    )
      return false;
  } else if ([p.pounceWindupMs, p.pounceMs, p.pounceSpeed, p.restMs, p.cycleMs].some((n) => n !== 0))
    return false;
  if (grade !== 'severe') return t === undefined;
  return (
    !!t &&
    t.world === world &&
    t.kind === kinds[world] &&
    typeof t.name === 'string' &&
    t.name.length > 0 &&
    t.name.length <= 12 &&
    typeof t.warning === 'string' &&
    t.warning.length > 0 &&
    t.warning.length <= 32 &&
    between(t.firstMs, 10000, 60000) &&
    between(t.intervalMs, 12000, 90000) &&
    between(t.windupMs, 2400, 6000) &&
    between(t.damage, 1, 75) &&
    between(t.radius, 20, 125) &&
    (t.kind === 'whale' ? between(t.inner, 20, t.radius - 12) : t.inner === 0) &&
    (t.kind === 'kiln' ? between(t.spacingMs, 400, 1500) : t.spacingMs === 0)
  );
}
