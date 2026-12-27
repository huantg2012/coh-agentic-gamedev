import { weaponSpec, garmentSpec } from '@/systems/arsenal/catalog';
import { availableItem } from '@/systems/arsenal/melee';
import { printText } from './print-text';
import { rankName } from '../apparel-presentation';
import { projectPiece, improvement } from '../arsenal-items';
import { directPicker } from './gear-controls';
import {
  getContaminantQualityName,
  getContaminantQualityRank,
  supportsContaminantQuality,
} from '@/systems/contaminant-quality';
import { stationPrint } from '@/art/station-print';
import { contaminantSystem } from '@/systems/contaminant-system';
import { audioManager } from '@/managers/audio-manager';
import { gameState } from '@/managers/game-state';
import { inventoryStore } from '@/systems/inventory-store';
import { getEquipmentLifecycle, type InventoryItem } from '@/types/inventory-types';
import { outfitIcon } from '@/systems/outfit/catalog';
import { itemIconUrl } from '@/ui/contaminant-presentation';
import { projectItemForPlayer } from '@/systems/contaminant-catalog';
import { getRarityName } from '@/ui/contaminant-names';
import { buildDefenseInspectHtml, INSPECT_EMPTY_HTML } from './inspect-dock';
import { renderPanelContent, scrollPanelDetails } from './panel-render-state';
import { bindWorldInteraction, type WorldInteractionContext } from './world-interaction';
import { createGamePanel, getDomUiRoot, scrollFocusedIntoView } from './panel-styles';
let panel: HTMLDivElement | null = null;
let cleanupWorldInteraction: (() => void) | null = null;
let onCloseCallback: (() => void) | null = null;
let actionError = '';
function offeringMeta(item: InventoryItem) {
  if (item.kind === 'apparel') {
    const def = garmentSpec(item.apparel)!;
    return {
      name: def.name,
      rank: def.rank,
      badge: rankName[def.rank]!,
      threshold: def.offeringCharges,
      icon: outfitIcon(def.id),
    };
  }
  if (item.kind === 'weapon') {
    const def = weaponSpec(item.weapon)!;
    return {
      name: def.name,
      rank: def.qualityRank,
      badge: def.qualityName,
      threshold: def.offeringCharges,
      icon: outfitIcon(def.id),
    };
  }
  const c = item.contaminant,
    view = projectItemForPlayer(c);
  return {
    name: view.name,
    rank: getContaminantQualityRank(c),
    badge: supportsContaminantQuality(c.type) ? getContaminantQualityName(c) : getRarityName(c.rarity),
    threshold: view.offeringCharges,
    icon: itemIconUrl(c),
  };
}
function offeringIcon(icon: string, size: number): string {
  return `<img src="${printText(icon)}" alt="" width="${size}" height="${size}" draggable="false">`;
}
function chargeArc(item: InventoryItem, threshold: number) {
  const fraction = Math.min(1, getEquipmentLifecycle(item).impactCharges / Math.max(threshold, 1));
  return `<svg class="offer-seal" viewBox="-52 -52 104 104" fill="none" aria-hidden="true">
    <circle r="48" stroke="currentColor" stroke-dasharray="1 4.026" stroke-width="2"/>
    <circle r="43" stroke="currentColor" stroke-opacity=".46"/>
    <circle r="43" pathLength="1" transform="rotate(-90)" stroke="var(--sea)" stroke-width="3" stroke-dasharray="${fraction} 1"/>
    <path d="M-4 -48l4 -4 4 4 -4 4Z" fill="currentColor"/>
  </svg>`;
}
function changeSlot(id: string | null, slot: number): void {
  const result = inventoryStore.slotOffering(id, slot);
  actionError = result.ok
    ? ''
    : result.error === 'storage-failed'
      ? '未能保存，物品还在原处。请重试。'
      : '物品或供奉位已变化，请重新选择。';
  if (result.ok) contaminantSystem.syncInventoryDerivedState();
  render();
}

// Keyboard cursor (IA §0.4 "键盘是第一公民"): three focus regions, cycled with Tab.
type CursorRegion = 'slots' | 'inventory' | 'actions';
const REGION_ORDER: CursorRegion[] = ['slots', 'inventory', 'actions'];

