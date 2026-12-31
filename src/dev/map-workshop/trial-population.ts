import type { ContaminationForm } from '@/generation/contamination-draw';
import type { GeneratedRiftLayout } from '@/generation/types';
import type { Species } from '@/generation/world-study/crystal-fauna';
import type { WorldProductionRecipeV3 } from '@/generation/world-study/production-recipe';
import type { R100NativeWorldData } from '@/generation/world-study/r100-native-data';
import type { MasterPollution } from '@/generation/world-study/r100-pollution';
import { crystalFloors } from '@/systems/rift-host-manifest';
import { TileGrid } from '@/systems/tile-grid';
import { TileType, type Vector2 } from '@/types/game-types';
import type { EnemySpawnData, TileMapData } from '@/types/map-types';
import { colonyArea, isEnemy, type Field, type Pin } from './model';

// The host grid is coarser than the walking grid. The whole tile has to rest
// on a real floor, just as in createMasterPollution.
function hostFloor(grid: TileGrid, template: TileMapData): TileMapData {
  const scale = template.tileSize / grid.tileSize;
  const tiles = template.tiles.map((row, y) =>
    row.map((_, x) => {
      for (let j = 0; j < scale; j++)
        for (let i = 0; i < scale; i++)
          if (!grid.isWalkable(x * scale + i, y * scale + j)) return TileType.VOID;
      return TileType.FLOOR;
    }),
  );
  return { ...template, tiles };
}

export function trialPopulation(
  field: Field,
  recipe: WorldProductionRecipeV3,
  layout: GeneratedRiftLayout,
  native: R100NativeWorldData,
  grid: TileGrid,
  floorChanged: boolean,
) {
  const family = recipe.crystalFamily!;
  const population: Record<string, Species> = Object.create(null);
  function assign(pin: Pin, id: string) {
    const species = family.find((s) => s.name === pin.name);
    if (!species || population[id]) throw new Error('群落名称或编号冲突，请检查 ' + pin.id);
    return (population[id] = species);
  }
  const tile = (point: Vector2) => ({
    col: Math.floor(point.x / field.unit),
    row: Math.floor(point.y / field.unit),
  });
  const original = layout.enemySpawns;
  let nextGroup = Math.max(-1, ...original.map((e) => e.watch?.group ?? -1)) + 1;
  const enemies = field.pins.filter((pin) => isEnemy(pin.kind));
  const enemySpawns = enemies
    .filter((pin) => pin.kind === 'patrol')
    .map((pin): EnemySpawnData => {
      const existing = original.find((e) => e.id === pin.id);
      const base = existing ?? original.find((e) => e.type === 'infiltrator');
      if (!base?.form) throw new Error('该底图缺少巡逻规则。');
      const species = assign(pin, pin.id);
      const spawn = tile(pin),
        end = tile(pin.end!);
      const b = base.patrol.waypoints[1]!;
      const changed =
        !existing ||
        spawn.col !== base.spawn.col ||
        spawn.row !== base.spawn.row ||
        b.col !== end.col ||
        b.row !== end.row;
      return {
        ...base,
        id: pin.id,
        spawn,
        form: { ...base.form, substrate: species.substrate },
        watch: existing ? existing.watch : { group: nextGroup++, duty: 'outpost', formation: 'single' },
        facing: changed
          ? (360 + (Math.atan2(end.row - spawn.row, end.col - spawn.col) * 180) / Math.PI) % 360
          : base.facing,
        patrol: changed ? { ...base.patrol, waypoints: [spawn, end] } : base.patrol,
      };
    });
  const hostTileMap = floorChanged ? hostFloor(grid, native.hostTileMap) : native.hostTileMap;
  const host = new TileGrid(hostTileMap);
  const size = host.tileSize,
    area = size * size;
  const cells = new Map<number, Vector2>();
  const forms: ContaminationForm[] = [];
  // Gameplay IDs for ground and air colonies are sequential and independent
  // of the editor's stable IDs. Always re-index after a deletion.
  const paintFloors = enemies
    .filter((pin) => pin.kind === 'paint')
    .map((pin, i) => {
      const species = assign(pin, 'ENM_BING_' + String(i + 1).padStart(2, '0'));
      const floorCol = Math.floor(pin.x / size),
        floorRow = Math.floor(pin.y / size);
      if (!host.isWalkable(floorCol, floorRow))
        throw new Error(pin.name + '（' + pin.id + '）需要一整格 32 × 32 的空地。');
      for (const { col, row } of crystalFloors(floorCol, floorRow, host))
        cells.set(row * host.cols + col, { x: (col + 0.5) * size, y: (row + 0.5) * size });
      forms.push({
        ...native.pollution.forms.find((f) => f.portfolio === 'bing')!,
        substrate: species.substrate,
      });
      return { floorCol, floorRow, onGreedy: false, throatScore: 0 };
    });
  const { volumeCols: w, volumeRows: h } = recipe.gradeDefinition;
  const volumes = enemies
    .filter((pin) => pin.kind === 'mist')
    .map((pin, i) => {
      const species = assign(pin, 'ENM_DING_' + String(i + 1).padStart(2, '0'));
      const bounds = colonyArea(field, pin);
      const minCol = bounds.x / size,
        minRow = bounds.y / size;
      for (let y = minRow; y < minRow + h; y++)
        for (let x = minCol; x < minCol + w; x++)
          if (!host.isWalkable(x, y))
            throw new Error(
              pin.name + '（' + pin.id + '）需要 ' + w * size + ' × ' + h * size + ' 的连续空地。',
            );
      forms.push({
        ...native.pollution.forms.find((f) => f.portfolio === 'ding')!,
        substrate: species.substrate,
      });
      return {
        minCol,
        minRow,
        maxCol: minCol + w - 1,
        maxRow: minRow + h - 1,
        coreCol: minCol + Math.floor((w - 1) / 2),
        coreRow: minRow + Math.floor((h - 1) / 2),
      };
    });
  const pollution: MasterPollution = {
    hostTileMap,
    forms,
    pins: { wallEdges: [], paintFloors, corridorAabbs: volumes },
    paintCells: [...cells.values()],
    paintAreaPx: cells.size * area,
    volumes,
    volumeAreaPx: volumes.length * w * h * area,
    // No generated safe-route guarantee applies to a hand-edited map.
    safeRoute: [],
  };
  return { enemySpawns, population, pollution };
}
