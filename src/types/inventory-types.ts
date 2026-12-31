import type { Contaminant, Vector2 } from './game-types';

export type ItemLocation =
  | { kind: 'stash' }
  | { kind: 'carried' }
  | { kind: 'defense'; slot: number }
  | { kind: 'ground'; runId: string; position: Vector2 & { layer?: 1 } };
export interface ItemSource { nodeId?: string; runId?: string; fragmentId?: string }
export interface EquipmentLifecycle { stage: 'defense' | 'tool' | 'broken' | 'inert'; impactCharges: number; usesRemaining: number }
export type GearRank = 0 | 1 | 2 | 3;
export interface RolledStat {
  id: string;
  tier: 1 | 2 | 3;
  amount: number;
}
export interface GearRoll {
  version: 8;
  rank: GearRank;
  origin: 'drop' | 'first' | 'relief';
  prefix?: RolledStat;
  suffix?: RolledStat;
  mechanism?: string;
  directed?: true;
}
export interface GearInstance extends EquipmentLifecycle {
  id: string;
  definitionId: string;
  roll?: GearRoll;
}
export type BreachKind = 'heal' | 'purge' | 'shield' | 'free' | 'trace' | 'rush';
export interface Wish {
  group: string;
  base?: string;
  missed: number;
  missedInGroup: number;
}
export interface GearDiscovery {
  seen: string[];
  weapon?: Wish;
  apparel?: Wish;
}
export const apparelSlots = ['head', 'mask', 'coat', 'wrist', 'hand', 'waist', 'leg', 'foot'] as const;
export type WeaponInstance = GearInstance;
export type ApparelInstance = GearInstance;
export interface OfferingTransformResult { itemId: string; kind: 'weapon' | 'apparel' | 'contaminant'; definitionId: string; slotIndex: number }
export type InventoryItem = (
  | { kind: 'apparel'; apparel: ApparelInstance }
  | { kind: 'weapon'; weapon: WeaponInstance }
  | { kind: 'contaminant'; contaminant: Contaminant }
) & { id: string; location: ItemLocation; source?: ItemSource };
/** Missing apparel keys on pre-outfit saves mean empty sockets. */
export interface InventoryEquipment {
  headId?: string | null; wristId?: string | null; handId?: string | null;
  waistId?: string | null; legId?: string | null; footId?: string | null;
  disabled?: string[];
  breach?: Record<string, BreachKind>;
  /** A discovered definition, not an inventory item reference. */
  lanternCharm?: string | null;
  maskId?: string | null; coatId?: string | null; weaponId: string | null; toolIds: (string | null)[]; defenseIds: (string | null)[] }
/** Durable facts paid at departure; these are not event trigger counts. */
export interface RunPassiveReceipt {
  itemId: string;
  catalogVersion: 'contaminant-v1';
  definitionId: string;
  publicName: string;
  familyId: 'sight' | 'capacity';
  benefit: number;
  usesConsumed: 1;
  usesRemaining: number;
}
export interface RunInventoryLedger {
  id: string;
  status: 'active' | 'settled';
  carriedOutIds: string[];
  revealedNodes: Record<string, string[]>;
  destroyedIds: string[];
  catalogVersion?: 'legacy-v1' | 'contaminant-v1';
  lootAlgorithmVersion?: 1;
  combatRulesVersion?: 1 | 2;
  arsenalVersion?: 8;
  /** Frozen at departure. Absent in earlier gear runs with single attacks and six loot pools. */
  meleeVersion?: 1 | 2;
  /** Starting preferences and ordered first revelations allow deterministic replay of directed drops. */
  gearStart?: GearDiscovery;
  gearReveals?: { key: string; base: string; origin: GearRoll['origin'] }[];
  firstAtStart?: boolean;
  belongings?: import('@/systems/arsenal/manifest').Belonging[];
  gearReport?: import('@/systems/arsenal/events').GearReport;
  dropPlan?: import('@/systems/contaminant-drop-plan').ContaminantDropPlan;
  actionReceipts?: Record<string,{itemId:string;broken:boolean;usesLeft:number;definitionId?:string;catalogVersion?:'contaminant-v1'}>;
  /** Missing on historical settled records means unknown, not an empty receipt. */
  passiveReceipts?: RunPassiveReceipt[];
  outcome?: 'extract' | 'death' | 'abandon' | 'abandon-keep';
  returnedIds?: string[];
  kindlingGained?: number;
  baseSettled?: boolean;
}
export interface InventoryState {
  version: 1 | 2 | 3 | 4;
  items: InventoryItem[];
  equipment: InventoryEquipment;
  run: RunInventoryLedger | null;
  starterGranted: boolean;
  firstWeaponDiscovered: boolean;
  arsenal?: GearDiscovery;
  gearHistory?: import('@/systems/arsenal/history').GearHistory;
  discoveredCatalogIds?: string[];
  catalogTutorialRevealed?: boolean;
  offeringReceipts?: Record<string,OfferingTransformResult[]>;
  nextAcquiredOrdinal?: number;
  /** Required in schema 4. Older records migrate without inventing past visits. */
  riftWorldHistory?: import('./rift-world-history').RiftWorldHistory;
}
export type InventoryError = 'invalid-item' | 'duplicate-id' | 'duplicate-action' | 'wrong-location' | 'equipped' | 'incompatible' | 'overweight' | 'run-active' | 'no-active-run' | 'invalid-ground' | 'storage-failed' | 'missing-weapon' | 'not-ready';
export type InventoryResult<T = undefined> = { ok: true; value: T } | { ok: false; error: InventoryError };
export interface InventoryRules {
  capacity: number;
  contaminantWeight: number;
  weaponDefinition: (id: string) => { id: string; weight: number } | undefined;
  isPassiveTool: (contaminant: Contaminant) => boolean;
  toolSlotCount: () => number;
  defenseSlotCount: () => number;
  starterDefinitionId?: string;
}
type BeforePickup<T> = T extends InventoryItem ? Omit<T, 'location'> : never;
export type NewInventoryItem = BeforePickup<InventoryItem>;
export interface InventoryGroundValidation {
  canTake: (item: Readonly<InventoryItem>) => boolean;
  canDrop: (position: Readonly<Vector2>) => boolean;
}

/** One lifecycle payload per item; never a parallel mutable inventory field. */
export function getEquipmentLifecycle(item: InventoryItem | NewInventoryItem): EquipmentLifecycle & { id: string } {
  if (item.kind === 'apparel') return item.apparel;
  return item.kind === 'weapon' ? item.weapon : item.contaminant;
}

export function wornIds(eq: InventoryEquipment): (string | null)[] {
  return [eq.weaponId, ...apparelSlots.map((slot) => eq[`${slot}Id`] ?? null), ...eq.toolIds];
}
