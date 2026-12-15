import { APPAREL_DATA } from '@/generated/outfit-data';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { CATALOG_APPEARANCES, CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { CONTAMINANT_MIGRATIONS } from '@/generated/contaminant-economy-data';
import type { Contaminant } from '@/types/game-types';
import type { InventoryItem } from '@/types/inventory-types';

export interface OutfitModel {
  id: string;
  name: string;
  section: string;
  wearable?: boolean;
}

const entries: OutfitModel[] = [
  ...Object.values(APPAREL_DATA).map(({ id, name, slot }) =>
    ({ id, name, section: slot === 'coat' ? '防护服' : '面罩', wearable: true })),
  ...Object.values(WEAPON_DATA).map(({ id, name }) => ({ id, name, section: '撬棍' })),
  ...Object.values(CATALOG_APPEARANCES).map(({ id, name }) => ({ id, name, section: '污染物 · 未鉴定外壳' })),
  ...Object.values(CATALOG_ITEMS).map(({ id, name, class: kind }) =>
    ({ id, name, section: '污染物 · ' + ({ core: '供奉所得', weak: '弱效', inert: '藏品' })[kind] })),
  ...Object.values(CONTAMINANT_DATA).filter(d => d.active).map(d =>
    ({ id: d.id, name: d.displayNameTool, section: '污染物 · 旧藏' })),
];
export const outfitModels = new Map(entries.map(item => [item.id, item]));

/** Never use the private payload of an unidentified item to look up art. */
export function publicRelicId(c: Contaminant): string {
  if (c.type === 'catalog') {
    if (!c.catalog) return '';
    return c.catalog.identification === 'revealed' ? c.catalog.definitionId : c.catalog.appearanceId;
  }
  return CONTAMINANT_MIGRATIONS[c.type]?.target ?? c.type;
}

export function outfitModelId(item: InventoryItem): string {
  if (item.kind === 'weapon') return item.weapon.definitionId;
  if (item.kind === 'apparel') return item.apparel.definitionId;
  return publicRelicId(item.contaminant);
}

export function outfitIcon(id: string) {
  return `/outfit/icons/${id}.webp`;
}
