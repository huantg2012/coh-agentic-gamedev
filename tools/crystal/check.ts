/** Run with tsx --tsconfig tools/contam-preview/tsconfig.json tools/crystal/check.ts */
import assert from 'node:assert/strict';
import { terrainLift } from '@/systems/crystal/terrain-drape';
import { readFileSync } from 'node:fs';
import { archiveFile } from '../creature-art/budget.mjs';
import { readModels } from './read-models.mjs';
import { createHash } from 'node:crypto';
import { source, modelFiles, type ModelBank } from '@/systems/crystal/models';
import { nativeAutoSourceFingerprint, validNativeAutoRuntimeInput } from '@/generation/world-study/native-auto-recipe';
import { forestMargin, resistOutward } from '@/generation/world-study/crystal-space';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { TileType } from '@/types/game-types';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { Scene, InstancedMesh, Mesh, ShaderMaterial, SkinnedMesh, Matrix4, Vector3, Raycaster } from 'three';
import {
  createR100DistrictRecipe,
  createR100ProductionRecipe,
  createR100AutomaticRecipe,
  selectR100ProductionRecipe,
  validR100ProductionRecipe,
} from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { createNativeAutoPlan } from '@/generation/world-study/native-auto-layout';
import { compileNativeVolumeRaster } from '@/generation/world-study/native-volume-raster';
import { selectMasterSourceCells } from '@/systems/r100-world/source-cells';
import { createNativeAutoConnectivity, createNativeAutoTraversalTemplate } from '@/generation/world-study/native-auto-traversal';
import { nativePrimitive } from '@/generation/world-study/native-spatial-geometry';
import { forestRock, growForest, mineralVein, randomStream } from '@/systems/crystal/forest';
import { keeperEyeHeight } from '@/systems/crystal/equipment';
import { hollowPeak } from '@/systems/crystal/absences';
import { fibreYaw } from '@/systems/crystal/inlay';
import { createRiftHostManifest } from '@/systems/rift-host-manifest';

import { CrystalExposure, validExposure } from '@/systems/crystal/exposure';
import { CRYSTAL_FAUNA } from '@/generated/crystal-fauna';
import { validFamily } from '@/generation/world-study/crystal-fauna';
import {
  createVolumePresenceFrame,
  updateVolumePresenceFrame,
  isVolumeDangerousAt,
} from '@/systems/volume-presence';

