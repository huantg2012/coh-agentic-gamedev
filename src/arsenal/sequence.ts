import type { AttackPlan } from '@/systems/arsenal/projection';
import { strikeTiming, type StrokePlan } from '@/systems/arsenal/melee';

// The gallery has no combat system or victim. Reuse field timing for
// a continuous three-stroke take ending in guard, or the chain's two arcs.
export function previewSequence(first: AttackPlan | undefined, connected: boolean) {
  if (!first) return [];
  if (!first.combo) return [first, first];
  const link = connected ? 'hit' : 'miss';
  const { rate } = first.combo;
  return ([0, 1, 2] as const).map(index => {
    const combo: StrokePlan = { index, rate, from: index ? link : 'rest', to: index === 2 ? 'rest' : link };
    const { contact, interval } = strikeTiming(first.base, combo);
    return { ...first, combo, contact, interval };
  });
}
