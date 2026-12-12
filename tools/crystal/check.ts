/** Run with tsx --tsconfig tools/contam-preview/tsconfig.json tools/crystal/check.ts */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { forestMargin, resistOutward } from '@/generation/world-study/crystal-space';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { TileType } from '@/types/game-types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { Scene, InstancedMesh, Mesh, Vector3, Raycaster } from 'three';
import {
  createR100ProductionRecipe,
  createR100AutomaticRecipe,
  selectR100ProductionRecipe,
  validR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { growForest } from '@/systems/crystal/forest';
import { createRiftHostManifest } from '@/systems/rift-host-manifest';

import { CrystalExposure, validExposure } from '@/systems/crystal/exposure';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { validFamily } from '@/generation/world-study/crystal-fauna';
import {
  createVolumePresenceFrame,
  updateVolumePresenceFrame,
  isVolumeDangerousAt,
} from '@/systems/volume-presence';

assert(validFamily(CRYSTAL_FAUNA));
const altered = structuredClone(CRYSTAL_FAUNA) as any;
altered[4].slow = 99;
assert(!validFamily(altered));
for (const row of CRYSTAL_FAUNA) {
  if (!row.affliction) continue;
  let speed = 1,
    damage = 0,
    pollution = 0;
  const make = () =>
    new CrystalExposure({ target: row }, (scale) => {
      speed = scale;
    });
  let system = make();
  const advance = (ms: number) =>
    system.tick(
      ms,
      (_, v) => (damage += v),
      (v) => (pollution += v),
    );
  for (let i = 0; i < 20; i++) {
    system.contact('target');
    advance(50);
    if (i === 8) {
      const save = JSON.parse(JSON.stringify(system.export()));
      assert(validExposure(save, new Set(['target'])));
      assert(!validExposure({ ...save, remainingMs: 1001 }, new Set(['target'])));
      system = make();
      system.restore(save);
    }
    assert.equal(speed, 1 - row.slow / 100);
  }
  assert.equal(damage, row.damage);
  assert(Math.abs(pollution - row.pollution) < 0.0001);
  system.contact('target');
  advance(50);
  assert.equal(damage, row.damage * 2);
  advance(50);
  assert(!system.active);
  assert.equal(speed, 1);
  system.contact('target');
  advance(50);
  assert.equal(damage, row.damage * 2);
  if (row.kind === 'volume') {
    const frame = createVolumePresenceFrame();
    const seek = (elapsedMs: number) => {
      updateVolumePresenceFrame(frame, {
        substrate: row.substrate,
        coverage: 'infiltrate',
        elapsedMs,
        rect: { x: 16, y: 48, w: 96, h: 96 },
        active: true,
        crystal: true,
      });
      assert(isVolumeDangerousAt(frame, frame.coreX, frame.coreY));
      assert(!isVolumeDangerousAt(frame, 12, 30));
      return [frame.coreX, frame.coreY, frame.parts[0]!.rx];
    };
    const a = seek(0),
      b = seek(2200);
    assert.notDeepEqual(a.slice(0, 2), b.slice(0, 2));
    assert.notEqual(a[2], b[2]);
    assert.deepEqual(a, seek(0));
  }
}
{
  const paint = CRYSTAL_FAUNA.find((row) => row.id === 'Resin')!;
  const fog = CRYSTAL_FAUNA.find((row) => row.id === 'Veil')!;
  for (const order of [
    ['paint', 'fog'],
    ['fog', 'paint'],
  ]) {
    const exposure = new CrystalExposure({ paint, fog }, () => {});
    const hits: string[] = [];
    for (const id of order) exposure.contact(id);
    exposure.tick(
      25,
      (id) => hits.push(id),
      (value) => assert(Math.abs(value - paint.pollution * 0.025) < 1e-9),
    );
    exposure.contact('fog');
    exposure.tick(
      25,
      (id) => hits.push(id),
      (value) => assert(Math.abs(value - fog.pollution * 0.025) < 1e-9),
    );
    assert.deepEqual(hits, ['paint']);
    assert.equal(exposure.active, fog);
  }
}
console.log(
  '6 species: damage cadence, pollution, speed, snapshot, exit, re-entry, overlap, mist drift passed',
);
const bytes = readFileSync('public/crystal/remnants.glb');
const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
for (const id of ['Bearer', 'Choir', 'Loom', 'Hound']) {
  const body = scene.getObjectByName(id)!;
  let triangles = 0,
    shaded = 0,
    exposed = 0;
  body.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    triangles += child.geometry.index.count / 3;
    const ao = child.geometry.getAttribute('color');
    assert(ao && ao.count === child.geometry.getAttribute('position').count, 'Missing baked cavity shading');
    for (let i = 0; i < ao.count; i++) {
      const value = ao.getX(i);
      assert(value >= 0 && value <= 1);
      if (value < 0.23) shaded++;
      if (value > 0.68) exposed++;
    }
  });
  assert(shaded > 100 && exposed > 100, 'Cavity shading lost its tonal range');
  assert(triangles > 500);
  if (id === 'Loom' || id === 'Hound') {
    for (let i = 0; i < (id === 'Loom' ? 8 : 4); i++)
      for (const limb of ['Leg', 'Shin']) assert(body.getObjectByName(id + limb + i));
    assert(body.getObjectByName(id + 'Mask'));
  } else
    for (const j of [
      'Bloom',
      'Spine',
      'Mask',
      'ArmL',
      'ArmR',
      'ClawL',
      'ClawR',
      'LegL',
      'LegR',
      'ShinL',
      'ShinR',
    ])
      assert(body.getObjectByName(id + j));
  console.log(id, triangles, 'triangles');
}
const legacy = createR100AutomaticRecipe('crystal-fibre', 156, 'low');
assert(validR100ProductionRecipe(legacy) && legacy.enemyAppearance && !legacy.crystalView);
for (const other of ['cinder-ridge', 'ruptured-film']) {
  const recipe = createR100ProductionRecipe(other, 156, 'low');
  assert(validR100ProductionRecipe(recipe) && !recipe.crystalView && recipe.enemyAppearance);
  assert(!validR100ProductionRecipe({ ...recipe, crystalView: 'first-person-v2' }));
}
// The first-person recipe used before expanding the border must replay exactly.
const frozen = createR100AutomaticRecipe('crystal-fibre', 156, 'low', 'first-person-v1');
const old = createR100ProductionMap(frozen);
assert.equal(generatedRiftIdentity(old.layout, frozen, old).signature, 'f24e492d');
assert(!validR100ProductionRecipe({ ...frozen, crystalView: 'first-person-v2' }));

