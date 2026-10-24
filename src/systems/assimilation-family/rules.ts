import { buildControl } from './control';
import { assertSnapshot, assertVector, emptyVector, isFamily, requireCondition, totalUnits } from './contract';
import { BODY_UNITS, FAMILIES, UNITS_PER_POINT, type AssimilationContext, type Family, type FamilySnapshot,
  type FrozenControl, type RuleSet, type Source, type Targets, type Vector } from './types';

/** Hamilton allocation conserves integer mass. Equal remainders use caller's canonical order. */
function allocate(units: number, weights: readonly number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) { requireCondition(units === 0, 'cannot allocate to zero mass'); return weights.map(() => 0); }
  const exact = weights.map(w => units * w / total), result = exact.map(Math.floor);
  const order = exact.map((v, i) => ({ i, remainder: v - result[i]! })).sort((a, b) => b.remainder - a.remainder || a.i - b.i);
  let remaining = units - result.reduce((a, b) => a + b, 0);
  for (const { i } of order) { if (remaining-- <= 0) break; result[i]!++; }
  return result;
}
function apportion(units: number, weights: Vector): Vector {
  const parts = allocate(units, FAMILIES.map(f => weights[f]));
  return Object.fromEntries(FAMILIES.map((f, i) => [f, parts[i]!])) as Vector;
}
function finish(state: FamilySnapshot, patch: Partial<FamilySnapshot>): FamilySnapshot {
  const next = { ...state, ...patch, revision: state.revision + 1 };
  assertSnapshot(next); return next;
}
export function freezeControl(state: FamilySnapshot, targets: Targets = state.targets, equipmentId: string | null = null): FrozenControl {
  requireCondition(state.departure === null, 'cannot reconfigure controls during a Rift');
  assertSnapshot({ ...state, targets, departure: null });
  const control = buildControl(state.levels, targets, equipmentId, state.ruleset);
  requireCondition(targets.uptake === null || control.redirect > 0, 'uptake not learned');
  requireCondition(targets.anchor === null || control.protectionUnits > 0 && state.vector[targets.anchor] > 0, 'anchor unavailable');
  requireCondition(targets.bridge === null || control.bridgeEfficiency > 0 && targets.bridge.every(f =>
    state.vector[f] >= state.ruleset.rules.bridge_min_component * UNITS_PER_POINT), 'bridge configuration unavailable');
  return control;
}

