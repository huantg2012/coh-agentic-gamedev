import { stationPrint } from '@/art/station-print';
import type { WorldInteractionContext } from './world-interaction';
import {
  integrityCapacityRatio,
  integrityCondition,
  integrityConditionLabel,
  integrityFillColor,
  placeIntegrityReadout,
  type IntegrityPlacementInput,
  type IntegrityRect,
  type IntegritySide,
} from '@/ui/chamber-integrity-placement';
import { INTEGRITY_TIMING, type IntegrityPresentation } from '@/ui/chamber-integrity-lifecycle';
import { eventBus } from '@/core/event-bus';
import { gameState } from '@/managers/game-state';
import type { ModuleType, SortieModifiers } from '@/managers/game-state';
import { saveManager } from '@/managers/save-manager';
import { audioManager } from '@/managers/audio-manager';
import { GameEvent } from '@/types/events';
import { GAME_CONSTANTS } from '@/config/constants';
import { growthSystem } from '@/systems/growth-system';
import { calculateKindlingYieldExamples } from '@/systems/kindling-yield';
import { formatChaosRateDelta } from '@/ui/side-effect-labels';
import { MODULE_LABEL } from './module-labels';
import { createGamePanel, getDomUiRoot } from './panel-styles';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// Compatible alias for the accepted core sample; all three modules now share it.
export type CoreAllocationContext = WorldInteractionContext & {
  /** Run after scene animation updates and before the same browser paint. */
  readonly subscribeFrame?: (update: () => void) => () => void;
  /** Current camera projection, including all player equipment. */
  readonly getIntegrityGeometry?: () => {
    device: IntegrityRect;
    player: IntegrityRect;
    playerX: number;
    hysteresis: number;
    reserved?: readonly IntegrityRect[];
  };
  /** The module owns both surfaces; the DOM never starts a separate opacity clock. */
  readonly getIntegrityPresentation?: (input: IntegrityPlacementInput) => IntegrityPresentation;
  readonly onIntegrityClose?: () => void;
};

let coreContext: CoreAllocationContext | null = null;
let anchorFrame = 0;
let stopFollowing: (() => void) | null = null;
let integritySide: IntegritySide | undefined;
let commitTimer: ReturnType<typeof setTimeout> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let closing = false;
let committing = false;
let saveFailed = false;
let panel: HTMLDivElement | null = null;
let currentModuleId: string | null = null;
let selectedAmount = 0;
let onCloseCallback: (() => void) | null = null;

const EFFECT_LABEL: Record<ModuleType, string> = {
  CORE: '污染增速',
  STORAGE: '每堆薪柴所得',
  PURIFIER: '初始污染',
};
// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const allocationPanel = {
  isOpen(): boolean {
    return panel !== null;
  },

  open(moduleId: string, onClose?: () => void, context?: CoreAllocationContext): void {
    if (panel) return; // already open
    currentModuleId = moduleId;
    coreContext = context ?? null;
    selectedAmount = 0;
    previousFraction = 0;
    integritySide = undefined;
    closing = false;
    saveFailed = false;
    onCloseCallback = onClose ?? null;
    createPanel();
    audioManager.playSFX('sfx-ui-open');
  },

  close(immediate = false): void {
    if (!panel) return;
    if (closing && !immediate) return;
    const finish = (): void => {
      const onClose = onCloseCallback;
      onCloseCallback = null;
      destroyPanel();
      onClose?.();
    };
    if (immediate) {
      coreContext?.onIntegrityClose?.();
      finish();
      return;
    }
    audioManager.playSFX('sfx-ui-close');
    if (coreContext?.onIntegrityClose) {
      closing = true;
      panel.classList.add('core-closing');
      coreContext.onIntegrityClose();
      closeTimer = setTimeout(finish, INTEGRITY_TIMING.sideOutMs);
    } else finish();
  },
};

// ---------------------------------------------------------------------------
// Panel creation
// ---------------------------------------------------------------------------

