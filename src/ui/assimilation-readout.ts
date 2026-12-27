import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import {
  ASSIMILATION_MAX,
  assimilationHostilityMultiplier,
  assimilationPerMinute,
  getAssimilationModulators,
  healingAfter,
  healingCyclesToClear,
  POLLUTION_SATURATION,
  type AssimilationSources,
} from '@/systems/assimilation-system';

export function bodyPercent(value: number): string {
  if (value > 0 && value < 0.05) return '<0.1%';
  if (value < 100 && value >= 99.95) return '>99.9%';
  return value.toFixed(1) + '%';
}

export function adaptation(amount: number) {
  return {
    sight: getAssimilationModulators(POLLUTION_SATURATION, amount).radiusScale * 100,
    detection: assimilationHostilityMultiplier(amount) * 100,
  };
}

/** Read the same source contributions that are persisted and reduced by healing.
 * A historic world missing from this build must not be attributed to the last trip. */
export function bodyReading(amount: number, sources: AssimilationSources) {
  const rows: { name: string; points: number }[] = [];
  let unknown = sources.unattributed;
  for (const [id, points] of Object.entries(sources.worlds)) {
    const world = R100_NATIVE_WORLDS.find(w => w.id === id);
    if (world) rows.push({ name: world.label, points });
    else unknown += points;
  }
  if (unknown > 1e-8) rows.push({ name: '来源不明', points: unknown });
  rows.sort((a, b) => b.points - a.points);
  const after = healingAfter(amount);
  return {
    amount, after, cycles: healingCyclesToClear(amount),
    now: adaptation(amount), healed: adaptation(after),
    sources: rows.map(r => ({ ...r, share: amount ? r.points / amount : 0 })),
  };
}

/** A forecast at constant load, without temporary tool effects. */
export function exposurePreview(amount: number, grade: PollutionGrade, resistance: number, growth: number, minutes: number) {
  const rate = assimilationPerMinute(grade, resistance / 100, growth);
  const projected = Math.min(ASSIMILATION_MAX, amount + rate * minutes);
  return { rate, projected, ...adaptation(projected) };
}
