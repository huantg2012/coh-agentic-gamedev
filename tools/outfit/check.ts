/** A single in-memory sortie. Does not touch the game's IndexedDB or launch a scene. */
import assert from 'node:assert/strict';
import { CATALOG_ITEMS } from '../../src/generated/contaminant-catalog-data';
import { APPAREL_DATA } from '../../src/generated/outfit-data';
import { WEAPON_DATA } from '../../src/generated/weapon-data';
import { InventoryStore } from '../../src/systems/inventory-store';
import { createContaminantDropPlan } from '../../src/systems/contaminant-drop-plan';
import { killDrop, killKey, matchesKillDrop, searchApparel } from '../../src/systems/outfit-loot';
import type { InventoryResult } from '../../src/types/inventory-types';

function ok<T>(r: InventoryResult<T>) {
  if (!r.ok) throw Error(r.error);
  return r.value;
}
function store() {
  const s = new InventoryStore();
  s.configure({ weaponDefinition: id => WEAPON_DATA[id], starterDefinitionId: 'crowbar_plain' });
  return s;
}
const s = store(), runId = 'outfit-check';
const version = { catalogVersion:'contaminant-v1', lootAlgorithmVersion:1, combatRulesVersion:2 } as const;
ok(s.ensureStarter('test-tool'));
assert(store().loadState(s.getState()));
ok(s.beginRun(runId, version));
ok(s.installDropPlan(createContaminantDropPlan({runId,runSeed:18,nodes:[]})));
const run = s.getRun()!;
const position = {x:32,y:64};
const recovered: string[] = [];
const searched = new Set<string>();
for (let i=1; i<=256; i++) {
  const part = searchApparel(18, 'node-'+i, 'deep');
  if (part) searched.add(part);
  if (recovered.filter(Boolean).length >= 4) continue;
  const key = killKey('deep',i,'body-'+i);
  const item = killDrop(run,key);
  if (i === 1) assert(item?.kind === 'apparel');
  if (!item) continue;
  const category = item.kind === 'apparel' ? APPAREL_DATA[item.apparel.definitionId]!.slot : item.kind;
  const index = ['mask','coat','weapon','contaminant'].indexOf(category);
  if (recovered[index]) continue;
  assert.equal(ok(s.revealBatch(key,[item],position)).taken,false);
  assert.deepEqual(ok(s.revealBatch(key,[item],position)).ids,[item.id]);
  assert(matchesKillDrop(run,key,s.getItem(item.id)));
  ok(s.take([item.id],()=>true));
  recovered[index]=item.id;
}
assert.equal(searched.size,8);
assert.equal(recovered.filter(Boolean).length,4);
assert(store().loadState(s.getState()));
assert.deepEqual(ok(s.settleRun(run.id,'extract')).returnedIds.sort(),recovered.slice().sort());
const [mask,coat,bar,curio] = recovered as [string,string,string,string];
assert(!s.prepareApparel('mask',mask).ok);
assert(!s.prepareWeapon(bar).ok);
assert(!s.prepareTool(curio,0).ok);
[mask,coat,bar].forEach((id,i)=>ok(s.slotOffering(id,i)));
assert.equal(ok(s.finishOfferingImpact([mask,coat,bar],2,{},'one')).length,0);
assert.equal(ok(s.finishOfferingImpact([mask,coat,bar],2,{},'one')).length,0);
assert.equal(ok(s.finishOfferingImpact([mask,coat,bar],1,{},'two')).length,3);
ok(s.slotOffering(curio,0));
assert.equal(ok(s.finishOfferingImpact([curio],100,{},'three')).length,1);
assert(!s.prepareApparel('coat',mask).ok);
ok(s.prepareApparel('mask',mask)); ok(s.prepareApparel('coat',coat)); ok(s.prepareWeapon(bar));
assert(s.getWornApparel('mask') && s.getWornApparel('coat'));
// The hub accepts intermediate overweight combinations in either order.
const limit = s.getCarryWeight() - (s.getWornApparel('coat')?.capacity ?? 0) - 1;
for (const maskFirst of [true, false]) {
  const full = store();
  assert(full.loadState(s.getState()));
  full.configure({ capacity:limit });
  ok(full.prepareApparel('mask',null));
  ok(full.prepareApparel('coat',null));
  if (maskFirst) ok(full.prepareApparel('mask',mask));
  ok(full.prepareApparel('coat',coat));
  if (!maskFirst) ok(full.prepareApparel('mask',mask));
  assert.equal(full.getCarryWeight(), full.getCapacity()+1);
  const blocked = full.beginRun('over',version);
  assert(!blocked.ok && blocked.error === 'overweight');
  assert.notEqual(full.getRun()?.id, 'over');
  ok(full.prepareApparel('mask',null));
  ok(full.beginRun('lighter',version));
}
const restored=store();
assert(restored.loadState(s.getState()));
assert.deepEqual(restored.getEquipment(),s.getEquipment());
const charm = Object.values(CATALOG_ITEMS).find(d => d.class === 'inert' && !s.getDiscoveredCatalogIds().includes(d.id))!;
assert(!restored.prepareCharm(charm.id).ok);
const state = s.getState();
state.equipment.lanternCharm = charm.id;
assert(!store().loadState(state));
state.discoveredCatalogIds!.push(charm.id);
assert(restored.loadState(state));
ok(restored.prepareCharm(null));
ok(restored.prepareCharm(charm.id));
assert.equal(s.getCarryWeight(),restored.getCarryWeight());
ok(restored.beginRun('other',version));
assert(!restored.prepareApparel('mask',null).ok);
assert(!restored.prepareCharm(null).ok);
assert(!restored.consumeEquipmentUse(mask).ok);
ok(restored.settleRun('other','death'));
assert.equal(restored.getEquipment().lanternCharm, charm.id);
assert(!restored.getWornApparel('mask') && !restored.getWornApparel('coat'));
console.log('行装 · 翻找、四类落地、供奉重试、换装、接续和死亡归属通过');
