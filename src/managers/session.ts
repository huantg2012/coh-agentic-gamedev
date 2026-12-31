import { restoreProceduralWorld } from '@/managers/rift-recovery';
import { installProceduralRiftRecovery, prepareProceduralRecovery, withPreparedProceduralRecovery } from './rift-recovery';
import { prepareR100Presentation } from '@/systems/r100-world-presentation';
import { loadCrystalModels } from '@/systems/crystal/admission';
import type { ModelBank } from '@/systems/crystal/models';
import { R100_NATIVE_WORLDS } from '@/generated/r100-native-worlds';
import { inventoryStore } from '@/systems/inventory-store';
import type { RiftRecoveryState } from '@/systems/rift-recovery-state';
import { showToastInline } from '@/ui/dom/panel-styles';
/**
 * Shared new-game / load-game bootstrap.
 *
 * Main menu and the in-game Esc record menu both need the same reset/load
 * sequence. Kept here so neither scene reimplements the list of systems that
 * must be cleared (defense-engine runtime state was missed once already).
 */

import Phaser from 'phaser';
import { gameState } from '@/managers/game-state';
import { saveManager } from '@/managers/save-manager';
import { contaminantSystem } from '@/systems/contaminant-system';
import { resetDefenseEngine } from '@/systems/defense-engine';
import { growthSystem } from '@/systems/growth-system';
import { impactSystem } from '@/systems/impact-system';
import { stabilityTracker } from '@/systems/stability-tracker';
import { tideSystem } from '@/systems/tide-system';

export type ExpeditionEntryMode = 'new' | 'continue';

/** Optional title-screen presentation; in-game callers retain immediate entry. */
export type ExpeditionEntry = (mode: ExpeditionEntryMode) => void;

export type ExpeditionLoadResult = 'entered' | 'interrupted' | 'failed' | 'cancelled' | 'busy';
export interface ExpeditionLoadOptions {
  signal?: AbortSignal;
  onError?: (message: string) => void;
}
let activeLoad: AbortController | null = null;

function enterPurification(host: Phaser.Scene, mode: ExpeditionEntryMode, enter?: ExpeditionEntry): void {
  if (enter) enter(mode);
  else host.scene.start('PurificationScene', { fromMenu: true });
}

export function hasReadableSave(): boolean {
  return saveManager.peekRecordSummary() !== null;
}

/** Reset only after storage is accessible and replacement is explicit; old bytes survive until the new save. */
export function beginNewExpedition(host: Phaser.Scene, enter?: ExpeditionEntry, confirmedReplacement = false): boolean {
  if (activeLoad) return false;
  if (!saveManager.prepareNewRecord(confirmedReplacement)) return false;
  gameState.reset();
  tideSystem.reset();
  contaminantSystem.reset();
  growthSystem.reset();
  stabilityTracker.reset();
  resetDefenseEngine();
  impactSystem.resetForecastState();
  enterPurification(host, 'new', enter);
  return true;
}

