import { TileType, type Vector2 } from '@/types/game-types';
import {
  compileNativeVolumeRaster,
  type NativeVolumeProjection,
  type NativeVolumeRasterConfig,
} from '@/generation/world-study/native-volume-raster';
import type { FacilityEdit } from './facilities';
import { collectSearchReview, type SearchReview } from './search-review';
import { fillNativePolygon, solidCoverage } from '@/generation/world-study/native-terrain';
import { NativeBodyCollision } from '@/generation/world-study/native-body-collision';
import type { NativeVolumeMesh } from '@/generation/world-study/native-volume-geometry';
import type { WorldProductionRecipeV3 } from '@/generation/world-study/production-recipe';
import type { WorldProductionMap } from '@/generation/world-study/production-map';
import type { FirstPersonWorld } from '@/generation/world-study/first-person';
import type { PollutionGrade } from '@/generation/world-study/pollution-grade';

export type Source = { world: FirstPersonWorld; grade: PollutionGrade; seed: number };
export const colors = {
  spawn: '#fff2ce',
  exit: '#77e2d2',
  fuel: '#f7c367',
  loot: '#c9abf3',
  cover: '#b4c6c7',
  patrol: '#ff8777',
  paint: '#db9d75',
  mist: '#a6b9ff',
};
export type Kind = keyof typeof colors;
export const labels: Record<Kind, string> = {
  spawn: '出生点',
  exit: '撤离点',
  fuel: '薪柴',
  loot: '污染物',
  cover: '掩体',
  patrol: '巡逻',
  paint: '附地群落',
  mist: '漂浮群落',
};
export const isEnemy = (kind: Kind) => kind === 'patrol' || kind === 'paint' || kind === 'mist';
export type Pin = Vector2 & { id: string; kind: Kind; name: string; end?: Vector2 };
export const skies = { clear: '无降水', rain: '雨幕', ash: '飞灰', snow: '飘雪' };
export type Weather = import('@/generation/world-study/rift-weather').RiftWeather;
type Rect = [number, number, number, number];
interface SpatialRecord {
  attempts?: readonly import('@/generation/world-study/r100-production-map').NativeSpatialReplayAttemptTrace[];
  gates: { geometry: { metrics: { walkAreaPx2: number } } };
  positiveLandRects: Rect[];
  holes: { rects: Rect[] }[];
  automaticConstruction: { geometrySeed: number; contentSeed: number };
}
export interface Field extends Source {
  readonly surface?: import('@/generation/world-study/rift-surface').RiftSurface;
  unit: number;
  cols: number;
  rows: number;
  land: Uint8Array;
  heights: Float32Array;
  locks: Uint8Array;
  edits: readonly FacilityEdit[];
  rockHeights: Float32Array;
  rockConfig: Readonly<NativeVolumeRasterConfig>;
  walls: Uint8Array;
  reliefPolicy?: import('@/generation/world-study/rift-relief').RiftReliefPolicy;
  geometrySeed: number;
  hostUnit: number;
  volumeCols: number;
  volumeRows: number;
  sightScale: number;
  motionPeriod: number;
  meshes: readonly NativeVolumeMesh[];
  pins: Pin[];
  weather: Weather;
  // Unchanged between edits. Keep only the parts we inspect, not the large material raster.
  solids: Uint8Array;
  collision: NativeBodyCollision;
  choices: { kind: Kind; name: string }[];
  record: {
    originalLand: Uint8Array;
    margin: Float32Array;
    patrols: readonly import('@/types/map-types').EnemySpawnData[];
    searchReview?: readonly SearchReview[];
    species: readonly import('@/generation/world-study/crystal-fauna').Species[];
    core: Uint8Array;
    blocks: Uint8Array;
    meta: WorldProductionMap['metadata'];
    spatial: SpatialRecord;
    revision: number;
    watchRule?: WorldProductionRecipeV3['watchRule'];
    titan?: string;
    area: number;
    ms: number;
    notes: Map<string, string>;
  };
}

export const duties = {
  sentry: '入口哨兵',
  cache: '争夺点',
  return: '回程',
  crossing: '路口',
  outpost: '外围',
  listener: '听声',
};
const origins = { 'ground-accumulation': '地面堆积', detached: '脱落碎片', 'surface-peel': '表面剥落' };
const tiers = { safe: '安全区', contested: '争夺区', deep: '深处' };

