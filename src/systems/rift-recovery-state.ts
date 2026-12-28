import { validArsenalRecovery } from './arsenal/recovery';
import { matchesKillDrop } from './outfit-loot';
import { validApparel, wornApparel } from './equipment-lifecycle';
/** Shared finite Rift recovery boundary. The outer checkpoint owns world identity,
 * revision and elapsed time; the runtime validates the world-specific payload. */
import { getBoundCatalogPassive, getContaminantSlot, getCatalogRuntimeAbility } from '@/systems/contaminant-catalog';
import { GAME_CONSTANTS } from '@/config/constants';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { gearOf, weaponSpec } from './arsenal/catalog';
import { apparelSlots } from '@/types/inventory-types';
import type { SortieModifiers } from '@/managers/game-state';
import { validatePlayerRuntimeState, type PlayerRuntimeState } from '@/entities/player';
import { validateCombatRuntimeState, type CombatRuntimeState } from '@/systems/combat-system';
import { validateAIRuntimeState, type AIRuntimeState } from '@/systems/ai/runtime-state';
import { validateToolRuntimeState, type ToolRuntimeState } from '@/systems/tool-system';
import { getChaosModulators, validateChaosRuntimeState, type ChaosRuntimeState } from '@/systems/chaos-system';
import { getAssimilationModulators, getPrimaryModulators, resolvePrimaryAssimilation } from '@/systems/assimilation-system';
import { AIState } from '@/types/game-types';
import { validateLootSearchRuntimeState, type LootSearchRuntimeState } from '@/systems/loot-search-system';
import { validateFieldLootRuntimeState, type FieldLootRuntimeState } from '@/systems/field-loot-inventory';
import { validateTrailRuntimeState, type TrailRuntimeState } from '@/systems/trail-system';
import { validateMinimapRuntimeState, type MinimapRuntimeState } from '@/ui/minimap';
import { validateRunRuntimeState, type RunRuntimeStateV1 } from '@/systems/run-controller';
import { runtimeInteger, runtimeNumber, runtimeRecord, runtimeStrings } from '@/systems/ai/runtime-validation';
import type { ContaminantRarity, ContaminantType } from '@/types/game-types';
import type { InventoryState } from '@/types/inventory-types';

const TOOL_TYPES = [...Object.keys(CONTAMINANT_DATA), 'catalog'] as ContaminantType[];
export interface RiftRecoveryConditions {
  readonly modifiers: SortieModifiers;
  readonly cycle: number;
  readonly maxHealth?: number;
  readonly kindlingAffinity?: number;
  /** Run-bound defense residue; absent on earlier records means no reduction. */
  readonly visionMultiplier?: number;
}
export interface RiftRecoveryResult {
  readonly killCount: number;
  readonly acquired: readonly { readonly type: ContaminantType; readonly rarity: ContaminantRarity }[];
  readonly passiveTriggers: readonly (readonly [ContaminantType, number])[];
}
interface RiftRecoveryCommon {
  readonly version: 1;
  readonly conditions: RiftRecoveryConditions;
  readonly run: RunRuntimeStateV1;
  readonly presentationSequence: number;
  readonly result: RiftRecoveryResult;
}
export interface ActiveRiftRecoveryState extends RiftRecoveryCommon {
  readonly phase: 'active';
  /** Fixed-step accumulator; this is not expedition time and can retain a large-frame debt. */
  readonly physics: { readonly fixedStep: true; readonly fps: 60; readonly timeScale: 1; readonly elapsedMs: number };
  readonly player: PlayerRuntimeState;
  readonly combat: CombatRuntimeState;
  readonly ai: AIRuntimeState;
  readonly tools: ToolRuntimeState;
  readonly chaos: ChaosRuntimeState;
  readonly search: LootSearchRuntimeState;
  readonly field: FieldLootRuntimeState;
  readonly trail: TrailRuntimeState;
  readonly minimap: MinimapRuntimeState;
  readonly world: unknown;
  readonly defenseHudEffects: readonly { readonly label: string; readonly remainingMs?: number }[];
}
/** Final receipt only. Loading it goes to base settlement, never back into the Rift. */
export interface SettledRiftRecoveryState extends RiftRecoveryCommon {
  readonly phase: 'settled';
}
export type RiftRecoveryState = ActiveRiftRecoveryState | SettledRiftRecoveryState;