/** One output feeds preview and gameplay; H and E remain separate, never H-E. */
export function resolveAssimilationContext(vector: Vector, worldFamily: Family, control: FrozenControl, ruleset: RuleSet, pollution: number): AssimilationContext {
  assertVector(vector); requireCondition(isFamily(worldFamily) && Number.isFinite(pollution) && pollution >= 0 && pollution <= 100, 'invalid context');
  const r = ruleset.rules, p = pollution / 100, total = totalUnits(vector) / BODY_UNITS;
  const local = vector[worldFamily] / BODY_UNITS;
  const pair = control.targets.bridge;
  const other = pair?.includes(worldFamily) ? pair.find(f => f !== worldFamily) : undefined;
  const bridge = other ? control.bridgeEfficiency * Math.min(vector[worldFamily], vector[other]) / BODY_UNITS : 0;
  const matched = Math.min(total, local + bridge), foreignRaw = Math.max(0, total - matched);
  const foreign = foreignRaw * (1 - control.foreignRelief);
  const pollutionSpeedScale = 1 - r.pollution_speed_loss * p;
  const foreignSpeedScale = Math.max(r.foreign_speed_floor, 1 - r.foreign_speed_loss * foreign);
  return { total: total * 100, matched, foreignRaw, foreign,
    radiusScale: 1 - r.vision_loss * p + r.matched_vision_recovery * matched * p,
    perceptionScale: 1 - r.matched_perception_reduction * matched, kindlingBonus: r.matched_kindling_bonus * matched,
    pollutionScale: 1 + r.foreign_pollution_gain * foreign, pollutionSpeedScale, foreignSpeedScale,
    speedScale: pollutionSpeedScale * foreignSpeedScale, meleeScale: Math.max(r.foreign_attack_floor, 1 - r.foreign_attack_loss * foreign),
    reasons: { local, bridge, relief: control.foreignRelief } };
}
export function naturalRate(ruleset: RuleSet, grade: 'low' | 'medium' | 'severe', resistance = 0, growthResistance = 0): number {
  requireCondition(['low', 'medium', 'severe'].includes(grade) && [resistance, growthResistance].every(Number.isFinite), 'invalid exposure');
  const r = ruleset.rules;
  return r[`rate_${grade}`] * (1 - Math.max(0, Math.min(r.equipment_resistance_cap, resistance)))
    * (1 - Math.max(0, Math.min(r.growth_resistance_cap, growthResistance)));
}
function canonicalSources(sources: readonly Source[]): Source[] {
  return [...sources].filter(s => s.units > 0).sort((a, b) => FAMILIES.indexOf(a.expressionFamily) - FAMILIES.indexOf(b.expressionFamily)
    || (a.exposureWorldId < b.exposureWorldId ? -1 : a.exposureWorldId > b.exposureWorldId ? 1 : 0));
}
function resizeSources(sources: readonly Source[], vector: Vector): Source[] {
  const rows = canonicalSources(sources), out: Source[] = [];
  for (const family of FAMILIES) {
    const group = rows.filter(s => s.expressionFamily === family);
    const amounts = allocate(vector[family], group.map(s => s.units));
    group.forEach((s, i) => { if (amounts[i]! > 0) out.push({ ...s, units: amounts[i]! }); });
  }
  return out;
}
function addSources(sources: readonly Source[], world: string, added: Vector): Source[] {
  const out = sources.map(s => ({ ...s }));
  for (const f of FAMILIES) {
    if (!added[f]) continue;
    const existing = out.find(s => s.exposureWorldId === world && s.expressionFamily === f);
    if (existing) existing.units += added[f]; else out.push({ exposureWorldId: world, expressionFamily: f, units: added[f] });
  }
  return canonicalSources(out);
}

/** The caller supplies actual saturated exposure or a completed eligible interaction.
 * Site qualification/noise/time belongs to B3; this owner atomically binds body + receipt. */
export function applyAssimilationInput(state: FamilySnapshot, units: number, kind: 'natural' | 'active', siteId?: string): FamilySnapshot {
  assertSnapshot(state);
  requireCondition(Number.isSafeInteger(units) && units >= 0 && units <= BODY_UNITS && ['natural', 'active'].includes(kind), 'invalid input');
  const d = state.departure; requireCondition(d !== null, 'exposure requires frozen departure');
  const r = state.ruleset.rules, c = d.control;
  if (!units) return state;
  if (kind === 'active') {
    requireCondition(c.levels.uptake > 0 && units === Math.round(r.active_uptake_points * UNITS_PER_POINT)
      && typeof siteId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_:.-]{0,191}$/.test(siteId), 'invalid active uptake');
    if (d.uptakeSites.includes(siteId)) return state;
    requireCondition(d.uptakeSites.length < r.active_uptake_sites, 'uptake quota exhausted');
  }
  const weights = emptyVector(); weights[d.family] = 1;
  if (c.targets.uptake !== null && c.targets.uptake !== d.family) {
    weights[c.targets.uptake] = c.redirect; weights[d.family] -= c.redirect;
  }
  const free = Math.min(units, BODY_UNITS - totalUnits(state.vector)), fill = apportion(free, weights);
  const x = emptyVector(), movable = emptyVector();
  for (const f of FAMILIES) {
    x[f] = state.vector[f] + fill[f];
    const protectedUnits = c.targets.anchor === f ? Math.min(state.vector[f], c.protectionUnits) : 0;
    movable[f] = x[f] - protectedUnits;
  }
  const requested = kind === 'natural' ? (units - free) * r.saturated_replacement_efficiency + d.replacementRemainder : units - free;
  const displaced = Math.min(Math.floor(requested + 1e-9), totalUnits(movable));
  const removed = apportion(displaced, movable), replacement = apportion(displaced, weights);
  const survivors = emptyVector(), vector = emptyVector();
  for (const f of FAMILIES) { survivors[f] = x[f] - removed[f]; vector[f] = survivors[f] + replacement[f]; }
  // A no-op must not consume a node or trigger the successful-action noise in its caller.
  if (kind === 'active' && FAMILIES.every(f => vector[f] === state.vector[f])) return state;
  const sources = addSources(resizeSources(addSources(state.sources, d.worldId, fill), survivors), d.worldId, replacement);
  const contacts = kind === 'natural' && fill[d.family] + replacement[d.family] > 0
    ? FAMILIES.filter(f => f === d.family || state.naturalContacts.includes(f)) : state.naturalContacts;
  return finish(state, { vector, sources, naturalContacts: contacts, peakUnits: Math.max(state.peakUnits, totalUnits(vector)),
    departure: { ...d, uptakeSites: kind === 'active' ? [...d.uptakeSites, siteId!] : d.uptakeSites,
      replacementRemainder: kind === 'natural' ? Math.max(0, requested - Math.floor(requested + 1e-9)) : d.replacementRemainder } });
}

