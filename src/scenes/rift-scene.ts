import { toolDebt } from '@/systems/arsenal/tools';
import type { AttackPlan } from '@/systems/arsenal/projection';
import { strikeSound } from '@/systems/arsenal/strike-sound';
import { debts, gearOf, type Cost } from '@/systems/arsenal/catalog';
import { gearNotice, publicItemName, type GearNotice } from '@/systems/arsenal/manifest';
import { gearQuality } from '@/systems/arsenal/describe';
import type { InventoryItem } from '@/types/inventory-types';
import { gearMark } from '@/ui/dom/gear-grade';
import { firstUpgrade, revealName } from '@/ui/dom/gear-reveal';
import { gearModelId, outfitIcon, outfitModelId } from '@/systems/outfit/catalog';
import { killDrop, killKey, type SalvageTier } from '@/systems/outfit-loot';
import { LastLightPlayerPresentation, getPreparedLastLightPlayerAssets, type LastLightPlayerAssets } from '@/entities/player-last-light-presentation';
import { AssimilationPresentation } from '@/art/assimilation-presentation';
import { RIFT_PLAYER_PRESENTATIONS } from '@/generated/rift-player-presentations';
import { nativeRiftPlayerForRestore, NATIVE_BODY_GEOMETRY_VERSION } from '@/systems/native-rift-body-recovery';
import { floorHeight, surfaceBlockCells, surfaceLayerStep, surfaceRay, validSurfaceLayer, type RiftSurface } from '@/generation/world-study/rift-surface';
import { searchTargetHeight } from '@/config/rift-distance';
import { footstepScale } from '@/generation/world-study/rift-weather';
import { resolveDeckMotion } from '@/systems/native-surface-motion';
import { nativeBodyCollision, type NativeBodyCollision, type NativeBodyMotion } from '@/generation/world-study/native-body-collision';
import { crystalPresentation } from '@/systems/crystal/admission';
import { TitanHunt } from '@/systems/titan-hunt';
import { CrystalExposure } from '@/systems/crystal/exposure';
import { clampCrystalPitch, CrystalControls } from '@/systems/crystal/controls';
import { discernible, FieldFocus } from '@/systems/crystal/field-focus';
import { crystalFloors } from '@/systems/rift-host-manifest';
import { createR100WorldPresentation, getPreparedR100Presentation } from '@/systems/r100-world-presentation';
import { resolveRuntimeEnemyWorldAppearance } from '@/entities/form-renderers/d/world-runtime';
import type { WorldMaterialLighting } from '@/entities/form-renderers/d/world-material-light';
import { createWorldPlaySurface, type WorldPlaySurface } from '@/systems/world-space-surface';
import { createGroundedWorldSearchVisual, createWorldSearchVisual } from '@/systems/world-search-presentation';
import { createR100ExtractionVisual } from '@/systems/r100-extraction-presentation';
import { createContaminantSourceRegions } from '@/generation/contaminant-source-regions';
import { createContaminantDropPlan } from '@/systems/contaminant-drop-plan';
import { projectItemForPlayer } from '@/systems/contaminant-catalog';
import { projectRunPassiveReceipts } from '@/systems/run-passive-receipt';
import { CATALOG_ITEMS } from '@/generated/contaminant-catalog-data';
import { sweepGroundDash } from '@/systems/tool-targeting';
import { proceduralRiftIdentity, installProceduralRiftRecovery, restoreProceduralLayout, restoreProceduralWorld, withPreparedProceduralRecovery } from '@/managers/rift-recovery';
import type { RiftRecoveryConditions } from '@/systems/rift-recovery-state';
import { RiftFrameCommit } from '@/systems/rift-frame-commit';
import { RiftStagedEntry } from '@/systems/rift-staged-entry';
import { RiftEntryFrameFence } from '@/systems/rift-entry-frame-fence';
import { validateRiftRecoveryState, type RiftRecoveryState } from '@/systems/rift-recovery-state';
import { afterStateCommit, commitEffects } from '@/core/commit-effects';
import type { RiftCheckpoint } from '@/types/rift-checkpoint';
import { hasLineOfSight } from '@/utils/grid-raycast';
import { collectToolRevealSnapshot, findSurfaceStitch, findSingleWallLanding, findSoundLureLanding } from '@/systems/tool-targeting';
import { instruments } from '@/systems/arsenal/reading';
import { FieldArsenal } from '@/systems/arsenal/field';
import { getSurvivalAttributes, sumPollutionResistance } from '@/systems/survival-attributes';
import { readAttackSpeedModifiers } from '@/systems/motion/attack-speed';
import { inventoryStore } from '@/systems/inventory-store';
import { FieldLootInventory, notifyFieldAcquisition } from '@/systems/field-loot-inventory';
import { openInventory, projectInventoryItem } from '@/ui/inventory-presenter';
import { inventoryPanel } from '@/ui/dom/inventory-panel';
import { getContaminantQuality } from '@/systems/contaminant-quality';
import { GroundDepthSorter, GROUND_LIGHT_DEPTH, WORLD_READOUT_DEPTH, type GroundDepthTarget } from '@/systems/ground-depth';
import { productionModelFor } from '@/entities/form-renderers/d/production-models';
import type { CoverageId } from '@/generated/contamination-lexicon-data';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import type { RiftPresentationFrame, RiftPresentationView, RiftWorldProjector, RiftPresentationEvent } from '@/dev/spatial-study/stage/bridge';
import type { MeleeTarget } from '@/systems/weapon-swing';
import { groveAspect, groveFieldOfView, keeperEyeHeight, meleeImpact } from '@/systems/crystal/contact-effects';
import { strokeImpact } from '@/systems/motion/crystal-contact';
/**
 * Rift Scene - core gameplay.
 *
 * At this point it owns the generated layout, the player, the limited field of view,
 * the enemies and combat. Chaos/loot/extraction plug in on top; the layout
 * comes from the prepared, frozen generation identity for this sortie.
 *
 * The scene is the orchestration layer: it owns the system instances and does the wiring
 * between them, which is what keeps the systems from calling each other directly
 * (architecture DEC-ARCH-002). Combat and the AI are the clearest case - neither imports
 * the other, and every effect one has on the other passes through the translations below.
 */

import Phaser from 'phaser';
import { GAME_CONSTANTS } from '@/config/constants';
import { generateRiftLayout } from '@/generation/rift-layout';
import { eventBus } from '@/core/event-bus';
import { isActorWalking } from '@/entities/actor-motion';
import { Enemy } from '@/entities/enemy-factory';
import { getFormRenderer, type FormVisual, type FormVisualSignal } from '@/entities/form-renderers/registry';
import { Player } from '@/entities/player';
import type { PlayerMovementInputReader } from '@/entities/player-movement-input';
import type { FormAttackPose } from '@/entities/form-renderers/form-renderer';
import type { GeneratedRiftLayout } from '@/generation/types';
import type { WorldProductionMap } from '@/generation/world-study/production-map';
import type { WorldProductionRecipeV3 } from '@/generation/world-study/production-recipe';
import { LIGHT_EATER_CLEAR_RADIUS, lightEaterReceivedLight } from '@/systems/vision-light-eater';

/** Development encounters still use the complete production scene lifecycle. */
export interface RiftDevFixture {
  /** A workshop whitebox can intentionally have no floor patrols. */
  readonly workshop?: true;
  readonly workshopStart?: import('@/dev/map-workshop/trial').TrialStart;
  /** Isolated optical study: projected P/A, not save, economy or combat values. */
  readVisionPreview?: () => Readonly<{ pollution: number; assimilation: number; presentation: 'legacy' | 'perceptual' | 'light-eater' }>;
  /** Explicit optical art sample: retain motion/AI poses, suppress player damage only. */
  visionArtStudy?: true;
  /** Explicit isolated physiology QA; historical fixtures retain their rules. */
  assimilationMode?: AssimilationMode;
  /** Explicit isolated model review; normal entry never loads candidate assets. */
  playerModel?: 'last-light-a';
  playerModelAssets?: LastLightPlayerAssets;
  recovery?: { identity: RiftCheckpoint['identity']; externalTargetIds: readonly string[]; checkpoint?: RiftCheckpoint<RiftRecoveryState> };
  createLayout(): GeneratedRiftLayout;
  /** DEV-only QA intent, fed through the original Player motion path. */
  readMovementInput?: PlayerMovementInputReader;
  /** The same admitted world used by the DEV preview, including its 32px Host support. */
  productionWorld?: WorldProductionMap;
  /** Same frozen v3 recipe in the isolated gym; never an alternate visual layout. */
  productionRecipe?: WorldProductionRecipeV3;
  /** Native Host footprints use 32px cells even when the physical fixture is finer. */
  hostTileMap?: import('@/types/map-types').TileMapData;
  /** Explicitly graded fixtures; omission retains historical sortie rules. */
  pollutionGrade?: 'low' | 'medium' | 'severe';
  onCreateError?(reason: unknown): void;
  /** Optical terrain only; physics and navigation always retain the source TileGrid. */
  createSightGrid?(layout: GeneratedRiftLayout, physicalGrid: TileGrid): OccluderGrid;
  /** Optional DEV physical melee obstruction; default preserves the existing sight grid. */
  createCombatGrid?(layout: GeneratedRiftLayout, physicalGrid: TileGrid, sightGrid: OccluderGrid): OccluderGrid;
  onReturn(): void;
  returnLabel?: '返回净化点' | '返回配置' | '返回工坊';
  onPause?(): void;
  configureCamera?(camera: Phaser.Cameras.Scene2D.Camera): void;
  /** Display-only adjustment for the large legacy through-fog extraction marker. */
  extractionGlowRadius?: number;
  /** Opt-in preparation before the first simulation frame; old fixtures enter immediately. */
  entryDurationMs?: number;
  /** A completed native run keeps its result clock alive, but stops its world. */
  freezeAfterEnd?: boolean;
  /** Replaces this world's ambient bed, preserving the existing adaptive audio mixer. */
  atmosphereKey?: string;
  footstepMaterial?: 'soil' | 'wood' | 'metal' | 'tile' | 'plaster';
  createSearchObjectVisual?: LootSearchCreateConfig['createVisual'];
  /** Explicit alternative-renderer ownership; never substitute a legacy fragment's ground. */
  worldSurface?: 'runtime';
  /** DEV presentation only: unknown floor and absent support remain equally black. */
  suppressVoidNoise?: boolean;
  /** DEV material renderer receives the lamp directly. Avoid a second additive
   * colour wash; finite FOV, LOS, chaos and target visibility are unchanged. */
  materialLighting?: boolean;
  createRuntime?(context: RiftDevRuntimeContext): RiftDevRuntime;
}
export interface RiftEntryView {
  readonly active: boolean;
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly progress: number;
}
export interface RiftDevActorVisuals {
  readonly id: string;
  readonly objects: readonly Phaser.GameObjects.GameObject[];
  readonly getPosition: () => Readonly<{ x: number; y: number }>;
  readonly getGroundY: () => number;
  readonly getLampPosition?: () => Readonly<{ x: number; y: number; z: number }>;
}
export interface RiftDevRuntimeContext {
  readonly scene: RiftScene;
  readonly layout: GeneratedRiftLayout;
  readonly player: RiftDevActorVisuals;
  readonly enemies: readonly RiftDevActorVisuals[];
  readonly applyHazardHit: (source: string, damage: number) => boolean;
  readonly isRunEnded: () => boolean;
  /** Uses the same target budget, damage snapshot and durability transaction as bodies. */
  readonly registerMeleeTargets: (provider: { collectMeleeTargets(out: MeleeTarget[]): void }) => () => void;
  readonly readEntryView: () => RiftEntryView;
  readonly visibilityAt: (position: Readonly<{ x: number; y: number }>) => number;
  /** Partial range/facing only; DEV receiver surfaces must resolve geometry/VOID themselves. */
  readonly unoccludedVisibilityAt: (position: Readonly<{ x: number; y: number }>) => number;
  /** Changes when committed position/facing/range/occluders change. */
  readonly getVisibilityRevision: () => number;
  /** Live native pollution, only for local material reflection. It grants no
   * visibility and never changes the host's contact shape or lifetime. */
  readonly readPollutionSources?: () => readonly {
    readonly id: string; readonly kind: 'paint' | 'volume';
    readonly x: number; readonly y: number; readonly active: boolean;
  }[];
  readonly getFootprint: () => Readonly<{ x: number; y: number; width: number; height: number }>;
  readonly getGroundVisualDepth: (groundY: number) => number;
  readonly revealProjectedTerrain: (image: Phaser.GameObjects.Image, visibility: number) => void;
  /** Additional inputs for the first-person renderer. */
  readonly crystal?: {
    controls: CrystalControls;
    layer?(id: string): number;
    floorAt?(x: number, y: number, layer?: number): number;
    surface?: import('@/generation/world-study/rift-surface').RiftSurface;
    titan?: TitanHunt;
    hosts: ContaminationHostSystem;
    /** Only a shader hint. The tool system restores actual effects later. */
    resumingEffect?: 'image_lure' | 'other';
    /** The last hit can leave an empty weapon slot before recovery ends. */
    resumingWeapon?: string;
    range(): number;
    pressure(): number;
    isRewriter(id: string): boolean;
  };
  readonly readPresentationFrame: () => RiftPresentationView;
  /** Adapts the existing directional HUD to the renderer's camera; no input/rule changes. */
  readonly setWorldProjector: (projector: RiftWorldProjector | null) => void;
}
export interface RiftDevRuntime {
  /** Current native lamps; does not replace visibility or Host danger geometry. */
  readonly worldMaterialLighting?: WorldMaterialLighting;
  /** Low scenery that can cover a drop without blocking the player's grid cell. */
  dropObscured?(eye: Readonly<Vector2>, position: Readonly<Vector2>): boolean;
  prepareWorldMaterialLighting?(): void;
  beforeCombat?(elapsedMs: number, ended: boolean): void;
  update(elapsedMs: number, ended: boolean): void;
  afterUpdate(elapsedMs: number): void;
  prepareCheckpoint?(elapsedMs: number): void;
  exportRuntimeState?(): unknown;
  validateRuntimeState?(state: unknown): boolean;
  restoreRuntimeState?(state: unknown): void;
  /** True only for an actual local contact whose material sound replaces this cue. */
  handleCombatCue?(cue: CombatCueId, position: Readonly<Vector2>): boolean;
  destroy(): void;
}
import { mix32 } from '@/generation/seed-fork';
import { AISystem, ENEMY_DEPTH } from '@/systems/ai';
import { ChaosSystem, type AssimilationMode, type ChaosModulators } from '@/systems/chaos-system';
import { saveManager } from '@/managers/save-manager';
import { ASSIMILATION_MAX, assimilationHostilityMultiplier, getAssimilationModulators, resolvePrimaryAssimilation } from '@/systems/assimilation-system';
import { gameState, type SortieModifiers } from '@/managers/game-state';
import { audioManager } from '@/managers/audio-manager';
import { CombatSystem, COMBAT_FX_DEPTH, type CombatCueId, type NoiseLevel } from '@/systems/combat-system';
import { ContaminationHostSystem } from '@/systems/contamination-host-system';
import { contaminantSystem } from '@/systems/contaminant-system';
import { ExtractionSystem } from '@/systems/extraction-system';
import { growthSystem } from '@/systems/growth-system';
import { LootSearchSystem, type LootSearchCreateConfig } from '@/systems/loot-search-system';
import { RunController } from '@/systems/run-controller';
import { TileGrid } from '@/systems/tile-grid';
import { TilemapRenderer } from '@/systems/tilemap-renderer';
import { ToolSystem } from '@/systems/tool-system';
import { TrailSystem } from '@/systems/trail-system';
import { RiftSurfacePainter } from '@/systems/procedural-surface';
import { createRiftVisionConfig, VisibilitySystem } from '@/systems/visibility-system';
import { DetectionPulse } from '@/ui/dom/detection-pulse';
import { EncounterNarration, RiftAtmosphereSchedule, type EncounterSubject } from '@/ui/dom/encounter-narration';
import { pickAtmosphere, type AtmospherePool } from '@/narrative/atmosphere';
import { RiftHud, type ActiveEffectInfo, type RiftEquipmentSlot } from '@/ui/dom/rift-hud';
import { Minimap } from '@/ui/minimap';
import { getDefenseName, getToolName } from '@/ui/contaminant-names';
import { describeSideEffectBody, formatChaosMultDelta } from '@/ui/side-effect-labels';
import { riftResultPanel } from '@/ui/dom/rift-result-panel';
import type { RiftLoading } from '@/ui/dom/rift-loading';
import { pauseMenu } from '@/ui/dom/pause-menu';
import { getDomUiRoot, injectPanelStyles, showToastInline, clearToastInline } from '@/ui/dom/panel-styles';
import { bodyPercent, relationName, sourceName } from '@/ui/assimilation-readout';
import type { PendingSideEffect } from '@/systems/defense-engine';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { RIFT_FRAGMENT_DATA } from '@/generated/rift-fragment-data';
import { AIState, TileType, type Contaminant, type ContaminantRarity, type ContaminantType, type Vector2 } from '@/types/game-types';
import type { AICueId } from '@/types/ai-types';
import type { LandmarkDef, OccluderGrid } from '@/types/map-types';
import { GameEvent } from '@/types/events';
import { clamp } from '@/utils/math';
import { departureExposure, patrolRecognitionScale, reduceSight, type PatrolSight } from '@/systems/rift-sight';

// Cosmetic budgets are scoped by a genuine run identity, never a gameplay seed
// draw. Retain a few recent runs for in-process scene restoration only.
const atmosphereSchedules = new Map<string, RiftAtmosphereSchedule>();
const NARRATED_WORLDS = new Set(['ash-strata', 'crystal-fibre', 'cinder-ridge', 'ruptured-film', 'ivory-basin', 'carmine-lacquer', 'cobalt-gold']);

/** Render depths. The gaps leave room for decals, entities and the HUD. */
const DEPTH = {
  surface: 0,
  /** 丙 visual ≤ surface+1; must stay under the player (30). */
  bing: 1,
  /** 乙 seam core. */
  yi: 20,
  /** Owned by the AI system, which creates the enemy sprites. 甲 ≈ 25. */
  enemy: ENEMY_DEPTH,
  player: 30,
  /** 丁 cloud. Must stay below visionMask (~50). */
  ding: GAME_CONSTANTS.CONTAMINATION.VOLUME_DEPTH,
  /** Owned by the combat system: telegraphs and flashes, under the darkness mask. */
  combatFx: COMBAT_FX_DEPTH,
  visionMask: 50,
} as const;

const RIFT_SURFACE_KEY = 'rift-surface';
// The three ground markers center their highlights just above the floor.
const GROUND_MARKER_HEIGHT = 1.5;
const HALF_VIEW_HEIGHT = Math.tan(groveFieldOfView * Math.PI / 360);

/** Only floor-level masonry stops a walker. Keep the collision tiles intact
 * and leave every cell's discovery to the existing visibility scan. */
function minimapTiles(tiles: readonly number[][], surface?: RiftSurface): readonly number[][] {
  if (!surface?.structures.some(part => part.habitat)) return tiles;
  const chart = tiles.slice();
  for (const part of surface.structures) {
    if (!part.habitat || part.bottom !== 0) continue;
    surfaceBlockCells(surface, part, index => {
      const y = Math.floor(index / surface.cols), x = index % surface.cols;
      const row = chart[y]!;
      if (row[x] !== TileType.FLOOR) return;
      if (row === tiles[y]) chart[y] = row.slice();
      chart[y]![x] = TileType.WALL;
    });
  }
  return chart;
}

export class RiftScene extends Phaser.Scene {
  private frameCommit: RiftFrameCommit | null = null;
  private recovery: RiftDevFixture['recovery'] | null = null;
  private recoveryConditions: RiftRecoveryConditions = { modifiers: { chaosRateModifier: 1, kindlingValueModifier: 1, startingChaos: 0 }, cycle: 0 };
  private readonly tilemapRenderer = new TilemapRenderer();
  private readonly player = new Player();
  private lastLightPlayerPresentation: LastLightPlayerPresentation | null = null;
  private assimilationPresentation: AssimilationPresentation | null = null;
  private visionPreviewLamp: WorldMaterialLighting['lights'][number] | null = null;
  private visionPreviewLampRadius = 0;
  private visionPreviewLampIntensity = 0;
  private productionLightEater = false;
  private defenseVisionScale = 1;
  private readonly physiologyVisionRadii = { warm: LIGHT_EATER_CLEAR_RADIUS, perception: LIGHT_EATER_CLEAR_RADIUS };
  private readonly visibility = new VisibilitySystem();
  private readonly trail = new TrailSystem();
  private readonly ai = new AISystem();
  private readonly combat = new CombatSystem();
  private arsenal?: FieldArsenal;
  private floorScale = 1;
  private slowed = new Set<string>();
  private readonly hosts = new ContaminationHostSystem();
  private readonly search = new LootSearchSystem();
  private readonly toolSystem = new ToolSystem();
  private readonly extraction = new ExtractionSystem();
  private toolInputAllowed = true;
  private dashHazardElapsedMs = 0;
  private unsubscribeInventory: (() => void) | null = null;
  private readonly fieldInventory = new FieldLootInventory();
  private groundNoticeId?: string;
  private devFixture: RiftDevFixture | null = null;
  private devRuntime: RiftDevRuntime | null = null;
  private hasWorldMaterialActors = false;
  /** Production rendering owns only its surfaces; native Hosts remain scene-owned. */
  private crystal: CrystalControls | null = null;
  private titan?: TitanHunt;
  private nativeWorldPresentation: ReturnType<typeof createR100WorldPresentation> | null = null;
  private worldSurface: WorldPlaySurface | null = null;
  private hostFloorGrid: TileGrid | null = null;
  private readonly devEnemyVisuals: RiftDevActorVisuals[] = [];
  private devElapsedMs = 0;
  private devPresentation: RiftPresentationFrame | null = null;
  private devWorldProjector: RiftWorldProjector | null = null;
  private devEventSequence = 0;
  private readonly devTargetDisposers = new Set<() => void>();
  private readonly entryView = { active: false, elapsedMs: 0, durationMs: 0, progress: 1 };
  private readonly entryHeldKeys = new Set<number>();
  private entryOwnsPhysicsPause = false;
  private nativeEntryFence: RiftEntryFrameFence | null = null;
  private nativeEntryPauseRequested = false;
  private focusPauseRequested = false;
  private entryFrameFrozen = false;
  private inventoryClosedAt = -1000;
  private readonly runController = new RunController();
  private readonly hud = new RiftHud();
  private readonly encounter = new EncounterNarration();
  private thresholdUntilMs = 0;
  private narrationMs = 0;
  private lastNarrationHitMs = -Infinity;
  private pendingNarrationThreshold: 0 | 1 | 2 | 3 = 0;
  private thresholdOverlay: HTMLDivElement | null = null;
  private thresholdLevel: 0 | 1 | 2 | 3 = 0;
  private narrationWorld = 'generic';
  private atmosphereSchedule = new RiftAtmosphereSchedule();
  private readonly detectionPulse = new DetectionPulse();
  private readonly minimap = new Minimap();
  private readonly riftSurface = new RiftSurfacePainter();
  private chaos!: ChaosSystem;
  private chaosVisionScale = 1;
  private fieldSightScale = 1;
  private patrolSight?: PatrolSight;

  private landmarkGraphics: Phaser.GameObjects.Graphics | null = null;

  private attackKey: Phaser.Input.Keyboard.Key | null = null;
  private attackPresses = 0;
  private extractKey: Phaser.Input.Keyboard.Key | null = null;
  private restartKey: Phaser.Input.Keyboard.Key | null = null;
  /** One entry per active sortie slot (2 base, 3 with growth_sortie_slot), see `bindToolKeys`. */
  private toolKeys: Phaser.Input.Keyboard.Key[] = [];

  private debugPanel: HTMLDivElement | null = null;
  /** V7 (ui-art-overhaul.md A1): dev overlay must not outshine the real HUD by
   *  default. F1 opens it; DEV builds only (see `createDebugOverlay`). */
  private debugVisible = false;
  /** Seeded past the refresh interval so the panel has content on the first frame. */
  private debugAccumulatorMs = Number.POSITIVE_INFINITY;
  private layoutDebug = { seed: 0, fragmentTypeId: '', recipeId: '' };
  private paintGeometryVersion: 1 | 2 = 1;
  private lastStepAt = -1000;
  private hitThisFrame = false;
  private probeSearchHeld = false;
  private wasSpotted = false;
  private atmosphereHeldOff = false;
  private atmosphereRestoreAt = 0;

  // --- Sortie result tracking (feeds the DOM result panel on exit, C2) ---
  private sortieKillCount = 0;
  private sortieAcquired: { type: ContaminantType; rarity: ContaminantRarity; publicName?: string }[] = [];
  private sortiePassiveTriggers = new Map<ContaminantType, number>();
  /** Defense residue lines shown in the rift HUD; remainingMs ticked here, then
   *  merged with tool-system remaining each frame so tool rows are not double-counted. */
  private defenseHudEffects: ActiveEffectInfo[] = [];
  private endOwnsPhysicsPause = false;
  private endFrozen = false;
  /** Reused each post-update so the minimap visibility scan does not allocate. */
  private readonly minimapVisibilityQuery: Vector2 = { x: 0, y: 0 };
  /** Reused for scheme D visibility samples (乙 seam is offset 1px into the floor). */
  private readonly formVisQuery: Vector2 = { x: 0, y: 0 };
  private groundDepthSorter: GroundDepthSorter | null = null;
  private readonly formVisuals = new Map<string, FormVisual>();
  private formFloorGrid: TileGrid | null = null;
  private nativeBody: NativeBodyCollision | null = null;
  private shutdownComplete = false;
  private stagedEntry: RiftStagedEntry | null = null;
  private constructionClockPaused: boolean | null = null;
  private readonly nativeBodyOrigin: Vector2 = { x: 0, y: 0 };
  private readonly nativeBodyMotion: NativeBodyMotion = { x: 0, y: 0, velocityX: 0, velocityY: 0, collided: false };

