import { bases, category, catalog, isWeapon } from '../arsenal/catalog';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { CATALOG_APPEARANCES, CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { CONTAMINANT_MIGRATIONS } from '@/generated/contaminant-economy-data';
import type { Contaminant } from '@/types/game-types';
import type { GearInstance, InventoryItem } from '@/types/inventory-types';
import { combos, qualities } from '@/generated/arsenal-data';

export interface OutfitModel {
  id: string;
  name: string;
  section: string;
  archiveName?: string;
  workshopKind?: 'weapon' | 'apparel';
  /** Art editions share the base's grip, motion, slot and gameplay identity. */
  baseId?: string;
  qualityRank?: number;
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
const armed = new Set<string>(combos.map(({ id }) => id));
const editions = new Map<string, string[]>();
for (const base of bases) {
  if (isWeapon(base) && !armed.has(base.id)) continue;
  const baseId = base.id;
  const src = outfitModels.get(baseId)!;
  editions.set(baseId, qualities.map(({ display_name, quality_rank }) => {
    const id = baseId + '_d' + quality_rank;
    outfitModels.set(id, { ...src, id, baseId, qualityRank: quality_rank, name: src.name + ' · ' + display_name });
    return id;
  }));
}

export function outfitBaseId(model: string) {
  return outfitModels.get(model)?.baseId ?? model;
}

/** Only rolled gear has a graded version. Rank here is the one-based display rank. */
export function gradedModelId(base: string, rank: number) {
  return editions.get(base)?.[rank - 1] ?? base;
}

export function gearModelId(g: GearInstance): string {
  return g.roll ? gradedModelId(g.definitionId, g.roll.rank + 1) : g.definitionId;
}

/** Never use the private payload of an unidentified item to look up art. */
export function publicRelicId(c: Contaminant): string {
  if (c.type === 'catalog') {
    if (!c.catalog) return '';
    return c.catalog.identification === 'revealed' ? c.catalog.definitionId : c.catalog.appearanceId;
  }
  return CONTAMINANT_MIGRATIONS[c.type]?.target ?? c.type;
}

export function outfitModelId(item: InventoryItem): string {
  if (item.kind === 'weapon') return gearModelId(item.weapon);
  if (item.kind === 'apparel') return gearModelId(item.apparel);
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
