import { availableItem } from '@/systems/arsenal/melee';
import { apparelSlots, getEquipmentLifecycle } from '@/types/inventory-types';
import { slotName } from './apparel-presentation';
import { comparison, charmDetail, projectPiece, relicUsage } from './arsenal-items';
import { forecast } from './arsenal-fitting';
import { readAttackSpeedModifiers } from '@/systems/motion/attack-speed';
import { gameState } from '@/managers/game-state';
import { assimilationHostilityMultiplier, getAssimilationModulators, POLLUTION_SATURATION } from '@/systems/assimilation-system';
import { growthSystem } from '@/systems/growth-system';
import { calculateKindlingYieldExamples } from '@/systems/kindling-yield';
import { formatChaosRateDelta } from './side-effect-labels';
import { outfitIcon, outfitModelId } from '@/systems/outfit/catalog';
import { getContaminantQualityName, getContaminantQualityRank, getContaminantMaxUses, supportsContaminantQuality } from '@/systems/contaminant-quality';
/** Projects the one inventory owner into the shared base / field view. */
import { GAME_CONSTANTS } from '@/config/constants';
import { getCatalogRuntimeAbility, projectItemForPlayer, projectDiscoveredCatalogItems } from '@/systems/contaminant-catalog';
import { contaminantSystem } from '@/systems/contaminant-system';
import { inventoryStore } from '@/systems/inventory-store';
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
  'not-ready': '尚未成熟，请先到供奉台承受冲击。',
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
  /** Navigation only; offering remains owned by the purification scene. */
  onOffering?: () => void;
  mount?: HTMLElement;
  preparationNarration?: InventoryPanelOptions['preparationNarration'];
  getPreparationActorRegion?: InventoryPanelOptions['getPreparationActorRegion'];
  isPreparationPaused?: InventoryPanelOptions['isPreparationPaused'];
  getPollutionResistanceBonus?: () => number;
  /** null denotes the frozen legacy pollution protocol; zero is a visible state. */
  getAssimilation?: () => number | null;
  getNearby?: () => readonly InventoryItem[];
  getDropPosition?: () => Vector2;
  canTake?: (item: InventoryItem) => boolean;
  canDrop?: (position: Vector2) => boolean;
  onTaken?: (ids: readonly string[]) => void;
  afterMutation?: () => Promise<void>;
}

export function projectInventoryItem(item: InventoryItem, mode: InventoryPanelMode): InventoryPanelItem {
  const eq = inventoryStore.getEquipment();
  const slot = eq.toolIds.indexOf(item.id);
  const equippedLabel = eq.weaponId === item.id ? '在手' : slot >= 0 ? (slot === contaminantSystem.getSortiePassiveSlotIndex() ? '被动挂位' : `工具 ${GAME_CONSTANTS.CONTAMINANT.SORTIE_ACTIVE_KEYS[slot] ?? slot + 1}`) : undefined;
  const lifecycle = getEquipmentLifecycle(item);
  const canEquip = lifecycle.stage === 'tool' && lifecycle.usesRemaining > 0;
  const common = { id: item.id, modelId: outfitModelId(item), kind: item.kind, weight: inventoryStore.getWeight(item), location: item.location.kind, equippedLabel, canEquip, usesRemaining: lifecycle.stage === 'tool' ? lifecycle.usesRemaining : undefined, stageLabel: lifecycle.stage === 'tool' ? '已成熟' : '未成熟', canOffer: lifecycle.stage === 'defense' && item.location.kind === 'stash' };
  if (item.kind !== 'contaminant') return { ...common, ...projectPiece(inventoryStore, item, mode === 'rift') };
  const c = item.contaminant, view = projectItemForPlayer(c);
  const count = contaminantSystem.getSortieSlotCount();
  const passive = view.slot === 'passive', unknown = view.identification === 'unidentified';
  const runConsumption = !unknown && getCatalogRuntimeAbility(c)?.scope === 'run';
  const usage = !unknown && !view.inert ? relicUsage(inventoryStore, item) : {};
  const chosen = usage.modes?.find((x) => x.kind === usage.activeMode);
  const toolSlots = canEquip && view.slot
    ? Array.from({ length: count }, (_, i) => i).filter(i => (passive === (i === count - 1)) || (!!usage.modes?.length && i < count-1)).map(String) : [];
  const qualityName = supportsContaminantQuality(c.type) ? getContaminantQualityName(c) : getRarityName(c.rarity);
  const maxUses = view.maxUses ?? (unknown || view.inert ? 0 : getContaminantMaxUses(c));
  return { ...common,...usage,...(view.inert?charmDetail(common.modelId):{}), name: view.name, stageLabel: chosen?.title ?? itemStageLabel(c),
    quality: view.inert ? undefined : unknown ? `结构保持性 · ${qualityName}` : qualityName,
    qualityRank: view.inert ? 0 : getContaminantQualityRank(c), toolSlots, icon: itemIconUrl(c),
    usesRemaining: view.usesRemaining, useUnit: unknown || view.inert ? undefined : runConsumption && !chosen ? '趟' : '次', canEquip: canEquip && !view.inert, canOffer: common.canOffer && !view.inert,
    description: chosen ? chosen.label+'。'+chosen.info : view.inert ? '临行可选作提灯挂饰，丢弃原件仍保留挂饰。'
      : unknown ? `供奉：${view.offeringSummary} 完成供奉后，揭晓真实物件及裂隙能力。` : view.summary,
    explanations: [{ label: unknown ? '供奉说明' : '物件说明', text: view.description },...(usage.explanations??[])],
    stats: [
      ...(view.inert ? [] : [{ label: unknown ? '结构保持性' : '品质', value: qualityName }]),
      ...(unknown || c.stage === 'defense' ? [{ label: '供奉积累', value: `${view.impactCharges} / ${view.offeringCharges}` }]
        : view.inert ? [] : [{ label: '类型', value: chosen ? '破封 · '+chosen.title : passive ? runConsumption ? '整趟被动' : '被动' : '主动' },
          { label: chosen?'消耗':'剩余'+(runConsumption?'趟数':'次数'), value: `${view.usesRemaining ?? 0} / ${maxUses}${c.catalog?.runBinding ? ' · 本趟已生效' : ''}` }]),
    ],
  };
}

