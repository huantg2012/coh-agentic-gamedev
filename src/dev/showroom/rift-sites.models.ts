import { RIFT_DISTRICTS } from '@/generated/rift-districts';
import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import { facilityParts } from '@/generation/world-study/rift-facilities';
import { habitatBlocks } from '@/generation/world-study/rift-habitats';
import { createRiftRelief } from '@/generation/world-study/rift-relief';
import { propNames } from './rift-props';
import { trialCover } from '@/generation/world-study/rift-surface';
import { buildRiftStructures, propStudy, type Construction } from '@/systems/crystal/rift-structures';
import type { Registry } from './catalog';

// Present the survey orientation on a level base. The map workshop also
// applies the chosen placement, weather and route for a real departure.
export default function riftSites({ add }: Pick<Registry, 'add'>) {
  for (const { worldId, name, archetype } of RIFT_DISTRICTS) {
    const policy = createRiftRelief(worldId);
    const parts = facilityParts(policy, archetype);
    const centre = { x: 192, y: 128 };
    const cols = 48,
      rows = 32;
    const terrain = {
      cols,
      rows,
      unit: 8,
      heights: new Float32Array(cols * rows),
      districts: { archetype, name, places: [], links: [] },
    };
    const world = R100_NATIVE_WORLDS.find((w) => w.id === worldId)!.label;
    const supplyNames = { grove: '编根补给筐', ridge: '窑砖炭槽', inlet: '系缆补给架' };
    const show = (
      key: string,
      title: string,
      sample: Pick<Construction, 'decks' | 'structures'> | ReturnType<typeof propStudy>,
      pitch: number,
    ) => {
      // Preserve the plan's five parts for inspection, including the removable canopy.
      const roots = Array.isArray(sample) ? sample : buildRiftStructures({ ...terrain, ...sample }, true);
      add({
        id: 'rift-sites/' + worldId + '/' + key,
        name: title,
        group: '环境',
        source: 'src/systems/crystal/rift-structures.ts',
        context: world + ' · 地图工坊 · 裂隙设施',
        roots,
        yaw:
          key === 'crossing'
            ? 0.39
            : key === 'supply'
              ? -0.49
              : { grove: 0.24, ridge: 0.51, inlet: -0.34 }[archetype],
        pitch,
      });
    };
    show(
      'crossing',
      policy.deckName,
      {
        decks: [parts.crossing(centre.x, centre.y, 'x')],
        structures: [],
      },
      0.32,
    );
    const id = 'shelter';
    show(
      id,
      policy.building,
      {
        decks: [],
        structures: habitatBlocks({ ...centre, site: archetype, turn: 0 }, id),
      },
      { grove: 0.35, ridge: 0.28, inlet: 0.4 }[archetype],
    );
    show(
      'supply',
      supplyNames[archetype] + ' · 补给掩体',
      {
        decks: [],
        structures: [parts.supply({ ...centre, sizeX: 48, sizeY: 16 }, 'supply')],
      },
      0.36,
    );
    const names = propNames[archetype];
    show(
      'looseCover',
      names.looseCover + ' · 独立矮掩体',
      {
        decks: [],
        structures: [{ ...centre, kind: 'cover', place: 'trial', ...trialCover }],
      },
      0.39,
    );
    show('outcrop', names.outcrop + ' · 阻挡岩冠', propStudy(archetype, 'outcrop'), 0.3);
    show('cradle', names.cradle + ' · 翻找点托座', propStudy(archetype, 'cradle'), 0.71);
    show('apron', names.apron + ' · 撤离信标基座', propStudy(archetype, 'apron'), 0.74);
  }
}
