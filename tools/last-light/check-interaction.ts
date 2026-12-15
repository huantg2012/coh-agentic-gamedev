import assert from 'node:assert/strict';
import {
  CHAMBER_DEVICE_WORLD_ANCHORS, LAST_LIGHT_FOOT_RADIUS, LAST_LIGHT_OBSTACLES,
  LAST_LIGHT_STATIONS, LAST_LIGHT_WORLD_WALK_SPEED,
  REST_WORLD_APPROACH, sampleLastLightSurface,
  type LastLightRoute, type WorldPoint,
} from '../../src/systems/last-light-layout.ts';
import {
  LAST_LIGHT_INTERACTION_PROFILES, LAST_LIGHT_INTERACTION_KEYS,
  chooseLastLightInteraction, lastLightInteractionDistance,
  type LastLightInteractionKey, type LastLightInteractionProfile,
} from '../../src/systems/last-light-interaction.ts';
import {
  canStandLastLight, createLastLightMovementState, getLastLightInteractionDistance,
  canInteractLastLight, stepLastLightMovement, lastLightProjectedWalkingSpeed,
  type LastLightMovementState,
} from '../../src/systems/last-light-locomotion.ts';
import { LAST_LIGHT_DATA } from '../../src/generated/tide-layout.ts';

const results: string[] = [];
const stateAt = (point: WorldPoint, route: LastLightRoute): LastLightMovementState => createLastLightMovementState(point, route);
const eligible = (state: LastLightMovementState, profile: LastLightInteractionProfile): boolean =>
  Number.isFinite(lastLightInteractionDistance(state, profile, canStandLastLight));
// Test the conservatory from the authored round base. Its straight plan-view
// segments are only a visual guide, never a source of expected interaction ranges.
const glasshouse = LAST_LIGHT_OBSTACLES.find(o => o.id === 'growth')!;
assert.equal(glasshouse.kind, 'circle');
const onRadius = (degrees: number, distance: number): WorldPoint => {
  const angle = glasshouse.yaw + degrees * Math.PI / 180;
  const radius = glasshouse.bounds[2]! + distance;
  return { x: glasshouse.position[0]! + radius * Math.sin(angle), y: glasshouse.position[1]!,
    z: glasshouse.position[2]! + radius * Math.cos(angle) };
};
let frontSamples = 0, sideSamples = 0, rearSamples = 0, approachSamples = 0;
for (const profile of LAST_LIGHT_INTERACTION_PROFILES) {
  const approach = profile.key === 'rest' ? REST_WORLD_APPROACH : CHAMBER_DEVICE_WORLD_ANCHORS[profile.key];
  assert(eligible(stateAt(approach, profile.route), profile), `${profile.key}: approved approach remains usable`);
  approachSamples++;
  let nearFront = 0, nearSide = 0;
  // The circular base and floor opening have independent tests below.
  const straight = profile.key !== 'rift' && profile.key !== 'growth';
  for (let edgeIndex = 0; straight && edgeIndex < profile.edges.length; edgeIndex++) {
    const edge = profile.edges[edgeIndex]!;
    for (const fraction of [.15, .5, .85]) {
      for (const distance of [LAST_LIGHT_FOOT_RADIUS + .012, .5, .9, 1.25]) {
        const point = { x: edge.a.x + (edge.b.x - edge.a.x) * fraction + edge.nx * distance,
          y: edge.a.y, z: edge.a.z + (edge.b.z - edge.a.z) * fraction + edge.nz * distance };
        if (!canStandLastLight(point, profile.route)) continue;
        assert(eligible(stateAt(point, profile.route), profile), `${profile.key}: legal ${edgeIndex ? 'front side' : 'front'} approach ${fraction} at ${distance}m lost interaction`);
        if (edgeIndex === 0) { frontSamples++; nearFront++; } else { sideSamples++; nearSide++; }
      }
    }
  }
  if (straight) {
    assert(nearFront >= 3, `${profile.key}: insufficient usable frontage`);
    if (profile.edges.length > 1) assert(nearSide >= 2, `${profile.key}: no reasonable side approach`);
  }
  const obstacle = LAST_LIGHT_OBSTACLES.find(item => item.id === profile.key);
  if (straight && obstacle && profile.backstop) {
    const front = profile.edges[0]!, center = profile.backstop;
    const depth = Math.abs((front.a.x - center.x) * center.nx + (front.a.z - center.z) * center.nz);
    for (const distance of [.24, .5, 1]) {
      const point = { x: center.x - center.nx * (depth + distance), y: front.a.y,
        z: center.z - center.nz * (depth + distance) };
      if (!canStandLastLight(point, profile.route)) continue;
      assert(!eligible(stateAt(point, profile.route), profile), `${profile.key}: rear face must not activate`);
      rearSamples++;
    }
  }
  const valid = stateAt(approach, profile.route);
  assert(!eligible({ ...valid, route: profile.route === 'main' ? 'upper' : 'main' }, profile), `${profile.key}: cross-floor activation`);
  assert(!eligible({ ...valid, y: valid.y + 2.6 }, profile), `${profile.key}: wrong physical height activation`);
  assert(!eligible({ ...valid, x: NaN }, profile), `${profile.key}: non-finite position activation`);
}
results.push(`${approachSamples} approved approaches, ${frontSamples} full-front and ${sideSamples} front-side positions; ${rearSamples} reachable rear positions rejected`);
results.push('all seven interactables reject wrong floor, height and invalid coordinates');