function createPanel(): void {
  const mod = gameState.getModule(currentModuleId!);
  if (!mod) return;

  panel = createGamePanel('allocation-panel');
  panel.classList.add('core-allocation', `allocation-${mod.type.toLowerCase()}`);
  panel.classList.toggle('is-unanchored', !coreContext?.getIntegrityGeometry);

  const root = getDomUiRoot();
  const backdrop = document.createElement('div');
  backdrop.className = coreContext
    ? `core-allocation-backdrop allocation-${mod.type.toLowerCase()}`
    : 'game-panel-backdrop';
  backdrop.id = 'allocation-backdrop';
  root.appendChild(backdrop);

  render(mod.type, mod.hp, mod.maxHp);
  root.appendChild(panel);
  if (coreContext) {
    const followCore = (): void => {
      if (!panel || !coreContext) return;
      const anchor = coreContext.getAnchor();
      for (const element of [panel, backdrop]) {
        element.style.setProperty('--core-x', `${anchor.x}px`);
        element.style.setProperty('--core-y', `${anchor.y}px`);
      }
      positionIntegrityReadout();
      panel.classList.add('core-present');
      if (!coreContext.subscribeFrame) anchorFrame = requestAnimationFrame(followCore);
    };
    if (coreContext.subscribeFrame) stopFollowing = coreContext.subscribeFrame(followCore);
    followCore();
  }

  document.addEventListener('keydown', onKeyDown);
}

/** Uses logical overlay coordinates; CSS only fades opacity, never crosses the actor. */
function positionIntegrityReadout(): void {
  if (!panel || !coreContext?.getIntegrityGeometry) return;
  const readout = panel.querySelector<HTMLElement>('.core-integrity');
  const work = panel.querySelector<HTMLElement>('.core-work');
  if (!readout || !work) return;
  const geometry = coreContext.getIntegrityGeometry();
  // Keep the complete decision, including long yield/bonus notes and key hints,
  // inside the fixed 960×640 overlay as the device camera finishes moving.
  work.style.top = `${Math.round(Math.max(16, Math.min(624 - work.offsetHeight, coreContext.getAnchor().y - work.offsetHeight / 2)))}px`;
  const identity = panel.querySelector<HTMLElement>('.core-identity');
  if (identity) {
    const width = identity.offsetWidth,
      height = identity.offsetHeight;
    identity.style.left = `${Math.round(
      Math.max(16, Math.min(944 - width, (geometry.device.left + geometry.device.right - width) / 2)),
    )}px`;
    const top = Math.max(16, Math.min(624 - height, Math.floor(geometry.device.top - height - 8)));
    identity.style.top = `${top}px`;
    identity.style.textAlign = 'center';
    // A cropped transition must not force the title back onto the device.
    identity.style.visibility = top + height <= geometry.device.top - 8 ? 'visible' : 'hidden';
  }
  const input: IntegrityPlacementInput = {
    ...geometry,
    previousSide: integritySide,
    width: readout.offsetWidth,
    height: readout.offsetHeight,
    gap: 10,
    clearance: 8,
    allowVerticalPlacement: true,
    viewport: { left: 16, top: 16, right: 944, bottom: 624 },
    reserved: [
      ...(geometry.reserved ?? []),
      ...[work, identity]
        .filter(
          (element): element is HTMLElement => element !== null && element.style.visibility !== 'hidden',
        )
        .map((element) => ({
          left: element.offsetLeft,
          top: element.offsetTop,
          right: element.offsetLeft + element.offsetWidth,
          bottom: element.offsetTop + element.offsetHeight,
        })),
    ],
  };
  const presentation = coreContext.getIntegrityPresentation?.(input);
  const placement = presentation?.placement ?? placeIntegrityReadout(input);
  integritySide = placement.side;
  readout.dataset.side = placement.side;
  readout.style.left = `${Math.round(placement.rect.left)}px`;
  readout.style.top = `${Math.round(placement.rect.top)}px`;
  if (presentation) readout.style.opacity = String(presentation.opacity);
  readout.style.visibility = placement.visible ? 'visible' : 'hidden';
}

