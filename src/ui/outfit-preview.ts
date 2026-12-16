import { WEAPON_DATA } from '@/generated/weapon-data';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { projectSurvival } from '@/systems/survival-attributes';
import type { WornModels } from '@/systems/outfit/dressing';
import type { InventoryEquipmentSlot, InventoryPanelItem, InventoryPanelSnapshot } from './dom/inventory-panel';

export function slotsOf(s: InventoryPanelSnapshot): InventoryEquipmentSlot[] {
  const charm = { id: 'charm', label: '提灯挂饰', itemId: s.lanternCharm };
  const main = ['mask', 'coat', 'weapon'];
  const clothing = s.equipment.filter(p => !/^\d+$/.test(p.id));
  clothing.sort((a, b) => main.indexOf(a.id) - main.indexOf(b.id));
  return [...clothing, charm, ...s.equipment.filter(p => /^\d+$/.test(p.id))];
}

export function itemIn(s: InventoryPanelSnapshot, slot: InventoryEquipmentSlot) {
  return (slot.id === 'charm' ? s.charms : s.items)?.find(i => i.id === slot.itemId);
}

export function fits(item: InventoryPanelItem, id: string) {
  if (item.discovery) return id === 'charm';
  if (item.kind === 'weapon') return id === 'weapon';
  if (item.kind === 'apparel') return id === item.apparelSlot;
  return item.toolSlots?.includes(id) === true;
}

function benefit(id: string | null) {
  const d = id ? CATALOG_ITEMS[id] : undefined;
  return {
    capacity: d?.familyId === 'capacity' ? d.paramValue * 10 : 0,
    sight: d?.familyId === 'sight' ? d.paramValue : 1,
  };
}

/** No transaction and no private catalogue payload. Moving an already equipped
 * item vacates its old slot, and only the displaced item's weight leaves. */
export function projectFit(s: InventoryPanelSnapshot, slot: InventoryEquipmentSlot, item?: InventoryPanelItem) {
  const slots = slotsOf(s);
  const idAt = (key: string) => {
    const at = slots.find(p => p.id === key);
    return at ? itemIn(s, at)?.modelId ?? null : null;
  };
  const attachment = slots.filter(p => /^\d+$/.test(p.id));
  const look: WornModels = {
    mask: idAt('mask'), coat: idAt('coat'), weapon: idAt('weapon'),
    tools: attachment.map(p => idAt(p.id)), charm: s.lanternCharm ?? null,
  };
  const trial = item !== undefined && slot.itemId !== item.id;
  let weight = s.weight, capacity = s.capacity;
  const apparel = (id: string | null) => id ? APPAREL_DATA[id] : undefined;
  const bonus = () => (apparel(look.coat)?.capacity ?? 0) + benefit(look.tools[look.tools.length - 1] ?? null).capacity;
  if (trial) {
    const old = itemIn(s, slot);
    weight += (item.location === 'carried' ? 0 : item.weight) - (old?.weight ?? 0);
    const before = bonus();
    const key = slot.id, model = item.modelId ?? null;
    if (key === 'mask' || key === 'coat' || key === 'weapon' || key === 'charm') look[key] = model;
    else {
      look.tools = attachment.map((p, i) => p.id === key ? model : p.itemId === item.id ? null : look.tools[i] ?? null);
    }
    capacity += bonus() - before;
  }
  const survival = projectSurvival(look.weapon ? WEAPON_DATA[look.weapon]?.pollutionResistance ?? 0 : 0,
    apparel(look.mask), apparel(look.coat), weight, capacity);
  const sight = Math.round((100 + survival.sightPercent) * benefit(look.tools[look.tools.length - 1] ?? null).sight - 100);
  return { look, trial, ...survival, sight };
}
