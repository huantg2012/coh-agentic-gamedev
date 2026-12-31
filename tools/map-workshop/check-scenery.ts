// node --import tsx tools/map-workshop/check-scenery.ts
import assert from 'node:assert/strict';
import * as T from 'three';
import { serialize } from '@/dev/map-workshop/draft';
import { fromProduction } from '@/dev/map-workshop/model';
import { buildScenery } from '@/dev/map-workshop/scenery';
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
    if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line)) return;
    track(o.geometry);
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
