import { FAMILY_RULESET } from '../../generated/assimilation-family-data';

/** Protocol identities, in deterministic tie-breaking order. Values are 1/10,000 pp. */
export const FAMILIES = ['folded-slab', 'fibre-knot', 'broken-shell', 'granular-ridge', 'membrane-rim', 'gel-flow'] as const;
export const TRACKS = ['healing', 'targeted', 'uptake', 'anchor', 'bridge'] as const;
export const UNITS_PER_POINT = 10_000;
export const BODY_UNITS = 100 * UNITS_PER_POINT;
export type Family = typeof FAMILIES[number];
export type Track = typeof TRACKS[number];
export type Vector = Record<Family, number>;
export type Levels = Record<Track, number>;
export type RuleValues = { [K in keyof typeof FAMILY_RULESET.rules]: number };
export type EquipmentEffect = 'foreign_penalty_relief' | 'anchor_one_family' | 'bridge_efficiency';
export interface RuleSet {
  readonly algorithm: 1;
  readonly version: string;
  readonly rules: RuleValues;
  readonly ranks: readonly { id: string; track: Track; rank: number; prevId: string; name: string; requirement: string; cost: number; effect: string; value: number }[];
  readonly equipment: readonly { id: string; name: string; effect: EquipmentEffect; value: number }[];
  readonly worldFamilies: Readonly<Record<string, Family>>;
}
export interface Targets {
  readonly uptake: Family | null;
  readonly anchor: Family | null;
  readonly bridge: readonly [Family, Family] | null;
}
export interface FrozenControl {
  readonly targets: Targets;
  readonly levels: Levels;
  readonly equipmentId: string | null;
  readonly redirect: number;
  readonly protectionUnits: number;
  readonly bridgeEfficiency: number;
  readonly foreignRelief: number;
  readonly broadHealingUnits: number;
  readonly targetedEfficiency: number;
}
export interface Source {
  readonly exposureWorldId: string;
  readonly expressionFamily: Family;
  readonly units: number;
}
export interface RouteCard {
  readonly id: string;
  readonly family: Family;
  readonly pool: readonly Family[];
  readonly mandatory: boolean;
}
export interface FamilySnapshot {
  readonly protocol: 'family-v2';
  readonly revision: number;
  readonly ruleset: RuleSet;
  readonly vector: Vector;
  readonly sources: readonly Source[];
  readonly levels: Levels;
  readonly naturalContacts: readonly Family[];
  readonly returnedFamilies: readonly Family[];
  readonly successfulReturns: number;
  readonly peakUnits: number;
  readonly targets: Targets;
  readonly route: { readonly directedCount: number; readonly rng: number; readonly card: RouteCard | null };
  readonly departure: null | {
    readonly runId: string; readonly worldId: string; readonly family: Family;
    readonly control: FrozenControl; readonly uptakeSites: readonly string[];
    readonly bonusCarry: number; // Integer millionths of one kindling.
    readonly naturalRemainder: number; // Sub-unit time integration, never body mass.
    readonly replacementRemainder: number;
  };
  readonly lastHealing: null | { readonly id: string; readonly revision: number };
}
export interface AssimilationContext {
  readonly total: number; readonly matched: number; readonly foreignRaw: number; readonly foreign: number;
  readonly radiusScale: number; readonly perceptionScale: number; readonly kindlingBonus: number;
  readonly pollutionScale: number; readonly pollutionSpeedScale: number; readonly foreignSpeedScale: number;
  readonly speedScale: number; readonly meleeScale: number;
  readonly reasons: { readonly local: number; readonly bridge: number; readonly relief: number };
}
