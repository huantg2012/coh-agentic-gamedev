import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';
import {
  ASSIMILATION_MAX,
  FRIENDLY_POINTS,
  LETHAL_POINTS,
  meetsAssimilationThreshold,
  assimilationHostilityMultiplier,
  assimilationPerMinute,
  getAssimilationModulators,
  healingAfter,
  healingCyclesToClear,
  POLLUTION_SATURATION,
  type AssimilationSources,
  type PrimaryAssimilation,
} from '@/systems/assimilation-system';

export function bodyPercent(value: number): string {
  if (value > 0 && value < 0.05) return '<0.1%';
  if (value < 100 && value >= 99.95) return '>99.9%';
  // A rounded 90% must never promise friendship just below the threshold.
  for (const threshold of [FRIENDLY_POINTS, LETHAL_POINTS]) {
    if (!meetsAssimilationThreshold(value, threshold) && value >= threshold - 0.05) return '<' + threshold + '%';
  }
  return value.toFixed(1) + '%';
}

export function sourceName(id: string | null): string {
  return id ? R100_NATIVE_WORLDS.find(world => world.id === id)?.label ?? '来源不明' : '无主源';
}

export function primaryName(primary: string | null, sources: AssimilationSources): string {
  return primary ? sourceName(primary) + ' ' + bodyPercent(sources.worlds[primary] ?? 0) : '无主源';
}

export function relationName(effect: PrimaryAssimilation): string {
  if (effect.lethal) return '异源 · 致命';
  if (effect.friendly) return '同源 · 友好';
  return { matched: '同源适应', foreign: '异源排斥', neutral: '无主源' }[effect.relation];
}

/** A relative change against otherwise identical equipment and terrain. */
export function factorChange(factor: number): string {
  const delta = (factor - 1) * 100;
  if (Math.abs(delta) < 1e-8) return '不变';
  const absolute = Math.abs(delta);
  return (delta > 0 ? '+' : '−') + (absolute < 0.05 ? '<0.1%' : absolute.toFixed(1) + '%');
}

export function fieldEffectText(effect: PrimaryAssimilation): string {
  const move = '移速 ' + factorChange(effect.speedFactor);
  if (effect.relation === 'foreign') {
    return ['污染增长 ' + factorChange(effect.pollutionFactor), move,
      '敌人伤害 ×' + Number(effect.damageFactor.toFixed(3))].join('　');
  }
  if (effect.relation === 'matched') {
    return move + (effect.friendly ? '　敌人不会主动攻击' : '');
  }
  return '未受同源或异源影响';
}

export function adaptation(amount: number) {
  return {
    sight: getAssimilationModulators(POLLUTION_SATURATION, amount).radiusScale * 100,
    detection: assimilationHostilityMultiplier(amount) * 100,
  };
}

// Use absolute points everywhere. A tied winner stays first. Never combine
// historical balances that can be healed separately into one fictitious source.
export function sourceRows(sources: AssimilationSources, primary: string | null) {
  const ids = Object.keys(sources.worlds).sort();
  const retired = ids.filter(id => !R100_NATIVE_WORLDS.some(w => w.id === id));
  const rows = ids.map(id => ({
    id, name: retired.includes(id) ? '旧来源' + (retired.length > 1 ? ' ' + (retired.indexOf(id) + 1) : '') : sourceName(id),
    points: sources.worlds[id]!, active: id === primary,
  }));
  if (sources.unattributed > 1e-8 || (!rows.length && sources.unattributed > 0))
    rows.push({ id: 'unattributed', name: '来源不明', points: sources.unattributed, active: false });
  return rows.sort((a, b) => Number(b.active) - Number(a.active) || b.points - a.points);
}

export function bodyReading(amount: number, sources: AssimilationSources, primary: string | null = null) {
  const rows = sourceRows(sources, primary);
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
