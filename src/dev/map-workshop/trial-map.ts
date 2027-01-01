import { measureOutline } from '@/generation/outline-mask';
import { hydrateRiftGeneration, type RiftGenerationWire } from '@/generation/rift-generation-protocol';
import type { GeneratedRiftLayout } from '@/generation/types';
import { growCrystalSpace } from '@/generation/world-study/crystal-space';
import { NativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { inspect } from './terrain';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { SearchSitePlanner } from '@/generation/world-study/search-site-placement';
import { TileGrid } from '@/systems/tile-grid';
import { type Vector2 } from '@/types/game-types';
import { readDraft } from './draft';
import { cell, fromProduction, type Field } from './model';
import { trialPopulation } from './trial-population';
import type { TrialStart } from './trial';

const point = ({ x, y }: Vector2) => ({ x, y });

function geometry(
  base: Field,
  field: Field,
  source: GeneratedRiftLayout,
  tileMap: GeneratedRiftLayout['tileMap'],
) {
  const { cols, rows, land } = field;
  const changedLand = land.some((v, i) => v !== base.land[i]);
  let moved = false;
  const meshes = field.meshes.map((mesh, i) => {
    const original = base.meshes[i]!;
    const dx = mesh.spec.x - original.spec.x,
      dy = mesh.spec.y - original.spec.y;
    if (!dx && !dy) return original;
    moved = true;
    return { ...mesh, joints: original.joints.map((j) => ({ ...j, x: j.x + dx, y: j.y + dy })) };
  });
  const walls = field.walls;
  const outline = { ...source.ruins.outline, tileMap, land, metrics: measureOutline(land, cols, rows) };
  const ruins = { ...source.ruins, tileMap, outline, walls };
  return { changedLand, moved, meshes, ruins };
}

// Compile only the editable layers of one structured clone. The generation
// receipt and recipe identify the source, never an admissible saved departure.
export function compileTrial(wire: RiftGenerationWire, text: string, entry?: TrialStart) {
  if (entry?.look !== undefined) {
    const view = entry.look;
    if (!view || !Number.isFinite(view.yaw) || Math.abs(view.yaw) > Math.PI ||
        !Number.isFinite(view.pitch) || Math.abs(view.pitch) > Math.PI / 2)
      throw new Error('试玩起始视角无效，请重新选择观察位置。');
  }
  const { world, layout: original } = hydrateRiftGeneration(wire);
  const recipe = wire.identity.generation;
  const draft = readDraft(text);
  const { source } = draft;
  const native = world?.native;
  if (
    !world ||
    !native?.surface ||
    !native.crystalSpace ||
    recipe?.version !== 3 ||
    !recipe.crystalView ||
    !recipe.searchSitePolicy ||
    recipe.requestedSeed !== source.seed ||
    recipe.nativeDefinition.grade !== source.grade ||
    recipe.nativeDefinition.profile !== source.world
  )
    throw new Error('试玩需要与草案匹配的第一人称底图，请重新生成或导入草案。');

  const base = fromProduction(source, recipe, world, wire.generationMs);
  // Restoration already projected the translated triangles. The joint offsets
  // added by geometry() below are independent of this projection.
  const { field, raster = native.raster } = draft.restoreForTrial(base);
  const { pins, land } = field;
  const spawnPoint = point(pins.find((p) => p.kind === 'spawn')!);
  const exit = point(pins.find((p) => p.kind === 'exit')!);
  const invalid = pins.find((p) => !land[cell(field, p)] || (p.end && !land[cell(field, p.end)]));
  if (invalid) throw new Error(invalid.name + '（' + invalid.id + '）悬空，请移回地面。');
  if (field.meshes.some((m) => m.spec.blocking && !land[cell(field, m.spec)]))
    throw new Error('岩体悬空，请补齐地面或移动岩体。');

  const check = inspect(field);
  const { tiles: tileMap, districts } = check;
  const issue = check.issues[0];
  const at = (p: Vector2) => '（X ' + Math.round(p.x) + '，Y ' + Math.round(p.y) + '）';
  if (issue) throw new Error(issue.name + at(issue) + '。请移动设施或调整地面。');
  const conflict = pins.find((p) => check.patrolConflicts.has(p.id));
  if (conflict) throw new Error('多名巡逻守卫在同一格出发' + at(conflict) + '。请移开重叠的起点。');
  const bad = pins.find((p) => check.invalid.has(p.id));
  if (bad)
    throw new Error(
      bad.name +
        at(bad) +
        (bad.end
          ? ' 的巡逻线无法走通。'
          : bad.kind === 'paint' || bad.kind === 'mist'
            ? ' 的占地或核心通道不足。'
            : bad.kind === 'cover'
              ? ' 的底面悬空或与岩体、设施、其他掩体重叠。'
              : ' 缺少可达的落脚空间。'),
    );
  if (!check.route.length) throw new Error('出生点无法到达撤离点' + at(exit) + '。请修复通道。');
  const { changedLand, moved, meshes, ruins } = geometry(base, field, original, tileMap);
  const surface = { ...check.surface!, districts: districts! };
  const grid = new TileGrid(tileMap, surface);
  const { enemySpawns, population, pollution } = trialPopulation(
    field,
    recipe,
    native,
    new TileGrid(tileMap),
    moved || changedLand,
  );
  const plan: GeneratedRiftLayout = {
    ...original,
    tileMap,
    walkableMask: grid,
    ruins,
    spawnPoint,
    extractionPoint: { ...original.extractionPoint, position: exit },
    kindlingNodes: pins
      .filter((p) => p.kind === 'fuel')
      .map((p) => ({
        ...(original.kindlingNodes.find((n) => n.id === p.id) ?? {
          tier: 'contested' as const,
          value: recipe.contentDefinition.kindling_contested_value,
        }),
        id: p.id,
        position: point(p),
      })),
    contaminantNodes: pins
      .filter((p) => p.kind === 'loot')
      .map((p) => ({
        ...(original.contaminantNodes.find((n) => n.id === p.id) ?? { tier: 'contested' as const }),
        id: p.id,
        position: point(p),
      })),
    enemySpawns,
    contaminationPins: pollution.pins,
    contaminationDraw: {
      ...original.contaminationDraw,
      forms: [...enemySpawns.map((e) => e.form!), ...pollution.forms],
    },
  };
  // Land already includes the game's outer trail. Never grow it a second time.
  const crystalSpace = changedLand
    ? { ...growCrystalSpace(plan, false).space, expanded: native.crystalSpace.expanded }
    : native.crystalSpace;
  if (crystalSpace.margin.some((v) => !Number.isFinite(v)))
    throw new Error('请在地图边缘保留与外界连通的空白。');
  const sample = { ...native.sample, spawn: spawnPoint, exit };
  if (changedLand) {
    sample.land = new Uint8Array(sample.land.length);
    const scale = sample.tileSize / field.unit;
    for (let i = 0; i < land.length; i++)
      if (land[i])
        sample.land[Math.floor(i / field.cols / scale) * sample.cols + Math.floor((i % field.cols) / scale)] =
          1;
  }
  const instances = native.definition.instances.map((instance) => ({
    ...instance,
    ...point(meshes.find((m) => m.spec.id === instance.id)!.spec),
  }));
  const definition = {
    ...native.definition,
    instances,
    spawn_x: spawnPoint.x,
    spawn_y: spawnPoint.y,
    exit_x: exit.x,
    exit_y: exit.y,
  };
  const layout = plan;
  const body = new NativeBodyCollision({ definition, meshes, surface }, tileMap);
  // Keep the original spawn as the route and scenery anchor. Validate the
  // temporary player against the compiled floor, including the requested deck.
  if (
    entry &&
    (!body.supports(entry, 10, 10) ||
      !validSurfaceLayer(surface, entry, entry.layer) ||
      !check.accessible(entry, entry.layer))
  )
    throw new Error('临时试玩起点' + at(entry) + '在所选楼层没有可达的落脚空间。');
  for (const p of pins) {
    if (p.kind !== 'spawn' && p.kind !== 'exit') continue;
    if (!body.supports(p, 10, 10) || !validSurfaceLayer(surface, p, 0))
      throw new Error(p.name + '没有足够的落脚空间，请移到开阔地面。');
  }
  const { hostTileMap } = pollution;
  const trial = {
    ...native,
    definition,
    meshes,
    raster,
    sample,
    surface,
    crystalSpace,
    crystalPopulation: population,
    hostTileMap,
    pollution,
    diagnostics: { workshop: true },
  };
  // Recompute search anchors against the new triangles and voids before
  // installing nodes. Full hydration in prepareCrystal validates every anchor.
  const empty = hydrateR100MasterWorld(
    { ...trial, searchSites: [] },
    { ...layout, kindlingNodes: [], contaminantNodes: [] },
  );
  const planner = new SearchSitePlanner(empty, recipe.searchSitePolicy);
  const searchSites = [...layout.kindlingNodes, ...layout.contaminantNodes].map((n) =>
    planner.placement(n.id, n.position),
  );
  const map = {
    ...world,
    sample,
    layout,
    hostTileMap,
    native: { ...trial, searchSites },
    metadata: { ...world.metadata, signature: 'workshop:' + world.metadata.signature },
  };
  return { recipe, map, entry };
}
