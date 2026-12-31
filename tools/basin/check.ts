// Offline checks of the admitted walking surface and the installed art.
// Each recipe is freshly generated. Nothing reads or writes a player profile.
import assert from 'node:assert/strict';
import { terrainLift } from '@/systems/crystal/terrain-drape';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { BASIN_FAUNA } from '@/generated/basin-fauna';
import { CINDER_FAUNA } from '@/generated/cinder-fauna';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { validFamily, basinSpecies } from '@/generation/world-study/crystal-fauna';
import { forestMargin } from '@/generation/world-study/crystal-space';
import { createR100AutomaticRecipe, createR100DistrictRecipe, createR100ProductionRecipe, validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { raiseBasin } from '@/systems/basin/basin';
import { reliquary, lantern } from '@/systems/basin/landmarks';
import { modelFiles, source, fieldFile } from '@/systems/crystal/models';
import { keeperEyeHeight } from '@/systems/crystal/equipment';
import { remnant, glowTexture } from '@/systems/crystal/actors';
import { colonyShell } from '@/systems/crystal/colony-shell';
import { archiveFile } from '../creature-art/budget.mjs';
import { readModels } from '../crystal/read-models.mjs';
const id = 'ruptured-film';
const hashes = { low: '207c0e75', medium: 'ea0ee335', severe: 'dc50c5f8' };
const grades = ['low', 'medium', 'severe'] as const;
const old = JSON.parse(readFileSync(new URL('./fixtures/pre-basin.json', import.meta.url), 'utf8'));
assert(validR100ProductionRecipe(old) && old.enemyAppearance && !old.crystalView);
const prior = createR100ProductionMap(old);
assert(!prior.native?.crystalSpace);
assert.equal(generatedRiftIdentity(prior.layout, old, prior).signature, '9095e6d0');
assert(
  validFamily(BASIN_FAUNA, id) && !validFamily(BASIN_FAUNA) && !validFamily(BASIN_FAUNA, 'cinder-ridge'),
);
for (const other of [CINDER_FAUNA, CRYSTAL_FAUNA]) assert(!validFamily(other, id));
console.log('Restored original 2D trip · 9095e6d0');
const models = await readModels(modelFiles, id);
const texture = glowTexture();
for (const slot of modelFiles) {
  const path = fieldFile(slot, id);
  if (slot === 'lantern' || slot === 'arms') {
    assert.equal(path, fieldFile(slot));
    continue;
  }
  assert(path.startsWith('basin/'));
  const archived = readFileSync(archiveFile(path));
  assert(archived.equals(readFileSync('public/' + path)));
  const { root, clips } = source(models, slot);
  if (slot === 'remnants') {
    for (const k of ['LoomPincerL', 'LoomPincerR', 'HoundTail', 'HoundTip', 'HoundFoot3', 'LoomFoot7'])
      assert(root.getObjectByName(k), k);
  } else {
    assert.deepEqual(clips.map((x) => x.name).sort(), ['Idle', 'Recover', 'Strike', 'Walk', 'Windup']);
    for (const k of ['Eye', 'Mask', 'PalmL', 'FootR', 'FootL']) assert(root.getObjectByName(k), k);
  }
}
function verify(grade: (typeof grades)[number], seed: number, revision: 14 | 15 | 16) {
  const recipe = revision === 16 ? createR100ProductionRecipe(id, seed, grade)
    : revision === 15 ? createR100DistrictRecipe(id, seed, grade)
    : createR100AutomaticRecipe(id, seed, grade, true, true);
  assert.equal(recipe.package.algorithmRevision, revision);
  assert.equal(recipe.crystalView, 'first-person-v4');
  assert(validR100ProductionRecipe(recipe));
  for (const change of [
    { crystalView: 'first-person-v3' },
    { crystalFamily: CINDER_FAUNA },
    { enemyAppearance: old.enemyAppearance },
  ]) {
    assert(!validR100ProductionRecipe({ ...recipe, ...change }));
  }
  const trip = createR100ProductionMap(recipe),
    { layout, native, metadata } = trip;
  assert.equal(metadata.requestedSeed, seed);
  const identity = generatedRiftIdentity(layout, recipe, trip).signature;
  if (seed === 156) {
    assert.equal(layout.enemySpawns.length, recipe.contentDefinition.hunt!.patrol.patrols);
  }
  if (seed === 156 && revision === 14) {
    // Keep the historical encounter roster and layout signatures pinned.
    const frozen = createR100AutomaticRecipe(id, seed, grade, true);
    const oldMap = createR100ProductionMap(frozen);
    assert.equal(oldMap.metadata.effectiveSeed, grade === 'medium' ? 1994243856 : 156);
    assert.equal(generatedRiftIdentity(oldMap.layout, frozen, oldMap).signature, hashes[grade]);
  }
  assert(native?.crystalSpace && native.crystalPopulation && native.searchSites);
  assert.equal(!!native.surface, revision >= 15);
  assert.equal(!!native.surface?.weather?.cycle, revision === 16);
  const population = native.crystalPopulation;
  assert.equal(Object.keys(population).length, layout.contaminationDraw.forms.length);
  assert(Object.values(population).every(basinSpecies));
  assert(layout.enemySpawns.every((o) => o.form?.substrate === population[o.id]?.substrate));
  if (grade === 'severe' && seed === 156)
    assert.equal(new Set(Object.values(population).map((row) => row.id)).size, 10);
  for (const row of BASIN_FAUNA) {
    if (row.kind === 'paint' || row.kind === 'volume') {
      const g = colonyShell(row, grade);
      for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite), row.name);
      assert(g.attributes.anchor && g.attributes.position.count > 100);
      g.dispose();
    } else {
      const body = remnant(models, row.id, texture, parseInt(row.crystal, 16), grade);
      const present: string[] = [];
      body.root.traverse((o) => {
        if (o.userData.basinGrade) present.push(o.userData.basinGrade);
        if (/^Crystal(Low|Medium|Severe)$/.test(o.name)) present.push(o.name.slice(7).toLowerCase());
      });
      assert.deepEqual(present, [grade], row.name);
    }
  }
  const collision = nativeBodyCollision(native, layout);
  for (const p of [layout.spawnPoint, layout.extractionPoint.position]) assert(collision.supports(p, 10, 10));
  const stage = new T.Scene(),
    world = hydrateR100MasterWorld(native, layout);
  const field = raiseBasin(stage, world);
  const tick = (t: number) => field.update(layout.spawnPoint.x, layout.spawnPoint.y, t, true);
  tick(0);
  stage.updateMatrixWorld(true);
  assert.equal(
    stage.getObjectsByProperty('name', 'basin/reef').length,
    world.meshes.filter((m) => m.spec.blocking).length,
  );
  assert.equal(field.hollowParts.length, native.crystalSpace.hollows.length);
  let edges = 0;
  for (const [i, h] of native.crystalSpace.hollows.entries()) {
    const wall = field.hollowParts[i]!.getObjectByName('basin/pool');
    assert(wall instanceof T.Mesh);
    const p = wall.geometry.getAttribute('position');
    const rim = new Set<string>();
    for (let k = 0; k < p.count; k++) rim.add([p.getX(k), p.getY(k), p.getZ(k)].join());
    for (const [x, z] of h.edges) {
      for (const y of [0, 29, 32])
        assert(rim.has([x, Math.fround(y + terrainLift(native.surface,x,z)), z].join()), 'Boundary displaced at ' + [i, x, y, z].join());
      edges++;
    }
  }
  const pt = new T.Vector3();
  // No overhead landmarks in the playable strip. Roots on the far shore
  // may descend to the water only beyond the outer walking boundary.
  for (const label of [
    'packet/hull',
    'mooring',
    'breaker',
    'canopy',
    'stays',
    'clew',
    'whaler/frame',
    'whaler/salt',
    'whaler/fray',
    'whaler/wing',
  ]) {
    const parts = stage.getObjectsByProperty('name', 'basin/' + label);
    assert(parts.length, label);
    for (const o of parts) {
      assert(o instanceof T.Mesh);
      const p = o.geometry.getAttribute('position');
      for (let j = 0; j < p.count; j++) {
        pt.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld);
        assert(Number.isFinite(pt.lengthSq()), o.name);
        const height = pt.y - terrainLift(native.surface, pt.x, pt.z);
        if (height > keeperEyeHeight + 0.61 || height < -0.1) continue;
        const margin = forestMargin(native.crystalSpace, pt.x, pt.z);
        assert(margin < 0, label + ' within walking space by ' + margin + ' at ' + pt.toArray());
      }
    }
  }
  tick(9);
  assert.equal(field.dome.material.uniforms.seconds!.value, 9);
  assert.equal(native.searchSites.length, layout.kindlingNodes.length + layout.contaminantNodes.length);
  const forms = new Set();
  for (const { position, nodeId } of native.searchSites) {
    const site = {
      id: nodeId,
      position,
      visibility: 1,
      collected: false,
      progress: 0,
      targeted: false,
      searching: false,
    };
    const piece = reliquary(site, texture);
    forms.add(piece.root.userData.basinForm);
    const core = piece.root.getObjectByName('basin/cache/heart')!,
      lid = piece.root.getObjectByName('basin/cache/upper')!;
    piece.update(site, 2);
    const resting = lid.rotation.x;
    piece.update({ ...site, progress: 0.72, searching: true }, 2);
    assert(lid.rotation.x < resting - 0.2 && core.visible);
    piece.update(site, 2);
    assert.equal(lid.rotation.x, resting);
    piece.update({ ...site, collected: true }, 3);
    assert(!core.visible && piece.root.visible);
    assert.deepEqual(piece.root.position.toArray(), [position.x, 0, position.y]);
    piece.update({ ...site, visibility: 0 }, 4);
    assert(!piece.root.visible);
  }
  if (seed === 156) assert.equal(forms.size, 2);
  const position = layout.extractionPoint.position;
  const buoy = lantern({ exit: { position, inRange: false, radius: 0 } }, texture);
  buoy.update(1, 1);
  const lamp = buoy.root.getObjectByName('basin/exit/prism')!.parent!;
  const lift = lamp.position.y;
  buoy.update(1, 3);
  assert(lift !== lamp.position.y && lamp.position.y > keeperEyeHeight);
  assert.deepEqual(buoy.root.position.toArray(), [position.x, 0, position.y]);
  console.log(
    revision, grade,
    seed,
    identity,
    field.hollowParts.length,
    'openings',
    edges,
    'edges',
    native.searchSites.length,
    'caches',
  );
}
const seeds = process.argv.slice(2).map(Number);
for (const seed of seeds.length ? seeds : [156]) {
  assert(Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff);
  for (const revision of [14, 15, 16] as const) for (const grade of grades) verify(grade, seed, revision);
}