function validConditions(value: unknown): value is RiftRecoveryConditions {
  return runtimeRecord(value) && runtimeInteger(value.cycle, 1) && runtimeRecord(value.modifiers)
    && runtimeNumber(value.modifiers.chaosRateModifier, 0) && runtimeNumber(value.modifiers.kindlingValueModifier, 0)
    && runtimeNumber(value.modifiers.startingChaos, 0, GAME_CONSTANTS.CHAOS.HARD_CAP)
    && (value.maxHealth === undefined || runtimeNumber(value.maxHealth, 100, 160))
    && (value.kindlingAffinity === undefined || runtimeInteger(value.kindlingAffinity, 0, 3))
    && (value.visionMultiplier === undefined || runtimeNumber(value.visionMultiplier, GAME_CONSTANTS.VISIBILITY.MIN_RADIUS_SCALE, 1));
}
function validResult(value: unknown): value is RiftRecoveryResult {
  if (!runtimeRecord(value) || !runtimeInteger(value.killCount, 0, 4096) || !Array.isArray(value.acquired)
    || value.acquired.length > 4096 || !Array.isArray(value.passiveTriggers) || value.passiveTriggers.length > TOOL_TYPES.length) return false;
  const passives = new Set<string>();
  return value.acquired.every(row => runtimeRecord(row) && TOOL_TYPES.includes(row.type as ContaminantType)
    && (row.rarity === 'common' || row.rarity === 'fine' || row.rarity === 'rare'))
    && value.passiveTriggers.every(entry => {
      if (!Array.isArray(entry) || entry.length !== 2 || !TOOL_TYPES.includes(entry[0] as ContaminantType)
        || !runtimeInteger(entry[1], 1, 1000) || passives.has(entry[0])) return false;
      passives.add(entry[0]); return true;
    });
}
function near(a: number, b: number): boolean { return Math.abs(a - b) <= .001; }
function orderedEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
/** The SaveManager additionally validates complete item lifecycle and base rules.
 * This boundary checks referential integrity without loading/mutating InventoryStore. */
