import { R100_WORLD_SELECTION_POLICY } from '@/generated/r100-world-selection';
import { mix32 } from '@/generation/seed-fork';
import { primaryCandidates, validAssimilationSources, type AssimilationSources } from '@/systems/assimilation-system';
import { initialPrimaryRoute, validPrimaryRoute, type PrimaryRoute } from '@/systems/assimilation-route';
import { runtimeInteger, runtimeRecord } from '@/systems/ai/runtime-validation';
import { generateSeed, SeededRandom } from '@/utils/random';

export interface AssimilationTrip {
  readonly runId: string;
  readonly worldId: string;
  readonly searches: number;
  readonly before: number;
}
export interface AssimilationOpportunity extends AssimilationTrip {
  readonly impactOccurred: boolean;
}
/** The amounts still belong to assimilationSources. Only the tie decision and
 * evidence not derivable from the amounts are stored here. */
export interface AssimilationProgress {
  readonly version: 1;
  readonly primary: string | null;
  readonly tieSeed: number;
  readonly route: PrimaryRoute;
  readonly contacts: readonly string[];
  readonly trip: AssimilationTrip | null;
  readonly opportunity: AssimilationOpportunity | null;
}

export const isAssimilationWorld = (id: unknown): id is string =>
  R100_WORLD_SELECTION_POLICY.departureWorlds.some(world => world === id);

/** A primary-v2 frame quotes exact points. Only legacy records can have a
 * missing share that needs to be recovered as unattributed during migration. */
export function completeSources(value: unknown, total: number): value is AssimilationSources {
  if (!validAssimilationSources(value, total)) return false;
  const sum = Object.values(value.worlds).reduce((n, points) => n + points, value.unattributed);
  return total === 0 ? sum === 0 : Math.abs(sum - total) <= 1e-8;
}

function validTrip(item: unknown, minimum: number): item is AssimilationTrip {
  return runtimeRecord(item) && typeof item.runId === 'string' && !!item.runId
    && typeof item.before === 'number' && item.before >= 0 && item.before <= 100
    && isAssimilationWorld(item.worldId) && runtimeInteger(item.searches, minimum, 4096);
}

export function validAssimilationProgress(value: unknown, sources: AssimilationSources): value is AssimilationProgress {
  if (!runtimeRecord(value) || value.version !== 1 || !runtimeInteger(value.tieSeed, 0, 0xffffffff)
    || !validPrimaryRoute(value.route) || !Array.isArray(value.contacts) || !value.contacts.every(isAssimilationWorld)
    || new Set(value.contacts).size !== value.contacts.length) return false;
  const candidates = primaryCandidates(sources);
  if (candidates.length ? !isAssimilationWorld(value.primary) || !candidates.includes(value.primary)
    : value.primary !== null) return false;
  const { trip, opportunity, contacts } = value;
  if (trip !== null && opportunity !== null) return false;
  if (trip !== null && !validTrip(trip, 0)) return false;
  if (opportunity !== null && (!runtimeRecord(opportunity) || typeof opportunity.impactOccurred !== 'boolean'
    || !validTrip(opportunity, 1))) return false;
  const receipt = trip ?? opportunity;
  return !receipt || receipt.searches < 2 || contacts.includes(receipt.worldId);
}

/** A preview of a new tie exposes every possible winner, never the next roll. */
export function previewPrimary(previous: AssimilationSources, primary: string | null, next: AssimilationSources) {
  const candidates = primaryCandidates(next);
  if (candidates.length < 2) return { primary: candidates[0] ?? null, candidates };
  const before = primaryCandidates(previous);
  const unchanged = before.length === candidates.length && candidates.every((id, i) => id === before[i]);
  return { primary: unchanged ? primary : null, candidates };
}

export function resolvePrimary(progress: AssimilationProgress, previous: AssimilationSources,
  next: AssimilationSources): AssimilationProgress {
  const { primary, candidates } = previewPrimary(previous, progress.primary, next);
  if (primary || !candidates.length) return progress.primary === primary ? progress : { ...progress, primary };
  // Only a changed, tied top group consumes the private stream. Even a return to
  // the checkpoint immediately before the change will make the same choice.
  const winner = new SeededRandom(progress.tieSeed).pick(candidates);
  return { ...progress, primary: winner, tieSeed: mix32(progress.tieSeed, 'primary-tie') };
}

export function emptyAssimilationProgress(seed = generateSeed()): AssimilationProgress {
  return { version: 1, primary: null, tieSeed: seed, route: initialPrimaryRoute(seed), contacts: [], trip: null, opportunity: null };
}

export function sourcePoints(sources: AssimilationSources, id: string): number {
  if (id === 'unattributed') return sources.unattributed;
  return Object.prototype.hasOwnProperty.call(sources.worlds, id) ? sources.worlds[id]! : 0;
}

/** A decrease without an explicit target is broad healing. All other changes
 * edit exactly one source. Both preview and commit call this same projection. */
export function projectSources(sources: AssimilationSources, before: number, after: number,
  id?: string): AssimilationSources {
  if (!after) return { version: 1, worlds: {}, unattributed: 0 };
  if (after === before) return sources;
  const worlds = { ...sources.worlds };
  let unattributed = sources.unattributed;
  if (after < before && id === undefined) {
    const scale = after / before;
    // A sole source must remain equal to the body. Even a one-ulp overshoot
    // here can refill to 100.00000000000001 while the active frame quotes 100.
    const scalePoints = (points: number) => points === before ? after : Math.min(after, points * scale);
    for (const key of Object.keys(worlds)) worlds[key] = scalePoints(worlds[key]!);
    unattributed = scalePoints(unattributed);
  } else {
    const key = id ?? 'unattributed';
    const amount = sourcePoints(sources, key);
    // Compare against the projected total, not a subtraction of the delta. This
    // avoids leaving a tiny phantom source after removing a fractional balance.
    const remaining = after <= before - amount ? 0 : amount === before ? after : Math.min(after, amount + (after - before));
    if (key === 'unattributed') unattributed = remaining;
    else if (remaining > 0) worlds[key] = remaining;
    else delete worlds[key];
  }
  return { version: 1, worlds, unattributed };
}
