/** One deliberately requested base cycle; never impersonates an expedition return. */
import { GAME_CONSTANTS } from '@/config/constants';
import { mix32 } from '@/generation/seed-fork';
import { gameState } from '@/managers/game-state';
import { saveManager } from '@/managers/save-manager';
import { ASSIMILATION_MAX, DEEPEN_POINTS, DIRECTED_DEEP_HEAL_POINTS, DIRECTED_HEAL_POINTS,
  healingAfter, HEALING_PURIFIER_MIN_HP, type AssimilationSources } from '@/systems/assimilation-system';
import { previewPrimary, projectSources, sourcePoints } from './assimilation-progress';
import { contaminantSystem } from '@/systems/contaminant-system';
import { projectItemForPlayer } from '@/systems/contaminant-catalog';
import { growthSystem } from '@/systems/growth-system';
import { impactSystem, type ForecastReading, type ImpactResult } from '@/systems/impact-system';
import { inventoryStore } from '@/systems/inventory-store';
import { stabilityTracker } from '@/systems/stability-tracker';
import { tideSystem, type PhaseChangeInfo } from '@/systems/tide-system';
import type { OfferingTransformResult } from '@/types/inventory-types';
import { SeededRandom } from '@/utils/random';

export type HealingUnavailableReason = 'pending-save' | 'run-active' | 'return-pending' | 'unaffected' | 'purifier-damaged' | 'cycle-limit';
interface BodyProjection {
  readonly sources: AssimilationSources;
  readonly primary: string | null;
  readonly candidates: string[];
}
export interface HealingPreview extends BodyProjection {
  readonly available: boolean;
  readonly reason: HealingUnavailableReason | null;
  readonly assimilationBefore: number;
  readonly assimilationAfter: number;
  readonly reduction: number;
  readonly purifierHp: number;
  readonly requiredPurifierHp: number;
  readonly forecast: ForecastReading | null;
}
export interface HealingCycleResult {
  readonly cycleId: string;
  readonly before: number;
  readonly after: number;
  readonly impact: ImpactResult;
  readonly phaseChange: PhaseChangeInfo | null;
  readonly transforms: OfferingTransformResult[];
  readonly forecastBefore: ForecastReading | null;
  readonly stabilityDelta: number;
}
export type HealingCycleOutcome =
  | { readonly ok: true; readonly result: HealingCycleResult }
  | { readonly ok: false; readonly reason: HealingUnavailableReason }
  | { readonly ok: false; readonly reason: 'storage-failed'; readonly pendingResult: HealingCycleResult };

function baseBlocker(): 'pending-save' | 'run-active' | 'return-pending' | null {
  const run = inventoryStore.getRun();
  if (saveManager.hasPendingSave() || inventoryStore.hasFrameTransaction()) return 'pending-save';
  if (run?.status === 'active') return 'run-active';
  if (run && !run.baseSettled) return 'return-pending';
  return null;
}

function projectBody(before: number, after: number, worldId?: string): BodyProjection {
  const current = gameState.getAssimilationSources();
  const sources = projectSources(current, before, after, worldId);
  return { sources, ...previewPrimary(current, gameState.getAssimilationPrimary(), sources) };
}

export type AssimilationAction = 'deepen' | 'target';
type AdjustmentBlocker = Exclude<HealingUnavailableReason, 'cycle-limit'>
  | 'no-opportunity' | 'insufficient-searches' | 'impact-skipped' | 'full';
export interface AssimilationAdjustment extends BodyProjection {
  readonly available: boolean;
  readonly reason: AdjustmentBlocker | null;
  readonly worldId: string | null;
  readonly before: number;
  readonly after: number;
}
export type AssimilationAdjustmentOutcome =
  | { readonly ok: true; readonly result: AssimilationAdjustment }
  | { readonly ok: false; readonly reason: AdjustmentBlocker }
  | { readonly ok: false; readonly reason: 'storage-failed'; readonly pendingResult: AssimilationAdjustment };

/** The source for deepening always comes from a settled return. Never let a
 * preview argument select it or manufacture a second opportunity. */
export function getAssimilationAdjustment(action: AssimilationAction, target?: string): AssimilationAdjustment {
  const offer = gameState.getAssimilationOpportunity();
  const run = inventoryStore.getRun();
  const before = gameState.getAssimilation();
  const worldId = action === 'deepen' ? offer?.worldId ?? null : target ?? null;
  let reason: AdjustmentBlocker | null = baseBlocker();
  let after = before;
  if (!reason) {
    if (!offer || !run || offer.runId !== run.id || run.outcome !== 'extract' || (run.kindlingGained ?? 0) <= 0) {
      reason = 'no-opportunity';
    } else if (action === 'deepen') {
      if (offer.searches < 2) reason = 'insufficient-searches';
      else if (before >= ASSIMILATION_MAX) reason = 'full';
      else after = Math.min(ASSIMILATION_MAX, before + DEEPEN_POINTS);
    } else if (!offer.impactOccurred) reason = 'impact-skipped';
    else if ((gameState.getModule('PURIFIER')?.hp ?? 0) < HEALING_PURIFIER_MIN_HP) reason = 'purifier-damaged';
    else {
      const points = worldId ? sourcePoints(gameState.getAssimilationSources(), worldId) : 0;
      const cap = offer.searches >= 2 ? DIRECTED_DEEP_HEAL_POINTS : DIRECTED_HEAL_POINTS;
      after = Math.max(0, before - Math.min(cap, points));
      if (after === before) reason = 'unaffected';
    }
  }
  return { available: !reason, reason, before, after, worldId, ...projectBody(before, after, worldId ?? undefined) };
}

