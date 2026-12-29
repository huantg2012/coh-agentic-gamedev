import assert from 'node:assert/strict';
import { findAudioAsset } from '../../src/managers/audio-catalog';
import { catalog, makeGear, rollGear } from '../../src/systems/arsenal/catalog';
import { gradeStats, validHistory } from '../../src/systems/arsenal/history';
import { FieldEffects } from '../../src/systems/arsenal/events';
import { drawGear } from '../../src/systems/arsenal/loot';
import { gearNotice, validBelongings, type GearNotice } from '../../src/systems/arsenal/manifest';
import { InventoryStore } from '../../src/systems/inventory-store';
import { firstUpgrade } from '../../src/ui/dom/gear-reveal';
import { gradeSealHtml, kitList, recap } from '../../src/ui/dom/gear-receipt';

const versions = {
  catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2,
} as const;
const here = { x: 11, y: 16 };
const bar = (id: string, rank: 0 | 1 | 2 | 3) => makeGear(catalog.crowbar!, id, rollGear(catalog.crowbar!, rank, 833));

/** The same physical item can move between the floor and the pack several
 * times, including across a cold restore. Only durable changes are observed. */
export function checkGearReceipts() {
  for (const [i, name] of ['沾染', '侵染', '深染', '尽染'].entries()) {
    assert.ok(gradeSealHtml(i + 1).includes(name));
    const cue = findAudioAsset('sfx-gear-reveal-' + (i + 1));
    assert.equal(cue?.group, 'SFX');
    assert.equal(cue?.spatial, 'none');
    assert.equal(cue?.loop, false);
  }
  assert.equal(gradeSealHtml(undefined), '');
  const s = new InventoryStore();
  const notes: GearNotice[] = [];
  s.configure({ starterDefinitionId: 'crowbar', capacity: 30 });
  s.subscribeCommitted((before, after) => {
    const note = gearNotice(before, after);
    if (note) notes.push(note);
  });
  const stats = (rank = 2) => gradeStats(s.getGearHistory(), rank, 'crowbar');
  assert.ok(s.ensureStarter('old').ok);
  assert.ok(s.beginRun('one', versions).ok);
  assert.equal(stats(1).carried, 1);
  assert.equal(stats(1).first, 0);
  const item = drawGear(s.getRun()!, 'one', 'contested', 'weapon', 105, true);
  assert.ok(s.revealBatch('one', [item], here).ok);
  s.noticeGroundGear(() => false);
  assert.equal(s.getRun()?.belongings, undefined);
  assert.equal(stats().seen, 0);
  assert.equal(stats().returnRate, undefined);
  s.beginFrameTransaction();
  s.noticeGroundGear(() => true);
  assert.equal(s.commitFrameTransaction(() => { throw Error('quota'); }), false);
  assert.equal(notes.length, 0);
  assert.ok(s.commitFrameTransaction(() => {}));
  assert.equal(notes.length, 1);
  assert.equal(notes[0]!.rank, 2);
  assert.equal(notes[0]!.firstSight, true);
  assert.equal(stats().seen, 1);
  const visible = s.getState();
  assert.ok(s.loadState(visible));
  s.noticeGroundGear(() => true);
  assert.equal(notes.length, 1);
  assert.equal(s.take([item.id], () => true).ok, false);
  assert.equal(stats().taken, 0);
  assert.match(kitList(s.getRun()!.belongings!), /留在原地.*撬棍.*侵染/);
  s.configure({ capacity: 300 });
  assert.ok(s.take([item.id], () => true).ok);
  assert.equal(notes[1]!.firstSight, false);
  assert.match(firstUpgrade(notes[1]!.item, s.getGearHistory())!, /沾染.*22–28 → 29–35.*60 → 75/);
  const neverHeldLower = structuredClone(s.getGearHistory()!);
  delete neverHeldLower.byBase.crowbar!.byGrade![1];
  assert.equal(firstUpgrade(notes[1]!.item, neverHeldLower), undefined);
  assert.ok(s.drop([item.id], here, () => true).ok);
  assert.ok(s.loadState(s.getState()));
  s.noticeGroundGear(() => true);
  assert.ok(s.take([item.id], () => true).ok);
  assert.equal(notes.length, 2);
  assert.equal(stats().taken, 1);
  assert.deepEqual(s.getRun()!.belongings, []);
  assert.ok(s.settleRun('one', 'extract').ok);
  assert.ok(s.settleRun('one', 'extract').ok);
  assert.equal(stats().returned, 1);
  assert.equal(stats().returnRate, 1);
  assert.equal(stats().firstRate, 0);
  const receipt = s.getRun()!;
  assert.match(kitList(receipt.belongings!), /带回原物.*撬棍.*沾染.*耐久 60/);
  const old = structuredClone(receipt);
  delete old.belongings![0]!.qualityRank;
  assert.ok(validBelongings(old));
  assert.doesNotMatch(kitList(old.belongings!), /gear-seal/);
  old.belongings![0]!.qualityRank = 5;
  assert.equal(validBelongings(old), false);
  assert.ok(s.slotOffering(item.id, 0).ok);
  assert.ok(s.finishOfferingImpact([item.id], 3, {}, 'offer-1').ok);
  assert.ok(s.prepareWeapon(item.id).ok);
  assert.ok(s.beginRun('two', versions).ok);
  assert.equal(stats().firstRate, 1);
  assert.ok(s.settleRun('two', 'death').ok);
  assert.match(kitList(s.getRun()!.belongings!), /遗失.*撬棍.*侵染.*耐久 75/);
  assert.equal(s.getItem(item.id), undefined);
  assert.equal(stats().lost, 1);
  assert.equal(stats().recoveryAverage, undefined);
  assert.ok(s.prepareWeapon('old').ok);
  assert.ok(s.beginRun('three', versions).ok);
  const seen = notes.length;
  s.beginFrameTransaction();
  assert.ok(s.revealBatch('a', [bar('a', 2)], here).ok);
  assert.ok(s.revealBatch('b', [bar('b', 3)], here).ok);
  assert.ok(s.revealBatch('c', [bar('c', 1)], here).ok);
  assert.ok(s.commitFrameTransaction(() => {}));
  assert.equal(notes.length, seen + 1);
  assert.equal(notes.at(-1)!.rank, 4);
  assert.equal(notes.at(-1)!.firstSight, true);
  assert.ok(s.settleRun('three', 'extract').ok);
  assert.equal(stats().recoveryAverage, 1);
  assert.equal(stats().firstRate, .5);
  assert.equal(stats(3).returned, 1);
  assert.equal(stats(4).returned, 1);
  assert.ok(s.beginRun('four', versions).ok);
  for (let i = 0; i < 60; ++i) assert.ok(s.consumeEquipmentUse('old', 'strike-' + i).ok);
  assert.ok(s.settleRun('four', 'abandon').ok);
  assert.match(kitList(s.getRun()!.belongings!), /损坏.*撬棍.*沾染/);
  const report = new FieldEffects().report;
  report.actions = [
    { at: 2050, serial: 2, itemId: 'old', source: '撬棍', remaining: 0, line: '命中 1 人' },
    { at: 1610, serial: 1, itemId: 'old', source: '撬棍', line: '挥空' },
  ];
  const actions = recap(report, '', [...s.getRun()!.belongings!, { id: 'other', name: '撬棍', qualityRank: 4, state: 'lost' }]);
  assert.equal(actions.split(gradeSealHtml(1)).length, 2);
  assert.match(actions, /撬棍.*沾染.*武器已损毁/);
  assert.doesNotMatch(actions, /尽染/);
  assert.equal(stats(1).spent, 1);
  assert.ok(s.loadState(s.getState()));
  const history = structuredClone(s.getGearHistory()!);
  history.byBase.crowbar!.byGrade![1]!.taken = -1;
  assert.equal(validHistory(history), false);
  delete history.byBase.crowbar!.byGrade;
  assert.ok(validHistory(history));
  assert.equal(gradeStats(history, 1).returnRate, undefined);
}