// Compare the opt-in 3D path with the full polygon probe. Include opposite
// windings, negative local coordinates, overlaps, a diagonal sliver and a
// 20px-wide passage. A centre may be clear but have no traversable edge.
function checkSweeps() {
  const polygons = [
    [-88, -80, -6, -80, -6, 82, -88, 82],
    [14, 82, 14, -80, 96, -80, 96, 82],
    [96, -80, 170.25, 69.75, 100, 80],
    [179, 110, 63, -30, 178, 110],
    [46, -86.000001, -125, -105, -38, -65],
    [-94, 82.000001, -56, 88, -98, 114],
    [-148, -152, -148, -152, -148, -152],
  ].map((points, id) => nativePrimitive(points, id));
  let cells = 0;
  for (const set of [polygons.slice(0, 2), polygons, [...polygons].reverse()]) {
    const full = createNativeAutoTraversalTemplate(set);
    const local = createNativeAutoTraversalTemplate(set, 'per-primitive');
    // A translated patch must produce the same full graph as probing all cells,
    // including half-cell ties and obstacles clipped by a world boundary.
    const stride = 60, points = Array.from({ length: stride ** 2 }, (_, i) => ({ gx: i % stride, gy: Math.floor(i / stride) }));
    const lookup = Int32Array.from(points, (_, i) => i);
    const connected = createNativeAutoConnectivity(points, { x: 244, y: 244 });
    for (const site of [{ x: 4, y: 4 }, { x: 232, y: 168 }, { x: 376, y: 348 }, { x: 479, y: 407 }]) {
      const allowed = new Uint8Array(points.length).fill(1), edges = new Uint8Array(points.length).fill(255);
      const area = local.place(site, lookup, stride, allowed, edges);
      for (let i = 0; i < points.length; i++) {
        const { gx, gy } = points[i]!, x = gx * 8 + 4 - site.x, y = gy * 8 + 4 - site.y;
        assert.equal(allowed[i], Number(full.supported(x, y)));
        if (allowed[i]) assert.equal(edges[i], full.links(x, y));
      }
      assert.equal(connected(allowed, edges, area), connected(allowed, edges));
    }
    for (let y = -196; y <= 156; y += 8) {
      for (let x = -196; x <= 228; x += 8) {
        assert.equal(local.supported(x, y), full.supported(x, y), `support at ${x},${y}`);
        assert.equal(local.links(x, y), full.links(x, y), `swept links at ${x},${y}`);
        cells++;
      }
    }
  }
  console.log('Identical support and eight directional sweeps at', cells, 'centres');
}
checkSweeps();
// A different ranking may still yield a playable map. Compare the entire
// placement, coverage scores, search trace and checkpoint count with the
// uncached solver, including the rejected first proposal of the severe trip.
function checkPlacement(grade: 'low' | 'severe') {
  // Historical generation and recovery fixtures, prior to graded patrols.
  const { nativeDefinition, nativeAuto, crystalView } = createR100AutomaticRecipe('crystal-fibre', 156, grade, true);
  assert.equal(crystalView, 'first-person-v2');
  assert(nativeAuto && nativeAuto.geometrySeed === 156);
  const run = (mode: 'whole' | 'per-primitive') => {
    let checks = 0;
    const checkpoint = () => {
      checks++;
    };
    try {
      const plan = createNativeAutoPlan(nativeDefinition, structuredClone(nativeAuto), checkpoint, mode);
      return { plan, checks };
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith('Automatic joint assignment rejected:'))
        throw error;
      return { rejected: error.message, checks };
    }
  };
  const reference = run('whole');
  assert.equal('plan' in reference, grade === 'low');
  assert.deepEqual(run('per-primitive'), reference);
  console.log(grade, 'identical first proposal and', reference.checks, 'checkpoints');
}
checkPlacement('low');
checkPlacement('severe');
assert(validFamily(CRYSTAL_FAUNA));
// The anchors at y=29 and y=32 do not move. Even the maximum simultaneous
// walking and breathing displacement must leave the eye in that fixed band.
assert(keeperEyeHeight - 0.58 >= 29 && keeperEyeHeight + 0.58 <= 32);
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
const models: ModelBank = await readModels();
for (const file of modelFiles) {
  const { root, clips } = source(models, file);
  if (file !== 'arms' && file !== 'lantern') {
    const path = 'crystal/' + file + '.glb';
    assert(readFileSync('public/' + path).equals(readFileSync(archiveFile(path))), file);
  }
  let triangles = 0;
  const bones = new Set<string>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { geometry: g } = o;
    assert(g.index);
    triangles += g.index.count / 3;
    for (const key of Object.keys(g.attributes)) {
      const a = g.getAttribute(key);
      assert(a.array.every(Number.isFinite), file + ' ' + o.name + '.' + key);
    }
    if (o instanceof SkinnedMesh) o.skeleton.bones.forEach((b) => bones.add(b.name));
  });
  if (file === 'lantern') assert(root.getObjectByName('Grip') && root.getObjectByName('Cage'));
  if (file === 'arms') assert.equal(bones.size, 38);
  if (file === 'bearer' || file === 'choir') {
    // This count includes all three inlays. readModels checks each active tier at both LODs.
    assert(bones.size >= 60 && triangles > 20000 && triangles <= 50000);
    for (const piece of ['Mask', 'Eye', 'Spine', 'FootL', 'FootR', 'PalmL', 'PalmR'])
      assert(bones.has(piece), piece);
    for (const part of ['CrystalLow', 'CrystalMedium', 'CrystalSevere'])
      assert(root.getObjectByName(part)?.userData.crystalCount > 0, part);
    assert.deepEqual(clips.map((c) => c.name).sort(), ['Idle', 'Recover', 'Strike', 'Walk', 'Windup']);
  }
  for (const clip of clips) {
    assert(clip.duration > 0 && clip.validate(), file + ' ' + clip.name);
    for (const track of clip.tracks) assert(track.values.every(Number.isFinite));
  }
  console.log(file, triangles, 'triangles incl. variations,', bones.size, 'bones,', clips.length, 'clips');
}
const scene = source(models, 'remnants').root;
for (const id of ['Loom', 'Hound']) {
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
  for (let i = 0; i < (id === 'Loom' ? 8 : 4); i++)
    for (const limb of ['Leg', 'Shin']) assert(body.getObjectByName(id + limb + i));
  assert(body.getObjectByName(id + 'Mask'));
  console.log(id, triangles, 'triangles');
}
const legacy = createR100AutomaticRecipe('crystal-fibre', 156, 'low');
assert(validR100ProductionRecipe(legacy) && legacy.enemyAppearance && !legacy.crystalView);
for (const other of ['cinder-ridge', 'ruptured-film']) {
  const recipe = createR100AutomaticRecipe(other, 156, 'low');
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
    const local = mesh.geometry.getAttribute('reliefHeight');
    const samples: number[][] = [];
    for (const time of [0, 0.37, 0.91, 1.65, 3.22, 7.7, 0.37]) {
      field.update(0, 0, time);
      const sample: number[] = [];
      let eye = 0,
        foot = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = local ? local.getX(i) : pos.getY(i);
        mesh.getVertexPosition(i, point);
        const localHeight = point.y - (pos.getY(i) - y);
        assert(Number.isFinite(point.lengthSq()));
        if (y === 0 || y === 29 || y === 32) {
          if (y === 0) foot++;
          else eye++;
          assert(point.x === pos.getX(i) && point.y === pos.getY(i) && point.z === pos.getZ(i), 'Boundary drift');
        }
        if (y > 32) assert(localHeight > 32, 'Crown enters sight band');
        if (y > 0 && y < 29) assert(localHeight > 0 && localHeight < 29, 'Waist crossed the anchor');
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
  const floor = world.surface?.heights.reduce((a,h) => Math.min(a,h), 0) ?? 0;
  assert(min.x < -400 && min.z < -400 && max.x > cols * t + 400 && max.z > rows * t + 400 && min.y >= floor);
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
      const local = terrainLift(world.surface,h.x,h.z);
      const origin = new Vector3(h.x, keeperEyeHeight + local, h.z).addScaledVector(dir, -320);
      const hits = new Raycaster(origin, dir).intersectObject(object);
      assert(hits.length >= 2 || dy === -1, 'No volume across eye line');
      assert(hits[0] && (dy === 0 || hits[0].point.y > 42 + local), 'No overhead surface');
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

function verifyScenery(
  world: ReturnType<typeof hydrateR100MasterWorld>,
  scene: Scene,
  field: ReturnType<typeof growForest>,
) {
  const space = world.crystalSpace!;
  const matrix = new Matrix4(),
    point = new Vector3();
  const geometries = new Set<string>();
  const offshore = new Set(['ford/pump', 'ford/breach', 'ford/span', 'ford/stump', 'ford/ruler']);
  const canopy = new Set(field.canopy.map(({ tree }) => tree.crystal));
  const rooted = new Set<number>();
  const banks = new Map<string, number>();
  let roots = 0,
    crestCuts = 0,
    aligned = 0,
    outsideCuts = 0;
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry;
    if (!geometries.has(g.uuid)) {
      geometries.add(g.uuid);
      const pos = g.getAttribute('position');
      assert(pos?.count && pos.count >= 3, o.name + ' empty');
      for (const key in g.attributes) {
        const attr = g.getAttribute(key);
        const count = o instanceof InstancedMesh && 'isInstancedBufferAttribute' in attr ? o.count : pos.count;
        assert(attr.count === count && attr.array.every(Number.isFinite), o.name + ' ' + key);
      }
      if (g.index)
        assert(
          g.index.array.every((i: number) => i >= 0 && i < pos.count),
          o.name + ' index',
        );
      g.computeBoundingBox();
    }
    if (!(o instanceof InstancedMesh)) return;
    const trunk = canopy.has(g);
    if (o.name === 'crystal' && !trunk) {
      const points = g.getAttribute('position');
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix);
        const forward = matrix.elements[4]!,
          sideways = matrix.elements[6]!;
        const bearing = Math.atan2(-sideways, forward);
        assert(Math.abs(bearing - fibreYaw) <= 0.211, 'Ground inlay against the pull');
        aligned++;
        const base = terrainLift(world.surface, matrix.elements[12], matrix.elements[14]);
        if (Math.abs(matrix.elements[13] - base + 5) > 0.00005) continue;
        outsideCuts++;
        let clearance = banks.get('ford/offshore-crystal') ?? Infinity;
        for (let v = 0; v < points.count; v++) {
          point.fromBufferAttribute(points, v).applyMatrix4(matrix);
          clearance = Math.min(clearance, -forestMargin(space, point.x, point.z));
        }
        banks.set('ford/offshore-crystal', clearance);
      }
    }
    if (!offshore.has(o.name) && !trunk) return;
    const coords = g.getAttribute('position');
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix);
      point.setFromMatrixPosition(matrix);
      if (trunk) {
        if (forestMargin(space, point.x, point.z) >= 0) {
          const bottom = g.boundingBox!.min.y * matrix.elements[5]! + point.y - terrainLift(world.surface,point.x,point.z);
          assert(bottom > 32, 'Root in the eye band ' + bottom);
          const k = space.hollows.findIndex(
            (h) => Math.abs(h.x - point.x) < 0.01 && Math.abs(h.z - point.z) < 0.1 * h.height,
          );
          if (k >= 0) {
            const peak = hollowPeak(space.hollows[k]!);
            assert(bottom > 0.68 * peak && bottom < peak, 'Root misses the hollow lip ' + k);
            rooted.add(k);
          }
          roots++;
        }
        continue;
      }
      // Test each mesh vertex, not just the distant origin of a 168-unit span.
      let depth = banks.get(o.name) ?? Infinity;
      for (let v = 0; v < coords.count; v++) {
        point.fromBufferAttribute(coords, v).applyMatrix4(matrix);
        depth = Math.min(depth, -forestMargin(space, point.x, point.z));
      }
      banks.set(o.name, depth);
    }
  });
  assert.equal(field.canopy.length, 3);
  assert(roots >= space.hollows.length);
  assert.equal(rooted.size, space.hollows.length, 'Each hollow must have an arch at its upper lip');
  const rocks = scene.children.slice(
    scene.children.indexOf(field.bed) + 1,
    scene.children.indexOf(field.bed) + 1 + world.meshes.length,
  );
  assert.equal(rocks.length, world.meshes.length);
  for (const [i, mesh] of world.meshes.entries()) {
    const rock = rocks[i]!;
    assert(rock instanceof Mesh && rock.name === (mesh.spec.shapeProfile ?? mesh.spec.family));
    if (!mesh.spec.blocking) {
      const levels = rock.geometry.getAttribute('reliefHeight');
      const top = levels ? levels.array.reduce((a:number, h:number) => Math.max(a,h),0)
        : rock.position.y + rock.geometry.boundingBox!.max.y * rock.scale.y;
      assert(top <= 1.19, 'Walkable low relief is too high ' + top);
      continue;
    }
    const positions = rock.geometry.getAttribute('position');
    const density = world.definition.grade === 'low' ? 1 : world.definition.grade === 'medium' ? 1.21 : 1.47;
    const sourceGeometry = world.surface ? forestRock(mesh) : rock.geometry;
    mineralVein(mesh, sourceGeometry, density, (x, y, z, _r, length, lean, spin) => {
      // Invert the actual shaft rotation, including its horizontal offset.
      // The cut must pierce a native vertex at 25% of its height.
      const axis = new Vector3(
        -Math.cos(spin) * Math.sin(lean),
        Math.cos(lean),
        Math.sin(spin) * Math.sin(lean),
      );
      const cut = axis.multiplyScalar(length * 0.25).add(new Vector3(x, y + terrainLift(world.surface,x,z), z));
      let distance = Infinity;
      for (let j = 0; j < positions.count; j += 3)
        distance = Math.min(distance, point.fromBufferAttribute(positions, j).distanceToSquared(cut));
      assert(distance < 1e-9, 'Crest crystal has no socket ' + rock.name);
      crestCuts++;
    }, world.surface);
    if (world.surface) sourceGeometry.dispose();
  }
  assert(crestCuts && outsideCuts && aligned >= crestCuts + outsideCuts);
  assert(banks.get('ford/offshore-crystal')! > 0, 'Offshore crystal crossed the bank');
  console.log('Aligned', aligned, 'including', crestCuts, 'crest sockets and', outsideCuts, 'exterior cuts');
  const start = world.layout.spawnPoint;
  field.update(start.x, start.y, 1.125, true);
  assert.equal(field.dome.material.uniforms.seconds!.value, 1.125);
  for (const o of scene.children) {
    if (!(o instanceof InstancedMesh) || o.visible) continue;
    assert(['grass', 'stone', 'ford/shelf', 'ford/seam', 'ford/steps', 'ford/fern'].includes(o.name));
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix);
      point.setFromMatrixPosition(matrix);
      assert(Math.hypot(point.x - start.x, point.z - start.y) > 389.99, 'Near field culled');
    }
  }
  for (const id of offshore) {
    const depth = banks.get(id);
    assert(depth !== undefined && depth > 0, id + ' enters playable space or is absent: ' + depth);
  }
  console.log(
    geometries.size,
    'distinct meshes',
    roots,
    'inner trunks; minimum distance beyond boundary',
    [...banks].map(([id, d]) => id.slice(5) + ' ' + d.toFixed(2)).join(', '),
  );
}