function destroyPanel(): void {
  cancelAnimationFrame(anchorFrame);
  stopFollowing?.();
  stopFollowing = null;
  if (commitTimer) clearTimeout(commitTimer);
  if (closeTimer) clearTimeout(closeTimer);
  commitTimer = null;
  closeTimer = null;
  closing = false;
  committing = false;
  coreContext = null;
  document.removeEventListener('keydown', onKeyDown);
  if (panel) {
    panel.remove();
    panel = null;
  }
  document.getElementById('allocation-backdrop')?.remove();
  currentModuleId = null;
  selectedAmount = 0;
}

// Direct amount adjustment (IA §S3 交互契约: ←→ ±1 / Shift+←→ ±5 / Home 归零 /
// End 拉满 / Enter 注入 / Esc 离开). There is no list of selectable options here —
// the amount itself is the thing keyboard input drives, so no cursor/"已选中"
// state is needed (this satisfies "键盘可达" without a button-focus model).
function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.stopPropagation();
    e.preventDefault();
    allocationPanel.close();
    return;
  }

  if (committing || closing) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  const mod = currentModuleId ? gameState.getModule(currentModuleId) : null;
  if (!mod) return;
  const maxAllocatable = getMaxAllocatable(mod.hp, mod.maxHp);

  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) saveFailed = false;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.stopPropagation();
    e.preventDefault();
    const step = e.shiftKey ? 5 : 1;
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    selectedAmount = Math.max(0, Math.min(maxAllocatable, selectedAmount + dir * step));
    rerender();
    return;
  }

  if (e.key === 'Home') {
    e.stopPropagation();
    e.preventDefault();
    selectedAmount = 0;
    rerender();
    return;
  }

  if (e.key === 'End') {
    e.stopPropagation();
    e.preventDefault();
    selectedAmount = maxAllocatable;
    rerender();
    return;
  }

  if (e.key === 'Enter') {
    e.stopPropagation();
    e.preventDefault();
    if (!e.repeat) confirmAllocation();
  }
}

function confirmAllocation(): void {
  if (committing || closing) return;
  if (selectedAmount > 0 && currentModuleId) {
    const spent = saveManager.allocateToModule(currentModuleId, selectedAmount);
    if (spent <= 0) {
      saveFailed = true;
      audioManager.playSFX('sfx-ui-error');
      rerender();
      return;
    }
    saveFailed = false;
    if (spent > 0) {
      eventBus.emit(GameEvent.ALLOCATION_CONFIRMED, {
        allocations: { [currentModuleId]: spent },
      });
    }
    if (spent > 0 && coreContext) {
      committing = true;
      selectedAmount = 0;
      rerender();
      panel?.classList.add('core-committed');
      commitTimer = setTimeout(() => allocationPanel.close(), 650);
    } else {
      allocationPanel.close();
    }
  } else {
    audioManager.playSFX('sfx-ui-error');
  }
}

// ---------------------------------------------------------------------------
// Effect readouts; all repair projections come from GameState.
// ---------------------------------------------------------------------------

function affectedEffect(type: ModuleType): ModuleType {
  if (type === 'PURIFIER' || !gameState.isModuleSwapActive()) return type;
  return type === 'CORE' ? 'STORAGE' : 'CORE';
}

function formatEffectValue(type: ModuleType, mods: SortieModifiers): string {
  if (type === 'CORE') return formatChaosRateDelta(mods.chaosRateModifier);
  if (type === 'STORAGE')
    return calculateKindlingYieldExamples(
      growthSystem.getModifiers().kindlingAffinity,
      mods.kindlingValueModifier,
    ).join(' / ');
  return String(mods.startingChaos);
}

