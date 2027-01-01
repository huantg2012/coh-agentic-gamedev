import assert from 'node:assert/strict';
import * as T from 'three';
import { surfaceBlockCells, trialCover, type RiftSurface } from '@/generation/world-study/rift-surface';
import { weatherAt, weatherFloor } from '@/generation/world-study/rift-weather';
import { crossesCanopy, precipitationFloor, registerCanopy } from '@/systems/crystal/rift-roof';
import { buildRiftStructures } from '@/systems/crystal/rift-structures';
import { precipitation } from '@/systems/crystal/precipitation';

const n = 24 * 24;
const field: RiftSurface = {
  unit: 8,
  cols: 24,
  rows: 24,
  heights: new Float32Array(n).fill(4),
  cover: new Float32Array(n),
  blocked: new Uint8Array(n),
  ramps: new Uint8Array(n),
  ceiling: new Float32Array(n),
  decks: [],
  districts: { archetype: 'inlet', places: [], links: [], name: '' },
  structures: [
    { x: 56, y: 56, sizeX: 64, sizeY: 64, height: 6, bottom: 44, kind: 'roof', place: 'shed' },
    { x: 128, y: 56, sizeX: 48, sizeY: 32, height: 30, bottom: 0, kind: 'supply', place: 'load' },
  ],
  weather: {
    sky: 'rain',
    light: 65,
    fog: 18,
    wind: 95,
    intensity: 100,
    cycle: { period: 44, swing: 0, phase: 0, mask: 20 },
  },
};
for (const b of field.structures)
  surfaceBlockCells(field, b, (i) => {
    if (b.bottom) field.ceiling[i] = b.bottom;
    else field.cover[i] = b.height;
  });

// An overhanging sloped roof, a narrow raised seam and two cargo levels.
// All vertices are already in the same world space as the terrain.
function panel(x: number, z: number, w: number, d: number, y: number, rise = 0) {
  const geometry = new T.BufferGeometry()
    .setAttribute(
      'position',
      new T.Float32BufferAttribute([x, y, z, x + w, y + rise, z, x, y, z + d, x + w, y + rise, z + d], 3),
    )
    .setIndex([0, 2, 1, 3, 1, 2]);
  return new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
}
const roof = panel(16, 16, 80, 80, 80, 24);
const seam = panel(55.8, 16, 0.4, 80, 110);
const load = panel(107, 40, 42, 28, 19);
const rim = panel(118, 46, 8, 18, 27, 3);
const meshes = [roof, seam, load, rim];
const prior = structuredClone(field);
registerCanopy(field, meshes);
registerCanopy({ ...field, structures: field.structures.slice(1) }, [load, rim]);
assert.deepEqual(field, prior);
assert.equal(precipitationFloor(prior, 40, 40), weatherFloor(field, 40, 40));
assert(crossesCanopy(field, 54, 102, 60, 58, 98, 60));
assert(!crossesCanopy(field, 54, 112, 60, 58, 111, 60));
function check(x: number, z: number) {
  const ray = new T.Raycaster(new T.Vector3(x, 144, z), new T.Vector3(0, -1, 0));
  const h = ray.intersectObjects(meshes, false)[0]?.point.y ?? 4;
  assert(Math.abs(precipitationFloor(field, x, z) - h) < 0.0001);
}
for (const [x, z] of [
  [17, 31],
  [44, 60],
  [56, 32],
  [87, 87],
  [105, 56],
  [116, 61],
  [122, 50],
] as const)
  check(x, z);

const scene = new T.Scene(),
  rain = precipitation(scene);
const buffer = (scene.getObjectByName('rift/precipitation') as T.LineSegments).geometry;
const vertices = buffer.getAttribute('position');
for (const sky of ['rain', 'ash', 'snow'] as const) {
  rain.update(weatherAt({ ...field.weather!, sky }, 1200), new T.Vector3(84, 70, 70), 1.2, field, 152);
  let hits = 0;
  for (let i = 0; i < buffer.drawRange.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    const floor = precipitationFloor(field, x, z);
    assert(y + 0.0001 >= floor);
    if (sky === 'rain' && !(i % 2) && vertices.getY(i + 1) > y && floor > 80) {
      assert(Math.abs(y - floor - 0.05) < 0.001);
      hits++;
    }
  }
  if (sky === 'rain') assert(hits > 0);
}
rain.dispose();
rim.geometry
  .translate(-122, 0, -55)
  .rotateY(Math.PI / 2)
  .translate(136, 0, 58);
registerCanopy(field, meshes);
check(122, 50);
check(136, 58);
registerCanopy(field, []);
assert.equal(precipitationFloor(field, 40, 40), weatherFloor(field, 40, 40));
assert.equal(precipitationFloor(field, 136, 58), weatherFloor(field, 136, 58));
for (const mesh of meshes) {
  mesh.geometry.dispose();
  mesh.material.dispose();
}
// Each hand-placed block has the same draft tag. One sits under the roof,
// the other stands outdoors. Both must remain visible in a cutaway.
for (const archetype of ['grove', 'ridge', 'inlet'] as const) {
  const blocks = [56, 128].map((x) => ({ ...trialCover, x, y: 56, kind: 'cover' as const, place: 'trial' }));
  const sample = { ...prior, districts: { ...prior.districts, archetype }, structures: blocks };
  const built = buildRiftStructures(sample);
  assert.equal(built.length, blocks.length);
  for (const [i, mesh] of built.entries()) {
    const box = new T.Box3().setFromObject(mesh);
    const size = box.getSize(new T.Vector3());
    assert.equal(size.x, trialCover.sizeX);
    assert.equal(size.z, trialCover.sizeY);
    // Bevels can finish just below the top of the nominal collision volume.
    assert.equal(Math.ceil(size.y), trialCover.height);
    assert.equal(box.getCenter(new T.Vector3()).x, blocks[i]!.x);
    const wear = mesh.geometry.getAttribute('treatment');
    let exposed = 0;
    for (let v = 0; v < wear.count; v++) exposed = Math.max(exposed, wear.getZ(v));
    assert.equal(exposed, i === 0 ? 0 : 1);
    mesh.geometry.dispose();
    for (const material of [mesh.material].flat()) material.dispose();
  }
}
console.log('斜屋顶、窄缝凸边与不同高度的货物均按模型截住雨、雪和灰。移动旋转后落点与射线一致。');