  constructor() {
    super({ key: 'RiftScene' });
  }

  private departureLoading?: RiftLoading;

  create(data?: { loading?: RiftLoading; modifiers?: SortieModifiers; cycle?: number; loadout?: (Contaminant | null)[]; devFixture?: RiftDevFixture; recovery?: RiftDevFixture['recovery'] }): void {
    this.departureLoading = data?.loading;
    this.createRun(data);
  }

  private failEntry(reason: unknown, data?: { devFixture?: RiftDevFixture }): void {
    console.error('Rift entry failed; saved record retained', reason);
    this.onShutdown();
    const fixture = import.meta.env.DEV ? data?.devFixture : undefined;
    if (fixture) {
      if (fixture.onCreateError) fixture.onCreateError(reason);
      else { this.scene.stop(); fixture.onReturn(); }
    } else this.scene.start('MainMenuScene', { recoveryError: '出行暂时无法恢复，原记录已保留。' });
  }

  private createRun(data?: { modifiers?: SortieModifiers; cycle?: number; loadout?: (Contaminant | null)[]; devFixture?: RiftDevFixture; recovery?: RiftDevFixture['recovery'] }): void {
    this.stagedEntry?.destroy();
    this.stagedEntry = new RiftStagedEntry(this.createRunSteps(data), () => {
      this.departureLoading?.progress(98);
      this.nativeEntryFence?.finishConstruction();
      if (this.constructionClockPaused !== null) { this.time.paused = this.constructionClockPaused; this.constructionClockPaused = null; }
      if (this.focusPauseRequested || document.hidden || !document.hasFocus()) this.onFocusLost();
    }, reason => this.failEntry(reason, data));
    this.stagedEntry.start();
  }