/** This choice consumes an existing return, not a fresh impact or any fuel.
 * A failed write keeps a complete candidate for saveManager.trySave(). */
export function performAssimilationAdjustment(action: AssimilationAction, target?: string): AssimilationAdjustmentOutcome {
  const preview = getAssimilationAdjustment(action, target);
  if (preview.reason) return { ok: false, reason: preview.reason };
  const runId = gameState.getAssimilationOpportunity()!.runId;
  const saved = saveManager.commitWorldTransaction(() =>
    gameState.applyAssimilationAdjustment(runId, preview.worldId!, preview.after));
  const result = { ...preview, primary: gameState.getAssimilationPrimary() };
  return saved ? { ok: true, result } : { ok: false, reason: 'storage-failed', pendingResult: result };
}

export function getHealingPreview(): HealingPreview {
  const assimilationBefore = gameState.getAssimilation();
  const assimilationAfter = healingAfter(assimilationBefore);
  const purifierHp = gameState.getModule('PURIFIER')?.hp ?? 0;
  const reason: HealingUnavailableReason | null = baseBlocker() ?? (assimilationBefore <= 0 ? 'unaffected'
    : purifierHp < HEALING_PURIFIER_MIN_HP ? 'purifier-damaged'
      : gameState.getHealingCycles() >= Number.MAX_SAFE_INTEGER ? 'cycle-limit' : null);
  return { ...projectBody(assimilationBefore, assimilationAfter), available: reason === null, reason, assimilationBefore, assimilationAfter,
    reduction: assimilationBefore - assimilationAfter, purifierHp, requiredPurifierHp: HEALING_PURIFIER_MIN_HP,
    forecast: impactSystem.getForecastReading(growthSystem.getLevel('growth_forecast_clarity'), { forceImpact: true }) };
}

/** On refusal, retain this exact candidate for SaveManager.trySave; never call again to retry. */
export function performHealingCycle(): HealingCycleOutcome {
  const preview = getHealingPreview();
  if (preview.reason) return { ok: false, reason: preview.reason };
  let result!: HealingCycleResult;
  const saved = saveManager.commitWorldTransaction(() => {
    const cycleId = `healing:${gameState.incrementHealingCycles()}`;
    const impactRandom = new SeededRandom(mix32(0, `${cycleId}:impact`));
    const forecastRandom = new SeededRandom(mix32(0, `${cycleId}:forecast`));
    gameState.setImpactIntensity(tideSystem.getCurrentIntensity());
    // Establish only if missing. Existing promises retain their target and roll.
    impactSystem.generateForecast(tideSystem.getCurrentIntensity(), growthSystem.getModifiers().forecastClarity,
      tideSystem.peekNextIntensity(), () => forecastRandom.next());
    const forecastBefore = impactSystem.getForecastReading(growthSystem.getLevel('growth_forecast_clarity'), { forceImpact: true });
    const offeringIds = inventoryStore.getOfferingItems().map(item => item?.id ?? null);
    const isHighTide = tideSystem.isHighTide();
    const impact = impactSystem.run(contaminantSystem.getDefenseSlotted(), offeringIds,
      () => impactRandom.next(), stabilityTracker.getProgress(), { forceImpact: true });
    const finished = contaminantSystem.finishOfferingImpact(isHighTide, impact.defenseResult?.bonusCharges ?? {}, offeringIds, cycleId);
    if (!finished.ok) throw new Error(`Healing offering settlement failed: ${finished.error}`);
    const phaseChange = tideSystem.advanceCycle(gameState.getModules().every(module => module.hp > 0) && !(impact.newlyZeroModules ?? 0));
    growthSystem.recordReturn({
      impactOccurred: !impact.skipped,
      offeringCompleted: finished.value.length > 0,
      toolRevealed: finished.value.some(transformed => {
        const item = inventoryStore.getItem(transformed.itemId);
        return item?.kind === 'contaminant' && projectItemForPlayer(item.contaminant).slot !== null;
      }),
      leftFiniteCrest: phaseChange?.from === 'crest' && phaseChange.to !== 'crest',
    });
    const stabilityBefore = stabilityTracker.getProgress();
    stabilityTracker.addProgress('healing-damage', (impact.newlyZeroModules ?? 0) * GAME_CONSTANTS.STABILITY.LOSS_MODULE_ZERO, false);
    // One normal tide impact; the scalar setter also proportionally reduces every
    // source in this same frozen save candidate. Retry must not apply either twice.
    gameState.setAssimilation(preview.assimilationAfter);
    gameState.closeAssimilationOpportunity();
    impactSystem.generateForecast(tideSystem.getCurrentIntensity(), growthSystem.getModifiers().forecastClarity,
      tideSystem.peekNextIntensity(), () => forecastRandom.next());
    result = { cycleId, before: preview.assimilationBefore, after: preview.assimilationAfter, impact,
      phaseChange, transforms: finished.value, forecastBefore,
      stabilityDelta: stabilityTracker.getProgress() - stabilityBefore };
  });
  return saved ? { ok: true, result } : { ok: false, reason: 'storage-failed', pendingResult: result };
}
