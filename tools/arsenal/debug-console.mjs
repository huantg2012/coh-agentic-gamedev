import assert from 'node:assert/strict';
import { InventoryStore } from '../../src/systems/inventory-store.ts';
import { grantEntries, grantOptions, makeGrant } from '../../src/systems/debug-grant.ts';
import { grantLine, grantQualityName, matches, parseCommand, suggestion } from '../../src/ui/debug/commands.ts';
import { validGear } from '../../src/systems/arsenal/catalog.ts';
import { validateCatalogContaminant } from '../../src/systems/contaminant-catalog.ts';

assert.equal(new Set(grantEntries.map((e) => e.id)).size, grantEntries.length);
assert.ok(matches('矛').length >= 4);
assert.equal(suggestion('gr').id, 'grant');
assert.equal(suggestion('fp').id, 'fps');
assert.equal(suggestion('矛'), undefined);
for (const name of ['警棍', '链锤', '鱼叉', '镰刀']) assert.equal(parseCommand('grant ' + name).kind, 'error');
for (const line of [
  'grant',
  'grant 长矛 0',
  'grant 长矛 21',
  'grant 长矛 2 equip',
  'grant 长矛 p=bad',
  'grant 长矛 普通 卓越',
  'grant 长矛 2 2',
  'grant 长矛 入库 随身',
  'grant 长矛 1.5',
  'fps oops',
  'grant 琥珀甲虫 卓越 s=bad',
  'grant 琥珀甲虫 尽染',
])
  assert.equal(parseCommand(line).kind, 'error', line);
assert.deepEqual(parseCommand('帧率 开'), { kind: 'monitor', id: 'fps', value: true });
assert.deepEqual(parseCommand('/HUD OFF'), { kind: 'monitor', id: 'hud', value: false });
assert.equal(parseCommand('帮助').kind, 'help');
assert.deepEqual(parseCommand('发放 长矛 卓越 2 入库').request, {
  id: 'long_spear',
  rank: 3,
  quantity: 2,
  dest: 'stash',
});

for (const entry of grantEntries) {
  const { id, name, base } = entry;
  assert.equal(parseCommand('grant ' + name).request.id, id);
  for (const rank of [0, 1, 2, 3]) {
    const store = new InventoryStore();
    const req = { id, rank, quantity: 1, dest: 'equip' };
    const prior = ['普通', '优良', '精良', '卓越'][rank];
    const display = base ? ['沾染', '侵染', '深染', '尽染'][rank] : entry.group === '灯饰' ? '' : prior;
    assert.equal(grantQualityName(entry, rank), display);
    if (display) assert.equal(parseCommand('grant ' + name + ' ' + display).request.rank, rank);
    if (base) assert.equal(parseCommand('grant ' + name + ' ' + prior).request.rank, rank);
    assert.deepEqual(parseCommand(grantLine(req)).request, req);
    const result = store.grantForDebug(req);
    assert.ok(result.ok, name + ' ' + rank + ': ' + result.error);
    const item = store.getItem(result.value[0]);
    if (item.kind === 'weapon') assert.equal(store.getEquipment().weaponId, item.id);
    else if (item.kind === 'contaminant' && item.contaminant.stage === 'inert')
      assert.equal(store.getEquipment().lanternCharm, id);
    else if (item.kind === 'contaminant') assert.ok(store.getEquipment().toolIds.includes(item.id));
    else assert.ok(Object.values(store.getEquipment()).includes(item.id));
    assert.equal(
      item.kind === 'contaminant'
        ? validateCatalogContaminant(item.contaminant)
        : validGear(item[item.kind], item.kind),
      true,
      name,
    );
    assert.ok(store.fittingCopy().loadState(store.getState()));
    if (!base || !rank) continue;
    // Round-trip every legal selection, including a random roll on either side.
    for (const p of [undefined, ...grantOptions(base, rank).first]) {
      for (const s of [undefined, ...grantOptions(base, rank, p?.id).second]) {
        const grant = { ...req };
        if (p) grant.prefix = p.id;
        if (s) grant.suffix = s.id;
        assert.deepEqual(parseCommand(grantLine(grant)).request, grant);
        const [piece] = makeGrant(grant, 1);
        const { roll } = piece[piece.kind];
        if (piece.kind === 'apparel' && rank === 3) assert.equal(roll.prefix.tier, 3);
        if (p) assert.equal(roll.prefix.id, p.id);
        if (s) assert.equal(roll.suffix?.id ?? roll.mechanism, s.id);
      }
    }
  }
}
const store = new InventoryStore();
const req = { id: 'long_spear', rank: 3, quantity: 1, dest: 'equip' };
const before = store.getState();
store.setPersistence(() => {
  throw new Error('full');
});
assert.equal(store.grantForDebug(req).error, 'storage-failed');
assert.deepEqual(store.getState(), before);
let writes = 0;
store.setPersistence(() => writes++);
assert.equal(store.grantForDebug({ ...req, dest: 'bag' }).error, 'no-active-run');
assert.ok(store.grantForDebug(req).ok);
const batch = store.grantForDebug({ ...req, dest: 'stash', quantity: 20, id: 'amber_beetle' });
assert.equal(new Set(batch.value).size, 20);
assert.equal(writes, 2);
assert.ok(
  store.beginRun('test', {
    catalogVersion: 'contaminant-v1',
    lootAlgorithmVersion: 1,
    combatRulesVersion: 2,
    arsenalVersion: 8,
    meleeVersion: 2,
  }).ok,
);
const active = store.getState();
assert.equal(store.grantForDebug(req).error, 'run-active');
assert.equal(store.grantForDebug({ ...req, dest: 'bag', quantity: 20 }).error, 'overweight');
assert.deepEqual(store.getState(), active);
const carried = store.grantForDebug({ ...req, dest: 'bag', id: 'crowbar' });
assert.ok(carried.ok);
assert.ok(store.getRun().carriedOutIds.includes(carried.value[0]));
assert.ok(store.fittingCopy().loadState(store.getState()));
const stashed = store.grantForDebug({ ...req, dest: 'stash', id: 'head_steel' });
assert.ok(stashed.ok);
for (const outcome of ['death', 'extract']) {
  const end = store.fittingCopy();
  assert.ok(end.settleRun('test', outcome).ok);
  assert.equal(end.getItem(stashed.value[0]).location.kind, 'stash');
  if (outcome === 'death') assert.ok(!end.getItem(carried.value[0]));
  else assert.equal(end.getItem(carried.value[0]).location.kind, 'stash');
  assert.ok(end.fittingCopy().loadState(end.getState()));
}
console.log(
  'Console commands, grants, persistence and rollback passed for ' + grantEntries.length + ' items × 4 qualities.',
);