function inventoryShape(inventory: Readonly<InventoryState>): boolean {
  return runtimeRecord(inventory) && Array.isArray(inventory.items)
    && runtimeRecord(inventory.equipment) && Array.isArray(inventory.equipment.toolIds)
    && Array.isArray(inventory.equipment.defenseIds) && runtimeRecord(inventory.run)
    && typeof inventory.run.id === 'string' && inventory.run.id.length > 0
    && runtimeStrings(inventory.run.carriedOutIds, 4096) && runtimeStrings(inventory.run.destroyedIds, 4096)
    && runtimeRecord(inventory.run.revealedNodes)
    && Object.values(inventory.run.revealedNodes).every(ids => runtimeStrings(ids, 4096))
    && inventory.items.every(item => runtimeRecord(item) && typeof item.id === 'string'
      && (item.kind === 'weapon' || item.kind === 'apparel' || item.kind === 'contaminant') && runtimeRecord(item.location))
    && new Set(inventory.items.map(item => item.id)).size === inventory.items.length;
}
function validateInventoryBindings(value: RiftRecoveryState, inventory: Readonly<InventoryState>): boolean {
  if (!inventoryShape(inventory)) return false;
  const ledger = inventory.run!;
  if (value.phase === 'settled') {
    const outcome = value.run.lastEndReason === 'extract' ? 'extract' : value.run.lastEndReason === 'abandon' ? 'abandon' : 'death';
    return ledger.status === 'settled' && !ledger.baseSettled && ledger.outcome === outcome
      && ledger.kindlingGained === value.run.lastKindling;
  }
  if (!validArsenalRecovery(value, inventory)) return false;
  if (ledger.status !== 'active' || ledger.baseSettled || ledger.outcome !== undefined) return false;
  if (ledger.catalogVersion === 'contaminant-v1' && !ledger.dropPlan) return false;
  if (ledger.combatRulesVersion !== 2) {
    if (value.ai.enemies.some(enemy => (enemy.controlProtectionRemainingMs ?? 0) > 0)) return false;
    const hostControls = runtimeRecord(value.world) && runtimeRecord(value.world.hosts) && Array.isArray(value.world.hosts.controls) ? value.world.hosts.controls : [];
    if (hostControls.some(row => Array.isArray(row) && runtimeRecord(row[1])
      && typeof row[1].protectionRemainingMs === 'number' && row[1].protectionRemainingMs > 0)) return false;
  }
  const items = new Map(inventory.items.map(item => [item.id, item]));
  for (const slot of apparelSlots) {
    const id = inventory.equipment[`${slot}Id`];
    if (id != null && (!wornApparel(inventory, slot) || !ledger.carriedOutIds.includes(id))) return false;
  }
  if (inventory.items.some(i => i.kind === 'apparel' && (!validApparel(i.apparel) || i.apparel.id !== i.id))) return false;
  const weapon = inventory.equipment.weaponId ? items.get(inventory.equipment.weaponId) : null;
  if (weapon && (weapon.kind !== 'weapon' || !weapon.weapon || weapon.location.kind !== 'carried'
    || weapon.weapon.stage !== 'tool' || !runtimeInteger(weapon.weapon.usesRemaining, 1)
    || !weaponSpec(weapon.weapon))) return false;
  if (inventory.equipment.weaponId && !weapon) return false;
  if (value.combat.weaponId !== (weapon?.kind === 'weapon' ? weapon.weapon.definitionId : null)) return false;
  const toolIds = inventory.equipment.toolIds;
  if (value.tools.loadoutIds.some((id, index) => id !== (toolIds[index] ?? null))
    || toolIds.slice(value.tools.loadoutIds.length).some(id => id !== null)) return false;
  for (const [index, id] of value.tools.loadoutIds.entries()) {
    if (id === null) continue;
    const item = items.get(id);
    if (item?.kind !== 'contaminant' || !item.contaminant || item.location.kind !== 'carried'
      || item.contaminant.stage !== 'tool' || (!runtimeInteger(item.contaminant.usesRemaining, 1)
        && !(item.contaminant.usesRemaining === 0 && getBoundCatalogPassive(item.contaminant, ledger.id)))
      || !TOOL_TYPES.includes(item.contaminant.type)) return false;
    const slot = getContaminantSlot(item.contaminant);
    if (slot === null) return false;
    const passive = slot === 'passive' && !inventory.equipment.breach?.[id];
    if (passive !== (index === value.tools.loadoutIds.length - 1)) return false;
  }
  for (const type of ['muffle', 'siphon'] as const) {
    const item = value.tools.loadoutIds.map(id => id ? items.get(id) : undefined)
      .find(candidate => candidate?.kind === 'contaminant' && !inventory.equipment.breach?.[candidate.id] && candidate.contaminant.type === type);
    if (value.tools[type].triggersRemaining !== (item?.kind === 'contaminant' ? item.contaminant.usesRemaining : 0)) return false;
  }
  const catalog = value.tools.catalog;
  if (catalog) {
    if (ledger.catalogVersion !== 'contaminant-v1' && (catalog.effects.length > 0 || catalog.serial > 0)) return false;
    if (catalog.runId !== ledger.id && (ledger.catalogVersion === 'contaminant-v1' || catalog.runId !== '' || catalog.serial > 0 || catalog.effects.length > 0)) return false;
    const receipts = ledger.actionReceipts ?? {};
    if (catalog.completedActions.some(action => !receipts[action] || receipts[action]!.catalogVersion !== 'contaminant-v1'
      || typeof receipts[action]!.definitionId !== 'string')) return false;
    for (const effect of catalog.effects) {
      const receipt = receipts[effect.actionId];
      if (!receipt || receipt.itemId !== effect.sourceInstanceId || receipt.definitionId !== effect.definitionId || receipt.catalogVersion !== effect.catalogVersion) return false;
      const source = items.get(effect.sourceInstanceId);
      if (source) {
        if (source.kind !== 'contaminant' || source.contaminant.type !== 'catalog') return false;
        const ability = getCatalogRuntimeAbility(source.contaminant);
        if (!ability || ability.definitionId !== effect.definitionId || ability.catalogVersion !== effect.catalogVersion) return false;
      } else if (!ledger.destroyedIds.includes(effect.sourceInstanceId) || !receipt.broken) return false;
    }
  } else if (value.tools.loadoutIds.some(id => id && items.get(id)?.kind === 'contaminant'
    && (items.get(id) as {contaminant?:{type:string}}).contaminant?.type === 'catalog')) return false;
  const nodeIds = new Set(value.search.nodes.map(node => node.id));
  const kills = new Set<number>();
  for (const [id, ids] of Object.entries(ledger.revealedNodes)) {
    if (nodeIds.has(id)) continue;
    const ordinal = Number(id.split(':')[2]);
    if (ids.length !== 1 || kills.has(ordinal) || ordinal > value.result.killCount ||
        !matchesKillDrop(ledger, id, items.get(ids[0]!))) return false;
    kills.add(ordinal);
  }
  for (const node of value.search.nodes) {
    const revealed = ledger.revealedNodes[node.id], cached = node.revealedItem;
    const planned = ledger.dropPlan?.entries.find(entry => entry.nodeId === node.id)?.contaminant;
    if (cached?.kind === 'contaminant' && (planned
      ? JSON.stringify(cached.contaminant) !== JSON.stringify(planned)
      : cached.contaminant.type === 'catalog')) return false;
    if (node.collected && cached) {
      if (!revealed || !orderedEqual(revealed, [cached.id])) return false;
      const actual = items.get(cached.id);
      if (!actual) { if (!ledger.destroyedIds.includes(cached.id)) return false; }
      else {
        if (actual.kind !== cached.kind || (actual.kind!=='contaminant'&&JSON.stringify(gearOf(actual))!==JSON.stringify(gearOf(cached)))|| actual.source?.runId !== ledger.id || actual.source.nodeId !== node.id
          || actual.source.fragmentId !== value.search.fragmentTypeId) return false;
        if (actual.location.kind !== 'carried' && (actual.location.kind !== 'ground' || actual.location.runId !== ledger.id)) return false;
        if (actual.kind === 'apparel' && cached.kind === 'apparel'
          && (actual.apparel.definitionId !== cached.apparel.definitionId || actual.apparel.stage !== 'defense')) return false;
        if (actual.kind === 'weapon' && cached.kind === 'weapon'
          && (!actual.weapon || actual.weapon.definitionId !== cached.weapon.definitionId)) return false;
        if (actual.kind === 'contaminant' && cached.kind === 'contaminant'
          && (!actual.contaminant || actual.contaminant.type !== cached.contaminant.type
            || actual.contaminant.rarity !== cached.contaminant.rarity || actual.contaminant.quality !== cached.contaminant.quality
            || actual.contaminant.catalog?.definitionId !== cached.contaminant.catalog?.definitionId
            || actual.contaminant.catalog?.catalogVersion !== cached.contaminant.catalog?.catalogVersion
            || actual.contaminant.catalog?.appearanceId !== cached.contaminant.catalog?.appearanceId
            || actual.contaminant.catalog?.offeringProfileId !== cached.contaminant.catalog?.offeringProfileId)) return false;
      }
    } else if (revealed || (cached && items.has(cached.id))) return false;
  }
  const known = new Set([...ledger.carriedOutIds, ...ledger.destroyedIds, ...Object.values(ledger.revealedNodes).flat()]);
  if (inventory.items.some(item => item.location.kind === 'carried' && !known.has(item.id))) return false;
  return value.field.acquisitionRun !== ledger.id || value.field.acquiredIds.every(id => known.has(id));
}

