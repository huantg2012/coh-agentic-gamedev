import { garmentSpec, weaponSpec, validGear } from './arsenal/catalog';
import { getContaminantLifecycleRules } from './contaminant-catalog';
/** Definition-owned lifecycle rules, shared by inventory, migration and previews. */
import { GAME_CONSTANTS } from '@/config/constants';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { getContaminantMaxUses } from '@/systems/contaminant-quality';
import { APPAREL_DATA, type ApparelSlot, type ApparelDefinition } from '@/generated/outfit-data';
import type { ApparelInstance, InventoryEquipment, InventoryItem, WeaponInstance } from '@/types/inventory-types';

export function equipmentLifecycleDefinition(item: InventoryItem): { offeringCharges: number; maxUses: number; chargeMultiplier: number } {
  if (item.kind === 'apparel') {
    const definition = garmentSpec(item.apparel);
    if (!definition?.slot) throw new Error(`Unknown apparel definition: ${item.apparel.definitionId}`);
    // A mature garment is reusable. Only active gear goes through consumeEquipmentUse.
    return { offeringCharges: definition.offeringCharges, maxUses: 1, chargeMultiplier: 1 };
  }
  if (item.kind === 'weapon') {
    const definition = weaponSpec(item.weapon);
    if (!definition) throw new Error(`Unknown weapon definition: ${item.weapon.definitionId}`);
    return { offeringCharges: definition.offeringCharges, maxUses: definition.maxUses, chargeMultiplier: 1 };
  }
  if(item.contaminant.type === 'catalog') return getContaminantLifecycleRules(item.contaminant);
  const definition = CONTAMINANT_DATA[item.contaminant.type];
  return { offeringCharges: GAME_CONSTANTS.TIDE.TRANSFORM_THRESHOLD,
    maxUses: getContaminantMaxUses(item.contaminant), chargeMultiplier: definition.defenseChargeMult };
}

export function createWeaponInstance(definitionId: string, ready = false, id = `WPN_${crypto.randomUUID()}`): WeaponInstance {
  const definition = WEAPON_DATA[definitionId];
  if (!definition) throw new Error(`Unknown weapon definition: ${definitionId}`);
  return { id, definitionId, stage: ready ? 'tool' : 'defense',
    impactCharges: ready ? definition.offeringCharges : 0, usesRemaining: ready ? definition.maxUses : 0 };
}

export function createApparelInstance(definitionId: string, id = `GAR_${crypto.randomUUID()}`): ApparelInstance {
  if (!APPAREL_DATA[definitionId]?.slot) throw new Error(`Unknown apparel definition: ${definitionId}`);
  return { id, definitionId, stage: 'defense', impactCharges: 0, usesRemaining: 0 };
}

export function wornApparel(state: {items: readonly InventoryItem[]; equipment: InventoryEquipment}, slot: ApparelSlot): ApparelDefinition | undefined {
  const id = state.equipment[`${slot}Id`];
  if (!id) return;
  const item = state.items.find(i => i.id === id);
  if (item?.kind !== 'apparel' || item.location.kind !== 'carried' || item.apparel.stage !== 'tool' || item.apparel.usesRemaining !== 1) return;
  const definition = garmentSpec(item.apparel);
  return definition?.slot === slot ? definition : undefined;
}

export function validApparel(data: ApparelInstance): boolean {
  if (data?.roll !== undefined) return validGear(data, 'apparel');
  const def = APPAREL_DATA[data?.definitionId];
  return !!def?.slot && Number.isSafeInteger(data.impactCharges) && data.impactCharges >= 0 &&
    ((data.stage === 'defense' && data.usesRemaining === 0 && data.impactCharges < def.offeringCharges) ||
     (data.stage === 'tool' && data.usesRemaining === 1 && data.impactCharges >= def.offeringCharges));
}
