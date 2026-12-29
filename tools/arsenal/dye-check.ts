import assert from 'node:assert/strict';
import { power, qualities } from '../../src/generated/arsenal-data';
import { WEAPON_DATA } from '../../src/generated/weapon-data';
import type { GearInstance, NewInventoryItem } from '../../src/types/inventory-types';
import { InventoryStore } from '../../src/systems/inventory-store';
import { createContaminantDropPlan } from '../../src/systems/contaminant-drop-plan';
import { killDrop, matchesKillDrop } from '../../src/systems/outfit-loot';
import {
  affixes, armorSlot, bases, catalog, gearOf, isWeapon, legalRoll, makeGear, mechanismPool,
  offeringNeed, rollGear, rollStat, statDefs, statPool, weaponSpec, type Base, type Stat,
} from '../../src/systems/arsenal/catalog';
import { amountText, describe, trial } from '../../src/systems/arsenal/describe';
import { caseRun } from '../../src/systems/arsenal/cases';
import { inRotation } from '../../src/systems/arsenal/melee';
import { pileGear } from '../../src/systems/arsenal/loot';
import { FieldEffects } from '../../src/systems/arsenal/events';
import { validArsenalRecovery } from '../../src/systems/arsenal/recovery';
import { fromGear, project } from '../../src/arsenal/fitting';
import { search } from '../../src/arsenal/graph';
import { forecast, type Projection } from '../../src/ui/arsenal-fitting';
import { fitHighlights, tradeSummary, tradeWarnings } from '../../src/ui/fit-highlights';

const versions = { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2,
  arsenalVersion: 8, meleeVersion: 2 } as const;
const pos = { x: 8, y: 12 };
function stash(...items: NewInventoryItem[]) {
  const store = new InventoryStore();
  store.configure({ starterDefinitionId: 'crowbar', weaponDefinition: id => WEAPON_DATA[id] });
  assert.ok(store.ensureStarter('starter').ok);
  const state = store.getState();
  for (const item of items) state.items.push({ ...item, location: { kind: 'stash' } });
  assert.ok(store.loadState(state));
  return store;
}
function reload(store: InventoryStore) {
  const fresh = new InventoryStore();
  const persisted = JSON.parse(JSON.stringify(store.getState()));
  assert.ok(fresh.loadState(persisted));
  assert.deepEqual(fresh.getState(), persisted);
  return fresh;
}

// Compare the same inputs through three distinct paths: the atlas, the
// inventory's temporary fitting copy, and the actual offering and equip actions.
function confirmTrade(b: Base, lower: GearInstance, g: GearInstance, key: Stat, amount: number) {
  assert.ok(!isWeapon(b));
  const slot = armorSlot(b);
  const item = makeGear(b, b.id, g.roll!);
  const store = stash(item, makeGear(b, 'worn', lower.roll!, true));
  assert.ok(store.prepareApparel(slot, 'worn').ok);
  const before = store.getState();
  const preview = store.compareAfterOffering(b.id)!;
  const a = forecast(store), z = forecast(preview, { slot, id: b.id });
  const rows = (from: Projection, to: Projection, trial = true) => fitHighlights(from, to, false, trial,
    { label: '预计视距', before: String(from.sight), after: String(to.sight) });
  const shown = rows(a, z);
  assert.equal(a.trade?.paid, false);
  assert.equal(z.trade?.paid, true);
  const missing = key === 'sight' ? '还差 3 个百分点，需凑满 9%' :
    key === 'guard' ? '还差 2 点，需凑满 12 点' : '还差 5 点，需凑满 15 点';
  assert.ok(a.notes.some(note => note.warn && note.text.includes(missing)), b.id);
  assert.equal(shown.length, 3);
  if (key === 'guard') {
    assert.deepEqual(shown.map(r => [r.before, r.after]), [['10 点', '12 点'], ['10 点', '0 点'], ['16.0', '19.0']]);
  } else {
    const stats: Stat[] = key === 'sight' ? ['sight', 'quiet', 'soft'] : ['shell', 'tread', 'seal'];
    assert.deepEqual(shown.map(r => [r.before, r.after]), stats.map(k =>
      [amountText(k, a.values[k]), amountText(k, z.values[k])]));
    const summary = tradeSummary(z, a)!;
    assert.ok(summary.text.includes(amountText(key, a.investment(key)) + ' → ' + amountText(key, z.investment(key))));
    assert.equal(summary.coveredWord, describe(g).words[0]!.text);
    assert.ok(!tradeSummary(z)!.text.includes('→'));
    assert.equal(tradeSummary(a, z), undefined);
    if (b.id === 'foot_spike') {
      assert.deepEqual([shown[1]!.before, shown[1]!.after], ['40%', '50%']);
      assert.ok(z.notes.some(n => n.warn && n.text.includes('减轻地面减速已达上限，多出的 20% 不会生效')));
    }
  }
  assert.deepEqual(rows(z, a).map(r => [r.label, r.before, r.after]), shown.map(r => [r.label, r.after, r.before]));
  assert.ok(preview.prepareApparel(slot, b.id).ok);
  assert.deepEqual(store.getState(), before);
  assert.ok(store.slotOffering(b.id, 0).ok);
  assert.ok(store.finishOfferingImpact([b.id], 3, {}, 'offer').ok);
  assert.ok(store.prepareApparel(slot, b.id).ok);
  assert.deepEqual(rows(forecast(store, { slot, id: null }), forecast(store), false).map(r => [r.label, r.after]),
    shown.map(r => [r.label, r.after]));
  const live = store.getAttributes();
  assert.deepEqual(live, preview.getAttributes());
  assert.deepEqual(live.values, project(b, fromGear(g)).stats.values);
  assert.equal(live.exchange?.paid, true);
  assert.ok(store.enableMechanism(b.id, false).ok);
  assert.equal(store.getAttributes().values[key] - live.values[key], amount);
}

