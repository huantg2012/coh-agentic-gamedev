import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, Scene } from 'three';
import { createEnemyTypeConfig, Enemy } from '@/entities/enemy-factory';
import { BODY_PROFILE_DATA } from '@/generated/contamination-body-data';
import { FIELD_PRESSURE, RIFT_TITANS } from '@/generated/rift-field-pressure';
import {
  createHunt,
  validHunt,
  type PatrolRules,
  type TitanRules,
} from '@/generation/world-study/field-pressure';
import { createR100ProductionRecipe, validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import { exportEnemyAIState, restoreEnemyAIState } from '@/systems/ai/runtime-state';
import { createAIRuntimeConfiguration, AISystem } from '@/systems/ai/ai-system';
import { pursuitEffort, updateBehavior } from '@/systems/ai/behaviors';
import { bodyDisplacementFraction, bodyHasSupport } from '@/systems/ai/physical-grid';
import type { AIContext } from '@/systems/ai/context';
import { TileGrid } from '@/systems/tile-grid';
import { TitanHunt, validTitanState, inFootprint } from '@/systems/titan-hunt';
import { titanFile } from '@/systems/crystal/models';
import { strikeMark } from '@/systems/rift-sky/strikes';
import { AIState, TileType } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';
import { archiveFile, checkModel } from '../creature-art/budget.mjs';
import { measureCrossing } from './traverse';

function room() {
  return new TileGrid({
    cols: 80,
    rows: 80,
    tileSize: 8,
    tiles: Array.from({ length: 80 }, () => Array(80).fill(TileType.FLOOR)),
  });
}

function checkTitan(r: TitanRules) {
  const grid = room(),
    start = { x: 260, y: 260 },
    hits: [string, number][] = [];
  const record = (id: string, n: number) => hits.push([id, n]);
  const cues: string[] = [];
  const hunt = new TitanHunt(r, grid, (cue) => cues.push(cue));
  assert(validTitanState(hunt.exportState(), r, 0, grid));
  assert(!validTitanState(undefined, r, 0, grid));
  assert(validTitanState(undefined, undefined, 0, grid));
  assert(!validTitanState(hunt.exportState(), undefined, 0, grid));
  hunt.advance(r.firstMs - 1, start, 0, record);
  assert.equal(hunt.cycle, -1);
  assert.equal(hunt.marks.length, 0);
  hunt.advance(r.firstMs, start, 0, record);
  assert.equal(hunt.cycle, 0);
  assert.equal(hunt.marks.length, r.kind === 'kiln' ? 3 : 1);
  const before = hunt.exportState(),
    first = before.strikes[0]!,
    last = before.strikes.at(-1)!;
  assert(hunt.threatens(first, start));
  assert.equal(first.dueMs, r.firstMs + r.windupMs);
  assert.equal(last.dueMs, first.dueMs + (hunt.marks.length - 1) * r.spacingMs);
  const safe =
    r.kind === 'whale' ? { x: start.x - 52, y: start.y } : { x: start.x, y: start.y + r.radius + 1 };
  assert(hunt.marks.every((m) => !hunt.threatens(m, safe)));
  if (r.kind === 'whale') {
    assert(!inFootprint(r, first, first));
    assert(inFootprint(r, first, { x: first.x + r.inner, y: first.y }));
    assert(inFootprint(r, first, { x: first.x + r.radius, y: first.y }));
  }
  if (r.kind === 'stag') {
    assert(hunt.threatens(first, { x: start.x + r.radius * 4, y: start.y }));
    assert(!hunt.threatens(first, { x: start.x + r.radius * 4 + 1, y: start.y }));
    assert(!inFootprint(r, { ...first, yaw: Math.PI / 2 }, { x: start.x + 60, y: start.y }));
  }
  hunt.advance(first.dueMs - 1, safe, Math.PI, record);
  assert.deepEqual(hunt.exportState(), before, 'moving during a tell must not move its footprint');
  assert.equal(hits.length, 0);
  assert.deepEqual(cues, ['call']);
  const restoredCues: string[] = [];
  const resumed = new TitanHunt(r, grid, (cue) => restoredCues.push(cue));
  resumed.restore(JSON.parse(JSON.stringify(before)), first.dueMs - 1);
  assert.throws(() => resumed.restore({ ...before, resolved: 1 }, first.dueMs - 1));
  for (const invalid of [{ x: -1 }, { y: 99999 }, { yaw: Infinity }, { dueMs: first.dueMs + 1 }]) {
    const broken = structuredClone(before);
    Object.assign(broken.strikes[0]!, invalid);
    assert(!validTitanState(broken, r, r.firstMs, grid));
  }
  hunt.advance(last.dueMs + 10, safe, 0, record);
  assert.equal(hits.length, 0);
  resumed.advance(first.dueMs, start, 0, record);
  assert.deepEqual(hits, [['titan-' + r.kind, r.damage]]);
  const after = resumed.exportState();
  assert(validTitanState(after, r, first.dueMs, grid));
  assert(!validTitanState(before, r, first.dueMs, grid));
  resumed.restore(after, first.dueMs);
  resumed.advance(last.dueMs + 1, start, 0, record);
  assert.equal(hits.length, 1, 'resuming or remaining on the first mark cannot repeat a hit');
  assert.equal(resumed.resolved, before.strikes.length);
  assert.deepEqual(
    restoredCues,
    before.strikes.map(() => 'impact'),
  );
  assert.deepEqual(cues, ['call', ...restoredCues]);
  const later = r.firstMs + r.intervalMs;
  resumed.advance(later, safe, 1.3, record);
  assert.equal(resumed.cycle, 1);
  assert.equal(resumed.resolved, 0);
  assert.equal(resumed.marks[0]!.dueMs, later + r.windupMs);
  if (r.kind === 'kiln') {
    const volley = new TitanHunt(r, grid);
    volley.restore(before, r.firstMs);
    for (const m of before.strikes) {
      volley.advance(m.dueMs, m, 0, record);
      volley.restore(volley.exportState(), m.dueMs);
    }
    assert.equal(hits.length, 4);
  }
  const behind = { x: first.x + (r.kind === 'whale' ? 68 : 32), y: first.y };
  assert(hunt.threatens(first, behind));
  const blocked = new TitanHunt(r, grid);
  blocked.restore(before, r.firstMs);
  for (let i = 0; i < grid.rows; i++) grid.setTile(Math.floor(first.x / 8) + 2, i, TileType.WALL);
  assert(inFootprint(r, first, behind) && !blocked.threatens(first, behind));
  blocked.advance(first.dueMs, behind, 0, () => assert.fail('damage through cover'));
  // Inspect the same data texture the shader will sample, including its
  // flipped second coordinate. A new lock must invalidate the old mask.
  const scene = new Scene(),
    mark = strikeMark(scene, blocked, 0);
  mark(first, r.firstMs);
  const mesh = scene.children[0]!.children[0] as Mesh;
  const surface = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
  const texture = (surface as any).uniforms.exposureMap.value;
  const data = texture.image.data;
  assert(data.includes(0) && data.includes(255));
  const revision = texture.version;
  mark(first, r.firstMs + 60);
  assert.equal(texture.version, revision);
  mark({ ...first, yaw: Math.PI / 2 }, r.firstMs + 75);
  assert(texture.version > revision);
  mark(first, first.dueMs + 960);
  assert(!scene.children[0]!.visible);
  let disposed = false;
  texture.addEventListener('dispose', () => (disposed = true));
  surface.dispose();
  assert(disposed);
  // Inspect the shipped armature and the real action time tracks without
  // needing a browser image decoder for the embedded PBR maps.
  const bytes = readFileSync('public/' + titanFile(r.kind));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  const glb = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  assert(bytes.equals(readFileSync(archiveFile(titanFile(r.kind)))), r.name);
  checkModel(titanFile(r.kind).slice(0, -4), glb);
  assert(glb.skins.some((s: { joints: number[] }) => s.joints.length > 8));
  for (const mesh of glb.meshes) {
    for (const { attributes } of mesh.primitives) {
      for (const key of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'])
        assert(Number.isInteger(attributes[key]), r.name + ' 缺少 ' + key);
    }
  }
  for (const [take, duration] of [
    ['Patrol', 8],
    ['Strike', 2 + (r.windupMs + 2 * r.spacingMs) / 1000],
  ] as const) {
    const clip = glb.animations.find((c: { name: string }) => c.name === take);
    assert(clip?.channels.some((c: { target: { path: string } }) => c.target.path === 'rotation'));
    const max = Math.max(...clip.samplers.map((s: { input: number }) => glb.accessors[s.input].max[0]));
    assert(Math.abs(max - duration) < 1 / 30, r.name + ' 动作长度 ' + take);
  }
  console.log('巨兽', r.name, '锁定、躲避、命中、实体掩护、读档和模型均通过');
}

// Use the production body-only enemy, with an inert physics proxy. A JSON
// checkpoint must preserve windup direction and the remaining launch delay.
function actor(spawn: EnemySpawnData, x = 200, y = 200) {
  const body = { setSize() {}, setCollideWorldBounds() {}, setImmovable() {}, velocity: { set() {} } };
  const scene = {
    physics: {
      add: {
        image: () => ({
          x,
          y,
          body,
          setVisible() {
            return this;
          },
        }),
      },
    },
  };
  return new Enemy(
    scene as unknown as ConstructorParameters<typeof Enemy>[0],
    spawn,
    createEnemyTypeConfig(spawn.type, spawn.form, spawn.patrolRules),
    { x, y },
    { depth: 25, bodyOnly: true },
  );
}

function alertTest(spawn: EnemySpawnData) {
  const grid = room();
  const witness = actor(spawn),
    ally = actor(spawn, 240, 200),
    far = actor(spawn, 490, 200),
    cover = actor(spawn, 200, 248),
    decoy = actor(spawn, 212, 202),
    hurt = actor(spawn, 204, 208);
  grid.setTile(25, 28, TileType.WALL);
  decoy.ai.investigatingLure = true;
  hurt.ai.pendingDamage = true;
  const reserve = actor(spawn, 278, 200);
  const enemies = [witness, reserve, ally, far, cover, decoy, hurt];
  const cues: string[] = [];
  const system = Object.assign(Object.create(AISystem.prototype), {
    occluders: grid,
    enemies,
    cueListener: (_id: string, cue: string) => cues.push(cue),
  });
  witness.ai.targetingDecoy = true;
  system.emitAlert(witness, 'chase');
  assert(enemies.every((e) => e.ai.pendingNoiseLevel === null));
  witness.ai.alertEmitCooldownMs = 0;
  witness.ai.targetingDecoy = false;
  system.emitAlert(witness, 'alert');
  assert(enemies.every((e) => e.ai.pendingNoiseLevel === null));
  system.emitAlert(witness, 'chase');
  if (spawn.patrolRules!.callPx) {
    assert.equal(ally.ai.pendingNoiseLevel, 'alert');
    assert.equal(reserve.ai.pendingNoiseLevel, null, 'only the closest free listener may respond');
    assert.deepEqual(ally.ai.pendingNoisePos, witness.ai.position);
    assert.notEqual(ally.ai.pendingNoisePos, witness.ai.position);
    assert.equal(ally.ai.state, AIState.PATROL);
    assert.equal(ally.ai.lastSeenPlayerPos, null);
    assert(ally.ai.perceptionAccumMs > 0);
    ally.ai.pendingNoiseLevel = null;
    system.emitAlert(witness, 'chase');
  }
  assert(enemies.every((e) => e.ai.pendingNoiseLevel === null));
  assert.deepEqual(cues, spawn.patrolRules!.callPx ? ['ai.cue.rally'] : []);
  witness.ai.patrolWaypoints = [{ x: 200, y: 200 }, { x: 280, y: 200 }];
  witness.ai.perceptionRangeMult = 1;
  system.setPlayerRecognitionRangeMultiplier(.6);
  // A player's assimilation lowers passive recognition, never pursuit.
  witness.ai.state = AIState.CHASE;
  assert.equal(system.passiveRange(witness), 1);
  witness.ai.position.y = 200 + spawn.patrolRules!.guardRange!;
  assert.equal(system.passiveRange(witness), .4);
  witness.ai.state = AIState.ALERT;
  assert.equal(system.passiveRange(witness), .4);
  witness.ai.position.y = 200;
  assert.equal(system.passiveRange(witness), .6);
  const free = actor({ ...spawn, watch: { group: 10, duty: 'listener', formation: 'single' } });
  free.ai.patrolWaypoints = [{ x: 0, y: 0 }, { x: 20, y: 0 }];
  assert.equal(pursuitEffort(free), 1);
}

function behavior(spawn: EnemySpawnData, r: PatrolRules) {
  const open = room();
  const enemy = actor(spawn),
    ai = enemy.ai,
    velocity = ai.velocity;
  ai.state = AIState.CHASE;
  ai.patrolWaypoints = [{x:150,y:200},{x:270,y:200}];
  const range = r.guardRange!;
  assert.equal(pursuitEffort(enemy),1);
  ai.position.y += range * .75;
  assert(Math.abs(pursuitEffort(enemy) - .7) < 1e-9);
  ai.position.y = 200 + range;
  assert(Math.abs(pursuitEffort(enemy) - .4) < 1e-9);
  ai.position.y = 200;
  const cues: string[] = [];
  const ctx = {
    cue: (_e: Enemy, c: string) => cues.push(c),
    occluders: open,
    movementOccluders: open,
    playerPos: { x: 282, y: 200 },
    playerVel: { x: 0, y: 70 },
    enemies: [enemy],
    dtMs: 16,
  };
  const act = (dt = 16) => {
    ctx.dtMs = dt;
    updateBehavior(enemy, ctx as unknown as AIContext);
  };
  act();
  if (!r.interceptMs) {
    assert.equal(velocity.y, 0);
    assert(!enemy.ai.pounce);
  } else if (spawn.form!.substrate === 'mammal_remnant') {
    assert(enemy.ai.pounce && enemy.ai.pounce.angle > 0);
    assert.equal(Math.hypot(velocity.x, velocity.y), 0);
    const locked = enemy.ai.pounce.angle;
    const saved = JSON.parse(JSON.stringify(exportEnemyAIState(enemy)));
    const copy = actor(spawn);
    restoreEnemyAIState(copy, saved);
    assert.deepEqual(exportEnemyAIState(copy), saved);
    copy.ai.losGraceMs = 60;
    copy.ai.lastSeenPlayerPos = { x: 282, y: 200 };
    const simulate = (dtMs: number) =>
      updateBehavior(copy, { ...ctx, enemies: [copy], dtMs } as unknown as AIContext);
    simulate(60);
    assert.equal(copy.ai.pounce!.landedMs, 60);
    assert.deepEqual(saved.pounce, { angle: locked, elapsedMs: 0 });
    const cut = JSON.parse(JSON.stringify(exportEnemyAIState(copy)));
    restoreEnemyAIState(copy, cut);
    copy.ai.losGraceMs = 0;
    simulate(r.cycleMs - 61);
    assert.equal(copy.ai.pounce!.elapsedMs, r.cycleMs - 1);
    assert.equal(copy.ai.pounce!.landedMs, 60);
    assert.deepEqual(cues, ['ai.cue.pounce'], 'resuming or landing must not repeat the warning');
    simulate(1);
    assert.equal(cues.length, 2);
    assert.equal(copy.ai.pounce!.elapsedMs, 0);
    assert.equal(copy.ai.pounce!.landedMs, undefined);
    ctx.playerPos.y = 158;
    ctx.playerVel.y = -70;
    act(r.pounceWindupMs + 5);
    assert.equal(enemy.ai.pounce.angle, locked);
    assert(Math.abs(Math.hypot(velocity.x, velocity.y) - r.pounceSpeed) < 0.01);
    assert(velocity.y > 0, 'a dodged charge cannot steer back onto the player');
    act(r.pounceMs);
    assert.equal(Math.hypot(velocity.x, velocity.y), 0);
    act(r.restMs);
    assert(velocity.x > 0 && velocity.y < 0);
    assert(!ai.engaged);
  } else if (spawn.form!.substrate === 'insect_remnant') {
    assert(Math.abs(velocity.y) > 5, 'lateral flank missing');
    enemy.ai.losGraceMs = 40;
    enemy.ai.lastSeenPlayerPos = { x: 282, y: 200 };
    act();
    assert.equal(velocity.y, 0);
    assert(Math.abs(velocity.x - r.chaseSpeed) < 1e-9);
  }
}

for (const r of RIFT_TITANS) {
  checkTitan(r);
  const world = r.world,
    seed = world === 'cinder-ridge' ? 92 : 156;
  let previousArea = 0,
    previousDensity = 0,
    previousRadius = Infinity;
  for (const [i, rules] of FIELD_PRESSURE.entries()) {
    const grade = rules.grade;
    const recipe = createR100ProductionRecipe(world, seed, grade);
    const json = JSON.parse(JSON.stringify(recipe));
    assert(validR100ProductionRecipe(json));
    const hunt = recipe.contentDefinition.hunt!;
    assert.deepEqual(hunt, createHunt(world, grade));
    assert.equal(!!hunt.titan, grade === 'severe');
    assert(validHunt(hunt, world, grade, rules.patrols));
    assert(!validHunt({ ...hunt, patrol: { ...rules, roadStep: 0 } }, world, grade, rules.patrols));
    assert(!validHunt({ ...hunt, patrol: { ...rules, health: 500 } }, world, grade, rules.patrols));
    assert(!validHunt({ ...hunt, titan: grade === 'severe' ? undefined : r }, world, grade, rules.patrols));
    json.contentDefinition.hunt.patrol.damage++;
    assert(!validR100ProductionRecipe(json));
    const trip = createR100ProductionMap(recipe),
      { native, layout, metadata } = trip;
    assert(native?.crystalPopulation && native.crystalSpace);
    const field = hydrateR100MasterWorld(native, layout);
    const area = metadata.reachableBodySeats * 64;
    assert(area > previousArea && rules.patrols / area > previousDensity);
    assert(Math.abs(area / rules.area - 1) < 0.1);
    previousArea = area;
    previousDensity = rules.patrols / area;
    const grid = new TileGrid(layout.tileMap, native.surface),
      enemies = layout.enemySpawns;
    alertTest(enemies[0]!);
    const route = measureCrossing(layout, native.crystalSpace, recipe.gradeDefinition);
    // Protect the pre-change 205px placement baseline independently of
    // what a player can distinguish through this grade's opening mist.
    assert.equal(route.referenceRadiusPx, 205);
    assert(route.front && route.centred && route.firstMs === 0, JSON.stringify({world, grade, route}));
    assert(route.nearest >= 103 && route.nearest <= 190);
    assert(route.seen >= [3, 4, 6][i]! && route.gapMs <= 8500, JSON.stringify(route));
    const opening = route.openingSight;
    assert.equal(opening.pollution, 15);
    assert.equal(route.referenceDistance, '10.6 米');
    assert.equal(opening.distance, ['14.7 米', '11.2 米', '8.5 米'][i]);
    assert(opening.radiusPx < previousRadius && opening.radiusPx > 0);
    previousRadius = opening.radiusPx;
    assert.equal(opening.firstMs === 0, opening.initialCount > 0);
    assert(opening.firstMs !== null && opening.seen > 0 && opening.seen <= enemies.length);
    if (opening.radiusPx <= route.referenceRadiusPx) {
      assert(opening.seen <= route.seen && opening.gapMs >= route.gapMs);
    }
    assert.equal(enemies.length, [5, 14, 30][i]);
    assert.equal(enemies.filter((e) => e.type === 'rewriter').length, 1);
    assert.equal(new Set(enemies.map((e) => field.crystalPopulation![e.id]!.id)).size, i === 0 ? 3 : 4);
    assert.equal(layout.contaminationDraw.forms.filter((f) => f.portfolio === 'bing').length, recipe.gradeDefinition.paintCount);
    assert.equal(layout.contaminationDraw.forms.filter((f) => f.portfolio === 'ding').length, recipe.gradeDefinition.volumeCount);
    const windows = (native.diagnostics.expedition as any).patrolWindows;
    const nodes = [...layout.kindlingNodes, ...layout.contaminantNodes];
    assert.equal(windows.length, nodes.filter((n) => n.tier !== 'safe').length);
    for (const w of windows) assert(w.durationMs >= 2400 && bodyHasSupport(grid, w.seat, 10, 10));
    const roster = createAIRuntimeConfiguration(enemies, grid);
    assert.equal(roster.enemies.length, rules.patrols);
    assert.equal(
      roster.rosterSignature,
      createAIRuntimeConfiguration(JSON.parse(JSON.stringify(enemies)), grid).rosterSignature,
    );
    for (const [j, e] of enemies.entries()) {
      assert.deepEqual(e.patrolRules, rules);
      assert.equal(e.form!.substrate, native.crystalPopulation[e.id]!.substrate);
      const unit = roster.enemies[j]!,
        a = unit.patrolWaypoints[0]!,
        b = unit.patrolWaypoints[1]!;
      assert.equal(unit.patrolMode, 'pingpong');
      assert.equal(unit.patrolPaths.filter(Boolean).length, 2);
      assert.equal(
        unit.config.speeds[AIState.CHASE],
        rules.chaseSpeed * BODY_PROFILE_DATA[e.form!.substrate]!.moveScale,
      );
      assert.equal(unit.config.profile.sightRange, rules.sight);
      if (e.type === 'rewriter') assert.equal(unit.config.hearing.range, rules.hearing);
      assert.equal(e.patrol.pauseMs, rules.pauseMs);
      assert(bodyHasSupport(grid, a, 10, 10) && bodyHasSupport(grid, b, 10, 10));
      assert.equal(bodyDisplacementFraction(grid, a, 10, 10, b.x - a.x, b.y - a.y), 1);
      for (let f = 0; f <= 1; f += 0.05) {
        const x = a.x + f * (b.x - a.x),
          y = a.y + f * (b.y - a.y);
        assert(Math.hypot(x - layout.spawnPoint.x, y - layout.spawnPoint.y) >= (j === 0 ? 103 : 211));
      }
      if (e.form!.substrate !== 'human_remnant') behavior(e, rules);
    }
    console.log(
      world,
      grade,
      '面积',
      area,
      '巡逻',
      enemies.length,
      '固定视距基准',
      route.referenceDistance,
      '沿途计数',
      route.seen,
      '基准最长空段（毫秒）',
      route.gapMs,
      '开场水平视距',
      opening.distance,
      '开场可辨认',
      opening.initialCount,
      '首次辨认（毫秒）',
      opening.firstMs,
      '按开场视距沿途辨认',
      opening.seen,
      '最长空段（毫秒）',
      opening.gapMs,
    );
  }
}
