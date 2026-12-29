import { availableItem } from '@/systems/arsenal/melee';
import { apparelSlots, getEquipmentLifecycle } from '@/types/inventory-types';
import { slotName } from './apparel-presentation';
import { projectKit } from './keeper-kit';
import { comparison, charmDetail, indexPieces, projectPiece, relicUsage } from './arsenal-items';
import { forecast } from './arsenal-fitting';
import { readAttackSpeedModifiers } from '@/systems/motion/attack-speed';
import { gameState } from '@/managers/game-state';
import { bodyReading } from './assimilation-readout';
import { sightExample } from './sight-example';
import { departureExposure, patrolSightExample, type PatrolSight } from '@/systems/rift-sight';
import { metresText, sightText } from '@/config/rift-distance';
import { assimilationHostilityMultiplier, resolvePrimaryAssimilation, type PrimaryAssimilation } from '@/systems/assimilation-system';
import { getDestinationEffect } from '@/managers/assimilation-destination';
import { growthSystem } from '@/systems/growth-system';
import { calculateKindlingYieldExamples } from '@/systems/kindling-yield';
import { formatChaosRateDelta } from './side-effect-labels';
import { outfitIcon, outfitModelId } from '@/systems/outfit/catalog';
import { getContaminantQualityName, getContaminantQualityRank, getContaminantMaxUses, supportsContaminantQuality } from '@/systems/contaminant-quality';
/** Projects the one inventory owner into the shared base / field view. */
import { GAME_CONSTANTS } from '@/config/constants';
import { getCatalogRuntimeAbility, projectItemForPlayer, projectDiscoveredCatalogItems } from '@/systems/contaminant-catalog';
import { contaminantSystem } from '@/systems/contaminant-system';
import { inventoryStore, type InventoryStore } from '@/systems/inventory-store';
import { itemIconUrl, itemStageLabel } from './contaminant-presentation';
import { getSurvivalAttributes, sumPollutionResistance } from '@/systems/survival-attributes';
import type { InventoryError, InventoryItem, InventoryResult } from '@/types/inventory-types';
import type { Vector2 } from '@/types/game-types';
import { getRarityName } from './contaminant-names';
import { inventoryPanel, type InventoryPanelOptions, type InventoryPanelAction, type InventoryPanelActionResult, type InventoryPanelItem, type InventoryPanelMode, type InventoryPanelSnapshot } from './dom/inventory-panel';

const ERRORS: Record<InventoryError, string> = {
  'duplicate-action': '这项操作已经完成。',
  'invalid-item': '这件物品已不可用。', 'duplicate-id': '同一件物品只能选择一次。',
  'wrong-location': '物品位置已变化，请重新选择。', equipped: '本趟已装配的物品不能卸下。',
  incompatible: '这件物品不能放在这个位置。', overweight: '超过负重上限，请减少携带。',
  'run-active': '本次出击尚未结算。', 'no-active-run': '本次出击已结束。',
  'invalid-ground': '物品已不在可取范围内，或这里无法放下物品。',
  'storage-failed': '未能保存，本次操作没有生效。请释放按键后重试。',
  'not-ready': '请先放上供奉台。净化点承受冲击后，供奉才会推进。',
  'missing-weapon': '请先装上一把武器。',
};
export function inventoryError(error: InventoryError): string { return ERRORS[error]; }

export interface InventoryPresenterOptions {
  mode: InventoryPanelMode;
  onClose: () => void;
  onDepart?: () => void;
  /** Scene owns the selected grade; inventory edits never change it implicitly. */
  getDepartureGrades?: () => InventoryPanelSnapshot['departureGrades'];
  onSelectDepartureGrade?: (id: string) => void;
  onSelectDestination?: (id: string) => void;
  /** Navigation only; offering remains owned by the purification scene. */
  onOffering?: () => void;
  mount?: HTMLElement;
  preparationNarration?: InventoryPanelOptions['preparationNarration'];
  getPreparationActorRegion?: InventoryPanelOptions['getPreparationActorRegion'];
  isPreparationPaused?: InventoryPanelOptions['isPreparationPaused'];
  /** The field may change the load penalty with embers, without moving an item. */
  getFieldSurvival?: () => ReturnType<typeof getSurvivalAttributes>;
  /** Resolve conditional affixes with the current load, pursuit and pollution. */
  getFieldGear?: InventoryPanelOptions['getFieldGear'];
  /** Current forward vision radius in world units, including temporary effects. */
  getFieldSight?: () => number;
  /** Only a trip with recorded patrol rules can supply this example. */
  patrolSight?: PatrolSight;
  getPollutionResistanceBonus?: () => number;
  /** null denotes the frozen legacy pollution protocol; zero is a visible state. */
  getAssimilation?: () => number | null;
  /** Defined only when the run uses its frozen world to determine affinity. */
  getAssimilationWorld?: () => string | undefined;
  getNearby?: () => readonly InventoryItem[];
  getDropPosition?: () => Vector2;
  canTake?: (item: InventoryItem) => boolean;
  canDrop?: (position: Vector2) => boolean;
  onTaken?: (ids: readonly string[]) => string | undefined;
  afterMutation?: () => Promise<void>;
}

