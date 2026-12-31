// TSX_TSCONFIG_PATH=tools/contam-preview/tsconfig.json node --import tsx --import ./tools/recovery/register-css.mjs tools/map-workshop/check-surface-recovery-step.ts
// Arcade emits worldstep before scene.update. The sprite still has the old
// coordinates when a titan can start a volley and persist its first mark.
import assert from 'node:assert/strict';
import type { Player } from '@/entities/player';
import { nativeBodyCollision } from '@/generation/world-study/native-body-collision';
import { createR100ProductionRecipe } from '@/generation/world-study/r100-package';
import { createR100ProductionMap } from '@/generation/world-study/r100-production-map';
import { deckPoint } from '@/generation/world-study/rift-surface';
import { TileGrid } from '@/systems/tile-grid';
import { TitanHunt, validTitanState } from '@/systems/titan-hunt';
import type { Vector2 } from '@/types/game-types';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });
const { RiftScene } = await import('@/scenes/rift-scene');
for (const world of ['crystal-fibre', 'cinder-ridge']) {
  const recipe = createR100ProductionRecipe(world, 156, 'severe');
  const { layout, native } = createR100ProductionMap(recipe);
  const rules = recipe.contentDefinition.hunt?.titan, deck = native?.surface?.decks[0];
  assert(native?.surface && deck && rules);
  const grid = new TileGrid(layout.tileMap, native.surface);
  const scene = new RiftScene() as unknown as { player: Player; onNativeBodyStep(): void };
  let layer = 0;
  grid.sightLayer = () => layer;
  Object.assign(scene, { formFloorGrid: grid, nativeBody: nativeBodyCollision(native, layout),
    ai: { getPlayerLayer: grid.sightLayer, setPlayerLayer: (next: number) => { layer = next; } } });
  const corner = (p: Vector2) => ({ x: p.x - 10, y: p.y - 10 });
  const admissible = (point: Vector2) => {
    const titan = new TitanHunt(rules, grid);
    titan.advance(rules.firstMs, point, 0, assert.fail);
    return validTitanState(titan.exportState(), rules, rules.firstMs, grid);
  };
  for (const side of [-1, 1]) for (const entering of [true, false]) {
    const offset = entering ? .5 : -.5;
    const from = deckPoint(deck, side * (deck.halfLength + offset));
    const to = deckPoint(deck, side * (deck.halfLength - offset));
    layer = entering ? 0 : 1;
    const body = { enable: true, halfWidth: 10, halfHeight: 10, prev: corner(from), position: corner(to),
      velocity: { x: (to.x - from.x) * 60, y: (to.y - from.y) * 60 } };
    Object.assign(scene.player, { image: { ...from, body } });
    scene.player.syncNativeCentre(from);
    scene.onNativeBodyStep();
    assert.equal(layer, Number(entering));
    assert.deepEqual(scene.player.getPosition(), to);
    assert(!admissible(from), 'new layer plus previous sprite position produces a corrupt volley');
    assert(admissible(scene.player.getPosition()), 'same-frame position and layer must resume together');
  }
  console.log('PASS', world, rules.kind, rules.firstMs, 'ms, both ramp ends, ascent and descent');
}
