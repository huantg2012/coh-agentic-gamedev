/** B1 domain regressions. No browser, game session, assets or player saves. */
import assert from 'node:assert/strict';
import { createFamilySnapshot, assertSnapshot, emptyVector, totalUnits, validSnapshot } from '../../src/systems/assimilation-family/contract';
import { applyAssimilationInput, freezeControl, resolveAssimilationContext, planHealing, applyHealingPlan, naturalRate, appearanceProjection } from '../../src/systems/assimilation-family/rules';
import { FAMILIES, BODY_UNITS, UNITS_PER_POINT as U, type Family, type FamilySnapshot } from '../../src/systems/assimilation-family/types';

let checks = 0;
const near = (a: number, b: number) => { assert(Math.abs(a - b) < 1e-9, `${a} != ${b}`); checks++; };
function body(points: Partial<Record<Family, number>>): FamilySnapshot {
  const state = createFamilySnapshot(), vector = emptyVector();
  for (const f of FAMILIES) vector[f] = Math.round((points[f] ?? 0) * U);
  const sources = FAMILIES.filter(f => vector[f]).map(f => ({ expressionFamily: f, units: vector[f],
    exposureWorldId: Object.keys(state.ruleset.worldFamilies).find(w => state.ruleset.worldFamilies[w] === f)! }));
  const out = { ...state, vector, sources, peakUnits: totalUnits(vector), naturalContacts: FAMILIES.filter(f => vector[f] > 0) };
  assertSnapshot(out); return out;
}
function depart(state: FamilySnapshot, f: Family, equipment: string | null = null): FamilySnapshot {
  const worldId = Object.keys(state.ruleset.worldFamilies).find(w => state.ruleset.worldFamilies[w] === f)!;
  const next = { ...state, departure: { runId: 'b1-run', worldId, family: f, control: freezeControl(state, state.targets, equipment),
    uptakeSites: [], bonusCarry: 0, naturalRemainder: 0, replacementRemainder: 0 } };
  assertSnapshot(next); return next;
}
for (const f of FAMILIES) {
  const state = body({ [f]: 100 }), c = freezeControl(state);
  for (const world of FAMILIES) for (const p of [0, 30, 100]) {
    const ctx = resolveAssimilationContext(state.vector, world, c, state.ruleset, p);
    near(ctx.total, 100); near(ctx.matched, world === f ? 1 : 0);
    if (p === 100) {
      near(ctx.radiusScale, world === f ? .9 : .55);
      near(ctx.perceptionScale, world === f ? .4 : 1);
      near(ctx.speedScale, world === f ? .9 : .81);
      near(ctx.meleeScale, world === f ? 1 : .85);
    }
  }
}
let state = body({ 'fibre-knot': 60, 'membrane-rim': 20 });
let ctx = resolveAssimilationContext(state.vector, 'membrane-rim', freezeControl(state), state.ruleset, 100);
near(ctx.matched, .2); near(ctx.foreignRaw, .6); near(ctx.pollutionScale, 1.3);
ctx = resolveAssimilationContext(state.vector, 'membrane-rim', freezeControl(state, state.targets, 'control_lining_rare'), state.ruleset, 100);
near(ctx.foreign, .45); near(ctx.pollutionScale, 1.225); near(ctx.foreignSpeedScale, .955); near(ctx.meleeScale, .9325);
state = { ...body({ 'fibre-knot': 50, 'membrane-rim': 50 }), levels: { healing: 0, targeted: 0, uptake: 0, anchor: 0, bridge: 3 },
  targets: { uptake: null, anchor: null, bridge: ['fibre-knot', 'membrane-rim'] } };