export function projectInventoryItem(
  item: InventoryItem, mode: InventoryPanelMode, index?: ReturnType<typeof indexPieces>,
): InventoryPanelItem {
  const eq = index?.eq ?? inventoryStore.getEquipment();
  const slot = eq.toolIds.indexOf(item.id);
  const equippedLabel = eq.weaponId === item.id ? '在手' : slot >= 0 ? (slot === contaminantSystem.getSortiePassiveSlotIndex() ? '被动栏' : `工具 ${GAME_CONSTANTS.CONTAMINANT.SORTIE_ACTIVE_KEYS[slot] ?? slot + 1}`) : undefined;
  const lifecycle = getEquipmentLifecycle(item);
  const canEquip = lifecycle.stage === 'tool' && lifecycle.usesRemaining > 0;
  const offering = item.location.kind === 'defense';
  const common = { id: item.id, modelId: outfitModelId(item), kind: item.kind, weight: inventoryStore.getWeight(item), location: item.location.kind, equippedLabel, canEquip, usesRemaining: lifecycle.stage === 'tool' ? lifecycle.usesRemaining : undefined, stageLabel: offering ? undefined : lifecycle.stage === 'tool' ? '可装备' : '待供奉', canOffer: lifecycle.stage === 'defense' && item.location.kind === 'stash' };
  if (item.kind !== 'contaminant') {
    const pieces = index ?? indexPieces(inventoryStore, mode);
    return { ...common, ...projectPiece(inventoryStore, item, mode === 'rift', pieces) };
  }
  const c = item.contaminant, view = projectItemForPlayer(c);
  const count = contaminantSystem.getSortieSlotCount();
  const passive = view.slot === 'passive', unknown = view.identification === 'unidentified';
  const ability = !unknown ? getCatalogRuntimeAbility(c) : null;
  const runConsumption = ability?.scope === 'run';
  const usage = !unknown && !view.inert ? relicUsage(inventoryStore, item) : {};
  const chosen = usage.modes?.find((x) => x.kind === usage.activeMode);
  // The fitting room already compares the actual loadouts. Do not put a
  // generic distance next to it, or reveal an unidentified item's effect.
  const example = mode !== 'prepare' && !chosen && ability?.familyId === 'sight'
    ? sightExample(0, (ability.paramValue - 1) * 100) : undefined;
  const toolSlots = canEquip && view.slot
    ? Array.from({ length: count }, (_, i) => i).filter(i => (passive === (i === count - 1)) || (!!usage.modes?.length && i < count-1)).map(String) : [];
  const qualityName = supportsContaminantQuality(c.type) ? getContaminantQualityName(c) : getRarityName(c.rarity);
  const maxUses = view.maxUses ?? (unknown || view.inert ? 0 : getContaminantMaxUses(c));
  return { ...common,...usage,...(view.inert?charmDetail(common.modelId):{}), name: view.name,
    stageLabel: offering && !unknown ? undefined : chosen?.title ?? itemStageLabel(c),
    quality: view.inert ? undefined : unknown ? `品质 · ${qualityName}` : qualityName,
    qualityRank: view.inert ? 0 : getContaminantQualityRank(c), toolSlots, icon: itemIconUrl(c),
    usesRemaining: view.usesRemaining, useUnit: unknown || view.inert ? undefined : runConsumption && !chosen ? '趟' : '次', canEquip: canEquip && !view.inert, canOffer: common.canOffer && !view.inert,
    description: chosen ? chosen.label+'。'+chosen.info : view.inert ? '可以系在提灯上。即使丢弃原件，出发前仍能选用这件挂饰。'
      : unknown ? `${view.offeringSummary} 供奉完成后，就能知道它是什么、有什么用。` : example
        ? `${view.summary}。只计这件物品，视距示例为 ${example.from} → ${example.to}。${example.conditions}` : view.summary,
    explanations: [{ label: unknown ? '供奉说明' : '物件说明', text: view.description },...(usage.explanations??[])],
    stats: [
      ...(view.inert ? [] : [{ label: '品质', value: qualityName }]),
      ...(unknown || c.stage === 'defense' ? [{ label: '供奉进度', value: `${view.impactCharges} / ${view.offeringCharges}` }]
        : view.inert ? [] : [{ label: '类型', value: chosen ? '破封 · '+chosen.title : passive ? runConsumption ? '整趟被动' : '被动' : '主动' },
          { label: chosen?'消耗':'剩余'+(runConsumption?'趟数':'次数'), value: `${view.usesRemaining ?? 0} / ${maxUses}${c.catalog?.runBinding ? ' · 本趟已生效' : ''}` }]),
    ],
  };
}