/** Preserve unreadable or unsupported records until the player explicitly replaces them. */
export async function loadExpedition(host: Phaser.Scene, enter?: ExpeditionEntry, onInterrupted?: () => void,
  options: ExpeditionLoadOptions = {}): Promise<ExpeditionLoadResult> {
  if (activeLoad) return 'busy';
  if (options.signal?.aborted) return 'cancelled';
  const fail = (message: string): ExpeditionLoadResult => {
    if (options.onError) options.onError(message); else showToastInline(message, {});
    return 'failed';
  };
  if (saveManager.hasPendingSave()) {
    return fail('本次结算还没有保存。请先回到游戏中重试保存。');
  }
  const snapshot = saveManager.captureLoadSnapshot();
  if (!snapshot) return fail('暂时读不到本机存档，原有进度已保留。');
  const controller = new AbortController();
  let handedToRift = false;
  activeLoad = controller;
  const cancel = (): void => controller.abort();
  options.signal?.addEventListener('abort', cancel, { once: true });
  if (typeof window !== 'undefined') window.addEventListener('blur', cancel, { once: true });
  host.events?.once(Phaser.Scenes.Events.SHUTDOWN, cancel);
  host.events?.once(Phaser.Scenes.Events.DESTROY, cancel);
  try {
    const identity = snapshot.checkpoint?.identity ?? snapshot.departure?.identity;
    const generation = identity?.generation;
    // The current release closes unfinished outings in disabled worlds. Reuse
    // abandonment before any world preparation; settled returns remain intact.
    if (snapshot.runStatus === 'active' && !(generation?.version === 3
      && R100_NATIVE_WORLDS.some(world => world.enabled && generation.package.id === `r100-${world.id}`))) {
      if (!saveManager.load('abandon-active', snapshot)) return fail('暂时无法放弃本趟出行，原有进度已保留。');
      const run = inventoryStore.getRun();
      if (!run || run.status !== 'active') return fail('暂时无法放弃本趟出行，原有进度已保留。');
      const result = inventoryStore.settleRun(run.id, 'abandon', 0);
      if (!result.ok) return fail('未能保存。这趟出行尚未放弃，请重试。');
      enterPurification(host, 'continue', enter);
      return 'entered';
    }
    installProceduralRiftRecovery();
    let models: Promise<ModelBank> | undefined;
    if (identity?.worldId === 'procedural-rift') await prepareProceduralRecovery(identity, {
      signal: controller.signal,
      onColdCrystal(profile, titan) {
        models = loadCrystalModels(controller.signal, profile, undefined, titan);
        // Observe early failures, but keep the original promise. Recovery
        // errors take precedence and an invalid map never gets a presentation.
        void models.catch(() => {});
      },
    });
    if (identity?.generation?.version === 3) {
      // Decode the visible grip and sleeves during the existing world load.
      // A committed strike may have already removed its weapon from the belt.
      const state = snapshot.checkpoint?.state as RiftRecoveryState | undefined;
      const weapon = state?.phase === 'active' ? state.combat?.plan?.start?.weapon : undefined;
      const inventory = snapshot.inventory;
      const recipe = identity.generation, world = restoreProceduralWorld(identity)!;
      const present = (crystalModels?: ModelBank) =>
        prepareR100Presentation(recipe, { signal: controller.signal, world, crystalModels });
      await Promise.all([
        models ? models.then(present) : present(),
        identity.generation.crystalView && inventory &&
          import('@/systems/outfit/field-kit').then(({ warmNearKit }) => warmNearKit(inventory, weapon, controller.signal)),
      ]);
    }
    if (controller.signal.aborted) return 'cancelled';
    // No await between this comparison, the prepared-only validation scope and
    // load. A cache miss inside validation is an error, never main-thread work.
    if (!saveManager.matchesLoadSnapshot(snapshot)) return fail('存档已更新。请再次选择「继续游戏」，读取最新进度。');
    const loaded = identity?.worldId === 'procedural-rift'
      ? withPreparedProceduralRecovery(identity, () => saveManager.load(undefined, snapshot))
      : saveManager.load(undefined, snapshot);
    if (loaded && inventoryStore.getRun()?.status === 'active') {
      const checkpoint = snapshot.checkpoint;
      const departure = snapshot.departure;
      const identity = checkpoint?.identity ?? departure?.identity;
      if (identity?.worldId === 'procedural-rift') {
        const conditions = checkpoint ? (checkpoint.state as RiftRecoveryState).conditions : departure!.conditions;
        host.scene.start('RiftScene', { ...conditions, recovery: { identity, externalTargetIds: [], checkpoint } });
        handedToRift = true;
        return 'entered';
      } else if (onInterrupted) { onInterrupted(); return 'interrupted'; }
      return fail('旧存档缺少这趟出行的记录。请在标题页放弃本趟出行，净化点和库存会保留。');
    }
    if (loaded) {
      enterPurification(host, 'continue', enter);
      return 'entered';
    } else if (saveManager.canAbandonInterruptedRun() && onInterrupted) {
      onInterrupted();
      return 'interrupted';
    } else if (snapshot.raw === null && !saveManager.hasSave()) {
      // Release the load mutex only for this synchronous admitted reset.
      activeLoad = null;
      if (!beginNewExpedition(host, enter)) {
        return fail('无法创建新存档，原有进度已保留。请检查浏览器的存储权限和剩余空间后重试。');
      }
      return 'entered';
    } else {
      return fail('这份记录暂时无法读取，原记录已保留。');
    }
  } catch (reason) {
    if (controller.signal.aborted || (reason instanceof Error && reason.name === 'AbortError')) return 'cancelled';
    console.error('Expedition preparation failed; saved record retained', reason);
    // A damaged outing may still contain a valid base. Preserve the existing
    // explicit abandonment path, but never offer it for a replacement record.
    if (onInterrupted && saveManager.matchesLoadSnapshot(snapshot) && saveManager.canAbandonInterruptedRun()) {
      onInterrupted(); return 'interrupted';
    }
    return fail('裂隙未能载入，原有进度已保留。请重试。');
  } finally {
    if (activeLoad === controller) activeLoad = null;
    options.signal?.removeEventListener('abort', cancel);
    if (typeof window !== 'undefined') window.removeEventListener('blur', cancel);
    host.events?.off(Phaser.Scenes.Events.SHUTDOWN, cancel);
    host.events?.off(Phaser.Scenes.Events.DESTROY, cancel);
    // A prepared GPU surface belongs to the next RiftScene only after admission.
    // Rejected/replaced loads must release it even without a caller cancellation.
    if (!handedToRift) controller.abort();
  }
}

/** Legacy active ledgers have no reconstructible world. Explicit consent is required. */
export function abandonInterruptedExpedition(host: Phaser.Scene, enter?: ExpeditionEntry): void {
  if (activeLoad) return;
  if (!saveManager.canAbandonInterruptedRun() || !saveManager.load('abandon-active')) return;
  const run = inventoryStore.getRun();
  if (!run || run.status !== 'active') return;
  const result = inventoryStore.settleRun(run.id, 'abandon', 0);
  if (!result.ok) { showToastInline('未能保存。这趟出行尚未放弃，请重试。', {}); return; }
  enterPurification(host, 'continue', enter);
}