const bridge = freezeControl(state, state.targets, 'control_graft');
near(bridge.bridgeEfficiency, .5);
for (const f of ['fibre-knot', 'membrane-rim'] as Family[]) {
  ctx = resolveAssimilationContext(state.vector, f, bridge, state.ruleset, 100); near(ctx.matched, .75); near(ctx.foreignRaw, .25);
}
ctx = resolveAssimilationContext(state.vector, 'gel-flow', bridge, state.ruleset, 100); near(ctx.matched, 0);
near(freezeControl({ ...state, levels: { ...state.levels, bridge: 0 } }, state.targets, 'control_graft').bridgeEfficiency, .2);
near(freezeControl(state).bridgeEfficiency, .3);
assert.throws(() => freezeControl({ ...body({ 'fibre-knot': 14, 'membrane-rim': 86 }), levels: state.levels, targets: state.targets }));
// Once configured, crossing the threshold attenuates continuously instead of snapping off.
ctx = resolveAssimilationContext(body({ 'fibre-knot': 10, 'membrane-rim': 50 }).vector, 'fibre-knot', bridge, state.ruleset, 100); near(ctx.matched, .15);

state = { ...body({ 'fibre-knot': 70, 'membrane-rim': 30 }), levels: { healing: 0, targeted: 0, uptake: 1, anchor: 0, bridge: 0 } };
let result = applyAssimilationInput(depart(state, 'granular-ridge'), U, 'natural');
near(result.vector['fibre-knot'] / U, 69.755); near(result.vector['membrane-rim'] / U, 29.895); near(result.vector['granular-ridge'] / U, .35);
result = applyAssimilationInput(depart(state, 'granular-ridge'), 2 * U, 'active', 'node-1');
near(result.vector['fibre-knot'] / U, 68.6); near(result.vector['membrane-rim'] / U, 29.4); near(result.vector['granular-ridge'] / U, 2);
assert.equal(applyAssimilationInput(result, 2 * U, 'active', 'node-1'), result);
assert.equal(result.departure!.uptakeSites.length, 1);
state = { ...body({ 'fibre-knot': 100 }), levels: { ...state.levels, uptake: 3 }, targets: { uptake: 'fibre-knot', anchor: null, bridge: null } };
result = applyAssimilationInput(depart(state, 'membrane-rim'), 2 * U, 'active', 'node-1');
near(result.vector['fibre-knot'] / U, 98.9); near(result.vector['membrane-rim'] / U, 1.1);
assert(!result.naturalContacts.includes('membrane-rim'), 'active uptake is not natural contact');
assert(result.sources.some(s => s.expressionFamily === 'fibre-knot' && result.ruleset.worldFamilies[s.exposureWorldId] === 'membrane-rim'), 'redirect preserves real exposure');
let saturated = depart(state, 'fibre-knot');
assert.equal(applyAssimilationInput(saturated, 2 * U, 'active', 'noop'), saturated);
state = { ...body({ 'fibre-knot': 25, 'gel-flow': 75 }), levels: { ...state.levels, anchor: 3 }, targets: { uptake: null, anchor: 'fibre-knot', bridge: null } };
result = depart(state, 'membrane-rim', 'control_staple');
near(result.departure!.control.protectionUnits / U, 25);
for (let i = 0; i < 100; i++) {
  result = applyAssimilationInput(result, U, 'natural'); assertSnapshot(result);
  assert(result.vector['fibre-knot'] >= 25 * U); assert.equal(totalUnits(result.vector), BODY_UNITS);
}
near(freezeControl(state).protectionUnits / U, 15); // Removing item preserves permanent rank.
state = { ...body({ 'fibre-knot': 1 }), levels: { ...state.levels, healing: 0, targeted: 1 }, targets: { uptake: null, anchor: 'fibre-knot', bridge: null } };
let plan = planHealing(state, 'fibre-knot', 25);
assert(plan.available); near(plan.removedUnits / U, 1);
result = applyHealingPlan(state, plan, 25, 'heal-1'); assert.equal(totalUnits(result.vector), 0);
assert(result.naturalContacts.includes('fibre-knot')); assert.equal(applyHealingPlan(result, plan, 25, 'heal-1'), result);
assert.throws(() => applyHealingPlan(result, plan, 25, 'heal-2'));
state = { ...body({ 'fibre-knot': 50, 'membrane-rim': 50 }), levels: { healing: 0, targeted: 1, uptake: 0, anchor: 0, bridge: 0 } };
near(planHealing(state, 'fibre-knot', 25).removedUnits / U, 3);
state = { ...state, levels: { ...state.levels, healing: 3, targeted: 3 } };
near(planHealing(state, 'fibre-knot', 25).removedUnits / U, 7.2);
near(planHealing(state, null, 25).removedUnits / U, 24);
assert.equal(planHealing(state, null, 24.9).reason, 'purifier');
while (totalUnits(state.vector)) {
  plan = planHealing(state, null, 25); state = applyHealingPlan(state, plan, 25, `cycle-${state.revision}`); assertSnapshot(state);
}
assert.equal(state.sources.length, 0); assert(!planHealing(state, null, 100).available);
for (const [grade, rate] of [['low', .6], ['medium', .8], ['severe', 1]] as const) {
  near(naturalRate(state.ruleset, grade), rate); near(naturalRate(state.ruleset, grade, .6, .2), rate * .32);
}
// Deterministic permutations, conservation and source accounting over bounded varied bodies.
let seed = 5179; const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
for (let i = 0; i < 180; i++) {
  const v = emptyVector(); let remaining = BODY_UNITS;
  for (const f of FAMILIES) { v[f] = Math.floor(random() * remaining); remaining -= v[f]; }
  const points = Object.fromEntries(FAMILIES.map(f => [f, v[f] / U]));
  let s = body(points);
  s = { ...s, levels: { healing: i % 4, targeted: (i + 1) % 4, uptake: 3, anchor: 3, bridge: 0 },
    targets: { uptake: s.naturalContacts[0] ?? null, anchor: s.naturalContacts[1] ?? null, bridge: null } };
  s = depart(s, FAMILIES[i % 6]!, 'control_staple');
  const a = applyAssimilationInput(s, 2 * U, 'active', 'sample');
  const b = applyAssimilationInput({ ...s, vector: Object.fromEntries(Object.entries(s.vector).reverse()) as typeof v, sources: [...s.sources].reverse() }, 2 * U, 'active', 'sample');
  assert.deepEqual(a.vector, b.vector); assert.deepEqual(a.sources, b.sources); assertSnapshot(a);
  assert.equal(appearanceProjection(a).total, totalUnits(a.vector) / U); checks += 4;
}
// Full capacity with no movable mass: a legal alternate parameter fixture, never shipped tuning.
const lockedRules = structuredClone(createFamilySnapshot().ruleset);
lockedRules.rules.anchor_cap = 100;
const anchorRank = lockedRules.ranks.find(row => row.track === 'anchor' && row.rank === 3)!;
anchorRank.value = 100;
let locked = { ...body({ 'fibre-knot': 100 }), ruleset: lockedRules,
  levels: { healing: 0, targeted: 0, uptake: 1, anchor: 3, bridge: 0 },
  targets: { uptake: null, anchor: 'fibre-knot' as Family, bridge: null } };
