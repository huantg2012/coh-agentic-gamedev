// node --import tsx tools/map-workshop/check-surface-navigation.ts
import assert from 'node:assert/strict';
import { INFILTRATOR_FORM } from '@/generation/contamination-draw';
import { createHunt } from '@/generation/world-study/field-pressure';
import type { GeneratedRiftLayout } from '@/generation/types';
import { deckPoint, packSurface, surfaceRay, validSurfaceLayer, type RiftDeck } from '@/generation/world-study/rift-surface';
import { AISystem } from '@/systems/ai/ai-system';
import { separateContacts } from '@/systems/ai/contact-separation';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import { surfaceBodyStep } from '@/systems/ai/surface-navigation';
import { TileGrid } from '@/systems/tile-grid';
import { AIState, TileType, type Vector2 } from '@/types/game-types';
import type { EnemySpawnData } from '@/types/map-types';

// Inert Arcade adapter. The real AISystem, Enemy, perception, movement, contact
// correction and JSON rehydration all run against a fixed 16 ms timestep.
function point(x = 0, y = 0) {
  return {
    x, y,
    set(a: number, b: number) { this.x = a; this.y = b; },
    copy(p: Vector2) { this.set(p.x, p.y); },
  };
}

function image(x: number, y: number) {
  const sprite = {
    x, y,
    setVisible() { return this; },
    setPosition(px: number, py: number) { this.x = px; this.y = py; },
    body: {
      halfWidth: 10, halfHeight: 10, position: point(x - 2, y - 2), center: point(x, y),
      prev: point(), prevFrame: point(), velocity: point(),
      setSize() {}, setCollideWorldBounds() {}, setImmovable() {},
      reset(px: number, py: number) {
        sprite.setPosition(px, py);
        this.position.set(px - 2, py - 2);
        this.updateCenter();
        this.velocity.set(0, 0);
      },
      updateFromGameObject() {
        this.position.set(sprite.x - 10, sprite.y - 10);
        this.updateCenter();
      },
      updateCenter() { this.center.set(this.position.x + 10, this.position.y + 10); },
    },
  };
  return sprite;
}

function simulation(grid: TileGrid, start: Vector2, witness?: EnemySpawnData) {
  const ai = new AISystem();
  const spawn = grid.worldToTile(start.x, start.y, { col: 0, row: 0 });
  const actor: EnemySpawnData = {
    id: 'hunter', type: 'infiltrator', spawn, facing: 0, form: INFILTRATOR_FORM,
    patrol: { mode: 'static', waypoints: [spawn] },
  };
  const scene = { physics: { world: { on() {}, off() {} }, add: { image } } };
  ai.create(scene as unknown as Parameters<AISystem['create']>[0], witness ? [actor, witness] : [actor], grid, grid, {
    bodyOnly: true, requireExactlyOneRewriter: false, recovery: { signature: 'bridge', runSeed: 42 },
  });
  const enemy = ai.getEnemyById(actor.id)!;
  const sprite = ai.getSprites()[0]! as unknown as ReturnType<typeof image>;
  assert(ai.validateRuntimeState(ai.exportRuntimeState()));
  function tick(target: Vector2) {
    ai.update(16, target, false);
    const { body } = sprite;
    body.position.x += body.velocity.x * .016;
    body.position.y += body.velocity.y * .016;
    body.updateCenter();
    sprite.setPosition(body.center.x, body.center.y);
    ai.postUpdate(16);
    assert(validSurfaceLayer(grid.surface!, enemy.getPosition(), ai.getLayer(actor.id)));
    if (ai.getLayer(actor.id) !== ai.getPlayerLayer()) assert(!enemy.isEngaged());
  }
  return { ai, tick, enemy };
}