function checkTradeLimits() {
  const boots = catalog.foot_spike!;
  const gear = trial(boots, 3, 'a_always_shell', 'wade');
  const store = stash(makeGear(boots, 'boots', gear.roll!, true),
    ...['head_brim', 'wrist_sleeve', 'wrist_elbow'].map(id =>
      makeGear(catalog[id]!, id, trial(catalog[id]!, 0).roll!, true)));
  assert.ok(store.prepareApparel('head', 'head_brim').ok);
  assert.ok(store.prepareApparel('wrist', 'wrist_sleeve').ok);
  assert.ok(store.prepareApparel('foot', 'boots').ok);
  const capped = forecast(store);
  const warnings = capped.notes.filter(n => n.warn).map(n => n.text);
  assert.deepEqual(tradeWarnings(capped, warnings), ['超限无效　减轻地面减速 20%、地面污染减免 14%']);
  const mixed = forecast(store, { slot: 'wrist', id: 'wrist_elbow' });
  assert.equal(mixed.investment('shell'), 30);
  assert.notEqual(tradeSummary(mixed)!.coveredWord, describe(gear).words[0]!.text);
}

function checkPairs() {
  const current = bases.filter(inRotation);
  assert.equal(current.filter(isWeapon).length, 18);
  assert.equal(current.filter(b => !isWeapon(b)).length, 56);
  const thresholds: Record<string, number> = {};
  const effects = new Set<string>();
  let pairs = 0;
  for (const b of current) {
    for (const rank of [0, 1, 2, 3] as const) {
      const q = qualities[rank];
      const plain = describe(trial(b, rank));
      if (isWeapon(b)) {
        assert.deepEqual([plain.a!.low, plain.a!.high], power[b.power - 1]![rank]);
        assert.equal(weaponSpec(trial(b, rank))!.maxUses, [60, 75, 90, 110][rank]);
      }
      for (const name of [q.display_name, q.legacy_name])
        assert.ok(search(name + b.name).some(n => n.key === 'base:' + b.id));
      for (let seed = 0; seed < 64; seed++) {
        const actual = rollGear(b, rank, seed);
        assert.ok(legalRoll(b, actual), b.id);
        if (rank === 3 && !isWeapon(b)) assert.equal(actual.prefix!.tier, 3);
      }
    }
    for (const w of statPool(b, 'P')) for (const f of mechanismPool(b)) {
      const next = trial(b, 3, w.id, f.id);
      const prior = trial(b, 2, w.id, f.id);
      const lower = describe(prior);
      const upper = describe(next);
      assert.ok(legalRoll(b, next.roll!));
      assert.equal(upper.kit.effects[f.group], f);
      assert.deepEqual(upper.kit.penalties, lower.kit.penalties);
      assert.equal(upper.kit.conflicts.length, 0);
      for (const { id, cap } of Object.values(statDefs))
        assert.ok(upper.z.values[id] >= 0 && upper.z.values[id] <= cap, b.name + w.name + f.name);
      effects.add(f.id);
      pairs++;
      if (!upper.z.exchange?.paid || lower.z.exchange?.paid) continue;
      const [key, to, other] = f.stat.split('/') as [Stat, Stat, Stat?];
      assert.ok(lower.z.values[key] < f.a);
      assert.equal(upper.z.values[key], lower.z.values[key] + statDefs[key]!.per - f.a);
      assert.equal(upper.z.values[to], Math.min(statDefs[to]!.cap, lower.z.values[to] + f.b));
      if (other) assert.equal(upper.z.values[other], Math.min(statDefs[other]!.cap, lower.z.values[other] + f.c));
      thresholds[f.id] = (thresholds[f.id] ?? 0) + 1;
      confirmTrade(b, prior, next, key, f.a);
    }
  }
  assert.deepEqual(thresholds, { hood: 5, unload: 1, wade: 17 });
  assert.equal(pairs, 5687);
  assert.equal(effects.size, 27);
  // 7.4 of 8.0 bonus weight already used. Pay all 12 guard points for
  // only 0.6 real capacity, with the remaining 2.4 reported as excess.
  const kit = ['short_knife', 'coat_pilot', 'waist_pouch', 'head_steel'];
  const before = caseRun([...kit, trial(catalog.leg_hide!, 3, 'a_always_guard', 'cover')], { steps: ['hurt'] });
  const after = caseRun([...kit, trial(catalog.leg_hide!, 3, 'a_always_guard', 'unload')], { steps: ['hurt'] });
  assert.deepEqual([before.capacity, after.capacity, after.initial.excess.carry], [234, 240, 24]);
  assert.equal(before.initial.values.guard - after.initial.values.guard, 12);
  console.log('18 件武器、56 件防具，5687 种前缀与机制组合。跨门槛 23 种，掩声 5、卸甲 1、涉险 17，逐件试配与确认一致。');
}

