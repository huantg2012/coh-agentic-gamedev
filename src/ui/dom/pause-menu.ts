import { riftPrint } from '@/art/rift-print';
import { displayMenu, resolutionDescription } from './display-menu';
import { inventoryStore } from '@/systems/inventory-store';
import { gameState } from '@/managers/game-state';
import { abandonWarning } from '@/ui/return-copy';
/**
 * In-game Esc record menu.
 *
 * Opens over the current scene without leaving it. At base: new record,
 * load the saved record, or close and resume. During a recoverable outing:
 * resume this run, or explicitly confirm abandonment and its item loss.
 *
 * A frameless menu over the current scene. Esc on the root list closes;
 * Esc on the overwrite guard returns to
 * the list without applying anything.
 */

import type Phaser from 'phaser';
import { t } from '@/i18n';
import { audioManager } from '@/managers/audio-manager';
import { beginNewExpedition, hasReadableSave, loadExpedition } from '@/managers/session';
import { saveManager } from '@/managers/save-manager';
import { getDomUiRoot, injectPanelStyles } from './panel-styles';

type MenuMode = 'settings' | 'root' | 'confirmOverwrite' | 'confirmAbandon' | 'preparing';
export interface PauseMenuOptions {
  onAbandon?: () => void;
  /** Focus protection must work even immediately after a manual close. */
  focusLoss?: boolean;
}
let recoveryOptions: PauseMenuOptions | undefined;
let loadAbort: AbortController | null = null;

interface MenuItem {
  label: string;
  action: () => void;
}

let host: Phaser.Scene | null = null;
let openConsole: (() => void) | undefined;
let backdrop: HTMLDivElement | null = null;
let panel: HTMLDivElement | null = null;
let mode: MenuMode = 'root';
let items: MenuItem[] = [];
let selectedIndex = 0;
let ignoreEscUntil = 0;
let closedAt = 0;
function pauseHost(): void {
  if (!host) return;
  // A menu can be opened and dismissed between two scene updates.
  // Pause immediately so the close handler cannot miss a queued pause.
  if (host.sys.isActive()) host.sys.pause();
  audioManager.pauseAll();
}

function resumeHost(): void {
  if (!host) return;
  host.input.keyboard?.resetKeys();
  if (host.sys.isPaused()) host.sys.resume();
  audioManager.resumeAll();
}

function destroyDom(): void {
  backdrop?.remove();
  panel?.remove();
  backdrop = null;
  panel = null;
}

function leaveForSession(apply: (scene: Phaser.Scene) => void): void {
  const scene = host;
  audioManager.resumeAll();
  destroyDom();
  document.removeEventListener('keydown', onKey, true);
  host = null;
  if (scene) apply(scene);
}

function onNewSave(): void {
  if (saveManager.hasPendingSave()) {
    const note = panel?.querySelector('.readout-note');
    if (note) note.textContent = '本趟结果还没保存。请关闭菜单后重试。';
    return;
  }
  const presence = saveManager.getRecordPresence();
  if (presence === 'unavailable') {
    showNewRecordFailure();
    return;
  }
  if (presence === 'present') {
    mode = 'confirmOverwrite';
    buildOverwriteItems();
    paint();
    return;
  }
  startNewRecord();
}

function showNewRecordFailure(): void {
  const note = panel?.querySelector('.readout-note');
  if (note) note.textContent = '无法创建新记录。当前进度已保留，请检查浏览器存储后重试。';
}

function startNewRecord(confirmedReplacement = false): void {
  if (!host) return;
  // Keep the paused scene and its controls until the new-record guard has admitted a complete reset candidate.
  const started = beginNewExpedition(
    host,
    () => {
      leaveForSession((scene) => scene.scene.start('PurificationScene', { fromMenu: true }));
    },
    confirmedReplacement,
  );
  if (!started) showNewRecordFailure();
}

function onLoadSave(): void {
  if (!host || loadAbort) return;
  if (inventoryStore.getRun()?.status === 'active' || saveManager.hasPendingSave()) {
    const note = panel?.querySelector('.readout-note');
    if (note)
      note.textContent = saveManager.hasPendingSave()
        ? '本趟结果还没保存。请关闭菜单后重试。'
        : '当前仍在裂隙中。请完成撤离后再载入记录。';
    return;
  }
  const scene = host,
    controller = new AbortController();
  loadAbort = controller;
  mode = 'preparing';
  selectedIndex = 0;
  items = [{ label: '取消载入', action: () => controller.abort() }];
  paint();
  let message: string | undefined;
  void loadExpedition(scene, undefined, undefined, {
    signal: controller.signal,
    onError: (error) => {
      message = error;
    },
  }).then((result) => {
    if (loadAbort !== controller || host !== scene) return;
    loadAbort = null;
    if (result === 'entered') {
      audioManager.resumeAll();
      pauseMenu.discard();
      return;
    }
    mode = 'root';
    buildRootItems();
    paint();
    const currentNote = panel?.querySelector('.readout-note');
    if (message && currentNote) currentNote.textContent = message;
  });
}

