// TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/haven/check-machinery.mjs
import assert from 'node:assert/strict';
import * as T from 'three';
import { Foundry } from '../../src/systems/haven/forge.ts';
import { tideGate } from '../../src/systems/haven/tide-gate.ts';
import { tideDevices } from '../../src/systems/haven/tide-devices.ts';
import { LAST_LIGHT_STATIONS } from '../../src/systems/last-light-layout.ts';

const clock = { value: 0 },
  f = new Foundry(),
  scene = new T.Scene();
const tick = tideGate(scene, f, clock);
const [wheel, crank, rod, piston] = ['潮轮', '偏心曲柄', '连杆', '活塞杆'].map((name) => {
  const node = scene.getObjectByName(name);
  assert(node, name);
  return node;
});
const initial = wheel.rotation.z;
let low = Infinity,
  high = -Infinity,
  previous = Infinity,
  gap = 0;
// Check the pin centres in the gate's local XY plane. The crank and rod sit
// at different axial depths, joined by the projecting pin.
for (let i = 0; i < 3720; i++) {
  clock.value = i / 60;
  tick();
  assert.equal(wheel.rotation.z, crank.rotation.z);
  assert(crank.rotation.z < previous, 'pump reversed or stalled');
  previous = crank.rotation.z;
  const pin = new T.Vector3(0.476, 0, 0).applyEuler(crank.rotation).add(crank.position);
  const top = new T.Vector3(0, 0.8135, 0).applyEuler(rod.rotation).add(rod.position);
  const bottom = new T.Vector3(0, -0.8135, 0).applyEuler(rod.rotation).add(rod.position);
  gap = Math.max(gap, Math.hypot(pin.x - top.x, pin.y - top.y), bottom.distanceTo(piston.position));
  low = Math.min(low, piston.position.y);
  high = Math.max(high, piston.position.y);
}
assert(initial - previous > 2 * Math.PI);
assert(gap < 1e-6 && low - 0.244 > 2.701 && high + 0.169 < 4.316, 'linkage or travel limits');
assert(high - low > 0.95 && high - low < 0.96, 'piston stroke');
console.log('PASS 3720 samples, one full turn, stroke', high - low, 'm, max pin error', gap, 'm');

const model = tideDevices(scene, f, clock);
scene.updateMatrixWorld(true);
const edges = LAST_LIGHT_STATIONS.find((s) => s.key === 'rift').interaction.perimeter;
const cut = edges.map(([x, , z]) => new T.Vector2(x, z));
let vertices = 0;
model.devices.get('rift').traverse((o) => {
  if (!o.isMesh) return;
  const pos = o.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
    if (p.y > 0.07) continue;
    let inside = false;
    for (const [j, a] of cut.entries()) {
      const b = cut[(j + 1) % cut.length];
      if (a.y > p.z !== b.y > p.z && p.x < a.x + ((b.x - a.x) * (p.z - a.y)) / (b.y - a.y)) inside = !inside;
    }
    assert(inside, 'rift geometry intrudes into walkable floor');
    vertices++;
  }
});
assert(vertices > 0);
const ids = ['core', 'purifier', 'storage', 'growth', 'offering'];
const signal = (power) => {
  const state = {
    moduleHealth: { core: power, purifier: power, storage: power },
    offeringCharge: power,
    growthLevels: { a: 8 * power, b: 3 * power },
    thickenLevel: power,
  };
  model.update(state, 0);
  return ids.map((id) => {
    let g = 0;
    model.devices.get(id).traverse((o) => {
      if (o.material?.isMeshBasicMaterial) g += o.material.color.g;
    });
    return g;
  });
};
const full = signal(1),
  depleted = signal(0);
const light = scene.children.find((o) => o.isSprite && o.scale.x === 5);
const state = {
  moduleHealth: { core: 1, purifier: 1, storage: 1 },
  offeringCharge: 0,
  growthLevels: {},
  thickenLevel: 0,
};
for (const [i, id] of ids.entries()) {
  assert(full[i] > depleted[i], id + ' signal');
  model.pulse(id.toUpperCase(), new T.Vector3(-10, 3, 7));
  model.update(state, 0.017);
  const expected = model.devices.get(id).position.clone();
  expected.y += 1.4;
  assert(light.visible && light.position.distanceTo(expected) < 1e-5, id + ' pulse');
  model.update(state, 1);
  assert(!light.visible, 'stuck pulse');
}
console.log(
  'PASS',
  vertices,
  'low rift vertices within cut, five device signal changes, pulse positions and fade',
);