function checkRates() {
  const b = catalog.coat_canvas!;
  type Counts = [number, number, number, number];
  const counts: Counts = [0, 0, 0, 0], suffix: Counts = [0, 0, 0, 0];
  for (let seed = 0; seed < 10000; seed++) {
    for (const q of [0, 1, 2, 3] as const) {
      const r = rollGear(b, q, seed);
      if (r.mechanism) counts[q]++;
      if (q === 3) {
        assert.equal(r.prefix!.tier, 3);
        suffix[r.suffix?.tier ?? 0]++;
      }
    }
  }
  assert.deepEqual(counts, [0, 2471, 3448, 3946]);
  assert.deepEqual(suffix, [3946, 0, 2393, 3661]);
}

function checkOffering() {
  const bar = catalog.crowbar!;
  const armor = catalog.coat_canvas!;
  const prior = trial(armor, 3, 'a_always_guard', 'clot').roll!;
  assert.equal(prior.prefix!.tier, 3);
  assert.ok(!legalRoll(armor, { ...prior, prefix: rollStat(affixes.a_always_guard!, 2) }));
  const coat = makeGear(armor, 'coat', prior);
  assert.deepEqual(project(armor, fromGear(gearOf(coat)!)).g.roll, prior);
  const reinforced = makeGear(bar, 'bar', trial(bar, 1, 'w_always_life').roll!);
  const store = stash(coat, reinforced);
  assert.equal(weaponSpec(gearOf(reinforced)!)!.maxUses, 83);
  assert.ok(store.directGear('bar', 'point').ok);
  assert.ok(store.directGear('coat', 'unload').ok);
  const directed = gearOf(store.getItem('coat')!)!;
  assert.deepEqual(directed.roll!.prefix, prior.prefix);
  // The guaranteed III guard prefix pays the unload cost even on its own.
  assert.equal(describe(directed).z.exchange?.paid, true);
  assert.equal(offeringNeed(directed), 4);
  for (const [slot, id] of ['coat', 'bar'].entries()) assert.ok(store.slotOffering(id, slot).ok);
  const ids = ['coat', 'bar'];
  assert.ok(store.finishOfferingImpact(ids, 3, {}, 'paid').ok);
  const cold = reload(store);
  assert.ok(!cold.directGear('coat', 'clot').ok);
  assert.ok(cold.finishOfferingImpact(ids, 3, {}, 'paid').ok);
  assert.equal(gearOf(cold.getItem('coat')!)!.impactCharges, 3);
  assert.ok(cold.finishOfferingImpact(ids, 1, {}, 'last').ok);
  const final = reload(cold);
  assert.equal(gearOf(final.getItem('bar')!)!.usesRemaining, 75);
  assert.deepEqual(gearOf(final.getItem('coat')!)!.roll, directed.roll);
  assert.ok(final.prepareApparel('coat', 'coat').ok);
  assert.ok(final.beginRun('next', versions).ok);
  assert.deepEqual(gearOf(reload(final).getItem('coat')!)!.roll, directed.roll);
}

