/** Run with TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/qa/check-body-presenter.ts */
import assert from 'node:assert/strict';
import { metresText, riftMetres } from '../../src/config/rift-distance';
import { APPAREL_DATA, KEEPER_KIT, type ApparelSlot } from '../../src/generated/outfit-data';
import { POLLUTION_GRADES } from '../../src/generation/world-study/pollution-grade';
import { specimen } from '../../src/systems/arsenal/cases';
import { charms, slotNames } from '../../src/systems/arsenal/catalog';
import { price, statText } from '../../src/systems/arsenal/describe';
import { assimilationHostilityMultiplier, getAssimilationModulators, normalizeAssimilationSources } from '../../src/systems/assimilation-system';
import { ChaosSystem } from '../../src/systems/chaos-system';
import { createCatalogContaminant } from '../../src/systems/contaminant-catalog';
import { InventoryStore } from '../../src/systems/inventory-store';
import { outfitModelId } from '../../src/systems/outfit/catalog';
import { survivalWithGear } from '../../src/systems/survival-attributes';
import { forecastPatrolSight, forecastSight, patrolRecognitionScale } from '../../src/systems/rift-sight';
import { LIGHT_EATER_CLEAR_RADIUS, resolveLightEaterExtent } from '../../src/systems/vision-light-eater';
import { apparelSlots, getEquipmentLifecycle } from '../../src/types/inventory-types';
import { forecast } from '../../src/ui/arsenal-fitting';
import { comparison, projectPiece } from '../../src/ui/arsenal-items';
import { bodyPercent, bodyReading, exposurePreview } from '../../src/ui/assimilation-readout';
import { matchesItem } from '../../src/ui/dom/gear-find';
import { projectCharmChoices, projectFieldKit, projectFieldPhysiology, projectInventoryItem } from '../../src/ui/inventory-presenter';
import { bagSurvivalText, type InventoryPanelSnapshot } from '../../src/ui/dom/inventory-panel';
import { projectKit } from '../../src/ui/keeper-kit';
import { fits, itemIn, projectFit, slotsOf } from '../../src/ui/outfit-preview';