let cursorRegion: CursorRegion = 'slots';
let cursorSlot = 0;
let cursorInv = 0;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const defensePanel = {
  isOpen(): boolean {
    return panel !== null;
  },

  open(onClose?: () => void, context?: WorldInteractionContext): void {
    if (panel) return;
    onCloseCallback = onClose ?? null;
    cursorRegion = 'slots';
    cursorSlot = 0;
    cursorInv = 0;
    actionError = '';
    createPanel(context);
    audioManager.playSFX('sfx-ui-open');
  },

  close(): void {
    if (!panel) return;
    audioManager.playSFX('sfx-ui-close');
    destroyPanel();
    onCloseCallback?.();
    onCloseCallback = null;
  },
};

// ---------------------------------------------------------------------------
// Panel creation
// ---------------------------------------------------------------------------

function createPanel(context?: WorldInteractionContext): void {
  panel = createGamePanel('defense-panel');
  panel.setAttribute('aria-label', '供奉');

  const root = getDomUiRoot();
  const backdrop = document.createElement('div');
  backdrop.className = 'game-panel-backdrop';
  backdrop.id = 'defense-backdrop';
  root.appendChild(backdrop);

  render();
  root.appendChild(panel);
  if (context) {
    cleanupWorldInteraction = bindWorldInteraction(panel, backdrop, context, '供奉台', 'inventory');
  }
  document.addEventListener('keydown', onKeyDown);
}

function destroyPanel(): void {
  cleanupWorldInteraction?.();
  cleanupWorldInteraction = null;
  document.removeEventListener('keydown', onKeyDown);
  if (panel) {
    panel.remove();
    panel = null;
  }
  document.getElementById('defense-backdrop')?.remove();
}

// ---------------------------------------------------------------------------
// Keyboard cursor navigation
// ---------------------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  const target = e.target;
  if (target instanceof HTMLElement && target.closest('.gear-choose')) {
    if (
      e.key === 'Escape' &&
      !(target instanceof HTMLSelectElement && CSS.supports('selector(:open)') && target.matches(':open'))
    ) {
      e.preventDefault();
      target.blur();
    }
    if (e.key === 'Tab' && target instanceof HTMLSelectElement) {
      const confirm = target.closest('.gear-choose')?.querySelector('button');
      e.preventDefault();
      if (!confirm || confirm.hidden || e.shiftKey) target.blur();
      else confirm.focus();
    }
    e.stopPropagation();
    return;
  }
  if (e.key.toLowerCase() === 'r') {
    const pick = panel?.querySelector<HTMLSelectElement>('.gear-choose select');
    if (pick) {
      e.preventDefault();
      e.stopPropagation();
      pick.focus();
    }
    return;
  }
  if (scrollPanelDetails(panel, e)) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    e.preventDefault();
    defensePanel.close();
    return;
  }

  const slots = inventoryStore.getOfferingItems();
  const inventory = getInventory();

  if (e.key === 'Tab') {
    e.stopPropagation();
    e.preventDefault();
    cycleRegion(e.shiftKey ? -1 : 1, slots.length, inventory.length);
    render(true, true);
    return;
  }

  if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.stopPropagation();
    e.preventDefault();
    const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
    moveCursor(dir, slots.length, inventory.length);
    render(true, true);
    return;
  }

  if (e.key === 'Enter' || e.key === ' ') {
    e.stopPropagation();
    e.preventDefault();
    if (!e.repeat) activateFocused(slots, inventory);
  }
}

function clampCursor(slotCount: number, invCount: number): void {
  cursorSlot = slotCount > 0 ? Math.min(cursorSlot, slotCount - 1) : 0;
  cursorInv = invCount > 0 ? Math.min(cursorInv, invCount - 1) : 0;
  if (cursorRegion === 'slots' && slotCount === 0) {
    cursorRegion = invCount > 0 ? 'inventory' : 'actions';
  }
  if (cursorRegion === 'inventory' && invCount === 0) {
    cursorRegion = slotCount > 0 ? 'slots' : 'actions';
  }
}

