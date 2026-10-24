import type { FrozenControl, Levels, RuleSet, Targets, Track } from './types';
import { UNITS_PER_POINT } from './types';

/** Rank values are final cumulative effects, not the sum of previous ranks. */
export function buildControl(levels: Levels, targets: Targets, equipmentId: string | null, ruleset: RuleSet): FrozenControl {
  const rankValue = (track: Track) => levels[track] === 0 ? 0
    : ruleset.ranks.find(row => row.track === track && row.rank === levels[track])!.value;
  const item = ruleset.equipment.find(row => row.id === equipmentId);
  if (equipmentId !== null && !item) throw Error('Unknown control equipment');
  const equipment = (effect: string) => item?.effect === effect ? item.value : 0;
  const rules = ruleset.rules;
  return {
    targets: structuredClone(targets), levels: { ...levels }, equipmentId,
    redirect: Math.min(rules.uptake_redirect_cap, rankValue('uptake')),
    protectionUnits: Math.round(Math.min(rules.anchor_cap, rankValue('anchor') + equipment('anchor_one_family')) * UNITS_PER_POINT),
    bridgeEfficiency: Math.min(rules.bridge_cap, rankValue('bridge') + equipment('bridge_efficiency')),
    foreignRelief: Math.min(rules.foreign_relief_cap, equipment('foreign_penalty_relief')),
    broadHealingUnits: Math.round((rules.broad_healing + rankValue('healing')) * UNITS_PER_POINT),
    targetedEfficiency: rankValue('targeted'),
  };
}