for (const axis of ['x', 'y'] as const) {
  const deck: RiftDeck = { x: 320, y: 320, axis, halfLength: 144, span: 48, halfWidth: 32, rise: 46, thickness: 6, name: 'bridge' };
  const tileMap = { cols: 80, rows: 80, tileSize: 8, tiles: Array.from({ length: 80 }, () => Array(80).fill(TileType.FLOOR)) };
  const surface = packSurface({ tileMap } as GeneratedRiftLayout, { archetype: 'ridge', name: '', links: [], places: [] },
    new Float32Array(6400), new Float32Array(6400), [], [deck]);
  const grid = new TileGrid(tileMap, surface);
  const center = deckPoint(deck, 0);
  assert(!surfaceRay(surface, center, center, 0, 1));
  assert(!surfaceRay(surface, center, center, 1, 0));
  assert.equal(surfaceBodyStep(grid, deckPoint(deck, 0, -76), deckPoint(deck, 0, 76), 0, 10), 0);
  assert.equal(surfaceBodyStep(grid, center, deckPoint(deck, 0, 30), 1, 10), -1);
  assert.equal(surfaceBodyStep(grid, deckPoint(deck, 80, 80), deckPoint(deck, 80), 0, 10), -1);
  separateContacts([0, 1].map(layer => ({
    id: String(layer), layer, position: center, remaining: 0, immovable: false, size: 20,
    moveTo() { assert.fail('actors on distinct floors must not separate'); },
  })), grid, 16);

  // Read the real perception tick from a motionless guard. Weather may hide
  // movement, but must not alter vision, standing noise or saved gear bonuses.
  const hear = (moving: boolean, factor: number, offset: number) => {
    const {ai, enemy} = simulation(grid, point(244, 100));
    ai.setHearingRangeMultiplier(1.05);
    const pos = enemy.getPosition();
    const target = point(pos.x + offset, pos.y);
    for (let tick=0; tick<9; tick++) ai.update(16, target, moving, factor);
    assert.equal(ai.exportRuntimeState().hearingRangeMult, 1.05);
    const {hearingRadius, hearingHit, visible} = (ai as unknown as {
      perception: {hearingRadius:number;hearingHit:boolean;visible:boolean};
    }).perception;
    return {hearingRadius, hearingHit, visible};
  };
  const dry = hear(true, 1, -20);
  assert(dry.hearingRadius > 0);
  const behind = -dry.hearingRadius * .92;
  const sheltered = hear(true, 1, behind), outside = hear(true, .82, behind);
  assert(sheltered.hearingHit && !outside.hearingHit);
  assert(!sheltered.visible && !outside.visible);
  assert(Math.abs(outside.hearingRadius - .82 * sheltered.hearingRadius) < 1e-6);
  assert.deepEqual(hear(false, 1, -28), hear(false, .82, -28));
  assert(hear(true, 1, 40).visible && hear(true, .82, 40).visible);

  // The caller acts after the listener. Save between the call and the next
  // perception tick, with the same XY valid on both floors.
  const spawn = grid.worldToTile(center.x, center.y, { col: 0, row: 0 });
  const witness: EnemySpawnData = {
    id: 'witness', type: 'infiltrator', spawn, facing: 0,
    form: { ...INFILTRATOR_FORM, substrate: 'human_remnant' },
    patrol: { mode: 'static', waypoints: [spawn] },
    patrolRules: createHunt('crystal-fibre', 'severe').patrol,
  };
  const pair = () => simulation(grid, deckPoint(deck, -24), witness).ai;
  for (const layer of [1, 0]) {
    const ai = pair(), initial = ai.exportRuntimeState();
    const caller = initial.enemies[1]!.state, player = deckPoint(deck, 4, 96);
    caller.layer = initial.enemies[0]!.state.layer = layer;
    caller.facingAngle = axis === 'x' ? Math.PI / 2 : 0;
    caller.detection = 1;
    caller.perceptionAccumMs = 300;
    ai.restoreRuntimeState(initial);
    ai.finishRuntimeRestore();
    ai.update(16, player, false);
    const saved = JSON.parse(JSON.stringify(ai.exportRuntimeState()));
    const listener = saved.enemies[0].state;
    assert.equal(listener.pendingNoiseLevel, 'alert');
    assert.deepEqual(listener.pendingNoisePos, caller.position);
    const resumed = pair();
    resumed.restoreRuntimeState(saved);
    resumed.finishRuntimeRestore();
    resumed.setPlayerLayer(1 - layer);
    resumed.update(16, layer ? player : center, false);
    const state = resumed.exportRuntimeState().enemies[0]!.state;
    assert.equal(state.state, AIState.ALERT);
    assert.equal(state.lastSeenPlayerLayer, layer, 'rally search must stay on the caller’s floor');
    assert.deepEqual(state.searchPoints[0], caller.position);
    assert.equal(state.pendingRallyLayer, undefined);

    ai.reportNoise(listener.position, 32, 'alert');
    const closer = ai.exportRuntimeState().enemies[0]!.state;
    assert.deepEqual(closer.pendingNoisePos, listener.position);
    assert.equal(closer.pendingRallyLayer, undefined, 'a closer alert replaces the entire call');
    listener.pendingRallyLayer = 2;
    assert(!ai.validateRuntimeState(saved));
    delete listener.pendingRallyLayer;
    assert(ai.validateRuntimeState(saved), 'older checkpoints have no caller layer');
  }

  // A player directly overhead cannot be detected through the deck.
  const under = simulation(grid, center);
  under.ai.setPlayerLayer(1);
  for (let frame = 0; frame < 150; frame++) under.tick(center);
  assert.equal(under.enemy.getState(), AIState.PATROL);

  // The audible point is on the deck, but seed 8 pushes its hearing error
  // beyond the rail. A listener must still approach the lure on this floor.
  const listener = simulation(grid, deckPoint(deck, 28, 4));
  const save = { ...listener.ai.exportRuntimeState(), randomState: 8, playerLayer: 1 };
  save.enemies[0]!.state.layer = 1;
  listener.ai.restoreRuntimeState(save);
  listener.ai.finishRuntimeRestore();
  const lure = deckPoint(deck, 12, 20);
  listener.ai.reportSoundLure(lure, 96, true, 1);
  listener.tick(deckPoint(deck, -84, 20));
  const heard = listener.ai.exportRuntimeState().enemies[0]!.state;
  assert(heard.investigatingLure && heard.investigatePos);
  assert.equal(heard.lastSeenPlayerLayer, 1);
  assert(validSurfaceLayer(surface, heard.investigatePos, 1));
  assert.notDeepEqual(heard.investigatePos, lure, 'hearing keeps its position error');

  for (const side of [-1, 1]) {
    const start = deckPoint(deck, side * 204, 12), target = deckPoint(deck, side * 28, 4);
    const flank = simulation(grid, deckPoint(deck, side * 84, 84));
    flank.ai.setPlayerLayer(1);
    flank.ai.reportDamage('hunter', target);
    for (let frame = 0; frame < 420 && !flank.enemy.isEngaged(); frame++) flank.tick(target);
    assert(flank.ai.getStats().pathCalls > 0, 'side approach must route around the ramp');
    assert.equal(flank.ai.getStats().pathFailures, 0);
    assert.equal(flank.ai.getStats().unstickEvents, 0);
    assert.equal(flank.ai.getLayer('hunter'), 1);
    assert(flank.enemy.isEngaged());

    const { ai, enemy, tick } = simulation(grid, start);
    ai.setPlayerLayer(1);
    ai.reportDamage('hunter', target);
    for (let frame = 0; frame < 240 && !enemy.isEngaged(); frame++) tick(target);
    assert.equal(ai.getLayer('hunter'), 1, 'failed to climb the ramp');
    assert(enemy.isEngaged());
    const saved = JSON.parse(JSON.stringify(ai.exportRuntimeState()));
    assert.equal(saved.enemies[0].state.layer, 1);
    assert.equal(saved.playerLayer, 1);
    const restored = simulation(grid, start);
    restored.ai.restoreRuntimeState(saved);
    restored.ai.finishRuntimeRestore();
    assert.deepEqual(restored.ai.exportRuntimeState(), saved);
    for (const bad of [-1, 2, undefined]) {
      const invalid = structuredClone(saved);
      invalid.enemies[0].state.layer = bad;
      assert(!restored.ai.validateRuntimeState(invalid));
    }
    const outside = structuredClone(saved);
    const entry = outside.enemies[0];
    entry.entity.position = entry.state.position = start;
    entry.entity.bodyPosition = { x: start.x - 10, y: start.y - 10 };
    assert(!restored.ai.validateRuntimeState(outside));

    restored.ai.setPlayerLayer(0);
    restored.ai.forceEnemyReturn('hunter');
    for (let frame = 0; frame < 420 && restored.enemy.getState() !== AIState.PATROL; frame++)
      restored.tick({ x: 20, y: 20 });
    assert.equal(restored.ai.getLayer('hunter'), 0);
    assert.equal(restored.enemy.getState(), AIState.PATROL);
    assert.equal(restored.ai.getStats().unstickEvents, 0);
  }
  console.log(axis, 'both ramps, rail, underpass, perception, contact, pursuit, recovery and return passed');
}