  private *createRunSteps(data?: { modifiers?: SortieModifiers; cycle?: number; loadout?: (Contaminant | null)[]; devFixture?: RiftDevFixture; recovery?: RiftDevFixture['recovery'] }): Generator<void, void> {
    this.shutdownComplete = false;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    // SceneManager.remove/Game.destroy emit DESTROY directly, without SHUTDOWN.
    this.events.once(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.devFixture = import.meta.env.DEV ? data?.devFixture ?? null : null;
    this.frameCommit = null;
    this.nativeWorldPresentation = null;
    this.productionLightEater = false;
    this.defenseVisionScale = 1;
    this.nativeEntryFence?.destroy(); this.nativeEntryFence = null;
    this.nativeEntryPauseRequested = false;
    this.focusPauseRequested = false;
    window.addEventListener('blur', this.onFocusLost);
    document.addEventListener('visibilitychange', this.onFocusVisibility);
    this.recovery = this.devFixture?.recovery ?? data?.recovery ?? null;
    this.devElapsedMs = 0;
    this.devPresentation = this.devFixture ? createPresentationFrame() : null;
    this.devWorldProjector = null;
    this.devEventSequence = 0;
    this.probeSearchHeld = false;
    this.inventoryClosedAt = -1000;
    this.thresholdUntilMs = 0;
    this.narrationMs = 0; this.lastNarrationHitMs = -Infinity;
    this.pendingNarrationThreshold = 0; this.thresholdLevel = 0;
    this.thresholdOverlay?.remove(); this.thresholdOverlay = null;
    this.toolInputAllowed = true;
    const entryDurationMs = this.devFixture?.entryDurationMs ?? 0;
    if (!Number.isFinite(entryDurationMs) || entryDurationMs < 0 || entryDurationMs > 1500) {
      throw new Error('Rift entry duration must be finite and between 0 and 1500ms');
    }
    Object.assign(this.entryView, { active: entryDurationMs > 0, elapsedMs: 0, durationMs: entryDurationMs,
      progress: entryDurationMs > 0 ? 0 : 1 });
    this.entryHeldKeys.clear();
    this.entryFrameFrozen = false;
    this.entryOwnsPhysicsPause = false;
    this.endOwnsPhysicsPause = false;
    this.endFrozen = false;
    const restoring = this.recovery?.checkpoint;
    if (restoring && (!validateRiftRecoveryState(restoring.state, inventoryStore.getState(), restoring.elapsedMs) || restoring.state.phase !== 'active')) throw new Error('Cannot resume an incomplete or ended Rift');
    const restoredChaos = restoring?.state.phase === 'active' ? restoring.state.chaos : undefined;
    const sortieModifiers = restoring?.state.conditions.modifiers ?? data?.modifiers;
    this.recoveryConditions = { modifiers: { ...(sortieModifiers ?? gameState.getSortieModifiers()) }, cycle: data?.cycle ?? gameState.getCycle(), maxHealth: GAME_CONSTANTS.PLAYER.MAX_HEALTH + growthSystem.getModifiers().vitalityBonus, kindlingAffinity: growthSystem.getModifiers().kindlingAffinity };
    const sortieLoadout = data?.loadout ?? contaminantSystem.getSortieLoadout();
    // Formal entry must have completed its cancellable preparation. Scene.start
    // runs on a later frame: recheck here as well as in the transaction so an
    // evicted/invalid identity cannot fall back to synchronous generation.
    const directDevEntry = import.meta.env.DEV && !this.devFixture && !this.recovery;
    if (!this.devFixture && !this.recovery && !directDevEntry) throw new Error('Rift entry requires a prepared departure');
    const admitted = !this.devFixture && this.recovery
      ? withPreparedProceduralRecovery(this.recovery.identity, () => ({
        layout: restoreProceduralLayout(this.recovery!.identity),
        world: restoreProceduralWorld(this.recovery!.identity),
      })) : null;
    // Historical DEV deep links/actor review own no formal departure. Keep that
    // explicit debug path; a formal recovery never uses it on a cache miss.
    const generated = this.devFixture ? this.devFixture.createLayout() : directDevEntry
      ? generateRiftLayout(readRiftSeed(), readRiftRecipeId() ? { recipeId: readRiftRecipeId()! } : undefined) : admitted!.layout;
    if (directDevEntry) {
      installProceduralRiftRecovery();
      this.recovery = { identity: proceduralRiftIdentity(generated), externalTargetIds: [] };
    }
    const seed = generated.seed;
    const productionWorld = this.devFixture?.productionWorld ?? admitted?.world ?? null;
    if (this.devFixture?.productionWorld && generated !== productionWorld?.layout) {
      throw new Error('A production-world fixture must use that exact admitted layout');
    }
    if (productionWorld && this.devFixture?.worldSurface === 'runtime') {
      throw new Error('A production-world fixture already owns its native world surface');
    }
    const nativeRecipe = this.recovery?.identity.generation?.version === 3
      ? this.recovery.identity.generation : this.devFixture?.productionRecipe;
    if (productionWorld?.native) {
      if (!nativeRecipe || nativeRecipe.package.dependencyHash !== productionWorld.native.packageHash)
        throw new Error('Native production terrain requires its matching frozen v3 departure');
      if (nativeRecipe.crystalView) {
        const space = productionWorld.native.crystalSpace;
        if (!space) throw new Error('Missing crystal terrain');
        this.crystal = new CrystalControls(this.game.canvas, () => this.scene.isActive() && !this.scene.isPaused()
          && !this.stagedEntry?.isActive() && !this.nativeEntryFence?.isActive() && !this.entryView.active
          && !this.frameCommit?.isBlocked() && !this.runController.isRunEnded() && !inventoryPanel.isOpen() && !pauseMenu.isOpen(),
          space, () => this.player.getPosition());
      }
      this.nativeWorldPresentation = this.crystal ? crystalPresentation(generated) : createR100WorldPresentation(productionWorld.native, generated, getPreparedR100Presentation(nativeRecipe));
      this.devPresentation = createPresentationFrame();
      this.nativeBody = nativeBodyCollision(productionWorld.native, generated);
      if (!this.entryView.active) this.nativeEntryFence = this.createNativeEntryFence();
    }
    const stagedNative = !!this.nativeEntryFence;
    if (stagedNative) {
      this.constructionClockPaused = this.time.paused; this.time.paused = true;
      this.cameras.main.setVisible(false);
      this.bindEntryInputLatch();
      this.input.keyboard?.on('keydown-ESC', this.openPauseMenu, this);
      yield;
    }
    const nativePresentation = this.nativeWorldPresentation;
    const createRuntime = nativePresentation?.createRuntime ?? this.devFixture?.createRuntime;
    const worldId = productionWorld?.sample.profile.id ?? this.recovery?.identity.generation?.profile.id;
    this.narrationWorld = worldId && NARRATED_WORLDS.has(worldId) ? worldId : 'generic';
    const narrationRunId = inventoryStore.getRun()?.id ?? `legacy:${generated.seed}:${this.recoveryConditions.cycle}`;
    this.atmosphereSchedule = atmosphereSchedules.get(narrationRunId) ?? new RiftAtmosphereSchedule(!!restoring);
    if (atmosphereSchedules.size >= 16 && !atmosphereSchedules.has(narrationRunId)) atmosphereSchedules.delete(atmosphereSchedules.keys().next().value!);
    atmosphereSchedules.set(narrationRunId, this.atmosphereSchedule);
    const suppressVoidNoise = !!productionWorld || !!this.devFixture?.suppressVoidNoise;
    const tileMap = generated.tileMap;
    const surface = nativePresentation?.world.surface;
    const grid = new TileGrid(tileMap, surface);
    if (surface) grid.sightLayer = () => this.ai.getPlayerLayer();
    const sightGrid = this.crystal ? grid : nativePresentation?.world.sight ?? this.devFixture?.createSightGrid?.(generated, grid) ?? grid;
    const combatGrid = surface ? grid : nativePresentation?.world.combat ?? this.devFixture?.createCombatGrid?.(generated, grid, sightGrid) ?? sightGrid;
    this.formFloorGrid = grid;
    const hostTileMap = productionWorld?.hostTileMap ?? this.devFixture?.hostTileMap;
    this.hostFloorGrid = hostTileMap ? new TileGrid(hostTileMap) : grid;
    const layout = generated;
    if (this.devPresentation) {
      Object.assign(this.devPresentation.exit.position, layout.extractionPoint.position);
      this.placeOnSurface(this.devPresentation.exit.position);
      this.devPresentation.exit.radius = layout.extractionPoint.triggerRadius;
    }
    this.layoutDebug = {
      seed: generated.seed,
      fragmentTypeId: generated.fragmentTypeId,
      recipeId: generated.recipeId,
    };
    this.paintGeometryVersion = generated.paintGeometryVersion ?? 1;

    // The tilemap layer stays for physics/collision but is made invisible: the visible
    // surface is a continuous procedural texture (DEC-018), not the flat placeholder tiles.
    const layer = this.tilemapRenderer.create(this, tileMap, {
      tilesetKey: 'placeholder-rift-tileset',
      collidingIndices: [TileType.WALL, TileType.VOID],
      depth: DEPTH.surface,
    });
    layer.setVisible(false);

    if (this.devFixture?.worldSurface === 'runtime') {
      if (!this.devFixture.createRuntime) throw new Error('A runtime-owned world surface requires a complete presentation factory');
      if (!this.devFixture.footstepMaterial) throw new Error('A runtime-owned world must declare its footstep material');
    } else if (!productionWorld) this.riftSurface.mount(this, generated.ruins, RIFT_SURFACE_KEY, DEPTH.surface);

    this.physics.world.setBounds(0, 0, grid.widthPx, grid.heightPx);

    // Zoom must be set before the visibility system sizes its mask to the view.
    const camera = this.cameras.main;
    camera.setBounds(0, 0, grid.widthPx, grid.heightPx);
    camera.setZoom(GAME_CONSTANTS.CAMERA.ZOOM);
    this.devFixture?.configureCamera?.(camera);
    camera.setBackgroundColor(suppressVoidNoise ? 0x000000 : GAME_CONSTANTS.VISIBILITY.VOID_COLOR);

    const beforePlayer = createRuntime ? new Set(this.children.list) : null;
    const explicitPlayerA = this.devFixture?.playerModel === 'last-light-a';
    const formalPlayerA = !!productionWorld?.native && !!nativeRecipe
      && RIFT_PLAYER_PRESENTATIONS[nativeRecipe.package.id] === 'last-light-a';
    const playerAssets = this.crystal ? undefined : explicitPlayerA ? this.devFixture?.playerModelAssets
      : formalPlayerA ? getPreparedLastLightPlayerAssets() : undefined;
    if (!this.crystal && (explicitPlayerA || formalPlayerA) && !playerAssets) throw new Error('Player A assets must be prepared before entry');
    const workshopStart = import.meta.env.DEV && this.devFixture?.workshop ? this.devFixture.workshopStart : undefined;
    const playerSpawn = workshopStart ?? layout.spawnPoint;
    if (this.crystal && workshopStart?.look) this.crystal.pitch = clampCrystalPitch(workshopStart.look.pitch);
    this.player.create(this, { spawn: playerSpawn, depth: DEPTH.player,
      facing: workshopStart?.facing ?? 'right',
      initialYaw: workshopStart?.look?.yaw,
      readMovementInput: this.devFixture?.readMovementInput, externalPresentation: !!playerAssets || !!this.crystal, relativeLook: this.crystal?.move });
    if (playerAssets) {
      const scene = this, emptyLights: WorldMaterialLighting['lights'] = [];
      const lighting: WorldMaterialLighting = {
        get lights() { return scene.devRuntime?.worldMaterialLighting?.lights ?? emptyLights; },
        shadeAt(x, y, z, light) { return scene.devRuntime?.worldMaterialLighting?.shadeAt?.(x, y, z, light) ?? 1; },
      };
      this.lastLightPlayerPresentation = new LastLightPlayerPresentation(this, this.player, playerAssets, lighting);
      this.player.setExternalVisuals(this.lastLightPlayerPresentation);
    }
    const playerVisuals = beforePlayer ? this.children.list.filter(child => !beforePlayer.has(child)) : [];
    if (this.nativeBody) {
      if (!this.nativeBody.supports(playerSpawn, GAME_CONSTANTS.PLAYER.BODY_SIZE / 2, GAME_CONSTANTS.PLAYER.BODY_SIZE / 2))
        throw new Error('Native spawn cannot support the complete player body');
      this.physics.world.on('worldstep', this.onNativeBodyStep, this);
    } else this.physics.add.collider(this.player.getSprite(), layer);
    camera.startFollow(this.player.getSprite(), true);

    // The committed departure owns this factor for the whole trip. Restore
    // older expeditions at their original range, even on a newer game build.
    this.fieldSightScale = (nativeRecipe?.gradeDefinition.fieldSightPercent ?? 100) / 100;
    const patrol = nativeRecipe?.contentDefinition.hunt?.patrol;
    this.patrolSight = patrol ? { sight: patrol.sight, fieldSightScale: this.fieldSightScale } : undefined;
    const visionConfig = createRiftVisionConfig(DEPTH.visionMask);
    this.visibility.create(this, {
      ...visionConfig,
      ...(suppressVoidNoise ? {voidNoiseEnabled:false,voidColor:0x000000} : {}),
      ...((nativePresentation || this.devFixture?.materialLighting) ? {playerLampEnabled:false,flashlightEnabled:false} : {}),
    }, sightGrid);
    this.visibility.clipLightsToIsland(tileMap);
    this.visibility.setExtractionPosition(layout.extractionPoint.position);

    this.trail.create(this, tileMap.cols, tileMap.tileSize, this.visibilityAt);
    // Conditional worlds bake material landmarks into the same lit/occluded ground.
    // Historical runs retain their exact original decal presentation.
    if (!productionWorld?.sample.scenery) this.createLandmarkDecals(layout.landmarks, tileMap.tileSize);

    // Sight and walkability are independent. Stage chasms are open air for perception;
    // every movement, body clearance and path still uses the physical grid.
    const hearingCount = layout.contaminationDraw.forms.filter(form => form.lexemes.sense === 'sense_hear').length;
    if (hearingCount !== 1 && !(this.devFixture?.workshop && hearingCount === 0)) throw new Error(`Rift hearing budget invalid: ${hearingCount}`);
    const floorHearingCount = layout.enemySpawns.filter(spawn => spawn.form?.lexemes.sense === 'sense_hear').length;
    this.departureLoading?.progress(90);
    if (stagedNative) yield;
    this.ai.create(this, layout.enemySpawns, sightGrid, grid, { bodyOnly: !!this.crystal, requireExactlyOneRewriter: floorHearingCount === 1,
      recovery: this.recovery ? { runSeed: seed, signature: this.recovery.identity.signature } : undefined });
    if (workshopStart?.layer === 1) {
      if (!surface || !validSurfaceLayer(surface, playerSpawn, 1)) throw Error('试玩起点缺少桥面。');
      this.ai.setPlayerLayer(1);
    }
    const titanRules = nativeRecipe?.contentDefinition.hunt?.titan;
    this.titan = this.crystal && titanRules ? new TitanHunt(titanRules, sightGrid, cue => {
      audioManager.playSFX('sfx-titan-' + titanRules.kind + '-' + cue, {
        priority: 'game', volume: cue === 'call' ? 0.84 : 0.86,
      });
    }) : undefined;
    this.ai.setVisibilityProvider(this.visibilityOnLayer);
    this.ai.addWallCollider(layer);
    this.ai.addStaticPlayerCollider(this.player.getSprite());

    if (stagedNative) yield;
    // Combat gets a read-only view of the AI (`getEnemies` / `getEnemyById`) plus one
    // callback. Noise is the only cross-system output that does not go through the bus: a
    // whiffed swing is audible yet emits nothing, so there is no event to carry it.
    this.floorScale=1;this.slowed.clear();
    this.arsenal =
      inventoryStore.getRun()?.arsenalVersion === 8
        ? new FieldArsenal(inventoryStore, {
            p: () => this.chaos?.getValue() ?? 0,
            hp: () => this.combat.getHealth(),
            maxHealth: () => this.combat.getMaxHealth(),
            heal: (n) => this.combat.heal(n),
            change: (source, n) => this.chaos.addChaos(source, n),
            pollutionFactor: () => this.chaos.getPollutionFactor(),
            wardBonus: () => this.toolSystem.getPollutionResistanceBonus(),
            chasing: () => this.chaos?.isChased() ?? false,
            silenced: () => this.toolSystem.isActionSilenced(),
            position: () => this.player.getPosition(),
            noise: (pos, radius, level) => {
              this.ai.reportNoise(pos, radius, level);
              this.hosts.reportNoise(pos, radius);
            },
            shotBlocked: (a, b) => {
              const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
              for (let i = 1; i < steps; i++)
                if (!grid.isWalkableAt(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return true;
              return false;
            },
            grounded: () => this.floorScale < 1,
            rushTarget: () => this.search.rushTarget(this.player.getPosition()),
            rush: (node) => this.search.rush(node, this.player.getPosition()),
            growth: () => readAttackSpeedModifiers('', growthSystem.getLevel).growthMultiplier ?? 1,
            message: (msg) => afterStateCommit(() => showToastInline(msg, { channel: 'field-loot' })),
            changed: () => this.frameCommit?.markChanged(),
          })
        : undefined;
    const focus = this.crystal && this.arsenal && this.devPresentation
      ? new FieldFocus(this.devPresentation, id => this.combat.getEnemyMaxHealth(id),
        id => this.combat.aimElevation(id),
        (p, id) => floorHeight(surface, p.x, p.y, id ? this.ai.getLayer(id) : 0))
      : undefined;
    if (this.crystal) this.crystal.focus = focus;
    this.combat.create(this, combatGrid, this.player, this.ai, {
      arsenal:this.arsenal,
      onCombatFeedback: focus ? event => afterStateCommit(() => focus.feedback.push(event)) : undefined,
      lockedTarget: focus ? () => {
        const id = focus.lock.id;
        if (!id || !this.combat.isEnemyAlive(id)) return;
        const pos = this.ai.getEnemyById(id)?.getPosition();
        if (!pos || !discernible(this.visibilityOnLayer(pos, this.ai.getLayer(id)))) return;
        const origin = this.player.getPosition();
        return { id, aim: Math.atan2(pos.y - origin.y, pos.x - origin.x) };
      } : undefined,
      onNoise: this.reportNoise,
      onCue: this.onCombatCue, externalHitEffects: !!this.crystal, firstPersonStrokes: !!this.crystal,
      getGuardPercent: () => getSurvivalAttributes(this.arsenal?.total()).guardPercent,
      getAttackSpeedModifiers: this.crystal
        ? weaponDefinitionId => readAttackSpeedModifiers(weaponDefinitionId, growthSystem.getLevel)
        : undefined,
      captureEnemyVisual: (id) => this.formVisuals.get(id)?.getFlashSource?.(),
      consumeWeaponUse: () => {
        const id = inventoryStore.getEquipment().weaponId;
        if (!id) return false;
        const result = inventoryStore.consumeEquipmentUse(id);
        if (!result.ok && result.error === 'storage-failed') showToastInline('未能保存耐久度，本次命中没有生效。', {});
        return result.ok;
      },
    }, GAME_CONSTANTS.PLAYER.MAX_HEALTH + growthSystem.getModifiers().vitalityBonus);
    if (import.meta.env.DEV && this.devFixture?.visionArtStudy) this.combat.setGodMode(true);
    const weaponId = inventoryStore.getEquipment().weaponId;
    const equippedWeapon = weaponId ? inventoryStore.getItem(weaponId) : undefined;
    this.combat.configureWeapon(equippedWeapon?.kind === 'weapon'
      ? equippedWeapon.weapon.definitionId
      : import.meta.env.DEV && !inventoryStore.getRun() ? 'crowbar_plain' : null, seed);

    // --- T9 systems: chaos, loot, extraction, run controller, HUD ---

    // Apply growth modifiers on top of module modifiers
    const growthMods = growthSystem.getModifiers();
    const effectiveChaosRate = restoredChaos?.chaosRateModifier
      ?? (sortieModifiers?.chaosRateModifier ?? 1.0) * (1 - growthMods.chaosResist);
    // Paid departures freeze the rule before the scene exists. Missing mode on
    // either an old departure or checkpoint must never silently opt into new rules.
    const departure = !restoring && this.recovery ? saveManager.peekRiftDeparture() : null;
    const assimilationMode = restoring ? restoredChaos?.assimilationMode
      : this.devFixture?.assimilationMode ?? (departure?.runId === inventoryStore.getRun()?.id
        ? departure?.conditions.assimilationMode : undefined);
    // The three admitted native worlds share the approved player/material
    // presentation. Historical runs without the physiology protocol stay legacy.
    const assimilationWorld = nativeRecipe?.appearance?.worldId;
    if (assimilationMode === 'primary-v2' && !assimilationWorld)
      throw new Error('Missing frozen assimilation world');
    this.productionLightEater = formalPlayerA && assimilationMode !== undefined;
    if (this.productionLightEater && this.lastLightPlayerPresentation && playerAssets
        && !this.devFixture?.visionArtStudy) {
      const haven = this.cache.json.get('last-light:manifest') as
        { actor?: { frames?: { yaw: number }[] } } | undefined;
      this.assimilationPresentation = new AssimilationPresentation(this.lastLightPlayerPresentation, {
        profile: 'rift',
        yaws: playerAssets.frames.filter(frame => frame.source.pose === 'idle').map(frame => frame.source.yaw),
        havenYaws: [...new Set(haven?.actor?.frames?.map(frame => frame.yaw) ?? [])],
      });
    }
    this.defenseVisionScale = this.productionLightEater ? restoring?.state.conditions.visionMultiplier ?? 1 : 1;
    if (this.productionLightEater) this.visibility.setPresentation('light-eater');
    // growthMods.kindlingAffinity (+N per pickup) applied through LootSearchSystem config below
    // growthMods.vitalityBonus (+HP) applied through combat system max health

    const startingChaos = sortieModifiers?.startingChaos ?? gameState.getStartingChaos();
    const openingChaos = departureExposure(startingChaos, gameState.getPendingSideEffects()).pollution;
    const getPollutionResistance = () => sumPollutionResistance([
      getSurvivalAttributes(this.arsenal?.total()).resistancePercent, this.toolSystem.getPollutionResistanceBonus(),
    ]);
    const growthResistance = restoredChaos?.growthResistance ?? growthMods.chaosResist;

    this.chaos = new ChaosSystem({
      arsenal:this.arsenal,
      chasePercent: nativeRecipe?.contentDefinition.hunt?.encounters?.chasePercent,
      assimilationMode,
      getAssimilation: () => gameState.getAssimilation(),
      setAssimilation: value => gameState.setAssimilation(value, assimilationWorld),
      getPrimary: assimilationMode === 'primary-v2' && assimilationWorld
        ? () => resolvePrimaryAssimilation(gameState.getAssimilationSources(), gameState.getAssimilationPrimary(), assimilationWorld)
        : undefined,
      growthResistance,
      isEnemyTargetingLure: id => this.ai.getEnemyById(id)?.isTargetingLure?.() ?? false,
      onModulate: this.applyChaosModulators,
      chaosRateModifier: effectiveChaosRate,
      startingValue: openingChaos,
      pollutionGrade: nativePresentation?.world.definition.grade ?? this.devFixture?.pollutionGrade,
      pollutionDefinition: nativeRecipe?.gradeDefinition,
      getPollutionResistance,
    });
    const hostLayout = hostTileMap ? { ...layout, tileMap: hostTileMap } : layout;
    const population = nativePresentation?.world.crystalPopulation;
    this.hosts.create(this, hostLayout, this.combat, this.chaos, this.visibilityAt, { liveMotion: true, occluders: this.hostFloorGrid, sightGrid,
      crystalExposure: population ? new CrystalExposure(population, scale => {
        this.floorScale = scale;
        if (this.arsenal) {
              this.applyGroundSpeed();
              return;
            }
        if (scale === 1) this.player.clearSpeedModifier('crystal_contact');
        else this.player.setSpeedModifier('crystal_contact', scale);
      }, () => this.ai.getPlayerLayer() === 0) : undefined,
      hearingPolicy: {
        getRangeMultiplier: () => this.ai.getHearingRangeMultiplier() * this.weatherFootsteps(),
        suppressDiscovery: (id) => this.ai.trySuppressHearingDiscovery(id),
      },
    });

    const run = inventoryStore.getRun();
    const newCatalogRun = run?.catalogVersion === 'contaminant-v1';
    const sourceRegions = run?.dropPlan?.sourceRegions ? new Map(Object.entries(run.dropPlan.sourceRegions)) : newCatalogRun ? nativePresentation?.sourceRegions ?? createContaminantSourceRegions({ grid, spawn: layout.spawnPoint,
      nodes: [...layout.kindlingNodes, ...layout.contaminantNodes], seed }) : undefined;
    if (newCatalogRun && !run.dropPlan) {
      const tutorialNode = inventoryStore.isCatalogTutorialEligible() ? [...layout.contaminantNodes]
        .sort((a, b) => Math.hypot(a.position.x - layout.spawnPoint.x, a.position.y - layout.spawnPoint.y)
          - Math.hypot(b.position.x - layout.spawnPoint.x, b.position.y - layout.spawnPoint.y) || a.id.localeCompare(b.id))[0] : undefined;
      const plan = createContaminantDropPlan({ runId: run.id, runSeed: seed, tutorialNodeId: tutorialNode?.id,
        sourceRegions: sourceRegions ? Object.fromEntries(sourceRegions) : undefined,
        nodes: layout.contaminantNodes.map(node => ({ id: node.id, tier: node.tier ?? 'safe', sourceTag: sourceRegions?.get(node.id)?.sourceTag })) });
      const installed = inventoryStore.installDropPlan(plan);
      if (!installed.ok) throw Error(`Cannot persist map drop plan: ${installed.error}`);
    }
    this.ai.setControlProtectionEnabled(run?.combatRulesVersion === 2);
    this.hosts.setControlProtectionEnabled(run?.combatRulesVersion === 2);
    const grade = nativePresentation?.world.definition.grade ?? this.devFixture?.pollutionGrade;
    this.salvageTier = grade === 'severe' ? 'deep' : grade === 'medium' ? 'contested' : 'safe';
    this.search.create(this, layout.kindlingNodes, layout.contaminantNodes, {
      arsenal:this.arsenal,
      apparelEnabled: !!this.arsenal || !!this.crystal && newCatalogRun,
      dropPlan: inventoryStore.getRun()?.dropPlan, sourceRegions,
      inventoryEnabled: true,
      runSeed: seed,
      onCollected: assimilationMode === 'primary-v2' && assimilationWorld ? count => {
        // A fuel-only search may have no inventory mutation. Its receipt, the
        // first-contact change and the toast must still share a durable frame.
        this.frameCommit?.markChanged();
        const first = !gameState.hasAssimilationContact(assimilationWorld);
        const gain = gameState.recordAssimilationSearch(assimilationWorld, count, getPollutionResistance() / 100, growthResistance);
        if (!first || (count === 1 && gameState.getAssimilation() >= ASSIMILATION_MAX)) return;
        const name = sourceName(assimilationWorld);
        if (gain > 0) this.chaos.refreshAssimilation();
        const message = count === 1 ? `再搜一处，${name}的同化将增加`
          : gain > 0 ? `${name}同化 +${bodyPercent(gain)} · ${relationName(this.chaos.getPrimary()!)}`
          : '同化已满 · 可在培养藏疗愈';
        afterStateCommit(() => showToastInline(message, { channel: 'field-loot', durationMs: 3200 }));
      } : undefined,
      onMessage: message => afterStateCommit(() => showToastInline(message, { channel: 'field-loot' })),
      overlayRoot: getDomUiRoot(),
      getVisibilityAt: point => this.ai.getPlayerLayer() === 0 ? this.visibilityOnLayer(point, 0, searchTargetHeight) : 0,
      fragmentTypeId: generated.fragmentTypeId,
      // Visual source is the restored world profile, not the gameplay loot-table fragment.
      createVisual: this.crystal ? (_, position) => ({ ...position, setVisibility() {}, setRummaging() {},
        playReveal() {}, update() {}, destroy() {} }) : this.devFixture?.createSearchObjectVisual ?? (productionWorld
        ? (scene, position, visualSeed, getPlayerPos) => productionWorld.native?.searchSites
          ? createGroundedWorldSearchVisual(scene, position, visualSeed, getPlayerPos, productionWorld.sample.profile)
          : createWorldSearchVisual(
          scene, position, visualSeed, getPlayerPos, productionWorld.sample.profile, productionWorld.sample.seed,
          nativeRecipe ? getPreparedR100Presentation(nativeRecipe) : undefined,
        ) : undefined),
      extraction: {
        position: layout.extractionPoint.position,
        radius: layout.extractionPoint.triggerRadius,
      },
      onNoise: this.reportNoise,
      kindlingValueModifier: sortieModifiers?.kindlingValueModifier,
      kindlingAffinity: growthSystem.getModifiers().kindlingAffinity,
    });

    if (stagedNative) yield;
    this.fieldInventory.create(this, () => this.player.getPosition(), this.groundVisibility,
      (position: Vector2 & {layer?: number}) => {
        const layer = position.layer ?? 0;
        return layer === this.ai.getPlayerLayer() && (layer
          ? !!surface && validSurfaceLayer(surface, position, layer)
          : grid.isWalkableAt(position.x, position.y));
      }, () => this.openBag(),
      message => afterStateCommit(() => showToastInline(message, { channel: 'field-loot' })));

    // Tool system (Slice 4/5): sortie loadout with expanded options. The Slice 5 (T1/T2)
    // entries route enemy-, combat- and chaos-facing tool effects into AISystem /
    // CombatSystem / ChaosSystem the same way `setPlayerCollision` / `addKindling` above
    // already route player- and loot-facing ones - the scene stays the only place two
    // systems' effects on each other get translated (architecture DEC-ARCH-002).
    this.toolSystem.create(
      this,
      sortieLoadout,
      () => this.player.getPosition(),
      () => this.ai.getEnemies(),
      {
        ...(surface ? { getPlayerLayer: () => this.ai.getPlayerLayer(), getEnemyLayer: (id: string) => this.ai.getLayer(id) } : {}),
        runId: run?.id ?? 'legacy-practice', combatRulesVersion: run?.combatRulesVersion ?? 1,
        getFacingAngle: () => this.player.getFacingAngle(),
        getBasePollutionResistance: () => getSurvivalAttributes(this.arsenal?.total()).resistancePercent,
        setPlayerActionSilenced: enabled => this.ai.setPlayerActionSilenced(enabled),
        canApplyHardControl: id => this.ai.canApplyHardControl(id),
        getDashDestination: distance => {
          const pos = this.player.getPosition(), angle = this.player.getFacingAngle();
          return this.sweepPlayerDash({ x: pos.x + Math.cos(angle) * distance, y: pos.y + Math.sin(angle) * distance });
        },
        advanceGroundDash: (target, dtMs) => this.advancePlayerDash(target, dtMs),
        isGroundConnected: (from, to, range, layer = 0) => collectToolRevealSnapshot(
          surface ? {...from, layer} : from, range, grid, [surface ? {...to, layer} : to],
          [], undefined, this.nativeBody ?? undefined).enemyPositions.length > 0,
        getPlayerSprite: () => this.player.getSprite(),
        getPlayerGroundY: () => this.player.getGroundY(),
        getGroundVisualDepth: groundY => this.groundDepthSorter?.depthAt(groundY) ?? 29,
        captureEnemyVisual: id => this.formVisuals.get(id)?.getFlashSource?.(),
        isTargetAlive: id => this.combat.isEnemyAlive(id),
        isTargetVisible: position => this.visibilityOnLayer(position, this.ai.getPlayerLayer()) > 0,
        hasTargetLineOfSight: (from, to) => surface
          ? surfaceRay(surface, from, to, this.ai.getPlayerLayer(), this.ai.getPlayerLayer())
          : hasLineOfSight(sightGrid, from, to),
        setEnemyControl: (id, source, effect) => this.ai.setEnemyControl(id, source, effect),
        clearEnemyControl: (id, source) => this.ai.clearEnemyControl(id, source),
        hasEnemyControl: (id, source) => this.ai.hasEnemyControl(id, source),
        setVisualDecoy: (source, position, layer) => this.ai.setVisualDecoy(source, position, layer),
        reportSoundLure: (position, radius, pathBounded, layer) => this.ai.reportSoundLure(position, radius, pathBounded, layer),
        getSoundLureDestination: maxDistance => {
          const body = this.player.getSprite().body as Phaser.Physics.Arcade.Body | null;
          if (!body) return null;
          const angle = this.player.getFacingAngle();
          const minimum = Math.max(body.halfWidth, body.halfHeight) * 2;
          const landing = findSoundLureLanding(body.center, { x: Math.cos(angle), y: Math.sin(angle) }, maxDistance,
            grid, minimum, this.nativeBody ?? undefined);
          if (!surface || !landing) return landing;
          const layer = this.ai.getPlayerLayer();
          for (let distance = Math.hypot(landing.x - body.center.x, landing.y - body.center.y); distance >= minimum; distance -= 2) {
            const point = {x: body.center.x + Math.cos(angle) * distance, y: body.center.y + Math.sin(angle) * distance};
            if (surfaceLayerStep(surface, body.center, point, layer) === layer) return point;
          }
          return null;
        },
        getStitchPlacement: (length, distance) => {
          const angle = this.player.getFacingAngle();
          return findSurfaceStitch(this.player.getPosition(), { x: Math.cos(angle), y: Math.sin(angle) }, distance,
            length, grid, this.ai.getPlayerLayer(), (from, to) => hasLineOfSight(sightGrid, from, to));
        },
        getRevealSnapshot: range => collectToolRevealSnapshot(surface
          ? {...this.player.getPosition(), layer:this.ai.getPlayerLayer()} : this.player.getPosition(), range, grid,
          this.ai.getEnemies().filter(enemy => this.combat.isEnemyAlive(enemy.getId())).map(enemy =>
            surface ? {...enemy.getPosition(), layer:this.ai.getLayer(enemy.getId())} : enemy.getPosition()),
          this.search.getUncollectedSearchPositions(), this.hosts.getToolTargets().map(host => host.position), this.nativeBody ?? undefined),
        delayEnvironmentHazard: (id, source, duration) => this.hosts.delayNextHazard(id, source, duration),
        getEnvironmentTargets: () => this.hosts.getToolTargets(),
        suppressEnvironmentHazard: (id, source, duration, includeWall) => this.hosts.suppressHazard(id, source, duration, includeWall),
        clearEnvironmentControl: (id, source) => this.hosts.clearToolControl(id, source),
        getPhaseDestination: () => {
          const sprite = this.player.getSprite();
          const body = sprite.body as Phaser.Physics.Arcade.Body | null;
          if (!body) return null;
          const angle = this.player.getFacingAngle();
          const landing = findSingleWallLanding({
            origin: body.center, direction: { x: Math.cos(angle), y: Math.sin(angle) },
            maxDistance: CONTAMINANT_DATA.expand.toolRangePx,
            bodyHalfWidth: body.halfWidth, bodyHalfHeight: body.halfHeight,
            bodyQueries: this.nativeBody ?? undefined, grid, isPhaseableWall: (col, row) => grid.getTile(col, row) === TileType.WALL,
          });
          if (surface && landing && surfaceLayerStep(surface, body.center, landing, this.ai.getPlayerLayer()) !== this.ai.getPlayerLayer()) return null;
          return landing ? { x: sprite.x + landing.x - body.center.x, y: sprite.y + landing.y - body.center.y } : null;
        },
        movePlayerTo: position => {
          const body = this.player.getSprite().body as Phaser.Physics.Arcade.Body;
          if (this.nativeBody && !this.nativeBody.supports(position, body.halfWidth, body.halfHeight))
            throw new Error('Native ability landing must support the complete player body');
          this.resetPlayerBody(body, position.x, position.y);
          this.player.postUpdate();
        },
        setPlayerCollision: (enabled) => {
          const sprite = this.player.getSprite();
          const body = sprite.body as Phaser.Physics.Arcade.Body | null;
          if (body) body.enable = enabled;
        },
        setPlayerInput: (enabled) => { this.toolInputAllowed = enabled; this.syncPlayerInput(); },
        getCollectedNodes: () => this.search.getCollectedKindlingPositions(),
        addKindling: (n) => this.search.addBonusKindling(n),
        setEnemySpeedMultiplier: (id, mult) => this.ai.setEnemySpeedMultiplier(id, mult),
        setEnemyMovementLocked: (id, locked) => this.ai.setEnemyMovementLocked(id, locked),
        setEnemyPerceptionMultiplier: (id, mult) => this.ai.setEnemyPerceptionMultiplier(id, mult),
        reverseEnemyPatrol: (id) => this.ai.reverseEnemyPatrol(id),
        forceEnemyReturn: (id) => this.ai.forceEnemyReturn(id),
        knockbackEnemy: (id, dx, dy) => this.ai.knockbackEnemy(id, dx, dy),
        setDecoyPosition: (pos) => this.ai.setDecoyPosition(pos),
        damageEnemy: (id, amount) => this.combat.applyToolDamage(id, amount),
        showAbyssReveal: (enemies, nodes, durationMs, cores) => this.minimap.showAbyssReveal(enemies, nodes, durationMs, cores),
        getKindlingPositions: () => this.search.getUncollectedSearchPositions(),
        boostChaosRate: (mult, durationMs) => this.chaos.setTemporaryRateMult(mult, durationMs),
        reduceChaosRate: (mult, durationMs) => this.chaos.setTemporaryRateReduction(mult, durationMs),
        // T7 rewire: the 8 Slice 4 tools' enemy-facing overrides, wired the same way.
        setEnemyEscalationSuppressed: (id, suppressed) => this.ai.setEnemyEscalationSuppressed(id, suppressed),
        forceEnemyAlert: (id) => this.ai.forceEnemyAlert(id),
        demoteEnemyAlertLevel: (id) => this.ai.demoteEnemyAlertLevel(id),
        setEnemyDetectionFillRateMult: (id, mult) => this.ai.setEnemyDetectionFillRateMult(id, mult),
        setHearingSuppressed: (active) => this.ai.setHearingSuppressed(active),
      },
    );
    // muffle (T7 rewire): the AI announces a swallowed hearing signal here; ToolSystem
    // spends one of muffle's charges for it (same translation role as `reportNoise`).
    this.ai.setHearingAvoidedListener(() => this.toolSystem.notifyProximityAvoid());

    this.extraction.create(
      this,
      layout.extractionPoint,
      () => this.player.getPosition(),
      () => this.runController.isRunEnded(),
      {
        onExitFloor: () => this.ai.getPlayerLayer() === 0,
        // Native return wounds are revealed by the same sight and map memory as
        // their surroundings. The legacy through-fog disk would cover the art.
        ...(!nativePresentation ? { registerGlowSource: (id: string, pos: Vector2, r: number) =>
          this.visibility.registerGlowSource(id, pos, this.devFixture?.extractionGlowRadius ?? (productionWorld ? 8 : r)) } : {}),
        ...(this.crystal ? { createVisual: () => ({ update() {}, destroy() {} }) }
          : nativePresentation && productionWorld && nativeRecipe ? {
          createVisual: (scene: Phaser.Scene, pos: Readonly<Vector2>) => createR100ExtractionVisual(scene, pos,
            productionWorld.sample.profile, getPreparedR100Presentation(nativeRecipe)),
        } : {}),
      },
    );

    this.runController.create(this, {
      pauseChaos: (paused) => this.chaos.setPaused(paused),
      setPlayerInput: () => this.syncPlayerInput(),
      getGearReport:()=>this.arsenal?.settlement(),
      getCarriedKindling: () => this.search.getCarriedKindling(),
      onSettlementFailure: (message, retry) => this.showSettlementRetry(message, retry),
      onReturn: this.devFixture?.onReturn,
      getElapsedMs: entryDurationMs > 0 || this.recovery ? () => this.devElapsedMs : undefined,
      onRuntimeStateChanged: () => this.frameCommit?.markChanged(),
    });

    if (stagedNative) yield;
    if (this.crystal) {
      this.hosts.setSkipPaint(true);
      for (const enemy of this.ai.getEnemies()) if (enemy instanceof Enemy) enemy.setLocomotionMode('continuous');
      layout.contaminationPins.paintFloors.forEach((pin, index) => {
        this.hosts.setStepFloors('ENM_BING_' + String(index + 1).padStart(2, '0'),
          crystalFloors(pin.floorCol, pin.floorRow, this.hostFloorGrid!));
      });
    } else this.attachSchemeD();
    if (stagedNative) yield;
    this.syncDevPresentation();
    const returningEffects = restoring?.state.phase === 'active' ? restoring.state.tools.catalog?.effects : undefined;
    const returningWeapon = restoring?.state.phase === 'active' ? restoring.state.combat.plan?.start?.weapon : undefined;
    try {
      this.devRuntime = createRuntime?.({ scene: this, layout,
        player: { id: 'player', objects: playerVisuals, getPosition: () => this.player.getPosition(), getGroundY: () => this.player.getGroundY(),
          ...(this.lastLightPlayerPresentation ? { getLampPosition: this.lastLightPlayerPresentation.getLampPosition } : {}) },
        enemies: this.devEnemyVisuals,
        applyHazardHit: (source, damage) => !this.entryView.active && !this.nativeEntryFence?.isActive() && this.combat.applyHazardHit(source, damage),
        isRunEnded: () => this.runController.isRunEnded(),
        registerMeleeTargets: this.registerDevMeleeTargets,
        readEntryView: () => this.entryView,
        visibilityAt: (point: Vector2 & { layer?: number }) => this.visibilityOnLayer(point, point.layer),
        unoccludedVisibilityAt: point => this.visibility.getUnoccludedVisibilityAt(point),
        getVisibilityRevision: () => this.visibility.getQueryRevision(),
        readPollutionSources: () => this.hosts.getSubjects().flatMap(host => {
          if (host.form.portfolio !== 'bing' && host.form.portfolio !== 'ding') return [];
          const pin = this.hosts.getVisualPin(host.id);
          if (!pin) return [];
          const volume = host.form.portfolio === 'ding';
          return [{ id: host.id, kind: volume ? 'volume' as const : 'paint' as const,
            x: pin.x + (volume ? (pin.width ?? 0) / 2 : 0),
            y: pin.y + (volume ? (pin.height ?? 0) / 2 : 0),
            active: !volume || this.hosts.getVolumePresenceFrame(host.id)?.hasPresence !== false }];
        }),
        getGroundVisualDepth: groundY => this.groundDepthSorter?.depthAt(groundY) ?? 29,
        revealProjectedTerrain: (image, visibility) => this.visibility.revealProjectedTerrain(image, visibility),
        crystal: this.crystal ? { controls: this.crystal, hosts: this.hosts, titan: this.titan,
          layer: id => id === 'player' ? this.ai.getPlayerLayer() : this.ai.getLayer(id),
          surface, floorAt: (x, y, layer) => floorHeight(surface, x, y, layer),
          resumingWeapon: returningWeapon && gearModelId(returningWeapon),
          resumingEffect: !returningEffects?.length ? undefined
            : returningEffects.some(e => e.resolvedParams.familyId === 'image_lure') ? 'image_lure' : 'other',
          range: () => this.visibility.getEffectiveRadius(0), pressure: () => this.chaos.getValue(),
          isRewriter: id => this.ai.getEnemyById(id)?.getRole() === 'rewriter' } : undefined,
        readPresentationFrame: () => {
          if (!this.devPresentation) throw new Error('Presentation bridge requires an active world renderer');
          return this.devPresentation;
        },
        setWorldProjector: projector => { this.devWorldProjector = projector; },
        getFootprint: () => {
          const body = this.player.getSprite().body as Phaser.Physics.Arcade.Body;
          return { x: body.x, y: body.y, width: body.width, height: body.height };
        },
      }) ?? null;
    } catch (error) {
      this.onShutdown();
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
      throw error;
    }

    this.worldSurface = productionWorld && !nativePresentation ? createWorldPlaySurface({ scene: this,
      player: { getPosition: () => this.player.getPosition() },
      isRunEnded: () => this.runController.isRunEnded(), visibilityAt: this.visibilityAt,
      getFootprint: () => {
        const body = this.player.getSprite().body as Phaser.Physics.Arcade.Body;
        return { x: body.x, y: body.y, width: body.width, height: body.height };
      },
    }, productionWorld.sample) : null;

    this.departureLoading?.progress(96);
    if (stagedNative) yield;
    this.hud.create({
      getFieldSight: () => this.visibility.getForwardSight(),
      getAssimilation: () => this.chaos.isAssimilationEnabled() ? gameState.getAssimilation() : null,
      getAssimilationWorld: () => this.chaos.getPrimary()?.worldId,
      canExtract: () => this.extraction.canExtract(),
      isRunEnded: () => this.runController.isRunEnded(),
      suppressExtractPrompt: true,
      onInventory: () => this.openBag(),
    });
    this.encounter.create();
    this.detectionPulse.create();

    this.sortieKillCount = 0;
    this.sortieAcquired = [];
    this.sortiePassiveTriggers = new Map();

    this.applyChaosModulators(this.chaos.getModulators());

    // Consume pending side effects from defense engine (Slice 4).
    // initial_chaos is already folded into openingChaos — do not add it again.
    if (!restoring) this.applyPendingSideEffects();

    this.minimap.create(
      minimapTiles(tileMap.tiles, surface),
      tileMap.cols,
      tileMap.rows,
      tileMap.tileSize,
      layout.extractionPoint.position,
    );

    const updateBurden = (): void => {
      if (this.shutdownComplete) return;
      const id = inventoryStore.getEquipment().weaponId;
      const equipped = id ? inventoryStore.getItem(id) : undefined;
      this.combat.configureWeapon(equipped?.kind === 'weapon' ? equipped.weapon.definitionId : null);
      const attributes = getSurvivalAttributes(this.arsenal?.total());
      this.player.setBurdenSpeedFactor(attributes.burdenSpeedFactor);
      this.hud.setBurden(attributes.weight, attributes.capacity);
      const equipment = inventoryStore.getEquipment();
      const makeSlot = (slotId: string, itemId: string | null | undefined, label: string, isPassive = false): RiftEquipmentSlot => {
        const item = itemId ? inventoryStore.getItem(itemId) : undefined;
        const view = item ? projectInventoryItem(item, 'prepare') : undefined;
        const mode = slotId === 'weapon' ? undefined : this.arsenal?.mode(Number(slotId));
        const debt = this.arsenal && item?.kind === 'contaminant' ? toolDebt(item.contaminant) : undefined;
        const fee = (id: Cost) => {
          const d = debts[id]!;
          if (id === 'sting' || id === 'blood') return '污染 +' + d.value;
          return d.name;
        };
        const cost = mode ? mode.charges.map(fee).join(' ') : debt ? fee(debt) : undefined;
        return {
          slotId,
          itemId: view?.id,
          label,
          mode: mode?.short,
          cost,
          name: view?.name ?? '未装配',
          icon: view?.icon,
          qualityRank: item?.kind === 'weapon' ? view?.qualityRank : undefined,
          usesRemaining: view?.usesRemaining,
          maxDurability: view?.maxDurability,
          isPassive,
          perTrip: isPassive && view?.useUnit === '趟',
        };
      };
      const passive = contaminantSystem.getSortiePassiveSlotIndex();
      this.hud.setEquipment([makeSlot('weapon', equipment.weaponId, '武器'), ...Array.from({ length: contaminantSystem.getSortieSlotCount() }, (_, index) => makeSlot(String(index), equipment.toolIds[index], index === passive ? '被动' : GAME_CONSTANTS.CONTAMINANT.SORTIE_ACTIVE_KEYS[index] ?? '?', index === passive))]);
    };
    updateBurden();
    const stopBurden = inventoryStore.subscribe(updateBurden);
    const stopReveals = inventoryStore.subscribeCommitted((before, after) => {
      const highlight = gearNotice(before, after);
      if (highlight) this.showGearNotice(highlight);
    }, (before, after) => !!gearNotice(before, after));
    this.unsubscribeInventory = () => { stopBurden(); stopReveals(); };
    this.bindAttackKey();
    this.bindExtractionKeys();
    this.bindToolKeys();
    this.beginEntryGate();


    // Visibility runs after the physics step so the mask and the sprite agree on where
    // the player actually ended up this frame.
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    this.events.on(Phaser.Scenes.Events.PAUSE, this.onNarrationPause, this);
    this.events.on(Phaser.Scenes.Events.RESUME, this.onNarrationResume, this);

    this.bindAIStimuli();
    this.ai.setCueListener(this.onAiCue);
    if (!stagedNative) this.input.keyboard?.on('keydown-ESC', this.openPauseMenu, this);
    this.input.keyboard?.on('keydown-TAB', this.openBag, this);
    if (focus) this.input.keyboard?.on('keydown-B', this.openBag, this);

    if (this.recovery) this.initializeRecovery(restoring);
    this.hud.restoreReadouts({ health: this.combat.getHealth(), maxHealth: this.combat.getMaxHealth(), chaos: this.chaos.getValue(), kindling: this.search.getCarriedKindling() });
    if (!this.nativeEntryFence?.isActive()) this.startRiftAudio(!restoring);
    if (import.meta.env.DEV) this.createDebugOverlay();
  }

  private readonly pursuers: string[] = [];

  private weatherFootsteps(): number {
    const surface = this.formFloorGrid?.surface;
    if (!surface?.weather?.cycle) return 1;
    const p = this.player.getPosition();
    return footstepScale(surface, p.x, p.y, this.ai.getPlayerLayer(), this.devElapsedMs);
  }

  private updateEnemies(ms: number, moving: boolean) {
    this.ai.update(ms, this.player.getPosition(), moving, moving ? this.weatherFootsteps() : 1);
    if (!this.arsenal) return;
    this.pursuers.length = 0;
    for (const enemy of this.ai.getEnemies()) {
      if (enemy.getState() === AIState.CHASE && !enemy.isTargetingLure?.()) this.pursuers.push(enemy.getId());
    }
    this.chaos.syncPursuit(this.pursuers);
  }

  update(_time: number, delta: number): void {
    if (this.stagedEntry?.isActive() || this.frameCommit?.isBlocked()) return;
    this.resetEntryHeldKeys();
    if (this.nativeEntryFence?.isActive()) return;
    this.frameCommit?.begin();
    this.entryFrameFrozen = this.entryView.active;
    if (this.entryView.active) {
      this.entryView.elapsedMs = Math.min(this.entryView.durationMs, this.entryView.elapsedMs + Math.max(0, delta));
      this.entryView.progress = this.entryView.elapsedMs / this.entryView.durationMs;
      if (this.entryView.elapsedMs >= this.entryView.durationMs) this.finishEntryGate();
      return;
    }
    if (this.devFixture?.freezeAfterEnd && this.runController.isRunEnded()) {
      this.devRuntime?.update(this.devElapsedMs, true);
      return;
    }
    if ((this.devFixture || this.recovery) && !this.runController.isRunEnded()) this.devElapsedMs += this.nativeWorldPresentation
      ? Math.max(0, Math.min(delta, GAME_CONSTANTS.AI.DT_CLAMP_MS)) : delta;
    this.devRuntime?.beforeCombat?.(this.devElapsedMs, this.runController.isRunEnded());
    if (this.arsenal && !this.runController.isRunEnded()) {
      const ms = Math.max(0, Math.min(delta, GAME_CONSTANTS.AI.DT_CLAMP_MS));
      this.arsenal.tick(ms, this.player.getPosition());
      this.updateGearMotion();
      this.chaos.update(ms);
    }
    this.player.update(delta);
    const dashing = this.toolSystem.isGroundDashing();
    this.dashHazardElapsedMs = 0;
    this.syncRiftAudio();
    if (!dashing) this.updateEnemies(delta, this.player.isMoving());

    const clicks = this.crystal?.takeAttacks() ?? 0;
    const press = this.attackPresses;
    this.attackPresses = 0;
    const series = !!inventoryStore.getRun()?.meleeVersion;
    const held = series && (!!this.crystal?.attackHeld || !!this.attackKey?.isDown);
    const click = press > 0 || clicks > 0 || held;
    if (!held) this.combat.releasePlayerAttack();
    if ((press || clicks) && !inventoryPanel.isOpen() && !this.runController.isRunEnded() && !dashing) {
      this.arsenal?.cancel();
      const count = series ? Math.min(3, press + clicks) : 1;
      for (let i = 0; i < count; i++) this.combat.requestPlayerAttack(held);
    }
    // After the AI, always. Whether an enemy may swing is read from this frame's engaged
    // state; one frame of lag on that at 30 px reads as "it is right there and doing
    // nothing".
    if (!dashing) {
      this.combat.update(delta);
      this.hosts.update(delta, this.player.getPosition(), this.player.isMoving(), this.player.getFacingAngle());
    }
    if (this.titan && !this.runController.isRunEnded()) {
      this.titan.advance(this.devElapsedMs, this.player.getPosition(), this.player.getFacingAngle(),
        (source, damage) => this.combat.applyTitanHit(source, damage));
    }
    this.devRuntime?.update(this.devElapsedMs, this.runController.isRunEnded());
    this.toolSystem.syncHostVisuals();


    // T9 systems
    if (!this.arsenal) this.chaos.update(delta);
    this.assimilationPresentation?.update(delta);
    const toolJustDown: boolean[] = [];
    for (let i = 0; i < this.toolKeys.length; i++) {
      toolJustDown[i] = Phaser.Input.Keyboard.JustDown(this.toolKeys[i]!);
    }
    const hadCast = this.arsenal?.busy;
    if (
      hadCast &&
      (inventoryPanel.isOpen() ||
        this.extractKey?.isDown ||
        toolJustDown.some(Boolean) ||
        this.hitThisFrame ||
        this.runController.isRunEnded())
    )
      this.arsenal?.cancel();
    const nearbyItem = this.fieldInventory.getNearby()[0];
    const nearbyGear = nearbyItem && gearOf(nearbyItem);
    const nearbyItemDistance = nearbyItem?.location.kind === 'ground'
      ? Math.hypot(nearbyItem.location.position.x - this.player.getPosition().x,
        nearbyItem.location.position.y - this.player.getPosition().y) : Infinity;
    const pickup =
      this.arsenal && nearbyItem
        ? {
            name: publicItemName(nearbyItem),
            icon: outfitIcon(outfitModelId(nearbyItem)),
            qualityRank: nearbyGear ? gearQuality(nearbyGear).quality_rank : undefined,
            announced: this.groundNoticeId === nearbyItem.id,
            weight: inventoryStore.getWeight(nearbyItem),
            space: inventoryStore.getCapacity() - inventoryStore.getCarryWeight(),
          }
        : undefined;
    this.search.update(delta, {
      playerPos: this.player.getPosition(),
      searchHeld: this.probeSearchHeld || Boolean(this.extractKey?.isDown),
      moving: this.player.isMoving() || dashing,
      attacking: click || Boolean(this.attackKey?.isDown),
      toolPressed: toolJustDown.some(Boolean),
      hitThisFrame: this.hitThisFrame,
      paused: false,
      interactionBlocked: inventoryPanel.isOpen()||!!this.arsenal?.busy,
      nearbyItemDistance,
      pickup,
      runEnded: this.runController.isRunEnded(),
    });
    this.fieldInventory.update(delta, {
      interactHeld: Boolean(this.extractKey?.isDown), pickupPriority: this.search.getPrompt() === 'pickup',
      blocked: inventoryPanel.isOpen() || this.runController.isRunEnded() || this.hitThisFrame || this.player.isMoving() || dashing || click || Boolean(this.attackKey?.isDown) || toolJustDown.some(Boolean),
    });
    this.hitThisFrame = false;
    if (!this.runController.isRunEnded()) this.toolSystem.update(delta);
    if (dashing && !this.runController.isRunEnded() && this.dashHazardElapsedMs < delta) {
      const remainder = delta - this.dashHazardElapsedMs;
      this.updateEnemies(remainder, false);
      this.combat.update(remainder);
      this.hosts.update(remainder, this.player.getPosition(), false, this.player.getFacingAngle());
    }
    if (this.arsenal && !this.runController.isRunEnded()) {
      if (!this.toolSystem.isGroundDashing()) this.arsenal.land();
      this.arsenal.channel(
        Math.max(0, Math.min(delta, GAME_CONSTANTS.AI.DT_CLAMP_MS)),
        this.player.isMoving() || dashing,
      );
    }
    this.tickDefenseHudEffects(delta);
    this.syncHudActiveEffects();
    this.extraction.update(delta);
    this.hud.update(delta);
    this.hud.setTargetLock(!!this.crystal?.focus?.lock.id);
    if (!this.worldSurface && !this.nativeWorldPresentation && this.devFixture?.worldSurface !== 'runtime') this.riftSurface.update(delta);

    // Tool key input (edge-triggered), one entry per active sortie slot.
    for (let i = 0; i < this.toolKeys.length; i++) {
      if (toolJustDown[i] && !inventoryPanel.isOpen() && !this.runController.isRunEnded()) {
        const field = this.arsenal;
        if (field) {
          if (
            hadCast ||
            field.busy ||
            field.state.search ||
            this.combat.getAttackState().phase !== 'idle' ||
            dashing ||
            this.extractKey?.isDown
          )
            break;
          if (field.mode(i)) {
            field.start(i);
            break;
          }
        }
        const id = inventoryStore.getEquipment().toolIds[i],
          item = id && inventoryStore.getItem(id);
        const original = field && item && item.kind === 'contaminant' ? { ...item.contaminant } : undefined;
        if (!this.toolSystem.useSlot(i)) {
          const reason = this.toolSystem.getLastUseFailure();
          if (reason) showToastInline(reason, {});
        }else if(field&&original)field.afterOriginal(original,this.toolSystem.isGroundDashing());
        if (field) break;
      }
    }

    // Trail system: record player position and redraw visible trail marks.
    const playerPos = this.player.getPosition();
    const tile = this.formFloorGrid!.tileSize;
    this.trail.update(
      Math.floor(playerPos.x / tile),
      Math.floor(playerPos.y / tile),
      this.chaos.getValue(),
      delta
    );

    // Extraction key (edge-triggered). Search holds E; extract wins on same-frame JustDown
    // only when the shared prompt is extract (nearer / same-dist extraction).
    if (
      this.extractKey
      && Phaser.Input.Keyboard.JustDown(this.extractKey)
      && !inventoryPanel.isOpen()
      && this.search.getPrompt() === 'extract'
    ) {
      this.extraction.requestExtract();
    }
    // Restart key handled via event listener (see bindExtractionKeys)
  }

  /** Arcade has resolved actors for this fixed substep, but has not yet applied
   * the body displacement to the sprite. Keep prevFrame intact for postUpdate. */
  private onNativeBodyStep(): void {
    const collision = this.nativeBody, body = this.player.getSprite().body as Phaser.Physics.Arcade.Body | null;
    if (!collision || !body?.enable) return;
    const origin = this.nativeBodyOrigin;
    origin.x = body.prev.x + body.halfWidth; origin.y = body.prev.y + body.halfHeight;
    const motion = this.nativeBodyMotion;
    collision.resolveMotion(origin, body.halfWidth, body.halfHeight,
      body.position.x - body.prev.x, body.position.y - body.prev.y, body.velocity, motion);
    const surface = this.formFloorGrid?.surface;
    if (surface) {
      const next = resolveDeckMotion(surface, origin, motion, this.ai.getPlayerLayer(), collision, body.halfWidth, body.halfHeight);
      this.player.syncNativeCentre(motion);
      this.ai.setPlayerLayer(next);
    }
    if (!motion.collided) return;
    body.position.set(motion.x - body.halfWidth, motion.y - body.halfHeight);
    body.updateCenter();
    body.velocity.set(motion.velocityX, motion.velocityY);
    body.speed = Math.hypot(motion.velocityX, motion.velocityY);
    if (body.speed > 0) body.angle = Math.atan2(motion.velocityY, motion.velocityX);
  }

  private onPostUpdate(_time: number, delta: number): void {
    if (this.stagedEntry?.isActive() || this.frameCommit?.isBlocked()) return;
    // Player.getPosition() is a committed cache. Advance it from the resolved
    // Arcade body before both the optical anchor and material pose read it.
    if (!this.nativeEntryFence?.isActive() && !this.entryView.active && !this.entryFrameFrozen
      && !(this.devFixture?.freezeAfterEnd && this.runController.isRunEnded())) this.player.postUpdate();
    this.syncVisionState();
    if (this.nativeEntryFence?.isActive()) {
      if (!this.nativeEntryFence.needsPresentation()) return;
      // This frame paints the restored/fresh instant without an AI, physics,
      // combat, tool, pollution or animation clock tick.
      this.updateVisibility(0);
      afterStateCommit(this.refreshInventoryPhysiology);
      this.syncSchemeDPoses(0);
      this.groundDepthSorter?.update();
      this.toolSystem.syncBodyVisuals();
      this.syncMinimapExploration();
      this.minimap.update(this.player.getPosition(), this.crystal ? this.player.getFacingAngle() : this.player.getFacing4(), 0);
      this.syncDetectionPulse(0);
      this.syncDevPresentation();
      this.devRuntime?.afterUpdate(this.devElapsedMs);
      this.lastLightPlayerPresentation?.revealBody(this.visibility);
      this.worldSurface?.afterUpdate(this.devElapsedMs);
      if (!this.commitRuntimeFrame(true)) return;
      this.cameras.main.setVisible(!this.crystal);
      this.nativeEntryFence.markPresented();
      return;
    }
    if (this.devFixture?.freezeAfterEnd && this.runController.isRunEnded()) {
      this.syncSchemeDPoses(0);
      this.syncDevPresentation();
      if (!this.commitRuntimeFrame()) return;
      this.devRuntime?.afterUpdate(this.devElapsedMs);
      this.lastLightPlayerPresentation?.revealBody(this.visibility);
      this.worldSurface?.afterUpdate(this.devElapsedMs);
      this.frameCommit?.begin();
      return;
    }
    if (this.entryView.active || this.entryFrameFrozen) {
      this.lastLightPlayerPresentation?.syncPose();
      if (this.lastLightPlayerPresentation) this.devRuntime?.prepareWorldMaterialLighting?.();
      this.lastLightPlayerPresentation?.render();
      this.updateVisibility(0);
      afterStateCommit(this.refreshInventoryPhysiology);
      this.syncDevPresentation();
      if (!this.commitRuntimeFrame()) return;
      this.devRuntime?.afterUpdate(this.devElapsedMs);
      this.lastLightPlayerPresentation?.revealBody(this.visibility);
      this.worldSurface?.afterUpdate(this.devElapsedMs);
      this.frameCommit?.begin();
      return;
    }
    this.updateVisibility(delta);
    if (this.arsenal && !this.runController.isRunEnded()) {
      if (this.groundNoticeId) {
        const item = inventoryStore.getItem(this.groundNoticeId);
        if (!item || !this.groundGearVisible(item, false)) this.clearGroundNotice();
      }
      inventoryStore.noticeGroundGear(this.groundGearVisible);
    }
    // Enemies are drawn last of the three: their visibility is looked up against the mask
    // this frame produced, so an enemy is never drawn into darkness (rule R4).
    this.ai.postUpdate(delta);
    this.syncSchemeDPoses(delta);
    this.groundDepthSorter?.update();
    this.toolSystem.syncBodyVisuals();
    // Minimap after visibility so explored tiles match this frame's field + occlusion.
    this.syncMinimapExploration();
    this.minimap.update(this.player.getPosition(), this.crystal ? this.player.getFacingAngle() : this.player.getFacing4(), delta);
    this.syncDetectionPulse(delta);
    this.syncDevPresentation();
    if (!this.commitRuntimeFrame()) return;
    this.updateNarration(delta);
    this.devRuntime?.afterUpdate(this.devElapsedMs);
    this.lastLightPlayerPresentation?.revealBody(this.visibility);
    this.worldSurface?.afterUpdate(this.devElapsedMs);
    this.frameCommit?.begin();
    if (this.debugPanel) this.updateDebugOverlay(delta);
  }

  /** Drifting fog participates in targeting. It must follow the saved simulation
   * time, including the same long-frame cap used by the world and the titan. */
  private updateVisibility(delta: number): void {
    const worldMs = this.nativeWorldPresentation && this.recovery ? this.devElapsedMs : undefined;
    this.visibility.update(this.player.getPosition(), this.player.getFacingAngle(), delta, !!this.crystal, worldMs);
  }

  /** Same optical input path for first presentation, cold recovery and live
   * frames. DEV projection is explicit; normal play reads real physiology. */
  private syncVisionState(): void {
    const visionPreview = import.meta.env.DEV ? this.devFixture?.readVisionPreview?.() : undefined;
    const presentation = visionPreview?.presentation ?? (this.productionLightEater ? 'light-eater' : 'legacy');
    this.visibility.setPresentation(presentation);
    if (visionPreview) {
      const projected = getAssimilationModulators(visionPreview.pollution, visionPreview.assimilation);
      this.visibility.setEdgeCorruption(projected.edgeCorruption);
      this.visibility.setScreenFlicker(projected.screenFlicker);
      this.chaosVisionScale = projected.radiusScale;
    }
    // P/A already own the two light-eater envelopes. Only external effects enter
    // this multiplier; applying chaosVisionScale again would double the penalty.
    const externalScale = this.hosts.getVolumeSightMult() * (this.productionLightEater ? this.defenseVisionScale : 1);
    this.visibility.setRadiusScale((presentation === 'light-eater' ? 1 : this.chaosVisionScale) * externalScale);
    this.updateFieldSight();
    if (presentation === 'light-eater') {
      const pollution = visionPreview?.pollution ?? this.chaos.getValue();
      const primary = this.chaos.getPrimary();
      // Only matching tissue supplies the cold signal. Foreign and untraceable
      // tissue cannot restore material detail through the old total-value path.
      const assimilation = visionPreview?.assimilation ??
        (primary ? (primary.relation === 'matched' ? primary.points : 0) : gameState.getAssimilation());
      const radii = this.physiologyVisionRadii;
      if (!visionPreview) {
        radii.warm = LIGHT_EATER_CLEAR_RADIUS * getAssimilationModulators(pollution, 0).radiusScale;
        radii.perception = LIGHT_EATER_CLEAR_RADIUS * this.chaos.getModulators().radiusScale;
      }
      // Refresh the anchor from the resolved body before sharing it with the
      // material lamp and observation mask (also fixes a stale first-frame lamp).
      this.lastLightPlayerPresentation?.syncPose();
      const position = this.player.getPosition();
      const shoulder = this.lastLightPlayerPresentation?.getLampPosition();
      this.visibility.setLightEaterState(pollution, assimilation,
        shoulder && Math.hypot(shoulder.x - position.x, shoulder.y - position.y) < 48 ? shoulder : position,
        visionPreview ? undefined : radii);
      const lamp = this.devRuntime?.worldMaterialLighting?.lights[0];
      if (lamp && lamp !== this.visionPreviewLamp) {
        if (this.visionPreviewLamp) {
          this.visionPreviewLamp.radius = this.visionPreviewLampRadius;
          this.visionPreviewLamp.intensity = this.visionPreviewLampIntensity;
        }
        this.visionPreviewLamp = lamp; this.visionPreviewLampRadius = lamp.radius;
        this.visionPreviewLampIntensity = lamp.intensity;
      }
      if (this.visionPreviewLamp) {
        this.visionPreviewLamp.radius = this.visibility.getLightEaterLampRadius();
        // Receiving-surface response: the lamp sprite stays lit while less
        // foreign light reaches terrain and actor materials as pollution grows.
        this.visionPreviewLamp.intensity = this.visionPreviewLampIntensity * lightEaterReceivedLight(pollution);
      }
    } else this.restoreVisionLamp();
  }

  private restoreVisionLamp(): void {
    if (this.visionPreviewLamp) {
      this.visionPreviewLamp.radius = this.visionPreviewLampRadius;
      this.visionPreviewLamp.intensity = this.visionPreviewLampIntensity;
    }
    this.visionPreviewLamp = null; this.visionPreviewLampRadius = 0; this.visionPreviewLampIntensity = 0;
  }

  /**
   * Accumulates tiles currently visible by the same queries the main view uses.
   * Writes into the minimap; does not expand VisibilitySystem.
   *
   * Wall cells are opaque, so a center sample never gets line of sight. If the
   * center is dark, sample 1px outside each edge (in the adjacent cell). A
   * visible wall face then lights the wall; a blocked neighbor does not.
   */
  private syncMinimapExploration(): void {
    const tileSize = this.formFloorGrid!.tileSize;
    const playerPos = this.player.getPosition();
    const playerTileX = Math.floor(playerPos.x / tileSize);
    const playerTileY = Math.floor(playerPos.y / tileSize);
    const range = Math.ceil(Math.max(GAME_CONSTANTS.VISIBILITY.RADIUS_FORWARD, this.visibility.getEffectiveRadius(0)) / tileSize) + 1;

    const yaw = this.player.getFacingAngle(), forwardX = Math.cos(yaw), forwardY = Math.sin(yaw);
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        const tileX = playerTileX + dx;
        const tileY = playerTileY + dy;
        const left = tileX * tileSize;
        const top = tileY * tileSize;
        const midX = left + tileSize * 0.5;
        const midY = top + tileSize * 0.5;
        if (this.crystal) {
          // The camera spans 69° vertically at 3:2. Keep immediate footing,
          // then only remember terrain swept by the horizontal field of view.
          const x = midX - playerPos.x, y = midY - playerPos.y;
          if (x*x + y*y > 32*32 && x*forwardX + y*forwardY < Math.abs(y*forwardX - x*forwardY) * .97) continue;
        }
        if (
          this.isMinimapSampleVisible(midX, midY) ||
          this.isMinimapSampleVisible(left - 1, midY) ||
          this.isMinimapSampleVisible(left + tileSize, midY) ||
          this.isMinimapSampleVisible(midX, top - 1) ||
          this.isMinimapSampleVisible(midX, top + tileSize)
        ) {
          this.minimap.markExplored(tileX, tileY);
        }
      }
    }
  }

  /**
   * Scene-layer translation only: AI and the rim pulse never import each other.
   * World positions become a 960×640 view box that tracks the camera, not Phaser HUD.
   */
  private syncDetectionPulse(deltaMs: number): void {
    const cam = this.cameras.main;
    const view = cam.worldView;
    const player = this.player.getPosition();
    const projectedPlayer = this.devWorldProjector ? { x: player.x, y: player.y } : player;
    this.devWorldProjector?.(player, projectedPlayer);
    this.detectionPulse.update(
      deltaMs,
      this.devWorldProjector ? { worldX: 0, worldY: 0, worldW: 960, worldH: 640 }
        : { worldX: view.x, worldY: view.y, worldW: view.width, worldH: view.height },
      projectedPlayer,
      this.ai.getEnemies().filter(enemy => !enemy.isTargetingLure?.()).map((enemy) => {
        const pos = enemy.getPosition();
        const projected = this.devWorldProjector ? { x: pos.x, y: pos.y } : pos;
        this.devWorldProjector?.(pos, projected);
        return {
          id: enemy.getId(),
          detection: enemy.getDetection(),
          state: enemy.getState(),
          worldX: projected.x,
          worldY: projected.y,
        };
      }),
    );
  }

  private isMinimapSampleVisible(x: number, y: number): boolean {
    const point = this.minimapVisibilityQuery;
    point.x = x;
    point.y = y;
    return this.visibility.getVisibilityAt(point) > 0;
  }

  /**
   * Forwards the events the AI reacts to. This indirection is the point: combat and the
   * AI never call each other, the scene translates between them (architecture
   * DEC-ARCH-002). Combat emits these; the AI only ever receives them.
   */
  private bindAIStimuli(): void {
    eventBus.on(GameEvent.ENEMY_DAMAGED, this.onEnemyDamaged);
    eventBus.on(GameEvent.ENEMY_KILLED, this.onEnemyKilled);
    eventBus.on(GameEvent.PLAYER_DIED, this.onRunEnded);
    eventBus.on(GameEvent.PLAYER_DAMAGED, this.onPlayerDamaged);
    eventBus.on(GameEvent.RIFT_EXIT_REACHED, this.onRunEnded);
    eventBus.on(GameEvent.RIFT_EXITED, this.onRunEnded);
    eventBus.on(GameEvent.RIFT_EXITED, this.onRiftExitedShowResult);
    eventBus.on(GameEvent.CHAOS_THRESHOLD_REACHED, this.onChaosThreshold);
    eventBus.on(GameEvent.CHAOS_CHANGED, this.onChaosChangedAudio);
    eventBus.on(GameEvent.ITEM_COLLECTED, this.onPickupAudio);
    eventBus.on(GameEvent.ITEM_USED, this.onUseAudio);
    eventBus.on(GameEvent.TOOL_USED, this.onUseAudio);
    eventBus.on(GameEvent.RIFT_EXIT_REACHED, this.onExitAudio);
    eventBus.on(GameEvent.CONTAMINANT_ACQUIRED, this.onContaminantAcquired);
    eventBus.on(GameEvent.TOOL_USED, this.onToolUsedForResult);
  }

  private bindAttackKey(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    // Captured so the browser does not scroll the page on space.
    const code = Phaser.Input.Keyboard.KeyCodes[GAME_CONSTANTS.COMBAT.ATTACK_KEY];
    this.attackKey = keyboard.addKey(code, true, false);
    this.attackPresses = 0;
    // Phaser clears JustDown on keyup. A tap must survive a whole press
    // and release between two draws, including on a slow GPU.
    this.attackKey.on('down', (_key: Phaser.Input.Keyboard.Key, e: KeyboardEvent) => {
      if (e.repeat || this.entryHeldKeys.has(code) || this.entryView.active || this.nativeEntryFence?.isActive()
        || inventoryPanel.isOpen() || pauseMenu.isOpen() || this.frameCommit?.isBlocked()) return;
      this.attackPresses = Math.min(3, this.attackPresses + 1);
    });
  }

  private bindExtractionKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const extractCode = Phaser.Input.Keyboard.KeyCodes[GAME_CONSTANTS.EXTRACTION.KEY];
    this.extractKey = keyboard.addKey(extractCode, true, false);
    const restartCode = Phaser.Input.Keyboard.KeyCodes[GAME_CONSTANTS.EXTRACTION.RESTART_KEY];
    this.restartKey = keyboard.addKey(restartCode, true, false);
    // Use event listener instead of polling in update() — works even when scene is paused
    keyboard.on('keydown-R', () => {
      this.requestRunReturn();
    });
  }

