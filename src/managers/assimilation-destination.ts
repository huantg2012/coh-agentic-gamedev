import { gameState } from './game-state';
import { canVisit, DESTINATIONS } from '@/systems/assimilation-route';
import { resolvePrimaryAssimilation } from '@/systems/assimilation-system';

// A failed repair or purchase restores a deep copy. Bind the draft to this
// specific draw/turn so that rollback keeps it and a new turn invalidates it.
let selection: { turn: string; destination: string } | undefined;
function routeTurn(): string {
  const { seed, remaining, worldId } = gameState.getAssimilationRoute();
  return [seed, remaining, worldId, gameState.getCycle()].join('/');
}

function previewWorld(): string | null {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('rift');
  return DESTINATIONS.find(world => world === id) ?? null;
}

export function destinationAllowed(id: string): boolean {
  const preview = previewWorld();
  if (preview) return id === preview;
  const purifier = gameState.getModule('PURIFIER');
  const repairable = purifier
    ? gameState.previewModuleRepair(purifier.hp, purifier.maxHp, gameState.getKindlingReserve()) : 0;
  return canVisit(gameState.getAssimilationRoute(), id, gameState.getAssimilationPrimary(), repairable);
}

export function selectDestination(id: string): boolean {
  if (!destinationAllowed(id)) return false;
  selection = { turn: routeTurn(), destination: id };
  return true;
}

export function getDestination(): string {
  const route = gameState.getAssimilationRoute();
  const draft = selection?.turn === routeTurn() ? selection.destination : undefined;
  return draft && destinationAllowed(draft) ? draft : previewWorld() ?? route.worldId;
}

export function getDestinationEffect() {
  return resolvePrimaryAssimilation(gameState.getAssimilationSources(), gameState.getAssimilationPrimary(), getDestination());
}
