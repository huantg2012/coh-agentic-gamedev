import { KEEPER_KIT } from '@/generated/outfit-data';
import { apparelSlots, type InventoryEquipment } from '@/types/inventory-types';
import { slotName } from './apparel-presentation';
import type { InventoryPanelItem } from './dom/inventory-panel';

export const seals: Record<string, string> = {
  head:'M4 21L6 14Q7 6 17 5Q29 5 30 17L33 22H3ZM9 23Q10 31 20 31L26 23M18 5V21M12 23V28',
  wrist:'M6 6L30 10L27 31L9 27ZM7 11L29 15M9 22L27 26M13 18L18 15L23 19L17 22Z',
  hand:'M11 30L6 23L3 15Q5 12 8 16L11 19L9 8Q11 4 13 8L15 16L14 5Q16 1 18 5L19 15L20 5Q22 2 24 6L23 16L26 9Q29 7 29 11L27 23L24 30ZM11 26L25 26',
  waist:'M3 11Q16 5 33 11V24Q18 30 3 24ZM3 11Q18 18 33 11M12 13L24 13V25H12ZM17 19H25M6 19H9M28 19H31',
  leg:'M8 4H28L31 32H22L18 14L14 32H5ZM8 9H28M6 25H14M23 25H30M17 4V10',
  foot:'M15 4L29 6L27 19L29 28Q16 33 4 28L4 24L13 19ZM14 9L28 11M5 26H28M12 20L18 22M13 16L19 18',
  mask: 'M5 11 10 6 18 4 26 6 31 11 29 24 18 32 7 24Z M6 12 16 15 15 20 8 18Z M30 12 20 15 21 20 28 18Z M14 23 18 21 22 23 18 31Z M18 6V11',
  coat: 'M13 4 5 9 2 23 8 25 11 14 8 30 Q18 34 28 30 L25 14 28 25 34 23 31 9 23 4 18 11Z M13 4 16 3 20 3 23 4 M18 11V31 M10 21H26',
  weapon: 'M8 32 21 10 Q24 6 27 10 L30 13 Q31 5 26 4 Q21 2 17 9 L4 30 6 33Z M7 25 11 27 M10 20 14 22',
  lantern:'M10 12V8A8 7 0 0 1 26 8V12M14 10L15 7H21L22 10M8 14L12 10H24L28 14ZM10 15L7 28L10 32H26L29 28L26 15M12 15L23 27M24 15L13 27M9 28H27M18 18Q13 24 18 25Q22 25 18 18Z',
  charm:
    'M13 9 Q11 2 18 2 Q25 2 23 9 M9 10H27L30 15H6Z M8 15 10 28H26L28 15 M7 31H29 M12 15 24 28 M24 15 12 28',
  active: 'M18 3 27 10 30 22 19 33 7 22 10 10Z M18 3 16 13 7 22 M16 13 30 22 M16 13 19 33 M10 10 16 13 27 10',
  passive:
    'M2 18 Q18 -2 34 18 Q18 38 2 18Z M18 9 23 18 18 27 13 18Z M18 2V6 M18 30V34 M7 6 10 10 M26 10 29 6',
};

/** The original outfit is part of the keeper. A missing override always
 * resolves to that garment, even on old saves. Never mint loot for it. */
export const kitSlots = [...apparelSlots, 'lantern'] as const;
export type KitSlot = typeof kitSlots[number];
const kitIcons = new Map<KitSlot, string>();
function kitIcon(slot: KitSlot) {
  if (!kitIcons.has(slot)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 44 44">
      <path d="${seals[slot]}" fill="#332b22" fill-opacity=".55" stroke="#d5bd91" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"/>
    </svg>`;
    kitIcons.set(slot, 'data:image/svg+xml,' + encodeURIComponent(svg));
  }
  return kitIcons.get(slot)!;
}

export function projectKit(eq: Readonly<InventoryEquipment>): InventoryPanelItem[] {
  return kitSlots.map((kitSlot) => {
    const garment = kitSlot !== 'lantern' ? kitSlot : undefined;
    const worn = !garment || !eq[`${garment}Id`];
    const base = KEEPER_KIT[kitSlot];
    return {
      id: 'kit:' + kitSlot, kitSlot, kind: 'apparel', apparelSlot: garment,
      name: base.name, description: base.detail, icon: kitIcon(kitSlot),
      quality: '初始', weight: 0, canEquip: true, canOffer: false,
      location: worn ? 'carried' : 'stash',
      equippedLabel: worn ? (garment ? slotName[garment] : '左手') : undefined,
    };
  });
}