function returnToPause(): void {
  mode = 'root';
  buildRootItems();
  paint();
}

function showSettings(): void {
  mode = 'settings';
  const menu = displayMenu(showSettings, returnToPause);
  items = menu.choices;
  selectedIndex = menu.selected;
  paint();
}

function buildRootItems(): void {
  const settings = { label: '画面设置', action: showSettings };
  if (recoveryOptions?.onAbandon) {
    items = [
      { label: '合上，继续本趟', action: () => pauseMenu.close() },
      settings,
      {
        label: '放弃本趟',
        action: () => {
          mode = 'confirmAbandon';
          items = [
            {
              label: '保留本趟，返回',
              action: () => {
                mode = 'root';
                buildRootItems();
                paint();
              },
            },
            {
              label: '确认放弃，遗失随身物',
              action: () => {
                const action = recoveryOptions?.onAbandon;
                pauseMenu.close();
                action?.();
              },
            },
          ];
          selectedIndex = 0;
          paint();
        },
      },
    ];
    selectedIndex = 0;
    return;
  }
  items = [{ label: t('menu.newSave'), action: onNewSave }];
  if (hasReadableSave()) {
    items.push({ label: '载入已保存的记录', action: onLoadSave });
  }
  items.push(settings);
  items.push({ label: t('menu.resume'), action: () => pauseMenu.close() });
  selectedIndex = items.length - 1;
}

function buildOverwriteItems(): void {
  items = [
    { label: t('menu.overwriteClear'), action: () => startNewRecord(true) },
    { label: '保留记录，返回', action: returnToPause },
    ...(hasReadableSave() ? [{ label: '载入已保存的记录', action: onLoadSave }] : []),
  ];
  selectedIndex = 1;
}

function selectMenuItem(index: number, focus = false): void {
  if (!panel || !items[index]) return;
  if (selectedIndex !== index) audioManager.playSFX('sfx-ui-hover');
  selectedIndex = index;
  panel.querySelectorAll<HTMLButtonElement>('.pause-menu-row').forEach((row, i) => {
    const active = index === i;
    row.classList.toggle('is-selected', active);
    row.setAttribute('aria-current', String(active));
    row.tabIndex = active ? 0 : -1;
    if (active && focus) row.focus({ preventScroll: true });
  });
}

function paint(): void {
  if (!panel) return;
  const inField = host?.scene.key === 'RiftScene';
  const tide = mode === 'confirmOverwrite' ? saveManager.peekTideNumber() : null;
  const label: Record<MenuMode, string> = {
    root: inField ? '本趟行动' : t('menu.pauseTitle'),
    settings: '画面设置',
    confirmOverwrite: '替换记录',
    confirmAbandon: '放弃本趟',
    preparing: '载入记录',
  };
  const note: Record<MenuMode, string> = {
    root: recoveryOptions?.onAbandon ? '行动已暂停。离开游戏后，仍可继续本趟。' : '行动已暂停。',
    settings: resolutionDescription(),
    confirmOverwrite:
      tide === null
        ? '暂时无法读取旧记录。开始新游戏会永久删除旧记录。'
        : t('menu.overwriteWarning', { tideNumber: tide }),
    confirmAbandon: abandonWarning(gameState.getCycle()),
    preparing: '正在载入进度。取消不会删除原记录。',
  };
  panel.dataset.mode = mode;
  panel.setAttribute('aria-label', label[mode]);
  panel.innerHTML = `<div class="pause-sheet">
    <h2 class="panel-title"></h2>
    ${mode === 'preparing' ? riftPrint('low') : ''}
    <div class="readout-note" role="status" aria-live="polite" aria-atomic="true"></div>
    <div class="pause-menu-list"></div>
    ${mode === 'preparing' ? '' : `<div class="key-hint-bar"><span><kbd>↑ ↓</kbd> 选择</span><span><kbd>Enter</kbd> 确认</span><span><kbd>Esc</kbd> ${mode === 'root' ? '合上' : '返回'}</span></div>`}
  </div>`;
  panel.querySelector('.panel-title')!.textContent = label[mode];
  panel.querySelector('.readout-note')!.textContent = note[mode];
  if (mode === 'root' && openConsole) {
    const button = document.createElement('button');
    button.className = 'pause-console-entry';
    button.textContent = '调试控制台  F2';
    button.onclick = openConsole;
    panel.querySelector('.key-hint-bar')!.append(button);
  }

  const list = panel.querySelector('.pause-menu-list')!;
  items.forEach((item, index) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'pause-menu-row';
    row.dataset.index = String(index);
    row.textContent = item.label;
    if (mode === 'preparing') {
      const key = document.createElement('kbd');
      key.textContent = 'Esc';
      row.prepend(key);
    }
    if ((mode === 'confirmAbandon' && index === 1) || (mode === 'confirmOverwrite' && index === 0))
      row.classList.add('is-destructive');
    row.addEventListener('pointermove', () => {
      if (index !== selectedIndex) selectMenuItem(index);
    });
    row.addEventListener('click', () => {
      if (!row.isConnected) return;
      audioManager.playSFX('sfx-ui-click');
      item.action();
    });
    list.append(row);
  });
  selectMenuItem(selectedIndex, true);
}