export interface HealingPlan {
  readonly revision: number; readonly target: Family | null; readonly removedUnits: number;
  readonly after: Vector; readonly available: boolean;
  readonly reason: 'ready' | 'in-rift' | 'purifier' | 'unlearned' | 'empty';
}
export function planHealing(state: FamilySnapshot, target: Family | null, purifierHp: number): HealingPlan {
  assertSnapshot(state); requireCondition(target === null || isFamily(target), 'invalid healing target');
  requireCondition(Number.isFinite(purifierHp) && purifierHp >= 0, 'invalid purifier health');
  const control = buildControl(state.levels, state.targets, null, state.ruleset);
  const amount = target === null ? Math.min(totalUnits(state.vector), control.broadHealingUnits)
    : Math.min(state.vector[target], Math.floor(control.broadHealingUnits * control.targetedEfficiency + 1e-9));
  const reason = state.departure ? 'in-rift' : purifierHp < state.ruleset.rules.purifier_min_hp ? 'purifier'
    : target !== null && !state.levels.targeted ? 'unlearned' : !amount ? 'empty' : 'ready';
  const removedUnits = reason === 'ready' ? amount : 0;
  const after = target === null ? apportion(totalUnits(state.vector) - removedUnits, state.vector) : { ...state.vector, [target]: state.vector[target] - removedUnits };
  return { revision: state.revision, target, removedUnits, after, available: reason === 'ready', reason };
}
/** Apply INSIDE the existing base-cycle transaction, never in place of impact/offering/tide. */
export function applyHealingPlan(state: FamilySnapshot, plan: HealingPlan, purifierHp: number, transactionId: string): FamilySnapshot {
  assertSnapshot(state);
  requireCondition(/^[a-zA-Z0-9][a-zA-Z0-9_:.-]{0,191}$/.test(transactionId), 'invalid healing id');
  if (state.lastHealing?.id === transactionId) return state;
  requireCondition(plan.revision === state.revision, 'stale healing preview');
  const actual = planHealing(state, plan.target, purifierHp);
  requireCondition(actual.available && actual.removedUnits === plan.removedUnits
    && FAMILIES.every(f => actual.after[f] === plan.after[f]), 'invalid healing preview');
  return finish(state, { vector: actual.after, sources: resizeSources(state.sources, actual.after),
    lastHealing: { id: transactionId, revision: state.revision + 1 } });
}
export function appearanceProjection(state: FamilySnapshot): { total: number; families: Vector; sources: readonly Source[] } {
  assertSnapshot(state);
  return { total: totalUnits(state.vector) / UNITS_PER_POINT,
    families: Object.fromEntries(FAMILIES.map(f => [f, state.vector[f] / UNITS_PER_POINT])) as Vector,
    sources: structuredClone(state.sources) };
}