export function validateRiftRecoveryState(
  value: unknown, inventory?: Readonly<InventoryState>, elapsedMs?: number,
): value is RiftRecoveryState {
  if (!runtimeRecord(value) || value.version !== 1 || !validConditions(value.conditions)
    || !validateRunRuntimeState(value.run) || !validResult(value.result) || !runtimeInteger(value.presentationSequence)
    || (elapsedMs !== undefined && (!runtimeNumber(elapsedMs, 0) || !near(value.run.elapsedMs, elapsedMs)))) return false;
  if (value.phase === 'settled') {
    if (!value.run.runEnded || !value.run.settlementSaved) return false;
    return inventory === undefined || validateInventoryBindings(value as unknown as SettledRiftRecoveryState, inventory);
  }
  if (value.phase !== 'active' || value.run.runEnded || !runtimeRecord(value.physics)
    || value.physics.fixedStep !== true || value.physics.fps !== 60 || value.physics.timeScale !== 1
    || !runtimeNumber(value.physics.elapsedMs, 0) || !validatePlayerRuntimeState(value.player)
    || !validateCombatRuntimeState(value.combat, value.conditions.maxHealth ?? 100) || !validateAIRuntimeState(value.ai) || !validateToolRuntimeState(value.tools)
    || !validateChaosRuntimeState(value.chaos) || !validateLootSearchRuntimeState(value.search)
    || !validateFieldLootRuntimeState(value.field) || !validateTrailRuntimeState(value.trail)
    || !validateMinimapRuntimeState(value.minimap) || !runtimeRecord(value.world)
    || !Array.isArray(value.defenseHudEffects) || value.defenseHudEffects.length > 32
    || !value.defenseHudEffects.every(row => runtimeRecord(row) && typeof row.label === 'string' && row.label.length > 0 && row.label.length <= 160
      && (row.remainingMs === undefined || runtimeNumber(row.remainingMs, Number.MIN_VALUE)))) return false;
  const active = value as unknown as ActiveRiftRecoveryState;
  const { ai, combat, tools, chaos, search, player, trail, minimap } = active;
  if (combat.dead || !combat.enabled || combat.signature !== ai.signature || combat.runSeed !== ai.runSeed
    || search.runSeed !== ai.runSeed
    || !near(search.kindlingValueModifier, active.conditions.modifiers.kindlingValueModifier)
    || !near(search.kindlingAffinity ?? 0, active.conditions.kindlingAffinity ?? 0)
    || !orderedEqual(ai.enemies.map(enemy => enemy.id), combat.enemies.map(enemy => enemy.id))) return false;
  const roster = new Set(combat.enemyIds);
  const hosts = runtimeRecord(active.world) && runtimeRecord(active.world.hosts) && Array.isArray(active.world.hosts.hosts) ? active.world.hosts.hosts : [];
  const deadHosts = hosts.filter(host => runtimeRecord(host) && runtimeRecord(host.state) && host.state.alive === false).length;
  if (ai.enemies.some(enemy => !roster.has(enemy.id)) || active.result.killCount !== roster.size - ai.enemies.length + deadHosts) return false;
  for (let index = 0; index < ai.enemies.length; index++) {
    const enemy = ai.enemies[index]!, attack = combat.enemies[index]!;
    if (enemy.entity.attackCommitted !== (attack.attackPhase === 'windup') || attack.controlInterruptRevision > enemy.attackInterruptRevision
      || !near(enemy.entity.position.x, enemy.state.position.x) || !near(enemy.entity.position.y, enemy.state.position.y)) return false;
  }
  const attackFactor = player.speedModifiers.find(([source]) => source === 'attack')?.[1];
  if (
    combat.phase === 'idle' || (combat.plan && combat.swingElapsedMs >= 0.8 * combat.plan.interval)
      ? attackFactor !== undefined
      : attackFactor !== GAME_CONSTANTS.COMBAT.ATTACK_SELF_SLOW
  )
    return false;
  if (combat.phase !== 'idle' && combat.weaponId !== combat.swingWeaponId
    && !(combat.weaponId === null && combat.weaponUseCommitted)) return false;
  const chaosFactor = player.speedModifiers.find(([source]) => source === 'chaos')?.[1];
  // The complete world snapshot verifies which source won. Only that source
  // contributes to the live projection, so recovery cannot reroll a tie.
  const p = chaos.primary;
  const primary = p && resolvePrimaryAssimilation({
    version: 1, worlds: p.primary ? { [p.primary]: p.points } : {}, unattributed: 0,
  }, p.primary, p.worldId);
  const projectedChaos = primary ? getPrimaryModulators(chaos.lastModulated, primary)
    : chaos.assimilationMode ? getAssimilationModulators(chaos.lastModulated, chaos.assimilationValue!)
    : getChaosModulators(chaos.lastModulated);
  if (primary && chaosFactor === undefined) return false;
  if (primary?.friendly && (chaos.chasingEnemyIds.length
    || ai.enemies.some(e => e.state.state === AIState.CHASE || e.state.pendingDamage || e.state.engaged)
    || combat.enemies.some(e => e.attackPhase === 'windup'))) return false;
  if (chaosFactor !== undefined && !near(chaosFactor, projectedChaos.speedMult)) return false;
  // create() leaves the initial hearing projection to the first Tool.update.
  if (tools.elapsedMs > 0 && ai.hearingSuppressed !== (tools.muffle.episodeActive || tools.muffle.equipped
    || tools.catalog?.effects.some(effect => effect.resolvedParams.familyId === 'silence') === true)) return false;
  if ((ai.playerActionSilenced ?? false) !== (tools.catalog?.effects.some(effect => effect.resolvedParams.familyId === 'silence') ?? false)) return false;
  // Historical crossing membership and independent stops can outlive a killed body.
  // The initial authored roster, never arbitrary IDs, remains their identity authority.
  if (tools.stitchStops.some(stop => !roster.has(stop.enemyId))
    || tools.stitches.some(line => line.affectedEnemyIds.some(id => !roster.has(id))
      || line.previousPositions.some(previous => !roster.has(previous.enemyId)))
    || tools.anchors.some(anchor => anchor.affectedEnemyIds.some(id => !roster.has(id)))
    || chaos.chasingEnemyIds.some(id => !ai.enemies.some(enemy => enemy.id === id))
    || chaos.detectionCooldowns.some(entry => !roster.has(entry.enemyId))) return false;
  const extended = tools.extended;
  if (extended) {
    const hostIds = new Set(hosts.filter(runtimeRecord).map(host => host.id));
    if ([...extended.freezes, ...extended.stuns, ...extended.marks, ...extended.tracking, ...(extended.indicators ?? [])]
      .some(effect => !roster.has(effect.enemyId))
      || [...extended.delays, ...extended.combusts].some(effect => !hostIds.has(effect.hostId))
      // A host can also report hearing through the scene's shared discovery gate.
      || extended.scatter.suppressedEnemyIds.some(id => !roster.has(id) && !hostIds.has(id))) return false;
  }
  if (tools.catalog) {
    if (tools.catalog.controlRejections?.some(row => !roster.has(row.enemyId))) return false;
    const hostIds = new Set(hosts.filter(runtimeRecord).map(host => host.id));
    const hostControls = runtimeRecord(active.world) && runtimeRecord(active.world.hosts) && Array.isArray(active.world.hosts.controls) ? active.world.hosts.controls : [];
    for (const row of hostControls) {
      if (!Array.isArray(row) || row.length !== 2 || !runtimeRecord(row[1]) || !Array.isArray(row[1].suppressions)) return false;
      for (const source of row[1].suppressions) {
        if (!Array.isArray(source) || typeof source[0] !== 'string') return false;
        if (source[0].startsWith('ability:') && !tools.catalog.effects.some(effect => effect.effectId === source[0]
          && effect.resolvedParams.familyId === 'suppress' && effect.targetId === row[0])) return false;
      }
    }
    for (const effect of tools.catalog.effects) {
      const family = effect.resolvedParams.familyId;
      if (effect.targetId !== null && !(family === 'suppress' ? hostIds : roster).has(effect.targetId)) return false;
      if (effect.affectedEnemyIds.some(id => !roster.has(id)) || effect.previousPositions.some(row => !roster.has(row.enemyId))
        || effect.stops.some(row => !roster.has(row.enemyId))) return false;
      if (family === 'suppress') {
        const host = hosts.find(host => runtimeRecord(host) && host.id === effect.targetId);
        const control = hostControls.find(row => Array.isArray(row) && row[0] === effect.targetId)?.[1];
        const source = runtimeRecord(control) && Array.isArray(control.suppressions)
          ? control.suppressions.find(row => Array.isArray(row) && row[0] === effect.effectId) : undefined;
        if (runtimeRecord(host) && runtimeRecord(host.state) && host.state.alive && (!Array.isArray(source)
          || !runtimeNumber(source[1], effect.remainingTime - .001, effect.resolvedParams.durationMs + .001))) return false;
      }
      if (family === 'solidify' && effect.controlActive) {
        const enemy = ai.enemies.find(enemy => enemy.id === effect.targetId);
        if (!enemy || (enemy.controlProtectionRemainingMs ?? 0) > 0) return false;
      }
      for (const stop of effect.stops) {
        const enemy = ai.enemies.find(enemy => enemy.id === stop.enemyId);
        if (enemy && (enemy.controlProtectionRemainingMs ?? 0) > 0) return false;
      }
      if (family === 'image_lure') {
        const decoy = ai.visualDecoys?.find(([source]) => source === effect.effectId)?.[1];
        if (!decoy || !near(decoy.x, effect.position.x) || !near(decoy.y, effect.position.y)) return false;
      }
    }
  }
  if (trail.mapWidth !== minimap.mapWidth || trail.tileSize !== minimap.tileSize
    || trail.visited.some(entry => entry.tileKey >= minimap.mapWidth * minimap.mapHeight)) return false;
  // Owners keep their own clocks (including the death frame that skips Tool.update).
  // Offline time is never added and physicsElapsedMs is not an expedition clock.
  const clock = elapsedMs ?? active.run.elapsedMs;
  if ([tools.elapsedMs, chaos.clockMs, trail.elapsedMs].some(time => time > clock + .001)) return false;
  return inventory === undefined || validateInventoryBindings(active, inventory);
}
