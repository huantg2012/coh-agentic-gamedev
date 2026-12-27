/** The harbour is presentation only. Session owns all writes and scene handoffs. */
import { harbourMark } from '@/art/harbour-mark';
import { HarbourMotion } from '@/art/harbour-motion';
import Phaser from 'phaser';
import { MenuEntryTransition } from './menu-entry-transition';
import { abandonInterruptedExpedition, beginNewExpedition, hasReadableSave, loadExpedition,
  type ExpeditionEntryMode } from '@/managers/session';
import { saveManager } from '@/managers/save-manager';
import { audioManager } from '@/managers/audio-manager';
import { displayMenu } from '@/ui/dom/display-menu';
import { abandonWarning } from '@/ui/return-copy';
import { getDomUiRoot } from '@/ui/dom/panel-styles';
import { t } from '@/i18n';
import '@/ui/dom/main-menu.css';

export const TITLE_ART_URL = '/assets/art/keeper-at-dusk.webp';
type MenuMode = 'settings' | 'root' | 'overwrite' | 'abandon' | 'loading';
interface MenuAction { label: string; run: () => void; }
/** Review hooks never change the production storage or session implementation. */
interface TitleMotion {
  readonly canvas: HTMLCanvasElement;
  update(delta: number): void;
  destroy(): void;
}
interface TitlePresentation {
  createMotion?: (art: HTMLImageElement) => TitleMotion;
  artUrl?: string;
  animate?: boolean;
  canInteract?: () => boolean;
  onTitle?: () => void;
  onStatus?: (message?: string) => void;
  onEnter?: () => void;
  createTransition?: (mode: ExpeditionEntryMode) => MenuEntryTransition;
}

export class MainMenuScene extends Phaser.Scene {
  private titleRoot: HTMLDivElement | null = null;
  private transition: MenuEntryTransition | null = null;
  private handedOff = false;
  private generation = 0;
  private ready = false;
  private blurred = false;
  private mode: MenuMode = 'root';
  private actions: MenuAction[] = [];
  private selected = 0;
  private abort: AbortController | null = null;
  private loadAbort: AbortController | null = null;
  private motion: TitleMotion | null = null;

  constructor(private readonly presentation: TitlePresentation = {}) { super({ key: 'MainMenuScene' }); }

