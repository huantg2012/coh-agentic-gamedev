import { CATALOG_ABILITIES, CATALOG_APPEARANCES, CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { hasMotionStudy } from '@/arsenal/motion-workshop';
import { gradedModelId, outfitIcon, outfitModels, type OutfitModel } from '@/systems/outfit/catalog';
import type { Exhibit, Registry } from './catalog';

function workshopType(model: OutfitModel): Exhibit['workshopType'] {
  const { id, workshopKind, baseId } = model;
  if (!workshopKind) return CATALOG_APPEARANCES[id] || CATALOG_ITEMS[id]?.enabled ? '污染物' : '已归档';
  if (workshopKind === 'weapon' && !hasMotionStudy(baseId ?? id)) return '已归档';
  // A graded item replaces its base in the picker. Keep the motion desk's
  // ungraded studies accessible until their first editions are published.
  if (!baseId && gradedModelId(id, 1) !== id) return '母型';
  if (workshopKind === 'apparel') return '防具';
  return baseId ? '武器' : '在研武器';
}

/** The wearable, the hand view and the effect all belong to the same object.
 * Keep a single workshop history and load the extra views only on request. */
export default function outfits({ add, warn, assets, outfitAssets }: Registry) {
  for (const [id, model] of outfitModels) {
    const load = outfitAssets.get(id);
    if (!load) {
      warn('未找到行装模型 ' + model.name);
      continue;
    }
    const family = CATALOG_ITEMS[id]?.familyId;
    let pending: Promise<void> | undefined;
    const entry: Exhibit = {
      id: 'outfit/' + id,
      name: model.name,
      group: '装备',
      source: 'public/outfit/' + id + '.glb',
      context: [
        '晶化林床 · 守灯人行装',
        model.section,
        family && CATALOG_ABILITIES[family].name,
        model.archiveName && '原档名 ' + model.archiveName,
      ].filter(Boolean).join(' · '),
      roots: [],
      thumbnail: outfitIcon(id),
      workshopKind: model.workshopKind,
      workshopType: workshopType(model),
      workshopSection: model.section,
      load() {
        return (pending ??= load()
          .then(({ root }) => {
            entry.roots = [root];
            entry.load = undefined;
          })
          .catch((error) => {
            pending = undefined;
            throw error;
          }));
      },
    };
    // Unidentified shells are never wearable and must not reveal a possible occupant.
    if (!CATALOG_APPEARANCES[id])
      entry.tryOn = async () => {
        const { showOutfit } = await import('./outfit-view');
        showOutfit(assets, model);
      };
    add(entry);
  }
}
