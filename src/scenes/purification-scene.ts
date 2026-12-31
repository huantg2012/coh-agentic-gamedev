import { weaponSpec, garmentSpec, gearOf, gearName } from '@/systems/arsenal/catalog';
import { gearQuality, offeringSummary } from '@/systems/arsenal/describe';
import { restoreProceduralWorld } from '@/managers/rift-recovery';
import { projectItemForPlayer } from '@/systems/contaminant-catalog';
import { outfitIcon, outfitModelId } from '@/systems/outfit/catalog';
import { equipmentLifecycleDefinition } from '@/systems/equipment-lifecycle';
import { prewarmRiftGenerator, prepareProceduralDeparture, installProceduralRiftRecovery, withPreparedProceduralRecovery } from '@/managers/rift-recovery';
import { prepareR100Presentation, discardPreparedR100Presentation } from '@/systems/r100-world-presentation';
import { loadCrystalModels } from '@/systems/crystal/admission';
import type { ModelBank } from '@/systems/crystal/models';
import type { WorldProductionMap } from '@/generation/world-study/production-map';
import { isPollutionGrade, type PollutionGrade } from '@/generation/world-study/pollution-grade';
import { R100_EXPEDITION_GRADES } from '@/generated/rift-expedition-grade-data';
import type { RiftCheckpoint } from '@/types/rift-checkpoint';
import { mix32 } from '@/generation/seed-fork';
import { SeededRandom } from '@/utils/random';
import { inventoryStore } from '@/systems/inventory-store';
import { getEquipmentLifecycle, type OfferingTransformResult } from '@/types/inventory-types';
import { inventoryPanel } from '@/ui/dom/inventory-panel';
import { openInventory, inventoryError } from '@/ui/inventory-presenter';
import { Haven, type LastLightState } from '../systems/haven/haven';
import { CHAMBER_DEVICE_ANCHORS, CHAMBER_DEVICE_BASES, CHAMBER_SPAWN_POINT, CHAMBER_CAMERA, CHAMBER_SIZE, CHAMBER_CONTACTS, CHAMBER_DEVICE_VISUAL_BOUNDS, REST_APPROACH, chamberFeetToPlayerPosition, type ChamberDevice } from '@/systems/last-light-layout';
import { LastLightLocomotion } from '@/systems/last-light-locomotion';
import type { LastLightInteractionKey } from '@/systems/last-light-interaction';
import { ChamberModule } from '@/entities/purification-chamber-module';
import { ChamberIntegritySelection } from '@/ui/chamber-integrity-lifecycle';
import { HavenNarration } from '@/ui/dom/haven-narration';
/**
 * Purification Scene - the base management walkable space.
 *
 * The authored Last Light geometry supplies the two terraces, west ramp, broken
 * forecourt and surviving gallery. Movement remains three-dimensional; projected
 * feet adapt the existing business/UI contracts. Haven owns the orbit camera.
 * Existing settlement, inventory and growth transactions remain scene owners.
 *
 * Scene data received: { kindlingGained: number, survived: boolean }
 * Scene data sent to RiftScene: { modifiers: SortieModifiers, cycle: number }
 */

import Phaser from 'phaser';
import { installPreparationNarration } from '@/narrative/preparation-narration-adapter';
import type { PreparationNarrationJourney } from '@/narrative/preparation-narration';
import { MenuEntryTransition } from './menu-entry-transition';
import { GAME_CONSTANTS } from '@/config/constants';
import { ACTIVE_CONTAMINANT_TYPES } from '@/generated/contaminant-data';
import { eventBus } from '@/core/event-bus';
import { Player } from '@/entities/player';
import { PURIFICATION_PLAYER_BODY, PURIFICATION_DEVICE_ANCHORS } from '@/systems/purification-collision';
import { gameState, type SortieModifiers } from '@/managers/game-state';
import { destinationAllowed, getDestination, selectDestination } from '@/managers/assimilation-destination';
import { DESTINATIONS } from '@/systems/assimilation-route';
import { audioManager } from '@/managers/audio-manager';
import { saveManager } from '@/managers/save-manager';
import { performAssimilationAdjustment, performHealingCycle, type HealingCycleResult } from '@/managers/healing-cycle';
import { bodyPercent, primaryName, sourceName, sourceRows } from '@/ui/assimilation-readout';
import { sourcePoints } from '@/managers/assimilation-progress';
import type { HealingChoice } from '@/ui/dom/healing-readout';
import { contaminantSystem } from '@/systems/contaminant-system';
import { growthSystem } from '@/systems/growth-system';
import { recoverGrowthFacts } from '@/systems/growth-evidence';
import { impactSystem } from '@/systems/impact-system';
import type { ForecastDisplay, ImpactResult } from '@/systems/impact-system';
import {
  createBoundaryShape,
} from '@/systems/boundary-shape';
import type { BoundaryShape } from '@/systems/boundary-shape';
import { createPurificationSurfaceTexture } from '@/systems/procedural-purification-surface';
import { stabilityTracker } from '@/systems/stability-tracker';
import { tideSystem } from '@/systems/tide-system';
import { allocationPanel } from '@/ui/dom/allocation-panel';
import { type IntegrityRect } from '@/ui/chamber-integrity-placement';
import { defensePanel } from '@/ui/dom/defense-panel';
import { growthPanel } from '@/ui/dom/growth-panel';
import { statusPanel } from '@/ui/dom/status-panel';
import { purificationHud } from '@/ui/dom/purification-hud';
import type { InteractionTarget } from '@/ui/dom/purification-hud';
import { impactResultPanel } from '@/ui/dom/impact-result-panel';
import { crossingSteps, RiftLoading } from '@/ui/dom/rift-loading';
import { pauseMenu } from '@/ui/dom/pause-menu';
import type { ChargeChangeEntry } from '@/ui/dom/impact-result-panel';
import type { PhaseChangeInfo } from '@/systems/tide-system';
import { TileType } from '@/types/game-types';
import { createGamePanel, getDomUiRoot, showToastInline, mountCrossing } from '@/ui/dom/panel-styles';
import { GameEvent } from '@/types/events';
import type { TileMapData } from '@/types/map-types';

// ---------------------------------------------------------------------------
// Map layout constants
// ---------------------------------------------------------------------------

const TILE = GAME_CONSTANTS.TILE_SIZE;
const COLS = GAME_CONSTANTS.PURIFICATION.MAP_COLS;
const ROWS = GAME_CONSTANTS.PURIFICATION.MAP_ROWS;
const WIDTH_PX = COLS * TILE;
const HEIGHT_PX = ROWS * TILE;
const CENTER_X = WIDTH_PX / 2;
const CENTER_Y = HEIGHT_PX / 2;

// Elliptical safe area (spec: ~12x10 usable tiles in a 14x12 map)
const ELLIPSE_RX = 5.2; // tiles
const ELLIPSE_RY = 5.0; // tiles

// Production operation anchors are distinct from the historical gym's floor example.
// Movement/proximity uses actor centers; authored floor geometry uses feet.
const CORE_POS = chamberFeetToPlayerPosition(CHAMBER_DEVICE_ANCHORS.core);
const STORAGE_POS = chamberFeetToPlayerPosition(CHAMBER_DEVICE_ANCHORS.storage);
const PURIFIER_POS = chamberFeetToPlayerPosition(CHAMBER_DEVICE_ANCHORS.purifier);
const RIFT_ENTRANCE_POS = chamberFeetToPlayerPosition(CHAMBER_DEVICE_ANCHORS.rift);
const DEFENSE_POS = chamberFeetToPlayerPosition(CHAMBER_DEVICE_ANCHORS.offering);
const GROWTH_POS = chamberFeetToPlayerPosition(CHAMBER_DEVICE_ANCHORS.growth);

/**
 * Build the tilemap using the dynamic boundary shape.
 * Tiles are FLOOR if their center is inside the boundary at 98% radius.
 * Used for visibility occluder grid only -- physics uses the smooth blob collider.
 */
/**
 * 练习场对照课用的落地底：与出击同一份边界 → 瓦片 → 地面纹理。
 * 潮汐取常态（强度 1.0 / 满潮）以免对照图随存档变。只读，不改生产路径。
 */
export function createPurificationFloorTexture(scene: Phaser.Scene, key: string): string {
  const interactionPts = [...Object.values(PURIFICATION_DEVICE_ANCHORS), { x: CENTER_X, y: 64 }];
  const shape = createBoundaryShape({
    ellipseRx: ELLIPSE_RX,
    ellipseRy: ELLIPSE_RY,
    tideIntensity: 1.0,
    tidePhase: 'crest',
    pressureSeed: 7919,
    interactionPoints: interactionPts,
    centerX: CENTER_X,
    centerY: CENTER_Y,
  });
  const tileMap = buildPurificationTileMap(shape);
  return createPurificationSurfaceTexture(scene, tileMap, key, shape, interactionPts);
}