export function fromProduction(
  source: Source,
  recipe: WorldProductionRecipeV3,
  map: WorldProductionMap,
  ms: number,
): Field {
  const { layout, native, metadata: meta } = map;
  const hunt = recipe.contentDefinition.hunt;
  if (!native?.crystalSpace || !native.crystalPopulation || !recipe.crystalFamily || !hunt)
    throw new Error('该关卡没有第一人称布局。');
  const { cols, rows, tileSize: unit, tiles } = layout.tileMap;
  const { spawnPoint, extractionPoint, contaminationPins } = layout;
  const host = native.hostTileMap.tileSize;
  const land = Uint8Array.from(tiles.flat(), (tile) => Number(tile !== TileType.VOID));
  // Probe only immutable solids here so filling in a void later can create a new path.
  const geometry = probeSolids(native.meshes, cols, rows, unit);
  const pins: Pin[] = [
    { ...spawnPoint, kind: 'spawn', id: 'spawn', name: labels.spawn },
    { ...extractionPoint.position, kind: 'exit', id: 'exit', name: labels.exit },
  ];
  const notes = new Map<string, string>();
  for (const kind of ['fuel', 'loot'] as const) {
    for (const node of kind === 'fuel' ? layout.kindlingNodes : layout.contaminantNodes) {
      const site = native.searchSites?.find((s) => s.nodeId === node.id);
      if (site)
        notes.set(
          node.id,
          [
            node.tier && tiers[node.tier],
            origins[site.sourceKind],
            site.sourceObjectId && '母体 ' + site.sourceObjectId,
          ]
            .filter(Boolean)
            .join(' · '),
        );
      pins.push({ ...node.position, id: node.id, kind, name: labels[kind] });
    }
  }
  const centre = ({ col, row }: { col: number; row: number }) => ({
    x: (col + 0.5) * unit,
    y: (row + 0.5) * unit,
  });
  const population = native.crystalPopulation;
  for (const { spawn, patrol, id, watch } of layout.enemySpawns) {
    if (watch) notes.set(id, '第 ' + (watch.group + 1) + ' 组 · ' + duties[watch.duty]);
    pins.push({
      ...centre(spawn),
      id,
      kind: 'patrol',
      name: population[id]!.name,
      end: centre(patrol.waypoints[1]!),
    });
  }
  contaminationPins.paintFloors.forEach(({ floorCol, floorRow }, i) => {
    const id = 'ENM_BING_' + String(i + 1).padStart(2, '0');
    pins.push({
      id,
      kind: 'paint',
      name: population[id]!.name,
      x: (floorCol + 0.5) * host,
      y: (floorRow + 0.5) * host,
    });
  });
  contaminationPins.corridorAabbs.forEach(({ minCol, maxCol, minRow, maxRow }, i) => {
    const id = 'ENM_DING_' + String(i + 1).padStart(2, '0');
    pins.push({
      id,
      kind: 'mist',
      name: population[id]!.name,
      x: ((minCol + maxCol + 1) * host) / 2,
      y: ((minRow + maxRow + 1) * host) / 2,
    });
  });
  const spatial = native.diagnostics.nativeSpatial as SpatialRecord;
  const core = new Uint8Array(land.length);
  fillNativePolygon(core, cols, native.definition.terrainOutline!);
  const holes = new Uint8Array(land.length);
  for (const ring of native.definition.erosion) fillNativePolygon(holes, cols, ring);
  for (let i = 0; i < core.length; i++) if (holes[i]) core[i] = 0;
  const blocks = new Uint8Array(land.length);
  for (const [x, y, w, h] of spatial.positiveLandRects) {
    for (let row = y / unit; row < (y + h) / unit; row++)
      blocks.fill(1, row * cols + x / unit, row * cols + (x + w) / unit);
  }
  return {
    ...source,
    cols,
    rows,
    unit,
    land,
    pins,
    ...geometry,
    ...(native.surface ? { surface: native.surface } : {}),
    heights: native.surface?.heights.slice() ?? new Float32Array(land.length),
    locks: new Uint8Array(land.length),
    edits: [],
    reliefPolicy: recipe.relief,
    geometrySeed: native.geometrySeed ?? spatial.automaticConstruction.geometrySeed,
    hostUnit: host,
    volumeCols: recipe.gradeDefinition.volumeCols,
    volumeRows: recipe.gradeDefinition.volumeRows,
    sightScale: (recipe.gradeDefinition.fieldSightPercent ?? 100) / 100,
    motionPeriod: native.definition.motion_period,
    rockConfig: native.raster.config,
    rockHeights: native.raster.cellHeight,
    walls: Uint8Array.from(tiles.flat(), (tile) => Number(tile === TileType.WALL)),
    choices: recipe.crystalFamily.map((s) => ({
      kind: s.kind === 'paint' ? 'paint' : s.kind === 'volume' ? 'mist' : 'patrol',
      name: s.name,
    })),
    record: {
      originalLand: land.slice(),
      margin: native.crystalSpace.margin,
      patrols: layout.enemySpawns,
      searchReview: collectSearchReview(map),
      species: recipe.crystalFamily,
      meta,
      spatial,
      core,
      blocks,
      revision: recipe.package.algorithmRevision,
      watchRule: recipe.watchRule,
      titan: hunt.titan?.name,
      area: hunt.patrol.area,
      ms,
      notes,
    },
    // Edits never mutate the frozen weather on the source surface.
    weather: native.surface?.weather
      ? structuredClone(native.surface.weather)
      : { sky: 'clear', fog: 20, light: 65, intensity: 50, wind: 10 },
  };
}

