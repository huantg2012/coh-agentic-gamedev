/** Offline comparison of the actual three first-person environment builders.
 * TSX_DISABLE_CACHE=1 node --import tsx tools/map-workshop/check-drape.ts */
import assert from 'node:assert/strict';
import { BufferGeometry, InstancedMesh, Matrix4, Mesh, Scene } from 'three';
import { TileType } from '@/types/game-types';
import { createR100DistrictRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { groundHeight, type RiftSurface } from '@/generation/world-study/rift-surface';
import { growForest } from '@/systems/crystal/forest';
import { raiseKilns } from '@/systems/cinder/ridge';
import { raiseBasin } from '@/systems/basin/basin';
import { terrainLift } from '@/systems/crystal/terrain-drape';

const close = (actual: number, expected: number, source: string) => {
  assert(Math.abs(actual - expected) < 0.0001, source + ' · ' + actual + ' / ' + expected);
};

function checkBed(g: BufferGeometry, s: RiftSurface, tiles: readonly (readonly TileType[])[]) {
  const p = g.getAttribute('position'), face = g.getIndex()!;
  const seen = new Uint8Array(s.heights.length);
  const cells = new Int32Array(p.count).fill(-1);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const col = x / s.unit - 0.5, row = z / s.unit - 0.5;
    if (col < 0 || col >= s.cols || row < 0 || row >= s.rows || tiles[row]![col] === TileType.VOID) continue;
    const k = row * s.cols + col;
    close(p.getY(i), s.heights[k]!, '单元中心');
    seen[k] = 1;
    cells[i] = k;
  }
  for (const [r,row] of tiles.entries())
    for (const [c,t] of row.entries()) if (t !== TileType.VOID) assert(seen[r * s.cols + c]);
  let count = 0;
  for (let i = 0; i < face.count; i += 3) {
    const a = face.getX(i), b = face.getX(i + 1), c = face.getX(i + 2);
    if (cells[a]! < 0 || cells[b]! < 0 || cells[c]! < 0) continue;
    const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3;
    const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
    const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
    close(y, groundHeight(s,x,z), '三角面插值');
    count++;
  }
  assert(count > 1000);
  return count;
}

function check(worldId: 'crystal-fibre' | 'cinder-ridge' | 'ruptured-film', seed: number) {
  const recipe = createR100DistrictRecipe(worldId, seed, 'low');
  const { native, layout } = createR100ProductionMap(recipe);
  const world = hydrateR100MasterWorld(native!,layout);
  const s = world.surface!;
  assert(s.heights.some(h => h > 0) && s.heights.some(h => h < 0));
  const build = worldId === 'crystal-fibre' ? growForest : worldId === 'cinder-ridge' ? raiseKilns : raiseBasin;
  const scene = new Scene(), legacy = new Scene();
  const environment = build(scene, world);
  const before = build(legacy, {...world, surface: undefined});
  assert(!before.bed.geometry.hasAttribute('reliefHeight'));
  assert(!before.bed.geometry.hasAttribute('siteWear'));
  const wear = environment.bed.geometry.getAttribute('siteWear');
  assert.equal(wear.count, environment.bed.geometry.getAttribute('position').count);
  assert(wear.normalized && wear.array instanceof Int8Array && wear.array.some(Boolean));
  for (const mesh of scene.children)
    if (mesh instanceof Mesh && mesh !== environment.bed) assert(!mesh.geometry.hasAttribute('siteWear'));
  const triangles = checkBed(environment.bed.geometry, s, layout.tileMap.tiles);
  const collect = (scene: Scene) => {
    const meshes: Mesh[] = [];
    scene.traverse(o => { if (o instanceof Mesh) meshes.push(o); });
    return meshes;
  };
  const after = collect(scene), old = collect(legacy);
  assert.equal(after.length, old.length);
  const a = new Matrix4(), b = new Matrix4();
  const roofs = s.structures.filter(b => b.kind === 'roof');
  const height = (m:Matrix4) => Math.hypot(m.elements[4],m.elements[5],m.elements[6]);
  let instances = 0, rocks = 0, holes = 0, trodden = 0;
  for (const [i,m] of after.entries()) {
    const previous = old[i]!;
    assert.equal(m.name, previous.name);
    if (m instanceof InstancedMesh && ['grass','stone','ford/fern','ford/shelf','kilns/talus','basin/midden','absence-drift'].includes(m.name)) {
      assert(previous instanceof InstancedMesh);
      assert.equal(m.count, previous.count);
      for (let j = 0; j < m.count; j++) {
        m.getMatrixAt(j,a);
        previous.getMatrixAt(j,b);
        const v = b.elements;
        close(a.elements[13], v[13] + terrainLift(s,v[12],v[14]), m.name);
        if (worldId === 'crystal-fibre' && m.name !== 'absence-drift') {
          // A missed random draw in an aisle would also move instances far outside it.
          close(a.elements[12], v[12], m.name+' x');
          close(a.elements[14], v[14], m.name+' z');
          let core = false, untouched = true;
          for (const roof of roofs) {
            const dx = Math.abs(v[12]-roof.x), dz = Math.abs(v[14]-roof.y);
            const wide = roof.sizeX >= roof.sizeY;
            const side = wide ? dz : dx;
            const end = (wide ? dx : dz) - Math.max(roof.sizeX,roof.sizeY)/2;
            // Allow for individual blades and chips scattered around their clump's root.
            if (side < 12 && end < 4) core = true;
            if (side < 32 && end < 24) untouched = false;
          }
          if (untouched) close(height(a),height(b),m.name+' outside');
          if (core) {
            assert(height(a) <= height(b) * (m.name === 'stone' ? .94 : .25), m.name+' in aisle');
            trodden++;
          }
        }
        instances++;
      }
      continue;
    }
    if (m === environment.bed) continue;
    const hollow = ['crystal-absence','kilns/flue','basin/pool'].includes(m.name);
    if (hollow) holes++;
    else if (m.geometry.hasAttribute('reliefHeight')) rocks++;
    else continue;
    const current = m.geometry.getAttribute('position'), original = previous.geometry.getAttribute('position');
    assert.equal(current.count, original.count);
    for (let k = 0; k < current.count; k++) {
      const x = original.getX(k) + m.position.x, z = original.getZ(k) + m.position.z;
      close(current.getY(k), original.getY(k) + terrainLift(s,x,z), m.name);
    }
  }
  assert(instances > 100);
  if (worldId === 'crystal-fibre') assert(trodden > 0);
  assert.equal(rocks, world.meshes.length);
  assert.equal(holes, world.crystalSpace!.hollows.length);
  console.log(worldId, {triangles, instances, rocks, holes, trodden});
}
check('crystal-fibre',156);
check('cinder-ridge',92);
check('ruptured-film',156);