const store = new InventoryStore();
const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`);

function snapshot(): InventoryPanelSnapshot {
  const eq = store.getEquipment();
  return {
    equipment: [{ id: 'weapon', label: '武器', itemId: eq.weaponId },
      ...apparelSlots.map(id => ({ id, label: slotNames[id], itemId: eq[`${id}Id`] }))],
    items: store.getItems().map(item => {
      if (item.kind === 'contaminant') throw Error('Unexpected contaminant in clothing fixture');
      return { id: item.id, kind: item.kind, location: item.location.kind, modelId: outfitModelId(item),
        weight: store.getWeight(item), canEquip: true, ...projectPiece(store, item, false) };
    }),
    kit: projectKit(eq), forecast: request => forecast(store, request),
    weight: store.getCarryWeight(), capacity: store.getCapacity(),
  };
}

// A pre-outfit record has no garment keys. A later legacy mask must still win over its default.
const legacy = store.getState();
legacy.version = 2;
delete legacy.riftWorldHistory;
delete legacy.arsenal;
assert(store.loadState(legacy));
const initial = snapshot();
const kit = initial.kit!;
assert.equal(kit.length, 9);
assert.equal(new Set(kit.map(i => i.name)).size, 9);
for (const item of kit) {
  const slot = slotsOf(initial).find(s => s.id === item.kitSlot)!;
  assert.equal(itemIn(initial, slot), item);
  assert(item.description && item.equippedLabel && !item.canOffer && item.weight === 0);
  assert(matchesItem(item, '初始 已装配 重量=0') && matchesItem(item, item.name));
  assert.deepEqual(slotsOf(initial).filter(s => fits(item, s.id)), [slot]);
  assert(!projectFit(initial, slot, item).trial);
}
const mask = APPAREL_DATA.mask_bilge!;
legacy.items.push({ id: 'old-mask', kind: 'apparel', location: { kind: 'carried' },
  apparel: { id: 'old-mask', definitionId: mask.id, stage: 'tool', usesRemaining: 1, impactCharges: mask.offeringCharges } });
legacy.equipment.maskId = 'old-mask';
assert(store.loadState(legacy));
const old = snapshot();
assert.equal(itemIn(old, slotsOf(old).find(s => s.id === 'mask')!)?.id, 'old-mask');
assert.equal(old.items.find(i => i.id === 'old-mask')?.modelId, mask.id);
assert.equal(old.kit!.filter(i => i.equippedLabel).length, 8);

const samples: Record<ApparelSlot, string> = {
  head: 'head_net', mask: 'mask_quay', coat: 'coat_frame', wrist: 'wrist_sleeve',
  hand: 'hand_leather', waist: 'waist_sash', leg: 'leg_cargo', foot: 'foot_boot',
};
const state = new InventoryStore().getState();
const weapon = specimen('crowbar');
state.items.push(weapon);
state.equipment.weaponId = weapon.id;
for (const id of Object.values(samples)) state.items.push({ ...specimen(id), location: { kind: 'stash' } });
assert(store.loadState(state));
let writes = 0;
store.setPersistence(() => { ++writes; });

function checkSwap(id: ApparelSlot, restore: boolean) {
  const before = store.getState(), count = writes;
  const view = snapshot(), slot = slotsOf(view).find(s => s.id === id)!;
  const actual = view.items.find(i => i.apparelSlot === id)!;
  const starter = view.kit!.find(i => i.kitSlot === id)!;
  const candidate = restore ? starter : actual;
  const preview = projectFit(view, slot, candidate, undefined, { high: true });
  assert(preview.trial && !preview.total?.error);
  assert.equal(preview.look[id], restore ? null : samples[id] + '_d1');
  assert.deepEqual(store.getState(), before);
  assert.equal(writes, count);
  assert(store.prepareApparel(id, restore ? null : actual.id).ok);
  assert.equal(writes, count + 1);
  assert.equal(store.getItem(actual.id)?.location.kind, restore ? 'stash' : 'carried');
  assert(store.loadState(store.getState()));
  const saved = snapshot(), worn = slotsOf(saved).find(s => s.id === id)!;
  assert.equal(itemIn(saved, worn)?.id, candidate.id);
  if (!restore) assert.equal(itemIn(saved, worn)?.modelId, preview.look[id]);
  assert.deepEqual(preview.total!.rows, forecast(store, { high: true }).rows);
  assert.equal(preview.resistancePercent, store.getAttributes(100).values.ward);
  assert.equal(preview.weight, store.getCarryWeight());
  assert.equal(preview.capacity, store.getCapacity());
}
for (const slot of apparelSlots) checkSwap(slot, false);
const equipped = store.getState();
store.setPersistence(() => { throw Error('simulated refusal'); });
assert.deepEqual(store.prepareApparel('mask', null), { ok: false, error: 'storage-failed' });
assert.deepEqual(store.getState(), equipped);
store.setPersistence(() => { ++writes; });

// Compare the preview with actual saturated simulation time, using the worn set and no timed item.
for (const grade of POLLUTION_GRADES) {
  for (const [start, growth] of [[0, 0], [32, .2], [99, .1]] as const) {
    let amount: number = start;
    const resistance = forecast(store, { high: true }).resistancePercent;
    const chaos = new ChaosSystem({ assimilationMode: 'persistent-v1', startingValue: 100,
      pollutionGrade: grade, growthResistance: growth, getPollutionResistance: () => store.getAttributes(100).values.ward,
      getAssimilation: () => amount, setAssimilation: value => { amount = value; } });
    for (let frame = 1; frame <= 6000; frame++) {
      chaos.update(100);
      if (![600, 3000, 6000].includes(frame)) continue;
      const estimate = exposurePreview(start, grade, resistance, growth, frame / 600);
      near(amount, estimate.projected);
      near(chaos.getModulators().radiusScale * 100, estimate.sight);
      near(assimilationHostilityMultiplier(amount) * 100, estimate.detection);
    }
    chaos.destroy();
  }
}
for (const slot of apparelSlots) checkSwap(slot, true);
assert.equal(writes, 16);
assert(store.beginRun('kit-check', { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
  combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2 }).ok);
assert.deepEqual(store.getRun()!.carriedOutIds, [weapon.id]);
assert(!JSON.stringify(store.getState()).includes('kit:'));
assert.equal(store.getItems().length, state.items.length);

// Unlocked charms survive the loss of the original. Only the selected one
// belongs on the lamp, and inspecting it must not add loot or change a run.
const lampOf = (bag: InventoryStore) => projectFieldKit(bag).find(i => i.kitSlot === 'lantern')!;
assert.deepEqual(lampOf(store).stats, [{ label: '挂饰', value: '未系挂饰' }]);
assert.equal(lampOf(store).flaw, undefined);
const learned = new InventoryStore();
assert(learned.grantForDebug({ id: 'crowbar', rank: 0, quantity: 1, dest: 'equip' }).ok);
for (const id of Object.keys(charms)) {
  const gift = learned.grantForDebug({ id, rank: 0, quantity: 1, dest: 'stash' });
  if (!gift.ok) throw Error('Could not grant ' + id + ': ' + gift.error);
  assert(learned.discardAtBase(gift.value[0]!).ok);
}
assert.equal(learned.getItems().length, 1);
assert.deepEqual(lampOf(learned).stats, lampOf(store).stats);
const findWornCharms = () => projectCharmChoices(learned).filter(i => matchesItem(i, '已装配')).map(i => i.id);
assert.deepEqual(findWornCharms(), []);
for (const id of Object.keys(charms)) {
  assert(learned.prepareCharm(id).ok);
  assert.deepEqual(findWornCharms(), [id]);
}
assert(learned.prepareCharm(null).ok);
assert.deepEqual(findWornCharms(), []);
for (const [id, charm] of Object.entries(charms)) {
  const run = new InventoryStore();
  assert(run.loadState(learned.getState()) && run.prepareCharm(id).ok);
  assert(run.beginRun('worn-' + id, { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
    combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2 }).ok);
  assert(run.loadState(run.getState()));
  const before = run.getState();
  const lamp = lampOf(run);
  assert.deepEqual(lamp.stats, [{ label: '挂饰', value: charm.name },
    { label: '挂饰效果', value: statText(charm.stat, charm.value) }]);
  assert.equal(lamp.flaw, price(charm.debt));
  assert.equal(lamp.weight, 0);
  assert(run.getAttributes().properties.some(p => p.source === charm.name && p.amount === charm.value));
  assert(run.getAttributes().costs.some(c => c.name === charm.name && c.id === charm.debt));
  assert.deepEqual(run.getState(), before);
}
assert(learned.prepareCharm('double_hole_token').ok && learned.beginRun('old-lamp').ok);
assert.deepEqual(lampOf(learned).stats, [{ label: '挂饰', value: '双孔票牌' }, { label: '挂饰效果', value: '本趟仅作装饰' }]);
assert.equal(lampOf(learned).flaw, undefined);
// Historical cone vision is still measurable. Missing assimilation must
// not turn into a fictitious 0% or 100% detection statistic.
assert.equal(projectFieldPhysiology(null, undefined), undefined);
assert.equal(projectFieldPhysiology(null, NaN), undefined);
near(riftMetres(31.375), 1.62);
const cone = projectFieldPhysiology(null, 224)!;
assert.equal(cone.assimilation, null);
assert.equal(cone.unprovokedPerceptionPercent, undefined);
assert.equal(cone.forwardSight, '11.6 米');
assert.equal(cone.patrolSight, undefined);
const noPatrol = projectFieldPhysiology(30, 116)!;
assert.equal(noPatrol.patrolSight, undefined);
near(noPatrol.unprovokedPerceptionPercent!, 82);
// A frozen patrol is independent of today's grade, carried equipment,
// personal pollution and changing lamp radius. Keep the same AI multiplier.
const frozen = { sight:160, fieldSightScale:.9 };
for (const radius of [undefined, 116, 285]) for (const amount of [0, 30, 60, 100]) {
  const reading = projectFieldPhysiology(amount, radius, frozen)!;
  const scale = patrolRecognitionScale(.9, assimilationHostilityMultiplier(amount));
  assert.equal(reading.patrolSight, metresText(160 * scale));
}
assert.equal(projectFieldPhysiology(30, 116, frozen)!.patrolSight, '6.1 米');
assert.equal(projectFieldPhysiology(30, 116, {sight:NaN, fieldSightScale:1})!.patrolSight, undefined);
assert.equal(projectFieldPhysiology(30, 116, {sight:112, fieldSightScale:1.32})!.patrolSight, '4.7 米');
assert.deepEqual((['low', 'medium', 'severe'] as const).map(g => metresText(forecastPatrolSight(g, 0))),
  ['5.8 米', '6.4 米', '5.3 米']);
assert.equal(projectFieldPhysiology(30, 284.7)!.forwardSight, '14.7 米');
assert.equal(projectFieldPhysiology(30, 116)!.forwardSight, '6.0 米');
assert.equal(projectFieldPhysiology(100, 116)!.forwardSight, '6.0 米');

// An item waiting in the stash, on the altar and taken down again keeps
// the same charges. The waiting label belongs only to the stash.
for (const id of ['crowbar', 'head_steel']) {
  const altar = new InventoryStore(), data = altar.getState();
  const piece = specimen(id);
  Object.assign(getEquipmentLifecycle(piece), { stage: 'defense', usesRemaining: 0, impactCharges: 1 });
  piece.location = { kind: 'stash' };
  data.items.push(piece);
  assert(altar.loadState(data));
  const read = () => projectInventoryItem(altar.getItem(piece.id)!, 'catalog');
  assert.equal(read().stageLabel, '待供奉');
  assert(altar.slotOffering(piece.id, 0).ok);
  const placed = read();
  assert.equal(placed.stageLabel, undefined);
  assert(matchesItem(placed, '供奉中') && !matchesItem(placed, '待供奉'));
  assert(altar.slotOffering(null, 0).ok);
  const returned = read();
  assert.equal(returned.stageLabel, '待供奉');
  assert.equal(returned.stats?.find(s => s.label === '供奉进度')?.value, '1 / 3');
}
const offerings = new InventoryStore();
const shell = createCatalogContaminant({ id: 'shell', definitionId: 'amber_beetle', appearanceId: 'wax_parcel',
  offeringProfileId: 'resist_35', quality: 'ordinary', acquiredOrdinal: 0 });
assert(offerings.addContaminant(shell).ok);
assert(offerings.addContaminant({ id: 'old-relic', type: 'muffle', rarity: 'fine',
  stage: 'defense', impactCharges: 0, usesRemaining: 0 }).ok);
const readOffering = (id: string) => projectInventoryItem(offerings.getItem(id)!, 'catalog');
assert.equal(readOffering('old-relic').stageLabel, '待供奉');
assert(offerings.slotOffering('old-relic', 0).ok);
assert.equal(readOffering('old-relic').stageLabel, undefined);
assert(offerings.slotOffering(null, 0).ok);
assert(offerings.slotOffering(shell.id, 0).ok);
assert.equal(readOffering(shell.id).stageLabel, '未鉴定');
assert.doesNotMatch(JSON.stringify(readOffering(shell.id)), /amber_beetle|琥珀甲虫/);

// The bag reports only the burden loss, including the relief from current
// embers. Even at full pollution, an empty bag contributes no slowdown.
const load = new InventoryStore();
const bag = load.getState();
const feed = specimen('mask_watch feed');
bag.items.push(feed);
bag.equipment.maskId = feed.id;
assert(load.loadState(bag));
const burden = (weight: number, fire: number) =>
  bagSurvivalText(survivalWithGear(load.getAttributes(100, false, fire), weight, 160));
assert.match(burden(80, 0), /^负重减速 0%　抗污 /);
assert.match(burden(160, 0), /^负重减速 16%/);
assert.match(burden(160, 1), /^负重减速 14\.4%/);
assert.match(burden(160, 2), /^负重减速 12\.8%/);

const history = normalizeAssimilationSources(30, { version: 1, worlds: { 'crystal-fibre': 12, 'cinder-ridge': 14, 'retired-rift': 3 }, unattributed: 1 });
const body = bodyReading(30, history);
assert.deepEqual(body.sources.map(r => [r.name, r.points]), [['余烬脊', 14], ['晶化林床', 12], ['旧来源', 3], ['来源不明', 1]]);
near(body.sources.reduce((n, r) => n + r.share, 0), 1);
assert.equal(body.after, 15);
assert.equal(body.cycles, 2);
assert.deepEqual(bodyReading(0, normalizeAssimilationSources(0)).sources, []);
assert.equal(bodyReading(12, normalizeAssimilationSources(12)).sources[0]!.name, '来源不明');
assert.equal(bodyPercent(.001), '<0.1%');
assert.equal(bodyPercent(89.99), '<90%');
assert.equal(bodyPercent(90), '90.0%');
assert.equal(bodyPercent(99.95), '>99.9%');
assert.equal(bodyPercent(100), '100.0%');
// 14% from the goggles with two vision penalties and a passive ×1.2.
// Rounding the combined percentage first incorrectly reports 17.7 metres.
const precise = new InventoryStore();
const dressed = precise.getState();
for (const [slot, id] of [['weaponId','crowbar'],['maskId','mask_watch'],['headId','head_felt'],['handId','hand_mesh']] as const) {
  const item = specimen(id);
  dressed.items.push(item);
  dressed.equipment[slot] = item.id;
}
assert(precise.loadState(dressed));
const eye = createCatalogContaminant({id:'eye', definitionId:'milky_fish_eye', appearanceId:'wax_parcel',
  offeringProfileId:'resist_35', quality:'ordinary', acquiredOrdinal:0});
assert(precise.addContaminant(eye).ok);
const lens = (mode: 'catalog' | 'prepare' | 'rift') => projectInventoryItem(precise.getItem(eye.id)!, mode);
assert.doesNotMatch(JSON.stringify(lens('catalog')), /视距|白膜鱼眼/);
assert(precise.slotOffering(eye.id, 0).ok);
assert(precise.finishOfferingImpact([eye.id], 3, {}, 'reveal:eye').ok);
assert.match(lens('catalog').description!, /11\.2 米 → 13\.4 米.*中污染裂隙/);
assert.equal(lens('catalog').description, lens('rift').description);
assert.doesNotMatch(lens('prepare').description!, /视距示例/);
assert(precise.prepareTool(eye.id, 2).ok);
const stacked = forecast(precise);
near(stacked.sight, 20.384);
assert.equal(metresText(forecastSight('low', 15, 0, stacked.sight)), '17.8 米');
const high = new InventoryStore();
const bare = high.getState();
const hat = specimen('head_steel a_high_sight.1');
bare.items.push(hat);
bare.equipment.headId = hat.id;
assert(high.loadState(bare));
near(forecast(high).sight, 0);
near(forecast(high, { high: true }).sight, 6);
const calmMask = specimen('mask_bilge a_calm_sight.1');
bare.items.push(calmMask, weapon);
bare.equipment.maskId = calmMask.id;
bare.equipment.weaponId = weapon.id;
assert(high.loadState(bare));
assert(high.beginRun('field-sight', { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
  combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2 }).ok);
const beforeInspection = high.getState();
// Feed the measured optical extent straight to the bag. Its display should
// never apply pollution, pursuit or a transient vision effect a second time.
const readings = new Set<string>();
for (const chase of [false, true, false]) {
  for (const pollution of [0, 74, 75, 100]) {
    const gear = high.getAttributes(pollution, chase);
    const worn = survivalWithGear(gear, gear.condition.weight, gear.condition.capacity);
    near(forecast(high, { chase, high: pollution >= 75 }).sight, worn.sightPercent);
    for (const assimilation of [0, 30, 100]) for (const temporary of [1, 0.7, 1.2]) {
      const radius = resolveLightEaterExtent({
        lampX: 0, lampY: 0, bodyX: 0, bodyY: 0, elapsedMs: 0, pollution, assimilation,
        perceptionRadius: LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(pollution, assimilation).radiusScale,
        rangeScale: temporary * (1 + worn.sightPercent / 100),
      });
      const field = projectFieldPhysiology(assimilation, radius)!;
      assert.equal(field.forwardSight, metresText(radius));
      near(field.unprovokedPerceptionPercent!, assimilationHostilityMultiplier(assimilation) * 100);
      if (pollution === 75 && !assimilation && temporary === 1) readings.add(field.forwardSight!);
    }
  }
}
assert.equal(readings.size, 2);
assert.deepEqual(high.getState(), beforeInspection);
for (const item of store.getItems()) {
  if (item.kind !== 'apparel') continue;
  const slot = projectPiece(store, item, true).apparelSlot!;
  assert(comparison(store, item, 1).includes(KEEPER_KIT[slot].name), slot);
}
console.log('通过初始行装、八部位换装、提灯挂饰、余火与负重减速、拒写和读档、出发清单、供奉状态、三档满污染估算、新旧协议实时视距米数和同化来源检查。');