/** The live radius already includes pollution, gear and temporary effects.
 * A pre-assimilation run can still report its own cone's forward range. */
export function projectFieldPhysiology(assimilation: number | null | undefined, radius: number | undefined,
  patrol?: PatrolSight, effect?: PrimaryAssimilation) {
  const forwardSight = sightText(radius);
  const patrolRange = patrol && (effect
    ? patrolSightExample(patrol, null) * effect.perceptionFactor
    : patrolSightExample(patrol, assimilation ?? null));
  const patrolSight = patrolRange !== undefined && Number.isFinite(patrolRange) && patrolRange > 0
    ? metresText(patrolRange) : undefined;
  if (assimilation == null && forwardSight === undefined && patrolSight === undefined) return undefined;
  return {
    assimilation: assimilation ?? null,
    forwardSight,
    patrolSight: effect?.friendly ? '友好' : patrolSight,
    effect,
    unprovokedPerceptionPercent: assimilation == null || effect?.friendly ? undefined
      : (effect?.perceptionFactor ?? assimilationHostilityMultiplier(assimilation)) * 100,
  };
}

function projectPhysiology(options: InventoryPresenterOptions): InventoryPanelSnapshot['physiology'] {
  if (options.mode === 'prepare') {
    const assimilation = gameState.getAssimilation();
    const composition = gameState.getAssimilationSources();
    const effect = getDestinationEffect();
    return {
      assimilation,
      reading: bodyReading(assimilation, composition, effect.primary),
      composition,
      effect,
      firstContact: !gameState.hasAssimilationContact(effect.worldId),
      losesTreatment: assimilation > 0 && !!gameState.getAssimilationOpportunity()?.impactOccurred,
      opening: departureExposure(gameState.getSortieModifiers().startingChaos, gameState.getPendingSideEffects()),
      growthResistance: growthSystem.getModifiers().chaosResist,
    };
  }
  if (options.mode !== 'rift') return;
  const world = options.getAssimilationWorld?.();
  const effect = world ? resolvePrimaryAssimilation(gameState.getAssimilationSources(), gameState.getAssimilationPrimary(), world) : undefined;
  const body = projectFieldPhysiology(options.getAssimilation?.(), options.getFieldSight?.(), options.patrolSight, effect);
  return effect && body ? { ...body, composition: gameState.getAssimilationSources() } : body;
}

export function projectCharmChoices(store: InventoryStore): InventoryPanelItem[] {
  const worn = store.getEquipment().lanternCharm;
  return projectDiscoveredCatalogItems(store.getDiscoveredCatalogIds())
    .filter(view => view.inert).map(view => ({
      id: view.definitionId, modelId: view.definitionId, name: view.name, icon: outfitIcon(view.definitionId),
      description: view.summary, ...charmDetail(view.definitionId), discovery: true, canEquip: true,
      equippedLabel: worn === view.definitionId ? '提灯挂饰' : undefined,
      weight: 0, location: 'stash', kind: 'contaminant',
    }));
}

/** The lamp carries a learned design. Its original may have been discarded
 * long ago, so never look up or recreate an inventory instance for it. */
export function projectFieldKit(store: InventoryStore): InventoryPanelItem[] {
  const eq = store.getEquipment();
  const worn = projectKit(eq).filter(i => i.equippedLabel);
  const lamp = worn.find(i => i.kitSlot === 'lantern')!;
  const id = eq.lanternCharm;
  const charm = id && store.getDiscoveredCatalogIds().includes(id)
    ? projectDiscoveredCatalogItems([id]).find(view => view.inert) : undefined;
  const stats = [{ label: '挂饰', value: charm ? charm.name : '未系挂饰' }];
  if (charm) {
    const effect = store.usesArsenal() ? charmDetail(charm.definitionId) : undefined;
    stats.push({ label: '挂饰效果', value: effect?.trait ?? '本趟仅作装饰' });
    lamp.flaw = effect?.flaw;
  }
  lamp.stats = stats;
  return worn;
}