// Exercise Three's actual morphed positions. Changing only the shader colour,
// camera or rigid transform cannot satisfy this check.
function verifyCurrents(scene: Scene, field: ReturnType<typeof growForest>) {
  const meshes = scene.children.filter((o): o is Mesh => o instanceof Mesh && o.name === 'crystal-absence');
  const point = new Vector3();
  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute('position');
    const samples: number[][] = [];
    for (const time of [0, 0.37, 0.91, 1.65, 3.22, 7.7, 0.37]) {
      field.update(0, 0, time);
      const sample: number[] = [];
      let eye = 0,
        foot = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        mesh.getVertexPosition(i, point);
        assert(Number.isFinite(point.lengthSq()));
        if (y === 0 || y === 29 || y === 32) {
          if (y === 0) foot++;
          else eye++;
          assert(point.x === pos.getX(i) && point.y === y && point.z === pos.getZ(i), 'Boundary drift');
        }
        if (y > 32) assert(point.y > 32, 'Crown enters sight band');
        if (y > 0 && y < 29) assert(point.y > 0 && point.y < 29, 'Waist crossed the anchor');
        if (y > 36) sample.push(point.x, point.y, point.z);
      }
      assert(eye > 0 && foot > 0 && sample.length > 0);
      if (samples.length) {
        const previous = samples.at(-1)!;
        const rms = Math.sqrt(sample.reduce((acc, v, k) => acc + (v - previous[k]!) ** 2, 0) / sample.length);
        assert(rms > 0.35, 'Static shell');
      }
      samples.push(sample);
    }
    assert.deepEqual(samples[1], samples.at(-1), 'Pose depends on frame history');
  }
  field.update(0, 0, 0);
}

