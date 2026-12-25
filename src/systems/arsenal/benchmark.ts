/** A cut through the combat rules with one stationary, initially healthy enemy.
 * For survivors of a given swing the next wound, slow, fire and pollution state
 * is identical. Merge branches by remaining HP instead of averaging the damage. */
import { FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { FieldEffects } from './events';
import type { AttackPlan } from './projection';

export function singleTarget(plan: AttackPlan, ward: number, startPollution = 0, fire = 0) {
  const field = new FieldEffects();
  field.state.fire = fire;
  let pollution = startPollution;
  const rows = FIELD_PRESSURE.map(({ health }) => ({
    health,
    alive: new Map([[Number(health), 1]]),
    outcomes: [] as { hits: number; probability: number; ms: number; cost: number }[],
  }));
  const choices = plan.high - plan.low + 1;
  const dummy = [{ id: 'target', hp: Infinity, slow: 0, immobile: false }];
  // Contact intervals, including hit reactions, are fixed for this comparison.
  for (let hits = 1; rows.some((row) => row.alive.size); hits++) {
    if (hits > Math.max(...rows.map((r) => r.health))) throw Error('无法推进定点伤害估算');
    field.tick(hits === 1 ? plan.contact : plan.interval, { x: 0, y: 0 });
    const result = field.hit(plan, plan.low, dummy, pollution, ward, plan.hit);
    pollution += result.paid;
    const change = result.blows[0]!.damage - plan.low;
    for (const row of rows) {
      if (!row.alive.size) continue;
      const next = new Map<number, number>();
      let probability = 0;
      for (const [hp, mass] of row.alive) {
        const chance = mass / choices;
        for (let roll = plan.low; roll <= plan.high; roll++) {
          const remaining = hp - Math.max(1, roll + change);
          if (remaining <= 0) probability += chance;
          else next.set(remaining, (next.get(remaining) ?? 0) + chance);
        }
      }
      if (probability)
        row.outcomes.push({ hits, probability, ms: field.state.clock, cost: pollution - startPollution });
      row.alive = next;
    }
  }
  return rows.map(({ health, outcomes }) => {
    const mean = (key: 'ms' | 'cost' | 'hits') => outcomes.reduce((n, o) => n + o.probability * o[key], 0);
    const best = outcomes[0]!.hits,
      worst = outcomes[outcomes.length - 1]!.hits;
    return {
      health,
      best,
      worst,
      range: best === worst ? String(best) : best + '–' + worst,
      expectedHits: mean('hits'),
      expectedMs: mean('ms'),
      expectedCost: mean('cost'),
      outcomes,
    };
  });
}