function cycleRegion(dir: 1 | -1, slotCount: number, invCount: number): void {
  let idx = REGION_ORDER.indexOf(cursorRegion);
  for (let attempts = 0; attempts < REGION_ORDER.length; attempts++) {
    idx = (idx + dir + REGION_ORDER.length) % REGION_ORDER.length;
    const region = REGION_ORDER[idx] ?? 'actions';
    if (region === 'slots' && slotCount === 0) continue;
    if (region === 'inventory' && invCount === 0) continue;
    cursorRegion = region;
    return;
  }
}

function moveCursor(dir: 1 | -1, slotCount: number, invCount: number): void {
  if (cursorRegion === 'slots' && slotCount > 0) {
    cursorSlot = (cursorSlot + dir + slotCount) % slotCount;
  } else if (cursorRegion === 'inventory' && invCount > 0) {
    cursorInv = Math.max(0, Math.min(invCount - 1, cursorInv + dir));
  }
}

function activateFocused(slots: (InventoryItem | null)[], inventory: InventoryItem[]): void {
  if (cursorRegion === 'slots') {
    const c = slots[cursorSlot];
    if (c) {
      changeSlot(null, cursorSlot);
    } else if (inventory.length) {
      cursorRegion = 'inventory';
      render(true, true);
    }
  } else if (cursorRegion === 'inventory') {
    const c = inventory[cursorInv];
    if (c) equipDefense(c, slots);
  } else if (cursorRegion === 'actions') {
    defensePanel.close();
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function getInventory(): InventoryItem[] {
  return inventoryStore
    .getItems()
    .filter((item) => item.location.kind === 'stash' && availableItem(item) && getEquipmentLifecycle(item).stage === 'defense')
    .sort((a, b) => offeringMeta(b).rank - offeringMeta(a).rank || a.id.localeCompare(b.id));
}

function render(selectionOnly = false, revealSelection = false): void {
  if (!panel) return;

  const slots = inventoryStore.getOfferingItems();
  const inventory = getInventory();
  clampCursor(slots.length, inventory.length);

  const hasSpace = slots.some((item) => !item);
  const contents = slots
    .map((item, index) => {
      const selected = cursorRegion === 'slots' && cursorSlot === index;
      const meta = item ? offeringMeta(item) : null;
      const identity =
        item && meta
          ? `<span class="offer-art">${chargeArc(item, meta.threshold)}${offeringIcon(meta.icon, 47)}</span>
        <span class="slot-name">${printText(meta.name)}</span>
        <span class="slot-info">${getEquipmentLifecycle(item).impactCharges} / ${meta.threshold}</span>`
          : `<span class="offer-art open-seal"><b>${index + 1}</b></span><span class="slot-info">未供奉</span>`;
      return `<button type="button" tabindex="-1" aria-pressed="${selected}" aria-label="供奉槽 ${index + 1} ${meta ? printText(meta.name) : '未供奉'}" class="slot-cell${item ? ' slot-filled defense-unslot-btn' : ''}${selected ? ' slot-selected' : ''}" data-index="${index}">${identity}</button>`;
    })
    .join('');
  const candidates = inventory
    .map((item, idx) => {
      const { name, badge, icon, threshold } = offeringMeta(item);
      const selected = cursorRegion === 'inventory' && cursorInv === idx;
      return `<button type="button" tabindex="-1" class="item-tile defense-equip-tile${hasSpace ? '' : ' tile-disabled'}${selected ? ' tile-selected' : ''}" aria-pressed="${selected}" aria-disabled="${!hasSpace}" data-id="${printText(item.id)}" data-inv-index="${idx}">
      ${offeringIcon(icon, 45)}<span class="offering-copy"><span class="offering-name">${printText(name)}</span>
      <span class="offering-quality">${printText(badge)}</span></span>
      <span class="slot-info">${getEquipmentLifecycle(item).impactCharges} / ${threshold}</span></button>`;
    })
    .join('');
  const html = `<div class="panel-heading"><div class="panel-title">供奉</div>
      <div class="panel-reserve"><span>薪柴</span><strong>${gameState.getKindlingReserve()}</strong></div></div>
    <div class="decision-layout">
      <div class="decision-main">
        <div class="readout-section">供奉位 ${slots.filter(Boolean).length} / ${slots.length}</div>
        <div class="slot-grid">${contents}</div>
        <div class="readout-section">库存 <small>${inventory.length}</small></div>
        <div class="scroll-area tile-grid">${candidates || inventoryEmptyHtml(slots)}</div>
      </div>
      <div class="decision-aside readout-detail inspect-dock" id="defense-inspect-dock">${computeInspectHtml(slots, inventory)}</div>
    </div>
    ${actionError ? `<p role="alert">${actionError}</p>` : ''}
    ${buildKeyHintBar(slots, inventory)}`;
  renderPanelContent(panel, html, selectionOnly);
  const showing =
    cursorRegion === 'inventory' ? inventory[cursorInv] : cursorRegion === 'slots' ? slots[cursorSlot] : null;
  const holder = panel.querySelector('.gear-offer');
  if (holder && showing && showing.kind !== 'contaminant') {
    const choices = improvement(inventoryStore, showing);
    if (choices?.length)
      holder.replaceChildren(
        directPicker(choices, (mechanism) => {
          const result = inventoryStore.directGear(showing.id, mechanism);
          actionError = result.ok
            ? ''
            : result.error === 'storage-failed'
              ? '未能保存，改造没有生效。'
              : '物品已经改变，请重新选择。';
          if (result.ok) contaminantSystem.syncInventoryDerivedState();
          render();
        }),
      );
    const title = holder.querySelector('strong');
    if (title) {
      title.textContent += ' · R';
      const hint = panel.querySelector('.key-hint-bar');
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = '<kbd>R</kbd> 改造';
      button.onclick = () => holder.querySelector('select')?.focus();
      hint?.insertBefore(button, hint.querySelector('#defense-close-btn'));
    }
  }
  if (revealSelection) scrollFocusedIntoView(panel);
  wireEvents(selectionOnly);
}

function inventoryEmptyHtml(slots: (InventoryItem | null)[]): string {
  return slots.some(Boolean)
    ? '<div class="readout-empty">待供奉物品都已放上供奉台。<p class="readout-note">取下物品后，供奉进度保留。</p></div>'
    : '<div class="readout-empty">还没有待供奉的物品。<p class="readout-note">可从裂隙带回装备和污染物。</p></div>';
}

function buildKeyHintBar(slots: (InventoryItem | null)[], inventory: InventoryItem[]): string {
  const isSlot = cursorRegion === 'slots';
  const action = isSlot
    ? slots[cursorSlot]
      ? '取下'
      : inventory.length
        ? '选择物件'
        : ''
    : cursorRegion === 'inventory' && slots.some((item) => !item)
      ? '供奉'
      : '';
  const canMove = isSlot ? slots.length > 1 : cursorRegion === 'inventory' && inventory.length > 1;
  return `<div class="key-hint-bar">
    ${action ? `<button type="button" class="paper-tab" id="defense-apply"><kbd>Enter</kbd> ${action}</button>` : ''}
    <span><kbd>Tab</kbd> 切换</span>
    ${canMove ? `<span><kbd>${isSlot ? '← →' : '↑ ↓'}</kbd> 选择</span>` : ''}
    <button type="button" id="defense-close-btn">${cursorRegion === 'actions' ? '<kbd>Enter</kbd> / ' : ''}<kbd>Esc</kbd> 离开</button>
  </div>`;
}

function wireEvents(selectionOnly = false): void {
  if (!panel) return;
  panel.querySelector('#defense-close-btn')?.addEventListener('click', () => defensePanel.close());
  panel
    .querySelector('#defense-apply')
    ?.addEventListener('click', () => activateFocused(inventoryStore.getOfferingItems(), getInventory()));
  if (selectionOnly) return;

  panel.querySelectorAll<HTMLElement>('.slot-cell[data-index]').forEach((el) => {
    const index = Number(el.dataset.index);
    el.addEventListener('click', () => {
      cursorRegion = 'slots';
      cursorSlot = index;
      activateFocused(inventoryStore.getOfferingItems(), getInventory());
    });
    el.addEventListener('pointermove', () => {
      if (cursorRegion === 'slots' && cursorSlot === index) return;
      cursorRegion = 'slots';
      cursorSlot = index;
      render(true);
    });
  });

  // Equip by clicking inventory tiles (auto-assign to first empty slot)
  panel.querySelectorAll('.defense-equip-tile').forEach((btn) => {
    const el = btn as HTMLElement;
    btn.addEventListener('click', () => {
      cursorRegion = 'inventory';
      cursorInv = Number(el.dataset.invIndex);
      if (el.classList.contains('tile-disabled')) {
        render(true);
        return;
      }
      const id = el.dataset.id!;
      const c = inventoryStore.getItem(id);
      if (c) equipDefense(c, inventoryStore.getOfferingItems());
    });
    el.addEventListener('pointermove', () => {
      const idx = parseInt(el.dataset.invIndex!, 10);
      if (Number.isNaN(idx)) return;
      if (cursorRegion === 'inventory' && cursorInv === idx) return;
      cursorRegion = 'inventory';
      cursorInv = idx;
      render(true);
    });
  });
}

function equipDefense(c: InventoryItem, currentSlots: (InventoryItem | null)[]): void {
  const firstEmpty = currentSlots.findIndex((s) => s === null);
  if (firstEmpty >= 0) {
    changeSlot(c.id, firstEmpty);
  }
}

function computeInspectHtml(slots: (InventoryItem | null)[], inventory: InventoryItem[]): string {
  const target =
    cursorRegion === 'slots'
      ? { kind: 'slot' as const, index: cursorSlot }
      : cursorRegion === 'inventory'
        ? { kind: 'inventory' as const, index: cursorInv }
        : null;
  if (!target) return stationPrint('OFFERING') + INSPECT_EMPTY_HTML;

  if (target.kind === 'slot') {
    const c = slots[target.index];
    if (!c)
      return `${stationPrint('OFFERING')}<div class="readout-section">供奉槽 ${target.index + 1}</div>
    <p class="readout-copy">归来时，台上的物品会承受冲击，增加供奉进度。</p>
    <p class="readout-note">${inventory.length ? '选中库存里的物品，按 Enter 放入第一个空位。' : '供奉完成后，可在行装中查看物品的用途。'}</p>`;
    return inspectOffering(c, true, true);
  }

  const c = inventory[target.index];
  if (!c) return stationPrint('OFFERING') + INSPECT_EMPTY_HTML;
  const canEquip = slots.some((s) => s === null);
  return inspectOffering(c, false, canEquip);
}

function inspectOffering(item: InventoryItem, slotted: boolean, canEquip: boolean): string {
  const meta = offeringMeta(item),
    life = getEquipmentLifecycle(item);
  const art = `<div class="offer-art">${chargeArc(item, meta.threshold)}${offeringIcon(meta.icon, 96)}</div>`;
  if (item.kind === 'contaminant')
    return (
      art +
      buildDefenseInspectHtml(item.contaminant, {
        chargeThreshold: meta.threshold,
        slotState: slotted ? 'slotted' : 'unslotted',
        canEquip,
      })
    );
  const piece = projectPiece(inventoryStore, item, false);
  const summary = piece.stats
    ?.filter((x) => ['伤害', '三击伤害', '攻击方式', '攻击距离', '耐久上限'].includes(x.label))
    .map((x) => x.label + ' ' + x.value)
    .join(' · ');
  const words = piece.explanations
    ?.filter((w) => w.label !== piece.flaw && w.label !== '同款装备记录')
    .map((w) => `<p class="readout-copy">${printText(w.label)}　${printText(w.text)}</p>`)
    .join('');
  return (
    art +
    `<div class="readout-section">${printText(meta.name)}</div>
    <p class="readout-copy">${printText(meta.badge)} · 供奉 ${life.impactCharges} / ${meta.threshold}</p>
    <p class="readout-copy">${printText(piece.description ?? '')}</p>
    <p class="readout-note">${printText(piece.flaw ?? '')}</p>
    ${summary ? '<p class="readout-copy">' + printText(summary) + '</p>' : ''}${words ?? ''}
    <div class="gear-offer"></div>
    <p class="readout-note">供奉这件装备不能减轻装置受到的伤害。${slotted ? '取下后仍会保留进度。' : canEquip ? '按 Enter 放入空位。' : '供奉台已满，先取下一件。'}</p>`
  );
}