/** Shared by render() (for +/- boundary state) and onKeyDown() (for the keyboard
 *  amount adjustment), so the two never compute the ceiling differently. */
function getMaxAllocatable(hp: number, maxHp: number): number {
  const reserve = gameState.getKindlingReserve();
  const maxUseful = gameState.getMaxUsefulRepairKindling(hp, maxHp);
  return Math.min(reserve, maxUseful);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function render(type: ModuleType, hp: number, maxHp: number): void {
  if (!panel) return;

  const reserve = gameState.getKindlingReserve();
  const repairPer = gameState.getEffectiveRepairPerKindling();
  const repairBonus = gameState.getRepairBonusHp();
  const maxAllocatable = getMaxAllocatable(hp, maxHp);

  const hpPct = integrityCapacityRatio(hp, maxHp) * 100;
  const repairedHp = gameState.previewModuleRepair(hp, maxHp, selectedAmount);
  const repairedPct = integrityCapacityRatio(repairedHp, maxHp) * 100;
  const previewPct = Math.max(0, repairedPct - hpPct);
  const remaining = reserve - selectedAmount;

  const currentMods = gameState.getSortieModifiers();
  const previewMods = gameState.getSortieModifiersAfterRepair(type, selectedAmount);
  const effectType = affectedEffect(type);
  const currentEffect = formatEffectValue(effectType, currentMods);
  const afterEffect = formatEffectValue(effectType, previewMods);
  const isYield = effectType === 'STORAGE';
  const affinity = growthSystem.getModifiers().kindlingAffinity;
  const beforeYields = calculateKindlingYieldExamples(affinity, currentMods.kindlingValueModifier);
  const afterYields = calculateKindlingYieldExamples(affinity, previewMods.kindlingValueModifier);
  const nextYield = isYield ? gameState.getNextKindlingYieldRepair(type, affinity) : null;
  const yieldLabels = ['小份', '中份', '大份'];
  const yieldRows = `<div class="core-yield-heading">每堆所得 · 示例</div><div class="core-yields">${beforeYields
    .map(
      (value, index) =>
        `<div><span>${yieldLabels[index]}</span><b>${value}${selectedAmount > 0 ? ` <i>→</i> <strong>${afterYields[index]}</strong>` : ''}</b></div>`,
    )
    .join('')}</div>`;
  const thresholdNote = !isYield
    ? ''
    : nextYield
      ? `投入 ${nextYield.kindlingCost} 薪柴后，${nextYield.yields.flatMap((value, index) => (value !== beforeYields[index] ? [`${yieldLabels[index]} ${beforeYields[index]}→${value}`] : [])).join('，')}${nextYield.kindlingCost > reserve ? `（尚缺 ${nextYield.kindlingCost - reserve}）` : ''}`
      : hp >= maxHp
        ? '装置已修复，每堆薪柴的示例数量已达上限。'
        : '继续修复不会改变上方的示例数量。';
  const swapNote =
    type !== 'PURIFIER' && gameState.isModuleSwapActive()
      ? `功能互换后，${MODULE_LABEL[type]}影响${isYield ? '薪柴所得' : '污染增速'}。`
      : '';
  const unchangedNote =
    hp >= GAME_CONSTANTS.PURIFICATION.MODULE_EFFECT_HP_REF
      ? '效果已达上限。继续修复能让装置多承受一些伤害。'
      : isYield
        ? '本次修复提高完整度，每堆薪柴的示例数量不变。'
        : `本次修复不改变${EFFECT_LABEL[effectType]}。`;
  const siphonNote = repairBonus > 0 ? ` · 下次投入薪柴时最多额外修复 ${repairBonus} 完整度（仅一次）` : '';

  const feedback = committing
    ? '修复已生效。'
    : saveFailed
      ? '记录未能保存，薪柴未扣除。请重试。'
      : hp >= maxHp
        ? `${MODULE_LABEL[type]}已完整，无需修复。`
        : reserve === 0
          ? '暂无薪柴。撤离裂隙可带回薪柴。'
          : !selectedAmount
            ? '选择这次投入的薪柴数量。'
            : currentEffect === afterEffect
              ? unchangedNote
              : '';
  const tone = integrityFillColor(hp, maxHp);
  const projected = selectedAmount > 0 && !committing;
  const fraction = maxAllocatable > 0 ? selectedAmount / maxAllocatable : 0;
  const duration = Math.max(90, Math.round(240 * Math.abs(fraction - previousFraction)));
  const staticSheet = !coreContext?.getIntegrityGeometry;
  const header = MODULE_LABEL[type];
  const activeControl =
    document.activeElement instanceof HTMLButtonElement && panel.contains(document.activeElement)
      ? document.activeElement.id
      : '';
  panel.setAttribute('aria-label', `${header}投入薪柴`);
  panel.innerHTML = `
    ${staticSheet ? `<div class="station-fallback">${stationPrint(type)}</div>` : ''}
    <div class="core-identity"><span>${header}</span></div>
    <div class="core-integrity" data-condition="${integrityCondition(hp)}" style="--integrity-color:${tone}" aria-live="polite">
      <div class="core-integrity-label"><span>完整度</span><span class="core-integrity-condition">${integrityConditionLabel(hp)}</span></div>
      <div class="core-integrity-value">${hp}<small> / ${maxHp}</small></div>
      <div class="pbar-wrap"><div class="pbar-preview" style="left:${hpPct}%;width:${previewPct}%"></div><div class="pbar-fill" style="width:${hpPct}%"></div></div>
      <div class="core-repair-preview">${committing ? '修复已生效' : projected ? `修复至 ${repairedHp} <span>+${repairedHp - hp}</span>` : ''}</div>
    </div>
    <section class="core-work${isYield ? ' core-work-yield' : ''}">
      <header class="core-work-heading">
        <h2 class="panel-title">${committing ? '已投入' : '投入薪柴'}</h2>
        <span class="core-reserve">储备 <strong>${reserve}</strong></span>
      </header>
      <div class="core-amount" data-idle="${!maxAllocatable || committing}">
        ${dial(maxAllocatable, fraction)}
        <button type="button" class="allocation-step" id="alloc-minus" aria-label="减少一份薪柴" ${!selectedAmount || committing ? 'disabled' : ''}>−</button>
        <output aria-live="polite"><strong>${committing ? '—' : selectedAmount}</strong><span>份</span></output>
        <button type="button" class="allocation-step" id="alloc-plus" aria-label="增加一份薪柴" ${selectedAmount >= maxAllocatable || committing ? 'disabled' : ''}>+</button>
      </div>
      <div class="core-efficiency">每份修复 ${repairPer} 完整度${siphonNote}</div>
      ${isYield ? yieldRows : `<div class="core-outcome"><span>${EFFECT_LABEL[effectType]}</span><span>${currentEffect}${projected ? ` <i>→</i> <strong>${afterEffect}</strong>` : ''}</span></div>`}
      ${isYield ? `<div class="core-yield-note">已计入薪柴亲和。每堆薪柴的数量单独取整。<br>${thresholdNote}</div>` : ''}
      ${swapNote ? `<div class="core-yield-note">${swapNote}</div>` : ''}
      <div class="core-outcome core-remaining"><span>余下薪柴</span><span>${remaining}</span></div>
      <div class="core-reason" role="status" data-error="${saveFailed}">${feedback}</div>
      <div class="core-actions">
        <button type="button" class="paper-tab" id="alloc-confirm" ${!projected ? 'disabled' : ''}><kbd>Enter</kbd> 投入</button>
        <button type="button" id="alloc-close"><kbd>Esc</kbd> 离开</button>
      </div>
      <div class="core-controls">
        <span><kbd>← →</kbd> 调整　Shift ×5</span>
        <button type="button" id="alloc-zero" ${!selectedAmount || committing ? 'disabled' : ''}><kbd>Home</kbd> 归零</button>
        <button type="button" id="alloc-max" ${selectedAmount >= maxAllocatable || committing ? 'disabled' : ''}><kbd>End</kbd> 拉满</button>
      </div>
    </section>`;
  const needle = panel.querySelector<SVGElement>('.core-needle');
  if (
    needle &&
    previousFraction !== fraction &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    needle.animate(
      [
        { transform: `rotate(${sweep(previousFraction)}deg)` },
        { transform: `rotate(${sweep(fraction)}deg)` },
      ],
      { duration, easing: 'ease-out' },
    );
  }
  previousFraction = fraction;
  bindEvents(maxAllocatable);
  positionIntegrityReadout();
  if (activeControl) panel.querySelector<HTMLElement>('#' + activeControl)?.focus({ preventScroll: true });
}

let previousFraction = 0;
function sweep(fraction: number) {
  return (fraction - 0.5) * 102;
}
function dial(max: number, fraction: number) {
  const steps = Math.min(32, max || 16);
  const ticks = Array.from(
    { length: steps + 1 },
    (_, i) =>
      `<path transform="rotate(${sweep(i / steps)} 145 165)" opacity="${max && i / steps <= fraction ? 1 : 0.55}" d="M145 16v${i === 0 || i === steps || i * 2 === steps ? 15 : 7}"/>`,
  ).join('');
  return `<svg class="core-dial" viewBox="0 0 290 105" aria-hidden="true" fill="none" stroke="currentColor">
    <path d="M25 68A154 154 0 0 1 265 68" opacity=".6"/>
    <path stroke-dasharray="1 4" d="M21 64A159 159 0 0 1 269 64"/>
    <g stroke-width="1.5">${ticks}</g>
    <path d="M40 80A135 135 0 0 1 250 80" stroke-width="2" opacity=".46"/>
    ${
      max > 0
        ? `<g class="core-needle" style="transform:rotate(${sweep(fraction)}deg)">
       <path d="M145 7L149 37 145 45 141 37Z" fill="var(--rust)" stroke="#45241f"/><circle cx="145" cy="36" r="2" fill="var(--ink)"/>
    </g>`
        : ''
    }
  </svg>`;
}

function bindEvents(maxAllocatable: number): void {
  if (!panel) return;
  function adjust(value: number) {
    if (closing || committing) return;
    const next = Math.min(maxAllocatable, Math.max(0, value));
    if (next === selectedAmount) return;
    selectedAmount = next;
    saveFailed = false;
    rerender();
  }
  for (const [id, dir] of [
    ['alloc-minus', -1],
    ['alloc-plus', 1],
  ] as const) {
    panel
      .querySelector<HTMLButtonElement>('#' + id)
      ?.addEventListener('click', (event) => adjust(selectedAmount + dir * (event.shiftKey ? 5 : 1)));
  }
  panel.querySelector('#alloc-zero')?.addEventListener('click', () => adjust(0));
  panel.querySelector('#alloc-max')?.addEventListener('click', () => adjust(maxAllocatable));
  panel.querySelector<SVGElement>('.core-dial')?.addEventListener('click', (event) => {
    if (!maxAllocatable) return;
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const angle = Math.atan2(
      ((event.clientX - box.left) * 290) / box.width - 145,
      165 - ((event.clientY - box.top) * 105) / box.height,
    );
    adjust(Math.round((0.5 + (angle * 180) / Math.PI / 102) * maxAllocatable));
  });
  panel.querySelector('#alloc-confirm')?.addEventListener('click', confirmAllocation);
  panel.querySelector('#alloc-close')?.addEventListener('click', () => allocationPanel.close());
}

function rerender(): void {
  if (!panel || !currentModuleId) return;
  const mod = gameState.getModule(currentModuleId);
  if (!mod) return;
  render(mod.type, mod.hp, mod.maxHp);
}