function onKey(e: KeyboardEvent): void {
  if (!panel) return;
  if (e.target instanceof Element && e.target.matches('.pause-console-entry') && ['Enter',' '].includes(e.key)) return;
  if (mode === 'preparing') {
    // No scene action may queue behind an async preparation menu.
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  if (!['ArrowDown', 'ArrowUp', 'w', 's', 'W', 'S', 'Enter', ' ', 'Escape', 'Tab'].includes(e.key)) {
    // Don't leave a gameplay key in Phaser's queue for a same-frame resume.
    e.stopPropagation();
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  if (e.key === 'Escape') {
    if (performance.now() < ignoreEscUntil) return;
    if (loadAbort) {
      loadAbort.abort();
      return;
    }
    if (mode === 'confirmOverwrite' || mode === 'confirmAbandon' || mode === 'settings') {
      mode = 'root';
      buildRootItems();
      paint();
    } else {
      pauseMenu.close();
    }
    return;
  }
  const step =
    e.key === 'Tab'
      ? e.shiftKey
        ? -1
        : 1
      : ['ArrowUp', 'w', 'W'].includes(e.key)
        ? -1
        : ['ArrowDown', 's', 'S'].includes(e.key)
          ? 1
          : 0;
  if (step && items.length) {
    selectMenuItem((selectedIndex + items.length + step) % items.length, true);
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    audioManager.playSFX('sfx-ui-click');
    items[selectedIndex]?.action();
  }
}

export const pauseMenu = {
  setConsoleOpener(handler?: () => void) { openConsole = handler; },
  isOpen(): boolean {
    return panel !== null;
  },

  open(scene: Phaser.Scene, options?: PauseMenuOptions): void {
    if (panel) return;
    if (!options?.focusLoss && performance.now() < closedAt + 200) return;
    injectPanelStyles();
    host = scene;
    recoveryOptions = options;
    mode = 'root';
    ignoreEscUntil = performance.now() + 200;
    pauseHost();
    audioManager.playSFX('sfx-ui-open');

    const root = getDomUiRoot();
    backdrop = document.createElement('div');
    backdrop.className = 'game-panel-backdrop pause-menu-backdrop';
    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === backdrop && mode !== 'preparing') pauseMenu.close();
    });

    panel = document.createElement('div');
    panel.className = 'game-panel pause-menu-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    root.appendChild(backdrop);
    root.appendChild(panel);
    buildRootItems();
    paint();
    document.addEventListener('keydown', onKey, true);
  },

  close(): void {
    if (!panel) return;
    loadAbort?.abort();
    loadAbort = null;
    audioManager.playSFX('sfx-ui-close');
    destroyDom();
    document.removeEventListener('keydown', onKey, true);
    resumeHost();
    host = null;
    recoveryOptions = undefined;
    closedAt = performance.now();
    ignoreEscUntil = closedAt + 200;
  },

  /** Tear down without resuming the host scene (scene is stopping). */
  discard(): void {
    loadAbort?.abort();
    loadAbort = null;
    recoveryOptions = undefined;
    if (!panel) {
      host = null;
      return;
    }
    destroyDom();
    document.removeEventListener('keydown', onKey, true);
    host = null;
    closedAt = performance.now();
  },
};
