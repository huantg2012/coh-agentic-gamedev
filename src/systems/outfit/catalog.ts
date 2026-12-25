import { bases, category, catalog, isWeapon } from '../arsenal/catalog';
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
  archiveName?: string;
  workshopKind?: 'weapon' | 'apparel';
}

const entries: OutfitModel[] = [
  ...bases.map<OutfitModel>((b) => ({
    id: b.id,
    name: b.name,
    section: category(b),
    archiveName: isWeapon(b) ? undefined : b.legacy_name || undefined,
    workshopKind: isWeapon(b) ? 'weapon' : 'apparel',
  })),
  ...Object.values(WEAPON_DATA).map(({ id, name }) => ({ id, name, section: '撬棍' })),
  ...Object.values(CATALOG_APPEARANCES).map(({ id, name }) => ({ id, name, section: '污染物 · 未鉴定外壳' })),
  ...Object.values(CATALOG_ITEMS).map(({ id, name, class: kind }) => ({
    id,
    name,
    section: '污染物 · ' + { core: '供奉所得', weak: '弱效', inert: '藏品' }[kind],
  })),
  ...Object.values(CONTAMINANT_DATA)
    .filter((d) => d.active)
    .map((d) => ({ id: d.id, name: d.displayNameTool, section: '污染物 · 旧藏' })),
];
export const outfitModels = new Map(entries.map((item) => [item.id, item]));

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
  return '/' + surface(id, 'icons/', '.webp');
}

/** The historical studio catalogue keeps its archived IDs and paths. */
function surface(id: string, folder: string, ext: string) {
  return 'outfit/' + folder + id + ext;
}
export const hasOutfit = (id: string) => outfitModels.has(id) || !!catalog[id];
export const outfitAsset = (id: string) => surface(id, '', '.glb');
