import { RIFT_DISTRICTS } from '@/generated/rift-districts';
import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import { facilityParts } from '@/generation/world-study/rift-facilities';
import { createRiftRelief } from '@/generation/world-study/rift-relief';
import { buildRiftStructures, type Construction } from '@/systems/crystal/rift-structures';
import type { Registry } from './catalog';

// Inspect the standard, two-ended variant. Full tours and the map workshop
// generate the actual floor, extended porches and rotated sites per seed.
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
      sample: Pick<Construction, 'decks' | 'structures'>,
      pitch: number,
    ) => {
      // Keep both piers, the window and the wall in the same assembly.
      // This preserves their handedness, occlusion and full-length UVs.
      const roots = buildRiftStructures({ ...terrain, ...sample }, true);
      add({
        id: 'rift-sites/' + worldId + '/' + key,
        name: title,
        group: '环境',
        source: 'src/systems/crystal/rift-structures.ts',
        context: world + ' · 地图工坊 · 裂隙设施',
        roots,
        yaw: key === 'crossing' ? 0.39 : key === 'supply' ? -0.49 : 0.62,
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
        structures: [
          ...parts.walls(centre, 'x', id, 40, parts.wallLength),
          parts.roof(centre, 'x', id, 96, parts.wallLength + 16),
        ],
      },
      0.18,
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
  }
}
