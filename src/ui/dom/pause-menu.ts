import { riftPrint } from '@/art/rift-print';
import { displayMenu, resolutionDescription } from './display-menu';
import { inventoryStore } from '@/systems/inventory-store';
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

import Phaser from 'phaser';
import { t } from '@/i18n';
import { audioManager } from '@/managers/audio-manager';
import { beginNewExpedition, hasReadableSave, loadExpedition } from '@/managers/session';
import { saveManager } from '@/managers/save-manager';
import { getDomUiRoot, injectPanelStyles } from './panel-styles';

type MenuMode = 'settings' | 'root' | 'confirmOverwrite' | 'confirmAbandon' | 'preparing';
export type RiftPreparationStage = 'layout' | 'surface' | 'entering';
export interface PauseMenuOptions {
  onAbandon?: () => void;
  /** Focus protection must work even immediately after a manual close. */
  focusLoss?: boolean;
  preparation?: {
    title?: string;
    message: string;
    stage?: RiftPreparationStage;
    grade?: string;
    cancel: () => void;
    /** Render-only projection. Simulation, scene timers and input stay paused. */
    onVisualFrame?: (time: number, delta: number) => void;
  };
}
let recoveryOptions: PauseMenuOptions | undefined;
let loadAbort: AbortController | null = null;

interface MenuItem {
  label: string;
  action: () => void;
}

let host: Phaser.Scene | null = null;
let backdrop: HTMLDivElement | null = null;
let panel: HTMLDivElement | null = null;
let mode: MenuMode = 'root';
let items: MenuItem[] = [];
let selectedIndex = 0;
let ignoreEscUntil = 0;
let closedAt = 0;
let preparationFrames: {
  scene: Phaser.Scene;
  frame: (renderer: unknown, time: number, delta: number) => void;
  release: () => void;
} | null = null;
const preparationLog: { stage: RiftPreparationStage; message: string }[] = [];

function releasePreparationFrames(): void {
  preparationFrames?.release();
  preparationFrames = null;
}

function startPreparationFrames(scene: Phaser.Scene): void {
  if (!recoveryOptions?.preparation?.onVisualFrame) return;
  const frame = (_renderer: unknown, time: number, delta: number): void => {
    if (host !== scene || !panel || mode !== 'preparing' || document.hidden || !scene.scene.isPaused())
      return;
    recoveryOptions?.preparation?.onVisualFrame?.(time, Math.max(0, Math.min(100, delta)));
  };
  const stopped = (): void => pauseMenu.discard();
  const release = (): void => {
    scene.game.events.off(Phaser.Core.Events.PRE_RENDER, frame);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, stopped);
    scene.events.off(Phaser.Scenes.Events.DESTROY, stopped);
  };
  preparationFrames = { scene, frame, release };
  scene.game.events.on(Phaser.Core.Events.PRE_RENDER, frame);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stopped);
  scene.events.once(Phaser.Scenes.Events.DESTROY, stopped);
}

function pauseHost(): void {
  if (!host) return;
  if (host.scene.isActive() && !host.scene.isPaused()) host.scene.pause();
  audioManager.pauseAll();
}

function resumeHost(): void {
  if (!host) return;
  host.input.keyboard?.resetKeys();
  if (host.scene.isPaused()) host.scene.resume();
  audioManager.resumeAll();
}

