/** Run in a separate Node process. No browser, file saves or hand-copied balance values. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_CONSTANTS } from '@/config/constants';
import { FIELD_PRESSURE } from '@/generated/rift-field-pressure';
import { getDestination, getDestinationEffect, selectDestination } from '@/managers/assimilation-destination';
import { emptyAssimilationProgress, previewPrimary, resolvePrimary, sourcePoints } from '@/managers/assimilation-progress';
import { gameState } from '@/managers/game-state';
import { getAssimilationAdjustment, getHealingPreview, performAssimilationAdjustment, performHealingCycle } from '@/managers/healing-cycle';
import { saveManager } from '@/managers/save-manager';
import { DESTINATIONS, DIRECTED_VISITS, initialPrimaryRoute, settlePrimaryRoute } from '@/systems/assimilation-route';
import {
  ASSIMILATION_MAX, DIRECTED_DEEP_HEAL_POINTS, FIRST_CONTACT_POINTS, FRIENDLY_POINTS, LETHAL_POINTS, POLLUTION_SATURATION,
  getPrimaryModulators, primaryCandidates, resolvePrimaryAssimilation, type AssimilationSources,
} from '@/systems/assimilation-system';
import { contaminantSystem } from '@/systems/contaminant-system';
import { growthSystem } from '@/systems/growth-system';
import { impactSystem, isImpactExempt } from '@/systems/impact-system';
import { inventoryStore } from '@/systems/inventory-store';
import { forecastPrimaryPatrolSight, forecastPrimarySight } from '@/systems/rift-sight';
import { stabilityTracker } from '@/systems/stability-tracker';
import { tideSystem } from '@/systems/tide-system';
import { bodyPercent, sourceName } from '@/ui/assimilation-readout';
import { healingChoices, healingReadout } from '@/ui/dom/healing-readout';

const index = JSON.parse(readFileSync(new URL('../../docs/game-state/knowledge/COH-F054.json', import.meta.url), 'utf8'));
const ran = new Set<string>();
function contract(id: string, check: () => void) {
  assert(!ran.has(id), 'Duplicate contract ' + id);
  try { check(); }
  catch (error) { console.error('FAIL', id); throw error; }
  ran.add(id);
  console.log('PASS', id);
}

const [home, away] = DESTINATIONS;
const points = ASSIMILATION_MAX / 4;
function body(worlds: Record<string, number> = {}, unattributed = 0): AssimilationSources {
  return { version: 1, worlds, unattributed };
}
const neutral = resolvePrimaryAssimilation(body(), null, home);
const effect = (n: number, world: string) => resolvePrimaryAssimilation(body({ [home]: n }), home, world);
const records = new Map<string, string>();
saveManager.setStorage({
  getItem: key => records.get(key) ?? null,
  setItem: (key, bytes) => { records.set(key, bytes); },
  removeItem: key => { records.delete(key); },
});
function reset() {
  saveManager.deleteSave();
  gameState.reset(); contaminantSystem.reset(); growthSystem.reset();
  tideSystem.reset(); stabilityTracker.reset(); impactSystem.resetForecastState();
  gameState.loadState({ ...gameState.getState(), assimilationProgress: emptyAssimilationProgress(54) });
}

// Exercise the game's own paid-return ledger, including the contact and the
// non-exempt return impact. The map and player input have separate journey QA.
function returnWithFuel() {
  reset();
  const id = 'contract-return';
  gameState.incrementCycle();
  gameState.incrementCycle();
  assert(!isImpactExempt(gameState.getCycle(), 'return'));
  gameState.setAssimilation(points, home);
  assert(inventoryStore.ensureStarter('starter').ok);
  assert(inventoryStore.beginRun(id, undefined, { worldId: home, grade: 'low' }).ok);
  gameState.beginAssimilationTrip(id, home);
  assert.equal(gameState.recordAssimilationSearch(home, 1, 0, 0), 0);
  assert(gameState.recordAssimilationSearch(home, 2, 0, 0) > 0);
  assert(inventoryStore.settleRun(id, 'extract', 1).ok);
  const run = inventoryStore.getRun()!;
  gameState.addKindling(run.kindlingGained!);
  const impact = impactSystem.run([], [], () => .5);
  gameState.settleAssimilationTrip(run, !impact.skipped);
  assert(inventoryStore.markBaseSettled().ok);
  assert(gameState.getAssimilationOpportunity()?.impactOccurred);
}

contract('ASSIM-01', () => {
  // Follow the *same* body across worlds, including its very first contact.
  for (const id of DESTINATIONS) {
    const other = DESTINATIONS.find(world => world !== id)!;
    let local = neutral, foreign = neutral;
    for (const n of [...new Set([FIRST_CONTACT_POINTS, points, ASSIMILATION_MAX])].sort((a, b) => a - b)) {
      const sources = body({ [id]: n });
      const here = resolvePrimaryAssimilation(sources, id, id);
      const there = resolvePrimaryAssimilation(sources, id, other);
      assert(here.speedFactor > local.speedFactor && here.sightBonus > local.sightBonus);
      assert(there.speedFactor < foreign.speedFactor && there.damageFactor > foreign.damageFactor);
      local = here; foreign = there;
    }
  }
});

contract('ASSIM-02', () => {
  const mixed = body({ [home]: points, [away]: points / 2 }, points);
  const unknown = body({ retired: points }, points);
  assert.deepEqual(primaryCandidates(unknown), []);
  for (const id of DESTINATIONS) {
    assert.deepEqual(resolvePrimaryAssimilation(mixed, home, id), effect(points, id));
    assert.deepEqual(resolvePrimaryAssimilation(unknown, null, id), resolvePrimaryAssimilation(body(), null, id));
  }
});

contract('ASSIM-03', () => {
  const one = body({ [home]: points, [away]: points / 2 }, points * 2);
  assert.deepEqual(primaryCandidates(one), [home]);
  assert.equal(previewPrimary(one, home, body({ [home]: points, [away]: points * 2 })).primary, away);
  const tied = body(Object.fromEntries(DESTINATIONS.map(id => [id, ASSIMILATION_MAX / DESTINATIONS.length])));
  assert.deepEqual(previewPrimary(one, home, tied), { primary: null, candidates: DESTINATIONS });
  const wins = new Map<string, number>();
  const expected = 1000;
  for (let seed = 0; seed < expected * DESTINATIONS.length; seed++) {
    const winner = resolvePrimary(emptyAssimilationProgress(seed), body(), tied).primary!;
    assert(DESTINATIONS.some(id => id === winner));
    wins.set(winner, (wins.get(winner) ?? 0) + 1);
  }
  for (const id of DESTINATIONS) assert(Math.abs((wins.get(id) ?? 0) - expected) < expected / 10, id);
  reset();
  gameState.setAssimilation(points, home);
  gameState.setAssimilation(points * 2, away);
  const chosen = gameState.getAssimilationPrimary();
  assert(chosen === home || chosen === away);
  for (const id of DESTINATIONS) {
    assert(selectDestination(id));
    assert.equal(getDestinationEffect().primary, chosen);
    assert.equal(getDestinationEffect().relation, id === chosen ? 'matched' : 'foreign');
  }
});

contract('ASSIM-04', () => {
  for (const n of [points, ASSIMILATION_MAX]) {
    const local = effect(n, home), foreign = effect(n, away);
    assert(local.speedFactor > 1 && local.perceptionFactor < 1 && !local.lethal);
    assert.equal(local.damageFactor, 1);
    assert.equal(local.pollutionFactor, 1);
    assert(foreign.speedFactor < 1 && foreign.perceptionFactor > 1 && !foreign.friendly);
    assert(foreign.damageFactor > 1 && foreign.pollutionFactor > 1);
    for (const { grade } of FIELD_PRESSURE) {
      const normal = forecastPrimaryPatrolSight(grade, neutral);
      assert(forecastPrimaryPatrolSight(grade, local) < normal);
      assert(forecastPrimaryPatrolSight(grade, foreign) > normal);
      for (const p of [0, POLLUTION_SATURATION]) {
        const sight = forecastPrimarySight(grade, p, neutral);
        assert(forecastPrimarySight(grade, p, local) > sight);
        assert.equal(forecastPrimarySight(grade, p, foreign), sight);
        const base = getPrimaryModulators(p, neutral);
        assert(getPrimaryModulators(p, foreign).speedMult < base.speedMult);
        assert(getPrimaryModulators(p, local).speedMult > base.speedMult);
        assert.equal(getPrimaryModulators(p, local).edgeCorruption, base.edgeCorruption);
      }
    }
  }
  assert(effect(FRIENDLY_POINTS, home).friendly);
  assert(effect(LETHAL_POINTS, away).lethal);
});

contract('ASSIM-05', () => {
  for (const action of ['target', 'broad'] as const) {
    returnWithFuel();
    const before = gameState.getState(), tide = tideSystem.getState();
    const quote = action === 'broad' ? getHealingPreview() : getAssimilationAdjustment(action, home);
    assert(quote.available);
    if (action === 'broad') {
      const result = performHealingCycle();
      assert(result.ok && !result.result.impact.skipped && result.result.impact.damages.some(d => d.damage > 0));
      assert.notDeepEqual(tideSystem.getState(), tide);
      assert.equal(gameState.getHealingCycles(), before.healingCycles + 1);
    } else {
      assert(performAssimilationAdjustment(action, home).ok);
      assert.deepEqual(gameState.getState().modules, before.modules);
      assert.deepEqual(tideSystem.getState(), tide);
    }
    assert(gameState.getAssimilation() < before.assimilation);
    assert.equal(gameState.getAssimilation(), 'after' in quote ? quote.after : quote.assimilationAfter);
    assert.deepEqual(gameState.getAssimilationSources(), quote.sources);
    assert.equal(gameState.getKindlingReserve(), before.kindlingReserve);
    assert.equal(gameState.getAssimilationOpportunity(), null);
    assert(!performAssimilationAdjustment('target', home).ok);
  }
});

contract('ASSIM-06', () => {
  // Inspect the real renderer before confirmation. Geometry and focus require
  // the linked browser test, which has its own isolated scene.
  returnWithFuel();
  const before = gameState.getState(), choices = healingChoices();
  assert.deepEqual(choices.map(c => c.action).sort(), ['broad', 'target']);
  for (const [i, { action, preview }] of choices.entries()) {
    assert(preview.available);
    const expected = 'worldId' in preview ? sourcePoints(preview.sources, preview.worldId!) : preview.assimilationAfter;
    const display = bodyPercent(expected).replace(/\.0%$/, '%');
    for (const expanded of [false, true]) {
      const html = healingReadout(choices, i, true, expanded);
      assert(html.includes(expanded ? '→ ' + display : '<strong>' + display + '</strong>'));
      if (!expanded) assert.match(html, /class="healing-outcome"><p>[^<]+<\/p>/);
      assert(html.includes('aria-describedby="healing-price"'));
      const price = html.match(/id="healing-price">([\s\S]*?)<\/div>/)?.[1] ?? '';
      assert.match(price, /薪柴\s*0/);
      assert.match(price, action === 'broad' ? /承受一次冲击[\s\S]*机会失效/ : /归返机会\s*1\s*次[\s\S]*无额外冲击/);
    }
  }
  assert.deepEqual(gameState.getState(), before);
  // Create a prospective tie: only the candidates are knowable before commit.
  // Fit both candidates inside the cap even when first-contact rates change.
  if (DIRECTED_DEEP_HEAL_POINTS >= ASSIMILATION_MAX) return;
  const current = (ASSIMILATION_MAX - DIRECTED_DEEP_HEAL_POINTS) / 4;
  gameState.setAssimilation(current, home);
  gameState.setAssimilation(2 * current + DIRECTED_DEEP_HEAL_POINTS, away);
  const next = healingChoices(), i = next.findIndex(c => c.target === away);
  const html = healingReadout(next, i, true, false);
  assert(html.includes(sourceName(home)) && html.includes(sourceName(away)) && html.includes('等概率'));
  assert.equal(next[i]!.preview.primary, null);
});

contract('ASSIM-07', () => {
  reset();
  let route = initialPrimaryRoute(54);
  for (let i = 0; i < DIRECTED_VISITS; i++) route = settlePrimaryRoute(route, home, true);
  assert.equal(route.remaining, 0);
  assert.deepEqual(settlePrimaryRoute(route, route.worldId, false), route);
  const initial = gameState.getState();
  gameState.loadState({ ...initial, assimilationProgress: { ...initial.assimilationProgress, route } });
  gameState.setAssimilation(points, home);
  gameState.setAssimilation(points * 2, away);
  const before = gameState.getState().assimilationProgress;
  assert(before.primary === home || before.primary === away);
  assert(saveManager.trySave());
  for (let retry = 0; retry < 2; retry++) {
    gameState.reset();
    assert(saveManager.load());
    assert.equal(getDestination(), route.worldId);
    assert.equal(getDestinationEffect().primary, before.primary);
    const preview = getHealingPreview();
    if (preview.assimilationAfter > 0) assert.equal(preview.primary, before.primary);
    getAssimilationAdjustment('target', home);
    healingReadout(healingChoices(), 0, true, true);
    assert.deepEqual(gameState.getState().assimilationProgress, before);
    assert(saveManager.trySave());
  }
});

contract('ASSIM-08', () => {
  // Same tide, same target roll, no offerings. Compare both the forecast and
  // actual damage with an unassimilated record, including a paid healing turn.
  function impact(n: number, world?: string, heal = false) {
    reset();
    gameState.incrementCycle(); gameState.incrementCycle();
    gameState.setAssimilation(n, world);
    const intensity = tideSystem.getCurrentIntensity();
    gameState.setImpactIntensity(intensity);
    impactSystem.generateForecast(intensity, 0, intensity, () => .5);
    const forecast = impactSystem.getForecastReading(3);
    const outcome = heal ? performHealingCycle() : null;
    if (outcome) assert(outcome.ok);
    const result = outcome?.ok ? outcome.result.impact : impactSystem.run([], [], () => .5);
    assert.equal(result.intensity, intensity);
    assert.equal(result.damages.reduce((sum, d) => sum + d.damage, 0), GAME_CONSTANTS.PURIFICATION.BASE_IMPACT_DAMAGE * intensity);
    return { forecast, result };
  }
  const standard = impact(0);
  for (const world of [...DESTINATIONS, undefined]) {
    assert.deepEqual(impact(points, world), standard);
    assert.deepEqual(impact(ASSIMILATION_MAX, world), standard);
    assert.deepEqual(impact(ASSIMILATION_MAX, world, true), standard);
  }
});

contract('ASSIM-09', () => {
  returnWithFuel();
  const before = gameState.getState();
  const { runId, worldId } = before.assimilationProgress.opportunity!;
  assert(!performAssimilationAdjustment('deepen' as never, worldId).ok);
  assert.throws(() => gameState.applyAssimilationAdjustment(runId, worldId, before.assimilation + 1));
  assert.equal(gameState.recordAssimilationSearch(worldId, 3, 0, 0), 0);
  assert.deepEqual(gameState.getState(), before);
  const choices = healingChoices();
  for (const [i, choice] of choices.entries()) {
    const p = choice.preview;
    assert(('after' in p ? p.after : p.assimilationAfter) < before.assimilation);
    const html = healingReadout(choices, i, true, false);
    assert(!html.includes('深化'));
    assert(html.includes('总同化') && html.includes('主源') && html.includes(sourceName(home)));
  }
});

assert.deepEqual([...ran], index.contracts, 'The knowledge index and runnable contracts differ');
