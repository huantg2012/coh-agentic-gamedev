// node --import tsx tools/map-workshop/check-scenery.ts
import assert from 'node:assert/strict';
import * as T from 'three';
import { serialize } from '@/dev/map-workshop/draft';
import { fromProduction } from '@/dev/map-workshop/model';
import { buildScenery } from '@/dev/map-workshop/scenery';
import { referenceLight } from '@/dev/map-workshop/survey';
import { keeperEyeHeight, searchTargetHeight } from '@/config/rift-distance';
import { floorHeight, surfaceRay } from '@/generation/world-study/rift-surface';
import { executeRiftGeneration } from '@/generation/rift-generation-execute';
import { hydrateRiftGeneration } from '@/generation/rift-generation-protocol';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { forestPressure } from '@/generation/world-study/crystal-space';

for (const world of ['crystal-fibre', 'cinder-ridge', 'ruptured-film'] as const) {
  const source = { world, grade: 'low' as const, seed: 156 };
  const generation = createR100ProductionRecipe(world, source.seed, source.grade);
  const wire = executeRiftGeneration({ kind: 'departure', generation });
  const { world: map } = hydrateRiftGeneration(wire);
  const field = fromProduction(source, generation, map!, wire.generationMs);
  const text = JSON.stringify(serialize(field));
  const stage = new T.Scene();
  const fixture = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  stage.add(fixture);
  let released = false;
  fixture.geometry.addEventListener('dispose', () => {
    released = true;
  });
  const scene = buildScenery(wire, text);
  stage.add(scene.root);
  const {
    spawnPoint: spawn,
    extractionPoint: { position: exit },
  } = map!.layout;
  for (const p of [spawn, exit, { x: -1, y: -1 }]) {
    const edge = scene.update(new T.Vector3(p.x, 24, p.y), 0.2, field.weather);
    assert.equal(edge, forestPressure(map!.native!.crystalSpace!, p.x, p.y));
  }

  const surface = map!.native!.surface!;
  const sites = map!.native!.searchSites!;
  assert(sites.length > 1);
  const here = (p: { x: number; y: number }) => {
    const eye = new T.Vector3(p.x, floorHeight(surface, p.x, p.y) + keeperEyeHeight, p.y);
    scene.update(eye, 0, field.weather, { light: referenceLight(p, field.sightScale), layer: 0 });
  };
  for (const { nodeId, position: p } of [...sites, { nodeId: 'exit', position: exit }]) {
    const group = scene.root.getObjectByName(nodeId)!;
    assert(group?.isObject3D, 'Unbuilt ' + nodeId);
    assert.deepEqual(group.position.toArray(), [p.x, floorHeight(surface, p.x, p.y), p.y]);
    here(p);
    assert(group.visible, 'Standing on ' + nodeId);
    const far = Math.hypot(p.x - spawn.x, p.y - spawn.y) > 400 ? spawn : exit;
    if (Math.hypot(p.x - far.x, p.y - far.y) > 400) {
      here(far);
      assert(!group.visible, 'Distant glow at ' + nodeId);
    }
  }
  let occluded = 0;
  for (const { nodeId, position: p } of sites) {
    for (const dx of [-64, 0, 64])
      for (const dy of [-64, 0, 64]) {
        const point = { x: p.x + dx, y: p.y + dy };
        if (
          !field.collision.supports(point, 10, 10) ||
          surfaceRay(surface, point, p, 0, 0, keeperEyeHeight, searchTargetHeight)
        )
          continue;
        here(point);
        assert(!scene.root.getObjectByName(nodeId)!.visible, 'Glow leaked through terrain at ' + nodeId);
        occluded++;
      }
  }
  assert(occluded, 'Missing a close occluded pile in ' + world);
  scene.update(new T.Vector3(exit.x, 120, exit.y), 0.2, field.weather);
  assert(
    sites.every((p) => scene.root.getObjectByName(p.nodeId)?.visible),
    'Return to survey',
  );
  console.log(world, sites.length, '处物资和撤离标志，遮挡检查', occluded);

  // Traverse invisible instances too. The materials share maps within a
  // world. A repeated close must neither leak them nor dispose them twice.
  const freed = new Map<string, number>();
  function track(o: { uuid: string; addEventListener(type: 'dispose', fn: () => void): void }) {
    if (freed.has(o.uuid)) return;
    freed.set(o.uuid, 0);
    o.addEventListener('dispose', () => freed.set(o.uuid, freed.get(o.uuid)! + 1));
  }
  let batches = 0,
    textures = 0;
  scene.root.traverse((o) => {
    if (o instanceof T.InstancedMesh) {
      track(o);
      batches++;
    }
    if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line || o instanceof T.Sprite))
      return;
    if (!(o instanceof T.Sprite)) track(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      track(m);
      for (const v of Object.values(m))
        if (v instanceof T.Texture) {
          track(v);
          textures++;
        }
    }
  });
  assert(freed.size > 30);
  if (world === 'cinder-ridge') assert(textures > 0);
  scene.dispose();
  scene.dispose();
  assert(!released);
  assert.equal(stage.children.length, 1);
  assert.equal(scene.root.children.length, 0);
  assert.equal(scene.root.parent, null);
  for (const [id, count] of freed) assert.equal(count, 1, id);
  assert.equal(JSON.stringify(serialize(field)), text);
  assert.equal(wire.layout.walkableMask, null);
  fixture.geometry.dispose();
  fixture.material.dispose();
  console.log(world, '实景布置资源释放', freed.size, '实例批次', batches);
}