// Regression: a square interaction boundary around a round collider lost the
// prompt on both 45° approaches and granted excess reach farther out.
let usableArc = 0, blockedArc = 0, rearArc = 0, farArc = 0;
for (let degrees = -180; degrees < 180; degrees += 5) {
  const front = Math.abs(degrees) <= 90;
  for (let i = 0; i <= 47; i++) {
    const distance = .235 + .025 * i;
    const p = onRadius(degrees, distance);
    if (front && i === 0) assert(canStandLastLight(p, 'upper'), 'missing glasshouse contact at ' + degrees);
    if (!canStandLastLight(p, 'upper')) continue;
    const actual = getLastLightInteractionDistance(stateAt(p, 'upper'), 'growth');
    const label = 'growth ' + degrees + '° at ' + distance.toFixed(3) + 'm';
    if (!front) {
      assert.equal(actual, Infinity, label + ': rear activation');
      rearArc++;
    } else if (distance > 1.4) {
      assert.equal(actual, Infinity, label + ': exceeds physical reach');
      farArc++;
    } else if (degrees === 55 && distance > 1) {
      // Behind the stair notch there is floor under the feet, but not along
      // the radial reach. Reject these samples explicitly instead of skipping.
      assert(!canStandLastLight(onRadius(55, .96), 'upper'), 'stair notch fixture lost its break');
      assert.equal(actual, Infinity, label + ': reached through the upper floor break');
      blockedArc++;
    } else {
      assert(Math.abs(actual - distance) < 1e-6, label + ': wrong circular clearance ' + actual);
      usableArc++;
    }
  }
}
assert(usableArc > 1000 && blockedArc > 0 && rearArc > 0 && farArc > 0);
results.push(`${usableArc} exact glasshouse distances; ${blockedArc} interrupted, ${rearArc} rear and ${farArc} out-of-range samples rejected`);