// Reduced ruptured-film/156 corner: the player can hug a rock whose
// conservative 8px wall cell would overlap a pursuing body by one pixel.
{
  const tileMap = { cols: 40, rows: 40, tileSize: 8, tiles: Array.from({ length: 40 }, () => Array(40).fill(TileType.FLOOR)) };
  tileMap.tiles[20]![26] = tileMap.tiles[21]![26] = TileType.WALL;
  const surface = packSurface({ tileMap }, { archetype: 'inlet', name: '', links: [], places: [] },
    new Float32Array(1600), new Float32Array(1600).fill(100), [], []);
  const grid = new TileGrid(tileMap, surface), start = { x: 156, y: 148 };
  // One supported cell centre, one unsupported centre next to a legal turn.
  for (const target of [{ x: 199, y: 168 }, { x: 200.5, y: 167.5 }]) {
    assert(!bodyHasSupport(grid, target, 10, 10));
    const { ai, enemy, tick } = simulation(grid, start);
    ai.reportDamage('hunter', target);
    for (let i = 0; i < 90; i++) {
      tick(target);
      assert.equal(enemy.getState(), AIState.CHASE);
      assert(bodyHasSupport(grid, enemy.getPosition(), 10, 10));
    }
    assert(ai.getStats().pathCalls > 0 && !ai.getStats().pathFailures && enemy.isEngaged());
    const state = ai.exportRuntimeState().enemies[0]!.state;
    assert.deepEqual(state.lastSeenPlayerPos, target);
    assert.deepEqual(state.pathTargetAtRequest, target);
  }

  // A sealed room still has no approach. N6 must retain its normal fallback.
  for (let row = 0; row < grid.rows; row++) grid.setTile(22, row, TileType.WALL);
  const sealed = simulation(grid, start), target = { x: 199, y: 168 };
  sealed.ai.reportDamage('hunter', target);
  sealed.tick(target);
  assert.equal(sealed.enemy.getState(), AIState.ALERT);
  assert.equal(sealed.ai.getStats().pathFailures, 1);
}
