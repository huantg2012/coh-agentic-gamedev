// TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx tools/map-workshop/check-surface-combat.ts
import assert from 'node:assert/strict';
import { keeperEyeHeight } from '@/config/rift-distance';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { RIFT_TITANS } from '@/generated/rift-field-pressure';
import type { GeneratedRiftLayout } from '@/generation/types';
import { deckPoint, packSurface, surfaceRay, type RiftDeck } from '@/generation/world-study/rift-surface';
import { bodyHasSupport } from '@/systems/ai/physical-grid';
import { specimen } from '@/systems/arsenal/cases';
import { FieldArsenal, type FieldBindings } from '@/systems/arsenal/field';
import { availableItem } from '@/systems/arsenal/melee';
import { resolvePrimaryAssimilation } from '@/systems/assimilation-system';
import { CatalogAbilityRuntime, validateCatalogAbilityRuntimeState } from '@/systems/catalog-ability-runtime';
import { CombatSystem, type CombatFeedback } from '@/systems/combat-system';
import { getCatalogAbilityByDefinition } from '@/systems/contaminant-catalog';
import { FieldFocus } from '@/systems/crystal/field-focus';
import { InventoryStore } from '@/systems/inventory-store';
import { TileGrid } from '@/systems/tile-grid';
import type { FieldPower } from '@/systems/tool-presentation';
import { collectToolRevealSnapshot, findSurfaceStitch } from '@/systems/tool-targeting';
import { TitanHunt, validTitanState } from '@/systems/titan-hunt';
import { TileType } from '@/types/game-types';

const deck: RiftDeck = { x: 240, y: 240, axis: 'x', halfLength: 144, span: 48, halfWidth: 32, rise: 46, thickness: 5, name: 'bridge' };
const player = { x: 222, y: 240 }, enemy = { x: 258, y: 240 };
const defaultPositions = { player, enemy };
const tileMap = { cols: 60, rows: 60, tileSize: 8, tiles: Array.from({ length: 60 }, () => Array(60).fill(TileType.FLOOR)) };

// Exercise real equipment, strike prediction, durability payments and both
// attack clocks. Only the scene, view and drawing callbacks are inert.
function battle(cover = 0, bridge: boolean | 'ramp' = false, weapon = 'crowbar', { player, enemy } = defaultPositions) {
  const aim = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  const heights = new Float32Array(3600);
  const surface = packSurface({ tileMap } as GeneratedRiftLayout,
    { archetype: 'ridge', name: '', links: [], places: [] }, heights, new Float32Array(3600),
    cover ? [{ x: 240, y: 240, sizeX: 16, sizeY: 64, height: cover, bottom: 0, kind: 'cover', place: '' }] : [],
    bridge === 'ramp' ? [{ ...deck, x: deck.x + 88 }] : bridge ? [deck] : []);
  const layer = { player: 0, hunter: 0 }, grid = new TileGrid(tileMap, surface);
  grid.sightLayer = () => layer.player;
  const combat = new CombatSystem(), store = new InventoryStore(), events: CombatFeedback[] = [];
  const state = store.getState(), item = specimen(weapon);
  state.items.push(item);
  state.equipment.weaponId = item.id;
  assert(store.loadState(state));
  assert(store.beginRun('arena', { catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1,
    combatRulesVersion: 2, arsenalVersion: 8, ...(weapon === 'speargun' ? {} : { meleeVersion: 2 }) }).ok);
  const field = new FieldArsenal(store, {
    position: () => player, p: () => 0, chasing: () => false, growth: () => 1, wardBonus: () => 0,
    shotBlocked: () => !grid.isWalkableAt(240, 240),
    silenced: () => false, change() {}, noise() {}, changed() {}, message: assert.fail,
  } as FieldBindings);
  const view = {
    getId: () => 'hunter', getPosition: () => enemy, getFacingAngle: () => Math.atan2(player.y - enemy.y, player.x - enemy.x), engaged: false,
    isEngaged: () => view.engaged, getPatrolRules: () => ({ health: 300, windupPercent: 100, cooldownPercent: 100 }),
  };
  Object.assign(combat, {
    player: { getPosition: () => player, getFacingAngle: () => aim, setSpeedModifier() {}, clearSpeedModifier() {} },
    occluders: grid,
    ai: { getEnemies: () => [view], getEnemyById: () => view, getLayer: () => layer.hunter, getPlayerLayer: grid.sightLayer },
    hooks: {
      arsenal: field, firstPersonStrokes: true, externalHitEffects: true, onNoise() {},
      lockedTarget: () => ({ id: 'hunter', aim }), onCombatFeedback: (event: CombatFeedback) => events.push(event),
    },
    stepFx() {}, drawVisuals() {}, spawnImpact() {}, spawnFx() {}, clearAllFx() {},
  });
  combat.noteRosterChanged();
  combat.configureWeapon(field.weapon!.definitionId, 7);
  const actor = { id: 'hunter', hp: 300, visibility: 1, position: enemy };
  const focus = new FieldFocus({ player: { position: player }, enemies: [actor] } as never, () => 300, id => combat.aimElevation(id));
  focus.register(actor.id, actor.id, keeperEyeHeight / .61, false);
  const tick = () => { field.tick(16, player); combat.update(16); };
  function swing(taps: number) {
    for (let i = 0; i < taps; i++) combat.requestPlayerAttack();
    for (let i = 0; i < 500 && combat.getAttackState().phase !== 'idle'; i++) tick();
    assert.equal(combat.getAttackState().phase, 'idle');
  }
  function windup() {
    view.engaged = true;
    for (let i = 0; i < 90 && !combat.getStats().attackTokensInUse; i++) tick();
    return combat.getStats().attackTokensInUse;
  }
  return { layer, combat, events, focus, grid, surface, tick, swing, windup,
    preview: () => combat.visibleStrike(() => true)?.firstContact, life: () => field.weapon!.usesRemaining };
}