// Drive the production camera-relative movement into both former blind spots.
// Keep holding forward after contact: the prompt must remain and feet must stop.
for (const degrees of [-45, 45]) {
  const state = stateAt(onRadius(degrees, .55), 'upper');
  for (let tick = 0; tick < 20; tick++) {
    stepLastLightMovement(state, { x: 0, y: -1 }, 100, LAST_LIGHT_WORLD_WALK_SPEED,
      glasshouse.yaw + degrees * Math.PI / 180);
    assert.equal(state.route, 'upper');
    assert(canStandLastLight(state, 'upper') && canInteractLastLight(state, 'growth'),
      'growth: losing clearance or interaction while pushing against ' + degrees + '°');
  }
  const foot = onRadius(degrees, LAST_LIGHT_FOOT_RADIUS);
  assert(Math.hypot(state.x - foot.x, state.z - foot.z) < .001, 'growth: movement must stop at the round base');
}
const againstStorage = stateAt({ x: 10, y: 2.6, z: -5.25 }, 'upper');
for (let tick = 0; tick < 20; tick++) {
  stepLastLightMovement(againstStorage, { x: 1, y: 0 }, 100, LAST_LIGHT_WORLD_WALK_SPEED, 0);
  assert(canStandLastLight(againstStorage, 'upper'), 'storage: feet entered the cabinet');
}
assert(Math.abs(againstStorage.x - (11.75 - 1.1 - LAST_LIGHT_FOOT_RADIUS)) < .001,
  'storage: must stop one foot radius from the west face');
results.push('two diagonal approaches maintain glasshouse interaction up to contact; storage west face stops movement');

// These positions come from the authored floor cut, not interaction.edges:
// copying the old single threshold into expected test points hid both banks.
const riftStation = LAST_LIGHT_STATIONS.find(station => station.key === 'rift')!;
const rift = LAST_LIGHT_INTERACTION_PROFILES.find(profile => profile.key === 'rift')!;
const riftPoint = (x: number, z: number): WorldPoint => {
  const c = Math.cos(riftStation.yaw), s = Math.sin(riftStation.yaw);
  return { x: riftStation.position[0]! + x * c + z * s, y: 0,
    z: riftStation.position[2]! - x * s + z * c };
};
let riftWrapSamples = 0;
const assertRiftBank = (x: number, z: number, label: string): void => {
  const point = riftPoint(x, z), state = stateAt(point, 'main');
  assert(canStandLastLight(point, 'main'), `rift ${label}: fixture must support the complete foot circle`);
  assert(canInteractLastLight(state, 'rift'), `rift ${label} local (${x.toFixed(3)}, ${z.toFixed(3)}): reachable floor bank must activate without retreating to the inner threshold`);
  assert(eligible(state, rift), `rift ${label}: profile and gameplay eligibility disagree`);
  riftWrapSamples++;
};
for (const x of [-.65, .65]) {
  const end = x < 0 ? 1.6 : 2.4;
  // Dense, uninterrupted corridors from the inner end along each real bank.
  for (let i = 0; i <= Math.round((end + .65) / .025); i++) {
    assertRiftBank(x, Math.min(end, -.65 + i * .025), x < 0 ? 'left bank' : 'right bank');
  }
}
for (let i = 0; i <= 52; i++) assertRiftBank(-.65 + i * .025, -.65, 'inner end');
for (const degrees of [210, 230, 250, 270, 290, 310, 330]) {
  const angle = degrees * Math.PI / 180;
  assertRiftBank(-.05 + Math.cos(angle) * .27, -.29 + Math.sin(angle) * .27, `convex inner corner ${degrees}°`);
}
results.push(`${riftWrapSamples} independently located rift bank, inner-end and convex-corner positions form continuous usable approaches`);

// Invalid feet are intentional query inputs here, never legitimate spawns.
// The production spawn constructor correctly rejects these before interaction.
const riftQueryState = stateAt(CHAMBER_DEVICE_WORLD_ANCHORS.rift, 'main');
const invalidRiftState = (point: WorldPoint): LastLightMovementState => ({ ...riftQueryState, ...point });
for (const x of [-.55, .55]) {
  const point = riftPoint(x, .8);
  assert(sampleLastLightSurface('main', point.x, point.z), 'rift partial-foot fixture must have floor under its center');
  assert(!canStandLastLight(point, 'main'), 'rift bank must require support under the full foot circle');
  assert(!canInteractLastLight(invalidRiftState(point), 'rift'), 'rift must reject partial-foot bank positions');
}
for (const [x, z] of [[0, 0], [0, .6], [0, 1.2], [0, 2], [-.65, 2], [0, 2.8]]) {
  const point = riftPoint(x!, z!);
  assert(!canStandLastLight(point, 'main'), 'rift opening/outside fixture must be unwalkable');
  assert(!canInteractLastLight(invalidRiftState(point), 'rift'), 'rift perimeter must not grant interaction in the opening or off the platform');
}
const restCollider = LAST_LIGHT_OBSTACLES.find(obstacle => obstacle.id === 'rest')!;
const restX = restCollider.bounds[2]! - .03, restZ = restCollider.bounds[1]! + .03;
const restC = Math.cos(restCollider.yaw), restS = Math.sin(restCollider.yaw);
const blockedBank = { x: restCollider.position[0]! + restX * restC + restZ * restS, y: 0,
  z: restCollider.position[2]! - restX * restS + restZ * restC };
