import { ASSIMILATION_RULES } from '@/generated/assimilation-data';
import { R100_WORLD_SELECTION_POLICY } from '@/generated/r100-world-selection';
import { mix32 } from '@/generation/seed-fork';
import { SeededRandom } from '@/utils/random';
import { runtimeInteger, runtimeRecord } from './ai/runtime-validation';
import { HEALING_PURIFIER_MIN_HP } from './assimilation-system';

export const DIRECTED_VISITS = ASSIMILATION_RULES.directed_visits;
export const DESTINATIONS = R100_WORLD_SELECTION_POLICY.departureWorlds;

/** Outside a draw, worldId suggests the last visited world. During a draw it
 * identifies the actual obligation, even across failed trips and repairs. */
export interface PrimaryRoute {
  readonly remaining: number;
  readonly seed: number;
  readonly worldId: string;
}

export function initialPrimaryRoute(seed: number): PrimaryRoute {
  const stream = mix32(seed, 'primary-route');
  const random = new SeededRandom(stream);
  return { remaining: DIRECTED_VISITS, seed: Math.floor(random.next() * 0x100000000), worldId: random.pick(DESTINATIONS) };
}

export function validPrimaryRoute(value: unknown): value is PrimaryRoute {
  return runtimeRecord(value) && runtimeInteger(value.remaining, 0, DIRECTED_VISITS)
    && runtimeInteger(value.seed, 0, 0xffffffff) && DESTINATIONS.some(id => id === value.worldId);
}

/** A broken purifier must not trap a highly assimilated player on a lethal
 * draw. Gathering repair supplies at home cannot discharge the original draw. */
export function canVisit(route: PrimaryRoute, destination: string, primary: string | null, repairableHp: number): boolean {
  return DESTINATIONS.some(id => id === destination) && (route.remaining > 0 || destination === route.worldId
    || (destination === primary && repairableHp < HEALING_PURIFIER_MIN_HP));
}

/** Called exactly once inside the return receipt, including death/abandon.
 * Only the third directed trip rolls the next draw, before the player sees it. */
export function settlePrimaryRoute(route: PrimaryRoute, worldId: string, success: boolean): PrimaryRoute {
  if (!DESTINATIONS.some(world => world === worldId)) throw Error('Unknown assimilation destination');
  if (!route.remaining) return success && route.worldId === worldId ? { ...route, remaining: DIRECTED_VISITS } : route;
  if (route.remaining > 1) return { ...route, remaining: route.remaining - 1, worldId };
  const random = new SeededRandom(route.seed);
  return { remaining: 0, worldId: random.pick(DESTINATIONS), seed: Math.floor(random.next() * 0x100000000) };
}
