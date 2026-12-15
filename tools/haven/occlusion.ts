// node --import tsx tools/haven/occlusion.ts
import assert from 'node:assert/strict';
import * as T from 'three';
import { LAST_LIGHT_SPAWN } from '../../src/systems/last-light-layout';
import { Foundry } from '../../src/systems/haven/forge';
import { ShoulderObstacles } from '../../src/systems/haven/shoulder-obstacles';
import { pumpingHouse } from '../../src/systems/haven/station';
import { stair } from '../../src/systems/haven/tide-masonry';

const scene = new T.Scene();
const house = pumpingHouse(scene, new Foundry(), { value: 0 });
const occluders: T.Object3D[] = [...house.occluders];
const origins = [new T.Vector3().copy(LAST_LIGHT_SPAWN)];
for (const [id, device] of house.devices) {
  if (id === 'rift') continue;
  occluders.push(device.children[0]!);
  origins.push(device.position.clone());
}
for (const t of [0, 0.5, 1])
  origins.push(new T.Vector3(
    stair.x - t * stair.run * Math.sin(stair.yaw),
    t * stair.height,
    stair.z - t * stair.run * Math.cos(stair.yaw),
  ));

scene.updateMatrixWorld();
const obstacles = new ShoulderObstacles(occluders);
const cast = new T.Raycaster();
let hits = 0;
let misses = 0;
let nativeMs = 0;
let indexedMs = 0;
for (const origin of origins) {
  cast.ray.origin.copy(origin);
  cast.ray.origin.y += 1.33;
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI / 12;
    cast.far = 1.72 + (i % 2) * 1.6;
    cast.ray.direction.set(Math.sin(angle), ((i % 3) - 1) * 0.77, Math.cos(angle)).normalize();
    const start = performance.now();
    const expected = cast.intersectObjects(occluders, true)[0]?.distance ?? Infinity;
    const mid = performance.now();
    const actual = obstacles.nearest(cast);
    nativeMs += mid - start;
    indexedMs += performance.now() - mid;
    assert.equal(actual, expected, 'camera clearance at ' + origin.toArray() + ' / ' + angle);
    if (Number.isFinite(actual)) hits++;
    else misses++;
  }
}
assert(hits && misses);
console.log({ hits, misses, nativeMs, indexedMs });