let blockedDistance = Infinity;
for (let i = 0; i < LAST_LIGHT_DATA.riftCut.length; i++) {
  const a = LAST_LIGHT_DATA.riftCut[i]!, b = LAST_LIGHT_DATA.riftCut[(i + 1) % LAST_LIGHT_DATA.riftCut.length]!;
  const dx = b[0]! - a[0]!, dz = b[1]! - a[1]!;
  const t = Math.max(0, Math.min(1, ((blockedBank.x - a[0]!) * dx + (blockedBank.z - a[1]!) * dz) / (dx * dx + dz * dz)));
  blockedDistance = Math.min(blockedDistance, Math.hypot(blockedBank.x - a[0]! - t * dx, blockedBank.z - a[1]! - t * dz));
}
assert(blockedDistance < rift.reach, 'rift obstacle fixture must be inside geometric interaction reach');
assert(sampleLastLightSurface('main', blockedBank.x, blockedBank.z), 'rift obstacle fixture must have a real floor');
assert(!canStandLastLight(blockedBank, 'main'), 'rift obstacle fixture must be blocked by the actual rest collider');
assert(!canInteractLastLight(invalidRiftState(blockedBank), 'rift'), 'rift proximity may not bypass a solid obstacle');
const validBank = stateAt(riftPoint(.65, .8), 'main');
assert(!eligible({ ...validBank, route: 'upper' }, rift), 'rift side bank must reject another storey');
assert(!eligible({ ...validBank, y: 2.6 }, rift), 'rift side bank must reject another physical height');
results.push('rift wrap preserves complete-foot support, actual cut/platform limits, nearby solid obstacles and storey/height rejection');

// The reported failure: feet close to either end of the purifier frontage are
// separated from the old parking point by the machine's own expanded base.
const purifier = LAST_LIGHT_INTERACTION_PROFILES.find(profile => profile.key === 'purifier')!;
const front = purifier.edges[0]!;
for (const fraction of [.04, .12, .5, .88, .96]) {
  const point = { x: front.a.x + (front.b.x - front.a.x) * fraction + front.nx * .235,
    y: front.a.y, z: front.a.z + (front.b.z - front.a.z) * fraction + front.nz * .235 };
  const state = stateAt(point, purifier.route);
  assert(canInteractLastLight(state, 'purifier'), `purifier close face ${fraction}: must not require retreat`);
  // Repeated diagonal pressure against the real collider keeps the same prompt,
  // including contact sliding. This runs the production movement, not teleport.
  for (let tick = 0; tick < 20; tick++) {
    const input = { x: -1, y: -1 };
    stepLastLightMovement(state, input, 1000 / 60, lastLightProjectedWalkingSpeed(state, input, 1.8));
    if ((state.x - point.x) ** 2 + (state.z - point.z) ** 2 < .04) {
      assert(canInteractLastLight(state, 'purifier'), 'near-contact movement may not lose the purifier prompt');
    }
  }
}
results.push('purifier entire close operating face and diagonal contact motion retain interaction');