function snapshot(options: InventoryPresenterOptions): InventoryPanelSnapshot {
  const eq = inventoryStore.getEquipment();
  const nearby = new Set(options.getNearby?.().map(item => item.id));
  const count = contaminantSystem.getSortieSlotCount();
  const weight = inventoryStore.getCarryWeight();
  const capacity = inventoryStore.getCapacity();
  const misplaced = eq.toolIds.flatMap((id, index) => {
    const item = id ? inventoryStore.getItem(id) : undefined;
    if (item?.kind !== 'contaminant') return [];
    const view = projectItemForPlayer(item.contaminant);
    if (eq.breach?.[item.id] && index < count - 1) return [];
    return (view.slot === 'passive') !== (index === count - 1) ? [`${view.name}需要放进${view.slot === 'passive' ? '被动' : '主动'}栏`] : [];
  });
  const reason = inventoryStore.getRun()?.status === 'active' ? '本次出击尚未结算。'
    : weight > capacity ? '超过负重上限，请减少携带。' : !eq.weaponId ? '出发前请先装备一把武器。' : inventoryStore.getAssembly().conflicts[0] || (misplaced.length ? `${misplaced.join('；')}。` : '');
  const carriedOut = new Set(inventoryStore.getRun()?.carriedOutIds ?? []);
  const items = inventoryStore.getItems();
  const index = indexPieces(inventoryStore, options.mode, items);
  // The loadout is projected separately. Only field loot is exchangeable.
  const carriedGear = options.mode === 'rift' ? items.filter(item =>
    item.location.kind === 'carried' && (carriedOut.has(item.id) || index.worn.has(item.id))) : [];
  const survival = options.getFieldSurvival?.() ?? getSurvivalAttributes();
  const modifiers = gameState.getSortieModifiers();
  const growth = readAttackSpeedModifiers('', growthSystem.getLevel).growthMultiplier ?? 1;
  const physiology = projectPhysiology(options);
  return {
    forecast: options.mode === 'prepare' ? request => forecast(inventoryStore, request, growth, physiology?.opening?.pollution, physiology?.effect) : undefined,
    discoveryProgress: options.mode==='prepare'?inventoryStore.getGearDiscovery():undefined,
    compare:options.mode!=='prepare'?id=>{
      const item = inventoryStore.getItem(id);
      return item && item.kind !== 'contaminant' ? comparison(inventoryStore, item, growth) : '';
    }:undefined,
    physiology,
    departureGrades: options.mode === 'prepare' ? options.getDepartureGrades?.() : undefined,
    departureConditions: options.mode === 'prepare' ? [
      { label: '污染累积速度', value: formatChaosRateDelta(modifiers.chaosRateModifier) },
      { label: '每堆薪柴', value: calculateKindlingYieldExamples(growthSystem.getModifiers().kindlingAffinity, modifiers.kindlingValueModifier).join(' / '), note: '依次为小、中、大堆，已计入额外收获' },
      { label: '出发时的污染', value: modifiers.startingChaos },
    ] : undefined,
    lanternCharm: eq.lanternCharm ?? null,
    charms: options.mode === 'prepare' ? projectCharmChoices(inventoryStore) : undefined,
    discoveries: options.mode === 'catalog' ? projectDiscoveredCatalogItems(inventoryStore.getDiscoveredCatalogIds()).map(view => ({
      id: `discovery:${view.definitionId}`, kind: 'contaminant' as const, discovery: true, name: view.name,
      weight: 0, location: 'stash' as const, description: view.summary,
      ...(view.inert?charmDetail(view.definitionId):{}), stageLabel: view.inert ? '提灯挂饰' : view.slot === 'passive' ? '整趟被动' : '主动',
      icon: outfitIcon(view.definitionId), canEquip: false, canOffer: false,
    })) : undefined,
    kit: options.mode === 'prepare' ? projectKit(eq) : undefined,
    fieldGear: [...carriedGear.map(item => {
      const view = projectInventoryItem(item, 'rift', index);
      return { ...view, equippedLabel: view.equippedLabel ?? '带入', canEquip: false, canOffer: false };
    }), ...(options.mode === 'rift' ? projectFieldKit(inventoryStore) : [])],
    items: items.filter(item => options.mode === 'rift'
      ? (item.location.kind === 'carried' && !carriedOut.has(item.id) && !index.worn.has(item.id)) || nearby.has(item.id)
      : item.location.kind !== 'ground' && availableItem(item)).map(item => projectInventoryItem(item, options.mode, index)),
    equipment: options.mode === 'rift' ? [] : [{ id: 'weapon', label: '在手', itemId: eq.weaponId, locked: false },
      ...apparelSlots.map(id=>({id,label:slotName[id],itemId:eq[`${id}Id`]??null,locked:false})),
      ...Array.from({ length: count }, (_, i) => ({ id: String(i), label: i === count - 1 ? '被动' : `工具 ${GAME_CONSTANTS.CONTAMINANT.SORTIE_ACTIVE_KEYS[i] ?? i + 1}`, itemId: eq.toolIds[i], locked: false }))],
    equippedWeight: carriedGear.reduce((sum, item) => sum + inventoryStore.getWeight(item), 0),
    weight, capacity, survival: { ...survival, resistancePercent: sumPollutionResistance([survival.resistancePercent, options.getPollutionResistanceBonus?.() ?? 0]) }, canDepart: !reason, departReason: reason,
  };
}

