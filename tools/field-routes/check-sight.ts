/** Measure real terrain, not the target area in the planning table. The
 * original signatures use seed 2 of the shipped three-patrol-policy worlds. */
import assert from 'node:assert/strict';
import { POLLUTION_GRADE_DEFINITIONS } from '@/generated/rift-pollution-grade-data';
import { createR100AutomaticRecipe, createR100ProductionRecipe, validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { isPollutionGradeDefinition } from '@/generation/world-study/pollution-grade';
import { generatedRiftIdentity } from '@/generation/rift-generation-identity';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { ContaminationHostSystem } from '@/systems/contamination-host-system';
import { CrystalExposure } from '@/systems/crystal/exposure';
import { crystalFloors } from '@/systems/rift-host-manifest';
import { TileGrid } from '@/systems/tile-grid';
import { surfaceLayerStep, surfaceRay, validSurfaceLayer } from '@/generation/world-study/rift-surface';
import { isVolumeDangerousAt } from '@/systems/volume-presence';
import { GAME_CONSTANTS } from '@/config/constants';
import { keeperEyeHeight, metresText, riftMetres } from '@/config/rift-distance';
import { departureExposure, forecastSight } from '@/systems/rift-sight';
import { createLightEaterSample, lightEaterForwardSight, sampleLightEater } from '@/systems/vision-light-eater';
import { InventoryStore } from '@/systems/inventory-store';
import { specimen } from '@/systems/arsenal/cases';
import { survivalWithGear } from '@/systems/survival-attributes';
import { hasLineOfSight } from '@/utils/grid-raycast';
import type { Vector2 } from '@/types/game-types';

// A metre in the field follows the full body rig, not a tile or the near camera.
assert(Math.abs(riftMetres(keeperEyeHeight) - 1.62) < 1e-10);
const horizons = (['low','medium','severe'] as const).map(g => metresText(forecastSight(g, 15, 0)));
assert.deepEqual(horizons, ['14.7 米', '11.2 米', '8.5 米']);
// Facing up, the legacy shoulder lantern is behind the player and off axis.
// A circle enclosing every possible direction would overstate the range.
const shoulderState = {
  bodyX: 0, bodyY: 0, lampX: -6.85, lampY: 5.65, elapsedMs: 0, pollution: 15, assimilation: 0,
  perceptionRadius: forecastSight('medium', 15, 0),
};
assert.equal(metresText(lightEaterForwardSight(shoulderState, -Math.PI / 2)), '10.9 米');
assert.equal(lightEaterForwardSight({ ...shoulderState, lampX: 0, lampY: 0 }, 1.04), shoulderState.perceptionRadius);
assert.equal(lightEaterForwardSight({ ...shoulderState, perceptionRadius: 1 }, 0), 0);
assert.equal(lightEaterForwardSight({ ...shoulderState, lampX: -3, lampY: 0, perceptionRadius: 1 }, 0), 0);
const effects = [
  { type:'initial_chaos', value:8, duration:'next_sortie' },
  { type:'vision_reduction', value:.2, duration:'next_sortie' },
  { type:'vision_reduction', value:.1, duration:'next_sortie' },
] as const;
const opening = departureExposure(15, effects);
assert.equal(opening.pollution, 23);
assert(Math.abs(opening.visionScale - .72) < 1e-10);
assert.equal(departureExposure(15, [...effects,...effects,...effects]).visionScale, GAME_CONSTANTS.VISIBILITY.MIN_RADIUS_SCALE);
assert(Math.abs(forecastSight('low', 23, 21, 14, opening.visionScale) /
  forecastSight('low', 23, 21) - 1.14 * .72) < 1e-10);
console.log('开场视距', horizons.join(' / '), '供奉、行装与眼高比例通过');

// A legal nine-piece loadout can put the lamp inside the deepest fog.
// At this point in the drifting field the 99 → 100 step used to restore
// a vanished target, even with no cold light from assimilation.
const veiled = new InventoryStore();
const outfit = veiled.getState();
for (const [slot, id] of [
  ['weaponId', 'short_knife'], ['headId', 'head_felt'], ['maskId', 'mask_ear'],
  ['coatId', 'coat_canvas'], ['wristId', 'wrist_sleeve'], ['handId', 'hand_rubber'],
  ['waistId', 'waist_tools'], ['legId', 'leg_wrap'], ['footId', 'foot_soft'],
] as const) {
  const piece = specimen(id);
  outfit.items.push(piece);
  outfit.equipment[slot] = piece.id;
}
assert(veiled.loadState(outfit));
assert(veiled.beginRun('veiled-sight', { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
  combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2 }).ok);
const lamp = { lampX: 376, lampY: 160, bodyX: 376, bodyY: 160, elapsedMs: 60000, assimilation: 0 };
const sample = createLightEaterSample();
for (const pollution of [99, 100]) {
  const gear = veiled.getAttributes(pollution);
  const worn = survivalWithGear(gear, gear.condition.weight, gear.condition.capacity);
  assert.equal(worn.sightPercent, -54);
  const radius = forecastSight('severe', pollution, 0, worn.sightPercent);
  const light = { ...lamp, pollution, warmRadius: radius, perceptionRadius: radius };
  assert.equal(sampleLightEater(sample, 396, 160, light).transmission, 0, '浓雾中的目标不应因污染升高而重新显现');
  assert(sampleLightEater(sample, lamp.lampX, lamp.lampY, light).warm > 0);
}

// Only the unused Phaser drawing surface is a stub. The host system applies
// real colony nucleus clipping and the moving, porous volume density fields.
const graphic: unknown = new Proxy({}, { get: () => () => graphic });
const scene = { add: { graphics: () => graphic } } as Parameters<ContaminationHostSystem['create']>[0];

function liveCoverage({ layout, native, metadata }: ReturnType<typeof createR100ProductionMap>) {
  assert(native?.crystalPopulation);
  const hosts = new ContaminationHostSystem();
  const hostGrid = new TileGrid(native.hostTileMap);
  const exposure = new CrystalExposure(native.crystalPopulation, () => {});
  const { surface } = native;
  const sight = new TileGrid(layout.tileMap, surface);
  hosts.create(scene, { ...layout, tileMap: native.hostTileMap }, null, null, () => 1,
    { liveMotion: true, occluders: hostGrid, sightGrid: sight, crystalExposure: exposure });
  hosts.setSkipPaint(true);
  layout.contaminationPins.paintFloors.forEach((pin, i) =>
    hosts.setStepFloors('ENM_BING_' + String(i + 1).padStart(2, '0'),
      crystalFloors(pin.floorCol, pin.floorRow, hostGrid)));
  const subjects = hosts.getSubjects();
  const ground = subjects.filter(s => s.form.portfolio === 'bing');
  const air = subjects.filter(s => s.form.portfolio === 'ding');
  assert.equal(ground.length, native.gradeDefinition.paintCount);
  assert.equal(air.length, native.gradeDefinition.volumeCount);
  const paint = new Set<number>();
  const tileAt = (x: number, y: number) =>
    Math.floor(y / hostGrid.tileSize) * hostGrid.cols + Math.floor(x / hostGrid.tileSize);
  for (const host of ground) {
    const tiles = hosts.getColonyTiles(host.id);
    assert(tiles.length > 0, host.id);
    for (const p of tiles) paint.add(tileAt(p.x, p.y));
  }

  // Production expands the outer paths after measuring the core map. Count
  // only body centres connected to spawn on the final 8px movement grid.
  const body = nativeBodyCollision(native, layout);
  const { cols, rows, tileSize: step } = layout.tileMap;
  const half = metadata.bodySize / 2;
  assert(step <= 2 * half); // Adjacent axial body boxes cover the whole sweep.
  const cell = (p: Vector2) => Math.floor(p.y / step) * cols + Math.floor(p.x / step);
  const centre = (i: number) => ({ x: (i % cols + .5) * step, y: (Math.floor(i / cols) + .5) * step });
  // A guaranteed dry route must work on the ground without taking a bridge.
  const supported = Uint8Array.from({ length: cols * rows }, (_, i) => {
    const p = centre(i);
    return Number(body.supports(p, half, half) && (!surface || validSurfaceLayer(surface, p, 0)));
  });
  const start = cell(layout.spawnPoint);
  function flood(blocked: ReadonlySet<number>) {
    const reached = new Set([start]);
    assert(supported[start] && !blocked.has(start), 'unsafe spawn');
    for (const i of reached) {
      for (const j of [i - cols, i + cols, i - 1, i + 1]) {
        if (supported[j] && !reached.has(j) && !blocked.has(j)
          && (!surface || surfaceLayerStep(surface, centre(i), centre(j), 0) === 0)) reached.add(j);
      }
    }
    return reached;
  }
  const reachable = flood(new Set());
  const floor = new Set<number>();
  for (const i of reachable) {
    const { x, y } = centre(i);
    if (paint.has(tileAt(x, y))) floor.add(i);
  }
  const blocked = new Set(floor);
  let samples = 0, airSum = 0, unionSum = 0;
  for (let tick = 0; tick <= 100; tick++) {
    if (tick) hosts.update(100, layout.spawnPoint);
    assert(!exposure.active, 'spawn exposed');
    if (tick % 10) continue;
    const cloud = new Set<number>();
    for (const host of air) {
      const frame = hosts.getVolumePresenceFrame(host.id);
      assert(frame?.hasPresence, host.id);
      const r = frame.rect;
      let hits = 0;
      for (let y = r.y + step / 2; y < r.y + r.h; y += step)
        for (let x = r.x + step / 2; x < r.x + r.w; x += step) {
          const i = cell({ x, y });
          if (!reachable.has(i)) continue;
          // For route admission avoid even clear gaps in a cloud's full box.
          blocked.add(i);
          if (isVolumeDangerousAt(frame, x, y)) { cloud.add(i); hits++; }
        }
      assert(hits > 0, 'unreachable airborne anomaly ' + host.id);
    }
    samples++;
    airSum += cloud.size;
    unionSum += new Set([...floor, ...cloud]).size;
  }
  hosts.destroy();
  const dry = flood(blocked);
  assert(dry.has(cell(layout.extractionPoint.position)), 'no dry extraction route');
  const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
  const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
  for (const node of nodes) {
    let accessible = false;
    for (let dy = -radius; dy <= radius && !accessible; dy += step)
      for (let dx = -radius; dx <= radius; dx += step) {
        const p = { x: node.position.x + dx, y: node.position.y + dy };
        if (Math.hypot(dx, dy) <= radius && dry.has(cell(p)) && (surface
          ? surfaceRay(surface, p, node.position, 0, 0, keeperEyeHeight, 1.5)
          : hasLineOfSight(sight, p, node.position))) {
          accessible = true;
          break;
        }
      }
    assert(accessible, 'no dry search route to ' + node.id);
  }
  return {
    ground: 100 * floor.size / reachable.size,
    air: 100 * airSum / samples / reachable.size,
    union: 100 * unionSum / samples / reachable.size,
    density: subjects.length * 1e6 / (reachable.size * step * step),
    nodes: nodes.length,
  };
}

const previous = [
  ['crystal-fibre', 'low', '6c21234b', '58b9eae9'],
  ['crystal-fibre', 'medium', '6932e5c0', 'df6d8ca5'],
  ['crystal-fibre', 'severe', '83821879', '7dfa475c'],
  ['cinder-ridge', 'low', '78d70540', 'b4db211e'],
  ['cinder-ridge', 'medium', '921f5c2c', '4b38593e'],
  ['cinder-ridge', 'severe', '051bce33', '785702f8'],
  ['ruptured-film', 'low', 'e4dfb058', '273c4c45'],
  ['ruptured-film', 'medium', '989537c0', 'b83c5aa7'],
  ['ruptured-film', 'severe', '62a7875d', '9dbc5231'],
] as const;
let last = { sight: Infinity, density: 0, coverage: 0, live: { ground: 0, air: 0, union: 0, density: 0 } };
for (const [world, grade, dependency, signature] of previous) {
  const current = createR100ProductionRecipe(world, 2, grade);
  const currentGrade = current.gradeDefinition;
  const original = POLLUTION_GRADE_DEFINITIONS.find(row => row.id === grade)!;
  const prior = JSON.parse(JSON.stringify(createR100AutomaticRecipe(world, 2, grade, true, true)));
  // Reconstruct the v2 rules that were paid for before the new fog and pursuit balance.
  if (grade === 'severe') prior.contentDefinition.hunt.patrol.guardRange = 108;
  delete prior.gradeDefinition.fieldSightPercent;
  prior.gradeDefinition.paintCount = original.paintCount;
  prior.gradeDefinition.volumeCount = original.volumeCount;
  prior.package.dependencyHash = dependency;
  assert(validR100ProductionRecipe(prior), 'restored trip rejected');
  const restored = createR100ProductionMap(prior);
  assert.equal(generatedRiftIdentity(restored.layout, prior, restored).signature, signature);
  for (const n of [-1,0,1,0.73,99.5,151,NaN,'80',null])
    assert(!isPollutionGradeDefinition({...currentGrade,fieldSightPercent:n}));
  const result = createR100ProductionMap(current);
  const { native, metadata } = result;
  assert(native && currentGrade.fieldSightPercent && validR100ProductionRecipe(current));
  const p = native.pollution, occupied = new Set<string>();
  const tile = p.hostTileMap.tileSize;
  const at = (x:number,y:number) => Math.floor(x/tile)+','+Math.floor(y/tile);
  for (const point of p.paintCells) occupied.add(at(point.x,point.y));
  for (const v of p.volumes)
    for (let row = v.minRow; row <= v.maxRow; row++)
      for (let col = v.minCol; col <= v.maxCol; col++) occupied.add(col+','+row);
  assert.equal(p.volumes.length,currentGrade.volumeCount);
  assert.equal(p.pins.paintFloors.length,currentGrade.paintCount);
  assert.equal(p.forms.length,currentGrade.paintCount + currentGrade.volumeCount);
  assert(p.safeRoute.length > 0);
  for (const point of p.safeRoute)
    for (const dx of [-18,0,18])
      for (const dy of [-18,0,18])
        assert(!occupied.has(at(point.x+dx,point.y+dy)), 'protected route crosses an anomaly');
  const area = metadata.reachableBodySeats * metadata.supportTileSize ** 2;
  const live = liveCoverage(result);
  const stats = { sight:currentGrade.fieldSightPercent,
    density:p.forms.length*1e6/area, coverage:occupied.size*tile*tile*100/area, live };
  console.log(world, grade, '视距', metresText(forecastSight(grade, 15, 0)), 'hazards',p.forms.length,'per million',
    stats.density.toFixed(2), 'generator footprint%', stats.coverage.toFixed(2),
    'live per million', live.density.toFixed(2), 'live ground / air / union% (0–10s)',
    [live.ground, live.air, live.union].map(n => n.toFixed(2)).join(' / '), 'dry searches', live.nodes);
  if (grade !== 'low') {
    assert(last.sight > stats.sight * 1.15);
    assert(last.density * 1.2 < stats.density);
    assert(last.coverage * 1.2 < stats.coverage);
    for (const key of ['ground', 'air', 'union', 'density'] as const)
      assert(last.live[key] * 1.2 < live[key], `${world} ${grade} live ${key}`);
  }
  last = stats;
}
console.log('PASS new grades, safe routes, malformed sight, 9 restored pre-change expedition identities');