// The segment cuts through (232,211)..(235,208) between two height samples.
// Both bodies fit. A low sill blocks the waist but not the third, high blow.
{
  const left = { x: 221, y: 222 }, right = { x: 246, y: 197 };
  for (const [from, to] of [[left, right], [right, left]] as const) {
    const positions = { player: from, enemy: to };
    const high = battle(50, false, 'crowbar', positions);
    assert(bodyHasSupport(high.grid, from, 10, 10) && bodyHasSupport(high.grid, to, 10, 10));
    assert(!surfaceRay(high.surface, from, to));
    assert.equal(high.preview(), undefined);
    high.swing(1);
    assert.equal(high.events[0]?.kind, 'miss');
    const low = battle(22, false, 'crowbar', positions);
    assert(surfaceRay(low.surface, from, to));
    assert.equal(low.preview(), undefined);
    low.swing(3);
    assert.deepEqual(low.events.map(e => e.kind), ['miss', 'miss', 'hit']);
    assert.equal(low.windup(), 0);
    // Move the ray one unit clear of the same corner.
    assert(surfaceRay(high.surface, { x: from.x, y: from.y - 4 }, { x: to.x, y: to.y - 4 }));
  }
  const { surface } = battle(50);
  surface.cover[25 * surface.cols + 28] = 50; // Opposite corner touches the wall at (232,208).
  const a = { x: 221, y: 219 }, b = { x: 246, y: 194 };
  assert(!surfaceRay(surface, a, b) && !surfaceRay(surface, b, a));
}

// Projectile weapons only exist in pre-combo runs. Exercise their compatibility
// branch without putting them back in the loadout pool for new departures.
assert(!availableItem(specimen('speargun'), 2));
for (const shot of [battle(22, false, 'speargun'), battle(0, 'ramp', 'speargun')]) {
  if (shot.surface.decks.length) shot.layer.player = shot.layer.hunter = 1;
  assert(!shot.grid.isWalkableAt(240, 240), 'a ground walk test rejects both the sill and the ramp');
  assert.equal(shot.preview(), 'body:hunter');
  shot.swing(1);
  assert.equal(shot.events[0]?.kind, 'hit');
}
{
  const shot = battle(50, false, 'speargun');
  assert.equal(shot.preview(), undefined);
  shot.swing(1);
  assert.equal(shot.events[0]?.kind, 'miss');
}

for (const height of [16, 22]) {
  const f = battle(height), before = f.life();
  f.focus.request('toggle');
  assert.equal(f.focus.follow(0, 0, 16)?.id, 'hunter', 'the low sill leaves the target visible');
  assert.equal(f.preview(), undefined);
  f.swing(3);
  assert.deepEqual(f.events.map(e => [e.kind, e.beat]), [['miss', 0], ['miss', 1], ['hit', 2]]);
  assert.equal(f.life(), before - 1);
  assert.equal(f.windup(), 0);
  const hammer = battle(height, false, 'iron_hammer');
  assert.equal(hammer.preview(), 'body:hunter');
  hammer.swing(1);
  assert.equal(hammer.events[0]?.kind, 'hit');
}
{
  const f = battle(50);
  f.focus.request('toggle');
  assert.equal(f.focus.follow(0, 0, 16), undefined);
  f.swing(3);
  assert.deepEqual(f.events.map(e => e.kind), ['miss', 'miss', 'miss']);
  assert.equal(f.windup(), 0);
}
{
  const f = battle();
  f.surface.heights.forEach((_, i, h) => { h[i] = (i % 60) * 2; });
  f.focus.request('toggle');
  assert(f.focus.follow(0, 0, 80)!.pitch > 0, 'lock must look uphill');
}