  create(data?: { recoveryError?: string }): void {
    this.transition = null; this.handedOff = false; this.ready = false;
    this.mode = 'root'; this.input.enabled = true;
    this.abort = new AbortController();
    const signal = this.abort.signal;
    this.blurred = false;
    window.addEventListener('blur', () => { this.blurred = true; }, { signal });
    window.addEventListener('focus', () => { this.blurred = false; }, { signal });
    const generation = ++this.generation;
    this.presentation.onTitle?.(); this.presentation.onStatus?.('画面载入中');
    const root = document.createElement('div');
    root.className = 'joint-title'; root.dataset.titleVariant = this.presentation.artUrl ? 'historical' : 'harbour';
    root.innerHTML = `<img class="joint-art" alt="" draggable="false">
      <section class="joint-copy" aria-label="游戏主菜单">
        <h1 lang="en" aria-label="Last Lamplighter">${harbourMark()}</h1>
        <div class="joint-menu">
          <div class="joint-marker" aria-hidden="true"></div>
          <div class="joint-actions" role="group" aria-label="游戏菜单"></div>
        </div>
        <div class="joint-summary" aria-label="存档摘要" hidden></div>
        <p class="joint-warning" role="status" hidden></p>
        <p class="joint-note"></p>
      </section>
      <div class="joint-foot">
        <button class="joint-back-hint" type="button" hidden><kbd>Esc</kbd>　返回</button>
      </div>
      <div class="joint-load-note" role="status"></div>`;
    this.titleRoot = root;
    root.querySelector('.joint-back-hint')!.addEventListener('click', () => {
      if (this.interactive()) this.back();
    }, { signal });
    getDomUiRoot().appendChild(root);
    this.renderMenu();
    if (data?.recoveryError) {
      if (saveManager.canAbandonInterruptedRun()) this.renderMenu('abandon');
      else this.warn(data.recoveryError);
    }
    root.addEventListener('pointerdown', () => audioManager.unlock(), { signal });
    document.addEventListener('keydown', event => this.keyDown(event), { signal });
    const art = root.querySelector<HTMLImageElement>('.joint-art')!;
    const note = root.querySelector<HTMLDivElement>('.joint-load-note')!;
    const loadArt = async (): Promise<void> => {
      this.ready = false; this.refreshActions(); note.textContent = '画面载入中';
      art.src = this.presentation.artUrl ?? TITLE_ART_URL;
      try {
        await art.decode();
        if (signal.aborted || generation !== this.generation) return;
        if (art.naturalWidth < 960 || Math.abs(art.naturalWidth / art.naturalHeight - 1.5) > .002) {
          throw new Error('Expected a 3:2 title image at least 960 pixels wide.');
        }
        art.classList.add('is-ready'); note.textContent = '';
        this.motion?.destroy();
        // A historical comparison can supply the animation for its own artwork.
        this.motion = this.presentation.animate === false ? null
          : this.presentation.createMotion?.(art) ?? (this.presentation.artUrl ? null : new HarbourMotion());
        if (this.motion) art.after(this.motion.canvas);
        this.ready = true; this.refreshActions(); this.presentation.onStatus?.();
      } catch {
        if (signal.aborted || generation !== this.generation) return;
        note.textContent = '画面未能载入。';
        const retry = document.createElement('button');
        retry.type = 'button'; retry.className = 'joint-retry'; retry.textContent = '重新载入';
        retry.addEventListener('click', () => { art.removeAttribute('src'); void loadArt(); }, { once: true, signal });
        note.append(document.createElement('br'), retry); this.presentation.onStatus?.('等待画面');
        retry.focus({preventScroll:true});
      }
    };
    void loadArt();
    audioManager.unlock(); audioManager.playBGM('bgm-menu-void-pad');
    this.events.once(Phaser.Scenes.Events.DESTROY, this.releaseTitle);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.releaseTitle);
  }

  update(_time: number, delta: number): void { this.motion?.update(delta); }

  /** Phaser may destroy a scene without shutdown, after invalidating its scene
   * plugin. Release ownership before promise continuations; never resume here. */
  private readonly releaseTitle = (): void => {
    this.events.off(Phaser.Scenes.Events.DESTROY, this.releaseTitle);
    this.events.off(Phaser.Scenes.Events.SHUTDOWN, this.releaseTitle);
    this.generation++; this.abort?.abort(); this.abort = null;
    this.loadAbort?.abort(); this.loadAbort = null;
    this.motion?.destroy(); this.motion = null;
    this.titleRoot?.remove(); this.titleRoot = null;
    if (!this.handedOff) { this.transition?.destroy(); audioManager.haltNonBgm(); }
    this.transition = null; this.ready = false;
  };

  private renderMenu(mode: MenuMode = 'root'): void {
    if (!this.titleRoot) return;
    this.mode = mode; this.selected = 0; this.titleRoot.dataset.menuMode = mode;
    const warning = this.titleRoot.querySelector<HTMLParagraphElement>('.joint-warning')!;
    warning.hidden = mode === 'root';
    this.titleRoot.querySelector<HTMLParagraphElement>('.joint-back-hint')!.hidden = mode === 'root';
    if (mode === 'settings') {
      const menu = displayMenu(() => this.renderMenu('settings'), () => this.renderMenu());
      warning.textContent = menu.description;
      this.actions = menu.choices.map(({ label, action }) => ({ label, run: action }));
      this.selected = menu.selected;
    } else if (mode === 'loading') {
      warning.textContent = '正在载入进度。取消不会删除原记录。';
      this.actions = [{ label: '取消载入', run: () => this.loadAbort?.abort() }];
    } else if (mode === 'overwrite') {
      const tideNumber = saveManager.peekTideNumber();
      warning.textContent = tideNumber === null
        ? '暂时无法读取旧记录。开始新游戏会永久删除旧记录。'
        : t('menu.overwriteWarning', { tideNumber });
      this.actions = [hasReadableSave()
        ? { label: '继续已保存的记录', run: () => this.continueRecord() }
        : { label: '保留记录，返回', run: () => this.renderMenu() },
        { label: t('menu.overwriteClear'), run: () => this.startNew(true) }];
    } else if (mode === 'abandon') {
      warning.textContent = '本趟暂时无法继续。放弃后，' + abandonWarning(saveManager.peekCycle());
      this.actions = [{ label: '保留记录，返回', run: () => this.renderMenu() },
        { label: '确认放弃本趟，返回净化点', run: () => abandonInterruptedExpedition(this, this.enter) }];
    } else {
      this.actions = [];
      if (hasReadableSave()) this.actions.push({ label: '继续游戏', run: () => this.continueRecord() });
      this.actions.push({ label: '新游戏', run: () => {
        if (saveManager.getRecordPresence() === 'present') this.renderMenu('overwrite');
        else this.startNew();
      } });
      this.actions.push({ label: '画面设置', run: () => this.renderMenu('settings') });
    }
    this.titleRoot.dataset.count = String(this.actions.length);
    this.renderSummary(mode === 'root');
    const container = this.titleRoot.querySelector<HTMLDivElement>('.joint-actions')!;
    container.replaceChildren();
    this.actions.forEach((action, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'joint-action'; button.textContent = action.label;
      // A replaced confirmation under a stationary pointer keeps its safe default.
      button.addEventListener('pointermove', () => {
        if (this.interactive() && this.selected !== index) {
          this.selected = index;
          this.refreshActions();
          audioManager.playSFX('sfx-ui-hover');
        }
      });
      button.addEventListener('focus', () => { if (this.interactive()) { this.selected = index; this.refreshActions(); } });
      button.addEventListener('click', () => { this.selected = index; this.activate(); });
      container.appendChild(button);
    });
    this.refreshActions();
  }


  private interactive(): boolean {
    return this.ready && !this.blurred && !this.transition && this.input.enabled && this.scene.isActive()
      && !this.scene.isPaused() && this.presentation.canInteract?.() !== false;
  }

  private renderSummary(visible: boolean): void {
    const container = this.titleRoot!.querySelector<HTMLDivElement>('.joint-summary')!;
    container.replaceChildren();
    const summary = visible && hasReadableSave() ? saveManager.peekRecordSummary() : null;
    container.hidden = !summary;
    if (!summary) return;
    const phaseKey = summary.phase === 'rise' ? 'menu.phaseRise'
      : summary.phase === 'crest' ? 'menu.phaseCrest' : 'menu.phaseEbb';
    const rows = [
      [t('menu.tideNth', { n: summary.tideNumber }), '·', t(phaseKey)],
      [t('menu.summaryCycle'), String(summary.cycle), '次'],
      [t('menu.summaryStability'), `${Math.round(summary.progress)}%`,
        ...(summary.reached ? [t('menu.stabilityComplete')] : [])],
    ];
    for (const fields of rows) {
      const row = document.createElement('div'); row.className = 'joint-summary-row';
      for (const text of fields) { const span = document.createElement('span'); span.textContent = text; row.appendChild(span); }
      container.appendChild(row);
    }
  }

  private refreshActions(): void {
    const marker = this.titleRoot?.querySelector<HTMLElement>('.joint-marker');
    if (marker) marker.style.translate = `0 calc(var(--step) * ${this.selected})`;
    const summary = this.titleRoot?.querySelector<HTMLElement>('.joint-summary');
    if (summary) summary.hidden = !summary.children.length || this.selected !== 0;
    this.titleRoot?.querySelectorAll<HTMLButtonElement>('.joint-action').forEach((button, index) => {
      button.disabled = !this.ready || !!this.transition;
      button.setAttribute('aria-current', index === this.selected ? 'true' : 'false');
      button.classList.toggle('is-selected', index === this.selected);
    });
    if (this.mode === 'root') {
      const note = this.titleRoot?.querySelector<HTMLElement>('.joint-note');
      if (note) note.textContent = this.selected === this.actions.length - 1
        ? '调整场景分辨率。'
        : this.selected === 1 ? '确认开始新游戏后，将替换当前记录。' : '';
    }
  }

  private back(): void {
    if (this.mode === 'loading') this.loadAbort?.abort();
    else this.renderMenu();
  }

  private warn(message: string): void {
    const warning = this.titleRoot?.querySelector<HTMLParagraphElement>('.joint-warning');
    if (warning) { warning.hidden = false; warning.textContent = message; }
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('.joint-controls, .joint-retry')) return;
    if (event.target instanceof HTMLElement && event.target.closest('.joint-back-hint')
      && (event.key === 'Enter' || event.code === 'Space')) return;
    const menuKey = ['Escape', 'ArrowUp', 'ArrowDown', 'Enter'].includes(event.key) || event.code === 'Space';
    if (!menuKey) return;
    // Suppress native focused-button activation even for repeats or while the
    // scene is paused: held Enter must not turn a resume into a new action.
    event.preventDefault();
    if (!this.interactive() || event.repeat) return;
    if (event.key === 'Escape' && this.mode !== 'root') {
      event.preventDefault();
      this.back();
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault(); this.selected = (this.selected + (event.key === 'ArrowDown' ? 1 : -1) + this.actions.length) % this.actions.length;
      this.refreshActions();
      if (this.actions.length > 1) this.titleRoot?.querySelector<HTMLButtonElement>('.joint-action.is-selected')?.focus({ preventScroll: true });
      if (this.actions.length > 1) audioManager.playSFX('sfx-ui-hover');
    }
    if (event.key === 'Enter' || event.code === 'Space') { event.preventDefault(); this.activate(); }
  }

  private activate(): void {
    if (!this.interactive()) return;
    audioManager.unlock(); audioManager.playSFX('sfx-ui-click'); this.actions[this.selected]?.run();
  }

  private startNew(confirmedReplacement = false): void {
    if (!beginNewExpedition(this, this.enter, confirmedReplacement)) this.warn('未能创建新记录。当前进度已保留，请重试。');
  }

  private continueRecord(): void {
    if (this.loadAbort) return;
    const controller = new AbortController();
    this.loadAbort = controller;
    this.renderMenu('loading');
    let message: string | undefined;
    void loadExpedition(this, this.enter, () => this.renderMenu('abandon'), {
      signal: controller.signal, onError: error => { message = error; },
    }).then(result => {
      if (this.loadAbort !== controller || !this.titleRoot) return;
      this.loadAbort = null;
      if (result === 'entered') { this.ready = false; this.refreshActions(); return; }
      if (result !== 'interrupted') this.renderMenu();
      if (message) this.warn(message);
    });
  }

  private readonly enter = (mode: ExpeditionEntryMode): void => {
    if (this.transition || !this.scene.isActive()) return;
    this.ready = false; this.input.enabled = false;
    this.presentation.onEnter?.();
    this.titleRoot?.classList.add('is-departing');
    const transition = this.presentation.createTransition?.(mode) ?? new MenuEntryTransition(mode);
    this.transition = transition; this.refreshActions();
    transition.depart(this, [], () => {
      this.handedOff = true;
      this.scene.start('PurificationScene', { fromMenu: true, menuEntry: transition });
    });
  };
}