/** Preserve the historical forest fixtures while checking the new particle
 * field separately. Its RNG is independent of trees, resources and terrain. */
function driftMatrices(seed: number, span: number, height: number, count: number) {
  const random = randomStream(seed), transform = new Matrix4();
  const result = new Float32Array(16 * count);
  for (let i = 0; i < count; i++) {
    transform.makeTranslation(
      (random() - .5) * span, 4 + height * random() ** 1.47, (random() - .5) * span,
    ).toArray(result, i * 16);
  }
  return result;
}

function verify(seed: number, grade: 'low' | 'medium' | 'severe', beforeFamily = false, current?: 14 | 15 | 16) {
  let recipe = current === 16 ? createR100ProductionRecipe('crystal-fibre', seed, grade)
    : current === 15 ? createR100DistrictRecipe('crystal-fibre', seed, grade)
    : createR100AutomaticRecipe('crystal-fibre', seed, grade, true, current === 14);
  assert.equal(recipe.package.algorithmRevision, current ?? 14);
  assert.equal(recipe.crystalView, 'first-person-v2');
  assert(!recipe.enemyMaterial && !recipe.enemyAppearance);
  assert(validR100ProductionRecipe(JSON.parse(JSON.stringify(recipe))));
  // Repeated checkpoint validation may reuse a projection, never its verdict.
  const copy = structuredClone(recipe);
  const input = copy.nativeAuto!, definition = copy.nativeDefinition!;
  const check = () => validNativeAutoRuntimeInput(input, definition, 'crystal-fibre');
  const first = input.preparedSource.instances[0]!;
  assert(check());
  const original = first.x;
  Object.assign(first, { x: original + 1 });
  assert(!check());
  Object.assign(first, { x: original });
  assert(check());
  const source = definition.instances[0]!;
  Object.assign(source, { x: source.x + 40 });
  Object.assign(input, { sourceFingerprint: nativeAutoSourceFingerprint(definition) });
  assert(!check());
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
  assert.equal(!!native.surface, current === 15 || current === 16);
  assert.equal(!!native.surface?.weather?.cycle, current === 16);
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
  assert(!('normals' in native.raster || 'uv' in native.raster || 'ambientOcclusion' in native.raster));
  if (beforeFamily) {
    const { normals, uv, ambientOcclusion, ...projection } = compileNativeVolumeRaster(world.meshes, world.raster.config);
    assert.deepEqual(world.raster, projection);
    const sources = world.meshes.flatMap((mesh, meshIndex) => {
      const joint = mesh.joints[Math.floor(mesh.joints.length * .55)] ?? mesh.spec;
      let cell = -1, distance = Infinity;
      for (const id of projection.occupiedPixels) {
        if (projection.objectId[id] !== mesh.spec.id || projection.material[id] !== 3) continue;
        const d = (id % projection.width - joint.x) ** 2 + (Math.floor(id / projection.width) - joint.y) ** 2;
        if (d < distance) { distance = d; cell = id; }
      }
      return cell >= 0 && world.matterAt(cell % projection.width, Math.floor(cell / projection.width)) ? [{ cell, meshIndex }] : [];
    });
    assert.deepEqual(selectMasterSourceCells(world), sources);
  }
  const { cols, rows } = layout.tileMap;
  const seats = [];
  for (let y = 4; y < rows * 8; y += 48) for (let x = 4; x < cols * 8; x += 48) {
    if (collision.supports({ x, y }, 10, 10)) seats.push({ x, y });
  }
  for (let i = 0; i < seats.length; i++) {
    const a = seats[i]!, b = seats[(i * 43 + 19) % seats.length]!;
    assert.equal(collision.canJoinSupported(a, b), collision.displacementFraction(a, 10, 10, b.x - a.x, b.y - a.y) >= 1 - 1e-9);
  }
  const field = growForest(forest, world);
  verifyScenery(world, forest, field);
  verifyCurrents(forest, field);
  verifySpace(world, forest, collision);
  if (grade === 'low' && seed === 156 && !current) {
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
  }
  if (grade === 'low' && seed === 156) {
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
  // Freeze gameplay independently of the visual instances. This is the
  // prefix measured on the pre-family recipe with the original renderer.
  if (beforeFamily)
    assert.equal(
      digest.copy().digest('hex'),
      '55deba397a476b9277131a9fad1b303148456f6bd67c70fb40777973dc84830e',
    );
  const historical = digest.copy();
  let count = 0, clouds = 0;
  forest.traverse((node) => {
    if (!(node instanceof InstancedMesh)) return;
    count += node.count;
    const matrices = node.instanceMatrix.array;
    assert(matrices.every(Number.isFinite));
    const bytes = new Uint8Array(matrices.buffer, matrices.byteOffset, matrices.byteLength);
    digest.update(bytes);
    if (node.name === 'salt-drift') {
      clouds++;
      const [span, height, motes, crust] = ({
        low: [384, 128, 270, 0], medium: [342, 108.5, 490, .5], severe: [300, 89, 710, 1],
      } as const)[grade];
      assert(node.material instanceof ShaderMaterial);
      assert.equal(node.count, motes);
      assert.equal(node.material.uniforms.crust!.value, crust);
      assert.equal(node.material.uniforms.span!.value, span);
      assert.deepEqual(matrices, driftMatrices(layout.seed, span, height, motes));
      // Rebuild only the old cloud for the original combined signature.
      historical.update(new Uint8Array(driftMatrices(layout.seed, 384, 128, 710).buffer));
    } else historical.update(bytes);
  });
  assert.equal(clouds, 1);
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
  return { current: hash, original: historical.digest('hex').slice(0, 16) };
}
// Actual production departures, including a full history of repeat visits.
const activeViews: Record<string, string> = {
  'r100-crystal-fibre': 'first-person-v2',
  'r100-cinder-ridge': 'first-person-v3',
  'r100-ruptured-film': 'first-person-v4',
};
for (const grade of ['low', 'medium', 'severe'] as const) {
  for (const seed of [0, 1, 2, 3, 156, 0xffffffff]) {
    for (const worldId of ['crystal-fibre', 'cinder-ridge', 'ruptured-film', 'retired-world']) {
      const recipe = selectR100ProductionRecipe(seed, grade, {
        version: 1,
        visits: Array.from({ length: 8 }, () => ({ worldId, grade })),
      });
      assert(Object.hasOwn(activeViews, recipe.package.id));
      assert.equal(recipe.crystalView, activeViews[recipe.package.id]);
      assert.equal(recipe.requestedSeed, seed);
      assert.equal(recipe.package.grade, grade);
    }
  }
}
console.log('72 departures: three first-person worlds, all grades and seeds preserved');
// Visual layout with the arches seated above the aperture on the upper lip.
// The separate pre-family gameplay digest above must remain unchanged.
assert.equal(verify(156, 'low', true).original, '2e7ecf0305c07312');
const first = verify(156, 'low');
assert.equal(first.original, 'efafe7d685651349');
assert.deepEqual(verify(156, 'low'), first);
assert.equal(verify(3, 'low').original, 'aa6b73f3c09eafb1');
assert.equal(verify(156, 'medium').original, '8ab794dc6b2e8409');
assert.equal(verify(156, 'severe').original, '9f5369867d15a2cd');
for (const revision of [14,15,16] as const)
  for (const grade of ['low','medium','severe'] as const) verify(156, grade, false, revision);