function checkDrops() {
  const store = stash();
  assert.ok(store.beginRun('dye', versions).ok);
  const plan = createContaminantDropPlan({ runId: 'dye', runSeed: 7, nodes: [] });
  assert.ok(store.installDropPlan(plan).ok);
  const ledger = store.getRun()!;
  assert.deepEqual(gearOf(store.getItem('starter')!)!.roll, { version: 8, rank: 0, origin: 'relief' });
  assert.deepEqual(gearOf(pileGear(ledger, 'first', 'deep', 7)!)!.roll, { version: 8, rank: 1, origin: 'first' });
  const initial = store.getState();
  initial.firstWeaponDiscovered = initial.run!.firstAtStart = true;
  const fresh = new InventoryStore();
  assert.ok(fresh.loadState(initial));
  const trip = reload(fresh);
  const key = 'pile-141', kill = 'salvage:deep:1:actor-15';
  const pile = pileGear(trip.getRun()!, key, 'deep', 7)!;
  const salvage = killDrop(trip.getRun()!, kill)!;
  for (const item of [pile, salvage]) {
    const g = gearOf(item)!;
    assert.equal(g.roll!.rank, 3);
    assert.equal(g.roll!.prefix!.tier, 3);
  }
  assert.deepEqual(gearOf(pile)!.roll!.suffix, { id: 'a_chase_clean', tier: 2, amount: 18 });
  assert.deepEqual(gearOf(salvage)!.roll!.suffix, { id: 'a_light_focus', tier: 3, amount: 200 });
  assert.ok(trip.revealBatch(key, [pile], pos).ok);
  assert.ok(trip.revealBatch(kill, [salvage], pos).ok);
  const cold = reload(trip);
  assert.deepEqual(pileGear(cold.getRun()!, key, 'deep', 7), pile);
  assert.ok(matchesKillDrop(cold.getRun()!, kill, cold.getItem(salvage.id)));
  const snapshot = {
    combat: { field: new FieldEffects().capture(), attackSequence: 0, enemies: [] }, tools: {},
    search: { runSeed: 7, nodes: [{ id: key, kind: 'kindling', tier: 'deep', revealedItem: pile, weaponRoll: { state: 'apparel' } }] },
  } as unknown as Parameters<typeof validArsenalRecovery>[0];
  assert.ok(validArsenalRecovery(snapshot, cold.getState()));
  const changed = cold.getState();
  const altered = gearOf(changed.items.find(i => i.id === salvage.id)!)!;
  altered.roll!.prefix = rollStat(affixes[altered.roll!.prefix!.id]!, 2);
  assert.ok(!validArsenalRecovery(snapshot, changed));
  assert.ok(!matchesKillDrop(changed.run!, kill, changed.items.find(i => i.id === salvage.id)));
}
export function checkDye() {
  checkPairs();
  checkTradeLimits();
  checkRates();
  checkOffering();
  checkDrops();
  console.log('供奉定向、翻找与首杀的冷读档和实物校验通过。');
}