function verifySpace(
  world: ReturnType<typeof hydrateR100MasterWorld>,
  forest: Scene,
  collision: ReturnType<typeof nativeBodyCollision>,
) {
  const { layout, crystalSpace: s } = world;
  assert(s?.expanded);
  const { tileSize: t, cols, rows } = s;
  const bed = forest.getObjectByName('continuous-forest') as Mesh;
  bed.geometry.computeBoundingBox();
  const { min, max } = bed.geometry.boundingBox!;
  assert(min.x < -400 && min.z < -400 && max.x > cols * t + 400 && max.z > rows * t + 400 && min.y >= 0);
  const voids = forest.children.filter((o) => o.name === 'crystal-absence');
  assert(voids.length > 0 && voids.length === s.hollows.length);
  for (const [i, h] of s.hollows.entries()) {
    const p = { x: h.x, y: h.z };
    assert(!collision.supports(p, 10, 10));
    assert(!hasLineOfSight(world.sight, { x: h.x - 150, y: h.z }, { x: h.x + 150, y: h.z }));
    for (const [x, z, X, Z] of h.edges) {
      const col = Math.floor(((x + X) / 2 - (Z - z) / 2) / t),
        row = Math.floor(((z + Z) / 2 + (X - x) / 2) / t);
      assert(world.sight.isOpaque(col, row));
      assert(!layout.walkableMask.isWalkable(col, row));
    }
    const object = voids[i]!;
    for (const [dx, dy, dz] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, -1, 0],
    ] as const) {
      const dir = new Vector3(dx, dy, dz);
      const origin = new Vector3(h.x, 30, h.z).addScaledVector(dir, -320);
      const hits = new Raycaster(origin, dir).intersectObject(object);
      assert(hits.length >= 2 || dy === -1, 'No volume across eye line');
      assert(hits[0] && (dy === 0 || hits[0].point.y > 42), 'No overhead surface');
    }
  }
  // Sweep a real 20x20 body along the grid. Keep a buffer from the outer
  // pressure maximum to avoid treating near-zero speed as an escape route.
  const cell = (p: { x: number; y: number }) => Math.floor(p.y / t) * cols + Math.floor(p.x / t);
  const start = cell(layout.spawnPoint),
    end = cell(layout.extractionPoint.position);
  const open = [start],
    seen = new Set(open);
  for (let k = 0; k < open.length && !seen.has(end); k++) {
    const i = open[k]!,
      p = { x: ((i % cols) + 0.5) * t, y: (Math.floor(i / cols) + 0.5) * t };
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next = i + dx + dy * cols;
      if (seen.has(next) || forestMargin(s, p.x + t * dx, p.y + t * dy) < 32) continue;
      if (collision.displacementFraction(p, 10, 10, t * dx, t * dy) < 1) continue;
      seen.add(next);
      open.push(next);
    }
  }
  assert(seen.has(end), 'The exit must be reachable through the interior');
  console.log('volumes', voids.length, 'exit reachable', seen.size);
}