export const cell = (f: Field, p: Vector2) => Math.floor(p.y / f.unit) * f.cols + Math.floor(p.x / f.unit);
export const center = (f: Field, i: number) => ({
  x: ((i % f.cols) + 0.5) * f.unit,
  y: (Math.floor(i / f.cols) + 0.5) * f.unit,
});
export const inside = (f: Field, p: Vector2) =>
  p.x >= 0 && p.y >= 0 && p.x < f.cols * f.unit && p.y < f.rows * f.unit;
export const distance = (a: Vector2, b: Vector2) => Math.hypot(a.x - b.x, a.y - b.y);
export const limit = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

function probeSolids(meshes: Field['meshes'], cols: number, rows: number, unit: number) {
  const instances = meshes.map(({ spec }) => ({
    ...spec,
    role: spec.blocking ? ('solid' as const) : ('relief' as const),
  }));
  const tiles = Array.from({ length: rows }, () => Array<TileType>(cols).fill(TileType.FLOOR));
  const collision = new NativeBodyCollision(
    { definition: { instances }, meshes },
    { cols, rows, tileSize: unit, tiles },
  );
  const solids = new Uint8Array(cols * rows);
  for (let i = 0; i < solids.length; i++) {
    if (!collision.supports({ x: ((i % cols) + 0.5) * unit, y: (Math.floor(i / cols) + 0.5) * unit }, 10, 10))
      solids[i] = 1;
  }
  return { meshes, collision, solids };
}

export function placeRocks(base: Field, field: Field, targets: Map<number, Vector2>): Field {
  return projectRocks(base, field, targets).field;
}

// Always translate the original triangles. Keep the full projection out of
// the field and undo history. Only a trial needs it beyond this operation.
export function projectRocks(
  base: Field,
  field: Field,
  targets: Map<number, Vector2>,
): { field: Field; raster?: NativeVolumeProjection } {
  if (!targets.size) return { field };
  const meshes = field.meshes.map((current, i) => {
    const target = targets.get(current.spec.id);
    if (!target || !current.spec.blocking) return current;
    const mesh = base.meshes[i]!,
      { spec, bounds: b } = mesh;
    const dx = target.x - spec.x,
      dy = target.y - spec.y;
    if (current.spec.x === target.x && current.spec.y === target.y) return current;
    const positions = mesh.positions.slice();
    for (let k = 0; k < positions.length; k += 3) {
      positions[k] = positions[k]! + dx;
      positions[k + 1] = positions[k + 1]! + dy;
    }
    return {
      ...mesh,
      positions,
      spec: { ...spec, x: target.x, y: target.y },
      bounds: { ...b, minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy },
    };
  });
  if (meshes.every((mesh, i) => mesh === field.meshes[i])) return { field };
  const walls = solidCoverage(
    meshes.filter((m) => m.spec.blocking),
    field.cols,
    field.rows,
  );
  const raster = compileNativeVolumeRaster(meshes, field.rockConfig, true);
  const solids = probeSolids(meshes, field.cols, field.rows, field.unit);
  return { field: { ...field, walls, rockHeights: raster.cellHeight, ...solids }, raster };
}

/** The colony envelope uses a coarser grid. In an even-width volume the
 * striking point sits on the left of its visual centre. */
export function colonyArea(f: Field, p: Pin) {
  const { hostUnit: u } = f;
  const air = p.kind === 'mist',
    cols = air ? f.volumeCols : 1,
    rows = air ? f.volumeRows : 1;
  const x = Math.round(p.x / u - cols / 2) * u,
    y = Math.round(p.y / u - rows / 2) * u;
  const core = {
    x: x + (Math.floor((cols - 1) / 2) + 0.5) * u,
    y: y + (Math.floor((rows - 1) / 2) + 0.5) * u,
  };
  return { x, y, w: cols * u, h: rows * u, core };
}

/** Colony geometry snaps to the host grid in the game. Store and draw its
 * actual centre (which can differ from its combat core). */
export function snapColony(f: Field, p: Pin): Pin {
  if (p.kind !== 'paint' && p.kind !== 'mist') return p;
  const { x, y, w, h } = colonyArea(f, p);
  return { ...p, x: x + w / 2, y: y + h / 2 };
}
