import assert from 'node:assert/strict';
import {
  createLastLightMovementState,
  stepLastLightMovement,
  canStandLastLight,
} from '../../src/systems/last-light-locomotion';
import { LAST_LIGHT_WORLD_WALK_SPEED as speed } from '../../src/systems/last-light-layout';

for (const yaw of [0, 0.38, Math.PI / 2, -Math.PI / 2, Math.PI, 9.7]) {
  for (const [x, y] of [
    [0, -1],
    [1, 0],
    [1, 1],
    [-1, 0],
    [0, 1],
  ] as const) {
    const s = createLastLightMovementState();
    const { x: x0, z: z0 } = s;
    stepLastLightMovement(s, { x, y }, 100, speed, yaw);
    const d = (0.1 * speed) / Math.hypot(x, y);
    assert(Math.abs(s.x - x0 - d * (x * Math.cos(yaw) + y * Math.sin(yaw))) < 1e-6);
    assert(Math.abs(s.z - z0 - d * (y * Math.cos(yaw) - x * Math.sin(yaw))) < 1e-6);
  }
}
const s = createLastLightMovementState();
function walk(x: number, z: number) {
  const visited = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const distance = Math.hypot(s.x - x, s.z - z);
    if (distance < 0.03) return visited;
    stepLastLightMovement(
      s,
      { x: 0, y: -1 },
      Math.min(40, (distance * 1000) / speed),
      speed,
      Math.atan2(s.x - x, s.z - z),
    );
    assert(canStandLastLight(s, s.route));
    visited.add(s.route);
  }
  throw Error(JSON.stringify({ s, x, z }));
}
walk(1.83, -0.102);
const up = walk(3.71, -4.49);
assert(up.has('west-ramp') && up.has('upper'));
walk(3.5, -4);
const down = walk(1.83, -0.102);
assert(down.has('west-ramp') && down.has('main'));
console.log('PASS 30 orbit directions, normalized diagonals, continuous ramp ascent and descent');