function destroyDom(): void {
  releasePreparationFrames();
  preparationLog.length = 0;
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
    if (note) note.textContent = '结算尚未保存。请合上菜单，重试保存。';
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
        ? '结算尚未保存。请合上菜单，重试保存。'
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
  const departure = mode === 'preparing' && !!recoveryOptions?.preparation;
  const tide = mode === 'confirmOverwrite' ? saveManager.peekTideNumber() : null;
  const label: Record<MenuMode, string> = {
    root: inField ? '本趟行动' : t('menu.pauseTitle'),
    settings: '画面设置',
    confirmOverwrite: '替换记录',
    confirmAbandon: '放弃本趟',
    preparing: departure ? (recoveryOptions?.preparation?.title ?? '临行') : '载入记录',
  };
  const note: Record<MenuMode, string> = {
    root: recoveryOptions?.onAbandon ? '行动已暂停。离开游戏后，仍可继续本趟。' : '行动已暂停。',
    settings: resolutionDescription(),
    confirmOverwrite:
      tide === null
        ? '已有记录暂时无法读取。清除后将永久替换这份记录。'
        : t('menu.overwriteWarning', { tideNumber: tide }) + '。这一步无法撤销。',
    confirmAbandon: '带入的装备和本趟拾获将全部遗失。净化点库存保留，归来时仍将承受一次冲击。',
    preparing: '正在辨认归途。原记录仍保留。',
  };
  panel.dataset.mode = mode;
  panel.classList.toggle('scene-menu-preparing', departure);
  panel.setAttribute('aria-label', label[mode]);
  panel.innerHTML = `<div class="pause-sheet">
    <h2 class="panel-title"></h2>
    ${mode === 'preparing' ? riftPrint(recoveryOptions?.preparation?.grade ?? 'low') : ''}
    <div class="${departure ? 'rift-preparation-log' : 'readout-note'}" role="status" aria-live="polite" aria-atomic="true"></div>
    <div class="pause-menu-list"></div>
    ${mode === 'preparing' ? '' : `<div class="key-hint-bar"><span><kbd>↑ ↓</kbd> 选择</span><span><kbd>Enter</kbd> 确认</span><span><kbd>Esc</kbd> ${mode === 'root' ? '合上' : '返回'}</span></div>`}
  </div>`;
  panel.querySelector('.panel-title')!.textContent = label[mode];
  if (departure) paintPreparationLog();
  else panel.querySelector('.readout-note')!.textContent = note[mode];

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
  if (mode === 'preparing') {
    // No scene action may queue behind an async preparation menu.
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  if (!['ArrowDown', 'ArrowUp', 'w', 's', 'W', 'S', 'Enter', ' ', 'Escape', 'Tab'].includes(e.key)) return;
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

function paintPreparationLog(): void {
  const log = panel?.querySelector('.rift-preparation-log');
  if (!log) return;
  panel!.dataset.stage = preparationLog[preparationLog.length - 1]?.stage ?? 'layout';
  log.replaceChildren();
  for (let i = 0; i < preparationLog.length; i++) {
    const entry = preparationLog[i]!;
    const current = i === preparationLog.length - 1;
    const line = document.createElement('div');
    line.className = `rift-preparation-line${current ? ' is-current' : ''}`;
    line.dataset.stage = entry.stage;
    const copy = document.createElement('span');
    copy.textContent = entry.message;
    line.append(copy);
    if (current) {
      const activity = document.createElement('span');
      activity.className = 'rift-preparation-activity';
      activity.setAttribute('aria-hidden', 'true');
      activity.textContent = '···';
      line.append(activity);
    }
    log.append(line);
  }
}

export const pauseMenu = {
  isOpen(): boolean {
    return panel !== null;
  },

  open(scene: Phaser.Scene, options?: PauseMenuOptions): void {
    if (panel) return;
    if (!options?.preparation && !options?.focusLoss && performance.now() < closedAt + 200) return;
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
    if (options?.preparation) {
      mode = 'preparing';
      selectedIndex = 0;
      items = [{ label: '取消准备', action: () => pauseMenu.close() }];
      preparationLog.push({
        stage: options.preparation.stage ?? 'layout',
        message: options.preparation.message,
      });
    } else buildRootItems();
    paint();
    startPreparationFrames(scene);
    document.addEventListener('keydown', onKey, true);
  },

  /** Only the owning operation reports real phase boundaries. No timer advances
   * this log or implies that an unfinished world is ready. */
  setPreparationStage(stage: RiftPreparationStage, message: string): void {
    const preparation = recoveryOptions?.preparation;
    if (!panel || mode !== 'preparing' || !preparation) return;
    if (preparationLog.some((entry) => entry.stage === stage)) return;
    preparation.stage = stage;
    preparation.message = message;
    preparationLog.push({ stage, message });
    paintPreparationLog();
  },

  close(): void {
    if (!panel) return;
    loadAbort?.abort();
    loadAbort = null;
    const cancel = recoveryOptions?.preparation?.cancel;
    if (recoveryOptions) delete recoveryOptions.preparation;
    cancel?.();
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
    recoveryOptions?.preparation?.cancel();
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

  /** Preparation owns no inventory commit. Cancellation returns to Haven,
   * whose focus loss does not require a separate resume confirmation. */
  finishPreparation(): void {
    if (!recoveryOptions?.preparation) return;
    delete recoveryOptions.preparation;
    this.close();
  },
};