function act(action: InventoryPanelAction, options: InventoryPresenterOptions): InventoryPanelActionResult {
  if (action.type === 'inspect') return { ok: true };
  let result: InventoryResult;
  const pos = options.getDropPosition?.() ?? { x: 0, y: 0 };
  const canTake = options.canTake ?? (() => false);
  const canDrop = options.canDrop ?? (() => false);
  const field = options.mode === 'rift';
  if (options.mode === 'prepare' && action.type === 'equipWeapon') result = inventoryStore.prepareWeapon(action.itemId);
  else if (options.mode === 'prepare' && action.type === 'hang') result = inventoryStore.prepareCharm(action.itemId);
  else if (options.mode === 'prepare' && action.type === 'wear') result = inventoryStore.prepareApparel(action.slot, action.itemId);
  else if (options.mode === 'prepare' && action.type === 'equipTool') result = inventoryStore.prepareTool(action.itemId, Number(action.slotId),action.mode);
  else if (options.mode === 'prepare' && action.type === 'wish') result=inventoryStore.preferGear(action.kind,action.group,action.base);
  else if (options.mode === 'prepare' && action.type === 'mechanism') result=inventoryStore.enableMechanism(action.itemId,action.on);
  else if (options.mode === 'catalog' && action.type === 'direct') result=inventoryStore.directGear(action.itemId,action.mechanism);
  else if (options.mode === 'catalog' && action.type === 'discard') result = inventoryStore.discardAtBase(action.itemId);
  else if (options.mode === 'prepare' && action.type === 'unequipTool') result = inventoryStore.prepareTool(null, Number(action.slotId));
  else if (field && action.type === 'take') result = inventoryStore.take(action.itemIds, canTake);
  else if (field && action.type === 'drop') result = inventoryStore.drop(action.itemIds, pos, canDrop);
  else if (field && action.type === 'exchange') result = inventoryStore.exchange(action.takeIds, action.dropIds, pos, { canTake, canDrop });
  else return { ok: false, message: '这里不能执行这项操作。' };
  if (!result.ok) return { ok: false, message: inventoryError(result.error) };
  contaminantSystem.syncInventoryDerivedState();
  if (action.type === 'take') return { ok: true, message: options.onTaken?.(action.itemIds) };
  if (action.type === 'exchange') return { ok: true, message: options.onTaken?.(action.takeIds) };
  return { ok: true, message: action.type === 'discard' ? '物件已永久丢弃，没有返还。' : undefined };
}

export function openInventory(options: InventoryPresenterOptions): void {
  // Close before subscribing so replacing one panel cannot retain its listener.
  inventoryPanel.close();
  let unsubscribe: (() => void) | undefined;
  inventoryPanel.open({ ...options, getSnapshot: () => snapshot(options), getPhysiology: () => projectPhysiology(options), onAction: action => {
    const result = act(action, options);
    return result.ok && options.afterMutation ? options.afterMutation().then(() => result) : result;
  },
    onClose: () => { unsubscribe?.(); unsubscribe = undefined; options.onClose(); },
  });
  unsubscribe = inventoryStore.subscribe(() => inventoryPanel.update());
}
