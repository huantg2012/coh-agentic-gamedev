import { FAMILY_RULESET } from '../../generated/assimilation-family-data';
import { buildControl } from './control';
import { BODY_UNITS, FAMILIES, TRACKS, type Family, type FamilySnapshot, type RuleSet, type Vector, type Targets, type Levels, type FrozenControl } from './types';

export function requireCondition(ok: unknown, message: string): asserts ok { if (!ok) throw Error(`family-v2: ${message}`); }
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export const isFamily = (x: unknown): x is Family => FAMILIES.includes(x as Family);
const integer = (x: unknown, max = Number.MAX_SAFE_INTEGER): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x <= max;
const number = (x: unknown, max: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max;
const id = (x: unknown): x is string => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_:.-]{0,191}$/.test(x);
const keys = (x: Record<string, unknown>, expected: readonly string[]) => Object.keys(x).length === expected.length && expected.every(k => Object.prototype.hasOwnProperty.call(x, k));
const families = (x: unknown): x is Family[] => Array.isArray(x) && x.every(isFamily) && new Set(x).size === x.length;
export const totalUnits = (v: Vector): number => FAMILIES.reduce((sum, f) => sum + v[f], 0);
export const emptyVector = (): Vector => Object.fromEntries(FAMILIES.map(f => [f, 0])) as Vector;
export const emptyLevels = (): Levels => Object.fromEntries(TRACKS.map(t => [t, 0])) as Levels;
export function assertVector(value: unknown): asserts value is Vector {
  requireCondition(record(value) && keys(value, FAMILIES) && FAMILIES.every(f => integer(value[f], BODY_UNITS))
    && totalUnits(value as Vector) <= BODY_UNITS, 'invalid body vector');
}
function assertLevels(value: unknown): asserts value is Levels {
  requireCondition(record(value) && keys(value, TRACKS) && TRACKS.every(t => integer(value[t], 3)), 'invalid learned levels');
}
function assertTargets(value: unknown): asserts value is Targets {
  requireCondition(record(value) && keys(value, ['uptake', 'anchor', 'bridge'])
    && (value.uptake === null || isFamily(value.uptake)) && (value.anchor === null || isFamily(value.anchor))
    && (value.bridge === null || families(value.bridge) && value.bridge.length === 2), 'invalid shared targets');
}
export function assertRuleSet(value: unknown): asserts value is RuleSet {
  requireCondition(record(value) && value.algorithm === 1 && typeof value.version === 'string' && /^[a-f0-9]{64}$/.test(value.version), 'unsupported ruleset');
  requireCondition(record(value.rules) && keys(value.rules, Object.keys(FAMILY_RULESET.rules)), 'invalid rule keys');
  const r = value.rules;
  requireCondition(Object.values(r).every(v => number(v, 100)) && r.maximum === 100 && r.control_slots === 1
    && integer(r.active_uptake_sites, 64) && integer(r.directed_departures_per_random, 100)
    && (r.directed_departures_per_random as number) > 0, 'invalid rule values');
  for (const key of ['saturated_replacement_efficiency', 'vision_loss', 'matched_vision_recovery', 'matched_perception_reduction',
    'matched_kindling_bonus', 'foreign_pollution_gain', 'foreign_speed_loss', 'foreign_attack_loss', 'pollution_speed_loss',
    'foreign_speed_floor', 'foreign_attack_floor', 'bridge_cap', 'foreign_relief_cap', 'uptake_redirect_cap',
    'equipment_resistance_cap', 'growth_resistance_cap']) requireCondition(number(r[key], 1), `invalid ratio ${key}`);
  requireCondition((r.matched_vision_recovery as number) <= (r.vision_loss as number), 'vision exceeds clean radius');
  requireCondition(Array.isArray(value.ranks) && value.ranks.length === 15 && Array.isArray(value.equipment) && value.equipment.length === 5, 'invalid content count');
  const effects = { healing: 'broad_healing_bonus', targeted: 'targeted_healing_efficiency', uptake: 'uptake_redirect', anchor: 'anchor_one_family', bridge: 'bridge_efficiency' };
  const ids = new Set<string>();
  for (const track of TRACKS) {
    let prev = '', previousValue = 0;
    for (let rank = 1; rank <= 3; rank++) {
      const matches = value.ranks.filter(row => record(row) && row.track === track && row.rank === rank);
      const row = matches[0];
      requireCondition(matches.length === 1 && record(row) && id(row.id) && !ids.has(row.id) && row.prevId === prev
        && row.effect === effects[track] && integer(row.cost) && number(row.value, ['healing', 'anchor'].includes(track) ? 100 : 1)
        && row.value >= previousValue && typeof row.name === 'string' && typeof row.requirement === 'string', 'invalid rank chain');
      ids.add(row.id); prev = row.id; previousValue = row.value;
    }
  }
  for (const item of value.equipment) {
    requireCondition(record(item) && id(item.id) && !ids.has(item.id) && typeof item.name === 'string'
      && ['foreign_penalty_relief', 'anchor_one_family', 'bridge_efficiency'].includes(item.effect as string)
      && number(item.value, item.effect === 'anchor_one_family' ? 100 : 1), 'invalid equipment');
    ids.add(item.id);
  }
  requireCondition(record(value.worldFamilies) && Object.keys(value.worldFamilies).length > 0
    && Object.keys(value.worldFamilies).length <= 1024 && Object.entries(value.worldFamilies).every(([key, f]) => id(key) && isFamily(f)), 'invalid frozen world mapping');
}
function assertControl(value: unknown, rules: RuleSet): asserts value is FrozenControl {
  requireCondition(record(value), 'missing frozen control');
  assertLevels(value.levels); assertTargets(value.targets);
  requireCondition(value.equipmentId === null || id(value.equipmentId), 'invalid equipment id');
  const expected = buildControl(value.levels, value.targets, value.equipmentId, rules);
  for (const key of ['redirect', 'protectionUnits', 'bridgeEfficiency', 'foreignRelief', 'broadHealingUnits', 'targetedEfficiency'] as const) {
    requireCondition(value[key] === expected[key], `inconsistent frozen ${key}`);
  }
}
export function assertSnapshot(value: unknown): asserts value is FamilySnapshot {
  requireCondition(record(value) && value.protocol === 'family-v2' && integer(value.revision), 'invalid protocol/revision');
  // Never accept a second independently writable total or an old-protocol source spectrum.
  requireCondition(!Object.prototype.hasOwnProperty.call(value, 'assimilation') && !Object.prototype.hasOwnProperty.call(value, 'total'), 'duplicate body authority');
  assertRuleSet(value.ruleset); assertVector(value.vector); assertLevels(value.levels); assertTargets(value.targets);
  requireCondition(families(value.naturalContacts) && families(value.returnedFamilies) && integer(value.successfulReturns)
    && value.returnedFamilies.length <= value.successfulReturns && integer(value.peakUnits, BODY_UNITS)
    && value.peakUnits >= totalUnits(value.vector), 'invalid history');
  requireCondition(value.targets.uptake === null || value.naturalContacts.includes(value.targets.uptake), 'unearned uptake target');
  const sums = emptyVector(), seen = new Set<string>();
  requireCondition(Array.isArray(value.sources) && value.sources.length <= Object.keys(value.ruleset.worldFamilies).length * FAMILIES.length, 'invalid sources');
  for (const source of value.sources) {
    requireCondition(record(source) && id(source.exposureWorldId) && Object.prototype.hasOwnProperty.call(value.ruleset.worldFamilies, source.exposureWorldId)
      && isFamily(source.expressionFamily) && integer(source.units, BODY_UNITS) && source.units > 0, 'invalid source row');
    const key = `${source.exposureWorldId}/${source.expressionFamily}`;
    requireCondition(!seen.has(key), 'duplicate source'); seen.add(key); sums[source.expressionFamily] += source.units;
  }
  const vector = value.vector;
  requireCondition(FAMILIES.every(f => sums[f] === vector[f]), 'source/body mismatch');
  requireCondition(record(value.route) && integer(value.route.directedCount, value.ruleset.rules.directed_departures_per_random)
    && integer(value.route.rng, 0xffffffff), 'invalid route state');
  const card = value.route.card;
  if (card !== null) requireCondition(record(card) && id(card.id) && isFamily(card.family) && families(card.pool)
    && card.pool.includes(card.family) && typeof card.mandatory === 'boolean'
    && card.mandatory === (value.route.directedCount === value.ruleset.rules.directed_departures_per_random), 'invalid route card');
  if (value.departure !== null) {
    const d = value.departure;
    requireCondition(record(d) && id(d.runId) && id(d.worldId) && Object.prototype.hasOwnProperty.call(value.ruleset.worldFamilies, d.worldId)
      && d.family === value.ruleset.worldFamilies[d.worldId] && Array.isArray(d.uptakeSites)
      && d.uptakeSites.length <= value.ruleset.rules.active_uptake_sites && d.uptakeSites.every(id)
      && new Set(d.uptakeSites).size === d.uptakeSites.length && integer(d.bonusCarry, 999999)
      && number(d.naturalRemainder, 1) && d.naturalRemainder < 1
      && number(d.replacementRemainder, 1) && d.replacementRemainder < 1, 'invalid departure');
    assertControl(d.control, value.ruleset);
    const control = d.control, levels = value.levels, targets = value.targets;
    requireCondition(TRACKS.every(t => control.levels[t] === levels[t])
      && control.targets.uptake === targets.uptake && control.targets.anchor === targets.anchor
      && JSON.stringify(control.targets.bridge) === JSON.stringify(targets.bridge), 'departure/control mismatch');
  }
  requireCondition(value.lastHealing === null || record(value.lastHealing) && id(value.lastHealing.id)
    && integer(value.lastHealing.revision, value.revision), 'invalid healing receipt');
}
export function validSnapshot(value: unknown): value is FamilySnapshot { try { assertSnapshot(value); return true; } catch { return false; } }
export function createFamilySnapshot(seed = 1, ruleset: RuleSet = FAMILY_RULESET): FamilySnapshot {
  const state: FamilySnapshot = { protocol: 'family-v2', revision: 0, ruleset: structuredClone(ruleset), vector: emptyVector(), sources: [],
    levels: emptyLevels(), naturalContacts: [], returnedFamilies: [], successfulReturns: 0, peakUnits: 0,
    targets: { uptake: null, anchor: null, bridge: null }, route: { directedCount: 0, rng: seed, card: null }, departure: null, lastHealing: null };
  assertSnapshot(state); return state;
}