for (const floor of [0, 1]) {
  const feedback = battle(0, true);
  feedback.layer.player = feedback.layer.hunter = floor;
  feedback.swing(1);
  assert(feedback.combat.applyToolDamage('hunter', 999));
  feedback.layer.hunter = 0; // AISystem.getLayer after despawn
  assert.equal(feedback.events.length, 2);
  for (const event of feedback.events) {
    assert(event.kind === 'hit');
    assert.equal(event.killed, event.source === 'tool');
    assert.equal(event.position.layer, floor);
    assert.equal(event.floor, floor * deck.rise);
    assert(surfaceRay(feedback.surface, player, event.position, floor, event.position.layer));
  }

  const f = battle(0, true);
  f.layer.player = f.layer.hunter = floor;
  assert.equal(f.preview(), 'body:hunter');
  f.focus.request('toggle');
  assert.equal(f.focus.follow(0, 0, 16)?.id, 'hunter');
  const before = f.life();
  f.combat.requestPlayerAttack();
  f.layer.hunter = 1 - floor;
  assert.equal(f.focus.follow(0, 0, 16), undefined);
  assert.equal(f.focus.lock.id, undefined);
  assert.equal(f.preview(), undefined);
  f.swing(0);
  assert.equal(f.events[0]?.kind, 'miss');
  assert.equal(f.life(), before);
  assert(!f.combat.applyToolDamage('hunter', 5));
  assert.equal(f.windup(), 0);
  f.layer.hunter = floor;
  assert.equal(f.windup(), 1);
  const health = f.combat.getHealth();
  f.layer.player = 1 - floor;
  for (let i = 0; i < 90; i++) f.tick();
  assert.equal(f.combat.getStats().attackTokensInUse, 0);
  assert.equal(f.combat.getHealth(), health, 'changing floors during windup must avoid the blow');
  f.layer.player = floor;
  assert.equal(f.windup(), 1);
  for (let i = 0; i < 90; i++) f.tick();
  assert(f.combat.getHealth() < health);
}

{
  const f = battle(0, true);
  f.layer.player = f.layer.hunter = 1;
  assert(!f.combat.applyHazardHit('underpass', 10, true));
  assert.equal(f.windup(), 1);
  f.combat.setPrimaryAssimilation(resolvePrimaryAssimilation({
    version: 1, worlds: { 'crystal-fibre': 100 }, unattributed: 0,
  }, 'crystal-fibre', 'crystal-fibre'));
  assert.equal(f.combat.getStats().attackTokensInUse, 0);
  assert(!f.combat.applyTitanHit('titan', 10));
  assert(f.combat.applyToolDamage('hunter', 5));
  for (const rules of RIFT_TITANS) {
    const hunt = new TitanHunt(rules, f.grid);
    f.layer.player = 1;
    hunt.advance(rules.firstMs, player, 0, assert.fail);
    const saved = hunt.exportState();
    assert(saved.strikes.every(m => m.layer === 1));
    assert(validTitanState(saved, rules, rules.firstMs, f.grid));
    const bad = structuredClone(saved);
    bad.strikes[0]!.layer = 2;
    assert(!validTitanState(bad, rules, rules.firstMs, f.grid));
    const restored = new TitanHunt(rules, f.grid);
    restored.restore(saved, rules.firstMs);
    f.layer.player = 0;
    assert(restored.marks.every(m => !restored.exposed(m, player)));
    restored.advance(rules.firstMs + rules.windupMs + 2 * rules.spacingMs, player, 0, assert.fail);
  }
}

// The compass can reach the ground via a ramp, never by switching layers
// over identical XY. Slow zones use the same bounded walk for each candidate.
{
  const { grid } = battle(0, true);
  const below = deckPoint(deck, 0), above = { ...below, layer: 1 };
  for (const sign of [-1, 1]) {
    const ramp = deckPoint(deck, sign * 80), foot = deckPoint(deck, sign * 160);
    assert.deepEqual(collectToolRevealSnapshot(above, 128, grid, [below, { ...ramp, layer: 1 }], [foot], [below]),
      { enemyPositions: [ramp], nodePositions: [], corePositions: [] });
    assert.deepEqual(collectToolRevealSnapshot(above, 160, grid, [], [foot]).nodePositions, [foot]);
    assert.deepEqual(collectToolRevealSnapshot(foot, 160, grid, [above], []).enemyPositions, [below]);
    assert.deepEqual(collectToolRevealSnapshot(below, 128, grid, [above], []).enemyPositions, []);
    const a = deckPoint(deck, sign * 96, -56), b = deckPoint(deck, sign * 96, 56);
    assert.deepEqual(collectToolRevealSnapshot(a, 192, grid, [b], []).enemyPositions, [], 'solid ramp requires a detour');
    assert.deepEqual(collectToolRevealSnapshot(a, 256, grid, [b], []).enemyPositions, [b]);
  }
}