function verify(seed: number, grade: 'low' | 'medium' | 'severe', beforeFamily = false) {
  let recipe = createR100ProductionRecipe('crystal-fibre', seed, grade);
  assert.equal(recipe.crystalView, 'first-person-v2');
  assert(!recipe.enemyMaterial && !recipe.enemyAppearance);
  assert(validR100ProductionRecipe(JSON.parse(JSON.stringify(recipe))));
  assert(!validR100ProductionRecipe({ ...recipe, enemyAppearance: legacy.enemyAppearance }));
  const { crystalView, ...stripped } = recipe;
  assert(!validR100ProductionRecipe(stripped));
  if (beforeFamily) {
    // The v2 package from the preceding terrain release had no family.
    const { crystalFamily, ...prior } = recipe;
    assert(!validR100ProductionRecipe(prior));
    const saved = { ...prior, package: { ...prior.package, dependencyHash: 'faf9cc24' } };
    assert(validR100ProductionRecipe(saved));
    recipe = saved;
  }
  const { layout, native } = createR100ProductionMap(recipe);
  assert(native);
  const collision = nativeBodyCollision(native, layout);
  assert(collision.supports(layout.spawnPoint, 10, 10));
  assert(collision.supports(layout.extractionPoint.position, 10, 10));
  if (beforeFamily) assert(!native.crystalPopulation);
  else {
    const family = native.crystalPopulation!;
    assert(family);
    const members = Object.values(family);
    assert.equal(new Set(members.map((e) => e.kind)).size, 4);
    assert.equal(members.length, layout.contaminationDraw.forms.length);
    assert(layout.enemySpawns.every((e) => e.form?.substrate === family[e.id]!.substrate));
    if (grade === 'severe') assert.equal(new Set(members.map((e) => e.id)).size, 10);
    console.log('deployed', members.map((e) => e.name).join(' '));
  }
  const manifest = createRiftHostManifest(layout, native.hostTileMap, undefined, true);
  assert(manifest.targets.length);
  const forest = new Scene();
  const world = hydrateR100MasterWorld(native, layout);
  const field = growForest(forest, world);
  verifyCurrents(forest, field);
  verifySpace(world, forest, collision);
  if (grade === 'low' && seed === 156) {
    assert.deepEqual(layout.extractionPoint, old.layout.extractionPoint);
    assert.deepEqual(
      layout.enemySpawns.map(({ form, ...e }) => e),
      old.layout.enemySpawns.map(({ form, ...e }) => e),
    );
    assert.deepEqual(layout.kindlingNodes, old.layout.kindlingNodes);
    assert.deepEqual(native.crystalSpace!.hollows, old.native!.crystalSpace!.hollows);
    const before = old.layout.tileMap.tiles.flat(),
      after = layout.tileMap.tiles.flat();
    const changed = after.filter((v, i) => v !== before[i]);
    assert(changed.length > 0 && changed.every((v) => v === TileType.FLOOR));
    assert(before.every((v, i) => v === TileType.VOID || after[i] === v));
    console.log('extra ground', changed.length);
    const s = world.crystalSpace!,
      p = { ...layout.spawnPoint };
    let slowed = false;
    for (let i = 0; i < 400; i++) {
      const move = { x: -1, y: 0 };
      resistOutward(s, p, move);
      if (move.x > -0.5) slowed = true;
      p.x += move.x * 1.33;
      p.y += move.y * 1.33;
      assert(collision.supports(p, 10, 10));
    }
    assert(slowed && p.x < 65 && forestMargin(s, p.x, p.y) > 14);
    const back = { x: 1, y: 0 };
    resistOutward(s, p, back);
    assert.equal(back.x, 1);
  }
  const digest = createHash('sha256').update(
    JSON.stringify([layout.tileMap.tiles, layout.enemySpawns, layout.extractionPoint, manifest.targets]),
  );
  let count = 0;
  forest.traverse((node) => {
    if (node instanceof InstancedMesh) {
      count += node.count;
      assert(node.instanceMatrix.array.every(Number.isFinite));
      digest.update(new Uint8Array(node.instanceMatrix.array.buffer));
    }
  });
  assert(count > 1000);
  const hash = digest.digest('hex').slice(0, 16);
  console.log(
    grade,
    seed,
    hash,
    count,
    layout.enemySpawns.length,
    Array.from(manifest.nucleusCounts.values()),
  );
  return hash;
}
// Actual production departures, including a full history of repeat visits.
for (const grade of ['low', 'medium', 'severe'] as const) {
  for (const seed of [0, 1, 2, 3, 156, 0xffffffff]) {
    for (const worldId of ['crystal-fibre', 'cinder-ridge', 'ruptured-film', 'retired-world']) {
      const recipe = selectR100ProductionRecipe(seed, grade, {
        version: 1,
        visits: Array.from({ length: 8 }, () => ({ worldId, grade })),
      });
      assert.equal(recipe.package.id, 'r100-crystal-fibre');
      assert.equal(recipe.crystalView, 'first-person-v2');
      assert.equal(recipe.requestedSeed, seed);
      assert.equal(recipe.package.grade, grade);
    }
  }
}
console.log('72 departures: crystal-fibre only, all grades and seeds preserved');
assert.equal(verify(156, 'low', true), '5bcd3cb32c880084');
const first = verify(156, 'low');
assert.equal(verify(156, 'low'), first);
assert.notEqual(verify(3, 'low'), first);
verify(156, 'medium');
verify(156, 'severe');
