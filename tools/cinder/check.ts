// Run with npm run check:cinder. No browser, recovery slot or network.
import assert from 'node:assert/strict';
import { terrainLift } from '@/systems/crystal/terrain-drape';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { archiveFile } from '../creature-art/budget.mjs';
import { readModels } from '../crystal/read-models.mjs';
import { modelFiles, source, fieldFile } from '@/systems/crystal/models';
import { remnant, glowTexture } from '@/systems/crystal/actors';
import { keeperEyeHeight } from '@/systems/crystal/equipment';
import { validFamily, kilnSpecies } from '@/generation/world-study/crystal-fauna';
import { CINDER_FAUNA } from '@/generated/cinder-fauna';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { forestMargin } from '@/generation/world-study/crystal-space';
import { createR100AutomaticRecipe, createR100DistrictRecipe, createR100ProductionRecipe, validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { raiseKilns } from '@/systems/cinder/ridge';
import { nest } from '@/systems/cinder/landmarks';

const origin = 'cinder-ridge';
const grades = ['low', 'medium', 'severe'] as const;
const old = JSON.parse(readFileSync(new URL('./fixtures/pre-kilns.json', import.meta.url), 'utf8'));
assert(validR100ProductionRecipe(old) && old.enemyAppearance && !old.crystalView);
const prior = createR100ProductionMap(old);
assert(!prior.native?.crystalSpace);
assert.equal(generatedRiftIdentity(prior.layout, old, prior).signature, '0793ed09');
assert(validFamily(CINDER_FAUNA, origin) && !validFamily(CRYSTAL_FAUNA, origin));
assert(!validFamily(CINDER_FAUNA) && validFamily(CRYSTAL_FAUNA));
console.log('Prior expedition restored unchanged · 0793ed09');

const models = await readModels(modelFiles, origin);
const texture = glowTexture();
const clay = Object.fromEntries(modelFiles.map((id) => [id, fieldFile(id, origin)]));
for (const [id, path] of Object.entries(clay)) {
  if (['lantern', 'arms'].includes(id)) {
    assert(path.startsWith('crystal/'));
    continue;
  }
  assert(readFileSync('public/' + path).equals(readFileSync(archiveFile(path))));
}
for (const actor of ['bearer', 'choir'] as const) {
  const { root, clips } = source(models, actor);
  assert.deepEqual(clips.map((c) => c.name).sort(), ['Idle', 'Recover', 'Strike', 'Walk', 'Windup']);
  for (const joint of ['Eye', 'FootL', 'FootR', 'Mask']) assert(root.getObjectByName(joint));
}

function checkRidge(grade: (typeof grades)[number], revision: 14 | 15 | 16) {
  const recipe = revision === 16 ? createR100ProductionRecipe(origin, 92, grade)
    : revision === 15 ? createR100DistrictRecipe(origin, 92, grade)
    : createR100AutomaticRecipe(origin, 92, grade, true, true);
  assert.equal(recipe.package.algorithmRevision, revision);
  assert.equal(recipe.crystalView, 'first-person-v3');
  assert(validR100ProductionRecipe(recipe));
  assert(!validR100ProductionRecipe({ ...recipe, crystalView: 'first-person-v2' }));
  assert(!validR100ProductionRecipe({ ...recipe, crystalFamily: CRYSTAL_FAUNA }));
  assert(!validR100ProductionRecipe({ ...recipe, enemyAppearance: old.enemyAppearance }));
  const trip = createR100ProductionMap(recipe);
  const { native, layout } = trip;
  assert(native?.crystalSpace && native.crystalPopulation);
  assert.equal(!!native.surface, revision >= 15);
  assert.equal(!!native.surface?.weather?.cycle, revision === 16);
  const population = native.crystalPopulation;
  assert.equal(Object.keys(population).length, layout.contaminationDraw.forms.length);
  for (const row of Object.values(population)) assert(kilnSpecies(row));
  assert(layout.enemySpawns.every((e) => e.form?.substrate === population[e.id]!.substrate));
  if (grade === 'severe') assert.equal(new Set(Object.values(population).map((e) => e.name)).size, 10);
  for (const actor of CINDER_FAUNA.filter((e) => ['human', 'animal'].includes(e.kind))) {
    const { root } = remnant(models, actor.id, texture, parseInt(actor.crystal, 16), grade);
    const on: string[] = [];
    root.traverse((o) => {
      if (o.userData.ashGrade) on.push(o.userData.ashGrade);
      if (/^Crystal(Low|Medium|Severe)$/.test(o.name)) on.push(o.name.slice(7).toLowerCase());
    });
    assert.deepEqual(on, [grade], actor.name);
  }
  const collision = nativeBodyCollision(native, layout);
  for (const p of [layout.spawnPoint, layout.extractionPoint.position]) assert(collision.supports(p, 10, 10));
  const stage = new T.Scene(),
    world = hydrateR100MasterWorld(native, layout);
  const bank = raiseKilns(stage, world);
  const tick = (t: number) => bank.update(layout.spawnPoint.x, layout.spawnPoint.y, t, true);
  tick(0);
  stage.updateMatrixWorld();
  const parts = (name: string) =>
    stage.children.filter((m): m is T.Mesh => m instanceof T.Mesh && m.name === 'kilns/' + name);
  assert.equal(parts('shoulder').length, world.meshes.filter((m) => m.spec.blocking).length);
  const flues = parts('flue');
  assert.equal(flues.length, native.crystalSpace.hollows.length);
  const currents = stage.children.filter(
    (m): m is T.Points => m instanceof T.Points && m.name === 'kilns/rising-ash',
  );
  assert.equal(currents.length, flues.length);
  assert.equal(parts('clinker').length, flues.length);
  let seams = 0;
  for (const [i, h] of native.crystalSpace.hollows.entries()) {
    const g = flues[i]!.geometry;
    const p = g.getAttribute('position');
    const source = currents[i]!.geometry.getAttribute('sourceXZ');
    // Even a long, narrow void must lift its ash at the perimeter, not
    // at the average radius. Test the start of each strand in world space.
    for (let j = 0; j < source.count; j++) {
      const [x, z, X, Z] = h.edges[j % h.edges.length]!;
      const u = h.x + source.getX(j),
        v = h.z + source.getY(j);
      const run = Math.hypot(X - x, Z - z);
      const onto = ((u - x) * (X - x) + (v - z) * (Z - z)) / run;
      const offset = ((u - x) * (Z - z) - (v - z) * (X - x)) / run;
      assert(onto >= -0.001 && onto <= run + 0.001 && offset > 0.59 && offset < 5.91);
    }
    const rim = new Set<string>();
    for (let j = 0; j < p.count; j++) {
      rim.add([p.getX(j), p.getY(j), p.getZ(j)].join());
    }
    // The camera strip and the foot must agree with the original directed
    // boundary. A round approximation would admit false lines of sight.
    for (const [x, z] of h.edges) {
      for (const y of [0, 29, 32]) assert(rim.has([x, Math.fround(y + terrainLift(native.surface,x,z)), z].join()), 'Hollow boundary lost');
      seams++;
    }
  }
  // No new invisible barriers or false corridors under atmospheric scenery.
  const point = new T.Vector3();
  for (const family of ['bottle', 'ruin', 'arches', 'headstock', 'scarp', 'chimneys', 'skip', 'wire']) {
    let min = Infinity;
    const list = parts(family);
    assert(list.length, family);
    for (const m of list) {
      const p = m.geometry.getAttribute('position');
      for (let j = 0; j < p.count; j++) {
        point.fromBufferAttribute(p, j).applyMatrix4(m.matrixWorld);
        const height = point.y - terrainLift(native.surface, point.x, point.z);
        if (height > keeperEyeHeight || height < -0.1) continue;
        min = Math.min(min, -forestMargin(native.crystalSpace, point.x, point.z));
      }
    }
    assert(min > 0, family + ' enters the walking surface by ' + -min);
  }
  const bucket = parts('skip')[0]!;
  const before = bucket.matrix.clone();
  tick(2);
  assert(!bucket.matrix.equals(before));
  assert.equal(native.searchSites?.length, layout.kindlingNodes.length + layout.contaminantNodes.length);
  const forms = new Set<string>();
  for (const { position, nodeId } of native.searchSites!) {
    const site = {
      id: nodeId,
      position,
      visibility: 1,
      collected: false,
      progress: 0,
      targeted: false,
      searching: false,
    };
    const piece = nest(site, texture);
    const core = piece.root.children.find((c) => c.userData.gear === 'cold-seam')!;
    forms.add(piece.root.userData.kilnForm);
    for (const [progress, collected] of [
      [0, false],
      [0.8, false],
      [0, false],
      [1, true],
      [0, true],
    ] as const) {
      piece.update({ ...site, progress, collected }, 2.4 + progress);
      assert.equal(core.visible, !collected);
      assert.deepEqual(piece.root.position.toArray(), [position.x, 0, position.y]);
    }
  }
  assert.equal(forms.size, 2);
  console.log(
    revision, grade,
    generatedRiftIdentity(layout, recipe, trip).signature,
    flues.length,
    'flues',
    seams,
    'edges',
    native.searchSites!.length,
    'search sites',
  );
}
for (const revision of [14, 15, 16] as const) for (const grade of grades) checkRidge(grade, revision);
