import type { SaveDataV2 } from './game-types';
import { validR100ProductionRecipe } from '@/generation/world-study/r100-package';
import type { WorldProductionRecipe } from '@/generation/world-study/production-recipe';
import { validLegacyWorldRecipe } from '@/generation/legacy-rift-generation';
/** A complete simulation state has one revision with the containing base and
 * inventory record. Domain owners validate `state` before it touches a scene. */
export interface RiftCheckpoint<State = unknown> {
  version: 1;
  runId: string;
  sequence: number;
  identity: {
    worldId: 'suspended-sea' | 'procedural-rift';
    layoutId: 'sea-open-channel' | 'sea-folded-ridge' | 'procedural-rift';
    recipeId?: string;
    /** Absent for legacy worlds; present only for the shared world-space generator. */
    generation?: WorldProductionRecipe;
    catalogVersion?: 'legacy-v1' | 'contaminant-v1';
    lootAlgorithmVersion?: 1;
    combatRulesVersion?: 1 | 2;
    seed: number;
    signature: string;
  };
  elapsedMs: number;
  state: State;
}

export function validRiftCheckpoint(value: unknown): value is RiftCheckpoint {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<RiftCheckpoint>;
  const identity = data.identity;
  return data.version === 1 && typeof data.runId === 'string' && data.runId.length > 0
    && Number.isSafeInteger(data.sequence) && data.sequence! >= 0
    && Number.isFinite(data.elapsedMs) && data.elapsedMs! >= 0
    && !!identity && (identity.worldId === 'suspended-sea' || identity.worldId === 'procedural-rift')
    && (identity.worldId === 'procedural-rift' ? identity.layoutId === 'procedural-rift' : ['sea-open-channel', 'sea-folded-ridge'].includes(identity.layoutId))
    && Number.isSafeInteger(identity.seed) && identity.seed >= 0
    && (identity.recipeId === undefined || typeof identity.recipeId === 'string')
    && (identity.generation === undefined || (identity.worldId === 'procedural-rift' && (validLegacyWorldRecipe(identity.generation) || validR100ProductionRecipe(identity.generation))))
    && (identity.catalogVersion === undefined || ['legacy-v1','contaminant-v1'].includes(identity.catalogVersion))
    && (identity.lootAlgorithmVersion === undefined || identity.lootAlgorithmVersion === 1)
    && (identity.combatRulesVersion === undefined || identity.combatRulesVersion === 1 || identity.combatRulesVersion === 2)
    && typeof identity.signature === 'string' && identity.signature.length > 0
    && data.state !== null && typeof data.state === 'object';
}

/** Detect accidental storage corruption. This is not an anti-cheat signature. */
export function checkpointChecksum(value: unknown): string {
  const bytes = JSON.stringify(value);
  if (bytes === undefined) throw new Error('Checkpoint is not serializable');
  return checksumJson(bytes);
}

function checksumJson(bytes: string): string {
  let hash = 2166136261;
  for (let index = 0; index < bytes.length; index++) {
    hash ^= bytes.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Only for a freshly collected plain save record. Use its exact JSON both
 * for the checksum and storage. Replacing the final object delimiter appends
 * the same last field as the legacy writer without traversing the world again.
 * checksumJson returns eight hex digits, never player input. */
export function serializeRiftFrame(data: SaveDataV2): string {
  if (!data.riftCheckpoint || data.checkpointChecksum !== undefined) throw new Error('Expected unsigned Rift frame');
  const bytes = JSON.stringify(data);
  return bytes.slice(0, -1) + ',"checkpointChecksum":"' + checksumJson(bytes) + '"}';
}

/** Written atomically with beginRun, before any entry animation or scene creation. */
export interface RiftDepartureIntent {
  version: 1;
  runId: string;
  identity: RiftCheckpoint['identity'];
  conditions: { modifiers: import('@/managers/game-state').SortieModifiers; cycle: number;
    /** Absent on already-paid historical departures, which retain legacy pressure. */
    assimilationMode?: 'persistent-v1' | 'primary-v2' };
}
export function validRiftDeparture(value: unknown): value is RiftDepartureIntent {
  if (!value || typeof value !== 'object') return false;
  const item = value as RiftDepartureIntent;
  const mods = item.conditions?.modifiers;
  return validRiftCheckpoint({ ...item, sequence: 0, elapsedMs: 0, state: {} })
    && Number.isSafeInteger(item.conditions?.cycle) && item.conditions.cycle >= 0
    && (item.conditions.assimilationMode === undefined || item.conditions.assimilationMode === 'persistent-v1'
      || item.conditions.assimilationMode === 'primary-v2' && item.identity.generation?.version === 3)
    && !!mods && Object.values(mods).every(Number.isFinite)
    && Number.isFinite(mods.chaosRateModifier) && Number.isFinite(mods.kindlingValueModifier)
    && Number.isFinite(mods.startingChaos);
}
