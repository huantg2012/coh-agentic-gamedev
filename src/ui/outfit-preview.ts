import { apparelSlots, type BreachKind } from '@/types/inventory-types';
import type { ConditionPick, Projection } from './arsenal-fitting';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { projectSurvival } from '@/systems/survival-attributes';
import { outfitBaseId } from '@/systems/outfit/catalog';
import type { WornModels } from '@/systems/outfit/dressing';
import type { InventoryEquipmentSlot, InventoryPanelItem, InventoryPanelSnapshot } from './dom/inventory-panel';

export function slotsOf(s: InventoryPanelSnapshot): InventoryEquipmentSlot[] {
  const charm = { id: 'charm', label: '提灯挂饰', itemId: s.lanternCharm };
  const main: string[] = ['weapon', ...apparelSlots];
  const clothing = s.equipment.filter(p => !/^\d+$/.test(p.id)).map(slot => ({
    ...slot, itemId: slot.itemId ?? s.kit?.find(i => i.kitSlot === slot.id)?.id,
  }));
  clothing.sort((a, b) => main.indexOf(a.id) - main.indexOf(b.id));
  const lamp = s.kit?.find(i => i.kitSlot === 'lantern');
  const light = lamp ? [{ id: 'lantern', label: '提灯', itemId: lamp.id }] : [];
  return [...clothing, ...light, charm, ...s.equipment.filter(p => /^\d+$/.test(p.id))];
}

export function itemIn(s: InventoryPanelSnapshot, slot: InventoryEquipmentSlot) {
  return s.kit?.find(i => i.kitSlot === slot.id && i.id === slot.itemId)
    ?? (slot.id === 'charm' ? s.charms : s.items)?.find(i => i.id === slot.itemId);
}

export function fits(item: InventoryPanelItem, id: string) {
  if (item.kitSlot) return id === item.kitSlot;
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
export function projectFit(s: InventoryPanelSnapshot, slot: InventoryEquipmentSlot, item?: InventoryPanelItem,mode?:BreachKind,pick:ConditionPick={}) {
  const slots = slotsOf(s);
  const idAt = (key: string) => {
    const at = slots.find(p => p.id === key);
    return at ? itemIn(s, at)?.modelId ?? null : null;
  };
  const attachment = slots.filter(p => /^\d+$/.test(p.id));
  const look: WornModels = {
    head:idAt('head'),wrist:idAt('wrist'),hand:idAt('hand'),waist:idAt('waist'),leg:idAt('leg'),foot:idAt('foot'),
    mask: idAt('mask'), coat: idAt('coat'), weapon: idAt('weapon'),
    tools: attachment.map(p => idAt(p.id)), charm: s.lanternCharm ?? null,
  };
  const trial = item !== undefined && (slot.itemId !== item.id || mode !== item.activeMode);
  const total = s.forecast?.(trial ? { ...pick, id: item.kitSlot ? null : item.id, slot: slot.id, mode } : pick);
  let weight = s.weight, capacity = s.capacity;
  const apparel = (id: string | null) => id ? APPAREL_DATA[outfitBaseId(id)] : undefined;
  const bonus = () => (apparel(look.coat)?.capacity ?? 0) + benefit(look.tools[look.tools.length - 1] ?? null).capacity;
  if (trial) {
    const old = itemIn(s, slot);
    weight += (item.location === 'carried' ? 0 : item.weight) - (old?.weight ?? 0);
    const before = bonus();
    const key = slot.id, model = item.modelId ?? null;
    if (key === 'weapon' || key === 'charm') look[key] = model;
    else if(apparelSlots.some(s=>s===key))look[key as typeof apparelSlots[number]]=model;
    else {
      look.tools = attachment.map((p, i) => p.id === key ? model : p.itemId === item.id ? null : look.tools[i] ?? null);
    }
    capacity += bonus() - before;
  }
  if (total)
    return {
      look,
      trial,
      total,
      weight: total.own,
      capacity: total.capacity,
      guardPercent: total.guardPercent,
      resistancePercent: total.resistancePercent,
      sight: total.sight,
      burdenSpeedFactor: total.speed,
    };
  const survival = projectSurvival(look.weapon ? WEAPON_DATA[outfitBaseId(look.weapon)]?.pollutionResistance ?? 0 : 0,
    apparel(look.mask), apparel(look.coat), weight, capacity);
  const sight = (100 + survival.sightPercent) * benefit(look.tools[look.tools.length - 1] ?? null).sight - 100;
  return { look, trial, total: undefined as Projection | undefined, ...survival, sight };
}