  /**
   * One key per active sortie slot (spec F29 for Q/F; the 3rd slot's G follows the same
   * "single source of truth" constant so it can never drift from what the loadout panel
   * displays). Bound dynamically off `getSortieActiveSlotCount()` rather than a fixed 2,
   * so growth_sortie_slot's 3rd active slot (Slice 5 T5) is actually usable in the rift,
   * not just equippable.
   */
  private bindToolKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const activeCount = contaminantSystem.getSortieActiveSlotCount();
    const keyNames = GAME_CONSTANTS.CONTAMINANT.SORTIE_ACTIVE_KEYS;
    const codes = Phaser.Input.Keyboard.KeyCodes;
    this.toolKeys = [];
    for (let i = 0; i < activeCount; i++) {
      const keyName = keyNames[i];
      if (!keyName) break; // ran out of assigned keys; report as a gap rather than guess
      this.toolKeys.push(keyboard.addKey(codes[keyName], true, false));
    }
  }

  private applyGroundSpeed() {
    const f = this.arsenal;
    if (!f) return;
    const ground = f.state.freeMs > 0 ? 1 : 1 - (1 - this.floorScale) * (1 - f.total().values.tread / 100);
    if (ground === 1) this.player.clearSpeedModifier('crystal_contact');
    else this.player.setSpeedModifier('crystal_contact', ground);
  }
  private updateGearMotion(restoring = false) {
    const f = this.arsenal;
    if (!f) return;
    const z = f.total();
    const { drag, veil, leak } = z.penalties;
    if (!restoring) f.report.initialCosts ??= { drag, veil, leak };
    f.signals.update(z, f.state.clock, restoring);
    this.player.setSpeedModifier('equipment', (1 + z.values.move / 100) * (1 - z.penalties.drag / 100));
    this.player.setBurdenSpeedFactor(getSurvivalAttributes(z).burdenSpeedFactor);
    this.applyGroundSpeed();
    for (const id of this.slowed)
      if (!f.target(id)?.left) {
        this.ai.clearEnemyControl(id, 'weapon:slow');
        this.slowed.delete(id);
      }
    for (const row of [...f.state.enemies]) {
      const enemy = this.ai.getEnemyById(row.id);
      if (!enemy) {
        f.forget(row.id);
        continue;
      }
      const state = enemy.getState();
      if (!restoring) f.patrol(row.id, state !== AIState.PATROL, state === AIState.PATROL);
      if (row.left > 0) {
        this.ai.setEnemyControl(row.id, 'weapon:slow', {
          movementGroup: 'heavy-zone',
          movementMultiplier: 1 - row.slow / 100,
        });
        this.slowed.add(row.id);
      }
    }
  }
  private readonly onPlayerDamaged = ({ amount, source }: { amount: number; source: string }): void => {
    this.frameCommit?.markChanged();
    if (this.arsenal && amount <= 0) return;
    const focus = this.crystal?.focus;
    if (focus) afterStateCommit(() => focus.feedback.push({ kind: 'incoming', damage: amount }));
    this.arsenal?.cancel();
    this.hitThisFrame = true;
    this.lastNarrationHitMs = this.narrationMs;
    this.atmosphereSchedule.interrupt();
    if (this.encounter.isAtmosphere()) this.encounter.clear();
    inventoryPanel.close();
    const player = this.player.getPosition();
    const attacker = this.ai.getEnemyById(source)?.getPosition();
    this.recordDevPresentationEvent('player-hit', 'player', source, amount, player, attacker);
    const origin = { ...player }, incoming = { ...(attacker ?? player) };
    this.devWorldProjector?.(player, origin);
    this.devWorldProjector?.(attacker ?? player, incoming);
    this.hud.showInjury(incoming.x - origin.x, incoming.y - origin.y);
  };

  private readonly onEnemyDamaged = ({ enemyId, amount, source }: { enemyId: string; amount: number; source?: string }): void => {
    this.frameCommit?.markChanged();
    const position = this.ai.getEnemyById(enemyId)?.getPosition()
      ?? (this.crystal ? this.hosts.getSubjects().find(host => host.id === enemyId)?.position : undefined);
    if (position) this.recordDevPresentationEvent('enemy-hit', enemyId, source ?? 'player', amount, position, this.player.getPosition());
    if (this.crystal && (this.combat.getResolvingStroke() || this.combat.getResolvingPlan())) this.hud.showContact();
    this.ai.reportDamage(enemyId, this.player.getPosition());
  };

  private salvageTier: SalvageTier = 'safe';

  private readonly onEnemyKilled = ({ enemyId, position }: { enemyId: string; position: Vector2 }): void => {
    this.frameCommit?.markChanged();
    const focus = this.crystal?.focus;
    if (focus?.lock.id === enemyId) afterStateCommit(() => focus.release());
    this.recordDevPresentationEvent('enemy-death', enemyId, 'player', 0, position, this.player.getPosition());
    this.destroySchemeDVisual(enemyId);
    const drop = this.ai.getLayer(enemyId) ? { ...position, layer: 1 as const } : position;
    this.ai.despawn(enemyId);
    this.sortieKillCount++;
    const run = inventoryStore.getRun();
    if (!this.crystal || !run?.dropPlan || run.status !== 'active') return;
    const key = killKey(this.salvageTier, this.sortieKillCount, enemyId);
    const item = killDrop(run, key);
    if (!item) return;
    const result = inventoryStore.revealBatch(key, [item], drop);
    if (!result.ok) afterStateCommit(() => showToastInline('未能保存掉落物。', { channel: 'field-loot' }));
    else if (item.kind === 'contaminant' || run.arsenalVersion !== 8) {
      afterStateCommit(() => {
        if (discernible(this.groundVisibility(drop)))
          showToastInline(`落下了${publicItemName(item)} · 靠近后按 E 拾取`, { channel: 'field-loot' });
      });
    }
  };

  /** A nearby object is also identifiable through its pickup prompt or the
   * open backpack. Farther away, the lit ground marker must be on screen. */
  private readonly groundGearVisible = (item: InventoryItem, firstLook = true): boolean => {
    if (item.location.kind !== 'ground') return false;
    const { position } = item.location;
    if (!discernible(this.groundVisibility(position))) return false;
    if (this.fieldInventory.canTake(item)) return true;
    if (inventoryPanel.isOpen()) return false;
    if (!this.crystal) return true;
    // Like TargetLock, use this tick's unshaken view. The renderer still
    // holds the previous frame's camera until after inventory is committed.
    const eye = this.player.getPosition(), yaw = this.player.getFacingAngle();
    const dx = position.x - eye.x, dy = position.y - eye.y;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const ahead = dx * cos + dy * sin, right = dy * cos - dx * sin;
    const level = Math.cos(this.crystal.pitch), rise = Math.sin(this.crystal.pitch);
    const surface = this.formFloorGrid?.surface;
    const height = GROUND_MARKER_HEIGHT - keeperEyeHeight
      + floorHeight(surface, position.x, position.y, position.layer)
      - floorHeight(surface, eye.x, eye.y, this.ai.getPlayerLayer());
    const depth = ahead * level + height * rise, up = height * level - ahead * rise;
    const edge = depth * HALF_VIEW_HEIGHT;
    if (depth <= .55 || Math.abs(right) > edge * groveAspect || Math.abs(up) > edge) return false;
    // Only a new entry in the discovery ledger needs a mesh test. Rechecking
    // its short-lived notice uses the view and light tests above.
    return !firstLook || !this.devRuntime?.dropObscured?.(eye, position);
  };

  private clearGroundNotice(): void {
    if (this.groundNoticeId) clearToastInline('gear-ground');
    this.groundNoticeId = undefined;
  }

  private showGearNotice({ item, rank, firstSight }: GearNotice): void {
    if (this.shutdownComplete || this.runController.isRunEnded()) return;
    const ground = item.location.kind === 'ground';
    if (ground && !this.groundGearVisible(item, false)) return;
    if (firstSight) {
      // A local UI cue, never the noise channel heard by enemies.
      audioManager.playSFX('sfx-gear-reveal-' + rank, {
        priority: 'low', volume: this.chaos.isChased() || this.wasSpotted ? .28 : .6,
      });
    }
    if (inventoryPanel.isOpen()) return;
    this.clearGroundNotice();
    if (ground) this.groundNoticeId = item.id;
    const weight = inventoryStore.getWeight(item);
    const nearby = ground && this.fieldInventory.canTake(item);
    const outcome = ground ? (nearby ? '留在脚边' : '落在地上') : '已收好';
    const missing = weight + inventoryStore.getCarryWeight() - inventoryStore.getCapacity();
    const detail = !ground ? firstUpgrade(item, inventoryStore.getGearHistory())
      : nearby && missing > 0 ? '按 B 整理，还需腾出 ' + (missing / 10).toFixed(1) + ' 负重' : undefined;
    showToastInline(revealName(item) + '　重 ' + (weight / 10).toFixed(1) + '　' + outcome, {
      channel: ground ? 'gear-ground' : 'field-loot', durationMs: detail ? 3300 : 1900,
      mark: firstSight ? gearMark(rank) : undefined, detail,
    });
  }

  private readonly onContaminantAcquired = ({ contaminant }: { contaminant: Contaminant }): void => {
    this.sortieAcquired.push({ type: contaminant.type, rarity: contaminant.rarity, publicName: projectItemForPlayer(contaminant).name });
  };

  /** Passive tools (碎影/消声步/寄生引流) have no button - this is the only place
   *  their trigger count is captured for the result panel's "被动触发" line (S10). */
  private readonly onToolUsedForResult = ({ toolType }: { toolType: ContaminantType }): void => {
    if (toolType === 'catalog' || CONTAMINANT_DATA[toolType]?.toolType !== 'passive') return;
    this.sortiePassiveTriggers.set(toolType, (this.sortiePassiveTriggers.get(toolType) ?? 0) + 1);
  };

  private readonly onRiftExitedShowResult = (payload: { kindlingGained: number; survived: boolean }): void => {
    // The receipt now owns the final search and pickup changes. Save errors
    // are independent and must stay visible until resolved.
    clearToastInline('field-loot');
    clearToastInline('pickup');
    this.clearGroundNotice();
    riftResultPanel.show({
      survived: payload.survived,
      returnLabel: this.devFixture?.returnLabel,
      gearReport:inventoryStore.getRun()?.gearReport,
      belongings:inventoryStore.getRun()?.belongings,
      abandoned: inventoryStore.getRun()?.outcome === 'abandon',
      kindlingGained: payload.kindlingGained,
      killCount: this.sortieKillCount,
      peakChaos: this.chaos.getPeak(),
      elapsedMs: this.runController.getElapsedMs(),
      acquired: (inventoryStore.getRun()?.returnedIds ?? []).flatMap(id => {
        const item = inventoryStore.getItem(id);
        return item?.kind === 'contaminant' ? [{ type: item.contaminant.type, rarity: item.contaminant.rarity, quality: item.contaminant.quality, publicName: projectItemForPlayer(item.contaminant).name, icon: outfitIcon(outfitModelId(item)) }] : [];
      }),
      equipment: (inventoryStore.getRun()?.returnedIds ?? []).flatMap(id => {
        const item = inventoryStore.getItem(id);
        if (!item || item.kind === 'contaminant') return [];
        const view = projectInventoryItem(item, 'catalog');
        return [{ name: view.name, icon: view.icon, qualityRank: view.qualityRank }];
      }),
      passiveTriggers: this.sortiePassiveTriggers,
      passiveCompanions: projectRunPassiveReceipts(inventoryStore.getRun()?.passiveReceipts),
    }, () => this.requestRunReturn());
  };

  /**
   * Death and extraction both end the run: everyone stands down and combat stops
   * accepting input or dealing damage. Combat disables itself on death as well; the two
   * are deliberately redundant, because a run that ends any other way still has to clear
   * the enemies mid-windup and the player's swing slow.
   */
  private readonly onRunEnded = (): void => {
    this.crystal?.release();
    this.clearNarration();
    const freeze = this.devFixture?.freezeAfterEnd === true;
    if (freeze && this.endFrozen) return;
    inventoryPanel.close();
    this.ai.onPlayerLost();
    this.combat.setEnabled(false);
    if (freeze) {
      this.endFrozen = true;
      // An abandon during entry inherits its pause. Ending the entry must never
      // resume an already terminal world, even when RIFT_EXITED arrives again.
      if (this.entryOwnsPhysicsPause) {
        this.entryOwnsPhysicsPause = false;
        this.endOwnsPhysicsPause = true;
      }
      this.endEntryGate();
      this.entryFrameFrozen = false;
      for (const enemy of this.ai.getEnemies()) if (enemy instanceof Enemy) enemy.setVelocity(0, 0);
      if (!this.physics.world.isPaused) {
        this.endOwnsPhysicsPause = true;
        this.physics.world.pause();
      }
    }
  };

  private readonly onChaosThreshold = ({ level }: { level: 1 | 2 | 3 }): void => {
    if (commitEffects.defer(() => this.onChaosThreshold({ level }))) return;
    // One committed frame may cross several levels. Publish only its highest
    // level, after visibility and the frame transaction have both settled.
    this.pendingNarrationThreshold = Math.max(this.pendingNarrationThreshold, level) as 1 | 2 | 3;
  };

  private clearNarration(): void {
    this.encounter.clear(); this.pendingNarrationThreshold = 0;
    this.thresholdOverlay?.remove(); this.thresholdOverlay = null;
    this.thresholdUntilMs = 0; this.thresholdLevel = 0;
  }

  private readonly onNarrationPause = (): void => {
    this.crystal?.release();
    this.encounter.setHidden(true);
    if (this.thresholdOverlay) this.thresholdOverlay.style.visibility = 'hidden';
  };

  private readonly onNarrationResume = (): void => {
    this.encounter.setHidden(false);
    if (this.thresholdOverlay) this.thresholdOverlay.style.visibility = '';
  };

  private updateNarration(deltaMs: number): void {
    // An art plate must not consume the real narration history in localStorage.
    if (import.meta.env.DEV && this.devFixture?.visionArtStudy) return;
    if (this.runController.isRunEnded()) { this.clearNarration(); return; }
    const step = Number.isFinite(deltaMs) ? Math.max(0, deltaMs) : 0;
    this.narrationMs += step; this.encounter.advance(step);
    const panelBusy = inventoryPanel.isOpen() || riftResultPanel.isOpen() || pauseMenu.isOpen()
      || !!document.getElementById('inventory-settlement-retry') || this.entryView.active;
    if (panelBusy) this.clearNarration();
    // The priority window belongs to the threshold event, not its optional DOM
    // flash. Light-eater communicates contamination through its continuous field.
    if (this.narrationMs >= this.thresholdUntilMs) {
      this.thresholdLevel = 0; this.thresholdUntilMs = 0;
      this.thresholdOverlay?.remove(); this.thresholdOverlay = null;
    }
    const legacyFlash = this.visibility.getPresentation() !== 'light-eater';
    if (!legacyFlash) { this.thresholdOverlay?.remove(); this.thresholdOverlay = null; }
    if (this.pendingNarrationThreshold && !panelBusy) {
      const level = this.pendingNarrationThreshold; this.pendingNarrationThreshold = 0;
      // A lower event cannot replace a higher warning still on screen.
      if (level >= this.thresholdLevel) {
        this.thresholdLevel = level; this.thresholdUntilMs = this.narrationMs + 3_000;
        this.atmosphereSchedule.interrupt();
        this.encounter.showThreshold(pickAtmosphere(`chaos.${level}` as AtmospherePool));
        audioManager.playSFX('sfx-shared-chaos-threshold');
        this.thresholdOverlay?.remove(); this.thresholdOverlay = null;
        if (legacyFlash) {
          const overlay = document.createElement('div'); overlay.className = 'chaos-threshold-overlay';
          overlay.style.cssText = 'position:absolute;inset:0;z-index:38;pointer-events:none';
          overlay.dataset.level = String(level);
          getDomUiRoot().appendChild(overlay); this.thresholdOverlay = overlay;
        }
      }
    }
    const thresholdActive = this.narrationMs < this.thresholdUntilMs;
    if (this.thresholdOverlay) {
      const remaining = this.thresholdUntilMs - this.narrationMs;
      this.thresholdOverlay.style.opacity = String(Math.max(0, Math.min(1, (3_000 - remaining) / 500, remaining / 500)));
    }
    const player = this.player.getPosition(), tileSize = this.hostFloorGrid!.tileSize;
    const col = Math.floor(player.x / tileSize), row = Math.floor(player.y / tileSize);
    const enemies = this.ai.getEnemies();
    const subjects: EncounterSubject[] = [
      ...enemies.map(enemy => ({ id: enemy.getId(), form: enemy.getForm(), identifiable: discernible(this.visibilityOnLayer(enemy.getPosition(), this.ai.getLayer(enemy.getId()))) })),
      ...this.hosts.getSubjects().map(subject => ({ id: subject.id, form: subject.form, identifiable: this.hosts.isIdentifiable(subject.id, col, row) })),
    ];
    const identified = this.encounter.tick(subjects, panelBusy || thresholdActive);
    if (identified) this.atmosphereSchedule.interrupt();
    const threatened = subjects.some(subject => subject.identifiable) || enemies.some(enemy => enemy.getDetection() > 0
      || [AIState.SUSPICIOUS, AIState.ALERT, AIState.CHASE].includes(enemy.getState()));
    const quiet = !panelBusy && !thresholdActive && !threatened && this.narrationMs - this.lastNarrationHitMs >= 10_000
      && this.search.getChannelProgress01() === null && !this.extraction.canExtract()
      && !this.extractKey?.isDown && !this.attackKey?.isDown && !this.toolKeys.some(key => key.isDown);
    if (!quiet && this.encounter.isAtmosphere()) this.encounter.clear();
    const cue = this.atmosphereSchedule.tick(step, quiet, !this.encounter.isBusy());
    if (cue) this.encounter.showAtmosphere(pickAtmosphere(`rift.${cue}.${this.narrationWorld}` as AtmospherePool));
  }

  /** The single line that turns combat's noise policy into an AI stimulus. */
  private readonly reportNoise = (
    pos: Readonly<Vector2>,
    radius: number,
    level: NoiseLevel
  ): void => {
    if (this.toolSystem.isActionSilenced()) return;
    this.ai.reportNoise(pos, radius, level);
    this.hosts.reportNoise(pos, radius);
  };

  /** Body.reset starts at the texture's top-left; it does not apply the collider
   * offset until the next preUpdate. Native relocation must be valid this frame,
   * including intermediate dash contacts and the immediate saved snapshot. */
  private resetPlayerBody(body: Phaser.Physics.Arcade.Body, x: number, y: number): void {
    const surface = this.formFloorGrid?.surface;
    if (surface) {
      const next = surfaceLayerStep(surface, body.center, {x, y}, this.ai.getPlayerLayer());
      if (next < 0) throw new Error('技能落点越过了高架侧面或没有支撑。');
      this.ai.setPlayerLayer(next);
    }
    body.reset(x, y);
    if (!this.nativeBody) return;
    body.updateFromGameObject();
    body.prev.copy(body.position); body.prevFrame.copy(body.position);
    body.updateCenter();
  }

  /** Work in body-centre space, convert back to the unchanged character's sprite origin. */
  private sweepPlayerDash(target: Readonly<Vector2>): Vector2 {
    const sprite = this.player.getSprite(), body = sprite.body as Phaser.Physics.Arcade.Body;
    const grid = this.formFloorGrid!;
    const offset = grid.surface ? {x:0, y:0} : { x: body.center.x - sprite.x, y: body.center.y - sprite.y };
    const landing = sweepGroundDash({ origin: body.center, destination: { x: target.x + offset.x, y: target.y + offset.y },
      grid, bodyHalfWidth: body.halfWidth, bodyHalfHeight: body.halfHeight, bodyQueries: this.nativeBody ?? undefined,
      isVisible: point => {
        const next = grid.surface ? surfaceLayerStep(grid.surface, body.center, point, this.ai.getPlayerLayer()) : 0;
        return next >= 0 && this.visibilityOnLayer(point, next) > 0;
      },
      bodies: this.ai.getEnemies().flatMap(enemy => {
        if (!(enemy instanceof Enemy) || !this.combat.isEnemyAlive(enemy.getId())) return [];
        if (grid.surface && surfaceLayerStep(grid.surface, body.center, enemy.getPosition(), this.ai.getPlayerLayer()) !== this.ai.getLayer(enemy.getId())) return [];
        const enemyBody = enemy.getSprite().body as Phaser.Physics.Arcade.Body | null;
        return enemyBody?.enable ? [{ position: enemyBody.center, halfWidth: enemyBody.halfWidth, halfHeight: enemyBody.halfHeight }] : [];
      }),
    });
    return { x: landing.x - offset.x, y: landing.y - offset.y };
  }

  private advancePlayerDash(target: Readonly<Vector2>, dtMs: number): boolean {
    const origin = { ...this.player.getPosition() }, landing = this.sweepPlayerDash(target);
    const distance = Math.hypot(landing.x - origin.x, landing.y - origin.y);
    const steps = Math.max(1, Math.ceil(distance / 4), Math.ceil(dtMs / 16));
    const body = this.player.getSprite().body as Phaser.Physics.Arcade.Body;
    for (let step = 1; step <= steps; step++) {
      if (this.runController.isRunEnded()) return false;
      const fraction = step / steps;
      this.resetPlayerBody(body, origin.x + (landing.x - origin.x) * fraction, origin.y + (landing.y - origin.y) * fraction);
      this.player.postUpdate();
      // Contact, attacks, acoustics and contamination observe every traversed segment.
      this.updateEnemies(dtMs / steps, true);
      this.combat.update(dtMs / steps);
      this.hosts.update(dtMs / steps, this.player.getPosition(), true, this.player.getFacingAngle());
      this.dashHazardElapsedMs += dtMs / steps;
    }
    return Math.hypot(landing.x - target.x, landing.y - target.y) < .01;
  }

  private startRiftAudio(enterCue = true): void {
    audioManager.playBGM('bgm-rift-base-drone', 3.5);
    audioManager.setLayerVolume('base', 0.4, 0);
    if (enterCue) audioManager.playSFX('sfx-rift-enter');
    if (this.chaos.getValue() <= 25) {
      audioManager.playAmbient(this.devFixture?.atmosphereKey ?? 'amb-rift-alien-atmosphere');
    }
  }

  private stepKey(): string {
    const material = this.devFixture?.footstepMaterial ?? RIFT_FRAGMENT_DATA[this.layoutDebug.fragmentTypeId]?.surfaceMaterial ?? 'soil';
    if (material === 'metal') return 'sfx-shared-player-step-metal';
    if (material === 'soil' || material === 'wood') return 'sfx-shared-player-step-organic';
    return 'sfx-shared-player-step-crystal';
  }

  private syncRiftAudio(): void {
    const now = this.time.now;
    const playerPos = this.player.getPosition();
    if ((this.player.isMoving() || this.toolSystem.isGroundDashing()) && !this.toolSystem.isActionSilenced() && now - this.lastStepAt >= 400) {
      this.lastStepAt = now;
      audioManager.playSFX(this.stepKey(), { priority: 'low' });
    }

    const value = this.chaos.getValue();
    const tension = value > 25 ? 0.4 * clamp((value - 25) / 75, 0, 1) : 0;
    const enemies = this.ai.getEnemies();
    const spotted = enemies.some((enemy) => {
      const state = enemy.getState();
      return !enemy.isTargetingLure?.() && (state === AIState.ALERT || state === AIState.CHASE);
    });
    const chaosThreat = value > 60 ? 0.5 * clamp((value - 60) / 40, 0, 1) : 0;
    const threat = spotted ? Math.max(0.5, chaosThreat) : chaosThreat;

    let prox = 0;
    const nodes = this.search.getRemainingContaminantPositions();
    if (nodes.length > 0) {
      let best = Infinity;
      for (const node of nodes) {
        const d = Math.hypot(node.x - playerPos.x, node.y - playerPos.y) / GAME_CONSTANTS.TILE_SIZE;
        if (d < best) best = d;
      }
      if (best <= 3) prox = 0.3;
      else if (best < 6) prox = 0.3 * (1 - (best - 3) / 3);
    }

    audioManager.setLayerVolume('base', 0.4, 0);
    audioManager.setLayerVolume('tension', tension, 1);
    audioManager.setLayerVolume('threat', threat, spotted ? 0.5 : 1);
    audioManager.setLayerVolume('proximity', prox, 1);

    if (tension > 0.05) {
      if (!this.atmosphereHeldOff) {
        audioManager.stopAmbient(this.devFixture?.atmosphereKey ?? 'amb-rift-alien-atmosphere', 0.4);
        this.atmosphereHeldOff = true;
      }
      this.atmosphereRestoreAt = 0;
    } else if (this.atmosphereHeldOff) {
      if (this.atmosphereRestoreAt === 0) this.atmosphereRestoreAt = now + 1000;
      if (now >= this.atmosphereRestoreAt) {
        audioManager.playAmbient(this.devFixture?.atmosphereKey ?? 'amb-rift-alien-atmosphere', 1);
        this.atmosphereHeldOff = false;
        this.atmosphereRestoreAt = 0;
      }
    }

    if (spotted && !this.wasSpotted) audioManager.duckAmbientGroup();
    this.wasSpotted = spotted;
    this.syncEnemyLoops(playerPos);
  }

  private syncEnemyLoops(playerPos: Readonly<Vector2>): void {
    const enemies = this.ai.getEnemies();
    const rewriter = enemies.find((enemy) => enemy.getRole() === 'rewriter');
    if (rewriter) {
      const chasing = rewriter.getState() === AIState.CHASE;
      audioManager.playSpatialSFX(
        chasing ? 'sfx-rift-enemy-chase' : 'sfx-rift-enemy-overwriter-hum',
        rewriter.getPosition(),
        playerPos,
        { loop: true, instanceId: 'slot-r' },
      );
    } else {
      audioManager.stopLoop('slot-r');
    }

    const infiltrators = enemies.filter((enemy) => enemy.getRole() === 'infiltrator');
    if (infiltrators.length === 0) {
      audioManager.stopLoop('slot-i');
      return;
    }
    const chasing = infiltrators.filter((enemy) => enemy.getState() === AIState.CHASE);
    const pool = chasing.length > 0 ? chasing : infiltrators;
    let nearest = pool[0]!;
    let best = Infinity;
    for (const enemy of pool) {
      const pos = enemy.getPosition();
      const d = Math.hypot(pos.x - playerPos.x, pos.y - playerPos.y);
      if (d < best) {
        best = d;
        nearest = enemy;
      }
    }
    audioManager.playSpatialSFX(
      chasing.length > 0 ? 'sfx-rift-enemy-chase' : 'sfx-rift-enemy-idle',
      nearest.getPosition(),
      playerPos,
      { loop: true, instanceId: 'slot-i' },
    );
  }

  private readonly onAiCue = (enemyId: string, cue: AICueId): void => {
    if (cue === 'ai.cue.suspicious') return;
    const enemy = this.ai.getEnemyById(enemyId);
    if (!enemy) return;
    const playerPos = this.player.getPosition();
    if (cue === 'ai.cue.pounce' || cue === 'ai.cue.rally') {
      const key = cue === 'ai.cue.pounce' ? 'sfx-rift-enemy-pounce' : 'sfx-rift-enemy-rally';
      audioManager.playSpatialSFX(key, enemy.getPosition(), playerPos);
    } else if (cue === 'ai.cue.alert') {
      audioManager.playSpatialSFX('sfx-rift-enemy-alert', enemy.getPosition(), playerPos);
    }
    // chase / lost: looping slots are driven every frame by syncEnemyLoops
  };

  private readonly onCombatCue = (cue: CombatCueId, pos: Readonly<Vector2>, plan?: AttackPlan): void => {
    if (this.devRuntime?.handleCombatCue?.(cue, pos)) return;
    const playerPos = this.player.getPosition();
    if (plan?.combo && (cue === 'combat.cue.swing' || cue === 'combat.cue.hit')) {
      const { index, rate } = plan.combo;
      const sound = strikeSound(plan.base, index, rate);
      if (cue === 'combat.cue.swing') {
        if (!this.toolSystem.isActionSilenced()) audioManager.playSFX(sound.air, sound.swing);
      } else {
        // One spatial voice per paid strike, even for a crowd.
        audioManager.playSpatialSFX(sound.hit, pos, playerPos, sound.contact);
      }
      return;
    }
    if (cue === 'combat.cue.swing' && !this.toolSystem.isActionSilenced()) audioManager.playSFX('sfx-shared-player-attack');
    else if (cue === 'combat.cue.hit') audioManager.playSpatialSFX('sfx-rift-enemy-hit', pos, playerPos);
    else if (cue === 'combat.cue.enemyDeath') audioManager.playSpatialSFX('sfx-rift-enemy-die', pos, playerPos);
    else if (cue === 'combat.cue.enemyWindup') audioManager.playSpatialSFX('sfx-rift-enemy-alert', pos, playerPos);
    else if (cue === 'combat.cue.playerHurt') audioManager.playSFX('sfx-shared-player-hurt');
  };

  private readonly onChaosChangedAudio = ({ delta }: { delta: number }): void => {
    if (delta > 0) audioManager.playSFX('sfx-shared-chaos-tick', { volume: 0.15, priority: 'low' });
  };

  private readonly onPickupAudio = (): void => {
    audioManager.playSFX('sfx-shared-player-pickup');
  };

  private readonly onUseAudio = (): void => {
    audioManager.playSFX('sfx-shared-player-use-item');
  };

  private readonly onExitAudio = (): void => {
    audioManager.playSFX('sfx-rift-exit');
  };

  /** Bound once so injecting it into the AI system allocates nothing per frame. */
  private readonly visibilityOnLayer = (point: Readonly<Vector2>, layer = 0, targetHeight = keeperEyeHeight): number => {
    const surface = this.formFloorGrid?.surface;
    if (!surface) return this.visibilityAt(point);
    const light = this.visibility.getUnoccludedVisibilityAt(point);
    return light > 0 && surfaceRay(surface, this.player.getPosition(), point,
      this.ai.getPlayerLayer(), layer, keeperEyeHeight, targetHeight) ? light : 0;
  };

  private readonly groundVisibility = (point: Readonly<Vector2> & {layer?: number}): number =>
    this.visibilityOnLayer(point, point.layer ?? 0, GROUND_MARKER_HEIGHT);

  private readonly visibilityAt = (point: Readonly<Vector2>): number =>
    this.visibility.getVisibilityAt(point);

  /** Share one field multiplier across sight queries, lamp, map memory,
   * target lock and fog. The pollution/assimilation radii already account
   * for personal exposure, so grade is applied just once, alongside gear. */
  private updateFieldSight(): void {
    this.visibility.setAbilityRadiusMultiplier(
      this.fieldSightScale * this.toolSystem.getVisionRadiusMultiplier() *
        (1 + getSurvivalAttributes(this.arsenal?.total()).sightPercent / 100),
    );
  }

  /** Wired as the chaos system's onModulate callback. */
  private readonly applyChaosModulators = (mods: ChaosModulators): void => {
    // Dense fog masks both sides of an approach. The field affects passive
    // recognition, never an explicit noise, damage, or an established chase.
    const primary = this.chaos.getPrimary();
    const adaptation = primary?.perceptionFactor ??
      (this.chaos.isAssimilationEnabled() ? assimilationHostilityMultiplier(gameState.getAssimilation()) : 1);
    this.ai.setPlayerRecognitionRangeMultiplier(patrolRecognitionScale(this.fieldSightScale, adaptation), primary);
    this.combat.setPrimaryAssimilation(primary);
    this.titan?.setFriendly(primary?.friendly ?? false);
    this.chaosVisionScale = mods.radiusScale;
    this.visibility.setRadiusScale((this.productionLightEater ? this.defenseVisionScale : mods.radiusScale) * this.hosts.getVolumeSightMult());
    this.updateFieldSight();
    this.visibility.setEdgeCorruption(mods.edgeCorruption);
    this.visibility.setScreenFlicker(mods.screenFlicker);
    this.player.setSpeedModifier('chaos', mods.speedMult);
  };

  /**
   * Consume and apply pending side effects from defense engine.
   * These modify the sortie's starting conditions (chaos, speed, vision, etc.).
   */
  private applyPendingSideEffects(): void {
    const effects = gameState.consumePendingSideEffects();
    if (effects.length === 0) return;

    for (const effect of effects) {
      this.applySingleSideEffect(effect);
    }

    // Channel B: one toast per residue, queued (max 2 visible).
    this.showSideEffectToasts(effects);
    this.defenseHudEffects = this.buildActiveEffectLines(effects);
    this.syncHudActiveEffects();
  }

  /** Turns sortie-duration side effects into HUD status lines. Instant/one-shot
   *  effects (initial_chaos, module_swap, purification-phase-only effects) have
   *  nothing ongoing to show and are intentionally omitted. */
  private buildActiveEffectLines(effects: PendingSideEffect[]): ActiveEffectInfo[] {
    const lines: ActiveEffectInfo[] = [];
    for (const e of effects) {
      switch (e.type) {
        case 'chaos_rate_mult':
          if (e.durationMs) {
            lines.push({ label: `污染累积速度 ${formatChaosMultDelta(e.value)}`, remainingMs: e.durationMs });
          }
          break;
        case 'vision_reduction':
          lines.push({ label: `视距缩短 ${Math.round(e.value * 100)}%` });
          break;
        case 'speed_reduction':
          lines.push({ label: `移速 -${Math.round(e.value * 100)}%` });
          break;
        case 'proximity_sense_boost':
          lines.push({ label: `敌人听觉范围 +${Math.round(e.value * 100)}%` });
          break;
        default:
          break; // initial_chaos / module_swap / purification-phase-only: no ongoing state
      }
    }
    return lines;
  }

  private tickDefenseHudEffects(deltaMs: number): void {
    if (this.defenseHudEffects.length === 0) return;
    for (const e of this.defenseHudEffects) {
      if (e.remainingMs === undefined) continue;
      e.remainingMs -= deltaMs;
    }
    this.defenseHudEffects = this.defenseHudEffects.filter(
      (e) => e.remainingMs === undefined || e.remainingMs > 0,
    );
  }

  private lastToolResistanceBonus = 0;
  private lastInventoryFire = 0;
  private readonly refreshInventoryPhysiology = (): void => {
    this.hud.refreshFieldConditions();
    inventoryPanel.refreshPhysiology();
  };
  private readonly refreshInventorySnapshot = (): void => { inventoryPanel.update(); };
  private syncHudActiveEffects(): void {
    const resistanceBonus = this.toolSystem.getPollutionResistanceBonus();
    const fire = this.arsenal?.state.fire ?? 0;
    if (resistanceBonus !== this.lastToolResistanceBonus || fire !== this.lastInventoryFire) {
      this.lastToolResistanceBonus = resistanceBonus;
      this.lastInventoryFire = fire;
      if (inventoryPanel.isOpen()) afterStateCommit(this.refreshInventorySnapshot);
    }
    afterStateCommit(this.refreshInventoryPhysiology);
    const toolLines: ActiveEffectInfo[] = this.toolSystem.getActiveTimedEffects().map((e) => ({
      label: e.type === 'siphon' ? `抗污 +${resistanceBonus}` : e.type === 'expand' ? '身体归位' : e.type === 'abyss' ? '附近旧影 · 非实时' : getToolName(e.type),
      remainingMs: e.remainingMs,
    }));
    const baseResistance = getSurvivalAttributes(this.arsenal?.total()).resistancePercent;
    const catalogLines = this.toolSystem.getActiveCatalogEffects().map(effect => {
      const otherSources = baseResistance + resistanceBonus - (effect.resistanceBonus ?? 0);
      const effectiveGain = sumPollutionResistance([baseResistance, resistanceBonus]) - sumPollutionResistance([otherSources]);
      return { label: CATALOG_ITEMS[effect.definitionId]!.name, remainingMs: effect.remainingMs,
        ...(effect.resistanceBonus !== undefined ? { value: `抗污 +${effectiveGain}` } : {}) };
    });
    const state = this.arsenal?.state;
    if (state?.shield)
      catalogLines.push({ label: '代伤', value: state.shield + ' 点', remainingMs: state.protectionMs });
    if (state?.freeMs) catalogLines.push({ label: '脱缚', value: '地面减速无效', remainingMs: state.freeMs });
    this.hud.setActiveEffects([...this.defenseHudEffects, ...toolLines, ...catalogLines]);
  }

  /** Show a Channel-B toast (ui-art-overhaul.md §A4, C6 shared primitive) disclosing
   *  defense side effects carried into this sortie. */
  private showSideEffectToasts(effects: PendingSideEffect[]): void {
    // Shared with impact-result-panel.ts (Slice 5.5 D5/V8) so the two "what did
    // this side effect do" mappings can never drift apart. This site keeps its own
    // source name so players can trace the effect back to its offering.
    const describeEffect = (e: PendingSideEffect): string | null => {
      const body = describeSideEffectBody(e);
      if (!body) return null;
      const sourceName = e.source ? getDefenseName(e.source as ContaminantType) : '未知';
      return `供奉「${sourceName}」　${body}`;
    };

    const messages = effects.map(describeEffect).filter((m): m is string => m !== null);
    if (messages.length === 0) return;

    for (const message of messages) showToastInline(message, { color: 'var(--rust)', durationMs: 2800 });
  }

  private applySingleSideEffect(effect: PendingSideEffect): void {
    switch (effect.type) {
      case 'initial_chaos':
        // Already written into ChaosSystem.startingValue (rule 31a). Toast still fires.
        break;
      case 'chaos_rate_mult':
        // Multiply chaos rate for a duration
        if (effect.duration === 'timed' && effect.durationMs) {
          this.chaos.setTemporaryRateMult(effect.value, effect.durationMs);
        }
        break;
      case 'speed_reduction':
        // Reduce player speed for the sortie
        this.player.setSpeedModifier('defense_side_effect', 1.0 - effect.value);
        break;
      case 'vision_reduction':
        if (this.productionLightEater) {
          this.defenseVisionScale = reduceSight(this.defenseVisionScale, effect.value);
          this.recoveryConditions = { ...this.recoveryConditions, visionMultiplier: this.defenseVisionScale };
          this.visibility.setRadiusScale(this.defenseVisionScale * this.hosts.getVolumeSightMult());
        } else {
          // Historical protocol retains its original one-shot modulation.
          this.visibility.setRadiusScale(1.0 - effect.value);
        }
        break;
      case 'proximity_sense_boost':
        // muffle's *defense*-slot side effect (next sortie's enemies hear better) -
        // distinct from muffle's tool-slot passive (`AISystem.setHearingSuppressed()`,
        // wired by the T7 rewire). `effect.value` is the fractional boost (0.15 = +15%),
        // so the multiplier handed to AISystem is `1 + value`.
        this.ai.setHearingRangeMultiplier(1.0 + effect.value);
        break;
      case 'repair_efficiency':
      case 'upgrade_discount':
      case 'storage_halved':
        // These are purification-phase effects, not sortie effects. No-op here.
        break;
      case 'module_swap':
        // Already applied directly to GameState at impact-resolution time (DEC-031,
        // see impact-system.ts) so it takes effect before getSortieModifiers() is read
        // at the purification→rift transition. This case exists only to drive the toast.
        break;
    }
  }

  /**
   * Draws navigation landmarks as simple coloured geometric marks onto a single
   * static Graphics object. Drawn once at create, never updated.
   */
  private createLandmarkDecals(landmarks: readonly LandmarkDef[], tileSize: number): void {
    const g = this.add.graphics();
    g.setDepth(2); // Above surface (0), below trail (5)
    this.landmarkGraphics = g;

    for (const lm of landmarks) {
      const cx = lm.col * tileSize + tileSize * 0.5;
      const cy = lm.row * tileSize + tileSize * 0.5;

      switch (lm.style) {
        case 'pool': {
          // Deep purple ellipse spanning 2x1 tiles
          g.fillStyle(0x2a0e3d, 0.55);
          g.fillEllipse(cx + tileSize * 0.5, cy, tileSize * 1.8, tileSize * 0.7);
          break;
        }
        case 'scratches': {
          // Three parallel diagonal lines, dark red
          g.lineStyle(1.5, 0x5c1a1a, 0.6);
          for (let i = -1; i <= 1; i++) {
            const offsetX = i * 6;
            g.beginPath();
            g.moveTo(cx + offsetX - 8, cy - 10);
            g.lineTo(cx + offsetX + 8, cy + 10);
            g.strokePath();
          }
          break;
        }
        case 'rubble': {
          // Scattered small grey squares
          g.fillStyle(0x4a4a4a, 0.5);
          const offsets = [
            [-8, -6], [4, -9], [10, -2], [-5, 5], [7, 8], [-10, 1], [2, -1],
          ];
          for (const [ox, oy] of offsets) {
            const size = 3 + Math.abs((ox! + oy!) % 3);
            g.fillRect(cx + ox! - size * 0.5, cy + oy! - size * 0.5, size, size);
          }
          break;
        }
        case 'crack': {
          // A single glowing green crack line
          g.lineStyle(1.5, 0x2dcc70, 0.65);
          g.beginPath();
          g.moveTo(cx - 12, cy - 2);
          g.lineTo(cx - 4, cy + 5);
          g.lineTo(cx + 3, cy - 3);
          g.lineTo(cx + 11, cy + 1);
          g.strokePath();
          break;
        }
        case 'scorch': {
          // Black radial burn mark
          g.fillStyle(0x0a0a0a, 0.5);
          g.fillCircle(cx, cy, 8);
          g.lineStyle(1, 0x1a1a1a, 0.4);
          for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
            g.beginPath();
            g.moveTo(cx + Math.cos(angle) * 5, cy + Math.sin(angle) * 5);
            g.lineTo(cx + Math.cos(angle) * 13, cy + Math.sin(angle) * 13);
            g.strokePath();
          }
          break;
        }
        case 'crystals': {
          // Teal small triangle cluster
          g.fillStyle(0x1aad96, 0.55);
          const triangles = [
            [0, -8, -4, -2, 4, -2],
            [6, -4, 3, 3, 9, 3],
            [-6, -1, -9, 6, -3, 6],
            [1, 4, -2, 10, 4, 10],
          ];
          for (const t of triangles) {
            g.beginPath();
            g.moveTo(cx + t[0]!, cy + t[1]!);
            g.lineTo(cx + t[2]!, cy + t[3]!);
            g.lineTo(cx + t[4]!, cy + t[5]!);
            g.closePath();
            g.fillPath();
          }
          break;
        }
        case 'bloodtrail': {
          // Dark red drag line
          g.lineStyle(2.5, 0x4a1010, 0.55);
          g.beginPath();
          g.moveTo(cx - 14, cy - 1);
          g.lineTo(cx - 6, cy + 3);
          g.lineTo(cx + 2, cy - 1);
          g.lineTo(cx + 10, cy + 2);
          g.lineTo(cx + 14, cy);
          g.strokePath();
          // Small droplets
          g.fillStyle(0x4a1010, 0.4);
          g.fillCircle(cx - 10, cy + 6, 1.5);
          g.fillCircle(cx + 5, cy + 5, 1.2);
          break;
        }
        case 'rune': {
          // Pale white geometric pattern
          g.lineStyle(1, 0xcccccc, 0.4);
          // Outer diamond
          g.beginPath();
          g.moveTo(cx, cy - 10);
          g.lineTo(cx + 8, cy);
          g.lineTo(cx, cy + 10);
          g.lineTo(cx - 8, cy);
          g.closePath();
          g.strokePath();
          // Inner cross
          g.beginPath();
          g.moveTo(cx - 4, cy);
          g.lineTo(cx + 4, cy);
          g.moveTo(cx, cy - 4);
          g.lineTo(cx, cy + 4);
          g.strokePath();
          break;
        }
      }
    }
  }

  private readonly registerDevMeleeTargets = (provider: { collectMeleeTargets(out: MeleeTarget[]): void }): (() => void) => {
    this.combat.registerMeleeTargets(provider);
    let registered = true;
    const unregister = (): void => {
      if (!registered) return;
      registered = false;
      this.combat.unregisterMeleeTargets(provider);
      this.devTargetDisposers.delete(unregister);
    };
    this.devTargetDisposers.add(unregister);
    return unregister;
  };

  private createNativeEntryFence(): RiftEntryFrameFence {
    return new RiftEntryFrameFence({
      frame: () => this.game.loop.frame,
      canPresent: () => !this.stagedEntry?.isActive() && this.scene.isActive() && !this.scene.isPaused()
        && !document.hidden && !this.frameCommit?.isBlocked(),
      pausePhysics: () => {
        const owned = !this.physics.world.isPaused;
        if (owned) this.physics.world.pause();
        return owned;
      },
      resumePhysics: () => { this.physics.world?.resume(); },
      subscribeRendered: listener => {
        this.game.events.on(Phaser.Core.Events.POST_RENDER, listener);
        return () => this.game.events.off(Phaser.Core.Events.POST_RENDER, listener);
      },
      released: () => {
        this.departureLoading?.complete();
        this.departureLoading = undefined;
        this.resetEntryHeldKeys();
        this.startRiftAudio(!this.recovery?.checkpoint);
        if (this.nativeEntryPauseRequested || this.focusPauseRequested) {
          this.nativeEntryPauseRequested = false;
          this.openSystemMenu(this.focusPauseRequested);
        }
      },
    });
  }

  private bindEntryInputLatch(): void {
    const keyboard = this.input.keyboard;
    for (const key of keyboard?.keys ?? []) {
      if (key?.isDown && key.keyCode !== Phaser.Input.Keyboard.KeyCodes.ESC) this.entryHeldKeys.add(key.keyCode);
    }
    keyboard?.on('keydown', this.onEntryKeyDown, this);
    keyboard?.on('keyup', this.onEntryKeyUp, this);
    // A paused Scene does not receive KeyboardPlugin events; a physical release
    // in the pause menu must still release this preparation-only input latch.
    if (typeof window !== 'undefined') window.addEventListener('keyup', this.onEntryKeyUp, true);
  }

  private beginEntryGate(): void {
    if (!this.entryView.active) return;
    this.bindEntryInputLatch();
    this.entryOwnsPhysicsPause = !this.physics.world.isPaused;
    if (this.entryOwnsPhysicsPause) this.physics.world.pause();
    this.attackPresses = 0;
    this.combat.clearAttackBuffer();
    this.resetEntryHeldKeys();
    this.syncPlayerInput();
  }

  private readonly onEntryKeyDown = (event: KeyboardEvent): void => {
    // Escape remains the normal pause control. Held gameplay keys must be
    // released even if browser key repeat continues after the reveal finishes.
    if (event.keyCode === Phaser.Input.Keyboard.KeyCodes.ESC) return;
    if (this.entryView.active || this.nativeEntryFence?.isActive()) this.entryHeldKeys.add(event.keyCode);
    if (this.entryHeldKeys.has(event.keyCode)) this.input.keyboard?.keys[event.keyCode]?.reset();
    if (this.entryView.active && event.keyCode === Phaser.Input.Keyboard.KeyCodes.ENTER) this.finishEntryGate();
  };

  private readonly onEntryKeyUp = (event: KeyboardEvent): void => {
    this.entryHeldKeys.delete(event.keyCode);
  };

  private resetEntryHeldKeys(): void {
    const keyboard = this.input.keyboard;
    for (const code of this.entryHeldKeys) keyboard?.keys[code]?.reset();
  }

  private finishEntryGate(): void {
    if (!this.entryView.active) return;
    this.entryView.active = false;
    this.entryView.elapsedMs = this.entryView.durationMs;
    this.entryView.progress = 1;
    this.attackPresses = 0;
    this.combat.clearAttackBuffer();
    this.input.keyboard?.resetKeys();
    if (this.entryOwnsPhysicsPause) this.physics.world.resume();
    this.entryOwnsPhysicsPause = false;
    this.syncPlayerInput();
  }

  private endEntryGate(): void {
    this.input.keyboard?.off('keydown', this.onEntryKeyDown, this);
    this.input.keyboard?.off('keyup', this.onEntryKeyUp, this);
    if (typeof window !== 'undefined') window.removeEventListener('keyup', this.onEntryKeyUp, true);
    this.entryHeldKeys.clear();
    // ArcadePhysics handles SHUTDOWN before this scene and may have cleared world.
    if (this.entryOwnsPhysicsPause) this.physics.world?.resume();
    this.entryOwnsPhysicsPause = false;
    this.entryView.active = false;
  }

  private syncPlayerInput(): void {
    this.player.setInputEnabled(!this.entryView.active && this.toolInputAllowed && !inventoryPanel.isOpen() && !this.runController.isRunEnded());
  }

  private openBag(event?: KeyboardEvent): void {
    if (event?.repeat || event?.altKey || event?.ctrlKey || event?.metaKey) return;
    if (this.frameCommit?.isBlocked() || this.entryView.active || this.nativeEntryFence?.isActive() || this.entryHeldKeys.has(Phaser.Input.Keyboard.KeyCodes.TAB)) return;
    if (inventoryPanel.isOpen() || this.runController.isRunEnded() || pauseMenu.isOpen() || this.time.now - this.inventoryClosedAt < 150) return;
    clearToastInline('field-loot');
    this.clearGroundNotice();
    this.attackPresses = 0;
    this.combat.clearAttackBuffer();
    this.attackKey?.reset();
    this.extractKey?.reset();
    for (const key of this.toolKeys) key.reset();
    this.crystal?.release();
    this.player.setInputEnabled(false);
    openInventory({ mode: 'rift', getPollutionResistanceBonus: () => this.toolSystem.getPollutionResistanceBonus(),
      getFieldSurvival: () => getSurvivalAttributes(this.arsenal?.total()),
      getFieldGear: () => this.arsenal?.total(),
      getFieldSight: () => this.visibility.getForwardSight(),
      patrolSight: this.patrolSight,
      getAssimilationWorld: () => this.chaos.getPrimary()?.worldId,
      getAssimilation: () => this.chaos.isAssimilationEnabled() ? gameState.getAssimilation() : null, onClose: () => {
      this.inventoryClosedAt = this.time.now;
      this.syncPlayerInput();
    }, getNearby: () => this.fieldInventory.getNearby(),
      getDropPosition: () => ({ ...this.player.getPosition(), ...(this.ai.getPlayerLayer() ? { layer: 1 } : {}) }),
      canTake: this.fieldInventory.canTake, canDrop: this.fieldInventory.canDrop,
      onTaken: ids => {
        const [best] = notifyFieldAcquisition(ids).sort((a, b) =>
          gearQuality(gearOf(b)!).quality_rank - gearQuality(gearOf(a)!).quality_rank);
        if (!best) return;
        const detail = firstUpgrade(best, inventoryStore.getGearHistory());
        return revealName(best) + (ids.length > 1 ? ' 等 ' + ids.length + ' 件' : '') + '已收好' +
          (detail ? '　' + detail : '');
      },
      afterMutation: () => this.frameCommit?.whenCommitted() ?? Promise.resolve(),
    });
  }

  private showSettlementRetry(message: string, retry: () => void, actionLabel = '重试保存'): void {
    this.departureLoading?.remove();
    this.departureLoading = undefined;
    if (document.getElementById('inventory-settlement-retry')) return;
    injectPanelStyles();
    // The overlay root passes input through. Use the same interactive carrier as
    // the scene menus so this notice is both readable and reachable by pointer.
    const notice = document.createElement('div');
    notice.id = 'inventory-settlement-retry';
    notice.className = 'game-panel field-retry';
    notice.setAttribute('role', 'alertdialog');
    notice.setAttribute('aria-modal', 'true');
    notice.setAttribute('aria-label', '保存中断');
    const copy = document.createElement('div');
    copy.className = 'readout-note';
    copy.setAttribute('role', 'alert');
    copy.textContent = message;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'action-btn';
    button.textContent = actionLabel;
    button.onclick = () => { button.disabled = true; notice.remove(); retry(); };
    notice.append(copy, button);
    getDomUiRoot().append(notice);
    button.focus({ preventScroll: true });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => notice.remove());
  }

  openRecoveredPauseMenu(): void { this.openPauseMenu(); }

  private openPauseMenu(event?: KeyboardEvent): void {
    if (!event?.repeat) this.openSystemMenu(false);
  }

  private readonly onFocusLost = (): void => {
    if (this.devFixture?.workshop) return; // The isolated trial host owns pause and focus.
    if (this.shutdownComplete || pauseMenu.isOpen()) return;
    this.focusPauseRequested = true;
    this.openSystemMenu(true);
  };

  private readonly onFocusVisibility = (): void => {
    if (!document.hidden) return;
    this.onFocusLost();
    // A completed run keeps its result view, but still persists on hiding.
    if (!this.stagedEntry?.isActive() && this.runController.isRunEnded()) this.flushRuntimeCheckpoint();
  };

  private openSystemMenu(focusLoss: boolean): void {
    // The native first-frame fence must finish before we can pause or abandon.
    if (this.stagedEntry?.isActive() || this.nativeEntryFence?.isActive()) {
      if (focusLoss) this.focusPauseRequested = true;
      else this.nativeEntryPauseRequested = true;
      return;
    }
    if (pauseMenu.isOpen() || riftResultPanel.isOpen() || this.runController.isRunEnded()) {
      this.focusPauseRequested = false;
      return;
    }
    this.crystal?.release();
    if (focusLoss) inventoryPanel.close();
    else if (inventoryPanel.isOpen() || this.time.now - this.inventoryClosedAt < 150) return;
    if (!this.prepareForPause()) return;
    if (this.recovery) pauseMenu.open(this, { onAbandon: () => this.abandonRecoveredRun(), focusLoss });
    else if (!focusLoss && this.devFixture?.onPause) this.devFixture.onPause();
    else pauseMenu.open(this, { focusLoss });
    if (pauseMenu.isOpen()) this.focusPauseRequested = false;
  }

  /**
   * Scheme D production visuals (I3-E). Import is `src/entities/form-renderers/` only.
   * Texture reuse: occupancy × substrate × coverage × seed × facing (jia bakes per facing
   * at attach / facing change; bing/ding canvases are unique per seed and deform in place).
   */
  private attachSchemeD(): void {
    this.destroySchemeDVisuals();
    this.devEnemyVisuals.length = 0;
    const renderer = getFormRenderer('d-mixed');
    if (renderer?.ready !== true) return;
    this.hosts.setSkipPaint(true);
    const fragmentTypeId = this.layoutDebug.fragmentTypeId;
    const seedRoot = this.layoutDebug.seed;
    const recipe = this.recovery?.identity.generation ?? this.devFixture?.productionRecipe;
    const appearanceVersion = recipe?.version === 3 ? recipe.enemyAppearance?.version ?? 1 : 1;
    const material = recipe?.version === 3 ? recipe.enemyAppearance?.material ?? recipe.enemyMaterial : undefined;
    this.hasWorldMaterialActors = !!material;
    // Actors attach before the native runtime. Keep one lazy bridge rather than
    // capturing a missing renderer or a stale copy of the moving shoulder lamp.
    const scene = this, emptyLights: WorldMaterialLighting['lights'] = [];
    const worldLighting: WorldMaterialLighting | undefined = material ? {
      get lights() { return scene.devRuntime?.worldMaterialLighting?.lights ?? emptyLights; },
      shadeAt(x, y, z, light) { return scene.devRuntime?.worldMaterialLighting?.shadeAt?.(x, y, z, light) ?? 1; },
    } : undefined;
    for (const view of this.ai.getEnemies()) {
      if (!(view instanceof Enemy)) continue;
      view.setVisualSuppressed(true);
      if (productionModelFor(view.getForm().substrate)) {
        view.setLocomotionMode('continuous');
      }
      const beforeVisual = (this.nativeWorldPresentation || this.devFixture?.createRuntime) ? new Set(this.children.list) : null;
      const visual = renderer.attach({
        scene: this,
        form: view.getForm(),
        seed: mix32(seedRoot, view.getId()),
        depth: DEPTH.enemy,
        fragmentTypeId,
        ...resolveRuntimeEnemyWorldAppearance(material, view.getForm().substrate, worldLighting, appearanceVersion),
      });
      this.formVisuals.set(view.getId(), visual);
      if (beforeVisual) this.devEnemyVisuals.push({ id: view.getId(),
        objects: this.children.list.filter(child => !beforeVisual.has(child)),
        getPosition: () => view.getPosition(), getGroundY: () => view.getPosition().y });
    }
    for (const subject of this.hosts.getSubjects()) {
      const pin = this.hosts.getVisualPin(subject.id) ?? undefined;
      const visual = renderer.attach({
        scene: this,
        form: subject.form,
        subjectId: subject.id,
        isWalkableFloor: (col, row) => this.hostFloorGrid?.isWalkable(col, row) ?? false,
        surfaceFloorAt: point => this.formFloorGrid?.isWalkableAt(point.x, point.y) ?? false,
        surfaceFloorTileSize: this.formFloorGrid?.tileSize,
        surfaceVisibilityAt: this.visibilityAt,
        surfaceVisibilityRevision: () => this.visibility.getQueryRevision(),
        surfaceIntersectsSight: bounds => this.visibility.maySeeBounds(bounds),
        paintGeometryVersion: this.paintGeometryVersion,
        preparedPaintGenome: this.nativeWorldPresentation && subject.form.portfolio === 'bing'
          ? this.nativeWorldPresentation.takePaintGenome(subject.form, mix32(seedRoot, subject.id), fragmentTypeId) : undefined,
        seed: mix32(seedRoot, subject.id),
        depth: this.depthForHostPin(pin?.kind),
        fragmentTypeId,
        pin,
        ...resolveRuntimeEnemyWorldAppearance(material, subject.form.substrate, worldLighting, appearanceVersion),
      });
      this.formVisuals.set(subject.id, visual);
      this.hosts.setStepFloors(subject.id, visual.stepFloors ?? []);
    }
    this.rebuildGroundDepth();
  }

  private rebuildGroundDepth(): void {
    const targets: GroundDepthTarget[] = [{ id: 'player', groundY: () => this.player.getGroundY(),
      applyDepth: depth => { this.player.setGroundDepth(depth, GROUND_LIGHT_DEPTH); this.lastLightPlayerPresentation?.setGroundDepth(depth, GROUND_LIGHT_DEPTH); } }];
    for (const view of this.ai.getEnemies()) {
      const visual = this.formVisuals.get(view.getId());
      if (!(view instanceof Enemy) || !visual?.setGroundDepth) continue;
      view.setReadoutDepth(WORLD_READOUT_DEPTH);
      targets.push({ id: `enemy:${view.getId()}`, groundY: () => view.getPosition().y,
        applyDepth: depth => visual.setGroundDepth!(depth) });
    }
    this.groundDepthSorter = new GroundDepthSorter(targets);
    this.groundDepthSorter.update();
  }

  private syncSchemeDPoses(deltaMs: number): void {
    this.lastLightPlayerPresentation?.syncPose();
    if (this.hasWorldMaterialActors || this.lastLightPlayerPresentation) this.devRuntime?.prepareWorldMaterialLighting?.();
    this.lastLightPlayerPresentation?.render();
    if (this.formVisuals.size === 0) return;
    for (const [id, visual] of this.formVisuals) {
      const view = this.ai.getEnemyById(id);
      if (view) {
        const pos = view.getPosition();
        const vel = view instanceof Enemy ? view.getActualVelocity() : { x: 0, y: 0 };
        const attack = this.combat.getEnemyAttackVisualState(id);
        visual.update({
          x: pos.x,
          y: pos.y,
          facing4: view.getFacing4(),
          moving: isActorWalking(Math.hypot(vel.x, vel.y)),
          movementSpeed: Math.hypot(vel.x, vel.y),
          restraint: this.toolSystem.getEnemyRestraintPose(id),
          visibility: this.visibility.getVisibilityAt(pos),
          signal: this.jiaSchemeSignal(view, attack),
          attack,
          activity: view instanceof Enemy ? view.getActivityVisualState() : undefined,
          deltaMs: this.ai.getEnemyControlState(id)?.attackSuppressed && this.ai.getEnemyControlState(id)?.movementMultiplier === 0 ? 0 : deltaMs,
        });
        continue;
      }
      const host = this.hosts.getSubjects().find((row) => row.id === id);
      if (!host) continue;
      const pin = this.hosts.getVisualPin(id);
      visual.update({
        x: pin?.attach ? pin.attach.seamX : pin?.kind === 'cluster' ? pin.x : host.position.x,
        y: pin?.attach ? pin.attach.seamY : pin?.kind === 'cluster' ? pin.y : host.position.y,
        facing4: this.hosts.getVisualFacing(id),
        moving: this.hosts.getVisualMoving(id),
        visibility: this.hostSchemeVisibility(id, host.position),
        signal: this.hosts.getVisualSignal(id),
        toolControl: this.hosts.getToolVisualControl(id),
        attack: this.hosts.getAttackVisualState(id),
        activity: this.hosts.getActivityVisualState(id),
        deltaMs,
      });
    }
  }

  private jiaSchemeSignal(view: { getState(): AIState }, attack: FormAttackPose): FormVisualSignal {
    if (attack.phase === 'windup') return 'inflated';
    if (attack.phase === 'strike') return 'strike';
    if (attack.phase === 'recover') return 'awake';
    const state = view.getState();
    if (state === AIState.CHASE) return 'awake';
    if (state === AIState.ALERT || state === AIState.SUSPICIOUS) return 'inflated';
    return 'idle';
  }

  private depthForHostPin(kind: 'wall' | 'cluster' | 'volume' | undefined): number {
    if (kind === 'wall') return DEPTH.yi;
    if (kind === 'cluster') return DEPTH.bing;
    return DEPTH.ding;
  }

  private hostSchemeVisibility(hostId: string, fallback: Readonly<Vector2>): number {
    const pin = this.hosts.getVisualPin(hostId);
    const q = this.formVisQuery;
    if (pin?.attach) {
      q.x = pin.attach.seamX + pin.attach.nx;
      q.y = pin.attach.seamY + pin.attach.ny;
    } else {
      q.x = fallback.x;
      q.y = fallback.y;
    }
    return this.visibility.getVisibilityAt(q);
  }

  private destroySchemeDVisual(id: string): void {
    const visual = this.formVisuals.get(id);
    if (!visual) return;
    visual.destroy();
    this.formVisuals.delete(id);
    this.rebuildGroundDepth();
  }

  private destroySchemeDVisuals(): void {
    for (const visual of this.formVisuals.values()) visual.destroy();
    this.formVisuals.clear();
    this.groundDepthSorter = null;
  }

  private validateWorldRuntimeState(value: unknown): boolean {
    if (this.nativeWorldPresentation) {
      if (!value || typeof value !== 'object') return false;
      const state = value as { version?: number; hosts?: unknown; nativePresentation?: unknown; bodyGeometryVersion?: unknown };
      return state.version === 1 && (state.bodyGeometryVersion === undefined || state.bodyGeometryVersion === NATIVE_BODY_GEOMETRY_VERSION)
        && this.hosts.validateRuntimeState(state.hosts)
        && this.devRuntime?.validateRuntimeState?.(state.nativePresentation) === true;
    }
    return this.devRuntime ? this.devRuntime.validateRuntimeState?.(value) === true
      : this.hosts.validateRuntimeState((value as { hosts?: unknown })?.hosts);
  }

  private initializeRecovery(restored?: RiftCheckpoint<RiftRecoveryState>): void {
    const recovery = this.recovery!;
    if (!restored) {
      // Entry pauses Arcade before its first step. Apply authored body offsets
      // now so the initial checkpoint already contains the real foot positions.
      for (const sprite of [this.player.getSprite(), ...this.ai.getSprites()]) {
        const body = sprite.body as Phaser.Physics.Arcade.Body;
        body.updateFromGameObject();
        body.prev.copy(body.position);
        body.prevFrame.copy(body.position);
      }
    }
    this.combat.enableRuntimeRecovery({ signature: recovery.identity.signature, runSeed: recovery.identity.seed,
      externalTargetIds: this.devFixture ? recovery.externalTargetIds : this.hosts.getRecoveryTargetIds() });
    if (restored) {
      const state = restored.state;
      if (state.phase !== 'active' || !this.ai.validateRuntimeState(state.ai) || !this.combat.validateRuntimeState(state.combat)
        || !this.toolSystem.validateRuntimeState(state.tools) || !this.chaos.validateRuntimeState(state.chaos)
        || !this.search.validateRuntimeState(state.search) || !this.fieldInventory.validateRuntimeState(state.field)
        || !this.trail.validateRuntimeState(state.trail) || !this.minimap.validateRuntimeState(state.minimap)
        || !this.runController.validateRuntimeState(state.run) || !this.validateWorldRuntimeState(state.world)) {
        throw new Error('Saved Rift no longer matches this world; original record is retained');
      }
      const physics = this.physics.world;
      if (physics.fixedStep !== state.physics.fixedStep || physics.fps !== state.physics.fps || physics.timeScale !== state.physics.timeScale) {
        throw new Error('Saved physics configuration does not match the current world');
      }
      (physics as Phaser.Physics.Arcade.World & { _elapsed: number })._elapsed = state.physics.elapsedMs;
      this.devElapsedMs = restored.elapsedMs;
      this.titan?.restore((state.world as { titan?: unknown }).titan, restored.elapsedMs);
      if (!this.devRuntime || this.nativeWorldPresentation) this.hosts.restoreRuntimeState((state.world as { hosts: unknown }).hosts);
      const restoredPlayer = this.nativeBody ? nativeRiftPlayerForRestore(state, this.nativeBody) : state.player;
      if (!restoredPlayer) throw new Error('Saved native body does not match its movement state');
      this.player.restoreRuntimeState(restoredPlayer);
      this.ai.restoreRuntimeState(state.ai);
      this.toolSystem.restoreRuntimeState(state.tools);
      this.ai.finishRuntimeRestore();
      this.combat.restoreRuntimeState(state.combat);
      this.chaos.restoreRuntimeState(state.chaos);
      // Exposure only announces a speed change on entry/exit. On resume we can
      // stay inside the same patch until after the current channel completes.
      if (this.arsenal) {
        this.floorScale = 1 - (this.hosts.getCrystalExposure()?.active?.slow ?? 0) / 100;
        this.updateGearMotion(true);
      }
      this.search.restoreRuntimeState(state.search);
      this.fieldInventory.restoreRuntimeState(state.field);
      this.trail.restoreRuntimeState(state.trail);
      this.minimap.restoreRuntimeState(state.minimap);
      this.runController.restoreRuntimeState(state.run);
      this.recoveryConditions = structuredClone(state.conditions);
      this.sortieKillCount = state.result.killCount;
      this.sortieAcquired = state.result.acquired.map(item => ({ ...item }));
      this.sortiePassiveTriggers = new Map(state.result.passiveTriggers);
      this.defenseHudEffects = state.defenseHudEffects.map(effect => ({ ...effect }));
      this.devEventSequence = state.presentationSequence;
      if (!this.nativeEntryFence?.isActive()) {
        this.endEntryGate();
        this.entryFrameFrozen = false;
        this.entryView.elapsedMs = this.entryView.durationMs; this.entryView.progress = 1;
        this.input.keyboard?.resetKeys();
        this.syncPlayerInput();
        this.syncVisionState();
        this.updateVisibility(0);
        // AI.postUpdate(0) is not a visual refresh: it resets the stuck watchdog.
        this.syncSchemeDPoses(0);
        this.syncDevPresentation();
      }
      if (this.devRuntime) this.devRuntime.restoreRuntimeState!(this.nativeWorldPresentation
        ? (state.world as { nativePresentation: unknown }).nativePresentation : state.world);

      this.hud.restoreReadouts({ health: state.combat.health, maxHealth: this.combat.getMaxHealth(), chaos: this.chaos.getValue(), kindling: this.search.getCarriedKindling() });
      this.syncHudActiveEffects();
      this.runController.finishRuntimeRestore();
      if (!this.nativeEntryFence?.isActive()) {
        this.devRuntime?.afterUpdate(this.devElapsedMs);
        this.lastLightPlayerPresentation?.revealBody(this.visibility);
        this.worldSurface?.afterUpdate(this.devElapsedMs);
      }
    }
    this.frameCommit = new RiftFrameCommit({ capture: sequence => this.captureRuntimeCheckpoint(sequence),
      onFailure: retry => {
        // Keep the completed candidate, RNG, velocities and attack phase intact.
        this.crystal?.release();
        this.scene.pause(); audioManager.pauseAll();
        this.showSettlementRetry('保存失败，游戏已暂停。请重试保存。', retry);
      },
      onRetried: () => {
        document.getElementById('inventory-settlement-retry')?.remove();
        if (!this.frameCommit) return;
        if (this.focusPauseRequested && !this.nativeEntryFence?.isActive()) {
          // complete() clears the failed candidate after this hook. Stay paused
          // through that boundary; resuming first would allow Arcade's UPDATE
          // to advance a body before the scene can reopen the system menu.
          const owner = this.frameCommit;
          queueMicrotask(() => {
            if (this.shutdownComplete || this.frameCommit !== owner || owner.isBlocked()) return;
            owner.begin();
            this.openSystemMenu(true);
          });
          return;
        }
        this.input.keyboard?.resetKeys();
        if (this.scene.isPaused()) this.scene.resume();
        audioManager.resumeAll(); this.frameCommit.begin();
      },
    }, restored);
    this.frameCommit.begin();
    window.addEventListener('pagehide', this.onRecoveryPageHide);
  }

  private capturePhysicsClock(): { fixedStep: true; fps: 60; timeScale: 1; elapsedMs: number } {
    const physics = this.physics.world as Phaser.Physics.Arcade.World & { _elapsed: number };
    if (!physics.fixedStep || physics.fps !== 60 || physics.timeScale !== 1 || !Number.isFinite(physics._elapsed) || physics._elapsed < 0) {
      throw new Error('Unsupported fixed-step physics clock');
    }
    return { fixedStep: true, fps: 60, timeScale: 1, elapsedMs: physics._elapsed };
  }

  private requestRunReturn(): boolean {
    if (!this.runController.isRunEnded() || this.frameCommit?.isBlocked() || this.scene.isPaused() || pauseMenu.isOpen()) return false;
    this.runController.restart();
    return this.flushRuntimeCheckpoint();
  }

  private captureRuntimeCheckpoint(sequence: number): RiftCheckpoint<RiftRecoveryState> {
    const recovery = this.recovery!;
    const ledger = inventoryStore.getRun();
    if (!ledger) throw new Error('Recoverable world requires a run ledger');
    const shared = { version: 1 as const, conditions: structuredClone(this.recoveryConditions),
      run: this.runController.exportRuntimeState(), presentationSequence: this.devEventSequence,
      result: { killCount: this.sortieKillCount, acquired: structuredClone(this.sortieAcquired),
        passiveTriggers: [...this.sortiePassiveTriggers] } };
    const state: RiftRecoveryState = this.runController.isRunEnded() ? { ...shared, phase: 'settled' } : {
      ...shared, phase: 'active', physics: this.capturePhysicsClock(), player: this.player.exportRuntimeState(), combat: this.combat.exportRuntimeState(),
      ai: this.ai.exportRuntimeState(), tools: this.toolSystem.exportRuntimeState(), chaos: this.chaos.exportRuntimeState(),
      search: this.search.exportRuntimeState(), field: this.fieldInventory.exportRuntimeState(),
      trail: this.trail.exportRuntimeState(), minimap: this.minimap.exportRuntimeState(),
      world: this.nativeWorldPresentation
        ? { version: 1, bodyGeometryVersion: NATIVE_BODY_GEOMETRY_VERSION, hosts: this.hosts.exportRuntimeState(), nativePresentation: this.devRuntime!.exportRuntimeState!(), ...(this.titan ? { titan: this.titan.exportState() } : {}) }
        : this.devRuntime ? this.devRuntime.exportRuntimeState!() : { version: 1, hosts: this.hosts.exportRuntimeState() }, defenseHudEffects: structuredClone(this.defenseHudEffects),
    };
    return { version: 1, runId: ledger.id, sequence, identity: recovery.identity, elapsedMs: this.devElapsedMs, state };
  }

  private commitRuntimeFrame(force = false): boolean {
    if (!this.frameCommit) return true;
    this.frameCommit.begin();
    // Final-use breakage must reach combat and movement before this frame is serialized.
    const weaponId = inventoryStore.getEquipment().weaponId;
    const item = weaponId ? inventoryStore.getItem(weaponId) : undefined;
    this.combat.configureWeapon(item?.kind === 'weapon' ? item.weapon.definitionId : null);
    this.player.setBurdenSpeedFactor(getSurvivalAttributes(this.arsenal?.total()).burdenSpeedFactor);
    this.devRuntime?.prepareCheckpoint?.(this.devElapsedMs);
    try { return this.frameCommit.finish(this.devElapsedMs, force); }
    catch (reason) {
      // Unsupported state is not a new-game policy, and must never overwrite its predecessor.
      console.error('Rift checkpoint validation failed; previous record retained', reason);
      this.scene.pause(); audioManager.pauseAll();
      this.showSettlementRetry('本次进度无法保存，游戏已暂停。返回标题后，可以从上次保存的位置继续。', () => {
        // Discard only the unsaved in-memory candidate. No inventory loss or
        // world settlement occurs, and the last complete bytes stay untouched.
        this.frameCommit?.destroy(); this.frameCommit = null;
        audioManager.resumeAll();
        this.scene.start('MainMenuScene');
      }, '返回标题');
      return false;
    }
  }

  /** Both pause surfaces consume queued attack presses before suspending the scene. */
  prepareForPause(): boolean {
    this.input.keyboard?.resetKeys();
    this.attackPresses = 0;
    this.combat.clearAttackBuffer();
    return this.flushRuntimeCheckpoint();
  }

  /** Called between complete physics frames for normal pause, visibility loss and page exit. */
  flushRuntimeCheckpoint(): boolean {
    if (!this.frameCommit) return true;
    if (this.frameCommit.isBlocked()) return false;
    // Before the first complete picture, the atomic departure or previous cold
    // checkpoint remains authoritative. Never serialize a partial initialization.
    if (this.nativeEntryFence?.isActive()) return true;
    this.syncDevPresentation();
    const committed = this.commitRuntimeFrame(true);
    if (committed) this.frameCommit?.begin();
    return committed;
  }
  private readonly onRecoveryPageHide = (): void => { this.flushRuntimeCheckpoint(); };
  /** Only the explicit, confirmed menu action calls this. Closing a page never does. */
  private abandonRecoveredRun(): void {
    if (!this.frameCommit || this.runController.isRunEnded() || this.frameCommit.isBlocked()) return;
    this.frameCommit.begin();
    this.runController.abandon();
    this.onRunEnded();
    this.frameCommit.markChanged();
    this.flushRuntimeCheckpoint();
  }

  private onShutdown(): void {
    this.departureLoading?.remove();
    this.departureLoading = undefined;
    if (this.shutdownComplete) return;
    this.shutdownComplete = true;
    // Cancelling the pending frame publishes an inventory rollback. Phaser may
    // already have destroyed the display list, so retire its UI/weapon consumer first.
    this.unsubscribeInventory?.(); this.unsubscribeInventory = null;
    this.clearGroundNotice();
    this.stagedEntry?.destroy(); this.stagedEntry = null;
    if (this.constructionClockPaused !== null) { this.time.paused = this.constructionClockPaused; this.constructionClockPaused = null; }
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.onShutdown, this);
    this.nativeEntryFence?.destroy(); this.nativeEntryFence = null;
    this.nativeEntryPauseRequested = false;
    this.clearNarration();
    if (this.endOwnsPhysicsPause) this.physics.world?.resume();
    this.endOwnsPhysicsPause = false;
    this.endFrozen = false;
    window.removeEventListener('pagehide', this.onRecoveryPageHide);
    window.removeEventListener('blur', this.onFocusLost);
    document.removeEventListener('visibilitychange', this.onFocusVisibility);
    this.focusPauseRequested = false;
    this.frameCommit?.destroy(); this.frameCommit = null;
    this.restoreVisionLamp();
    this.worldSurface?.destroy();
    this.worldSurface = null;
    this.crystal?.destroy(); this.crystal = null; this.titan = undefined;
    this.devRuntime?.destroy(); this.devRuntime = null; this.devEnemyVisuals.length = 0;
    this.assimilationPresentation?.destroy(); this.assimilationPresentation = null;
    this.lastLightPlayerPresentation?.destroy(); this.lastLightPlayerPresentation = null;
    this.nativeWorldPresentation?.disposeUnconsumed();
    for (const unregister of this.devTargetDisposers) unregister();
    this.endEntryGate();
    this.devPresentation = null; this.nativeWorldPresentation = null; this.devWorldProjector = null;
    this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    this.physics.world?.off('worldstep', this.onNativeBodyStep, this);
    this.nativeBody = null;
    this.events.off(Phaser.Scenes.Events.PAUSE, this.onNarrationPause, this);
    this.events.off(Phaser.Scenes.Events.RESUME, this.onNarrationResume, this);
    this.input.keyboard?.off('keydown-ESC', this.openPauseMenu, this);
    this.input.keyboard?.off('keydown-TAB', this.openBag, this);
    this.input.keyboard?.off('keydown-B', this.openBag, this);
    inventoryPanel.close();
    this.fieldInventory.destroy();
    this.input.keyboard?.off('keydown-F1');
    eventBus.off(GameEvent.ENEMY_DAMAGED, this.onEnemyDamaged);
    eventBus.off(GameEvent.ENEMY_KILLED, this.onEnemyKilled);
    eventBus.off(GameEvent.PLAYER_DIED, this.onRunEnded);
    eventBus.off(GameEvent.PLAYER_DAMAGED, this.onPlayerDamaged);
    eventBus.off(GameEvent.RIFT_EXIT_REACHED, this.onRunEnded);
    eventBus.off(GameEvent.RIFT_EXITED, this.onRunEnded);
    eventBus.off(GameEvent.RIFT_EXITED, this.onRiftExitedShowResult);
    eventBus.off(GameEvent.CHAOS_THRESHOLD_REACHED, this.onChaosThreshold);
    eventBus.off(GameEvent.CHAOS_CHANGED, this.onChaosChangedAudio);
    eventBus.off(GameEvent.ITEM_COLLECTED, this.onPickupAudio);
    eventBus.off(GameEvent.ITEM_USED, this.onUseAudio);
    eventBus.off(GameEvent.TOOL_USED, this.onUseAudio);
    eventBus.off(GameEvent.RIFT_EXIT_REACHED, this.onExitAudio);
    eventBus.off(GameEvent.CONTAMINANT_ACQUIRED, this.onContaminantAcquired);
    eventBus.off(GameEvent.TOOL_USED, this.onToolUsedForResult);
    this.ai.setCueListener(null);
    audioManager.haltNonBgm();
    riftResultPanel.destroy();
    pauseMenu.discard();
    if (this.attackKey) {
      this.input.keyboard?.removeKey(this.attackKey, true);
      this.attackKey = null;
    }
    if (this.extractKey) {
      this.input.keyboard?.removeKey(this.extractKey, true);
      this.extractKey = null;
    }
    if (this.restartKey) {
      this.input.keyboard?.removeKey(this.restartKey, true);
      this.restartKey = null;
    }
    for (const key of this.toolKeys) {
      this.input.keyboard?.removeKey(key, true);
    }
    this.toolKeys = [];
    // Before the player is destroyed: this is what releases the swing speed modifier.
    this.destroySchemeDVisuals();
    this.combat.destroy();
    this.hosts.destroy();
    this.formFloorGrid = null;
    this.hostFloorGrid = null;
    this.arsenal=undefined;this.slowed.clear();
    this.detectionPulse.destroy();
    this.encounter.destroy();
    this.hud.destroy();
    this.runController.destroy();
    this.extraction.destroy();
    this.toolSystem.destroy();
    this.search.destroy();
    this.chaos?.destroy();
    this.ai.destroy();
    this.trail.destroy();
    this.minimap.destroy();
    this.riftSurface.destroy();
    this.visibility.destroy();
    this.player.destroy();
    this.tilemapRenderer.destroy();
    this.landmarkGraphics?.destroy();
    this.landmarkGraphics = null;
    this.debugPanel?.remove();
    this.debugPanel = null;
  }

  // ------------------------------------------------------------ dev overlay

  /**
   * Reports the numbers this slice has to be verified against: framing in tiles, the
   * raycasting cost against its 2 ms budget, and whether the static cache is holding.
   *
   * A DOM overlay rather than a Phaser Text: scroll-factor-0 game objects are still
   * transformed by the camera zoom, so anything meant to be screen-space needs either a
   * second camera or the DOM. The DOM is the cheaper answer for a dev panel.
   * Dev builds only; F1 toggles it.
   */
  private createDebugOverlay(): void {
    const panel = document.createElement('div');
    // S11 (ux-information-architecture.md): default OFF, F1 toggles. Anchored
    // top-center rather than top-left so it never sits on top of the real HUD's
    // four corner readouts (HP top-left, kindling top-right, tool slots
    // bottom-left, minimap bottom-right) - it now occupies the strip those four
    // deliberately leave empty.
    panel.style.cssText = [
      'position:absolute',
      'top:8px',
      'left:50%',
      'transform:translateX(-50%)',
      'z-index:10',
      'padding:4px 6px',
      'font:11px/1.45 monospace',
      'color:#8ad8cc',
      'background:rgba(0,0,0,0.55)',
      'white-space:pre',
      'pointer-events:none',
      'display:none',
    ].join(';');
    (document.getElementById('game-container') ?? document.body).appendChild(panel);
    this.debugPanel = panel;

    this.input.keyboard?.on('keydown-F1', () => {
      this.debugVisible = !this.debugVisible;
      if (this.debugPanel) this.debugPanel.style.display = this.debugVisible ? 'block' : 'none';
    });
  }

  private updateDebugOverlay(delta: number): void {
    if (!this.debugVisible) return;
    this.debugAccumulatorMs += delta;
    if (this.debugAccumulatorMs < 200) return;
    this.debugAccumulatorMs = 0;

    const camera = this.cameras.main;
    const tile = this.formFloorGrid!.tileSize;
    const stats = this.visibility.getStats();
    const ai = this.ai.getStats();
    const combat = this.combat.getStats();
    const position = this.player.getPosition();
    const view = camera.worldView;

    if (!this.debugPanel) return;
    const lines = [
      `fps ${Math.round(this.game.loop.actualFps)}  zoom ${camera.zoom}`,
      `layout seed ${this.layoutDebug.seed}  ${this.layoutDebug.fragmentTypeId}  ${this.layoutDebug.recipeId}`,
      `viewport ${Math.round(view.width)}x${Math.round(view.height)}px = ` +
        `${(view.width / tile).toFixed(1)}x${(view.height / tile).toFixed(1)} tiles`,
      `rays ${stats.rayCount}  last ${stats.lastMs.toFixed(2)}ms  ` +
        `avg ${stats.avgMs.toFixed(2)}ms  budget ${GAME_CONSTANTS.VISIBILITY.BUDGET_MS}ms`,
      `degrade ${stats.degradeLevel}  ${stats.cached ? 'cached' : 'recast'}`,
      `pos ${Math.round(position.x)},${Math.round(position.y)}  ` +
        `tile ${Math.floor(position.x / tile)},${Math.floor(position.y / tile)}  ` +
        `facing ${this.player.getFacing4()}`,
      `ai ${ai.lastMs.toFixed(2)}ms avg ${ai.avgMs.toFixed(2)}ms  ` +
        `rays/frame ${ai.raysThisFrame}  paths/frame ${ai.pathsThisFrame}  ` +
        `unstick ${ai.unstickEvents}`,
      `A* calls ${ai.pathCalls} fail ${ai.pathFailures}  last ${ai.lastPathMs.toFixed(2)}ms ` +
        `(${ai.lastPathNodes}n) avg ${ai.avgPathMs.toFixed(2)}ms  queued ${ai.pendingPathRequests}`,
      `cue ${ai.lastCue}`,
      `hp ${combat.health}/${combat.maxHealth}  atk ${combat.phase.padEnd(8)} ` +
        `cd ${Math.round(combat.cooldownRemainingMs)}  iframe ${Math.round(combat.invulnRemainingMs)}` +
        `  tokens ${combat.attackTokensInUse}${combat.isDead ? '  DEAD' : ''}`,
      `combat cue ${combat.lastCue}  noise ${combat.lastNoise}`,
      `chaos ${this.chaos.getValue().toFixed(1)} [${this.chaos.getStage()}] ` +
        `rate ${this.chaos.getRate().toFixed(2)}/s  peak ${this.chaos.getPeak().toFixed(0)}`,
      `loot ${this.search.getCarriedKindling()} carried  ${this.search.getRemainingCount()} remaining`,
    ];

    // Per-enemy line: the fastest way to check a downgrade chain actually walks itself
    // back down (chase -> alert -> suspicious -> return -> patrol).
    for (const enemy of this.ai.getEnemies()) {
      const enemyPos = enemy.getPosition();
      lines.push(
        `  ${enemy.getId()} ${enemy.getState().padEnd(10)} ` +
          `hp ${this.combat.getEnemyHealth(enemy.getId()) ?? '-'} ` +
          `det ${enemy.getDetection().toFixed(2)} ` +
          `d ${Math.round(Math.hypot(enemyPos.x - position.x, enemyPos.y - position.y))}` +
          (enemy.isEngaged() ? ' engaged' : '')
      );
    }

    lines.push('F1 overlay   ESC menu');
    this.debugPanel.textContent = lines.join('\n');
  }

  /** Scene events for presentation, including the crystal hit and death effects. */
  private placeOnSurface(p: Vector2 & {elevation?: number; layer?: number}, layer = 0) {
    const surface = this.formFloorGrid?.surface;
    if (surface) {
      p.layer = layer;
      p.elevation = floorHeight(surface, p.x, p.y, layer);
    }
    return p;
  }

  private recordDevPresentationEvent(kind: RiftPresentationEvent['kind'], id: string, source: string, amount: number,
    position: Readonly<Vector2>, from?: Readonly<Vector2>): void {
    const frame = this.devPresentation;
    if (!frame) return;
    const dx = from ? position.x - from.x : 0, dy = from ? position.y - from.y : 0;
    const length = Math.hypot(dx, dy) || 1;
    const stroke = this.crystal && kind !== 'player-hit' ? this.combat.getResolvingStroke() : undefined;
    const plan = this.crystal && kind !== 'player-hit' ? this.combat.getResolvingPlan() : undefined;
    const impact = plan ? meleeImpact(plan, dx, dy, this.crystal!.pitch)
      : stroke && strokeImpact(stroke, dx, dy, this.crystal!.pitch);
    frame.events.push({ sequence: ++this.devEventSequence, elapsedMs: this.devElapsedMs, kind, id, source, amount,
      ...(impact && { impact, contactModel: plan?.base ?? frame.player.weaponDefinitionId ?? undefined }),
      position: this.placeOnSurface({x: position.x, y: position.y},
        kind === 'player-hit' ? this.ai.getPlayerLayer() : this.ai.getLayer(id)),
      direction: { x: dx / length, y: dy / length } });
    if (frame.events.length > 32) frame.events.shift();
  }

  /** Shared native rendering frame, after resolved physics and authoritative visibility. */
  private syncDevPresentation(): void {
    const frame = this.devPresentation;
    if (!frame) return;
    frame.sequence++;
    frame.elapsedMs = this.devElapsedMs; frame.ended = this.runController.isRunEnded();
    const player = frame.player, body = this.player.getSprite().body as Phaser.Physics.Arcade.Body;
    Object.assign(player.position, this.player.getPosition()); Object.assign(player.velocity, body.velocity);
    this.placeOnSurface(player.position, this.ai.getPlayerLayer());
    player.body.x = body.x; player.body.y = body.y; player.body.width = body.width; player.body.height = body.height;
    player.facing = this.player.getFacingAngle(); player.moving = this.player.isMoving();
    player.hp = this.combat.getHealth(); player.maxHp = this.combat.getMaxHealth(); player.invulnerable = this.combat.isInvulnerable();
    Object.assign(player.attack, this.combat.getWeaponVisualState());
    player.melee = !!inventoryStore.getRun()?.meleeVersion;
    player.weaponId = inventoryStore.getEquipment().weaponId;
    const weapon = player.weaponId ? inventoryStore.getItem(player.weaponId) : undefined;
    player.weaponDefinitionId = this.combat.getWeaponVisualDefinitionId();
    player.durability = weapon?.kind === 'weapon' ? weapon.weapon.usesRemaining : 0;
    let index = 0;
    for (const enemy of this.ai.getEnemies()) {
      let target = frame.enemies[index];
      if (!target) { target = { id: '', substrate: '', coverage: '', position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 },
        facing: 0, hp: 0, visibility: 0, state: '', activity: { phase: 'active', progress: 0 }, attack: { phase: 'idle', progress: 0 } };
        frame.enemies.push(target); }
      target.id = enemy.getId(); target.substrate = enemy.getForm().substrate; target.coverage = enemy.getForm().coverage;
      Object.assign(target.position, enemy.getPosition());
      this.placeOnSurface(target.position, this.ai.getLayer(target.id));
      if (enemy instanceof Enemy) {
        Object.assign(target.velocity, enemy.getActualVelocity()); Object.assign(target.activity, enemy.getActivityVisualState());
      } else { target.velocity.x = 0; target.velocity.y = 0; }
      const pounce = enemy instanceof Enemy && enemy.ai.pounce, rules = enemy.getPatrolRules?.();
      target.pounce = 0;
      if (pounce && rules?.pounceSpeed) {
        const t = pounce.landedMs === undefined
          ? pounce.elapsedMs - rules.pounceWindupMs
          : rules.pounceMs + pounce.elapsedMs - pounce.landedMs;
        if (t < 0) target.pounce = 1 + t / rules.pounceWindupMs;
        else if (t < rules.pounceMs) target.pounce = 1 + t / rules.pounceMs;
        else if (t < rules.pounceMs + rules.restMs) target.pounce = 2 + (t - rules.pounceMs) / rules.restMs;
      }
      target.facing = enemy.getFacingAngle(); target.hp = this.combat.getEnemyHealth(target.id) ?? 0;
      target.visibility = this.visibilityOnLayer(target.position, this.ai.getLayer(target.id)); target.state = enemy.getState();
      const status = this.arsenal?.target(target.id);
      target.wound=!!status?.wound;target.gearSlow=status?.left?status.slow:0;
      target.restraint ??= { pressure: false, snared: false };
      Object.assign(target.restraint, this.toolSystem.getEnemyRestraintPose(target.id));
      const control = this.ai.getEnemyControlState(target.id);
      target.motionSuppressed = !!control?.attackSuppressed && control.movementMultiplier === 0;
      target.targetingLure = enemy.isTargetingLure?.() ?? enemy.isTargetingDecoy();
      target.attack = this.combat.getEnemyAttackVisualState(target.id); index++;
    }
    frame.enemies.length = index;
    const field = this.arsenal;
    if (field && !frame.ended) {
      const eye = player.position,
        cos = Math.cos(player.facing),
        sin = Math.sin(player.facing);
      const ready = this.combat.visibleStrike((pos) => {
        const dx = pos.x - eye.x,
          dy = pos.y - eye.y;
        return dx * cos + dy * sin >= Math.abs(dy * cos - dx * sin) * 0.98 && discernible(this.visibilityOnLayer(pos, this.ai.getPlayerLayer()));
      });
      frame.equipment = instruments(field, this.search.getPrompt() === 'search', ready);
    } else frame.equipment = undefined;
    frame.tools = this.toolSystem.getPresentationState();
    const search = this.search.getPresentationTarget();
    frame.search.targetId = search.targetId; frame.search.channelId = search.channelId;
    frame.search.prompt = this.search.getPrompt(); frame.search.progress = this.search.getChannelProgress01();
    index = 0;
    for (const node of this.search.getPresentationNodes()) {
      let target = frame.piles[index];
      if (!target) { target = { id: '', position: { x: 0, y: 0 }, collected: false, visibility: 0, searching: false, targeted: false, progress: 0 }; frame.piles.push(target); }
      target.id = node.id; target.position.x = node.x; target.position.y = node.y; target.collected = node.collected;
      this.placeOnSurface(target.position);
      target.visibility = this.visibilityOnLayer(target.position, 0, searchTargetHeight); target.searching = node.id === search.channelId;
      target.targeted = node.id === search.targetId; target.progress = target.searching ? frame.search.progress ?? 0 : 0; index++;
    }
    frame.piles.length = index;
    const runId = inventoryStore.getRun()?.id;
    index = 0;
    for (const item of inventoryStore.getItems()) {
      if (item.location.kind !== 'ground' || item.location.runId !== runId) continue;
      let target = frame.groundItems[index];
      if (!target) { target = { id: '', kind: 'contaminant', definitionId: '', quality: 'ordinary', position: { x: 0, y: 0 }, visibility: 0 }; frame.groundItems.push(target); }
      target.id = item.id; target.kind = item.kind;
      target.definitionId = item.kind === 'weapon' ? item.weapon.definitionId :
        item.kind === 'apparel' ? item.apparel.definitionId : item.contaminant.type;
      Object.assign(target.position, item.location.position);
      this.placeOnSurface(target.position, item.location.position.layer);
      const light = this.groundVisibility(item.location.position);
      // This array is reused across frames. A hidden object must never reuse
      // another item's graded model, or a contaminant's rarity for its rank.
      target.quality = item.kind === 'contaminant' ? getContaminantQuality(item.contaminant) : undefined;
      target.visibility = item.kind === 'contaminant' || discernible(light) ? light : 0;
      target.modelId = target.visibility > 0 ? outfitModelId(item) : undefined;
      index++;
    }
    frame.groundItems.length = index;
    frame.exit.inRange = this.extraction.canExtract();
    player.resting = player.melee && !!weapon && !frame.ended && !player.moving && !player.invulnerable && !this.crystal?.focus?.lock.id
      && player.attack.phase === 'idle' && !this.entryView.active && !this.toolSystem.isGroundDashing()
      && !inventoryPanel.isOpen() && !pauseMenu.isOpen() && !this.extractKey?.isDown
      && !frame.search.channelId && !frame.equipment?.use && !this.toolKeys.some(k => k.isDown)
      && !this.hitThisFrame && !this.crystal?.attackHeld && !this.attackKey?.isDown
      && !frame.enemies.some(e => e.hp > 0 && (e.state === AIState.CHASE || e.state === AIState.ALERT ||
        e.state === AIState.SUSPICIOUS || e.attack.phase !== 'idle' || (e.visibility > 0 &&
          Math.hypot(e.position.x - player.position.x, e.position.y - player.position.y) < 125)))
      && !this.hosts.getSubjects().some(h => this.visibilityAt(h.position) > 0 &&
        Math.hypot(h.position.x - player.position.x, h.position.y - player.position.y) < 80);
  }

  debugReadout() {
    if (this.shutdownComplete || !this.frameCommit || this.frameCommit.isBlocked() || this.entryView.active ||
      this.stagedEntry?.isActive() || this.nativeEntryFence?.isActive() || this.runController.isRunEnded()) return;
    const attack = this.combat.getWeaponVisualState();
    return {
      position: this.player.getPosition(), facing: this.player.getFacingAngle(), seed: this.layoutDebug.seed,
      hp: this.combat.getHealth(), pollution: this.chaos.getValue(), phase: attack.phase,
      beat: attack.plan?.combo?.index, hits: this.arsenal?.totals.hits, swings: this.arsenal?.totals.swings,
    };
  }

  probePresentationFrame(): RiftPresentationView | null {
    return import.meta.env.DEV && this.devFixture ? this.devPresentation : null;
  }

  probeEnemyReview() {
    if (!import.meta.env.DEV) return null;
    return {
      seed: this.layoutDebug.seed, hp: this.combat.getHealth(), chaos: this.chaos.getValue(),
      fps: Math.round(this.game.loop.actualFps),
      player: { ...this.player.getPosition() },
      enemies: this.ai.getEnemies().map((view) => ({
        id: view.getId(), substrate: view.getForm().substrate, coverage: view.getForm().coverage,
        motion: view.getForm().lexemes.motion, state: view.getState(),
        occupancy: view.getForm().occupancy, sense: view.getForm().lexemes.sense,
        rhythm: view.getForm().lexemes.rhythm, activity: view instanceof Enemy ? view.getActivityVisualState() : undefined,
        velocity: view instanceof Enemy ? { ...view.getActualVelocity() } : undefined,
        position: { ...view.getPosition() }, facing: view.getFacing4(),
        attack: this.combat.getEnemyAttackVisualState(view.getId()),
        hp: this.combat.getEnemyHealth(view.getId()),
        texture: this.formVisuals.get(view.getId())?.getFlashSource?.().textureKey,
      })),
      hosts: this.hosts.getSubjects().map((host) => ({
        id: host.id, substrate: host.form.substrate, coverage: host.form.coverage,
        occupancy: host.form.occupancy, motion: host.form.lexemes.motion,
        sense: host.form.lexemes.sense, rhythm: host.form.lexemes.rhythm,
        position: { ...host.position }, pin: this.hosts.getVisualPin(host.id),
        attack: this.hosts.getAttackVisualState(host.id), activity: this.hosts.getActivityVisualState(host.id),
        signal: this.hosts.getVisualSignal(host.id),
        volume: (() => {
          const f = this.hosts.getVolumePresenceFrame(host.id);
          return f ? { phase: f.phase, progress: f.progress, elapsedMs: f.elapsedMs,
            active: f.active, hazardActive: f.hazardActive, rect: { ...f.rect } } : undefined;
        })(),
      })),
      textures: this.textures.getTextureKeys().filter((key) => /insect16|human17|beast18|worm18|relic18|growth18|remnant18/.test(key) || key.startsWith('combat-flash-')),
    };
  }

  /** Read-only recorder sample. No teleport, invulnerability or timing overrides. */
  probeBuildLabState() {
    if (!import.meta.env.DEV || !this.devFixture || this.stagedEntry?.isActive() || this.nativeEntryFence?.isActive()) return null;
    return {
      elapsedMs: this.devElapsedMs, ended: this.runController.isRunEnded(),
      ...(this.devFixture.workshop ? {
        playerLayer: this.ai.getPlayerLayer(), playerFacing: this.player.getFacingAngle(), playerPitch: this.crystal?.pitch,
      } : {}),
      player: { ...this.player.getPosition() }, hp: this.combat.getHealth(), chaos: this.chaos.getValue(),
      chaosRate: this.chaos.getRate(), pollutionGrade: this.devFixture.pollutionGrade ?? null,
      forwardSight: this.visibility.getForwardSight(),
      volumeSightMultiplier: this.hosts.getVolumeSightMult(),
      attack: { ...this.combat.getAttackState() }, kindling: this.search.getCarriedKindling(),
      search: { prompt: this.search.getPrompt(), progress: this.search.getChannelProgress01(), remaining: this.search.getRemainingCount() },
      enemies: this.ai.getEnemies().map(enemy => ({ id: enemy.getId(), state: enemy.getState(),
        position: { ...enemy.getPosition() }, hp: this.combat.getEnemyHealth(enemy.getId()),
        detection: enemy.getDetection(), engaged: enemy.isEngaged(), visible: this.visibilityOnLayer(enemy.getPosition(), this.ai.getLayer(enemy.getId())) > 0 })),
      hosts: this.hosts.getToolTargets().map(host => ({ id: host.id, substrate: host.form.substrate,
        position: { ...host.position }, hazardReleased: host.hazardReleased,
        suppressionRemainingMs: host.suppressionRemainingMs, delayRemainingMs: host.delayRemainingMs,
        recoveryWarning: host.recoveryWarning,
        volume: (() => { const frame = this.hosts.getVolumePresenceFrame(host.id); return frame ? {
          phase: frame.phase, elapsedMs: frame.elapsedMs, hazardActive: frame.hazardActive,
        } : undefined; })() })),
    };
  }

  probeInspectEnemy(id: string, distance: number): boolean {
    if (!import.meta.env.DEV) return false;
    const enemy = this.ai.getEnemyById(id);
    const layer = this.tilemapRenderer.getLayer();
    const host = this.hosts.getSubjects().find((subject) => subject.id === id);
    if ((!enemy && !host) || !layer) return false;
    const p = enemy?.getPosition() ?? host!.position;
    for (const angle of [this.player.getFacingAngle() + Math.PI, Math.PI, 0, Math.PI / 2, -Math.PI / 2]) {
      const x = p.x + Math.cos(angle) * distance;
      const y = p.y + Math.sin(angle) * distance;
      const clear = [-10, 10].every((dx) => [-10, 10].every((dy) => {
        const tile = layer.getTileAtWorldXY(x + dx, y + dy);
        return tile && !tile.collides;
      }));
      if (!clear) continue;
      this.probePlacePlayer(x, y);
      return true;
    }
    return false;
  }

  probeReviewCoverage(id: string, coverage: CoverageId | null): void {
    if (import.meta.env.DEV) this.formVisuals.get(id)?.setReviewCoverage?.(coverage);
  }

  probeReviewProtection(enabled: boolean): void {
    if (import.meta.env.DEV) this.combat.setGodMode(enabled);
  }

  probeReviewHit(id: string, lethal: boolean): void {
    if (import.meta.env.DEV) this.combat.applyToolDamage(id, lethal ? 999 : 1);
  }

  probePlacePlayer(x: number, y: number): void {
    const sprite = this.player.getSprite();
    sprite.setPosition(x, y);
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    body?.reset(x, y);
    this.player.postUpdate();
  }

  probeSetSearchHeld(held: boolean): void {
    this.probeSearchHeld = held;
  }

  probeGetSearchState(): {
    prompt: string | null;
    progress: number | null;
    remaining: number;
    kindling: number;
    fragmentTypeId: string;
    seed: number;
    player: { x: number; y: number };
    nodes: ReadonlyArray<{
      id: string;
      kind: 'kindling' | 'contaminant';
      x: number;
      y: number;
      collected: boolean;
    }>;
  } {
    const pos = this.player.getPosition();
    return {
      prompt: this.search.getPrompt(),
      progress: this.search.getChannelProgress01(),
      remaining: this.search.getRemainingCount(),
      kindling: this.search.getCarriedKindling(),
      fragmentTypeId: this.layoutDebug.fragmentTypeId,
      seed: this.layoutDebug.seed,
      player: { x: pos.x, y: pos.y },
      nodes: this.search.getNodesProbe(),
    };
  }
}

function readRiftSeed(): number {
  const query = new URLSearchParams(window.location.search).get('riftSeed');
  if (query && Number.isFinite(Number(query))) return Number(query) >>> 0;
  const tagged = /^#rift=(\d+)$/.exec(window.location.hash);
  return tagged ? Number(tagged[1]) >>> 0 : Date.now() >>> 0;
}

function readRiftRecipeId(): string | undefined {
  if (!import.meta.env.DEV) return undefined;
  return new URLSearchParams(window.location.search).get('riftRecipe') || undefined;
}