function buildPurificationTileMap(shape: BoundaryShape): TileMapData {
  const tiles: number[][] = [];

  for (let row = 0; row < ROWS; row++) {
    const rowData: number[] = [];
    for (let col = 0; col < COLS; col++) {
      const worldX = (col + 0.5) * TILE;
      const worldY = (row + 0.5) * TILE;
      const nDist = shape.normalizedDist(worldX, worldY);
      rowData.push(nDist <= 0.98 ? TileType.FLOOR : TileType.WALL);
    }
    tiles.push(rowData);
  }

  return { cols: COLS, rows: ROWS, tileSize: TILE, tiles };
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------

export type WorldInteractionTarget = 'CORE' | 'STORAGE' | 'PURIFIER' | 'defense' | 'growth' | 'rift';

/** DEV routing is prepared before the departure transaction. Production owns all
 * inventory, cycle, save and transition work; the adapter only selects the scene. */
export interface PurificationDepartureData {
  readonly modifiers: SortieModifiers;
  readonly cycle: number;
  readonly loadout: ReturnType<typeof contaminantSystem.getSortieLoadout>;
}
export interface PurificationDevDeparture {
  readonly recoveryIdentity?: import('@/types/rift-checkpoint').RiftCheckpoint['identity'];
  start(data: PurificationDepartureData): void;
  cancel(): void;
}
export interface PurificationDevSession {
  prepareDeparture(): PurificationDevDeparture;
  onPause?(): void;
}

type ChamberAction = InteractionTarget['type'] | 'pause' | 'report'
  | { isOpen(): boolean; close(): void };

export class PurificationScene extends Phaser.Scene {
  private readonly player = new Player();
  private unsubscribeWeapon: (() => void) | null = null;
  private unsubscribeForecast: (() => void) | null = null;
  private unsubscribeOffering: (() => void) | null = null;
  private chamber: Haven | null = null;
  private locomotion: LastLightLocomotion | null = null;
  private readonly chamberState: LastLightState = {
    moduleHealth: { core: 1, storage: 1, purifier: 1 }, thickenLevel: 0,
    offeringCharge: 0, growthLevels: {}, activeTarget: null, player: { x: 0, y: 0 }, lamp: { x: 0, y: 0 },
    worldPlayer: { x: 3.8, y: 0, z: 3.8 }, facingYaw: 0, walking: false, resting: false,
  };
  private readonly integritySelection = new ChamberIntegritySelection<'CORE' | 'STORAGE' | 'PURIFIER'>();
  private observationDelta = 0;
  private lastDiagnosticAt = -Infinity;
  private get resting() { return this.locomotion?.rest.requested ?? false; }
  private havenNarration = new HavenNarration();
  private get restGate() { return !!this.locomotion?.rest.active && !this.locomotion.rest.settled; }
  private coreModule!: ChamberModule;
  private storageModule!: ChamberModule;
  private purifierModule!: ChamberModule;

  private interactKey: Phaser.Input.Keyboard.Key | null = null;
  private pendingAction: ChamberAction | null = null;
  private escKey: Phaser.Input.Keyboard.Key | null = null;
  private saveRetryTimer: number | null = null;
  private tabKey: Phaser.Input.Keyboard.Key | null = null;
  private runKey: Phaser.Input.Keyboard.Key | null = null;
  private transitioning = false;
  private devSession: PurificationDevSession | null = null;
  private productionDeparture: RiftCheckpoint['identity'] | null = null;
  private preparedDepartureWorld: WorldProductionMap | null = null;
  private preparationNarration: PreparationNarrationJourney | null = null;
  private departureGrade: PollutionGrade = 'low';
  private departureLoading: RiftLoading | null = null;
  private departureAbort: AbortController | null = null;
  private releaseIdleGenerator?: () => void;
  private devDeparture: PurificationDevDeparture | null = null;
  private menuEntry: MenuEntryTransition | null = null;
  private transitionDelay: Phaser.Time.TimerEvent | null = null;
  private transitionOverlay: HTMLDivElement | null = null;
  private interactionFocused = false;
  private focusGate: Phaser.Time.TimerEvent | null = null;
  private readonly interactionWorldPoint = { x: 0, y: 0 };
  private interactionModule: ChamberModule | null = null;
  private readonly interactionScreenAnchor = { x: 0, y: 0 };
  private readonly interactionPlayerBounds = new Phaser.Geom.Rectangle();
  private shuttingDown = false;
  private cleanupComplete = false;
  private cleanupStage = 'ready';
  private panelClosedAt = 0;
  private lastBoundaryPulseAt = -10000;
  /** Same nearest overlap as the prompt bar; passed into 存续报告身份带. */
  private lastOverlapType: InteractionTarget['type'] | null = null;

  // E3: Track stability milestones already shown
  private lastStabilityMilestone = 0;

  constructor() {
    super({ key: 'PurificationScene' });
  }

  create(data?: { kindlingGained?: number; survived?: boolean; fromMenu?: boolean; menuEntry?: MenuEntryTransition; devSession?: PurificationDevSession }): void {
    this.havenNarration.destroy();
    this.havenNarration = new HavenNarration();
    this.preparationNarration?.destroy();
    this.preparationNarration = installPreparationNarration().createJourney();
    this.shuttingDown = false;
    this.cleanupComplete = false;
    this.pendingAction = null;
    this.lastDiagnosticAt = -Infinity;
    this.devSession = import.meta.env?.DEV ? data?.devSession ?? null : null;
    this.devDeparture = null;
    this.productionDeparture = null;
    this.preparedDepartureWorld = null;
    this.menuEntry = data?.menuEntry ?? null;
    this.lastOverlapType = null;
    this.integritySelection.reset();
    this.observationDelta = 0;
    // Determine if this is a return from rift (vs. menu/load entry)
    const ledger = inventoryStore.getRun();
    const isReturnFromRift = ledger?.status === 'settled' ? !ledger.baseSettled : !data?.fromMenu && data?.kindlingGained !== undefined;
    const survived = ledger?.status === 'settled' ? ledger.outcome === 'extract' : data?.survived;
    const kindlingGained = ledger?.status === 'settled' ? ledger.kindlingGained ?? 0 : data?.kindlingGained ?? 0;

    // Stability milestone crossed by this visit's extraction bonus, if any (Slice 5.5
    // D5: this used to fire through the STABILITY_CHANGED event, but the listener is
    // registered later in create() — after this addProgress() call — so it never
    // actually reached `onStabilityChanged` (a pre-existing gap this batch closes by
    // computing the crossing here, directly, instead of relying on the event for this
    // particular trigger). Captured before/after so the merged notice below reports
    // exactly what changed on this return, no more/no less.
    let stabilityMilestoneMessage: string | null = null;

    // Impact only triggers on return from rift, not on menu/load entry
    let impactResult: ReturnType<typeof impactSystem.run> = { skipped: true, damages: [], intensity: 0 };
    let chargeChanges: ChargeChangeEntry[] = [];
    let phaseChange: PhaseChangeInfo | null = null;
    let transformResults: OfferingTransformResult[] = [];
    // Captured BEFORE run() consumes/regenerates the forecast, so this is exactly what
    // the player saw on their way out — the prediction this impact is judged against
    // (Slice 5.5 D5 "预告 vs 实际", IA §S8).
    let predictedForecast: ForecastDisplay | null = null;

    const recoveryReturn = isReturnFromRift && ledger;
    const impactRandom = recoveryReturn ? new SeededRandom(mix32(0, `return:${ledger.id}:impact`)) : null;
    const forecastRandom = recoveryReturn ? new SeededRandom(mix32(0, `return:${ledger.id}:forecast`)) : null;
    const saved = saveManager.commitWorldTransaction(() => {
    growthSystem.recordReturn(recoverGrowthFacts(inventoryStore.getState(), tideSystem.getState(), gameState.getCycle()));
    // Credit kindling from the rift run (spec rule 10)
    if (isReturnFromRift && survived && kindlingGained > 0) {
      gameState.addKindling(kindlingGained);
    }

    if (isReturnFromRift) {
      // Sync impact intensity from tide system
      gameState.setImpactIntensity(tideSystem.getCurrentIntensity());

      // Snapshot defense slot charges before applying impact (for D2 visualization)
      const chargesBefore = this.snapshotDefenseCharges();

      // Every offered item participates in this impact before completing its offering.
      const offeringIds = inventoryStore.getOfferingItems().map(item => item?.id ?? null);
      const isHighTide = tideSystem.isHighTide();
      predictedForecast = impactSystem.getForecastReading(growthSystem.getLevel('growth_forecast_clarity'));
      impactResult = impactSystem.run(contaminantSystem.getDefenseSlotted(), offeringIds, impactRandom ? () => impactRandom.next() : undefined, stabilityTracker.getProgress());
      if (!impactResult.skipped) {
        const finished = contaminantSystem.finishOfferingImpact(isHighTide, impactResult.defenseResult?.bonusCharges ?? {}, offeringIds, `impact:${ledger?.id ?? gameState.getCycle()}`);
        if (!finished.ok) throw new Error(`Offering settlement failed: ${finished.error}`);
        transformResults = finished.value;
        chargeChanges = this.computeChargeChanges(chargesBefore, transformResults);
      }

      // Advance tide cycle after impact resolves (E1: capture phase change)
      phaseChange = tideSystem.advanceCycle(gameState.getModules().every(module => module.hp > 0) && !(impactResult.newlyZeroModules ?? 0));
      growthSystem.recordReturn({
        impactOccurred: !impactResult.skipped,
        offeringCompleted: transformResults.length > 0,
        toolRevealed: transformResults.some(result => {
          const item = inventoryStore.getItem(result.itemId);
          return item?.kind === 'contaminant' && projectItemForPlayer(item.contaminant).slot !== null;
        }),
        leftFiniteCrest: phaseChange?.from === 'crest' && phaseChange.to !== 'crest',
      });
      const beforeProgress = stabilityTracker.getProgress();
      stabilityTracker.recordReturn({ extracted: !!survived, newlyZeroModules: impactResult.newlyZeroModules ?? 0, phaseChange });
      stabilityMilestoneMessage = this.findCrossedStabilityMilestone(beforeProgress, stabilityTracker.getProgress());
    }

    // Generate the non-spatial forecast (target module + severity) for the NEXT impact
    // (DEC-034), plus retrograde's extra lookahead layer for the impact after that (previewed
    // via a pure, RNG-free peek at tide state). Intensity/clarity/peek are read here and
    // passed in so impact-system.ts doesn't import tideSystem/growthSystem directly
    // (DEC-ARCH-002) — see its generateForecast() doc.
    impactSystem.generateForecast(
      tideSystem.getCurrentIntensity(),
      growthSystem.getModifiers().forecastClarity,
      tideSystem.peekNextIntensity(),
      forecastRandom ? () => forecastRandom.next() : undefined,
    );

    if (isReturnFromRift && ledger?.status === 'settled') {
      gameState.settleAssimilationTrip(ledger, !impactResult.skipped);
      inventoryStore.markBaseSettled();
    }
    inventoryStore.ensureStarter(recoveryReturn ? `WPN_replacement:${ledger.id}` : undefined);
    });

    this.transitioning = false;

    // E3: Initialize stability milestone tracker
    this.lastStabilityMilestone = Math.floor(stabilityTracker.getProgress() / 25) * 25;

    // One sole-space layout drives drawing, solid boundaries and operation anchors.
    this.physics.world.setBounds(0, 0, CHAMBER_SIZE.width, CHAMBER_SIZE.height);
    const camera = this.cameras.main;
    camera.setZoom(CHAMBER_CAMERA.zoom).setBackgroundColor('rgba(0,0,0,0)').setRoundPixels(true);
    camera.centerOn(CHAMBER_CAMERA.x, CHAMBER_CAMERA.y);
    // Menu closures can fall between frames. The input event and the
    // following camera step must consult the same live conditions.
    this.chamber = new Haven(this, () => this.sys.isActive() && !this.shuttingDown && !this.transitioning &&
      !this.isAnyPanelOpen() && !this.resting && !this.restGate && !pauseMenu.isOpen() && !this.menuEntry);
    this.player.create(this, {
      spawn: chamberFeetToPlayerPosition(CHAMBER_SPAWN_POINT), depth: 100 + CHAMBER_SPAWN_POINT.y, facing: 'right',
      body: PURIFICATION_PLAYER_BODY, movementMode: 'constrained', relativeLook: (_, angle) => angle, externalLampGround: true, externalPresentation: true,
    });
    this.locomotion = new LastLightLocomotion(this.player);
    const syncWeapon = (): void => {
      const id = inventoryStore.getEquipment().weaponId;
      const item = id ? inventoryStore.getItem(id) : undefined;
      const weapon = item?.kind === 'weapon' ? weaponSpec(item.weapon) : undefined;
      if (this.chamber) this.chamber.equipped = !!weapon;
      this.player.setWeaponVisual(weapon?.quality ?? null, weapon?.variant ?? 'standard');
    };
    syncWeapon();
    this.unsubscribeWeapon = inventoryStore.subscribe(syncWeapon);
    this.coreModule = new ChamberModule(this, 'CORE', CORE_POS, {
      base: CHAMBER_DEVICE_BASES.core, bounds: CHAMBER_DEVICE_VISUAL_BOUNDS.core,
      project: () => this.chamber?.bounds('core'),
    });
    this.storageModule = new ChamberModule(this, 'STORAGE', STORAGE_POS, {
      base: CHAMBER_DEVICE_BASES.storage, bounds: CHAMBER_DEVICE_VISUAL_BOUNDS.storage,
      project: () => this.chamber?.bounds('storage'),
    });
    this.purifierModule = new ChamberModule(this, 'PURIFIER', PURIFIER_POS, {
      base: CHAMBER_DEVICE_BASES.purifier, bounds: CHAMBER_DEVICE_VISUAL_BOUNDS.purifier,
      project: () => this.chamber?.bounds('purifier'),
    });
    this.syncInvestmentVisuals();
    this.updateChamberVisuals(0, 0);
    let offeredIds = inventoryStore.getOfferingItems().flatMap(item => item ? [item.id] : []);
    this.unsubscribeOffering = inventoryStore.subscribe(() => {
      const next = inventoryStore.getOfferingItems().flatMap(item => item ? [item.id] : []);
      // Inventory observers publish only after its transaction is durable.
      if (next.some(id => !offeredIds.includes(id))) this.chamber?.pulse('offering', 'offering');
      offeredIds = next;
    });

    // Purification HUD (DOM overlay)
    purificationHud.create(() => this.openStatusPanel(), type => {
      // Reject a stale click if walking or a camera handoff changed the target.
      if (this.shuttingDown || this.transitioning || this.menuEntry || !this.scene.isActive()) return;
      const current = this.resting ? 'stand' : this.findNearestTarget()?.type;
      if (type === current) this.interact(type);
    });
    this.unsubscribeForecast = inventoryStore.subscribe(() => {
      impactSystem.generateForecast(tideSystem.getCurrentIntensity(), growthSystem.getModifiers().forecastClarity,
        tideSystem.peekNextIntensity());
      purificationHud.refresh();
    });
    if (this.menuEntry) {
      purificationHud.setEntryVisible(false);
      this.player.setInputEnabled(false);
      this.player.getSprite().setVelocity(0, 0);
    }

    // Input
    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.interactKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, true, false);
      this.escKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, true, false);
      this.tabKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TAB, true, false);
      // Phaser may replay the same native event until POST_STEP and clears
      // JustDown on keyup. Keep the first intent, even on a brief tap, and
      // never reinterpret a key pressed inside a now-closed panel.
      const seen = new WeakSet<KeyboardEvent>();
      const press = (key: Phaser.Input.Keyboard.Key, event: KeyboardEvent) => {
        if (event.repeat || seen.has(event)) return;
        seen.add(event);
        if (this.pendingAction || this.menuEntry || this.transitioning || this.shuttingDown ||
          !this.scene.isActive() || pauseMenu.isOpen() || saveManager.hasPendingSave()) return;
        if (key === this.interactKey) {
          if (!this.isAnyPanelOpen()) this.pendingAction = this.lastOverlapType;
        } else if (key === this.tabKey) {
          if (statusPanel.isOpen()) this.pendingAction = statusPanel;
          else if (!this.resting && !this.restGate && !this.isAnyPanelOpen()) this.pendingAction = 'report';
        } else if (this.resting) {
          this.pendingAction = 'stand';
        } else {
          const panel = [impactResultPanel, allocationPanel, defensePanel, growthPanel, statusPanel]
            .find(p => p.isOpen());
          if (panel) this.pendingAction = panel;
          else if (!this.restGate && !this.isAnyPanelOpen()) this.pendingAction = 'pause';
        }
      };
      for (const key of [this.interactKey, this.escKey, this.tabKey]) key.on('down', press);
      // Phaser maps both Shift keys to SHIFT. Leave panel shortcuts untouched.
      this.runKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT, false, false);
    }

    // C2: Listen for allocation confirmed to flash modules
    eventBus.on(GameEvent.ALLOCATION_CONFIRMED, this.onAllocationConfirmed);
    eventBus.on(GameEvent.GROWTH_PURCHASED, this.onGrowthPurchased);

    // E3: Listen for stability changes
    eventBus.on(GameEvent.STABILITY_CHANGED, this.onStabilityChanged);

    // Post-update for visibility sync
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    this.events.on(Phaser.Scenes.Events.PAUSE, this.stopMovement, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.stopMovement, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.stopMovement, this);
    this.events.on(Phaser.Scenes.Events.PAUSE, this.onNarrationPause, this);
    this.events.on(Phaser.Scenes.Events.RESUME, this.onNarrationResume, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    // Show impact result on arrival (player must dismiss before interacting).
    // Slice 5.5 D5: the tide-phase-change and stability-milestone notices that used to
    // chain as separate "knowledge  " overlays after this panel are now rendered as a
    // trailing section INSIDE it — one blocking notification per return, not three.
    // Exemption suppresses damage, not the return report. Snapshot unchanged HP
    // for the first return without asking the impact/defense systems to run again.
    const reportDamages = impactResult.skipped
      ? gameState.getModules().map(module => ({ moduleId: module.id, damage: 0, newHp: module.hp }))
      : impactResult.damages;
    let arrivalPublished = false;
    const publishArrival = () => {
      if (this.shuttingDown || arrivalPublished) return;
      arrivalPublished = true;
      if (isReturnFromRift) {
        if (!impactResult.skipped) {
          this.playImpactAudio(impactResult);
          this.cameras.main.shake(300, 0.005);
        }
        this.player.setInputEnabled(false);
        impactResultPanel.show(reportDamages, impactResult.intensity, () => {
          this.consumeEntryKeys();
          this.panelClosedAt = this.time.now;
          this.player.setInputEnabled(!this.menuEntry && !saveManager.hasPendingSave());
          purificationHud.refresh();
          this.startIsolationBed();
          // B3: Show new tool toast after the merged panel is dismissed (Channel B —
          // non-blocking, so it doesn't re-introduce a second confirmation step).
          this.showNewToolToast(transformResults);
          // A reveal already owns this beat. Do not add another sentence over it.
          if (transformResults.length === 0) this.havenNarration.queueArrival(survived ? 'haven.return' : 'haven.return-lost');
        }, {
          firstReturnExempt: impactResult.skipped,
          returnTreatment: gameState.getAssimilation() > 0 && gameState.getAssimilationOpportunity()?.impactOccurred
            ? '获得一次定向疗愈机会。下次出发前，可在培养藏选择要减轻的来源。' : undefined,
          chargeChanges: chargeChanges.length > 0 ? chargeChanges : undefined,
          defenseResult: impactResult.defenseResult,
          baseDamagePerModule: impactResult.baseDamagePerModule,
          forecastPrediction: predictedForecast,
          actualPrimaryModuleId: impactResult.primaryModuleId,
          actualSeverity: impactResult.trueSeverity,
          phaseChange,
          stabilityMilestoneMessage,
        });
      } else {
        this.startIsolationBed();
        this.havenNarration.queueArrival('haven.arrival');
        if (!this.menuEntry) this.player.setInputEnabled(true);
      }
    };
    // A reveal is knowledge the player cannot unlearn. Publish it only after the
    // same settled candidate is durable; retry saving, never run the impact twice.
    if (saved) publishArrival();
    else {
      this.player.setInputEnabled(false);
      this.requestSaveRetry(publishArrival);
    }
    this.menuEntry?.arrive(this,
      () => purificationHud.setEntryVisible(true),
      () => {
        this.consumeEntryKeys();
        this.menuEntry = null;
        this.player.setInputEnabled(!saveManager.hasPendingSave() && !impactResultPanel.isOpen());
      },
    );
  }

  private consumeEntryKeys(): void {
    this.pendingAction = null;
  }

  update(time: number, delta: number): void {
    this.observationDelta = delta;
    if (this.transitioning || this.shuttingDown) return;

    this.player.update(delta);
    const yaw = this.chamber?.controls(delta) ?? 0;
    const transferring = this.restGate;
    this.locomotion?.update(delta, yaw, this.runKey?.isDown);
    if (transferring && !this.restGate) {
      if (this.resting) {
        this.havenNarration.sit();
      } else {
        this.consumeEntryKeys();
        this.panelClosedAt = this.time.now;
      }
    }

    const pos = this.player.getPosition();
    this.tickPurificationAudio(time, pos);

    // Modules consume the same physical eligibility as the prompt and E action.
    const canInteract = (device: ChamberDevice): boolean => this.locomotion?.canInteract(device) ?? false;
    this.coreModule.update(canInteract('core'));
    this.storageModule.update(canInteract('storage'));
    this.purifierModule.update(canInteract('purifier'));

    const target: InteractionTarget | null = this.resting
      ? { type: 'stand', distance: 0, approaching: this.restGate } : this.findNearestTarget();
    this.lastOverlapType = target?.type ?? null;
    purificationHud.setPromptVisible(!this.isAnyPanelOpen() && (this.resting || !this.restGate));
    purificationHud.setReportAvailable(!this.resting && !this.restGate);
    purificationHud.updatePrompt(target);
    this.havenNarration.tick(delta, {
      blocked: this.isAnyPanelOpen() || pauseMenu.isOpen() || !!this.menuEntry || this.interactionFocused,
      resting: this.resting, moving: this.player.isMoving(), target: target?.type ?? null,
    });

    this.updateChamberVisuals(time, delta);
    if (import.meta.env.DEV && time - this.lastDiagnosticAt >= 200) {
      this.lastDiagnosticAt = time;
      // Read-only, DOM-backed diagnostics for browser verification. No command
      // bridge, position setters or save-state editing is exposed.
      getDomUiRoot().dataset.lastLightState = JSON.stringify(this.probeJourneyState());
    }

    // Keep the world alive while discarding button edges during the entry.
    // Retain held-key state so OS repeat cannot become a fresh E/Esc/Tab press.
    if (this.menuEntry || saveManager.hasPendingSave()) {
      this.consumeEntryKeys();
      return;
    }

    // Recheck the original target after movement, transitions and focus changes.
    const action = this.pendingAction;
    this.pendingAction = null;
    if (!action || pauseMenu.isOpen()) return;
    if (typeof action === 'object') {
      if (action.isOpen()) {
        action.close();
        this.panelClosedAt = this.time.now;
      }
    } else if (action === 'pause') {
      if (!this.resting && !this.restGate && !this.isAnyPanelOpen() && this.time.now - this.panelClosedAt > 150) {
        if (this.devSession?.onPause) this.devSession.onPause();
        else pauseMenu.open(this);
      }
    } else if (action === 'report') {
      this.openStatusPanel();
    } else if (action === target?.type) {
      this.interact(action);
    }
  }

  debugReadout() {
    if (this.shuttingDown || this.menuEntry || this.transitioning || this.departureAbort || this.saveRetryTimer) return;
    return { position: this.player.getPosition(), facing: this.player.getFacingAngle() };
  }

  /** Isolated journey diagnostics only. No commands, inventory writes or position setters. */
  probeJourneyState(): Record<string, unknown> | null {
    if (!import.meta.env?.DEV || this.shuttingDown) return null;
    return { player: { ...this.player.getPosition() }, route: this.locomotion?.getRoute(), transitioning: this.transitioning,
      pendingSave: saveManager.hasPendingSave(), worldPlayer: this.locomotion?.getWorldPosition(),
      resting: this.resting, rest: REST_APPROACH, nearTarget: this.lastOverlapType, fps: this.game.loop.actualFps,
      camera: { zoom: this.cameras.main.zoom, scrollX: this.cameras.main.scrollX, scrollY: this.cameras.main.scrollY },
      devices: { core: { ...CORE_POS }, storage: { ...STORAGE_POS }, purifier: { ...PURIFIER_POS },
        entrance: { ...RIFT_ENTRANCE_POS }, offering: { ...DEFENSE_POS }, growth: { ...GROWTH_POS } },
      panels: { inventory: inventoryPanel.isOpen(), status: statusPanel.isOpen(), offering: defensePanel.isOpen(),
        impact: impactResultPanel.isOpen(), allocation: allocationPanel.isOpen(), growth: growthPanel.isOpen() } };
  }

  // ------------------------------------------------------------------ private

  private interact(type: InteractionTarget['type']): void {
    if (this.isAnyPanelOpen() || pauseMenu.isOpen() || (!this.resting && this.restGate)) return;
    switch (type) {
      case 'core': this.openAllocationPanel('CORE'); break;
      case 'storage': this.openAllocationPanel('STORAGE'); break;
      case 'purifier': this.openAllocationPanel('PURIFIER'); break;
      case 'defense': this.openDefensePanel(); break;
      case 'growth': this.openGrowthPanel(); break;
      case 'rest': this.sitDown(); break;
      case 'stand': this.standUp(); break;
      case 'rift': this.enterRift(); break;
    }
  }

  /** One physical candidate drives both the visible prompt and this frame's E action. */
  private findNearestTarget(): InteractionTarget | null {
    if (!this.locomotion) return null;
    const previous: LastLightInteractionKey | null = this.lastOverlapType === 'defense' ? 'offering'
      : this.lastOverlapType === 'stand' ? null : this.lastOverlapType;
    const key = this.locomotion.getNearestInteraction(previous);
    if (!key) return null;
    const type = key === 'offering' ? 'defense' : key;
    const distance = this.locomotion.getInteractionDistance(key);
    const module = key === 'core' ? this.coreModule : key === 'storage' ? this.storageModule
      : key === 'purifier' ? this.purifierModule : null;
    const hp = module?.getHpData();
    return { type, distance, moduleData: hp && module
      ? { hp: hp.hp, maxHp: hp.maxHp, effectPct: key === 'purifier' ? 0 : module.getEffectPct() }
      : undefined };
  }

  private sitDown(): void {
    if (this.resting || this.restGate || this.isAnyPanelOpen() || !this.locomotion?.canRest()) return;
    this.locomotion.beginRest();
  }

  private standUp(): void {
    if (!this.resting) return;
    this.locomotion?.rest.leave();
    this.havenNarration.stand();
  }

  private stopMovement(): void {
    this.consumeEntryKeys();
    this.chamber?.resetControls();
    this.runKey?.reset();
    this.locomotion?.resetMomentum();
  }

  private readonly onNarrationPause = (): void => this.havenNarration.setPaused(true);
  private readonly onNarrationResume = (): void => this.havenNarration.setPaused(false);

  private startIsolationBed(): void {
    audioManager.playBGM('bgm-pp-isolation-drone');
    audioManager.playAmbient('amb-pp-mechanical-hum');
  }

  private playImpactAudio(result: ImpactResult): void {
    audioManager.playSFX('sfx-impact-start');
    audioManager.playSFX('sfx-ui-warning');
    audioManager.playBGM('bgm-impact-pressure', 2, { loop: false });
    result.damages.forEach((entry, i) => {
      this.time.delayedCall(200 * (i + 1), () => {
        if (entry.damage === 0) {
          audioManager.playSFX('sfx-impact-survive', { priority: 'low' });
        } else if (entry.newHp === 0) {
          audioManager.playSFX('sfx-impact-break');
        } else {
          audioManager.playSFX('sfx-impact-hit');
        }
      });
    });
  }

  private tickPurificationAudio(time: number, pos: { x: number; y: number }): void {
    const contact = Object.values(CHAMBER_CONTACTS).reduce((nearest, candidate) =>
      Math.hypot(candidate.x - pos.x, candidate.y - pos.y)
      < Math.hypot(nearest.x - pos.x, nearest.y - pos.y) ? candidate : nearest);
    if (Math.hypot(pos.x - contact.x, pos.y - contact.y) < 56 && time - this.lastBoundaryPulseAt >= 10000) {
      this.lastBoundaryPulseAt = time;
      audioManager.playSpatialSFX('sfx-pp-boundary-pulse', contact, pos);
    }
  }

  private readonly onGrowthPurchased = (payload: { upgradeId: string; newLevel: number }): void => {
    audioManager.playSFX('sfx-ui-click');
    this.chamber?.pulse('growth', payload.upgradeId === 'thicken' ? 'thicken' : 'player');
    this.syncInvestmentVisuals();
    purificationHud.refresh();
  };

  private onPostUpdate(): void {
    if (this.shuttingDown) return;
    this.player.postUpdate();
    const actorBounds = this.chamber?.getActorBounds(this.interactionPlayerBounds) ?? this.player.getVisualBounds(this.interactionPlayerBounds);
    const modules = [this.coreModule, this.storageModule, this.purifierModule];
    const focused = this.interactionModule?.id ?? null;
    const masked = this.resting || this.transitioning || !!this.menuEntry || pauseMenu.isOpen()
      || (this.isAnyPanelOpen() && focused === null);
    const candidates = modules.map(mod => ({ id: mod.id, ...(this.locomotion?.getObservation(mod.id) ?? { distance: Infinity, visible: false }) }));
    const observation = this.integritySelection.update(this.observationDelta,
      masked ? [] : candidates, masked ? null : focused);
    const camera = this.cameras.main;
    const left = camera.scrollX + camera.width * camera.originX * (1 - 1 / camera.zoom);
    const top = camera.scrollY + camera.height * camera.originY * (1 - 1 / camera.zoom);
    const viewport = { left: left + 8 / camera.zoom, top: top + 8 / camera.zoom,
      right: left + (camera.width - 8) / camera.zoom, bottom: top + (camera.height - 8) / camera.zoom };
    for (const mod of modules) {
      const blocked = masked || !candidates.find(candidate => candidate.id === mod.id)?.visible
        || (focused !== null && focused !== mod.id);
      mod.setObservationActive(!blocked && observation.selectedId === mod.id && observation.active, blocked);
      mod.syncIntegrityReadout(actorBounds, actorBounds.centerX, { viewport, reserved: this.integrityReservedBounds(mod.id) });
    }
    this.chamber?.getLampPosition(this.chamberState.lamp);

  }

  private isAnyPanelOpen(): boolean {
    return inventoryPanel.isOpen() || saveManager.hasPendingSave() || this.interactionFocused || allocationPanel.isOpen() || defensePanel.isOpen() || growthPanel.isOpen() || statusPanel.isOpen() || impactResultPanel.isOpen();
  }

  private openAllocationPanel(moduleId: 'CORE' | 'STORAGE' | 'PURIFIER'): void {
    if (this.resting || this.restGate || this.isAnyPanelOpen() || this.transitioning || this.menuEntry || this.shuttingDown) return;
    const mod = moduleId === 'CORE' ? this.coreModule : moduleId === 'STORAGE' ? this.storageModule : this.purifierModule;
    this.focusWorldInteraction(CHAMBER_DEVICE_BASES[moduleId.toLowerCase() as 'core' | 'storage' | 'purifier'], 320, mod);
    allocationPanel.open(moduleId, () => this.restoreInteractionFocus(), {
      getAnchor: this.getInteractionScreenAnchor,
      getIntegrityGeometry: () => this.getIntegrityScreenGeometry(moduleId),
      getIntegrityPresentation: input => mod.getFocusedIntegrityPresentation(input),
      onIntegrityClose: () => mod.setInteractionReadoutActive(false),
      subscribeFrame: update => {
        this.game.events.on(Phaser.Core.Events.PRE_RENDER, update);
        return () => this.game.events.off(Phaser.Core.Events.PRE_RENDER, update);
      },
    });
  }

  /** Review controls and proximity interaction share the same production paths. */
  public openWorldInteraction(target: WorldInteractionTarget): void {
    switch (target) {
      case 'CORE': case 'STORAGE': case 'PURIFIER': this.openAllocationPanel(target); break;
      case 'defense': this.openDefensePanel(); break;
      case 'growth': this.openGrowthPanel(); break;
      case 'rift': this.enterRift(); break;
    }
  }

  /** A review screen switch must not leave a restore tween in a paused scene. */
  public cancelWorldInteraction(): void {
    this.restoreInteractionFocus(true);
  }

  public openCoreAllocationSample(): void {
    this.openWorldInteraction('CORE');
  }

  public cancelCoreAllocationSample(): void {
    this.cancelWorldInteraction();
  }

  private readonly getInteractionScreenAnchor = (): { x: number; y: number } => {
    const target = this.chamber?.anchor();
    if (target) return target;
    const camera = this.cameras.main;
    const originX = camera.width * camera.originX;
    const originY = camera.height * camera.originY;
    // Phaser zooms around the viewport origin, not its top-left corner.
    this.interactionScreenAnchor.x = camera.x + originX + (this.interactionWorldPoint.x - camera.scrollX - originX) * camera.zoom;
    this.interactionScreenAnchor.y = camera.y + originY + (this.interactionWorldPoint.y - camera.scrollY - originY) * camera.zoom;
    return this.interactionScreenAnchor;
  };

  private integrityReservedBounds(moduleId: 'CORE' | 'STORAGE' | 'PURIFIER'): IntegrityRect[] {
    if (this.interactionFocused) return [];
    return (Object.keys(CHAMBER_DEVICE_BASES) as ChamberDevice[])
      .filter(id => id !== moduleId.toLowerCase())
      .map(id => this.chamber?.bounds(id))
      .filter((rect): rect is IntegrityRect => !!rect);
  }

  /** Project the actual module silhouette and complete actor into DOM logical pixels. */
  private getIntegrityScreenGeometry(moduleId: 'CORE' | 'STORAGE' | 'PURIFIER') {
    const camera = this.cameras.main;
    const ox = camera.width * camera.originX, oy = camera.height * camera.originY;
    const project = (rect: IntegrityRect): IntegrityRect => ({
      left: camera.x + ox + (rect.left - camera.scrollX - ox) * camera.zoom,
      right: camera.x + ox + (rect.right - camera.scrollX - ox) * camera.zoom,
      top: camera.y + oy + (rect.top - camera.scrollY - oy) * camera.zoom,
      bottom: camera.y + oy + (rect.bottom - camera.scrollY - oy) * camera.zoom,
    });
    const mod = moduleId === 'CORE' ? this.coreModule : moduleId === 'STORAGE' ? this.storageModule : this.purifierModule;
    return {
      device: project(mod.getWorldBounds()),
      player: project(this.chamber?.getActorBounds(this.interactionPlayerBounds) ?? this.player.getVisualBounds(this.interactionPlayerBounds)),
      playerX: this.interactionPlayerBounds.centerX,
      hysteresis: 8 * camera.zoom,
      reserved: this.integrityReservedBounds(moduleId).map(project),
    };
  }

  private focusWorldInteraction(point: Readonly<{ x: number; y: number }>, screenX: number, mod: ChamberModule | null = null): void {
    this.player.setInputEnabled(false);
    this.interactionWorldPoint.x = point.x;
    const device = (Object.keys(CHAMBER_DEVICE_BASES) as ChamberDevice[]).find(id => CHAMBER_DEVICE_BASES[id] === point);
    const bounds = device ? CHAMBER_DEVICE_VISUAL_BOUNDS[device] : undefined;
    this.interactionWorldPoint.y = point.y + (bounds ? (bounds[1] + bounds[3]) / 2 : -24);
    this.interactionModule = mod;
    mod?.setInteractionReadoutActive(true);
    this.interactionFocused = true;
    this.chamber?.focus(device ?? null, screenX);
  }

  private restoreInteractionFocus(immediate = false): void {
    this.focusGate?.remove(false);
    this.focusGate = null;
    if (this.shuttingDown) {
      this.interactionFocused = false;
      this.interactionModule = null;
      return;
    }
    if (!this.interactionFocused) return;
    this.chamber?.focus(null, undefined, immediate);
    const finish = (): void => {
      this.interactionModule?.setInteractionReadoutActive(false);
      this.interactionModule = null;
      this.interactionFocused = false;
      this.focusGate = null;
      if (this.shuttingDown) return;
      this.panelClosedAt = this.time.now;
      this.player.setInputEnabled(!this.isAnyPanelOpen());
      purificationHud.refresh();
    };
    if (immediate) finish();
    else this.focusGate = this.time.delayedCall(180, finish);
  }

  private openDefensePanel(): void {
    if (this.resting || this.restGate || this.isAnyPanelOpen() || this.transitioning || this.menuEntry || this.shuttingDown) return;
    this.focusWorldInteraction(CHAMBER_DEVICE_BASES.offering, 184);
    defensePanel.open(() => this.restoreInteractionFocus(), { getAnchor: this.getInteractionScreenAnchor });
  }

  private openGrowthPanel(): void {
    if (this.resting || this.restGate || this.isAnyPanelOpen() || this.transitioning || this.menuEntry || this.shuttingDown) return;
    this.focusWorldInteraction(CHAMBER_DEVICE_BASES.growth, 184);
    growthPanel.open(() => this.restoreInteractionFocus(), { getAnchor: this.getInteractionScreenAnchor },
      choice => this.performHealing(choice));
  }

  private performHealing(choice: HealingChoice): void {
    if (this.transitioning || this.shuttingDown || this.menuEntry || saveManager.hasPendingSave()) return;
    this.restoreInteractionFocus(true);
    if (choice.action !== 'broad') {
      const previous = gameState.getAssimilationSources();
      const label = sourceRows(previous, gameState.getAssimilationPrimary()).find(row => row.id === choice.target)?.name;
      const outcome = performAssimilationAdjustment(choice.action, choice.target);
      if (!outcome.ok && outcome.reason !== 'storage-failed') {
        showToastInline('归返情况已变化，请回培养藏重新查看。', {});
        return;
      }
      const result = outcome.ok ? outcome.result : outcome.pendingResult;
      const publish = () => {
        if (this.shuttingDown) return;
        this.panelClosedAt = this.time.now;
        this.player.setInputEnabled(!this.menuEntry && !saveManager.hasPendingSave());
        purificationHud.refresh();
        this.chamber?.pulse('growth', 'player');
        const change = '疗愈' + (label ?? sourceName(result.worldId));
        const read = (sources: typeof previous) => bodyPercent(sourcePoints(sources, result.worldId!)).replace(/\.0%$/, '%');
        const primary = '　·　' + (result.primary ? '主源 ' : '') + primaryName(result.primary, result.sources);
        showToastInline(`${change}　${read(previous)} → ${read(result.sources)}${primary}`,
          { color: 'var(--sea)', durationMs: 4200 });
      };
      if (outcome.ok) publish();
      else {
        this.player.setInputEnabled(false);
        this.requestSaveRetry(publish);
      }
      return;
    }
    const chargesBefore = this.snapshotDefenseCharges();
    const outcome = performHealingCycle();
    if (!outcome.ok && outcome.reason !== 'storage-failed') return;
    this.player.setInputEnabled(false);
    const result = outcome.ok ? outcome.result : outcome.pendingResult;
    const publish = () => this.publishHealing(result, chargesBefore);
    if (outcome.ok) publish();
    else this.requestSaveRetry(publish);
  }

  private publishHealing(result: HealingCycleResult, chargesBefore: ReturnType<PurificationScene['snapshotDefenseCharges']>): void {
    if (this.shuttingDown) return;
    const impact = result.impact;
    this.lastStabilityMilestone = Math.floor(stabilityTracker.getProgress() / 25) * 25;
    this.syncInvestmentVisuals();
    purificationHud.refresh();
    this.playImpactAudio(impact);
    this.cameras.main.shake(300, 0.005);
    this.chamber?.pulse('growth', 'player');
    impactResultPanel.show(impact.damages, impact.intensity, () => {
      this.consumeEntryKeys();
      this.panelClosedAt = this.time.now;
      this.player.setInputEnabled(!this.menuEntry && !saveManager.hasPendingSave());
      purificationHud.refresh();
      this.startIsolationBed();
      this.showNewToolToast(result.transforms);
    }, {
      healing: { before: result.before, after: result.after,
        primary: (gameState.getAssimilationPrimary() ? '主源　' : '') + primaryName(gameState.getAssimilationPrimary(), gameState.getAssimilationSources()) },
      chargeChanges: this.computeChargeChanges(chargesBefore, result.transforms),
      defenseResult: impact.defenseResult,
      baseDamagePerModule: impact.baseDamagePerModule,
      forecastPrediction: result.forecastBefore,
      actualPrimaryModuleId: impact.primaryModuleId,
      actualSeverity: impact.trueSeverity,
      phaseChange: result.phaseChange,
    });
  }

  /** A1 + B1: Open the combined status & inventory panel. */
  private openStatusPanel(): void {
    if (this.resting || this.restGate || this.isAnyPanelOpen() || pauseMenu.isOpen() || this.transitioning || this.menuEntry || this.shuttingDown) return;
    this.player.setInputEnabled(false);
    statusPanel.open(() => {
      this.player.setInputEnabled(true);
    }, this.lastOverlapType, () => this.openOfferingFromInventory());
  }

  private enterRift(): void {
    if (this.resting || this.restGate || this.isAnyPanelOpen() || this.transitioning || this.menuEntry || this.shuttingDown) return;
    this.departureGrade = 'low';
    this.focusWorldInteraction(CHAMBER_DEVICE_BASES.rift, 184);
    if (!this.devSession) this.releaseIdleGenerator = prewarmRiftGenerator();
    openInventory({ mode: 'prepare', onClose: () => {
      // Confirmation closes the backpack before requesting generation.
      if (!this.departureAbort) this.releaseIdleGenerator?.();
      this.restoreInteractionFocus();
    },
      preparationNarration: this.preparationNarration ?? undefined,
      getPreparationActorRegion: this.getPreparationActorRegion,
      isPreparationPaused: () => this.scene.isPaused() || this.shuttingDown,
      onDepart: () => this.transitionToRift(),
      getDepartureGrades: () => this.devSession ? undefined : this.getDepartureGrades(),
      onSelectDepartureGrade: id => { if (!this.departureAbort && isPollutionGrade(id)) this.departureGrade = id; },
      onSelectDestination: id => { if (!this.departureAbort) selectDestination(id); },
      onOffering: () => this.openOfferingFromInventory(),
    });
  }

  /** Match the actual Last Light actor and current focus camera in DOM pixels. */
  private readonly preparationActorRegion = { x: 0, y: 0, width: 0, height: 0 };
  private readonly getPreparationActorRegion = () => {
    if (!this.chamber || this.shuttingDown) return null;
    const bounds = this.chamber.getActorBounds(this.interactionPlayerBounds);
    const camera = this.cameras.main;
    const ox = camera.width * camera.originX, oy = camera.height * camera.originY;
    const region = this.preparationActorRegion;
    region.x = camera.x + ox + (bounds.x - camera.scrollX - ox) * camera.zoom;
    region.y = camera.y + oy + (bounds.y - camera.scrollY - oy) * camera.zoom;
    region.width = bounds.width * camera.zoom;
    region.height = bounds.height * camera.zoom;
    return region;
  };

  private getDepartureGrades() {
    const route = gameState.getAssimilationRoute();
    return {
      selected: this.departureGrade,
      destinations: {
        selected: getDestination(), remaining: route.remaining, drawn: route.remaining ? null : route.worldId,
        options: DESTINATIONS.map(id => ({ id, enabled: destinationAllowed(id) })),
      },
      options: R100_EXPEDITION_GRADES.map(grade => ({
        id: grade.grade_id, label: grade.label, risk: grade.public_risk,
        preparation: grade.public_preparation, reward: grade.public_reward,
      })),
    };
  }

  private openOfferingFromInventory(): void {
    // Finish the entrance camera's return before focusing the offering device.
    this.time.delayedCall(220, () => {
      if (!this.shuttingDown) this.openDefensePanel();
    });
  }

  private requestSaveRetry(onSaved?: () => void): void {
    if (this.saveRetryTimer !== null) return;
    const notice = createGamePanel('save-retry-notice');
    notice.setAttribute('aria-label','保存失败');
    notice.setAttribute('role','alertdialog');
    if (saveManager.hasUncommittedNewRecord()) {
      const explanation = document.createElement('div');
      explanation.className = 'readout-note';
      explanation.textContent = saveManager.getRecordPresence() === 'present'
        ? '新记录尚未保存，存储中的原记录仍保留。'
        : '新记录尚未保存。保存成功前不会替换已有记录。';
      notice.append(explanation);
    }
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'action-btn';
    retry.textContent = '尚未保存 · 点击重试';
    notice.append(retry);
    getDomUiRoot().append(notice);
    retry.onclick = () => {
      retry.disabled = true;
      if (saveManager.trySave()) { notice.remove(); this.saveRetryTimer = null; onSaved?.(); }
      else { retry.disabled = false; retry.textContent = '仍未保存 · 再试一次'; }
    };
    this.saveRetryTimer = 1;
    retry.focus();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { notice.remove(); this.saveRetryTimer = null; });
  }

  /** D4: Scene transition with narrative overlay + T10 radial glow. */
  private transitionToRift(): void {
    if (this.transitioning || this.shuttingDown || this.departureAbort || saveManager.hasPendingSave()) return;
    if (contaminantSystem.getSortieLoadout().some(item => item && item.type !== 'catalog' && !ACTIVE_CONTAMINANT_TYPES.includes(item.type))) {
      showToastInline('行装中有已封存的旧式工具。卸下后才能进入裂隙，物件会保留在储藏中。', {});
      return;
    }
    if (!this.devSession) { void this.prepareRiftDeparture(); return; }
    try {
      this.devDeparture = this.devSession?.prepareDeparture() ?? null;
    }
    catch (reason) { showToastInline(reason instanceof Error ? reason.message : String(reason), {}); return; }
    this.commitRiftDeparture();
  }

  private async prepareRiftDeparture(): Promise<void> {
    const controller = new AbortController();
    this.departureAbort = controller;
    const destroy = (): void => {
      // Direct sys.destroy can invalidate ScenePlugin without SHUTDOWN. The
      // pending continuation must neither resume that plugin nor repaint a menu.
      this.shuttingDown = true;
      controller.abort();
      if (this.departureAbort === controller) {
        this.departureAbort = null;
        this.departureLoading?.remove();
        this.departureLoading = null;
      }
    };
    const destination = getDestination();
    const preparationState = (): string => JSON.stringify({ inventory: inventoryStore.getState(),
      destination: getDestination(), primary: gameState.getAssimilationPrimary(), sources: gameState.getAssimilationSources(),
      cycle: gameState.getCycle(), modifiers: gameState.getSortieModifiers(), pollutionGrade: this.departureGrade });
    const before = preparationState();
    const savedRecord = saveManager.captureLoadSnapshot();
    inventoryPanel.close();
    const grade = R100_EXPEDITION_GRADES.find(g => g.grade_id === this.departureGrade)!;
    const loading = this.departureLoading = new RiftLoading(grade.label);
    this.scene.pause();
    audioManager.pauseAll();
    this.events.once(Phaser.Scenes.Events.DESTROY, destroy);
    let retainedForDeparture = false;
    try {
      installProceduralRiftRecovery();
      let crystalModels: ModelBank | undefined;
      // Map and models finish independently. Each contributes only its own share.
      let layout = 0, models = 0, step = '穿过裂隙边缘';
      const report = () => loading.progress(6 + layout + Math.round(36 * models),
        layout === 30 ? '辨认远处的轮廓' : step);
      const identity = await prepareProceduralDeparture({
        signal: controller.signal, pollutionGrade: this.departureGrade, worldId: destination,
        worldHistory: inventoryStore.getRiftWorldHistory(),
        onGenerationStep: ({ phase, attempt }) => {
          const [reached, message] = crossingSteps[phase];
          if (reached < layout && phase !== 'terrain') return;
          layout = Math.max(layout, reached);
          step = phase === 'terrain' && attempt > 0 ? '沿灯光另寻通路' : message;
          report();
        },
        onLayoutReady: () => { layout = 30; report(); },
        prepareAssets: async recipe => {
          loading.destination(recipe.profile.id, recipe.profile.label, recipe.weather);
          report();
          if (recipe.crystalView) crystalModels = await loadCrystalModels(controller.signal, recipe.profile.id,
            fraction => { models = fraction; report(); }, recipe.contentDefinition.hunt?.titan?.kind);
        },
      });
      if (controller.signal.aborted || this.shuttingDown || this.departureAbort !== controller) return;
      if (identity.generation?.version !== 3 || identity.generation.appearance?.worldId !== destination)
        throw new Error('裂隙和已确认的去向不符。');
      loading.progress(74, '寻找落脚处');
      const world = restoreProceduralWorld(identity)!;
      await prepareR100Presentation(identity.generation, { signal: controller.signal, world, crystalModels });
      this.preparedDepartureWorld = world;
      if (controller.signal.aborted || this.shuttingDown || this.departureAbort !== controller) return;
      if (!savedRecord || !saveManager.matchesLoadSnapshot(savedRecord) || before !== preparationState() || saveManager.hasPendingSave())
        throw new Error('行装或记录已发生变化，请重新准备。');
      this.productionDeparture = identity;
      loading.progress(84, '记下归途');
      retainedForDeparture = withPreparedProceduralRecovery(identity, () => this.commitRiftDeparture());
    } catch (reason) {
      if (!controller.signal.aborted && !this.shuttingDown) {
        console.error('Rift preparation failed before departure', reason);
        showToastInline('裂隙未能载入，行装和进度已保留。请重试。', {});
      }
    } finally {
      this.releaseIdleGenerator?.();
      this.events.off(Phaser.Scenes.Events.DESTROY, destroy);
      // A failed persistence write retains the exact prepared world for Retry.
      // All other abandoned preparation paths release their GPU allocation.
      if (!retainedForDeparture) {
        controller.abort();
        this.preparedDepartureWorld = null;
      }
      if (this.departureAbort === controller) {
        this.departureAbort = null;
        if (!retainedForDeparture || saveManager.hasPendingSave()) loading.remove();
        if (!retainedForDeparture) this.departureLoading = null;
        if (!this.shuttingDown) {
          this.input.keyboard?.resetKeys();
          this.scene.resume();
          audioManager.resumeAll();
        }
      }
    }
  }

  private commitRiftDeparture(): boolean {
    let error: string | null = null;
    const saved = saveManager.commitWorldTransaction(() => {
      const generation = this.productionDeparture?.generation;
      const begun = inventoryStore.beginRun(crypto.randomUUID(), this.productionDeparture ? {
        catalogVersion: 'contaminant-v1', lootAlgorithmVersion: 1, combatRulesVersion: 2, arsenalVersion: 8, meleeVersion: 2,
      } : undefined, generation?.version === 3 ? {
        worldId: generation.package.id.slice('r100-'.length), grade: generation.package.grade,
      } : undefined);
      if (!begun.ok) { error = inventoryError(begun.error); return; }
      gameState.incrementCycle();
      const identity = this.devDeparture?.recoveryIdentity ?? this.productionDeparture;
      if (identity) saveManager.recordRiftDeparture({ version: 1, runId: inventoryStore.getRun()!.id,
        identity, conditions: { modifiers: gameState.getSortieModifiers(), cycle: gameState.getCycle(),
          assimilationMode: generation?.version === 3 ? 'primary-v2' : 'persistent-v1' } });
    });
    if (error) {
      this.devDeparture?.cancel(); this.devDeparture = null;
      showToastInline(error, {});
      if (!saved) this.requestSaveRetry();
      return false;
    }
    if (!saved) { this.requestSaveRetry(() => this.finishRiftDeparture()); return true; }
    this.finishRiftDeparture();
    return true;
  }

  private finishRiftDeparture(): void {
    inventoryPanel.close();
    this.transitioning = true;
    const modifiers = gameState.getSortieModifiers();
    const cycle = gameState.getCycle();
    const loadout = contaminantSystem.getSortieLoadout();

    // Save before entering rift (captures loadout selection)
    eventBus.emit(GameEvent.RIFT_ENTERED, { cycle });

    const start = () => {
      this.transitionDelay = null;
      // scene.start is queued until the next frame. Stop drawing this scene
      // before removing the cover and disposing its actors, or the remaining
      // ground renders alone for one frame. Systems.start restores visibility.
      this.sys.setVisible(false);
      this.transitionOverlay?.remove();
      this.transitionOverlay = null;
      const loading = this.departureLoading;
      this.departureLoading = null;
      const departure = this.devDeparture;
      this.devDeparture = null; // A synchronous scene shutdown must not cancel the handed-off run.
      const preparedWorld = this.preparedDepartureWorld;
      this.preparedDepartureWorld = null; // Ownership passes to the admitted RiftScene below.
      // Dispose owned callbacks while Phaser's scene plugins are still alive.
      // SHUTDOWN remains a once-only fallback for menu/load transitions.
      try {
        const cleanupError = this.onShutdown();
        if (cleanupError) throw cleanupError;
        if (departure) departure.start({ modifiers, cycle, loadout });
        else this.scene.start('RiftScene', { loading, modifiers, cycle, loadout, recovery: this.productionDeparture ? { identity: this.productionDeparture, externalTargetIds: [] } : undefined });
      } catch (reason) {
        loading?.remove();
        if (preparedWorld) discardPreparedR100Presentation(preparedWorld);
        console.error(`Purification departure cleanup failed at ${this.cleanupStage}; saved departure retained`, reason);
        this.scene.start('MainMenuScene', { recoveryError: '场景切换未完成，原出行记录已保留。' });
      }
    };
    if (this.departureLoading) {
      // A failed save temporarily detached the cover to expose the retry prompt.
      this.departureLoading.mount();
      this.departureLoading.progress(86, '踏入裂隙');
      this.transitionDelay = this.time.delayedCall(1, start);
      return;
    }
    const glowOverlay = mountCrossing('enter');
    this.transitionOverlay = glowOverlay;
    this.transitionDelay = this.time.delayedCall(300, () => {
      glowOverlay.remove();
      const overlay = mountCrossing('enter', '该走了。');
      this.transitionOverlay = overlay;

      this.transitionDelay = this.time.delayedCall(500, start);
    });
  }

  private showNewToolToast(transformResults: OfferingTransformResult[]): void {
    if (transformResults.length === 0) return;
    // Completion is known only after the saved return and its report are resolved.
    this.chamber?.pulse('offering-complete', 'offering');

    const names = transformResults.map(r => {
      const item = inventoryStore.getItem(r.itemId);
      if (item?.kind === 'contaminant') return projectItemForPlayer(item.contaminant).name;
      const gear = item && gearOf(item);
      return gear ? gearName(gear) + '（' + gearQuality(gear).display_name + '）' : '物件';
    });
    const text = `供奉完成　${names.join('、')}已入库。`;

    showToastInline(text, { color: 'var(--sea)', durationMs: 3000 });
  }

  /** C2: Flash the module entity when repair is confirmed. */
  private readonly onAllocationConfirmed = (payload: { allocations: Record<string, number> }): void => {
    this.syncInvestmentVisuals();
    const spent = Object.values(payload.allocations).reduce((sum, n) => sum + n, 0);
    if (spent > 0) {
      audioManager.playSFX('sfx-ui-allocate');
      audioManager.playSFX('sfx-shared-module-repair');
    }
    for (const moduleId of Object.keys(payload.allocations)) {
      if ((payload.allocations[moduleId] ?? 0) <= 0) continue;
      if (moduleId === 'CORE') {
        this.pulseModuleRepair(this.coreModule);
      } else if (moduleId === 'STORAGE') {
        this.pulseModuleRepair(this.storageModule);
      } else if (moduleId === 'PURIFIER') {
        this.pulseModuleRepair(this.purifierModule, 0x80b39e);
      }
    }
  };

  /** Persistent additions update only after a saved investment/repair or scene creation. */
  private syncInvestmentVisuals(): void {
    const fraction = (id: string): number => {
      const module = gameState.getModule(id);
      return module ? Math.max(0, Math.min(1, module.hp / 100)) : 0;
    };
    this.chamberState.moduleHealth.core = fraction('CORE');
    this.chamberState.moduleHealth.storage = fraction('STORAGE');
    this.chamberState.moduleHealth.purifier = fraction('PURIFIER');
    this.chamberState.thickenLevel = gameState.getModuleMaxHpTier();
    this.chamberState.growthLevels = growthSystem.getState().upgrades;
  }

  private updateChamberVisuals(time: number, delta: number): void {
    this.chamberState.offeringCharge = inventoryStore.getOfferingItems().filter(Boolean).length / 4;
    this.chamberState.activeTarget = this.lastOverlapType;
    const pos = this.player.getPosition();
    this.chamberState.player.x = pos.x;
    this.chamberState.player.y = pos.y;
    this.chamber?.getLampPosition(this.chamberState.lamp);
    const world = this.locomotion?.getWorldPosition();
    if (world) Object.assign(this.chamberState.worldPlayer, world);
    this.chamberState.facingYaw = this.locomotion?.getWorldFacing() ?? 0;
    this.chamberState.walking = this.player.isMoving();
    this.chamberState.resting = this.resting;
    const landed = this.chamber?.update(time, delta, this.chamberState, this.locomotion?.rest);
    if (landed) audioManager.playSFX('sfx-shared-player-step-metal', { priority: 'low' });
  }

  private pulseModuleRepair(mod: ChamberModule, _tint?: number): void {
    this.chamber?.pulse('repair', mod.id);
  }

  private readonly onStabilityChanged = (payload: { progress: number; delta: number }): void => {
    const message = this.findCrossedStabilityMilestone(this.lastStabilityMilestone, payload.progress);
    this.lastStabilityMilestone = Math.floor(payload.progress / 25) * 25;
    if (message) this.showStabilityMilestone(message);
  };

  /** World.md 无人称/不描述玩家感受: the old copy had second-person encouragement
   *  ("坚持住"/"终点在望") on the 25/75 lines (IA §S15 类别2) — restated as plain fact. */
  private static readonly STABILITY_MILESTONE_MESSAGES: Record<number, string> = {
    25: '<span style="color:#8a8f96;">稳定度</span> <span style="color:#c8cdd4;font-weight:bold;">25%</span>',
    50: '<span style="color:#8a8f96;">稳定度</span> <span style="color:#c8cdd4;font-weight:bold;">50%</span> <span style="color:#8a8f96;">已过半</span>',
    75: '<span style="color:#8a8f96;">稳定度</span> <span style="color:#c8cdd4;font-weight:bold;">75%</span>',
    100: '净化完成。',
  };

  /** Returns the highest milestone (25/50/75/100) newly crossed between `before` and
   *  `after`, or null if none. Shared by the extraction-triggered path (create()) and
   *  the event-driven path (onStabilityChanged) so the two can never disagree on
   *  wording. Does NOT mutate `lastStabilityMilestone` — callers own that. */
  private findCrossedStabilityMilestone(before: number, after: number): string | null {
    const milestones = [25, 50, 75, 100];
    for (const m of milestones) {
      if (after >= m && before < m) {
        return PurificationScene.STABILITY_MILESTONE_MESSAGES[m] ?? null;
      }
    }
    return null;
  }

  private showStabilityMilestone(message: string): void {
    showToastInline(message, { color: 'var(--ivory)', durationMs: 3300 });
  }

  /** Snapshot current defense slot charge levels before impact application (D2). */
  private snapshotDefenseCharges() {
    return inventoryStore.getOfferingItems().flatMap((item, slotIndex) => item ? [{
      slotIndex, id: item.id, type: item.kind === 'contaminant' ? item.contaminant.type : null,
      weaponDefinitionId: item.kind === 'weapon' ? item.weapon.definitionId : undefined,
      publicName: item.kind === 'contaminant' ? projectItemForPlayer(item.contaminant).name : gearName(gearOf(item)!),
      qualityRank: item.kind === 'contaminant' ? undefined : gearQuality(gearOf(item)!).quality_rank,
      publicIcon: outfitIcon(outfitModelId(item)),
      charges: getEquipmentLifecycle(item).impactCharges,
      threshold: equipmentLifecycleDefinition(item).offeringCharges,
    }] : []);
  }

  private computeChargeChanges(
    before: ReturnType<PurificationScene['snapshotDefenseCharges']>,
    transformResults: OfferingTransformResult[],
  ): ChargeChangeEntry[] {
    const transformedIds = new Set(transformResults.map(r => r.itemId));
    return before.map(entry => {
      const current = inventoryStore.getItem(entry.id);
      const transformed = transformedIds.has(entry.id);
      const revealed = transformed && current?.kind === 'contaminant' ? projectItemForPlayer(current.contaminant) : null;
      const apparel = transformed && current?.kind === 'apparel' ? garmentSpec(current.apparel) : undefined;
      const weapon = transformed && current?.kind === 'weapon' ? weaponSpec(current.weapon) : undefined;
      const gearSummary = transformed && current && current.kind !== 'contaminant'
        ? offeringSummary(gearOf(current)!) : undefined;
      return { itemId: entry.id, slotIndex: entry.slotIndex, type: entry.type, weaponDefinitionId: entry.weaponDefinitionId,
        publicName: entry.publicName, publicIcon: entry.publicIcon, qualityRank: entry.qualityRank,
        revealedName: revealed?.name ?? apparel?.name ?? weapon?.name, revealedSummary: revealed?.summary ?? gearSummary,
        revealedIcon: transformed && current ? outfitIcon(outfitModelId(current)) : undefined,
        revealedInert: revealed?.inert,
        revealedSlot: revealed?.slot, revealedUses: revealed?.usesRemaining,
        revealedPerTrip: current?.kind === 'contaminant' && current.contaminant.type === 'catalog' && revealed?.slot === 'passive',
        revealedWeight: revealed?.weight ?? apparel?.weight ?? weapon?.weight,
        before: entry.charges, after: transformed ? entry.threshold : current ? getEquipmentLifecycle(current).impactCharges : entry.charges,
        threshold: entry.threshold, transformed };
    });
  }

  private onShutdown(): Error | null {
    if (this.cleanupComplete) return null;
    this.cleanupComplete = true;
    this.shuttingDown = true;
    this.releaseIdleGenerator?.();
    this.releaseIdleGenerator = undefined;
    this.departureAbort?.abort(); this.departureAbort = null;
    this.departureLoading?.remove(); this.departureLoading = null;
    const failures: string[] = [];
    const dispose = (stage: string, action: () => void): void => {
      this.cleanupStage = stage;
      try { action(); } catch (reason) { failures.push(`${stage}: ${String(reason)}`); }
    };
    dispose('listeners', () => {
      eventBus.off(GameEvent.ALLOCATION_CONFIRMED, this.onAllocationConfirmed);
      eventBus.off(GameEvent.GROWTH_PURCHASED, this.onGrowthPurchased);
      eventBus.off(GameEvent.STABILITY_CHANGED, this.onStabilityChanged);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
      this.events.off(Phaser.Scenes.Events.PAUSE, this.stopMovement, this);
      this.game.events.off(Phaser.Core.Events.BLUR, this.stopMovement, this);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.stopMovement, this);
    });
    dispose('departure', () => this.devDeparture?.cancel()); this.devDeparture = null; this.devSession = null;
    dispose('prepared-world', () => {
      if (this.preparedDepartureWorld) discardPreparedR100Presentation(this.preparedDepartureWorld);
      this.preparedDepartureWorld = null;
    });
    dispose('preparation-narration', () => this.preparationNarration?.destroy()); this.preparationNarration = null;
    dispose('weapon-observer', () => this.unsubscribeWeapon?.()); this.unsubscribeWeapon = null;
    dispose('offering-observer', () => this.unsubscribeOffering?.()); this.unsubscribeOffering = null;
    dispose('forecast-observer', () => this.unsubscribeForecast?.()); this.unsubscribeForecast = null;
    dispose('entry', () => this.menuEntry?.destroy()); this.menuEntry = null;
    dispose('transition-delay', () => this.transitionDelay?.remove(false)); this.transitionDelay = null;
    dispose('transition-overlay', () => this.transitionOverlay?.remove()); this.transitionOverlay = null;
    dispose('rest', () => {
      this.havenNarration.destroy();
      this.events.off(Phaser.Scenes.Events.PAUSE, this.onNarrationPause, this);
      this.events.off(Phaser.Scenes.Events.RESUME, this.onNarrationResume, this);
    });
    dispose('interaction-focus', () => this.restoreInteractionFocus(true));
    dispose('audio', () => audioManager.haltNonBgm());
    for (const [name, close] of [
      ['allocation', () => allocationPanel.close(true)], ['defense', () => defensePanel.close()],
      ['growth', () => growthPanel.close()],
      ['inventory', () => inventoryPanel.close()], ['status', () => statusPanel.close()],
      ['impact-result', () => impactResultPanel.destroy()], ['pause', () => pauseMenu.discard()],
    ] as const) dispose(`panel:${name}`, close);
    for (const key of [this.interactKey, this.escKey, this.tabKey, this.runKey]) {
      if (key) dispose(`input:${key.keyCode}`, () => this.input.keyboard?.removeKey(key, true));
    }
    this.interactKey = null; this.escKey = null; this.tabKey = null; this.runKey = null;
    this.locomotion = null;
    this.integritySelection.reset();
    for (const [name, resource] of [
      ['core', this.coreModule], ['storage', this.storageModule], ['purifier', this.purifierModule],
      ['player', this.player], ['chamber', this.chamber],
    ] as const) dispose(`world:${name}`, () => resource?.destroy());
    this.chamber = null;
    dispose('hud', () => { purificationHud.destroy(); delete getDomUiRoot().dataset.lastLightState; });
    this.cleanupStage = failures.length ? failures.join('; ') : 'complete';
    if (!failures.length) return null;
    const error = new Error(`Purification cleanup: ${this.cleanupStage}`);
    console.error(error);
    return error;
  }
}
