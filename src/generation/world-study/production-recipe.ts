import { validR100ProductionRecipe } from './r100-package';
/** A departure freezes its selected recipe; CSV edits apply only to future trips. */
import { WORLD_PRODUCTION_POOL } from '@/generated/rift-world-pool-data';
import { CONTAMINATION_DIALECT_DATA } from '@/generated/contamination-family-data';
import { mix32 } from '@/generation/seed-fork';
import { worldProfileById } from './profiles';
import { SPACE_PROFILES, validateSpaceProfile, type SpaceProfile } from './space-profile';
import { validateSurfaceRecipe } from './surface-field';
import type { WorldProfile } from './types';
import { compileWorldConditions, validWorldConditions, type ResolvedWorldConditions } from './world-conditions';

export interface WorldProductionRecipeV1 {
  readonly version: 1;
  readonly requestedSeed: number;
  readonly profile: WorldProfile;
  readonly space: SpaceProfile;
  readonly contentFragmentTypeId: string;
  /** Missing on saved departures means the historical cropped geometry. */
  readonly paintGeometryVersion?: 1 | 2;
}
/** Generation versions are independent of the paint geometry sub-contract. */
export interface WorldProductionRecipeV2 extends Omit<WorldProductionRecipeV1, 'version' | 'paintGeometryVersion'> {
  readonly version: 2;
  readonly paintGeometryVersion: 2;
  readonly conditions: ResolvedWorldConditions;
}
export interface WorldProductionRecipeV3 extends Omit<WorldProductionRecipeV1, 'version' | 'paintGeometryVersion'> {
  readonly version: 3;
  readonly paintGeometryVersion: 2;
  /** Revision 4 material identity; absent on immutable earlier packages. */
  readonly appearance?: import('./r100-world-appearance').R100WorldAppearance;
  /** Revision 7 freezes expansion/exploration policy; older records omit it. */
  readonly spatialPolicy?: import('./r100-spatial-world').R100SpatialPolicy;
  /** Revision 9 freezes environmental search-site generation and visual provenance. */
  readonly searchSitePolicy?: import('./search-site-types').R100SearchSitePolicy;
  /** Revision 11 freezes joint solid/VOID completion rules and template parameters. */
  readonly augmentationPolicy?: import('./spatial-augmentation-types').SpatialAugmentationPolicy;
  /** Revision 12 generates whole layouts from explicitly reviewed world intent. */
  readonly nativeSpatial?: import('./native-spatial-types').NativeSpatialRuntimeInput;
  /** Revision 13 freezes the reviewed direct L/H/S authoring and seed rules. */
  readonly nativeConstruction?: import('./native-construction-recipe').NativeConstructionRuntimeInput;
  /** Revision 14: shared, seed-driven construction; no authored world layout. */
  /** Revision 15. Region rules travel with the departure, including old CSV values. */
  readonly relief?: import('./rift-relief').RiftReliefPolicy;
  readonly districts?: import('./rift-districts').RiftDistrictPolicy;
  /** Revision 16 freezes both the visible front and its maximum outdoor sound masking. */
  readonly weather?: import('./rift-weather').RiftWeather;
  /** Check search stations after furnishing. Only heavy trips also redistribute patrols. */
  /** Rule 2 also checks approaches from both banks on severe journeys. */
  readonly watchRule?: 1 | 2;
  readonly nativeAuto?: import('./native-auto-types').NativeAutoRuntimeInput;
  readonly automaticSupplyPolicy?: import('./automatic-supply-policy').R100AutomaticSupplyPolicy;
  readonly surfacePixelBudget?: 8388608;
  /** The departure freezes the species, contact effects and appearance for this world. */
  readonly crystalFamily?: readonly import('./crystal-fauna').Species[];
  /** v1 retains original support, v2 expands the forest margin. The ridge
   * (v3) keeps v2 controls and divides the search across refitted projections. */
  readonly crystalView?: 'first-person-v1' | 'first-person-v2' | 'first-person-v3' | 'first-person-v4';
  readonly enemyAppearance?: import('./enemy-appearance-contract').EnemyAppearanceContract;
  readonly enemyMaterialVersion?: 1;
  readonly enemyMaterial?: import('@/entities/form-renderers/d/world-adaptation').EnemyWorldAdaptation;
  /** Revision 13 freezes actual AI/Host forms before placement and admission. */
  readonly enemyDeployment?: import('./native-enemy-deployment').NativeEnemyDeployment;
  readonly nativeDefinition: import('./r100-master-world').MasterDefinition;
  readonly gradeDefinition: import('./pollution-grade').PollutionGradeDefinition;
  readonly contentDefinition: import('./r100-expedition').R100ExpeditionDefinition;
  readonly package: import('./r100-package').R100PackageIdentity;
}
export type WorldProductionRecipe = WorldProductionRecipeV1 | WorldProductionRecipeV2 | WorldProductionRecipeV3;
export function validWorldFallbackSeeds(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.length <= 32 && new Set(value).size === value.length
    && value.every(seed => Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff);
}
const COLOR_ROLES = ['void','shadow','floorDeep','floor','floorLight','materialDark','materialMid','materialLight','faceLight','accentDim','peak','actorDark','actorMid','actorLight','ground','groundLight','groundDark','wall','wallLight','wallDark','accent','accentLight'] as const;
const named = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200;
export function validWorldProductionRecipe(value: unknown): value is WorldProductionRecipe {
  try {
    if (value && typeof value === 'object' && (value as { version?: unknown }).version === 3) return validR100ProductionRecipe(value);
    if (!value || typeof value !== 'object') return false;
    const recipe = value as WorldProductionRecipe, profile = recipe.profile;
    if ((recipe.version !== 1 && recipe.version !== 2) || (recipe.paintGeometryVersion !== undefined && recipe.paintGeometryVersion !== 1 && recipe.paintGeometryVersion !== 2)
      || !Number.isSafeInteger(recipe.requestedSeed) || recipe.requestedSeed < 0 || recipe.requestedSeed > 0xffffffff
      || !profile || !named(profile.id) || !named(profile.label) || typeof profile.description !== 'string' || profile.description.length > 2000
      || !['strata','crystal','glaze'].includes(profile.material) || !profile.palette
      || !COLOR_ROLES.every(key => Number.isSafeInteger(profile.palette[key]) && profile.palette[key] >= 0 && profile.palette[key] <= 0xffffff)
      || !recipe.space || !named(recipe.space.id) || !named(recipe.space.label)
      || !named(recipe.contentFragmentTypeId) || !CONTAMINATION_DIALECT_DATA[recipe.contentFragmentTypeId]) return false;
    validateSurfaceRecipe(profile.surface); validateSpaceProfile(recipe.space);
    if (recipe.version === 2 && (recipe.paintGeometryVersion !== 2 || !validWorldConditions(recipe.conditions)
      || recipe.conditions.seed !== recipe.requestedSeed
      || !validWorldFallbackSeeds(recipe.conditions.fallbackSeeds))) return false;
    return true;
  } catch { return false; }
}
export function selectWorldProductionRecipe(requestedSeed: number): WorldProductionRecipe {
  if (!Number.isSafeInteger(requestedSeed) || requestedSeed < 0 || requestedSeed > 0xffffffff) throw new Error('Invalid world selection seed');
  const pool = WORLD_PRODUCTION_POOL.filter(row => row.enabled);
  const total = pool.reduce((sum, row) => sum + row.weight, 0);
  let ticket = mix32(requestedSeed, 'production-world-pool-v1') / 0x100000000 * total;
  const chosen = pool.find(row => { ticket -= row.weight; return ticket < 0; });
  if (!chosen) throw new Error('No enabled world production recipe');
  const space = SPACE_PROFILES.find(row => row.id === chosen.spaceId);
  if (!space) throw new Error(`Missing world space ${chosen.spaceId}`);
  // No shared mutable references to generated config enter the save.
  const profile = worldProfileById(chosen.profileId);
  return JSON.parse(JSON.stringify({ version: 2, requestedSeed, profile,
    space, contentFragmentTypeId: chosen.contentFragmentTypeId, paintGeometryVersion: 2,
    conditions: compileWorldConditions(requestedSeed, profile, space) })) as WorldProductionRecipeV2;
}