const lockedRun = depart(locked, 'membrane-rim');
assert.equal(applyAssimilationInput(lockedRun, 2 * U, 'active', 'blocked'), lockedRun);
// Fractions of replacement accumulate rather than vanishing when supplied in tiny quanta.
let tiny = depart(body({ 'fibre-knot': 100 }), 'membrane-rim');
for (let i = 0; i < 100; i++) tiny = applyAssimilationInput(tiny, 1, 'natural');
assert.equal(tiny.vector['membrane-rim'], 35); assert.equal(totalUnits(tiny.vector), BODY_UNITS);
assert.throws(() => freezeControl(tiny));
checks += 4;
for (const change of [ { protocol: 'persistent-v1' }, { vector: { ...emptyVector(), 'gel-flow': -1 } },
  { vector: { ...emptyVector(), 'gel-flow': NaN } }, { vector: { ...emptyVector(), 'gel-flow': .1 } },
  { vector: { ...emptyVector(), unknown: 0 } }, { vector: { ...emptyVector(), 'gel-flow': BODY_UNITS + 1 } },
  { vector: { ...emptyVector(), 'gel-flow': 1 } }, { assimilation: 0 }, { naturalContacts: ['unknown'] } ]) {
  assert(!validSnapshot({ ...createFamilySnapshot(), ...change })); checks++;
}
console.log(`PASS family-v2 core: ${checks} comparisons; six families, three rates, simultaneous replacement, provenance, protection, healing and malformed data`);
