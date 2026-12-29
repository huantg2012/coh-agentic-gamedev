import assert from 'node:assert/strict';
import { armorSlot, bases, gearName, gearOf, isWeapon, makeGear, rollGear, type Base } from '@/systems/arsenal/catalog';
import { gradeStats } from '@/systems/arsenal/history';
import { gearNotice } from '@/systems/arsenal/manifest';
import { inRotation } from '@/systems/arsenal/melee';
import { contributors } from '@/systems/arsenal/projection';
import { firstUpgrade } from '@/ui/dom/gear-reveal';
import { InventoryStore } from '@/systems/inventory-store';
import type { GearRank, InventoryResult } from '@/types/inventory-types';
import { kitList } from '@/ui/dom/gear-receipt';

const versions = {
  catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2,
} as const;
const here = { x: 22, y: 13 };
const yes = () => true;
const labels = ['沾染', '侵染', '深染', '尽染'] as const;

/** Each test owns its inventory. The grade is fixed, affixes use the live generator.
 * No scene, combat simulation, browser storage or natural drop frequency is involved. */
function exercise(base: Base, rank: GearRank, breakWeapon: boolean) {
  const s = new InventoryStore();
  const ok = <T>(result: InventoryResult<T>) => {
    if (!result.ok) assert.fail(base.id + ' ' + labels[rank] + ' ' + result.error);
    return result.value;
  };
  const reload = () => assert.ok(s.loadState(s.getState()));
  const stats = () => gradeStats(s.getGearHistory(), rank + 1, base.id);
  const piece = (id: string, r = rank) => makeGear(base, id, rollGear(base, r, 803 + rank));
  const start = (id: string) => {
    const spare = ok(s.ensureStarter('spare-' + id));
    if (!s.getEquipment().weaponId) ok(s.prepareWeapon(spare));
    ok(s.beginRun(id, versions));
  };
  const finish = (id: string, outcome: 'death' | 'abandon' | 'extract') => {
    const returned = ok(s.settleRun(id, outcome)).returnedIds;
    reload();
    assert.deepEqual(ok(s.settleRun(id, outcome)).returnedIds, returned);
    return returned;
  };
  const checkReceipt = (id: string, state: 'spent' | 'lost' | 'left', heading: string) => {
    const list = s.getRun()?.belongings?.filter(row => row.id === id) ?? [];
    assert.equal(list.length, 1);
    assert.equal(list[0]!.state, state);
    assert.equal(list[0]!.qualityRank, rank + 1);
    assert.equal(list[0]!.name, gearName(gearOf(piece(id))!));
    assert.ok(kitList(list).includes(heading) && kitList(list).includes(labels[rank]));
  };
  const notes: boolean[] = [];
  s.subscribeCommitted((before, after) => {
    const note = gearNotice(before, after);
    if (note) notes.push(note.firstSight);
  });
  s.configure({ capacity: 30, starterDefinitionId: 'crowbar' });
  start('one');
  assert.equal(ok(s.revealBatch('a', [piece('a')], here)).taken, false);
  s.noticeGroundGear(() => false);
  assert.equal(stats().seen, 0);
  reload();
  s.noticeGroundGear(yes);
  reload();
  s.noticeGroundGear(yes);
  checkReceipt('a', 'left', '留在原地');
  assert.equal(stats().seen, 1);
  s.configure({ capacity: 300 });
  ok(s.take(['a'], yes));
  const held = s.getItem('a')!;
  assert(held.kind !== 'contaminant');
  if (base.id !== 'crowbar') assert.equal(firstUpgrade(held, s.getGearHistory()), undefined);
  const gear = gearOf(held)!;
  for (const part of contributors(gear)) assert.ok(gearName(gear).includes(part.source), part.source);
  ok(s.drop(['a'], here, yes));
  reload();
  ok(s.take(['a'], yes));
  assert.deepEqual(notes, [true, false]);
  assert.equal(stats().taken, 1);
  assert.deepEqual(finish('one', 'extract'), ['a']);
  ok(s.slotOffering('a', 0));
  ok(s.finishOfferingImpact(['a'], 3, {}, 'offer-a'));
  ok(isWeapon(base) ? s.prepareWeapon('a') : s.prepareApparel(armorSlot(base), 'a'));
  start('two');
  assert.equal(stats().first, 1);
  if (breakWeapon) {
    const uses = gearOf(s.getItem('a')!)!.usesRemaining;
    for (let i = 0; i < uses; i++) assert.equal(ok(s.consumeEquipmentUse('a', 'strike:' + i)).broken, i === uses - 1);
    reload();
    assert.equal(s.getItem('a'), undefined);
    assert.equal(s.getEquipment().weaponId, null);
    assert.deepEqual(finish('two', 'abandon'), []);
    checkReceipt('a', 'spent', '损坏');
    assert.equal(stats().spent, 1);
    assert.equal(stats().lost, 0);
    start('three');
    ok(s.revealBatch('b', [piece('b')], here));
    assert.deepEqual(finish('three', 'extract'), ['b']);
    assert.equal(stats().returned, 2);
    assert.equal(stats().recovered, 0);
    assert.equal(stats().recoveryAverage, undefined);
    return;
  }
  assert.deepEqual(finish('two', 'death'), []);
  checkReceipt('a', 'lost', '遗失');
  assert.equal(stats().lost, 1);
  assert.equal(stats().recoveryAverage, undefined);
  start('three');
  ok(s.revealBatch('b', [piece('b')], here));
  assert.deepEqual(finish('three', 'abandon'), []);
  checkReceipt('b', 'lost', '遗失');
  start('four');
  ok(s.revealBatch('c', [piece('c', ((rank + 1) % 4) as GearRank)], here));
  assert.deepEqual(finish('four', 'extract'), ['c']);
  assert.equal(stats().recoveryAverage, undefined);
  start('five');
  ok(s.revealBatch('d', [piece('d')], here));
  assert.deepEqual(finish('five', 'extract'), ['d']);
  assert.equal(stats().recovered, 1);
  assert.equal(stats().recoveryAverage, 3);
  assert.equal(stats().seen, 3);
  assert.equal(stats().taken, 3);
  assert.equal(stats().returned, 2);
  assert.equal(stats().returnRate, 2 / 3);
  assert.equal(stats().firstRate, 1 / 2);
}

export function checkGearLifecycles() {
  let delivered = 0, broken = 0;
  for (const base of bases.filter(inRotation)) {
    for (const rank of [0, 1, 2, 3] as const) {
      exercise(base, rank, false);
      delivered++;
      if (isWeapon(base)) {
        exercise(base, rank, true);
        broken++;
      }
    }
  }
  console.log(delivered, '组装备五趟流转、同档重获及', broken, '组末击损坏复核通过');
}