// A keeper needs 10 units of clearance, but the anchors of a 64-unit
// tripwire fit exactly on the two rails. A cast never hops to a different deck.
{
  const {surface} = battle(0, true);
  for (const axis of ['x', 'y'] as const) {
    const d = {...deck,axis};
    const grid = new TileGrid(tileMap,{...surface,decks:[d]});
    for (const sign of [-1,1]) {
      const facing = axis === 'x' ? {x:sign,y:0.12} : {x:0.12,y:sign};
      const cast = (along:number,cross:number) => findSurfaceStitch(deckPoint(d,along,cross),facing,32,64,grid,1,()=>false);
      for (const cross of [-18,0,14]) {
        const origin = deckPoint(d,0,cross);
        const line = cast(0,cross);
        assert(line);
        const a=line.pointA, b=line.pointB;
        assert.equal(Math.hypot(a.x-b.x,a.y-b.y),64);
        assert(Math.abs(Math.hypot((a.x+b.x)/2-origin.x,(a.y+b.y)/2-origin.y)-32)<1e-6);
        const mid = deckPoint(d,sign*Math.sqrt(32**2-cross**2));
        assert.deepEqual([(a.x+b.x)/2,(a.y+b.y)/2],[mid.x,mid.y]);
      }
      assert.equal(cast(120*sign,0),null);
      assert.equal(cast(0,23),null);
      assert.equal(findSurfaceStitch(d,{x:1,y:1},32,64,grid,1,()=>true),null);
      assert.equal(findSurfaceStitch(d,{x:0,y:0},32,64,grid,1,()=>true),null);
    }
  }
  const flat = new TileGrid(tileMap);
  assert(findSurfaceStitch(player,{x:1,y:0},32,64,flat,0,()=>true));
  assert(!findSurfaceStitch(player,{x:1,y:0},32,64,flat,0,()=>false));
  const blocked = battle(90,true);
  assert(!findSurfaceStitch(player,{x:1,y:0},32,64,blocked.grid,1,()=>true));
}

// Area sources survive their caster walking off the bridge, including a save.
{
  const {grid} = battle(0,true);
  let floor = 1, hunter = 0;
  const position = { ...enemy }, pulses: number[] = [], decoys: number[] = [], controls = new Set<string>();
  const graphics: object = new Proxy({}, { get: () => () => graphics });
  const make = () => new CatalogAbilityRuntime({ add: { graphics: () => graphics } } as never,
    () => player, () => [{ getId: () => 'hunter', getPosition: () => position }] as never, {
      getPlayerLayer: () => floor, getEnemyLayer: () => hunter,
      setEnemyControl: (_, source) => controls.add(source), clearEnemyControl: (_, source) => controls.delete(source),
      isGroundConnected: (_a, _b, _range, layer) => layer === 1,
      getSoundLureDestination: () => enemy, reportSoundLure: (_p, _r, _bounded, layer) => pulses.push(layer!),
      setVisualDecoy: (_id, p, layer) => { if (p) decoys.push(layer!); },
      getStitchPlacement: (length,distance) => findSurfaceStitch(player,{x:1,y:0},distance,length,grid,floor,()=>false),
    });
  const ability = (family: string) => getCatalogAbilityByDefinition(Object.values(CATALOG_ITEMS)
    .find(item => item.familyId === family && item.slot === 'active')!.id, 'contaminant-v1')!;
  const active = make();
  assert(!active.getTargetPreview(ability('solidify')));
  for (const family of ['slow_zone', 'tripwire', 'sound_lure', 'image_lure']) assert(active.use(ability(family), family, () => true));
  position.x = 230;
  active.update(16);
  assert.equal(controls.size, 0);
  const state = active.exportRuntimeState();
  assert(validateCatalogAbilityRuntimeState(state));
  assert(state.effects.every(e => e.layer === 1));
  const bad = structuredClone(state);
  bad.effects[0]!.layer = 2;
  assert(!validateCatalogAbilityRuntimeState(bad));
  floor = 0;
  const resumed = make();
  resumed.restoreRuntimeState(state);
  const projected: FieldPower[] = [];
  resumed.projectField(projected);
  assert.equal(projected.length, 4);
  assert(projected.every(p => p.layer === 1));
  assert.deepEqual(decoys, [1, 1]);
  hunter = 1;
  resumed.update(16);
  assert.equal(controls.size, 1);
  position.x = 258;
  resumed.update(16);
  assert.equal(controls.size, 2);
  hunter = 0;
  resumed.update(1000);
  assert.equal(controls.size, 0);
  assert.deepEqual(pulses, [1, 1]);
}
console.log('Surface combat passed: cover, lock, combo, counters, layer changes, feedback, titans, survey and tools');
