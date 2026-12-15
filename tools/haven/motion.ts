import assert from 'node:assert/strict';
import {
  createLastLightMovementState,
  stepLastLightMovement,
  canStandLastLight,
  getLastLightInteractionDistance,
  getLastLightObservation,
} from '../../src/systems/last-light-locomotion';
import {
  LAST_LIGHT_FOOT_RADIUS,
  LAST_LIGHT_MAX_STEP_MS,
  LAST_LIGHT_WORLD_WALK_SPEED as speed,
} from '../../src/systems/last-light-layout';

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
// The route plate uses actual post-collision feet, including both passes over the stair.
export const routeTrace = {
  samples: [{ ...s }],
  stops: [] as { key: Parameters<typeof getLastLightInteractionDistance>[1]; index: number }[],
};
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
    routeTrace.samples.push({ ...s });
    visited.add(s.route);
  }
  throw Error(JSON.stringify({ s, x, z }));
}
function reach(key: Parameters<typeof getLastLightInteractionDistance>[1]) {
  assert(Number.isFinite(getLastLightInteractionDistance(s, key)), key + ' ' + JSON.stringify(s));
  if (key === 'storage' || key === 'core' || key === 'purifier')
    assert(
      getLastLightObservation(s, key.toUpperCase() as 'STORAGE' | 'CORE' | 'PURIFIER').visible,
      key + ' hidden',
    );
  routeTrace.stops.push({ key, index: routeTrace.samples.length - 1 });
}
reach('rest');
walk(1.37, 3.57);
reach('rift');
walk(-0.804, 1.721);
reach('purifier');
walk(-2.005, -2.279);
reach('offering');
walk(1, -4.8);
walk(2.8, 0.85);
walk(5.6, -0.15);
const up = walk(8.96, -4.63);
assert(up.has('west-ramp') && up.has('upper'));
walk(11.75, -3.84);
reach('storage');
walk(8.96, -4.63);
walk(7.63, -5.63);
walk(5.65, -4.16);
reach('growth');
walk(7.63, -5.63);
walk(8.96, -4.63);
const down = walk(5.6, -0.15);
assert(down.has('west-ramp') && down.has('main'));
walk(7.45, 1.3);
walk(10.63, 2.25);
reach('core');
walk(8.35, 4.75);
walk(5.372, 4.901);
reach('rest');
for (const [x, y, z, route] of [
  [1.57, 0, 4.79, 'main'],
  [3.5, 0, -4, 'main'],
  [5.65, 2.6, -6, 'upper'],
  [11.76, 2.6, -5, 'upper'],
  [5.8, 0, 3.95, 'main'],
  [15.5, 0, 2, 'main'],
  [7.5, 0, -2, 'main'],
] as const)
  assert(!canStandLastLight({ x, y, z }, route));

// Independent survey of the 2.70 × 4.50 m stair, starting at its lower west
// corner. Local +X is across the treads. Forward climbs towards the gallery.
const yaw = Math.atan2(-0.6, 0.8);
const width = 2.7,
  run = 4.5,
  radius = 0.22;
assert.equal(LAST_LIGHT_FOOT_RADIUS, radius);
assert.equal(LAST_LIGHT_MAX_STEP_MS, 100);
function stairPoint(across: number, along: number) {
  return {
    x: 4.82 + 0.8 * across + 0.6 * along,
    z: -1.36 + 0.6 * across - 0.8 * along,
    y: 2.6 * Math.max(0, Math.min(1, along / run)),
  };
}
function crossStair(across: number, sign: number, ms: number) {
  const start = sign > 0 ? -0.33 : run + 0.33;
  const p = createLastLightMovementState(stairPoint(across, start), sign > 0 ? 'main' : 'upper');
  const increment = (sign * Math.min(ms, 100) * speed) / 1000;
  const frames = Math.ceil((run + 0.66) / Math.abs(increment));
  const layers = [p.route];
  for (let frame = 1; frame <= frames; frame++) {
    stepLastLightMovement(p, { x: 0, y: -sign }, ms, speed, yaw);
    const along = start + frame * increment;
    const expected = stairPoint(across, along);
    // Check each physical sample including both seams. A snap, sideways drift
    // or pause at a corner must fail even if the final layer would be correct.
    if (
      Math.hypot(p.x - expected.x, p.y - expected.y, p.z - expected.z) > 1e-6 ||
      !canStandLastLight(p, p.route)
    ) {
      assert.fail(JSON.stringify({ across, start, frame, ms, expected, actual: p }));
    }
    if (p.route !== layers[layers.length - 1]) layers.push(p.route);
  }
  assert.deepEqual(layers, sign > 0 ? ['main', 'west-ramp', 'upper'] : ['upper', 'west-ramp', 'main']);
}
// Include exact tangencies at 220 and 2480 mm. Keep this independent of the
// single continuous walkthrough recorded above for the workshop route plate.
for (const sign of [-1, 1]) {
  for (let mm = 220; mm <= 2480; mm++) crossStair(mm / 1000, sign, 100);
  for (const across of [radius, width / 2, width - radius]) {
    crossStair(across, sign, 1000 / 60);
    crossStair(across, sign, 2000);
  }
}

// Deliberately exceed the distance to the far rail in a single call. The
// source floor must hold and contact must stop the entire foot short of it.
function pressSide(
  across: number,
  along: number,
  route: 'main' | 'west-ramp' | 'upper',
  sign: number,
  limit: number,
) {
  const p = createLastLightMovementState(stairPoint(across, along), route);
  const y = p.y;
  stepLastLightMovement(p, { x: sign, y: 0 }, 100, 65, yaw);
  const target = stairPoint(limit, along);
  assert.equal(p.route, route);
  assert(canStandLastLight(p, route));
  assert(
    Math.hypot(p.x - target.x, p.z - target.z, p.y - y) < 0.00002,
    JSON.stringify({ across, along, route, limit, p }),
  );
}
for (const along of [0.05, 0.35, 1.1, 2.25, 3.1, 4.15, 4.45]) {
  for (const sign of [-1, 1]) {
    const limit = sign < 0 ? radius : width - radius;
    assert(!canStandLastLight(stairPoint(limit + sign * 0.001, along), 'west-ramp'));
    pressSide(width / 2, along, 'west-ramp', sign, limit);
  }
}
pressSide(-0.35, 1.1, 'main', 1, -radius);
pressSide(-0.35, 3.1, 'upper', 1, -radius);
pressSide(width + 0.35, 2.25, 'main', -1, width + radius);
console.log(
  'PASS 2261 stair lanes × both directions, 60 Hz and long frames at edges and center, 17 side impacts',
);
console.log(
  'PASS 30 orbit directions, normalized diagonals, 7 approaches on foot, observation, stair ascent/descent, void, walls and solids',
);