function projectPhysiology(options: InventoryPresenterOptions): InventoryPanelSnapshot['physiology'] {
  if (options.mode === 'prepare') return { assimilation: gameState.getAssimilation() };
  const assimilation = options.mode === 'rift' ? options.getAssimilation?.() : null;
  if (assimilation == null) return undefined;
  return {
    assimilation,
    saturatedVisionPercent: getAssimilationModulators(POLLUTION_SATURATION, assimilation).radiusScale * 100,
    unprovokedPerceptionPercent: assimilationHostilityMultiplier(assimilation) * 100,
  };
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
    return (view.slot === 'passive') !== (index === count - 1) ? [`${view.name}需放入${view.slot === 'passive' ? '被动' : '主动'}挂位`] : [];
  });
  const reason = inventoryStore.getRun()?.status === 'active' ? '本次出击尚未结算。'
    : weight > capacity ? '超过负重上限，请减少携带。' : !eq.weaponId ? '请先装上一把已成熟的武器。' : inventoryStore.getAssembly().conflicts[0] || (misplaced.length ? `${misplaced.join('；')}。` : '');
  const carriedOut = new Set(inventoryStore.getRun()?.carriedOutIds ?? []);
  // The loadout is projected separately. Only field loot is exchangeable.
  const carriedGear = options.mode === 'rift' ? inventoryStore.getItems().filter(item =>
    item.location.kind === 'carried' && (carriedOut.has(item.id) || inventoryStore.isEquipped(item.id))) : [];
  const survival = getSurvivalAttributes();
  const modifiers = gameState.getSortieModifiers();
  const growth = readAttackSpeedModifiers('', growthSystem.getLevel).growthMultiplier ?? 1;
  return {
    forecast: options.mode==='prepare'?request=>forecast(inventoryStore,request,growth):undefined,
    discoveryProgress: options.mode==='prepare'?inventoryStore.getGearDiscovery():undefined,
    compare:options.mode!=='prepare'?id=>{
      const item = inventoryStore.getItem(id);
      return item && item.kind !== 'contaminant' ? comparison(inventoryStore, item, growth) : '';
    }:undefined,
    physiology: projectPhysiology(options),
    departureGrades: options.mode === 'prepare' ? options.getDepartureGrades?.() : undefined,
    departureConditions: options.mode === 'prepare' ? [
      { label: '混乱增速', value: formatChaosRateDelta(modifiers.chaosRateModifier) },
      { label: '每堆所得示例', value: calculateKindlingYieldExamples(growthSystem.getModifiers().kindlingAffinity, modifiers.kindlingValueModifier).join(' / '), note: '小 / 中 / 大份 · 已含亲和' },
      { label: '起始混乱', value: modifiers.startingChaos },
    ] : undefined,
    lanternCharm: eq.lanternCharm ?? null,
    charms: options.mode === 'prepare' ? projectDiscoveredCatalogItems(inventoryStore.getDiscoveredCatalogIds())
      .filter(view => view.inert).map(view => ({
        id: view.definitionId, modelId: view.definitionId, name: view.name, icon: outfitIcon(view.definitionId),
        description: view.summary, ...charmDetail(view.definitionId), discovery: true, canEquip: true, weight: 0, location: 'stash' as const, kind: 'contaminant' as const,
      })) : undefined,
    discoveries: options.mode === 'catalog' ? projectDiscoveredCatalogItems(inventoryStore.getDiscoveredCatalogIds()).map(view => ({
      id: `discovery:${view.definitionId}`, kind: 'contaminant' as const, discovery: true, name: view.name,
      weight: 0, location: 'stash' as const, description: view.summary,
      ...(view.inert?charmDetail(view.definitionId):{}), stageLabel: view.inert ? '提灯挂饰' : view.slot === 'passive' ? '整趟被动' : '主动',
      icon: outfitIcon(view.definitionId), canEquip: false, canOffer: false,
    })) : undefined,
    fieldGear: carriedGear.map(item => {
      const view = projectInventoryItem(item, 'rift');
      return { ...view, equippedLabel: view.equippedLabel ?? '带入', canEquip: false, canOffer: false };
    }),
    items: inventoryStore.getItems().filter(item => options.mode === 'rift'
      ? (item.location.kind === 'carried' && !carriedOut.has(item.id) && !inventoryStore.isEquipped(item.id)) || nearby.has(item.id)
      : item.location.kind !== 'ground' && availableItem(item)).map(item => projectInventoryItem(item, options.mode)),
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
  if (action.type === 'take') options.onTaken?.(action.itemIds);
  if (action.type === 'exchange') options.onTaken?.(action.takeIds);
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
