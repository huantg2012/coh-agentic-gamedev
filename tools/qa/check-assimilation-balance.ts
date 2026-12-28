/** Verify continuity, monotonicity and the decisions quoted by the primary-v2 spec. */
import assert from 'node:assert/strict';
import { ASSIMILATION_RULES as rules } from '@/generated/assimilation-data';
import { FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { primaryCandidates, getPrimaryModulators, resolvePrimaryAssimilation, type AssimilationSources } from '@/systems/assimilation-system';
import { canVisit, DESTINATIONS, DIRECTED_VISITS, initialPrimaryRoute, settlePrimaryRoute, validPrimaryRoute } from '@/systems/assimilation-route';
import { previewPrimary, projectSources } from '@/managers/assimilation-progress';
import { forecastPrimarySight, forecastPrimaryPatrolSight } from '@/systems/rift-sight';

const [a, b, c] = DESTINATIONS;
const body = (worlds: Record<string, number>): AssimilationSources => ({ version: 1, worlds, unattributed: 0 });
const near = (n: number, expected: number) => assert(Math.abs(n - expected) < 1e-6, n + ' ≠ ' + expected);
const value = (m: number, destination: string) => resolvePrimaryAssimilation(body({ [a]: m }), m ? a : null, destination);
const baseline = value(0, a);
assert.deepEqual(primaryCandidates({ ...body({ 'retired': 96 }), unattributed: 4 }), []);
for (const pair of [[40,30],[50,1],[34,33],[6,.1],[99.999,.001]]) {
  const [m,n] = pair;
  const mixed = body({ [a]: m!, [b]: n! });
  for (const id of DESTINATIONS) assert.deepEqual(resolvePrimaryAssimilation(mixed, a, id), value(m!, id));
}
const equal = body({ [a]: 30, [b]: 30 });
const fixed = previewPrimary(equal, b, projectSources(equal, 60, 45));
assert.equal(fixed.primary, b);
assert.equal(resolvePrimaryAssimilation(equal, b, a).relation, 'foreign');
assert.equal(resolvePrimaryAssimilation(equal, b, b).relation, 'matched');
const swap = body({ [a]: 30, [b]: 26 });
assert.equal(previewPrimary(swap, a, projectSources(swap, 56, 50, a)).primary, b);
const tie = previewPrimary(swap, a, projectSources(swap, 56, 60, b));
assert.deepEqual(tie, { primary: null, candidates: [a, b] });

let home = baseline, away = baseline;
for (let i = 1; i <= 1000; i++) {
  const x = i / 10;
  const local = value(x, a), alien = value(x, b);
  assert(local.speedFactor > home.speedFactor && local.perceptionFactor <= home.perceptionFactor);
  assert(local.damageFactor === 1 && local.pollutionFactor === 1 && !local.lethal);
  assert(alien.perceptionFactor > away.perceptionFactor && alien.speedFactor < away.speedFactor);
  assert(alien.damageFactor > away.damageFactor && alien.pollutionFactor > away.pollutionFactor);
  assert.equal(alien.sightBonus, 0);
  assert(!alien.friendly && alien.lethal === (x >= rules.foreign_lethal_threshold));
  assert.equal(local.friendly, x >= rules.primary_friendly_threshold);
  for (const { grade } of FIELD_PRESSURE) {
    for (const p of [0, 15, 75, 100]) {
      assert(forecastPrimarySight(grade, p, local) > forecastPrimarySight(grade, p, home));
      near(forecastPrimarySight(grade, p, alien), forecastPrimarySight(grade, p, baseline));
      assert(getPrimaryModulators(p, alien).speedMult > 0);
    }
    assert(forecastPrimaryPatrolSight(grade, alien) > forecastPrimaryPatrolSight(grade, away));
    if (local.friendly) assert.equal(forecastPrimaryPatrolSight(grade, local), 0);
  }
  home = local; away = alien;
}
near(getPrimaryModulators(100, away).speedMult, .504);
near(getPrimaryModulators(0, home).radiusScale, 1.15);
const guard = FIELD_PRESSURE.find(row => row.grade === 'severe')!.damage;
near(away.damageFactor * guard, 105);
assert(value(84, a).friendly === false && value(90, a).friendly);
assert(value(78, b).damageFactor * guard * 2 > 100 && value(69, b).damageFactor * guard * 2 < 100);

// No body information enters a draw. Both voluntary failures and withdrawals
// consume a directed trip. No failed draw or emergency detour can renew it.
const counts = new Map(DESTINATIONS.map(id => [id as string, 0]));
for (let i = 0; i < 12000; i++) {
  let r = initialPrimaryRoute(i);
  assert(validPrimaryRoute(r));
  for (let j = 0; j < DIRECTED_VISITS; j++) r = settlePrimaryRoute(r, a, j % 2 === 0);
  assert.equal(r.remaining, 0);
  const other = r.worldId === a ? c : a;
  counts.set(r.worldId, counts.get(r.worldId)! + 1);
  assert(!canVisit(r, other, other, 25) && canVisit(r, other, other, 24));
  assert.equal(settlePrimaryRoute(r, other, true), r);
  assert.equal(settlePrimaryRoute(r, r.worldId, false), r);
  assert.equal(settlePrimaryRoute(r, r.worldId, true).remaining, DIRECTED_VISITS);
}
for (const n of counts.values()) assert(Math.abs(n - 4000) < 300);
console.log('PASS monotone primary curves, three grades, transfer, lethal hits, 12000 draws:', Object.fromEntries(counts));
