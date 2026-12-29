/** node --import tsx tools/arsenal/check-inventory-snapshot.ts [--bench] */
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { specimen } from '../../src/systems/arsenal/cases';
import { affixes, catalog, makeGear, rollStat } from '../../src/systems/arsenal/catalog';
import { InventoryStore, inventoryStore as store } from '../../src/systems/inventory-store';
import type { InventoryItem } from '../../src/types/inventory-types';
import { projectPiece } from '../../src/ui/arsenal-items';
import { matchesItem } from '../../src/ui/dom/gear-find';
import { inventoryPanel, type InventoryPanelOptions, type InventoryPanelSnapshot } from '../../src/ui/dom/inventory-panel';
import { openInventory } from '../../src/ui/inventory-presenter';

// Exercise the same callbacks as the panel, without mounting a DOM or keeping a subscription.
function panel(mode: InventoryPanelOptions['mode']) {
  const open = mock.method(inventoryPanel, 'open', () => {});
  try {
    const getNearby = mode === 'rift' ? () => store.getItems().filter(i => i.location.kind === 'ground') : undefined;
    openInventory({ mode, getNearby, onClose() {} });
    const options = open.mock.calls[0]?.arguments[0];
    assert(options, '库存未打开 ' + mode);
    options.onClose();
    return options;
  } finally {
    open.mock.restore();
  }
}
function pending(id: string, base = 'crowbar', prefix = 'w_always_life'): InventoryItem {
  return { ...makeGear(catalog[base]!, id, {
    origin: 'drop', version: 8, rank: 1, prefix: rollStat(affixes[prefix]!, 1),
  }), location: { kind: 'stash' } };
}
const item = (s: InventoryPanelSnapshot, id: string) => s.items.find(i => i.id === id)!;
const backup = (s: InventoryPanelSnapshot, id: string) =>
  item(s, id).stats?.find(row => row.label === '库中同类替补')?.value;
const option = (s: InventoryPanelSnapshot, id: string, target: string) =>
  item(s, id).direct!.find(choice => choice.id === target)!;

const catalogPanel = panel('catalog'), prepare = panel('prepare');
const many = new InventoryStore().getState();
many.items = Array.from({ length: 400 }, (_, i) => pending('piece-' + i));
assert(store.loadState(many));
for (const { mode, getSnapshot } of [catalogPanel, prepare]) {
  const reads = mock.method(store, 'getItems'), equipped = mock.method(store, 'isEquipped');
  const snapshot = getSnapshot();
  // A per-item scan would grow quadratically even on machines with low wall times.
  assert.equal(reads.mock.callCount(), 1);
  assert.equal(equipped.mock.callCount(), 0);
  reads.mock.restore();
  equipped.mock.restore();
  assert.equal(snapshot.items.length, 400);
  assert(snapshot.items.every(i => mode === 'catalog' ? i.direct?.length : !i.direct));
  if (process.argv.includes('--bench')) {
    const samples: number[] = [];
    for (let i = 0; i < 14; i++) {
      const start = performance.now();
      getSnapshot();
      if (i >= 3) samples.push(performance.now() - start);
    }
    console.log(mode, '400 items, median of 11 snapshots', samples.sort((a, b) => a - b)[5]!.toFixed(2), 'ms');
  }
}

const data = new InventoryStore().getState();
const weapon = specimen('crowbar pin'), hand = specimen('hand_mesh pin');
const head = specimen('head_net echo'), wrist = specimen('wrist_band stagger');
const spares = ['baseball_bat', 'cane', 'short_spear', 'head_felt'].map(id =>
  ({ ...specimen(id), location: { kind: 'stash' as const } }));
data.items.push(weapon, hand, head, wrist, ...spares, pending('bar'), pending('hat', 'head_steel', 'a_always_guard'));
Object.assign(data.equipment, { weaponId: weapon.id, handId: hand.id, headId: head.id, wristId: wrist.id });
assert(store.loadState(data));
const before = catalogPanel.getSnapshot();
assert.equal(backup(before, 'bar'), '2');
assert.equal(backup(before, 'sample-baseball_bat'), '1');
assert.equal(backup(before, 'sample-short_spear'), '0');
assert.equal(backup(before, 'hat'), '1');
assert(matchesItem(item(before, 'bar'), '可改造 待供奉'));
assert.match(option(before, 'bar', 'bloodprice').warning, /钉牢/); // The glove still has the same effect.
assert.match(option(before, 'bar', 'point').warning, /三项/);
assert.match(option(before, 'hat', 'nick').warning, /震伤/);
assert.match(option(before, 'bar', 'point').loss, /成熟耐久 83 → 75/);
assert.equal(option(before, 'bar', 'point').need, 4);

assert((await prepare.onAction({ type: 'mechanism', itemId: hand.id, on: false }))?.ok);
const after = catalogPanel.getSnapshot();
assert.equal(option(after, 'bar', 'bloodprice').warning, ''); // The only remaining source would be replaced.
assert.equal(option(after, 'bar', 'point').warning, '');
assert.match(option(after, 'bar', 'cut').warning, /震伤/);
assert.match(option(before, 'bar', 'bloodprice').warning, /钉牢/);
const fit = prepare.getSnapshot();
assert.equal(backup(fit, 'bar'), '2');
assert.equal(item(fit, 'bar').canEquip, false);
assert(item(fit, hand.id).words?.some(w => w.mechanism === 'pin' && w.disabled));
assert.deepEqual(fit.forecast!({}).modes.filter(m => m.name.includes('钉牢')).map(m => [m.id, m.on]),
  [[weapon.id, true], [hand.id, false]]);
assert((await prepare.onAction({ type: 'equipWeapon', itemId: 'sample-short_spear' }))?.ok);
assert.equal(backup(catalogPanel.getSnapshot(), 'bar'), '3');

assert(store.slotOffering('bar', 0).ok);
const altar = store.getItem('bar')!;
assert(altar.kind === 'weapon');
const offered = catalogPanel.getSnapshot();
assert(matchesItem(item(offered, 'bar'), '供奉中 可改造'));
assert.deepEqual(item(offered, 'bar').direct, projectPiece(store, altar, false).direct);
assert.match(offered.compare!('bar'), /供奉后试装/);
const direct = { type: 'direct', itemId: 'bar', mechanism: 'point' } as const;
assert.equal((await prepare.onAction(direct))?.ok, false);
assert((await catalogPanel.onAction(direct))?.ok);
const changed = item(catalogPanel.getSnapshot(), 'bar');
assert.equal(changed.offering?.need, 4);
assert.match(changed.directReason!, /已定向改造/);
assert(!matchesItem(changed, '可改造'));

assert(store.beginRun('inventory-check', { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
  combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2 }).ok);
const field = store.getState();
field.items.push({ ...pending('bag'), location: { kind: 'carried' } },
  { ...pending('ground'), location: { kind: 'ground', runId: field.run!.id, position: { x: 0, y: 0 } } });
assert(store.loadState(field));
const bag = panel('rift').getSnapshot();
assert.deepEqual(bag.items.map(i => i.id), ['bag', 'ground']);
assert(bag.fieldGear!.some(i => i.id === 'sample-short_spear' && i.equippedLabel));
assert(bag.items.every(i => !i.direct && backup(bag, i.id) === undefined));
console.log('Inventory snapshots passed for storage, preparation, offering and field gear.');
