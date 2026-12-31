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
    const labels: Record<string, string> = {
      wall: '实墙',
      post: '端柱',
      cover: '低窗台',
      roof: '屋面',
      supply: '围挡',
      'rift/thresholds': '发光嵌件',
      'rift/crossing': '桥面',
      'rift/cargo': '载物与绑缚',
    };
    const show = (
      key: string,
      title: string,
      sample: Pick<Construction, 'decks' | 'structures'>,
      pitch: number,
    ) => {
      // Reuse the field builder, keeping each assembly selectable in the
      // parts list without adding draw calls to the entire level.
      const roots = sample.decks.length
        ? buildRiftStructures({ ...terrain, ...sample })
        : sample.structures.flatMap((part, i) => {
            const pieces = buildRiftStructures(
              { ...terrain, decks: [], structures: [part] },
              part.kind === 'supply',
            );
            for (const mesh of pieces) {
              if (mesh.name === 'rift/facilities')
                mesh.name = labels[part.kind] + (part.kind === 'post' ? ' ' + (i - 1) : '');
            }
            return pieces;
          });
      for (const mesh of roots)
        mesh.name = labels[mesh.name] ?? (mesh.name === 'rift/facilities' ? '桥台与栏杆' : mesh.name);
      add({
        id: 'rift-sites/' + worldId + '/' + key,
        name: title,
        group: '环境',
        source: 'src/systems/crystal/rift-structures.ts',
        context: world + ' · 地图工坊 · 裂隙设施',
        roots,
        yaw: 0.68,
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