// Isolate the line-of-reach test with two legal endpoints, an in-range
// synthetic operating edge and a real obstruction halfway along the route.
// A positive control proves that the same edge is usable from its own side.
function assertBarrier(route: 'main' | 'upper', start: number, end: number, z: number, mid: number, kind: 'stair' | 'solid') {
  const y = route === 'main' ? 0 : 2.6;
  const at = (x: number): WorldPoint => ({x, y, z});
  const from = stateAt(at(start), route);
  const to = stateAt(at(end - LAST_LIGHT_FOOT_RADIUS - .025), route);
  const probe: LastLightInteractionProfile = { key: 'storage', route, reach: 8,
    edges: [{ a: {x: end, y, z: z - .1}, b: {x: end, y, z: z + .1}, nx: -1, nz: 0 }] };
  const label = route + ' ' + kind;
  assert(end - start < probe.reach && eligible(to, probe), label + ': invalid operating edge');
  assert(!canStandLastLight(at(mid), route), label + ': crossing must be blocked');
  if (kind === 'stair') {
    assert(!sampleLastLightSurface(route, mid, z), label + ': missing floor fixture was filled');
    assert(sampleLastLightSurface('west-ramp', mid, z), label + ': fixture should cross stair projection');
  } else {
    assert(sampleLastLightSurface(route, mid, z), label + ': expected a solid on supported floor');
  }
  assert(!eligible(from, probe), label + ': interaction crossed the obstruction');
}
assertBarrier('main', 4.6, 9.5, -2.35, 7.25, 'stair');
assertBarrier('upper', 5.7, 11.7, -4.15, 7.7, 'stair');
assertBarrier('upper', 10, 13.5, -5.25, 11.75, 'solid');
const slope = stateAt({ x: 7.25, y: 1.3, z: -2.35 }, 'west-ramp');
assert(Math.abs(slope.y - 1.3) < 1e-6, 'fixture must stand midway up the stair');
for (const profile of LAST_LIGHT_INTERACTION_PROFILES) assert(!eligible(slope, profile), 'ramp must not reach either storey through projection');
results.push('actual floor breaks at both stair levels, the solid storage cabinet and ramp/storey separation block reach');

// Distances are physical edge distances. A tie has deterministic order; a
// small candidate crossover does not flicker, but leaving clears immediately.
const distances = Object.fromEntries(LAST_LIGHT_INTERACTION_KEYS.map(key => [key, Infinity])) as Record<LastLightInteractionKey, number>;
assert.equal(chooseLastLightInteraction(distances, null), null);
distances.purifier = .7; distances.rift = .7;
assert.equal(chooseLastLightInteraction(distances, null), 'purifier');
for (const jitter of [.01, -.03, .06, -.01]) {
  distances.rift = .7 + jitter;
  assert.equal(chooseLastLightInteraction(distances, 'purifier'), 'purifier');
}
distances.rift = .5;
assert.equal(chooseLastLightInteraction(distances, 'purifier'), 'rift');
distances.rift = Infinity;
assert.equal(chooseLastLightInteraction(distances, 'rift'), 'purifier');
distances.purifier = Infinity;
assert.equal(chooseLastLightInteraction(distances, 'purifier'), null);
results.push('deterministic nearest edge selection, 0.16m switch hysteresis and immediate invalidation');

// Verify that eligible belts are continuous all the way to the physical foot
// limit; no annulus where retreating activates but touching loses the target.
let continuousSamples = 0;
for (const profile of LAST_LIGHT_INTERACTION_PROFILES) {
  if (profile.key === 'rift' || profile.key === 'growth') continue; // Perimeter and radial sweeps above.
  const edge = profile.edges[0]!;
  for (let distance = .235; distance <= 1.39; distance += .025) {
    const point = { x: (edge.a.x + edge.b.x) / 2 + edge.nx * distance,
      y: edge.a.y, z: (edge.a.z + edge.b.z) / 2 + edge.nz * distance };
    const surface = sampleLastLightSurface(profile.route, point.x, point.z);
    if (!surface || !canStandLastLight(point, profile.route)) continue;
    const state = stateAt(point, profile.route);
    assert(Number.isFinite(getLastLightInteractionDistance(state, profile.key)), `${profile.key}: hole in operating belt at ${distance}`);
    continuousSamples++;
  }
}
results.push(`${continuousSamples} continuous approach samples from contact to reach limit`);
console.log(JSON.stringify({ passed: results.length, checks: results }, null, 2));
